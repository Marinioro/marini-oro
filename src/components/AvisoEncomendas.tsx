import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { hojeISO } from '../lib/vendas'

/** No Início: quantas encomendas estão em andamento e quantas atrasadas. */
export default function AvisoEncomendas() {
  const [abertas, setAbertas] = useState(0)
  const [atrasadas, setAtrasadas] = useState(0)

  useEffect(() => {
    supabase.from('venda_itens').select('data_prevista, venda:vendas(cancelada)').eq('sob_encomenda', true).neq('etapa', 'entregue')
      .then(({ data }) => {
        const l = ((data ?? []) as unknown as { data_prevista: string | null; venda: { cancelada: boolean } | null }[]).filter((x) => !x.venda?.cancelada)
        const h = hojeISO()
        setAbertas(l.length)
        setAtrasadas(l.filter((x) => x.data_prevista && x.data_prevista < h).length)
      })
  }, [])

  if (!abertas) return null
  return (
    <Link to="/encomendas" className={`cartao cartao-link aviso-encomendas ${atrasadas ? 'tem-atraso' : ''}`}>
      <strong>{abertas} encomenda(s) em andamento</strong>
      {atrasadas > 0 && <span className="aviso-velho"> · {atrasadas} atrasada(s)</span>}
    </Link>
  )
}
