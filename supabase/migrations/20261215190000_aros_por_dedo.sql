-- Aro por dedo: cada cliente pode ter vários aros (ex.: anelar direito 16, indicador esquerdo 14).
-- Formato: [{"mao": "direita"|"esquerda"|null, "dedo": "polegar"|"indicador"|"medio"|"anelar"|"minimo"|null, "aro": "16"}]

alter table public.clientes
  add column aros jsonb not null default '[]'::jsonb
  check (jsonb_typeof(aros) = 'array');

-- Leva o aro antigo (texto livre) para a lista nova, sem dedo definido.
update public.clientes
set aros = jsonb_build_array(jsonb_build_object('mao', null, 'dedo', null, 'aro', trim(aro)))
where aro is not null and trim(aro) <> '';

alter table public.clientes drop column aro;
