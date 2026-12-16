import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { normalizar } from '../../lib/clientes'
import { ouroDeHoje, real } from '../../lib/ouro'
import { CATEGORIAS, MARKUP_PADRAO, calcularPreco, numeroBR, paraCampo, pct, totalCusto, vezes, type Categoria } from '../../lib/pecas'
import { ondeEsta, type ItemEstoque } from '../../lib/estoque'
import {
  FORMAS, RECEBEDORAS, VENDEDORAS, hojeISO, pessoaDoPerfil, valorDesconto,
  type FormaPagamento, type Origem, type Recebedora, type Vendedora,
} from '../../lib/vendas'
import FormCliente from '../clientes/FormCliente'

type LinhaCusto = { chave: string; categoria: Categoria; descricao: string; gramas: string; preco_grama: string; valor: string }
type ItemForm = {
  chave: string
  origem: Origem
  peca_id: string | null
  estoque_item_id: string | null
  descricao: string
  quantidade: string
  preco: string
  custo: string                 // custo por unidade (catálogo/estoque)
  linhas: LinhaCusto[]          // só para peça nova
  consignante: string | null
  onde: string | null
  sob_encomenda: boolean
  data_prevista: string
  ourives: string
  detalhe: { categoria: string; descricao?: string | null; total: number }[]
}
type PecaResumo = { id: string; nome: string; tipo: string; markup: number; preco_venda: number | null; custo_total: number }
type EstoqueLinha = ItemEstoque & { peca: { nome: string } | null }

const chave = () => crypto.randomUUID()
const custoLinhas = (ls: LinhaCusto[]) =>
  ls.reduce((s, l) => s + (l.categoria === 'ouro' ? totalCusto({ categoria: 'ouro', gramas: numeroBR(l.gramas), preco_grama: numeroBR(l.preco_grama), quantidade: 1, valor_unitario: null }) : numeroBR(l.valor) ?? 0), 0)
const custoItem = (it: ItemForm) => (it.origem === 'nova' ? custoLinhas(it.linhas) : numeroBR(it.custo) ?? 0)

