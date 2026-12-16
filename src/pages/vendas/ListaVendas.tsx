import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { real } from '../../lib/ouro'
import { pct } from '../../lib/pecas'
import { dataBR, hojeISO, rotuloForma, rotuloVendedora, type VendaResumo } from '../../lib/vendas'

type Periodo = 'mes' | 'mes_passado' | 'ano' | 'tudo' | 'escolher'

function intervalo(p: Periodo, de: string, ate: string): [string, string] {
  const h = hojeISO()
  const [a, m] = h.split('-').map(Number)
  const dois = (n: number) => String(n).padStart(2, '0')
  const fimDoMes = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10)
  if (p === 'mes') return [`${a}-${dois(m)}-01`, fimDoMes(a, m)]
  if (p === 'mes_passado') { const am = m === 1 ? a - 1 : a; const mm = m === 1 ? 12 : m - 1; return [`${am}-${dois(mm)}-01`, fimDoMes(am, mm)] }
  if (p === 'ano') return [`${a}-01-01`, `${a}-12-31`]
  if (p === 'escolher') return [de || '1900-01-01', ate || '2999-12-31']
  return ['1900-01-01', '2999-12-31']
}

export default function ListaVendas() {
  const [vendas, setVendas] = useState<VendaResumo[] | null>(null)
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')

  useEffect(() => {
    supabase.from('vendas_resumo').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false })
      .then(({ data }) => setVendas((data ?? []) as VendaResumo[]))
  }, [])

  const [ini, fim] = intervalo(periodo, de, ate)
  const doPeriodo = useMemo(() => (vendas ?? []).filter((v) => v.data >= ini && v.data <= fim), [vendas, ini, fim])
  const validas = doPeriodo.filter((v) => !v.cancelada)
  const soma = (f: (v: VendaResumo) => number, lista = validas) => lista.reduce((s, v) => s + f(v), 0)
  const vendido = soma((v) => Number(v.total))
  const lucro = soma((v) => Number(v.lucro))
  const porVendedora = (['alessandra', 'juliana', 'as_duas'] as const).map((p) => {
    const l = validas.filter((v) => v.vendedora === p)
    return { p, qtd: l.length, vendido: soma((v) => Number(v.total), l), lucro: soma((v) => Number(v.lucro), l) }
  }).filter((x) => x.qtd > 0)

  return (
    <div>
      <div className="cabecalho-pagina">
        <h1 className="titulo-pagina">Vendas</h1>
        <Link to="/vendas/nova" className="botao botao-pequeno">+ Nova venda</Link>
      </div>

      <div className="opcoes" style={{ margin: '8px 0 12px' }}>
        {([['mes', 'Este mês'], ['mes_passado', 'Mês passado'], ['ano', 'Este ano'], ['tudo', 'Tudo'], ['escolher', 'Escolher datas']] as const).map(([k, r]) => (
          <button type="button" key={k} className={`chip ${periodo === k ? 'ativo' : ''}`} onClick={() => setPeriodo(k)}>{r}</button>
        ))}
      </div>
      {periodo === 'escolher' && (
        <div className="grade-2 cartao" style={{ marginBottom: 12 }}>
          <label>De<input type="date" value={de} onChange={(e) => setDe(e.target.value)} /></label>
          <label>Até<input type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></label>
        </div>
      )}

      <div className="grade-cartoes resumo-vendas">
        <section className="cartao"><span className="rotulo">Vendido</span><strong className="numero-grande">{real(vendido, 0)}</strong><span className="texto-suave pequeno">{validas.length} venda(s)</span></section>
        <section className="cartao"><span className="rotulo">Lucro</span><strong className="numero-grande">{real(lucro, 0)}</strong><span className="texto-suave pequeno">margem {pct(vendido > 0 ? lucro / vendido : null)}</span></section>
        {porVendedora.length > 0 && (
          <section className="cartao">
            <span className="rotulo">Por quem vendeu</span>
            <ul className="lista-simples">
              {porVendedora.map((x) => <li key={x.p}><strong>{rotuloVendedora(x.p)}</strong>: {real(x.vendido, 0)} <span className="texto-suave pequeno">({x.qtd} · lucro {real(x.lucro, 0)})</span></li>)}
            </ul>
          </section>
        )}
      </div>
      <p className="texto-suave pequeno">O lucro aqui é venda menos custo das peças. As despesas da marca (fotógrafa, caixas…) entram numa parte futura.</p>

      <div className="cartao" style={{ marginTop: 12 }}>
        {vendas === null && <p className="texto-suave">Carregando…</p>}
        {vendas && doPeriodo.length === 0 && <p className="texto-suave">Nenhuma venda neste período.</p>}
        <ul className="lista-clientes">
          {doPeriodo.map((v) => (
            <li key={v.id}>
              <Link to={`/vendas/${v.id}`} className={`linha-cliente ${v.cancelada ? 'cancelada' : ''}`}>
                <span className="data-venda">{dataBR(v.data).slice(0, 5)}</span>
                <span style={{ flex: 1 }}>
                  <strong>{v.cliente_nome}</strong>
                  <span className="texto-suave pequeno bloco">
                    {v.qtd_itens} peça(s) · {rotuloForma(v.forma_pagamento, v.parcelas)} · {rotuloVendedora(v.vendedora)}
                    {v.tem_encomenda_aberta ? ' · encomenda em andamento' : ''}{v.cancelada ? ' · CANCELADA' : ''}
                  </span>
                </span>
                <span className="valor-venda">{real(Number(v.total), 0)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
