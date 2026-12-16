-- Parte 5: Vendas e encomendas
-- Toda venda tem cliente (obrigatório). O custo de cada item fica congelado no dia da venda.
-- Itens podem vir do catálogo, do estoque (baixa automática) ou ser uma peça nova sob encomenda.

create table public.vendas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete restrict,
  data date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  vendedora text not null check (vendedora in ('alessandra', 'juliana', 'as_duas')),
  recebedora text not null check (recebedora in ('alessandra', 'juliana', 'conta_marini')),
  forma_pagamento text not null check (forma_pagamento in ('pix_vista', 'pix_parcelado', 'cartao', 'dinheiro', 'outro')),
  parcelas integer not null default 1 check (parcelas between 1 and 36),
  desconto_tipo text not null default 'valor' check (desconto_tipo in ('valor', 'percentual')),
  desconto numeric(12, 2) not null default 0 check (desconto >= 0),
  total numeric(12, 2) not null check (total >= 0),          -- valor final cobrado (já com desconto)
  observacao text,
  cancelada boolean not null default false,
  cancelada_em date,
  motivo_cancelamento text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id) on delete set null,
  check (desconto_tipo <> 'percentual' or desconto <= 100),
  check (not cancelada or (cancelada_em is not null and nullif(trim(motivo_cancelamento), '') is not null))
);
create index vendas_cliente_idx on public.vendas (cliente_id);
create index vendas_data_idx on public.vendas (data desc);

create trigger vendas_atualizacao before update on public.vendas
  for each row execute function public.marcar_atualizacao();

create table public.venda_itens (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null references public.vendas (id) on delete cascade,
  origem text not null check (origem in ('catalogo', 'estoque', 'nova')),
  peca_id uuid references public.pecas (id) on delete set null,
  estoque_item_id uuid references public.estoque_itens (id) on delete set null,
  descricao text not null check (length(trim(descricao)) > 0),
  quantidade integer not null default 1 check (quantidade > 0),
  preco_unitario numeric(12, 2) not null check (preco_unitario >= 0),
  custo_unitario numeric(12, 2) not null default 0 check (custo_unitario >= 0), -- congelado no dia
  custo_detalhe jsonb not null default '[]'::jsonb,                             -- linhas de custo congeladas
  consignante text,                     -- se a peça era consignada: de quem
  valor_dono numeric(12, 2),            -- quanto pagar ao dono (por unidade)
  pago_ao_dono boolean not null default false,
  sob_encomenda boolean not null default false,
  etapa text check (etapa in ('pedido', 'ourives', 'pronta', 'entregue')),
  data_prevista date,
  ourives text,
  entregue_em date,
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id) on delete set null,
  check (not sob_encomenda or etapa is not null)
);
create index venda_itens_venda_idx on public.venda_itens (venda_id);
create index venda_itens_encomendas_idx on public.venda_itens (etapa) where sob_encomenda;

-- Resumo de cada venda: subtotal, custo e lucro
create view public.vendas_resumo with (security_invoker = true) as
select v.*,
       c.nome as cliente_nome,
       coalesce(sum(i.preco_unitario * i.quantidade), 0)::numeric(12, 2) as subtotal,
       coalesce(sum(i.custo_unitario * i.quantidade), 0)::numeric(12, 2) as custo,
       (v.total - coalesce(sum(i.custo_unitario * i.quantidade), 0))::numeric(12, 2) as lucro,
       count(i.id)::int as qtd_itens,
       bool_or(i.sob_encomenda and i.etapa <> 'entregue') as tem_encomenda_aberta
from public.vendas v
join public.clientes c on c.id = v.cliente_id
left join public.venda_itens i on i.venda_id = v.id
group by v.id, c.nome;

-- ---------- Segurança ----------
alter table public.vendas enable row level security;
alter table public.venda_itens enable row level security;
revoke all on public.vendas, public.venda_itens, public.vendas_resumo from anon;

-- Venda não é apagada: é cancelada, com data e motivo.
create policy "membros veem vendas" on public.vendas for select to authenticated using (public.eh_membro());
create policy "membros registram vendas" on public.vendas for insert to authenticated with check (public.eh_membro());
create policy "membros alteram vendas" on public.vendas for update to authenticated using (public.eh_membro()) with check (public.eh_membro());

create policy "membros veem itens" on public.venda_itens for select to authenticated using (public.eh_membro());
create policy "membros registram itens" on public.venda_itens for insert to authenticated with check (public.eh_membro());
create policy "membros alteram itens" on public.venda_itens for update to authenticated using (public.eh_membro()) with check (public.eh_membro());

create trigger vendas_historico after insert or update or delete on public.vendas
  for each row execute function public.registrar_historico();
create trigger venda_itens_historico after insert or update or delete on public.venda_itens
  for each row execute function public.registrar_historico();

