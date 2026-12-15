import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { DEDOS, MESES, METAIS, type Aro, type Cliente, type DataEspecial, type Dedo, type Mao, type TipoData } from '../../lib/clientes'

type Campos = Omit<Cliente, 'id' | 'criado_em' | 'criado_por' | 'atualizado_em' | 'atualizado_por'>

const vazio: Campos = {
  nome: '', whatsapp: '', instagram: '', email: '', cidade: '', como_chegou: '', indicada_por: null,
  conjuge_nome: '', metais: [], aros: [], pedras_favoritas: '', anotacoes: '',
}

const TIPOS: { valor: TipoData; rotulo: string }[] = [
  { valor: 'aniversario', rotulo: 'Aniversário dela' },
  { valor: 'aniversario_conjuge', rotulo: 'Aniversário do marido/esposa' },
  { valor: 'casamento', rotulo: 'Aniversário de casamento' },
  { valor: 'outra', rotulo: 'Outra data' },
]

/**
 * Cadastro e edição de cliente. Pode ser usado como página (rota) ou dentro de outra tela
 * (por exemplo, na venda), passando `aoSalvar` e `aoCancelar`.
 */
export default function FormCliente({ aoSalvar, aoCancelar }: { aoSalvar?: (id: string, nome: string) => void; aoCancelar?: () => void }) {
  const { id } = useParams()
  const editando = Boolean(id) && !aoSalvar
  const navegar = useNavigate()
  const [c, setC] = useState<Campos>(vazio)
  const [datas, setDatas] = useState<DataEspecial[]>([])
  const [idsOriginais, setIdsOriginais] = useState<string[]>([])
  const [outras, setOutras] = useState<{ id: string; nome: string }[]>([])
  const [carregando, setCarregando] = useState(editando)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    supabase.from('clientes').select('id, nome').order('nome').then(({ data }) => setOutras((data ?? []).filter((x) => x.id !== id)))
    if (!editando) return
    Promise.all([
      supabase.from('clientes').select('*').eq('id', id!).single(),
      supabase.from('datas_especiais').select('id, tipo, descricao, dia, mes, ano').eq('cliente_id', id!).order('mes').order('dia'),
    ]).then(([cli, ds]) => {
      if (cli.data) {
        const { id: _i, criado_em: _a, criado_por: _b, atualizado_em: _c, atualizado_por: _d, ...resto } = cli.data as Cliente
        setC({ ...vazio, ...Object.fromEntries(Object.entries(resto).map(([k, v]) => [k, v ?? (k === 'metais' ? [] : k === 'indicada_por' ? null : '')])) } as Campos)
      }
      setDatas((ds.data ?? []) as DataEspecial[])
      setIdsOriginais((ds.data ?? []).map((d) => d.id as string))
      setCarregando(false)
    })
  }, [id, editando])

  const muda = (campo: keyof Campos) => (e: { target: { value: string } }) => setC({ ...c, [campo]: e.target.value })
  const alternaMetal = (m: string) => setC({ ...c, metais: c.metais.includes(m) ? c.metais.filter((x) => x !== m) : [...c.metais, m] })
  const mudaData = (i: number, campo: keyof DataEspecial, valor: string) =>
    setDatas(datas.map((d, k) => (k !== i ? d : { ...d, [campo]: ['dia', 'mes', 'ano'].includes(campo) ? (valor ? Number(valor) : null) : valor })))
  const mudaAro = (i: number, campo: keyof Aro, valor: string) =>
    setC({ ...c, aros: c.aros.map((a, k) => (k !== i ? a : { ...a, [campo]: valor || (campo === 'aro' ? '' : null) })) })
  const novoAro = () => setC({ ...c, aros: [...c.aros, { mao: 'direita', dedo: 'anelar', aro: '' }] })
  const tiraAro = (i: number) => setC({ ...c, aros: c.aros.filter((_, k) => k !== i) })
  const novaData = (tipo: TipoData) => setDatas([...datas, { tipo, descricao: '', dia: 1, mes: 1, ano: null }])

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!c.nome.trim()) return setErro('Escreva o nome da cliente.')
    for (const d of datas) {
      if (!d.dia || !d.mes || d.dia < 1 || d.dia > 31) return setErro('Confira o dia e o mês das datas especiais.')
      if (d.tipo === 'outra' && !d.descricao?.trim()) return setErro('Dê um nome para cada "Outra data" (ex.: aniversário do filho).')
    }
    setSalvando(true)
    const limpo = Object.fromEntries(
      Object.entries(c).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : v]),
    ) as Campos
    limpo.nome = c.nome.trim()
    limpo.aros = c.aros.filter((a) => a.aro.trim()).map((a) => ({ ...a, aro: a.aro.trim() }))

    const res = editando
      ? await supabase.from('clientes').update(limpo).eq('id', id!).select('id').single()
      : await supabase.from('clientes').insert(limpo).select('id').single()
    if (res.error || !res.data) {
      setSalvando(false)
      return setErro('Não foi possível salvar. Verifique a internet e tente de novo.')
    }
    const clienteId = res.data.id as string

    // Datas especiais: apaga as removidas, atualiza as existentes e cria as novas.
    const ficam = datas.filter((d) => d.id).map((d) => d.id as string)
    const removidas = idsOriginais.filter((x) => !ficam.includes(x))
    const ops = [
      ...(removidas.length ? [supabase.from('datas_especiais').delete().in('id', removidas)] : []),
      ...datas.filter((d) => d.id).map((d) =>
        supabase.from('datas_especiais').update({ tipo: d.tipo, descricao: d.descricao?.trim() || null, dia: d.dia, mes: d.mes, ano: d.ano }).eq('id', d.id!)),
      ...(datas.some((d) => !d.id)
        ? [supabase.from('datas_especiais').insert(datas.filter((d) => !d.id).map((d) => ({ cliente_id: clienteId, tipo: d.tipo, descricao: d.descricao?.trim() || null, dia: d.dia, mes: d.mes, ano: d.ano })))]
        : []),
    ]
    const resultados = await Promise.all(ops)
    setSalvando(false)
    if (resultados.some((r) => r.error)) return setErro('A cliente foi salva, mas houve um problema com as datas. Confira e salve de novo.')

    if (aoSalvar) aoSalvar(clienteId, limpo.nome)
    else navegar(`/clientes/${clienteId}`, { replace: true })
  }

  if (carregando) return <p className="texto-suave">Carregando…</p>

  return (
    <form onSubmit={salvar} className="form-cliente">
      {!aoSalvar && <h1 className="titulo-pagina">{editando ? 'Editar cliente' : 'Nova cliente'}</h1>}

      <fieldset className="cartao">
        <legend>Contato</legend>
        <label>Nome *<input required value={c.nome} onChange={muda('nome')} autoComplete="off" /></label>
        <div className="grade-2">
          <label>WhatsApp<input type="tel" inputMode="tel" placeholder="(21) 99999-9999" value={c.whatsapp ?? ''} onChange={muda('whatsapp')} /></label>
          <label>Instagram<input placeholder="@usuario" value={c.instagram ?? ''} onChange={muda('instagram')} autoCapitalize="off" /></label>
          <label>Cidade<input value={c.cidade ?? ''} onChange={muda('cidade')} /></label>
        </div>
      </fieldset>

      <fieldset className="cartao">
        <legend>Preferências</legend>
        <span className="rotulo">Ouro preferido</span>
        <div className="opcoes">
          {METAIS.map((m) => (
            <button type="button" key={m} className={`chip ${c.metais.includes(m) ? 'ativo' : ''}`} onClick={() => alternaMetal(m)} aria-pressed={c.metais.includes(m)}>
              {m}
            </button>
          ))}
        </div>
        <span className="rotulo">Tamanho do anel (aro) em cada dedo</span>
        {c.aros.map((a, i) => (
          <div key={i} className="linha-aro">
            <select value={a.dedo ?? ''} onChange={(e) => mudaAro(i, 'dedo', e.target.value as Dedo)} aria-label="Dedo">
              <option value="">dedo?</option>
              {DEDOS.map((d) => <option key={d.valor} value={d.valor}>{d.rotulo}</option>)}
            </select>
            <select value={a.mao ?? ''} onChange={(e) => mudaAro(i, 'mao', e.target.value as Mao)} aria-label="Mão">
              <option value="">mão?</option>
              <option value="direita">direito</option>
              <option value="esquerda">esquerdo</option>
            </select>
            <input inputMode="decimal" placeholder="aro" value={a.aro} onChange={(e) => mudaAro(i, 'aro', e.target.value)} aria-label="Número do aro" />
            <button type="button" className="botao-texto" onClick={() => tiraAro(i)} aria-label="Remover aro">Remover</button>
          </div>
        ))}
        <div className="opcoes">
          <button type="button" className="chip" onClick={novoAro}>+ Adicionar aro</button>
        </div>
        <label>Pedras favoritas<input placeholder="ex.: esmeralda, brilhante" value={c.pedras_favoritas ?? ''} onChange={muda('pedras_favoritas')} /></label>
        <label>Anotações<textarea rows={3} placeholder="ex.: não usa brinco grande, prefere peças delicadas" value={c.anotacoes ?? ''} onChange={muda('anotacoes')} /></label>
      </fieldset>

      <fieldset className="cartao">
        <legend>Datas especiais</legend>
        <label>Nome do marido / esposa<input value={c.conjuge_nome ?? ''} onChange={muda('conjuge_nome')} /></label>
        {datas.map((d, i) => (
          <div key={d.id ?? `nova-${i}`} className="linha-data-form">
            <select value={d.tipo} onChange={(e) => mudaData(i, 'tipo', e.target.value)} aria-label="Tipo de data">
              {TIPOS.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
            </select>
            {d.tipo === 'outra' && (
              <input placeholder="Qual data? (ex.: aniversário do filho)" value={d.descricao ?? ''} onChange={(e) => mudaData(i, 'descricao', e.target.value)} />
            )}
            <div className="data-tripla">
              <input type="number" inputMode="numeric" min={1} max={31} value={d.dia} onChange={(e) => mudaData(i, 'dia', e.target.value)} aria-label="Dia" />
              <select value={d.mes} onChange={(e) => mudaData(i, 'mes', e.target.value)} aria-label="Mês">
                {MESES.map((m, k) => <option key={m} value={k + 1}>{m}</option>)}
              </select>
              <input type="number" inputMode="numeric" placeholder="ano (opcional)" min={1900} max={2100} value={d.ano ?? ''} onChange={(e) => mudaData(i, 'ano', e.target.value)} aria-label="Ano (opcional)" />
              <button type="button" className="botao-texto" onClick={() => setDatas(datas.filter((_, k) => k !== i))} aria-label="Remover data">Remover</button>
            </div>
          </div>
        ))}
        <div className="opcoes">
          {TIPOS.map((t) => (
            <button type="button" key={t.valor} className="chip" onClick={() => novaData(t.valor)}>+ {t.rotulo}</button>
          ))}
        </div>
      </fieldset>

      <fieldset className="cartao">
        <legend>Como chegou</legend>
        <label>Como conheceu a Marini<input placeholder="ex.: Instagram, indicação, amiga da Juliana" value={c.como_chegou ?? ''} onChange={muda('como_chegou')} /></label>
        <label>Indicada por (cliente)
          <select value={c.indicada_por ?? ''} onChange={(e) => setC({ ...c, indicada_por: e.target.value || null })}>
            <option value="">—</option>
            {outras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
          </select>
        </label>
      </fieldset>

      {erro && <p className="aviso-erro" role="alert">{erro}</p>}
      <div className="acoes-form">
        <button className="botao" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar cliente'}</button>
        {aoCancelar
          ? <button type="button" className="botao-texto" onClick={aoCancelar}>Cancelar</button>
          : <Link to={editando ? `/clientes/${id}` : '/clientes'} className="botao-texto">Cancelar</Link>}
      </div>
    </form>
  )
}
