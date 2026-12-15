-- Parte 2: Clientes
-- Cadastro de clientes, preferências e datas especiais (com aviso de próximas datas).

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) > 0),
  whatsapp text,
  instagram text,
  email text,
  cidade text,
  como_chegou text,
  indicada_por uuid references public.clientes (id) on delete set null,
  conjuge_nome text,
  metais text[] not null default '{}',          -- amarelo, branco, rosé
  aro text,                                      -- tamanho do anel
  pedras_favoritas text,
  anotacoes text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id) on delete set null
);

create index clientes_nome_idx on public.clientes (lower(nome));

create table public.datas_especiais (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  tipo text not null check (tipo in ('aniversario', 'aniversario_conjuge', 'casamento', 'outra')),
  descricao text,                                -- usado quando tipo = 'outra' (ex.: aniversário do filho)
  dia smallint not null check (dia between 1 and 31),
  mes smallint not null check (mes between 1 and 12),
  ano smallint check (ano between 1900 and 2100), -- opcional
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id) on delete set null
);

create index datas_especiais_cliente_idx on public.datas_especiais (cliente_id);

-- Quem alterou por último
create or replace function public.marcar_atualizacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := (select auth.uid());
  return new;
end;
$$;

create trigger clientes_atualizacao
  before update on public.clientes
  for each row execute function public.marcar_atualizacao();

-- Segurança: só sócias (eh_membro) leem e escrevem. Cliente não pode ser apagada pelo programa
-- (para não perder histórico de compras); datas especiais podem.
alter table public.clientes enable row level security;
alter table public.datas_especiais enable row level security;
revoke all on public.clientes, public.datas_especiais from anon;

create policy "membros veem clientes" on public.clientes for select to authenticated using (public.eh_membro());
create policy "membros criam clientes" on public.clientes for insert to authenticated with check (public.eh_membro());
create policy "membros alteram clientes" on public.clientes for update to authenticated using (public.eh_membro()) with check (public.eh_membro());

create policy "membros veem datas" on public.datas_especiais for select to authenticated using (public.eh_membro());
create policy "membros criam datas" on public.datas_especiais for insert to authenticated with check (public.eh_membro());
create policy "membros alteram datas" on public.datas_especiais for update to authenticated using (public.eh_membro()) with check (public.eh_membro());
create policy "membros apagam datas" on public.datas_especiais for delete to authenticated using (public.eh_membro());

-- Histórico
create trigger clientes_historico
  after insert or update or delete on public.clientes
  for each row execute function public.registrar_historico();
create trigger datas_especiais_historico
  after insert or update or delete on public.datas_especiais
  for each row execute function public.registrar_historico();

-- Próximas datas especiais (respeita as regras de segurança de quem consulta).
create or replace function public.proximas_datas(dias integer default 30)
returns table (
  data_id uuid,
  cliente_id uuid,
  cliente_nome text,
  tipo text,
  descricao text,
  conjuge_nome text,
  proxima date,
  faltam integer,
  anos integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  with base as (
    select d.*, c.nome as cliente_nome, c.conjuge_nome,
           (now() at time zone 'America/Sao_Paulo')::date as hoje
    from public.datas_especiais d
    join public.clientes c on c.id = d.cliente_id
  ),
  calc as (
    select b.*,
      -- 29/02 vira 28/02 em anos que não são bissextos
      make_date(extract(year from hoje)::int, mes,
        least(dia, extract(day from (make_date(extract(year from hoje)::int, mes, 1) + interval '1 month - 1 day'))::int)) as este_ano,
      make_date(extract(year from hoje)::int + 1, mes,
        least(dia, extract(day from (make_date(extract(year from hoje)::int + 1, mes, 1) + interval '1 month - 1 day'))::int)) as ano_que_vem
    from base b
  )
  select id, cliente_id, cliente_nome, tipo, descricao, conjuge_nome,
         p.proxima, (p.proxima - hoje)::int,
         case when ano is not null then extract(year from p.proxima)::int - ano end
  from calc,
  lateral (select case when este_ano >= hoje then este_ano else ano_que_vem end as proxima) p
  where p.proxima - hoje <= dias
  order by p.proxima, cliente_nome;
$$;

revoke all on function public.proximas_datas(integer) from public, anon;
grant execute on function public.proximas_datas(integer) to authenticated;