-- ---------- Registrar venda (tudo ou nada) ----------
-- Recebe a venda e os itens; grava tudo numa só operação e dá baixa no estoque.
-- Roda com as permissões de quem chama (as regras de segurança valem).
create or replace function public.registrar_venda(venda jsonb, itens jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  nova_id uuid;
  it jsonb;
  est public.estoque_itens%rowtype;
  item_estoque uuid;
  ordem_item integer := 0;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not public.eh_membro() then
    raise exception 'Sem permissão.';
  end if;
  if (venda ->> 'cliente_id') is null then
    raise exception 'A venda precisa de uma cliente.';
  end if;
  if jsonb_typeof(itens) <> 'array' or jsonb_array_length(itens) = 0 then
    raise exception 'A venda precisa de pelo menos uma peça.';
  end if;

  insert into public.vendas (cliente_id, data, vendedora, recebedora, forma_pagamento, parcelas,
                             desconto_tipo, desconto, total, observacao)
  values ((venda ->> 'cliente_id')::uuid,
          coalesce((venda ->> 'data')::date, hoje),
          venda ->> 'vendedora', venda ->> 'recebedora', venda ->> 'forma_pagamento',
          coalesce((venda ->> 'parcelas')::int, 1),
          coalesce(venda ->> 'desconto_tipo', 'valor'), coalesce((venda ->> 'desconto')::numeric, 0),
          (venda ->> 'total')::numeric, nullif(trim(venda ->> 'observacao'), ''))
  returning id into nova_id;

  for it in select * from jsonb_array_elements(itens) loop
    item_estoque := null;
    if it ->> 'origem' = 'estoque' then
      select * into est from public.estoque_itens
       where id = (it ->> 'estoque_item_id')::uuid and ativo
       for update;
      if not found then
        raise exception 'A peça escolhida não está mais no estoque. Atualize a tela.';
      end if;
      if est.quantidade > 1 then
        -- separa 1 unidade vendida e deixa o resto no estoque
        update public.estoque_itens set quantidade = quantidade - 1 where id = est.id;
        insert into public.estoque_itens (peca_id, quantidade, local, com_quem, cliente_id, dono, consignante,
                                          custo_unitario, desde, observacao, ativo, saiu_em, motivo_saida)
        values (est.peca_id, 1, est.local, est.com_quem, est.cliente_id, est.dono, est.consignante,
                est.custo_unitario, est.desde, est.observacao, false, hoje, 'vendida')
        returning id into item_estoque;
      else
        update public.estoque_itens set ativo = false, saiu_em = hoje, motivo_saida = 'vendida'
         where id = est.id;
        item_estoque := est.id;
      end if;
    end if;

    insert into public.venda_itens (venda_id, origem, peca_id, estoque_item_id, descricao, quantidade,
                                    preco_unitario, custo_unitario, custo_detalhe, consignante, valor_dono,
                                    sob_encomenda, etapa, data_prevista, ourives, entregue_em, ordem)
    values (nova_id, it ->> 'origem', nullif(it ->> 'peca_id', '')::uuid, item_estoque,
            it ->> 'descricao',
            case when it ->> 'origem' = 'estoque' then 1 else coalesce((it ->> 'quantidade')::int, 1) end,
            (it ->> 'preco_unitario')::numeric, coalesce((it ->> 'custo_unitario')::numeric, 0),
            coalesce(it -> 'custo_detalhe', '[]'::jsonb),
            case when est.dono = 'consignado' and it ->> 'origem' = 'estoque' then est.consignante end,
            case when est.dono = 'consignado' and it ->> 'origem' = 'estoque'
                 then coalesce(est.custo_unitario, (it ->> 'custo_unitario')::numeric) end,
            coalesce((it ->> 'sob_encomenda')::boolean, false),
            case when coalesce((it ->> 'sob_encomenda')::boolean, false) then coalesce(it ->> 'etapa', 'pedido') end,
            nullif(it ->> 'data_prevista', '')::date, nullif(trim(it ->> 'ourives'), ''),
            case when not coalesce((it ->> 'sob_encomenda')::boolean, false) then coalesce((venda ->> 'data')::date, hoje) end,
            ordem_item);
    ordem_item := ordem_item + 1;
    est := null;
  end loop;

  return nova_id;
end;
$$;
revoke all on function public.registrar_venda(jsonb, jsonb) from public, anon;
grant execute on function public.registrar_venda(jsonb, jsonb) to authenticated;

-- Cancelar venda: marca como cancelada e devolve ao estoque as peças que saíram dele.
create or replace function public.cancelar_venda(venda_id uuid, motivo text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not public.eh_membro() then raise exception 'Sem permissão.'; end if;
  if nullif(trim(motivo), '') is null then raise exception 'Diga o motivo do cancelamento.'; end if;
  update public.vendas set cancelada = true, cancelada_em = hoje, motivo_cancelamento = trim(motivo)
   where id = venda_id and not cancelada;
  if not found then raise exception 'Venda não encontrada ou já cancelada.'; end if;
  update public.estoque_itens e set ativo = true, saiu_em = null, motivo_saida = null
    from public.venda_itens i
   where i.venda_id = cancelar_venda.venda_id and i.estoque_item_id = e.id;
end;
$$;
revoke all on function public.cancelar_venda(uuid, text) from public, anon;
grant execute on function public.cancelar_venda(uuid, text) to authenticated;
