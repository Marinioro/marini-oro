export type Local = 'alessandra' | 'juliana' | 'cliente' | 'ourives' | 'outro'

export const LOCAIS: { valor: Local; rotulo: string; pedeNome?: string }[] = [
  { valor: 'alessandra', rotulo: 'Com a Alessandra' },
  { valor: 'juliana', rotulo: 'Com a Juliana' },
  { valor: 'cliente', rotulo: 'Com uma cliente', pedeNome: 'Nome da cliente' },
  { valor: 'ourives', rotulo: 'No ourives', pedeNome: 'Qual ourives' },
  { valor: 'outro', rotulo: 'Outro lugar', pedeNome: 'Onde' },
]
export const rotuloLocal = (l: string) => LOCAIS.find((x) => x.valor === l)?.rotulo ?? l

export const MOTIVOS_SAIDA = ['devolvida ao dono', 'perdida', 'derretida / refeita', 'outro motivo']

export type ItemEstoque = {
  id: string
  peca_id: string
  quantidade: number
  local: Local
  com_quem: string | null
  cliente_id: string | null
  dono: 'marini' | 'consignado'
  consignante: string | null
  custo_unitario: number | null
  desde: string
  observacao: string | null
  ativo: boolean
  saiu_em: string | null
  motivo_saida: string | null
}

export function ondeEsta(i: Pick<ItemEstoque, 'local' | 'com_quem'>) {
  const base = rotuloLocal(i.local)
  return i.com_quem ? `${base}: ${i.com_quem}` : base
}
