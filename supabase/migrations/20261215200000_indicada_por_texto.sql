-- "Indicada por" passa a ser texto livre (não precisa ser uma cliente cadastrada).

alter table public.clientes add column indicada_por_nome text;

-- Leva o que já estava escolhido para o texto novo.
update public.clientes c
set indicada_por_nome = i.nome
from public.clientes i
where c.indicada_por = i.id;

alter table public.clientes drop column indicada_por;
