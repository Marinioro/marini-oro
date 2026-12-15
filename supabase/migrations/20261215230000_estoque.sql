-- Parte 4: Estoque
-- Unidades físicas de cada peça: onde estão, de quem são (Marini ou consignado) e aviso de estoque baixo.

alter table public.pecas add column estoque_minimo integer not null default 0 check (estoque_minimo >= 0);

create table public.estoque_itens (
  id uuid primary key default gen_random_uuid(),
  peca_id uuid not null references public.pecas (id) on delete cascade,
  quantidade integer not null default 1 check (quantidade > 0),
  local text not null check (local in ('alessandra', 'juliana', 'cliente', 'ourives', 'outro')),
  com_quem text,                          -- nome da cliente, do ourives ou do lugar
  cliente_id uuid references public.clientes (id) on delete set null,
  dono text not null default 'marini' check (dono in ('marini', 'consignado')),
  consignante text,                       -- de quem é a peça consignada (ex.: mãe da Juliana)
  custo_unitario numeric(12, 2) check (custo_unitario >= 0), -- se vazio, usa o custo da peça; no consignado = valor a pagar ao dono
  desde date not null default current_date,
  observacao text,
  ativo boolean not null default true,    -- false = saiu do estoque
  saiu_em date,
  motivo_saida text,                      -- ex.: vendida, devolvida ao dono, perdida
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id) on delete set null,
  check (local not in ('cliente', 'ourives', 'outro') or nullif(trim(com_quem), '') is not null),
  check (dono = 'marini' or nullif(trim(consignante), '') is not null),
  check (ativo or (saiu_em is not null and nullif(trim(motivo_saida), '') is not null))
);
create index estoque_itens_peca_idx on public.estoque_itens (peca_id) where ativo;

create trigger estoque_itens_atualizacao
  before update on public.estoque_itens
  for each row execute function public.marcar_atualizacao();

-- Resumo por peça: quantas unidades ativas e se está abaixo do mínimo
create view public.estoque_resumo with (security_invoker = true) as
select p.id as peca_id, p.nome, p.tipo, p.estoque_minimo,
       coalesce(sum(e.quantidade) filter (where e.ativo), 0)::int as quantidade,
       (p.estoque_minimo > 0 and coalesce(sum(e.quantidade) filter (where e.ativo), 0) < p.estoque_minimo) as abaixo_do_minimo
from public.pecas p
left join public.estoque_itens e on e.peca_id = p.id
where p.ativa
group by p.id;

alter table public.estoque_itens enable row level security;
revoke all on public.estoque_itens, public.estoque_resumo from anon;

-- Item de estoque não é apagado: quando sai, fica marcado (ativo = false) com data e motivo.
create policy "membros veem estoque" on public.estoque_itens for select to authenticated using (public.eh_membro());
create policy "membros lancam estoque" on public.estoque_itens for insert to authenticated with check (public.eh_membro());
create policy "membros movem estoque" on public.estoque_itens for update to authenticated using (public.eh_membro()) with check (public.eh_membro());

create trigger estoque_itens_historico after insert or update or delete on public.estoque_itens
  for each row execute function public.registrar_historico();
