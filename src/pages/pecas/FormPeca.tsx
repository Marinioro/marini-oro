import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { enviarFoto, linksDasFotos } from '../../lib/fotos'
import { real, type Cotacao } from '../../lib/ouro'
import {
  CATEGORIAS, MARKUP_PADRAO, TIPOS_PECA, calcularPreco, numeroBR, paraCampo, pct, totalCusto, vezes,
  type Categoria, type Peca, type TipoPeca,
} from '../../lib/pecas'
import { METAIS } from '../../lib/clientes'
import OuroDoDia from '../../components/OuroDoDia'
import Galeria from '../../components/Galeria'

type LinhaCusto = {
  chave: string
  id?: string
  categoria: Categoria
  descricao: string
  fornecedor: string
  gramas: string
  preco_grama: string
  quantidade: string
  valor_unitario: string
}
type FotoForm = { id: string; caminho: string; caminho_mini: string; nova: boolean; mini?: string; grande?: string }

const novaChave = () => crypto.randomUUID()

export default function FormPeca() {
  const { id: idRota } = useParams()
  const editando = Boolean(idRota)
  const [id] = useState(() => idRota ?? crypto.randomUUID())
  const navegar = useNavigate()

  const [nome, setNome] = useState('')
  const [tipo, setTipo] = useState<TipoPeca>('anel')
  const [metal, setMetal] = useState<string>('')
  const [descricao, setDescricao] = useState('')
  const [markup, setMarkup] = useState(paraCampo(MARKUP_PADRAO))
  const [precoVenda, setPrecoVenda] = useState('')
  const [custos, setCustos] = useState<LinhaCusto[]>([])
  const [idsCustosOriginais, setIdsCustosOriginais] = useState<string[]>([])
  const [fotos, setFotos] = useState<FotoForm[]>([])
  const [fotosRemovidas, setFotosRemovidas] = useState<string[]>([])
  const [ouro, setOuro] = useState<Cotacao | null>(null)
  const [carregando, setCarregando] = useState(editando)
  const [enviandoFoto, setEnviandoFoto] = useState(0)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const inputFoto = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!editando) return
    Promise.all([
      supabase.from('pecas').select('*').eq('id', id).single(),
      supabase.from('pecas_custos').select('*').eq('peca_id', id).order('ordem'),
      supabase.from('pecas_fotos').select('id, caminho, caminho_mini').eq('peca_id', id).order('ordem').order('criado_em'),
    ]).then(async ([p, cs, fs]) => {
      const peca = p.data as Peca | null
      if (peca) {
        setNome(peca.nome); setTipo(peca.tipo); setMetal(peca.metal ?? ''); setDescricao(peca.descricao ?? '')
        setMarkup(paraCampo(Number(peca.markup))); setPrecoVenda(paraCampo(peca.preco_venda == null ? null : Number(peca.preco_venda)))
      }
      setCustos((cs.data ?? []).map((c) => ({
        chave: c.id, id: c.id, categoria: c.categoria, descricao: c.descricao ?? '', fornecedor: c.fornecedor ?? '',
        gramas: paraCampo(c.gramas), preco_grama: paraCampo(c.preco_grama), quantidade: paraCampo(c.quantidade), valor_unitario: paraCampo(c.valor_unitario),
      })))
      setIdsCustosOriginais((cs.data ?? []).map((c) => c.id))
      const fotosBanco = fs.data ?? []
      const links = await linksDasFotos(fotosBanco.flatMap((f) => [f.caminho, f.caminho_mini]))
      setFotos(fotosBanco.map((f) => ({ ...f, nova: false, mini: links[f.caminho_mini], grande: links[f.caminho] })))
      setCarregando(false)
    })
  }, [editando, id])

  const custoTotal = useMemo(
    () => custos.reduce((s, c) => s + totalCusto({
      categoria: c.categoria, gramas: numeroBR(c.gramas), preco_grama: numeroBR(c.preco_grama),
      quantidade: numeroBR(c.quantidade) ?? 1, valor_unitario: numeroBR(c.valor_unitario),
    }), 0),
    [custos],
  )
  const mk = numeroBR(markup) ?? MARKUP_PADRAO
  const preco = calcularPreco(custoTotal, mk, numeroBR(precoVenda))

  function adicionarCusto(categoria: Categoria) {
    setCustos([...custos, {
      chave: novaChave(), categoria, descricao: '', fornecedor: '', gramas: '',
      preco_grama: categoria === 'ouro' && ouro ? paraCampo(Number(ouro.grama_18k)) : '', quantidade: '1', valor_unitario: '',
    }])
  }
  const mudaCusto = (chave: string, campo: keyof LinhaCusto, valor: string) =>
    setCustos(custos.map((c) => (c.chave === chave ? { ...c, [campo]: valor } : c)))

  async function escolherFotos(lista: FileList | null) {
    if (!lista?.length) return
    setErro('')
    const arquivos = [...lista]
    setEnviandoFoto((n) => n + arquivos.length)
    for (const arq of arquivos) {
      try {
        const r = await enviarFoto(`pecas/${id}`, arq)
        const preview = URL.createObjectURL(arq)
        setFotos((f) => [...f, { id: crypto.randomUUID(), ...r, nova: true, mini: preview, grande: preview }])
      } catch (e) {
        setErro(e instanceof Error ? e.message : 'Não foi possível enviar a foto.')
      } finally {
        setEnviandoFoto((n) => n - 1)
      }
    }
    if (inputFoto.current) inputFoto.current.value = ''
  }

  function tirarFoto(fid: string) {
    const f = fotos.find((x) => x.id === fid)
    if (f && !f.nova) setFotosRemovidas([...fotosRemovidas, fid])
    setFotos(fotos.filter((x) => x.id !== fid))
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!nome.trim()) return setErro('Dê um nome para a peça.')
    if (!(mk > 0)) return setErro('O markup precisa ser um número maior que zero (ex.: 2).')
    if (enviandoFoto > 0) return setErro('Espere as fotos terminarem de enviar.')
    for (const c of custos) {
      if (c.categoria === 'ouro' && (numeroBR(c.gramas) == null || numeroBR(c.preco_grama) == null)) return setErro('Na linha de ouro, preencha as gramas e o preço do grama.')
      if (c.categoria !== 'ouro' && numeroBR(c.valor_unitario) == null) return setErro(`Preencha o valor da linha "${c.descricao || 'sem nome'}".`)
    }
    setSalvando(true)
    const dados = {
      nome: nome.trim(), tipo, metal: metal || null, descricao: descricao.trim() || null,
      markup: mk, preco_venda: numeroBR(precoVenda),
    }
    const r = editando
      ? await supabase.from('pecas').update(dados).eq('id', id)
      : await supabase.from('pecas').insert({ id, ...dados })
    if (r.error) {
      setSalvando(false)
      return setErro('Não foi possível salvar a peça. Verifique a internet e tente de novo.')
    }

    const linha = (c: LinhaCusto, ordem: number) => ({
      peca_id: id, categoria: c.categoria, descricao: c.descricao.trim() || null, fornecedor: c.fornecedor.trim() || null,
      gramas: c.categoria === 'ouro' ? numeroBR(c.gramas) : null, preco_grama: c.categoria === 'ouro' ? numeroBR(c.preco_grama) : null,
      quantidade: c.categoria === 'ouro' ? 1 : numeroBR(c.quantidade) ?? 1, valor_unitario: c.categoria === 'ouro' ? null : numeroBR(c.valor_unitario), ordem,
    })
    const ficam = custos.filter((c) => c.id).map((c) => c.id!)
    const removidos = idsCustosOriginais.filter((x) => !ficam.includes(x))
    const novasFotos = fotos.filter((f) => f.nova)
    const ops = [
      ...(removidos.length ? [supabase.from('pecas_custos').delete().in('id', removidos)] : []),
      ...custos.map((c, i) => (c.id ? supabase.from('pecas_custos').update(linha(c, i)).eq('id', c.id) : supabase.from('pecas_custos').insert(linha(c, i)))),
      ...(fotosRemovidas.length ? [supabase.from('pecas_fotos').delete().in('id', fotosRemovidas)] : []),
      ...(novasFotos.length
        ? [supabase.from('pecas_fotos').insert(novasFotos.map((f) => ({ peca_id: id, caminho: f.caminho, caminho_mini: f.caminho_mini, ordem: fotos.indexOf(f) })))]
        : []),
    ]
    const res = await Promise.all(ops)
    setSalvando(false)
    if (res.some((x) => x.error)) return setErro('A peça foi salva, mas algum custo ou foto não. Confira e salve de novo.')
    navegar(`/pecas/${id}`, { replace: true })
  }

  if (carregando) return <p className="texto-suave">Carregando…</p>

  return (
    <form onSubmit={salvar} className="form-cliente">
      <h1 className="titulo-pagina">{editando ? 'Editar peça' : 'Nova peça'}</h1>

      <fieldset className="cartao">
        <legend>Peça</legend>
        <label>Nome *<input required value={nome} onChange={(e) => setNome(e.target.value)} placeholder="ex.: Solitário 40 pontos" /></label>
        <span className="rotulo">Tipo</span>
        <div className="opcoes">
          {TIPOS_PECA.map((t) => (
            <button type="button" key={t.valor} className={`chip ${tipo === t.valor ? 'ativo' : ''}`} onClick={() => setTipo(t.valor)} aria-pressed={tipo === t.valor}>{t.rotulo}</button>
          ))}
        </div>
        <span className="rotulo">Ouro</span>
        <div className="opcoes">
          {METAIS.map((m) => (
            <button type="button" key={m} className={`chip ${metal === m ? 'ativo' : ''}`} onClick={() => setMetal(metal === m ? '' : m)} aria-pressed={metal === m}>{m}</button>
          ))}
        </div>
        <label>Descrição<input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="ex.: brilhante central, aro fino" /></label>
      </fieldset>

      <fieldset className="cartao">
        <legend>Fotos</legend>
        <Galeria fotos={fotos.filter((f) => f.mini).map((f) => ({ id: f.id, mini: f.mini!, grande: f.grande ?? f.mini! }))} aoRemover={tirarFoto} />
        <input ref={inputFoto} type="file" accept="image/*" multiple hidden onChange={(e) => escolherFotos(e.target.files)} />
        <div className="opcoes">
          <button type="button" className="chip" onClick={() => inputFoto.current?.click()}>+ Tirar ou escolher foto</button>
        </div>
        {enviandoFoto > 0 && <p className="texto-suave pequeno">Enviando {enviandoFoto} foto(s)…</p>}
      </fieldset>

      <fieldset className="cartao">
        <legend>Custos</legend>
        <OuroDoDia aoMudar={setOuro} />
        {custos.map((c) => {
          const total = totalCusto({ categoria: c.categoria, gramas: numeroBR(c.gramas), preco_grama: numeroBR(c.preco_grama), quantidade: numeroBR(c.quantidade) ?? 1, valor_unitario: numeroBR(c.valor_unitario) })
          return (
            <div key={c.chave} className="linha-custo">
              <div className="linha-custo-topo">
                <strong>{CATEGORIAS.find((x) => x.valor === c.categoria)?.rotulo}</strong>
                <span className="total-linha">{real(total)}</span>
              </div>
              {c.categoria === 'ouro' ? (
                <div className="grade-3">
                  <label>Gramas<input inputMode="decimal" value={c.gramas} onChange={(e) => mudaCusto(c.chave, 'gramas', e.target.value)} placeholder="ex.: 3,4" /></label>
                  <label>Preço do grama (R$)<input inputMode="decimal" value={c.preco_grama} onChange={(e) => mudaCusto(c.chave, 'preco_grama', e.target.value)} /></label>
                  <label>Fornecedor<input value={c.fornecedor} onChange={(e) => mudaCusto(c.chave, 'fornecedor', e.target.value)} placeholder="opcional" /></label>
                </div>
              ) : (
                <div className="grade-3">
                  <label>O que é<input value={c.descricao} onChange={(e) => mudaCusto(c.chave, 'descricao', e.target.value)} placeholder={CATEGORIAS.find((x) => x.valor === c.categoria)?.dica} /></label>
                  <label>Quantidade<input inputMode="decimal" value={c.quantidade} onChange={(e) => mudaCusto(c.chave, 'quantidade', e.target.value)} /></label>
                  <label>Valor de cada (R$)<input inputMode="decimal" value={c.valor_unitario} onChange={(e) => mudaCusto(c.chave, 'valor_unitario', e.target.value)} /></label>
                  <label>{c.categoria === 'mao_de_obra' ? 'Ourives' : 'Fornecedor'}<input value={c.fornecedor} onChange={(e) => mudaCusto(c.chave, 'fornecedor', e.target.value)} placeholder={c.categoria === 'mao_de_obra' ? 'ex.: Lúcio' : 'opcional'} /></label>
                </div>
              )}
              <button type="button" className="botao-texto pequeno" onClick={() => setCustos(custos.filter((x) => x.chave !== c.chave))}>Remover linha</button>
            </div>
          )
        })}
        <div className="opcoes">
          {CATEGORIAS.map((c) => <button type="button" key={c.valor} className="chip" onClick={() => adicionarCusto(c.valor)}>+ {c.rotulo}</button>)}
        </div>
        <p className="custo-total">Custo total: <strong>{real(custoTotal)}</strong></p>
      </fieldset>

      <fieldset className="cartao">
        <legend>Preço</legend>
        <div className="grade-2">
          <label>Markup (vezes o custo)<input inputMode="decimal" value={markup} onChange={(e) => setMarkup(e.target.value)} /></label>
          <label>Preço de venda (R$)<input inputMode="decimal" value={precoVenda} onChange={(e) => setPrecoVenda(e.target.value)} placeholder={custoTotal ? `sugerido: ${paraCampo(preco.sugerido)}` : ''} /></label>
        </div>
        <div className="quadro-preco">
          <div><span className="rotulo">Preço sugerido ({vezes(mk)})</span><strong>{real(preco.sugerido)}</strong>
            {custoTotal > 0 && numeroBR(precoVenda) !== preco.sugerido && (
              <button type="button" className="botao-texto pequeno" onClick={() => setPrecoVenda(paraCampo(preco.sugerido))}>usar este</button>
            )}
          </div>
          <div><span className="rotulo">Preço de venda</span><strong>{real(preco.preco)}</strong><span className="texto-suave pequeno">margem {pct(preco.margem)} · {vezes(preco.markupReal)}</span></div>
          <div><span className="rotulo">À vista (10% de desconto)</span><strong>{real(preco.aVista)}</strong><span className="texto-suave pequeno">margem {pct(preco.margemAVista)}</span></div>
        </div>
        {preco.abaixoDoPadrao && (
          <p className="aviso-atencao">Atenção: este preço está abaixo de × 2 do custo. Pode salvar, é só um aviso.</p>
        )}
      </fieldset>

      {erro && <p className="aviso-erro" role="alert">{erro}</p>}
      <div className="acoes-form">
        <button className="botao" disabled={salvando || enviandoFoto > 0}>{salvando ? 'Salvando…' : 'Salvar peça'}</button>
        <Link to={editando ? `/pecas/${id}` : '/pecas'} className="botao-texto">Cancelar</Link>
      </div>
    </form>
  )
}
