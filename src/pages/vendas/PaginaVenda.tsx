import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { real } from '../../lib/ouro'
import { pct, rotuloCategoria, vezes } from '../../lib/pecas'
import {
  ETAPAS, dataBR, hojeISO, proximaEtapa, rotuloEtapa, rotuloForma, rotuloRecebedora, rotuloVendedora,
  type Etapa, type VendaItem, type VendaResumo,
} from '../../lib/vendas'

export default function PaginaVenda() {
  const { id } = useParams()
  const [v, setV] = useState<VendaResumo | null>(null)
  const [itens, setItens] = useState<VendaItem[]>([])
  const [nomes, setNomes] = useState<Record<string, string>>({})
  const [estado, setEstado] = useState<'carregando' | 'ok' | 'nao-achou'>('carregando')
  const [cancelando, setCancelando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')

  const carregar = () =>
    Promise.all([
      supabase.from('vendas_resumo').select('*').eq('id', id!).maybeSingle(),
      supabase.from('venda_itens').select('*').eq('venda_id', id!).order('ordem'),
      supabase.from('perfis').select('id, nome'),
    ]).then(([vr, it, ps]) => {
      if (!vr.data) return setEstado('nao-achou')
      setV(vr.data as VendaResumo)
      setItens((it.data ?? []) as VendaItem[])
      setNomes(Object.fromEntries((ps.data ?? []).map((p) => [p.id, p.nome])))
      setEstado('ok')
    })
  useEffect(() => { carregar() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function mudarEtapa(item: VendaItem, etapa: Etapa) {
    setErro('')
    const r = await supabase.from('venda_itens')
      .update({ etapa, entregue_em: etapa === 'entregue' ? hojeISO() : null })
      .eq('id', item.id)
    if (r.error) return setErro('Não foi possível mudar a etapa.')
    carregar()
  }
  async function mudarPrevisao(item: VendaItem, data: string) {
    await supabase.from('venda_itens').update({ data_prevista: data || null }).eq('id', item.id)
    carregar()
  }
  async function marcarPagoAoDono(item: VendaItem) {
    if (!window.confirm(`Confirmar que ${real(Number(item.valor_dono))} foi pago a ${item.consignante}?`)) return
    await supabase.from('venda_itens').update({ pago_ao_dono: true }).eq('id', item.id)
    carregar()
  }
  async function cancelar() {
    setErro('')
    if (!motivo.trim()) return setErro('Escreva o motivo do cancelamento.')
    const { error } = await supabase.rpc('cancelar_venda', { venda_id: id, motivo })
    if (error) return setErro('Não foi possível cancelar.')
    setCancelando(false)
    carregar()
  }

  if (estado === 'carregando') return <p className="texto-suave">Carregando…</p>
  if (estado === 'nao-achou' || !v) return <p>Venda não encontrada. <Link to="/vendas">Voltar</Link></p>

  const total = Number(v.total), custo = Number(v.custo), lucro = Number(v.lucro)
  const hoje = hojeISO()

  return (
    <div className="pagina-cliente">
      <Link to="/vendas" className="link-voltar">← Vendas</Link>
      <div className="cabecalho-pagina">
        <h1 className="titulo-pagina">Venda para {v.cliente_nome}</h1>
      </div>
      {v.cancelada && <p className="aviso-erro">Venda cancelada em {dataBR(v.cancelada_em)}: {v.motivo_cancelamento}</p>}
      <p className="texto-suave">
        {dataBR(v.data)} · vendida por {rotuloVendedora(v.vendedora)} · <Link to={`/clientes/${v.cliente_id}`}>ver cliente</Link>
      </p>

      <div className="grade-cartoes">
        <section className="cartao">
          <h2>Valores</h2>
          <div className="quadro-preco vertical">
            <div><span className="rotulo">Total</span><strong>{real(total)}</strong>
              {Number(v.desconto) > 0 && <span className="texto-suave pequeno">soma {real(Number(v.subtotal))} − desconto {v.desconto_tipo === 'percentual' ? `${v.desconto}%` : real(Number(v.desconto))}</span>}
            </div>
            <div><span className="rotulo">Lucro</span><strong>{real(lucro)}</strong><span className="texto-suave pequeno">margem {pct(total > 0 ? lucro / total : null)} · custo {real(custo)} · {vezes(custo > 0 ? total / custo : null)}</span></div>
          </div>
        </section>
        <section className="cartao">
          <h2>Pagamento</h2>
          <dl className="dados">
            <dt>Forma</dt><dd>{rotuloForma(v.forma_pagamento, v.parcelas)}</dd>
            {v.parcelas > 1 && <><dt>Parcela</dt><dd>{real(total / v.parcelas)}</dd></>}
            <dt>Entrou na</dt><dd>{rotuloRecebedora(v.recebedora)}</dd>
          </dl>
          {v.parcelas > 1 && <p className="texto-suave pequeno">O controle de cada parcela vem na parte "Parcelas".</p>}
          {v.observacao && <p className="anotacoes">{v.observacao}</p>}
        </section>
      </div>

      <section className="cartao" style={{ marginTop: 14 }}>
        <h2>Peças</h2>
        {erro && <p className="aviso-erro">{erro}</p>}
        <ul className="lista-simples">
          {itens.map((it) => {
            const atrasada = it.sob_encomenda && it.etapa !== 'entregue' && it.data_prevista && it.data_prevista < hoje
            const prox = it.etapa ? proximaEtapa(it.etapa) : null
            return (
              <li key={it.id} className="item-venda">
                <div className="referencia-topo">
                  <span>
                    <strong>{it.quantidade > 1 ? `${it.quantidade}× ` : ''}{it.descricao}</strong>
                    {it.peca_id && <> · <Link to={`/pecas/${it.peca_id}`} className="pequeno">ver peça</Link></>}
                  </span>
                  <strong>{real(Number(it.preco_unitario) * it.quantidade)}</strong>
                </div>
                <span className="texto-suave pequeno">
                  {it.origem === 'catalogo' ? 'Do catálogo' : it.origem === 'estoque' ? 'Do estoque' : 'Peça nova'}
                  {' · custo '}{real(Number(it.custo_unitario) * it.quantidade)}
                  {it.custo_detalhe?.length > 0 && ` (${it.custo_detalhe.map((c) => `${rotuloCategoria(c.categoria)} ${real(Number(c.total), 0)}`).join(' + ')})`}
                </span>
                {it.consignante && (
                  <span className={`pequeno bloco ${it.pago_ao_dono ? 'texto-suave' : 'aviso-velho'}`}>
                    Consignado de {it.consignante}: {it.pago_ao_dono ? 'já pago' : `pagar ${real(Number(it.valor_dono))}`}
                    {!it.pago_ao_dono && !v.cancelada && <> · <button type="button" className="botao-texto pequeno" onClick={() => marcarPagoAoDono(it)}>marcar como pago</button></>}
                  </span>
                )}
                {it.sob_encomenda && (
                  <div className="etapas">
                    <div className="trilha" aria-label={`Etapa: ${rotuloEtapa(it.etapa)}`}>
                      {ETAPAS.map((e) => {
                        const i = ETAPAS.findIndex((x) => x.valor === it.etapa)
                        const j = ETAPAS.findIndex((x) => x.valor === e.valor)
                        return <span key={e.valor} className={`passo ${j <= i ? 'feito' : ''} ${j === i ? 'atual' : ''}`}>{e.rotulo}</span>
                      })}
                    </div>
                    <span className={`pequeno ${atrasada ? 'aviso-velho' : 'texto-suave'}`}>
                      {it.etapa === 'entregue'
                        ? `Entregue em ${dataBR(it.entregue_em)}`
                        : <>Previsão: <input type="date" className="data-inline" value={it.data_prevista ?? ''} onChange={(e) => mudarPrevisao(it, e.target.value)} disabled={v.cancelada} />{atrasada ? ' · atrasada' : ''}</>}
                      {it.ourives ? ` · ourives: ${it.ourives}` : ''}
                    </span>
                    {prox && !v.cancelada && (
                      <span className="acoes-linha">
                        <button type="button" className="botao botao-pequeno" onClick={() => mudarEtapa(it, prox)}>Passar para "{rotuloEtapa(prox)}"</button>
                        {it.etapa !== 'pedido' && (
                          <button type="button" className="botao-texto pequeno" onClick={() => mudarEtapa(it, ETAPAS[ETAPAS.findIndex((x) => x.valor === it.etapa) - 1].valor)}>voltar etapa</button>
                        )}
                      </span>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      {!v.cancelada && (
        <div style={{ marginTop: 14 }}>
          {cancelando ? (
            <div className="cartao formulario">
              <p>Cancelar a venda não apaga nada: ela fica marcada como cancelada e as peças que saíram do estoque voltam para ele.</p>
              <label>Motivo<input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="ex.: cliente desistiu" /></label>
              <span className="acoes-linha">
                <button type="button" className="botao botao-pequeno" onClick={cancelar}>Confirmar cancelamento</button>
                <button type="button" className="botao-texto" onClick={() => setCancelando(false)}>Voltar</button>
              </span>
            </div>
          ) : (
            <button type="button" className="botao-texto" onClick={() => setCancelando(true)}>Cancelar esta venda</button>
          )}
        </div>
      )}

      <p className="texto-suave pequeno rodape-registro">
        Registrada em {new Date(v.criado_em).toLocaleDateString('pt-BR')}{v.criado_por && nomes[v.criado_por] ? ` por ${nomes[v.criado_por]}` : ''}
      </p>
    </div>
  )
}
