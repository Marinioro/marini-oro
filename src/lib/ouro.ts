import { supabase } from './supabase'

/**
 * Ouro do dia.
 * - Ao abrir o programa, se ainda não houver cotação de hoje, busca o preço de mercado do ouro em reais
 *   (onça troy → grama) e calcula o 18k (75% de ouro puro).
 * - Confere com uma segunda conta independente (ouro em dólar × dólar em reais). Se as duas diferirem
 *   mais de 3%, ou o valor estiver fora do razoável, NÃO grava e avisa.
 * - Uma sócia pode corrigir o valor do dia (por exemplo, com o preço do fornecedor).
 */

export type Cotacao = {
  id: string
  dia: string
  grama_24k: number | null
  grama_18k: number
  fonte: string
  conferencia: string | null
  manual: boolean
  criado_em: string
  criado_por: string | null
}

const GRAMAS_POR_ONCA = 31.1034768
const API = 'https://economia.awesomeapi.com.br/json/last/XAU-BRL,XAU-USD,USD-BRL'

export function hojeSP() {
  // Data de hoje no horário de Brasília (AAAA-MM-DD)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}

export const real = (v: number | null | undefined, casas = 2) =>
  v == null || Number.isNaN(v) ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: casas, maximumFractionDigits: casas })

/** Busca o preço de mercado e confere com a segunda fonte. Não grava nada. */
export async function buscarMercado(): Promise<{ g24: number; g18: number; conferencia: string; horario: string }> {
  const r = await fetch(API, { cache: 'no-store' })
  if (!r.ok) throw new Error('A fonte da cotação não respondeu.')
  const j = await r.json()
  const xauBrl = Number(j?.XAUBRL?.bid)
  const xauUsd = Number(j?.XAUUSD?.bid)
  const usdBrl = Number(j?.USDBRL?.bid)
  if (!(xauBrl > 0) || !(xauUsd > 0) || !(usdBrl > 0)) throw new Error('A fonte da cotação mandou dados incompletos.')

  const g24 = xauBrl / GRAMAS_POR_ONCA
  const g24Conferencia = (xauUsd * usdBrl) / GRAMAS_POR_ONCA
  const diferenca = Math.abs(g24 - g24Conferencia) / g24
  const g18 = g24 * 0.75
  if (g18 < 100 || g18 > 3000) throw new Error(`Valor fora do esperado (R$ ${g18.toFixed(2)}/g). Não foi usado.`)
  if (diferenca > 0.03) throw new Error(`As duas fontes discordaram em ${(diferenca * 100).toFixed(1)}%. Não foi usado.`)

  const conferencia =
    `Ouro/real ${xauBrl.toFixed(2)}/oz; conferido com ouro/dólar ${xauUsd.toFixed(2)} × dólar ${usdBrl.toFixed(4)} ` +
    `(diferença ${(diferenca * 100).toFixed(2)}%)`
  return { g24, g18, conferencia, horario: j?.XAUBRL?.create_date ?? '' }
}

/** Cotação de hoje; se não existir, busca no mercado e grava. Se falhar, devolve a última conhecida com aviso. */
export async function ouroDeHoje(): Promise<{ cotacao: Cotacao | null; aviso: string | null }> {
  const hoje = hojeSP()
  const { data: atual } = await supabase.from('cotacoes_ouro').select('*').eq('dia', hoje).maybeSingle()
  if (atual) return { cotacao: atual as Cotacao, aviso: null }

  try {
    const m = await buscarMercado()
    const { data, error } = await supabase
      .from('cotacoes_ouro')
      .insert({ dia: hoje, grama_24k: m.g24.toFixed(2), grama_18k: m.g18.toFixed(2), fonte: `mercado (AwesomeAPI XAU-BRL, ${m.horario})`, conferencia: m.conferencia, manual: false })
      .select('*')
      .single()
    if (!error && data) return { cotacao: data as Cotacao, aviso: null }
    // Outra sócia pode ter gravado ao mesmo tempo
    const { data: deNovo } = await supabase.from('cotacoes_ouro').select('*').eq('dia', hoje).maybeSingle()
    if (deNovo) return { cotacao: deNovo as Cotacao, aviso: null }
    throw new Error('Não foi possível gravar a cotação.')
  } catch (e) {
    const { data: ultima } = await supabase.from('cotacoes_ouro').select('*').order('dia', { ascending: false }).limit(1).maybeSingle()
    const motivo = e instanceof Error ? e.message : 'Erro desconhecido.'
    return {
      cotacao: (ultima as Cotacao) ?? null,
      aviso: ultima
        ? `Não consegui atualizar o ouro de hoje (${motivo}). Mostrando o de ${new Date(ultima.dia + 'T12:00').toLocaleDateString('pt-BR')}. Confira ou informe o valor.`
        : `Não consegui buscar o ouro de hoje (${motivo}). Informe o valor manualmente.`,
    }
  }
}

/** Uma sócia informa o valor do grama 18k de hoje (ex.: preço do fornecedor). */
export async function informarOuroDeHoje(grama18k: number, observacao: string) {
  const hoje = hojeSP()
  const linha = { dia: hoje, grama_18k: grama18k.toFixed(2), fonte: observacao.trim() ? `informado: ${observacao.trim()}` : 'informado pela sócia', manual: true }
  const { data: atual } = await supabase.from('cotacoes_ouro').select('id').eq('dia', hoje).maybeSingle()
  const r = atual
    ? await supabase.from('cotacoes_ouro').update(linha).eq('id', atual.id).select('*').single()
    : await supabase.from('cotacoes_ouro').insert(linha).select('*').single()
  if (r.error) throw r.error
  return r.data as Cotacao
}

/** Volta para o valor de mercado de hoje (desfaz o valor informado). */
export async function voltarParaMercado() {
  const m = await buscarMercado()
  const hoje = hojeSP()
  const { data, error } = await supabase
    .from('cotacoes_ouro')
    .update({ grama_24k: m.g24.toFixed(2), grama_18k: m.g18.toFixed(2), fonte: `mercado (AwesomeAPI XAU-BRL, ${m.horario})`, conferencia: m.conferencia, manual: false })
    .eq('dia', hoje)
    .select('*')
    .single()
  if (error) throw error
  return data as Cotacao
}
