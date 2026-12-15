export type TipoPeca = 'anel' | 'alianca' | 'brinco' | 'cordao' | 'colar' | 'pulseira' | 'pingente' | 'outro'
export type Categoria = 'ouro' | 'pedra' | 'mao_de_obra' | 'outro'

export const TIPOS_PECA: { valor: TipoPeca; rotulo: string }[] = [
  { valor: 'anel', rotulo: 'Anel' },
  { valor: 'alianca', rotulo: 'Aliança' },
  { valor: 'brinco', rotulo: 'Brinco' },
  { valor: 'cordao', rotulo: 'Cordão' },
  { valor: 'colar', rotulo: 'Colar' },
  { valor: 'pulseira', rotulo: 'Pulseira' },
  { valor: 'pingente', rotulo: 'Pingente' },
  { valor: 'outro', rotulo: 'Outro' },
]
export const rotuloTipo = (t: string) => TIPOS_PECA.find((x) => x.valor === t)?.rotulo ?? t

export const CATEGORIAS: { valor: Categoria; rotulo: string; dica: string }[] = [
  { valor: 'ouro', rotulo: 'Ouro', dica: 'gramas × preço do grama' },
  { valor: 'pedra', rotulo: 'Pedra', dica: 'ex.: brilhante 40 pontos' },
  { valor: 'mao_de_obra', rotulo: 'Mão de obra', dica: 'ex.: Lúcio' },
  { valor: 'outro', rotulo: 'Outro', dica: 'banho, cravação, polimento, embalagem…' },
]
export const rotuloCategoria = (c: string) => CATEGORIAS.find((x) => x.valor === c)?.rotulo ?? c

export const MARKUP_PADRAO = 2.0
export const DESCONTO_A_VISTA = 0.1

export type Peca = {
  id: string
  nome: string
  tipo: TipoPeca
  metal: string | null
  descricao: string | null
  markup: number
  preco_venda: number | null
  ativa: boolean
  estoque_minimo: number
  criado_em: string
  criado_por: string | null
  atualizado_em: string
  atualizado_por: string | null
}

export type Custo = {
  id?: string
  categoria: Categoria
  descricao: string | null
  fornecedor: string | null
  gramas: number | null
  preco_grama: number | null
  quantidade: number
  valor_unitario: number | null
  ordem: number
}

export function totalCusto(c: Pick<Custo, 'categoria' | 'gramas' | 'preco_grama' | 'quantidade' | 'valor_unitario'>) {
  const v = c.categoria === 'ouro' ? (c.gramas ?? 0) * (c.preco_grama ?? 0) : (c.quantidade ?? 1) * (c.valor_unitario ?? 0)
  return Math.round(v * 100) / 100
}

export function calcularPreco(custo: number, markup: number, precoVenda: number | null) {
  const sugerido = Math.round(custo * markup * 100) / 100
  const preco = precoVenda ?? sugerido
  const aVista = Math.round(preco * (1 - DESCONTO_A_VISTA) * 100) / 100
  const margem = (p: number) => (p > 0 ? (p - custo) / p : null)
  return {
    sugerido,
    preco,
    aVista,
    margem: margem(preco),
    margemAVista: margem(aVista),
    markupReal: custo > 0 ? preco / custo : null,
    abaixoDoPadrao: custo > 0 && preco < custo * MARKUP_PADRAO - 0.005,
  }
}

export const pct = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}%`)
export const vezes = (v: number | null) => (v == null ? '—' : `× ${v.toFixed(2).replace('.', ',')}`)

/** Lê número digitado no jeito brasileiro: "1.234,56" ou "1234.56". */
export function numeroBR(t: string): number | null {
  const s = t.trim()
  if (!s) return null
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)
  return Number.isFinite(n) ? n : null
}
export const paraCampo = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))