export default function NovaVenda() {
  const navegar = useNavigate()
  const [params] = useSearchParams()
  const { perfil } = useAuth()

  // Cliente
  const [clientes, setClientes] = useState<{ id: string; nome: string; whatsapp: string | null }[]>([])
  const [clienteId, setClienteId] = useState<string | null>(params.get('cliente'))
  const [buscaCliente, setBuscaCliente] = useState('')
  const [criandoCliente, setCriandoCliente] = useState(false)

  // Itens
  const [itens, setItens] = useState<ItemForm[]>([])
  const [escolhendo, setEscolhendo] = useState<'catalogo' | 'estoque' | null>(null)
  const [pecas, setPecas] = useState<PecaResumo[]>([])
  const [estoque, setEstoque] = useState<EstoqueLinha[]>([])
  const [buscaPeca, setBuscaPeca] = useState('')
  const [ouroHoje, setOuroHoje] = useState<number | null>(null)

  // Venda
  const [descontoTipo, setDescontoTipo] = useState<'valor' | 'percentual'>('valor')
  const [desconto, setDesconto] = useState('')
  const [forma, setForma] = useState<FormaPagamento>('pix_vista')
  const [parcelas, setParcelas] = useState('2')
  const [recebedora, setRecebedora] = useState<Recebedora | null>(null)
  const [vendedora, setVendedora] = useState<Vendedora | null>(null)
  const [data, setData] = useState(hojeISO())
  const [observacao, setObservacao] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const carregarClientes = () =>
    supabase.from('clientes').select('id, nome, whatsapp').order('nome').then(({ data }) => setClientes(data ?? []))

  useEffect(() => {
    carregarClientes()
    supabase.from('pecas_resumo').select('id, nome, tipo, markup, preco_venda, custo_total').eq('ativa', true).order('nome')
      .then(({ data }) => setPecas((data ?? []).map((p) => ({ ...p, custo_total: Number(p.custo_total) })) as PecaResumo[]))
    supabase.from('estoque_itens').select('*, peca:pecas(nome)').eq('ativo', true).order('desde')
      .then(({ data }) => setEstoque((data ?? []) as EstoqueLinha[]))
    ouroDeHoje().then(({ cotacao }) => setOuroHoje(cotacao ? Number(cotacao.grama_18k) : null))
  }, [])

  useEffect(() => {
    const p = pessoaDoPerfil(perfil?.nome)
    if (p) {
      setVendedora((v) => v ?? p)
      setRecebedora((r) => r ?? p)
    }
  }, [perfil])

  const cliente = clientes.find((c) => c.id === clienteId) ?? null
  const sugestoes = useMemo(() => {
    const b = normalizar(buscaCliente)
    if (!b) return []
    return clientes.filter((c) => normalizar(c.nome).includes(b)).slice(0, 6)
  }, [clientes, buscaCliente])

  // Totais
  const subtotal = itens.reduce((s, it) => s + (numeroBR(it.preco) ?? 0) * (Number(it.quantidade) || 1), 0)
  const custo = itens.reduce((s, it) => s + custoItem(it) * (Number(it.quantidade) || 1), 0)
  const desc = valorDesconto(subtotal, descontoTipo, numeroBR(desconto) ?? 0)
  const total = Math.round((subtotal - desc) * 100) / 100
  const lucro = total - custo
  const margem = total > 0 ? lucro / total : null
  const abaixo = custo > 0 && total < custo * MARKUP_PADRAO - 0.005
  const usadas = new Set(itens.map((i) => i.estoque_item_id).filter(Boolean))

  const mudaItem = (k: string, campo: keyof ItemForm, valor: string | boolean) =>
    setItens((xs) => xs.map((x) => (x.chave === k ? { ...x, [campo]: valor } : x)))
  const mudaLinha = (k: string, lk: string, campo: keyof LinhaCusto, valor: string) =>
    setItens((xs) => xs.map((x) => (x.chave !== k ? x : { ...x, linhas: x.linhas.map((l) => (l.chave === lk ? { ...l, [campo]: valor } : l)) })))

  async function adicionarDoCatalogo(p: PecaResumo) {
    const { data: linhas } = await supabase.from('pecas_custos').select('categoria, descricao, total').eq('peca_id', p.id).order('ordem')
    const pr = calcularPreco(p.custo_total, Number(p.markup), p.preco_venda == null ? null : Number(p.preco_venda))
    setItens((xs) => [...xs, {
      chave: chave(), origem: 'catalogo', peca_id: p.id, estoque_item_id: null, descricao: p.nome, quantidade: '1',
      preco: paraCampo(pr.preco), custo: paraCampo(p.custo_total), linhas: [], consignante: null, onde: null,
      sob_encomenda: true, data_prevista: '', ourives: '',
      detalhe: (linhas ?? []).map((l) => ({ categoria: l.categoria, descricao: l.descricao, total: Number(l.total) })),
    }])
    setEscolhendo(null); setBuscaPeca('')
  }

  async function adicionarDoEstoque(e: EstoqueLinha) {
    const p = pecas.find((x) => x.id === e.peca_id)
    const custoUn = e.custo_unitario != null ? Number(e.custo_unitario) : p?.custo_total ?? 0
    const pr = p ? calcularPreco(p.custo_total, Number(p.markup), p.preco_venda == null ? null : Number(p.preco_venda)) : null
    setItens((xs) => [...xs, {
      chave: chave(), origem: 'estoque', peca_id: e.peca_id, estoque_item_id: e.id, descricao: e.peca?.nome ?? 'Peça do estoque',
      quantidade: '1', preco: pr ? paraCampo(pr.preco) : '', custo: paraCampo(custoUn), linhas: [],
      consignante: e.dono === 'consignado' ? e.consignante : null, onde: ondeEsta(e),
      sob_encomenda: false, data_prevista: '', ourives: '', detalhe: [{ categoria: 'estoque', descricao: e.dono === 'consignado' ? `consignado de ${e.consignante}` : 'custo da peça', total: custoUn }],
    }])
    setEscolhendo(null); setBuscaPeca('')
  }

  function adicionarNova() {
    setItens((xs) => [...xs, {
      chave: chave(), origem: 'nova', peca_id: null, estoque_item_id: null, descricao: '', quantidade: '1', preco: '', custo: '',
      linhas: [{ chave: chave(), categoria: 'ouro', descricao: '', gramas: '', preco_grama: ouroHoje ? paraCampo(ouroHoje) : '', valor: '' }],
      consignante: null, onde: null, sob_encomenda: true, data_prevista: '', ourives: '', detalhe: [],
    }])
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!clienteId) return setErro('Escolha a cliente (ou cadastre uma nova). Toda venda precisa de cliente.')
    if (!itens.length) return setErro('Acrescente pelo menos uma peça.')
    for (const it of itens) {
      if (!it.descricao.trim()) return setErro('Descreva cada peça da venda.')
      if (numeroBR(it.preco) == null) return setErro(`Coloque o preço de "${it.descricao}".`)
      if (!(Number(it.quantidade) >= 1)) return setErro(`Confira a quantidade de "${it.descricao}".`)
    }
    if (!vendedora) return setErro('Diga quem vendeu.')
    if (!recebedora) return setErro('Diga em que conta o dinheiro entrou.')
    const parcelado = FORMAS.find((f) => f.valor === forma)?.parcelado
    const nParcelas = parcelado ? Number(parcelas) : 1
    if (parcelado && !(nParcelas >= 2 && nParcelas <= 36)) return setErro('Diga em quantas vezes (de 2 a 36).')

    setSalvando(true)
    const venda = {
      cliente_id: clienteId, data, vendedora, recebedora, forma_pagamento: forma, parcelas: nParcelas,
      desconto_tipo: descontoTipo, desconto: numeroBR(desconto) ?? 0, total, observacao,
    }
    const itensDb = itens.map((it) => ({
      origem: it.origem, peca_id: it.peca_id, estoque_item_id: it.estoque_item_id, descricao: it.descricao.trim(),
      quantidade: Number(it.quantidade) || 1, preco_unitario: numeroBR(it.preco), custo_unitario: Math.round(custoItem(it) * 100) / 100,
      custo_detalhe: it.origem === 'nova'
        ? it.linhas.map((l) => ({ categoria: l.categoria, descricao: l.categoria === 'ouro' ? `${l.gramas} g × ${l.preco_grama}` : l.descricao, total: l.categoria === 'ouro' ? (numeroBR(l.gramas) ?? 0) * (numeroBR(l.preco_grama) ?? 0) : numeroBR(l.valor) ?? 0 }))
        : it.detalhe,
      sob_encomenda: it.sob_encomenda, etapa: it.sob_encomenda ? 'pedido' : null,
      data_prevista: it.sob_encomenda ? it.data_prevista || null : null, ourives: it.ourives,
    }))
    const { data: id, error } = await supabase.rpc('registrar_venda', { venda, itens: itensDb })
    setSalvando(false)
    if (error || !id) return setErro(error?.message?.includes('estoque') ? error.message : 'Não foi possível salvar a venda. Verifique a internet e tente de novo.')
    navegar(`/vendas/${id}`, { replace: true })
  }

  return (
    <div className="form-cliente">
      <h1 className="titulo-pagina">Nova venda</h1>

      {/* 1. Cliente: fica fora do formulário da venda, porque o cadastro de cliente tem o próprio formulário */}
      <section className="cartao bloco-form">
        <h2 className="legenda">1. Cliente *</h2>
        {cliente ? (
          <div className="cliente-escolhida">
            <span className="avatar" aria-hidden="true">{cliente.nome[0]?.toUpperCase()}</span>
            <strong>{cliente.nome}</strong>
            <button type="button" className="botao-texto" onClick={() => { setClienteId(null); setBuscaCliente('') }}>Trocar</button>
          </div>
        ) : criandoCliente ? (
          <div className="cliente-nova">
            <FormCliente
              aoSalvar={async (id) => { await carregarClientes(); setClienteId(id); setCriandoCliente(false) }}
              aoCancelar={() => setCriandoCliente(false)}
            />
          </div>
        ) : (
          <>
            <input type="search" placeholder="Buscar cliente pelo nome" value={buscaCliente} onChange={(e) => setBuscaCliente(e.target.value)} aria-label="Buscar cliente" />
            {sugestoes.length > 0 && (
              <ul className="lista-escolha">
                {sugestoes.map((c) => (
                  <li key={c.id}><button type="button" onClick={() => setClienteId(c.id)}>{c.nome}{c.whatsapp ? <span className="texto-suave pequeno"> · {c.whatsapp}</span> : null}</button></li>
                ))}
              </ul>
            )}
            {buscaCliente && sugestoes.length === 0 && <p className="texto-suave pequeno">Nenhuma cliente com esse nome.</p>}
            <div className="opcoes"><button type="button" className="chip" onClick={() => setCriandoCliente(true)}>+ Nova cliente</button></div>
          </>
        )}
      </section>

      <form onSubmit={salvar} className="form-cliente">
      {/* 2. Peças */}
      <fieldset className="cartao">
        <legend>2. Peças</legend>
        {itens.map((it) => {
          const cu = custoItem(it)
          const pr = numeroBR(it.preco) ?? 0
          const pc = pecas.find((p) => p.id === it.peca_id)
          return (
            <div key={it.chave} className="linha-custo">
              <div className="linha-custo-topo">
                <strong>{it.origem === 'catalogo' ? 'Do catálogo' : it.origem === 'estoque' ? 'Do estoque' : 'Peça nova (encomenda)'}</strong>
                <button type="button" className="botao-texto pequeno" onClick={() => setItens(itens.filter((x) => x.chave !== it.chave))}>Tirar</button>
              </div>
              {it.onde && <span className="texto-suave pequeno">Estava: {it.onde}{it.consignante ? ` · consignado de ${it.consignante}: pagar ${real(cu)} ao dono` : ''}</span>}
              <label>Descrição<input value={it.descricao} onChange={(e) => mudaItem(it.chave, 'descricao', e.target.value)} placeholder="ex.: solitário 40 pontos, ouro amarelo, aro 14" /></label>

              {it.origem === 'nova' && (
                <div className="custos-rapidos">
                  <span className="rotulo">Custo</span>
                  {it.linhas.map((l) => (
                    <div key={l.chave} className="linha-aro">
                      <select value={l.categoria} onChange={(e) => mudaLinha(it.chave, l.chave, 'categoria', e.target.value)} aria-label="Tipo de custo">
                        {CATEGORIAS.map((c) => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}
                      </select>
                      {l.categoria === 'ouro' ? (
                        <>
                          <input inputMode="decimal" placeholder="gramas" value={l.gramas} onChange={(e) => mudaLinha(it.chave, l.chave, 'gramas', e.target.value)} aria-label="Gramas" />
                          <input inputMode="decimal" placeholder="R$/g" value={l.preco_grama} onChange={(e) => mudaLinha(it.chave, l.chave, 'preco_grama', e.target.value)} aria-label="Preço do grama" />
                        </>
                      ) : (
                        <>
                          <input placeholder={CATEGORIAS.find((c) => c.valor === l.categoria)?.dica} value={l.descricao} onChange={(e) => mudaLinha(it.chave, l.chave, 'descricao', e.target.value)} aria-label="O que é" />
                          <input inputMode="decimal" placeholder="R$" value={l.valor} onChange={(e) => mudaLinha(it.chave, l.chave, 'valor', e.target.value)} aria-label="Valor" />
                        </>
                      )}
                      <button type="button" className="botao-texto" onClick={() => setItens((xs) => xs.map((x) => (x.chave !== it.chave ? x : { ...x, linhas: x.linhas.filter((y) => y.chave !== l.chave) })))} aria-label="Tirar linha">Tirar</button>
                    </div>
                  ))}
                  <div className="opcoes">
                    {CATEGORIAS.map((c) => (
                      <button type="button" key={c.valor} className="chip" onClick={() => setItens((xs) => xs.map((x) => (x.chave !== it.chave ? x : { ...x, linhas: [...x.linhas, { chave: chave(), categoria: c.valor, descricao: '', gramas: '', preco_grama: c.valor === 'ouro' && ouroHoje ? paraCampo(ouroHoje) : '', valor: '' }] })))}>+ {c.rotulo}</button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grade-3">
                {it.origem !== 'estoque' && <label>Quantidade<input type="number" inputMode="numeric" min={1} value={it.quantidade} onChange={(e) => mudaItem(it.chave, 'quantidade', e.target.value)} /></label>}
                {it.origem !== 'nova' && <label>Custo por unidade (R$)<input inputMode="decimal" value={it.custo} onChange={(e) => mudaItem(it.chave, 'custo', e.target.value)} /></label>}
                <label>Preço por unidade (R$)
                  <input inputMode="decimal" value={it.preco} onChange={(e) => mudaItem(it.chave, 'preco', e.target.value)} placeholder={cu ? `sugerido: ${paraCampo(Math.round(cu * MARKUP_PADRAO * 100) / 100)}` : ''} />
                </label>
              </div>
              <span className="texto-suave pequeno">
                Custo {real(cu)} · preço {real(pr)} · {vezes(cu > 0 ? pr / cu : null)} · margem {pct(pr > 0 ? (pr - cu) / pr : null)}
                {cu > 0 && !it.preco && <> · <button type="button" className="botao-texto pequeno" onClick={() => mudaItem(it.chave, 'preco', paraCampo(Math.round(cu * MARKUP_PADRAO * 100) / 100))}>usar × 2</button></>}
                {pc && it.origem === 'catalogo' && ` · ${pc.tipo}`}
              </span>
              {it.origem !== 'estoque' && (
                <>
                  <label className="caixa">
                    <input type="checkbox" checked={it.sob_encomenda} onChange={(e) => mudaItem(it.chave, 'sob_encomenda', e.target.checked)} />
                    Sob encomenda (ainda vai ser feita)
                  </label>
                  {it.sob_encomenda && (
                    <div className="grade-2">
                      <label>Entrega prevista<input type="date" value={it.data_prevista} onChange={(e) => mudaItem(it.chave, 'data_prevista', e.target.value)} /></label>
                      <label>Ourives<input placeholder="ex.: Lúcio" value={it.ourives} onChange={(e) => mudaItem(it.chave, 'ourives', e.target.value)} /></label>
                    </div>
                  )}
                </>
              )}
            </div>
          )
        })}

        {escolhendo ? (
          <div className="form-referencia">
            <input type="search" autoFocus placeholder={escolhendo === 'catalogo' ? 'Buscar peça do catálogo' : 'Buscar peça no estoque'} value={buscaPeca} onChange={(e) => setBuscaPeca(e.target.value)} />
            <ul className="lista-escolha">
              {escolhendo === 'catalogo'
                ? pecas.filter((p) => !buscaPeca || normalizar(p.nome).includes(normalizar(buscaPeca))).slice(0, 12).map((p) => (
                  <li key={p.id}><button type="button" onClick={() => adicionarDoCatalogo(p)}>{p.nome}<span className="texto-suave pequeno"> · custo {real(p.custo_total, 0)}</span></button></li>
                ))
                : estoque.filter((e) => !usadas.has(e.id) && (!buscaPeca || normalizar(e.peca?.nome ?? '').includes(normalizar(buscaPeca)))).slice(0, 12).map((e) => (
                  <li key={e.id}><button type="button" onClick={() => adicionarDoEstoque(e)}>{e.peca?.nome}<span className="texto-suave pequeno"> · {ondeEsta(e)}{e.dono === 'consignado' ? ` · consignado (${e.consignante})` : ''}{e.quantidade > 1 ? ` · ${e.quantidade} un.` : ''}</span></button></li>
                ))}
            </ul>
            {escolhendo === 'catalogo' && pecas.length === 0 && <p className="texto-suave pequeno">Nenhuma peça no catálogo. <Link to="/pecas/nova">Cadastrar peça</Link></p>}
            {escolhendo === 'estoque' && estoque.length === 0 && <p className="texto-suave pequeno">Nada no estoque.</p>}
            <button type="button" className="botao-texto" onClick={() => { setEscolhendo(null); setBuscaPeca('') }}>Cancelar</button>
          </div>
        ) : (
          <div className="opcoes">
            <button type="button" className="chip" onClick={() => setEscolhendo('catalogo')}>+ Do catálogo</button>
            <button type="button" className="chip" onClick={() => setEscolhendo('estoque')}>+ Do estoque</button>
            <button type="button" className="chip" onClick={adicionarNova}>+ Peça nova (encomenda)</button>
          </div>
        )}
      </fieldset>

      {/* 3. Valores */}
      <fieldset className="cartao">
        <legend>3. Valores</legend>
        <div className="grade-2">
          <label>Desconto
            <span className="acoes-linha">
              <input inputMode="decimal" value={desconto} onChange={(e) => setDesconto(e.target.value)} placeholder="0" style={{ flex: 1 }} />
              <button type="button" className={`chip ${descontoTipo === 'valor' ? 'ativo' : ''}`} onClick={() => setDescontoTipo('valor')}>R$</button>
              <button type="button" className={`chip ${descontoTipo === 'percentual' ? 'ativo' : ''}`} onClick={() => setDescontoTipo('percentual')}>%</button>
            </span>
          </label>
          <label>Data da venda<input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
        </div>
        <div className="quadro-preco">
          <div><span className="rotulo">Soma das peças</span><strong>{real(subtotal)}</strong>{desc > 0 && <span className="texto-suave pequeno">desconto {real(desc)}</span>}</div>
          <div><span className="rotulo">Total da venda</span><strong>{real(total)}</strong><span className="texto-suave pequeno">{vezes(custo > 0 ? total / custo : null)}</span></div>
          <div><span className="rotulo">Lucro</span><strong>{real(lucro)}</strong><span className="texto-suave pequeno">margem {pct(margem)} · custo {real(custo)}</span></div>
        </div>
        {abaixo && <p className="aviso-atencao">Atenção: o total está abaixo de × 2 do custo. Pode salvar, é só um aviso.</p>}
      </fieldset>

      {/* 4. Pagamento */}
      <fieldset className="cartao">
        <legend>4. Pagamento</legend>
        <span className="rotulo">Forma</span>
        <div className="opcoes">
          {FORMAS.map((f) => <button type="button" key={f.valor} className={`chip ${forma === f.valor ? 'ativo' : ''}`} onClick={() => setForma(f.valor)}>{f.rotulo}</button>)}
        </div>
        {FORMAS.find((f) => f.valor === forma)?.parcelado && (
          <label>Em quantas vezes<input type="number" inputMode="numeric" min={2} max={36} value={parcelas} onChange={(e) => setParcelas(e.target.value)} style={{ maxWidth: 120 }} />
            {Number(parcelas) >= 2 && total > 0 && <span className="texto-suave pequeno">{parcelas}x de {real(total / Number(parcelas))}</span>}
          </label>
        )}
        <span className="rotulo">Onde o dinheiro entrou</span>
        <div className="opcoes">
          {RECEBEDORAS.map((r) => <button type="button" key={r.valor} className={`chip ${recebedora === r.valor ? 'ativo' : ''}`} onClick={() => setRecebedora(r.valor)}>{r.rotulo}</button>)}
        </div>
        <span className="rotulo">Quem vendeu</span>
        <div className="opcoes">
          {VENDEDORAS.map((v) => <button type="button" key={v.valor} className={`chip ${vendedora === v.valor ? 'ativo' : ''}`} onClick={() => setVendedora(v.valor)}>{v.rotulo}</button>)}
        </div>
        <label>Observação<input placeholder="opcional" value={observacao} onChange={(e) => setObservacao(e.target.value)} /></label>
      </fieldset>

      {erro && <p className="aviso-erro" role="alert">{erro}</p>}
      <div className="acoes-form">
        <button className="botao" disabled={salvando || criandoCliente}>{salvando ? 'Salvando…' : `Salvar venda · ${real(total)}`}</button>
        <Link to="/vendas" className="botao-texto">Cancelar</Link>
      </div>
      </form>
    </div>
  )
}
