export type Pessoa = 'alessandra' | 'juliana'
export type Vendedora = Pessoa | 'as_duas'
export type Recebedora = Pessoa | 'conta_marini'
export type FormaPagamento = 'pix_vista' | 'pix_parcelado' | 'cartao' | 'dinheiro' | 'outro'
export type Etapa = 'pedido' | 'ourives' | 'pronta' | 'entregue'
export type Origem = 'catalogo' | 'estoque' | 'nova'

export const VENDEDORAS: { valor: Vendedora; rotulo: string }[] = [
  { valor: 'alessandra', rotulo: 'Alessandra' },
  { valor: 'juliana', rotulo: 'Juliana' },
  { valor: 'as_duas', rotulo: 'As duas' },
]
export const RECEBEDORAS: { valor: Recebedora; rotulo: string }[] = [
  { valor: 'alessandra', rotulo: 'Conta da Alessandra' },
  { valor: 'juliana', rotulo: 'Conta da Juliana' },
  { valor: 'conta_marini', rotulo: 'Conta da Marini' },
]
export const FORMAS: { valor: FormaPagamento; rotulo: string; parcelado?: boolean }[] = [
  { valor: 'pix_vista', rotulo: 'Pix à vista' },
  { valor: 'pix_parcelado', rotulo: 'Pix parcelado', parcelado: true },
  { valor: 'cartao', rotulo: 'Cartão', parcelado: true },
  { valor: 'dinheiro', rotulo: 'Dinheiro' },
  { valor: 'outro', rotulo: 'Outro' },
]
export const ETAPAS: { valor: Etapa; rotulo: string }[] = [
  { valor: 'pedido', rotulo: 'Pedido' },
  { valor: 'ourives', rotulo: 'No ourives' },
  { valor: 'pronta', rotulo: 'Pronta' },
  { valor: 'entregue', rotulo: 'Entregue' },
]

export const rotuloVendedora = (v: string) => VENDEDORAS.find((x) => x.valor === v)?.rotulo ?? v
export const rotuloRecebedora = (v: string) => RECEBEDORAS.find((x) => x.valor === v)?.rotulo ?? v
export const rotuloForma = (v: string, parcelas = 1) => {
  const f = FORMAS.find((x) => x.valor === v)?.rotulo ?? v
  return parcelas > 1 ? `${f} em ${parcelas}x` : f
}
export const rotuloEtapa = (v: string | null) => ETAPAS.find((x) => x.valor === v)?.rotulo ?? '—'
export const proximaEtapa = (e: Etapa): Etapa | null => {
  const i = ETAPAS.findIndex((x) => x.valor === e)
  return i >= 0 && i < ETAPAS.length - 1 ? ETAPAS[i + 1].valor : null
}

export type VendaResumo = {
  id: string
  cliente_id: string
  cliente_nome: string
  data: string
  vendedora: Vendedora
  recebedora: Recebedora
  forma_pagamento: FormaPagamento
  parcelas: number
  desconto_tipo: 'valor' | 'percentual'
  desconto: number
  total: number
  subtotal: number
  custo: number
  lucro: number
  qtd_itens: number
  tem_encomenda_aberta: boolean | null
  observacao: string | null
  cancelada: boolean
  cancelada_em: string | null
  motivo_cancelamento: string | null
  criado_em: string
  criado_por: string | null
  atualizado_em: string
  atualizado_por: string | null
}

export type VendaItem = {
  id: string
  venda_id: string
  origem: Origem
  peca_id: string | null
  estoque_item_id: string | null
  descricao: string
  quantidade: number
  preco_unitario: number
  custo_unitario: number
  custo_detalhe: { categoria: string; descricao?: string | null; total: number }[]
  consignante: string | null
  valor_dono: number | null
  pago_ao_dono: boolean
  sob_encomenda: boolean
  etapa: Etapa | null
  data_prevista: string | null
  ourives: string | null
  entregue_em: string | null
}

/** Valor do desconto em reais. */
export function valorDesconto(subtotal: number, tipo: 'valor' | 'percentual', desconto: number) {
  const d = tipo === 'percentual' ? (subtotal * desconto) / 100 : desconto
  return Math.round(Math.min(Math.max(d, 0), subtotal) * 100) / 100
}

/** Pessoa (para "quem vendeu") a partir do nome do perfil. */
export function pessoaDoPerfil(nome: string | undefined | null): Pessoa | null {
  const n = (nome ?? '').toLowerCase()
  if (n.startsWith('ale')) return 'alessandra'
  if (n.startsWith('ju')) return 'juliana'
  return null
}

export const hojeISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
export const dataBR = (iso: string | null) => (iso ? new Date(iso + 'T12:00').toLocaleDateString('pt-BR') : '—')
