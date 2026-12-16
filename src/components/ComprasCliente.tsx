import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { real } from '../lib/ouro'
import { dataBR, rotuloEtapa, type VendaItem, type VendaResumo } from '../lib/vendas'

/** Compras de uma cliente, da mais nova para a mais antiga, com a última em destaque. */
export default function ComprasCliente({ clienteId }: { clienteId: string }) {
  const [vendas, setVendas] = useState<VendaResumo[] | null>(null)
  const [itens, setItens] = useState<Record<string, VendaItem[]>>({})

  useEffect(() => {
    supabase.from('vendas_resumo').select('*').eq('cliente_id', clienteId).order('data', { ascending: false })
      .then(async ({ data }) => {
        const vs = (data ?? []) as VendaResumo[]
        setVendas(vs)
        if (!vs.length) return
        const { data: its } = await supabase.from('venda_itens').select('*').in('venda_id', vs.map((v) => v.id)).order('ordem')
        const porVenda: Record<string, VendaItem[]> = {}
        for (const i of (its ?? []) as VendaItem[]) (porVenda[i.venda_id] ??= []).push(i)
        setItens(porVenda)
      })
  }, [clienteId])

  const validas = (vendas ?? []).filter((v) => !v.cancelada)
  const totalGasto = validas.reduce((s, v) => s + Number(v.total), 0)

  return (
    <section className="cartao compras" style={{ marginTop: 14 }}>
      <div className="cabecalho-pagina">
        <h2>Compras</h2>
        <Link to={`/vendas/nova?cliente=${clienteId}`} className="botao botao-pequeno">+ Nova venda</Link>
      </div>
      {vendas === null && <p className="texto-suave">Carregando…</p>}
      {vendas?.length === 0 && <p className="texto-suave">Nenhuma compra ainda.</p>}
      {validas.length > 0 && (
        <p className="texto-suave pequeno">{validas.length} compra(s) · {real(totalGasto, 0)} no total · última em {dataBR(validas[0].data)}</p>
      )}
      <ul className="lista-simples">
        {(vendas ?? []).map((v, k) => (
          <li key={v.id} className={k === 0 && !v.cancelada ? 'ultima-compra' : ''}>
            <Link to={`/vendas/${v.id}`} className="linha-compra">
              <span>
                {k === 0 && !v.cancelada && <span className="selo">última compra</span>}
                <strong className="bloco">{(itens[v.id] ?? []).map((i) => i.descricao).join(', ') || 'Venda'}</strong>
                <span className="texto-suave pequeno">
                  {dataBR(v.data)}
                  {(itens[v.id] ?? []).filter((i) => i.sob_encomenda && i.etapa !== 'entregue').map((i) => ` · ${rotuloEtapa(i.etapa)}`).join('')}
                  {v.cancelada ? ' · cancelada' : ''}
                </span>
              </span>
              <strong>{real(Number(v.total), 0)}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
