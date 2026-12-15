import { supabase } from './supabase'

export type TipoData = 'aniversario' | 'aniversario_conjuge' | 'casamento' | 'outra'

export type DataEspecial = {
  id?: string
  tipo: TipoData
  descricao: string | null
  dia: number
  mes: number
  ano: number | null
}

export type Mao = 'direita' | 'esquerda'
export type Dedo = 'polegar' | 'indicador' | 'medio' | 'anelar' | 'minimo'
export type Aro = { mao: Mao | null; dedo: Dedo | null; aro: string }

export const DEDOS: { valor: Dedo; rotulo: string }[] = [
  { valor: 'anelar', rotulo: 'Anelar' },
  { valor: 'medio', rotulo: 'Médio' },
  { valor: 'indicador', rotulo: 'Indicador' },
  { valor: 'minimo', rotulo: 'Mínimo' },
  { valor: 'polegar', rotulo: 'Polegar' },
]

/** Ex.: "Anelar direito: aro 16". */
export function textoAro(a: Aro) {
  const dedo = DEDOS.find((d) => d.valor === a.dedo)?.rotulo
  const mao = a.mao === 'direita' ? 'direito' : a.mao === 'esquerda' ? 'esquerdo' : ''
  const onde = [dedo, mao].filter(Boolean).join(' ')
  return `${onde ? onde + ': ' : ''}aro ${a.aro}`
}

export type Cliente = {
  id: string
  nome: string
  whatsapp: string | null
  instagram: string | null
  email: string | null
  cidade: string | null
  como_chegou: string | null
  indicada_por_nome: string | null
  conjuge_nome: string | null
  metais: string[]
  aros: Aro[]
  pedras_favoritas: string | null
  anotacoes: string | null
  criado_em: string
  criado_por: string | null
  atualizado_em: string
  atualizado_por: string | null
}

export type ProximaData = {
  data_id: string
  cliente_id: string
  cliente_nome: string
  tipo: TipoData
  descricao: string | null
  conjuge_nome: string | null
  proxima: string
  faltam: number
  anos: number | null
}

export const METAIS = ['amarelo', 'branco', 'rosé'] as const

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function nomeDaData(d: { tipo: TipoData; descricao: string | null }, conjuge?: string | null) {
  switch (d.tipo) {
    case 'aniversario': return 'Aniversário'
    case 'aniversario_conjuge': return conjuge ? `Aniversário de ${conjuge}` : 'Aniversário do marido/esposa'
    case 'casamento': return 'Aniversário de casamento'
    default: return d.descricao?.trim() || 'Data especial'
  }
}

export function textoDia(d: { dia: number; mes: number; ano?: number | null }) {
  return `${d.dia} de ${MESES[d.mes - 1]}${d.ano ? ` de ${d.ano}` : ''}`
}

export function textoFaltam(n: number) {
  if (n === 0) return 'hoje'
  if (n === 1) return 'amanhã'
  return `em ${n} dias`
}

/** Link para abrir conversa no WhatsApp (assume Brasil quando não há código do país). */
export function linkWhatsapp(numero: string | null) {
  if (!numero) return null
  let d = numero.replace(/\D/g, '')
  if (d.length < 10) return null
  if (d.length <= 11) d = '55' + d
  return `https://wa.me/${d}`
}

export function linkInstagram(usuario: string | null) {
  if (!usuario) return null
  const u = usuario.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '')
  return u ? `https://instagram.com/${u}` : null
}

/** Para buscar sem se importar com acentos e maiúsculas. */
export function normalizar(t: string) {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

export async function buscarProximasDatas(dias = 30) {
  const { data, error } = await supabase.rpc('proximas_datas', { dias })
  if (error) throw error
  return (data ?? []) as ProximaData[]
}
