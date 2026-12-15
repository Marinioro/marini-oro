-- Parte 3: Peças e custos
-- Peças (modelos), linhas de custo, fotos (Storage privado) e cotação diária do ouro.

-- ---------- Cotação do ouro ----------
create table public.cotacoes_ouro (
  id uuid primary key default gen_random_uuid(),
  dia date not null unique,
  grama_24k numeric(10, 2),                 -- preço de mercado do ouro puro, por grama
  grama_18k numeric(10, 2) not null,        -- valor usado nos custos (mercado × 0,75, ou o do fornecedor)
  fonte text not null,                      -- ex.: 'mercado (AwesomeAPI XAU-BRL)' ou 'informado pela sócia'
  conferencia text,                         -- resultado da conferência com a segunda fonte
  manual boolean not null default false,    -- true = valor digitado por uma sócia (ex.: preço do fornecedor)
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id) on delete set null,
  check (grama_18k between 50 and 5000)
);

-- ---------- Peças ----------
create table public.pecas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) > 0),
  tipo text not null default 'outro'
    check (tipo in ('anel', 'alianca', 'brinco', 'cordao', 'colar', 'pulseira', 'pingente', 'outro')),
  metal text check (metal in ('amarelo', 'branco', 'rosé')),
  descricao text,
  markup numeric(5, 2) not null default 2.0 check (markup > 0),
  preco_venda numeric(12, 2) check (preco_venda >= 0),
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id) on delete set null
);

create trigger pecas_atualizacao
  before update on public.pecas
  for each row execute function public.marcar_atualizacao();

create table public.pecas_custos (
  id uuid primary key default gen_random_uuid(),
  peca_id uuid not null references public.pecas (id) on delete cascade,
  categoria text not null check (categoria in ('ouro', 'pedra', 'mao_de_obra', 'outro')),
  descricao text,
  fornecedor text,
  gramas numeric(10, 3),                 -- só para ouro
  preco_grama numeric(10, 2),            -- só para ouro: preço do grama usado neste custo
  quantidade numeric(10, 3) not null default 1,
  valor_unitario numeric(12, 2),
  total numeric(12, 2) generated always as (
    case when categoria = 'ouro' then round(coalesce(gramas, 0) * coalesce(preco_grama, 0), 2)
         else round(coalesce(quantidade, 1) * coalesce(valor_unitario, 0), 2) end
  ) stored,
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id) on delete set null
);
create index pecas_custos_peca_idx on public.pecas_custos (peca_id);

create table public.pecas_fotos (
  id uuid primary key default gen_random_uuid(),
  peca_id uuid not null references public.pecas (id) on delete cascade,
  caminho text not null,                 -- foto grande no Storage (bucket "fotos")
  caminho_mini text not null,            -- miniatura para listas
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id) on delete set null
);
create index pecas_fotos_peca_idx on public.pecas_fotos (peca_id);

-- Resumo com o custo total (respeita as regras de segurança de quem consulta)
create view public.pecas_resumo with (security_invoker = true) as
select p.*,
       coalesce((select sum(c.total) from public.pecas_custos c where c.peca_id = p.id), 0) as custo_total,
       (select f.caminho_mini from public.pecas_fotos f where f.peca_id = p.id order by f.ordem, f.criado_em limit 1) as foto_mini
from public.pecas p;

-- ---------- Segurança ----------
alter table public.cotacoes_ouro enable row level security;
alter table public.pecas enable row level security;
alter table public.pecas_custos enable row level security;
alter table public.pecas_fotos enable row level security;
revoke all on public.cotacoes_ouro, public.pecas, public.pecas_custos, public.pecas_fotos, public.pecas_resumo from anon;

create policy "membros veem cotacoes" on public.cotacoes_ouro for select to authenticated using (public.eh_membro());
create policy "membros registram cotacoes" on public.cotacoes_ouro for insert to authenticated with check (public.eh_membro());
create policy "membros corrigem cotacoes" on public.cotacoes_ouro for update to authenticated using (public.eh_membro()) with check (public.eh_membro());

-- Peça não pode ser apagada (pode ser marcada como inativa).
create policy "membros veem pecas" on public.pecas for select to authenticated using (public.eh_membro());
create policy "membros criam pecas" on public.pecas for insert to authenticated with check (public.eh_membro());
create policy "membros alteram pecas" on public.pecas for update to authenticated using (public.eh_membro()) with check (public.eh_membro());

create policy "membros veem custos" on public.pecas_custos for select to authenticated using (public.eh_membro());
create policy "membros criam custos" on public.pecas_custos for insert to authenticated with check (public.eh_membro());
create policy "membros alteram custos" on public.pecas_custos for update to authenticated using (public.eh_membro()) with check (public.eh_membro());
create policy "membros apagam custos" on public.pecas_custos for delete to authenticated using (public.eh_membro());

-- Tirar uma foto da peça só desfaz a ligação; o arquivo continua guardado no Storage.
create policy "membros veem fotos da peca" on public.pecas_fotos for select to authenticated using (public.eh_membro());
create policy "membros ligam fotos" on public.pecas_fotos for insert to authenticated with check (public.eh_membro());
create policy "membros reordenam fotos" on public.pecas_fotos for update to authenticated using (public.eh_membro()) with check (public.eh_membro());
create policy "membros desligam fotos" on public.pecas_fotos for delete to authenticated using (public.eh_membro());

-- ---------- Histórico ----------
create trigger cotacoes_ouro_historico after insert or update or delete on public.cotacoes_ouro
  for each row execute function public.registrar_historico();
create trigger pecas_historico after insert or update or delete on public.pecas
  for each row execute function public.registrar_historico();
create trigger pecas_custos_historico after insert or update or delete on public.pecas_custos
  for each row execute function public.registrar_historico();
create trigger pecas_fotos_historico after insert or update or delete on public.pecas_fotos
  for each row execute function public.registrar_historico();

-- ---------- Storage de fotos (privado) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Só sócias veem e enviam fotos. Ninguém apaga nem substitui arquivos pelo programa.
create policy "socias veem fotos" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.eh_membro());
create policy "socias enviam fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.eh_membro());

-- Espaço usado pelas fotos (em bytes), para mostrar na tela.
create or replace function public.espaco_fotos()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.eh_membro()
    then coalesce(sum((metadata ->> 'size')::bigint), 0) else 0 end
  from storage.objects where bucket_id = 'fotos';
$$;
revoke all on function public.espaco_fotos() from public, anon;
grant execute on function public.espaco_fotos() to authenticated;
