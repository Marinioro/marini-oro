import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { real } from '../lib/ouro'
import { numeroBR, paraCampo } from '../lib/pecas'
import { LOCAIS, MOTIVOS_SAIDA, ondeEsta, type ItemEstoque, type Local } from '../lib/estoque'

type Rascunho = {
  id?: string
  quantidade: string
  local: Local
  com_quem: string
  dono: 'marini' | 'consignado'
  consignante: string
  custo_unitario: string
  observacao: string
}
const vazio = (): Rascunho => ({ quantidade: '1', local: 'alessandra', com_quem: '', dono: 'marini', consignante: '', custo_unitario: '', observacao: '' })
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

/** Estoque de uma peça: onde estão as unidades, de quem são, e aviso de mínimo. */
export default function EstoquePeca({ pecaId, custoPeca, minimoInicial }: { pecaId: string; custoPeca: number; minimoInicial: number }) {
  const [itens, setItens] = useState<ItemEstoque[] | null>(null)
  const [clientes, setClientes] = useState<{ id: string; nome: string }[]>([])
  const [r, setR] = useState<Rascunho | null>(null)
  const [saida, setSaida] = useState<{ id: string; motivo: string; outro: string } | null>(null)
  const [minimo, setMinimo] = useState(String(minimoInicial))
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const carregar = () =>
    supabase.from('estoque_itens').select('*').eq('peca_id', pecaId).eq('ativo', true).order('desde')
      .then(({ data }) => setItens((data ?? []) as ItemEstoque[]))
  useEffect(() => {
    carregar()
    supabase.from('clientes').select('id, nome').order('nome').then(({ data }) => setClientes(data ?? []))
  }, [pecaId]) // eslint-disable-line react-hooks/exhaustive-deps

  const total = (itens ?? []).reduce((s, i) => s + i.quantidade, 0)
  const min = Number(minimo) || 0
  const muda = (campo: keyof Rascunho, valor: string) => setR((x) => (x ? { ...x, [campo]: valor } : x))
  const pedeNome = r ? LOCAIS.find((l) => l.valor === r.local)?.pedeNome : undefined

  async function salvar() {
    if (!r) return
    setErro('')
    const qtd = Number(r.quantidade)
    if (!Number.isInteger(qtd) || qtd < 1) return setErro('A quantidade precisa ser 1 ou mais.')
    if (pedeNome && !r.com_quem.trim()) return setErro(`Preencha: ${pedeNome.toLowerCase()}.`)
    if (r.dono === 'consignado' && !r.consignante.trim()) return setErro('Diga de quem é a peça consignada.')
    setSalvando(true)
    const cliente = r.local === 'cliente' ? clientes.find((c) => c.nome.trim().toLowerCase() === r.com_quem.trim().toLowerCase()) : undefined
    const dados = {
      peca_id: pecaId, quantidade: qtd, local: r.local, com_quem: pedeNome ? r.com_quem.trim() : null,
      cliente_id: cliente?.id ?? null, dono: r.dono, consignante: r.dono === 'consignado' ? r.consignante.trim() : null,
      custo_unitario: numeroBR(r.custo_unitario), observacao: r.observacao.trim() || null,
      ...(r.id ? {} : { desde: hoje() }),
    }
    const res = r.id ? await supabase.from('estoque_itens').update(dados).eq('id', r.id) : await supabase.from('estoque_itens').insert(dados)
    setSalvando(false)
    if (res.error) return setErro('Não foi possível salvar. Tente de novo.')
    setR(null)
    carregar()
  }

  async function confirmarSaida() {
    if (!saida) return
    const motivo = saida.motivo === 'outro motivo' ? saida.outro.trim() : saida.motivo
    if (!motivo) return setErro('Escreva o motivo da saída.')
    const res = await supabase.from('estoque_itens').update({ ativo: false, saiu_em: hoje(), motivo_saida: motivo }).eq('id', saida.id)
    if (res.error) return setErro('Não foi possível registrar a saída.')
    setSaida(null)
    carregar()
  }

  async function salvarMinimo() {
    const n = Math.max(0, Math.floor(Number(minimo) || 0))
    await supabase.from('pecas').update({ estoque_minimo: n }).eq('id', pecaId)
    setMinimo(String(n))
  }

  return (
    <section className="cartao estoque">
      <div className="cabecalho-pagina">
        <h2>Estoque</h2>
        <strong className="estoque-total">{total} {total === 1 ? 'unidade' : 'unidades'}</strong>
      </div>
      {min > 0 && total < min && <p className="aviso-atencao">Abaixo do mínimo de {min}: hora de mandar fazer.</p>}

      {itens === null && <p className="texto-suave">Carregando…</p>}
      {itens?.length === 0 && !r && <p className="texto-suave">Nenhuma unidade em estoque (sob encomenda).</p>}

      <ul className="lista-simples">
        {itens?.map((i) => (
          <li key={i.id} className="item-estoque">
            <div className="referencia-topo">
              <span><strong>{i.quantidade}×</strong> {ondeEsta(i)}</span>
              <span className={`selo-dono ${i.dono}`}>{i.dono === 'marini' ? 'da Marini' : `consignado: ${i.consignante}`}</span>
            </div>
            <span className="texto-suave pequeno bloco">
              Desde {new Date(i.desde + 'T12:00').toLocaleDateString('pt-BR')}
              {' · custo '}{real((i.custo_unitario != null ? Number(i.custo_unitario) : custoPeca) * i.quantidade, 0)}
              {i.dono === 'consignado' ? ' (a pagar ao dono quando vender)' : ''}
              {i.observacao ? ` · ${i.observacao}` : ''}
            </span>
            {saida?.id === i.id ? (
              <div className="formulario form-referencia">
                <label>Por que saiu do estoque?
                  <select value={saida.motivo} onChange={(e) => setSaida({ ...saida, motivo: e.target.value })}>
                    {MOTIVOS_SAIDA.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </label>
                {saida.motivo === 'outro motivo' && <label>Qual?<input value={saida.outro} onChange={(e) => setSaida({ ...saida, outro: e.target.value })} /></label>}
                <p className="texto-suave pequeno">Venda não é aqui: ela vai dar baixa sozinha quando a parte de Vendas estiver pronta.</p>
                <div className="acoes-linha">
                  <button type="button" className="botao botao-pequeno" onClick={confirmarSaida}>Confirmar saída</button>
                  <button type="button" className="botao-texto" onClick={() => setSaida(null)}>Cancelar</button>
                </div>
              </div>
            ) : (
              <span className="acoes-linha">
                <button type="button" className="botao-texto pequeno" onClick={() => setR({
                  id: i.id, quantidade: String(i.quantidade), local: i.local, com_quem: i.com_quem ?? '', dono: i.dono,
                  consignante: i.consignante ?? '', custo_unitario: paraCampo(i.custo_unitario == null ? null : Number(i.custo_unitario)), observacao: i.observacao ?? '',
                })}>Mudar de lugar / editar</button>
                <button type="button" className="botao-texto pequeno" onClick={() => setSaida({ id: i.id, motivo: MOTIVOS_SAIDA[0], outro: '' })}>Tirar do estoque</button>
              </span>
            )}
          </li>
        ))}
      </ul>

      {r ? (
        <div className="formulario form-referencia">
          <div className="grade-2">
            <label>Quantidade<input type="number" inputMode="numeric" min={1} value={r.quantidade} onChange={(e) => muda('quantidade', e.target.value)} /></label>
            <label>Onde está
              <select value={r.local} onChange={(e) => muda('local', e.target.value)}>
                {LOCAIS.map((l) => <option key={l.valor} value={l.valor}>{l.rotulo}</option>)}
              </select>
            </label>
          </div>
          {pedeNome && (
            <label>{pedeNome}
              <input list={r.local === 'cliente' ? 'lista-clientes-estoque' : undefined} value={r.com_quem} onChange={(e) => muda('com_quem', e.target.value)} />
              {r.local === 'cliente' && <datalist id="lista-clientes-estoque">{clientes.map((c) => <option key={c.id} value={c.nome} />)}</datalist>}
            </label>
          )}
          <span className="rotulo">De quem é</span>
          <div className="opcoes">
            <button type="button" className={`chip ${r.dono === 'marini' ? 'ativo' : ''}`} onClick={() => muda('dono', 'marini')}>Da Marini</button>
            <button type="button" className={`chip ${r.dono === 'consignado' ? 'ativo' : ''}`} onClick={() => muda('dono', 'consignado')}>Consignado</button>
          </div>
          {r.dono === 'consignado' && (
            <label>De quem é a peça<input list="consignantes" placeholder="ex.: mãe da Juliana" value={r.consignante} onChange={(e) => muda('consignante', e.target.value)} />
              <datalist id="consignantes"><option value="mãe da Juliana" /><option value="pai da Juliana" /><option value="pai da Alessandra" /><option value="Marly" /><option value="Shana" /></datalist>
            </label>
          )}
          <label>{r.dono === 'consignado' ? 'Valor a pagar ao dono, por unidade (R$)' : 'Custo por unidade (R$), se diferente do custo da peça'}
            <input inputMode="decimal" placeholder={custoPeca ? `custo da peça: ${paraCampo(custoPeca)}` : ''} value={r.custo_unitario} onChange={(e) => muda('custo_unitario', e.target.value)} />
          </label>
          <label>Observação<input placeholder="opcional" value={r.observacao} onChange={(e) => muda('observacao', e.target.value)} /></label>
          {erro && <p className="aviso-erro">{erro}</p>}
          <div className="acoes-linha">
            <button type="button" className="botao botao-pequeno" disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar'}</button>
            <button type="button" className="botao-texto" onClick={() => { setR(null); setErro('') }}>Cancelar</button>
          </div>
        </div>
      ) : (
        <div className="opcoes" style={{ marginTop: 8 }}>
          <button type="button" className="chip" onClick={() => setR(vazio())}>+ Adicionar ao estoque</button>
        </div>
      )}

      <div className="minimo">
        <label>Avisar quando tiver menos de
          <span className="acoes-linha">
            <input type="number" inputMode="numeric" min={0} value={minimo} onChange={(e) => setMinimo(e.target.value)} style={{ width: 80 }} />
            <span className="texto-suave pequeno">unidade(s) · 0 = não avisar</span>
            {String(minimoInicial) !== minimo && <button type="button" className="botao-texto pequeno" onClick={salvarMinimo}>Salvar</button>}
          </span>
        </label>
      </div>
      {erro && !r && <p className="aviso-erro">{erro}</p>}
    </section>
  )
}
