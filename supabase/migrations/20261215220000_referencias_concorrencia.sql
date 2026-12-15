-- Referências de preço da concorrência (Vivara, H.Stern, Stella Diamonds…) para cada peça.
-- Só vale como referência se for o mesmo produto ou muito parecido: por isso a ficha de comparação.

create table public.pecas_referencias (
  id uuid primary key default gen_random_uuid(),
  peca_id uuid not null references public.pecas (id) on delete cascade,
  loja text not null check (length(trim(loja)) > 0),
  link text check (link is null or link ~* '^https?://'),
  preco numeric(12, 2) not null check (preco > 0),
  visto_em date not null default current_date,
  semelhanca text not null default 'muito_parecido' check (semelhanca in ('igual', 'muito_parecido')),
  pedra text,          -- ex.: brilhante natural, esmeralda
  pontos text,         -- ex.: 40 pontos (0,40 ct)
  metal text,          -- ex.: ouro amarelo 18k
  medida text,         -- ex.: aro 2 mm, 3,4 g, 45 cm
  diferencas text,     -- o que muda em relação à nossa peça
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id) on delete set null
);
create index pecas_referencias_peca_idx on public.pecas_referencias (peca_id);

alter table public.pecas_referencias enable row level security;
revoke all on public.pecas_referencias from anon;

create policy "membros veem referencias" on public.pecas_referencias for select to authenticated using (public.eh_membro());
create policy "membros criam referencias" on public.pecas_referencias for insert to authenticated with check (public.eh_membro());
create policy "membros alteram referencias" on public.pecas_referencias for update to authenticated using (public.eh_membro()) with check (public.eh_membro());
create policy "membros apagam referencias" on public.pecas_referencias for delete to authenticated using (public.eh_membro());

create trigger pecas_referencias_historico after insert or update or delete on public.pecas_referencias
  for each row execute function public.registrar_historico();
