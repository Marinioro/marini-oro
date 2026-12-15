import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { real } from '../../lib/ouro'
import { rotuloTipo } from '../../lib/pecas'
import { LOCAIS, ondeEsta, type ItemEstoque } from '../../lib/estoque'
import AvisoEstoque from '../../components/AvisoEstoque'

type Linha = ItemEstoque & { peca: { nome: string; tipo: string } | null }

export default function Estoque() {
  const [itens, setItens] = useState<Linha[] | null>(null)
  const [custos, setCustos] = useState<Record<string, number>>({})
  const [filtro, setFiltro] = useState('')

  useEffect(() => {
    Promise.all([
      supabase.from('estoque_itens').select('*, peca:pecas(nome, tipo)').eq('ativo', true).order('desde'),
      supabase.from('pecas_resumo').select('id, custo_total'),
    ]).then(([it, pr]) => {
      setItens((it.data ?? []) as Linha[])
      setCustos(Object.fromEntries((pr.data ?? []).map((p) => [p.id, Number(p.custo_total)])))
    })
  }, [])

  const custoDe = (i: Linha) => (i.custo_unitario != null ? Number(i.custo_unitario) : custos[i.peca_id] ?? 0) * i.quantidade
  const resumo = useMemo(() => {
    const porLocal: Record<string, number> = {}
    const porConsignante: Record<string, number> = {}
    let unidades = 0, valor = 0, consignado = 0
    for (const i of itens ?? []) {
      unidades += i.quantidade
      valor += custoDe(i)
      porLocal[i.local] = (porLocal[i.local] ?? 0) + i.quantidade
      if (i.dono === 'consignado') {
        consignado += custoDe(i)
        porConsignante[i.consignante ?? '?'] = (porConsignante[i.consignante ?? '?'] ?? 0) + custoDe(i)
      }
    }
    return { porLocal, porConsignante, unidades, valor, consignado }
  }, [itens, custos]) // eslint-disable-line react-hooks/exhaustive-deps

  const visiveis = (itens ?? []).filter((i) => !filtro || i.local === filtro)

  return (
    <div>
      <h1 className="titulo-pagina">Estoque</h1>
      <p className="texto-suave">Peças prontas: onde estão e de quem são. Para lançar, abra a peça em "Peças".</p>

      <AvisoEstoque />

      <div className="grade-cartoes">
        <section className="cartao">
          <span className="rotulo">Unidades em estoque</span>
          <strong className="numero-grande">{resumo.unidades}</strong>
        </section>
        <section className="cartao">
          <span className="rotulo">Valor pelo custo</span>
          <strong className="numero-grande">{real(resumo.valor, 0)}</strong>
          {resumo.consignado > 0 && <span className="texto-suave pequeno">{real(resumo.consignado, 0)} é consignado</span>}
        </section>
        {Object.keys(resumo.porConsignante).length > 0 && (
          <section className="cartao">
            <span className="rotulo">Consignado, por dono</span>
            <ul className="lista-simples">
              {Object.entries(resumo.porConsignante).map(([k, v]) => <li key={k}>{k}: <strong>{real(v, 0)}</strong></li>)}
            </ul>
          </section>
        )}
      </div>

      <div className="cartao" style={{ marginTop: 14 }}>
        <div className="opcoes" style={{ marginBottom: 8 }}>
          <button type="button" className={`chip ${!filtro ? 'ativo' : ''}`} onClick={() => setFiltro('')}>Todos ({resumo.unidades})</button>
          {LOCAIS.filter((l) => resumo.porLocal[l.valor]).map((l) => (
            <button type="button" key={l.valor} className={`chip ${filtro === l.valor ? 'ativo' : ''}`} onClick={() => setFiltro(filtro === l.valor ? '' : l.valor)}>
              {l.rotulo} ({resumo.porLocal[l.valor]})
            </button>
          ))}
        </div>
        {itens === null && <p className="texto-suave">Carregando…</p>}
        {itens?.length === 0 && <p className="texto-suave">Nada em estoque. Para lançar, abra uma peça e toque em "+ Adicionar ao estoque".</p>}
        <ul className="lista-clientes">
          {visiveis.map((i) => (
            <li key={i.id}>
              <Link to={`/pecas/${i.peca_id}`} className="linha-cliente">
                <span className="avatar" aria-hidden="true">{i.quantidade}</span>
                <span>
                  <strong>{i.peca?.nome ?? 'Peça'}</strong>
                  <span className="texto-suave pequeno bloco">
                    {rotuloTipo(i.peca?.tipo ?? '')} · {ondeEsta(i)} · {i.dono === 'marini' ? 'da Marini' : `consignado (${i.consignante})`} · {real(custoDe(i), 0)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
