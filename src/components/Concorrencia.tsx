import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { real } from '../lib/ouro'
import { numeroBR, paraCampo } from '../lib/pecas'

type Referencia = {
  id: string
  loja: string
  link: string | null
  preco: number
  visto_em: string
  semelhanca: 'igual' | 'muito_parecido'
  pedra: string | null
  pontos: string | null
  metal: string | null
  medida: string | null
  diferencas: string | null
}

type Rascunho = Omit<Referencia, 'id' | 'preco'> & { id?: string; preco: string }

const LOJAS = ['Vivara', 'H.Stern', 'Stella Diamonds', 'Monte Carlo', 'Pandora', 'Tiffany']
const DIAS_VELHA = 90
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const vazio = (): Rascunho => ({ loja: '', link: '', preco: '', visto_em: hoje(), semelhanca: 'muito_parecido', pedra: '', pontos: '', metal: '', medida: '', diferencas: '' })

function comparacao(nosso: number, deles: number) {
  if (!(nosso > 0) || !(deles > 0)) return null
  const d = (nosso - deles) / deles
  const p = Math.round(Math.abs(d) * 100)
  if (p === 0) return { texto: 'mesmo preço que vocês', classe: '' }
  return d < 0 ? { texto: `vocês cobram ${p}% a menos`, classe: 'mais-barato' } : { texto: `vocês cobram ${p}% a mais`, classe: 'mais-caro' }
}

/** Referências de preço da concorrência para uma peça, com comparação ao nosso preço. */
export default function Concorrencia({ pecaId, nossoPreco }: { pecaId: string; nossoPreco: number }) {
  const [refs, setRefs] = useState<Referencia[] | null>(null)
  const [r, setR] = useState<Rascunho | null>(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const carregar = () =>
    supabase.from('pecas_referencias').select('*').eq('peca_id', pecaId).order('preco')
      .then(({ data }) => setRefs((data ?? []).map((x) => ({ ...x, preco: Number(x.preco) })) as Referencia[]))
  useEffect(() => { carregar() }, [pecaId]) // eslint-disable-line react-hooks/exhaustive-deps

  const muda = (campo: keyof Rascunho, valor: string) => setR((x) => (x ? { ...x, [campo]: valor } : x))

  async function salvar() {
    if (!r) return
    setErro('')
    const preco = numeroBR(r.preco)
    if (!r.loja.trim()) return setErro('Escreva o nome da loja.')
    if (!(preco && preco > 0)) return setErro('Escreva o preço da concorrência.')
    if (r.link && !/^https?:\/\//i.test(r.link.trim())) return setErro('O link precisa começar com https://')
    if (!r.pedra?.trim() && !r.medida?.trim() && !r.metal?.trim())
      return setErro('Preencha a ficha (pedra, pontos, ouro ou medida) para garantir que é a mesma peça.')
    if (r.semelhanca === 'muito_parecido' && !r.diferencas?.trim()) return setErro('Diga o que muda em relação à nossa peça.')
    setSalvando(true)
    const dados = {
      peca_id: pecaId, loja: r.loja.trim(), link: r.link?.trim() || null, preco, visto_em: r.visto_em || hoje(),
      semelhanca: r.semelhanca, pedra: r.pedra?.trim() || null, pontos: r.pontos?.trim() || null,
      metal: r.metal?.trim() || null, medida: r.medida?.trim() || null, diferencas: r.diferencas?.trim() || null,
    }
    const res = r.id
      ? await supabase.from('pecas_referencias').update(dados).eq('id', r.id)
      : await supabase.from('pecas_referencias').insert(dados)
    setSalvando(false)
    if (res.error) return setErro('Não foi possível salvar. Tente de novo.')
    setR(null)
    carregar()
  }

  async function remover(id: string) {
    if (!window.confirm('Tirar esta referência?')) return
    await supabase.from('pecas_referencias').delete().eq('id', id)
    carregar()
  }

  const idadeDias = (d: string) => Math.floor((Date.parse(hoje()) - Date.parse(d)) / 86400000)

  return (
    <section className="cartao concorrencia">
      <h2>Concorrência</h2>
      <p className="texto-suave pequeno">Só vale o mesmo produto ou um muito parecido: mesma pedra, pontos, ouro e tamanho.</p>

      {refs === null && <p className="texto-suave">Carregando…</p>}
      {refs?.length === 0 && !r && <p className="texto-suave">Nenhuma referência ainda.</p>}

      <ul className="lista-simples">
        {refs?.map((x) => {
          const cmp = comparacao(nossoPreco, x.preco)
          const velha = idadeDias(x.visto_em) > DIAS_VELHA
          return (
            <li key={x.id} className="referencia">
              <div className="referencia-topo">
                <span>
                  <strong>{x.loja}</strong>{' '}
                  <span className={`selo-semelhanca ${x.semelhanca}`}>{x.semelhanca === 'igual' ? 'igual' : 'muito parecido'}</span>
                </span>
                <strong>{real(x.preco, 0)}</strong>
              </div>
              {cmp && <span className={`comparacao ${cmp.classe}`}>{cmp.texto}</span>}
              <span className="texto-suave pequeno bloco">
                {[x.pedra, x.pontos, x.metal, x.medida].filter(Boolean).join(' · ')}
              </span>
              {x.diferencas && <span className="texto-suave pequeno bloco">Diferença: {x.diferencas}</span>}
              <span className={`pequeno bloco ${velha ? 'aviso-velho' : 'texto-suave'}`}>
                Visto em {new Date(x.visto_em + 'T12:00').toLocaleDateString('pt-BR')}{velha ? ' · mais de 3 meses: confira se o preço mudou' : ''}
              </span>
              <span className="acoes-linha">
                {x.link && <a href={x.link} target="_blank" rel="noopener noreferrer" className="botao-texto pequeno">Ver na loja</a>}
                <button type="button" className="botao-texto pequeno" onClick={() => setR({ ...x, preco: paraCampo(x.preco) })}>Editar</button>
                <button type="button" className="botao-texto pequeno" onClick={() => remover(x.id)}>Tirar</button>
              </span>
            </li>
          )
        })}
      </ul>

      {r ? (
        <div className="formulario form-referencia">
          <label>Loja
            <input list="lojas-concorrentes" value={r.loja} onChange={(e) => muda('loja', e.target.value)} />
            <datalist id="lojas-concorrentes">{LOJAS.map((l) => <option key={l} value={l} />)}</datalist>
          </label>
          <div className="grade-2">
            <label>Preço deles (R$)<input inputMode="decimal" value={r.preco} onChange={(e) => muda('preco', e.target.value)} /></label>
            <label>Visto em<input type="date" value={r.visto_em} onChange={(e) => muda('visto_em', e.target.value)} /></label>
          </div>
          <label>Link do produto<input type="url" inputMode="url" placeholder="https://" value={r.link ?? ''} onChange={(e) => muda('link', e.target.value)} /></label>
          <span className="rotulo">É igual ou muito parecido?</span>
          <div className="opcoes">
            {(['igual', 'muito_parecido'] as const).map((s) => (
              <button type="button" key={s} className={`chip ${r.semelhanca === s ? 'ativo' : ''}`} onClick={() => muda('semelhanca', s)}>{s === 'igual' ? 'Igual' : 'Muito parecido'}</button>
            ))}
          </div>
          <span className="rotulo">Ficha da peça deles (para não confundir)</span>
          <div className="grade-2">
            <label>Pedra<input placeholder="ex.: brilhante natural" value={r.pedra ?? ''} onChange={(e) => muda('pedra', e.target.value)} /></label>
            <label>Pontos / quilates<input placeholder="ex.: 40 pontos" value={r.pontos ?? ''} onChange={(e) => muda('pontos', e.target.value)} /></label>
            <label>Ouro<input placeholder="ex.: amarelo 18k" value={r.metal ?? ''} onChange={(e) => muda('metal', e.target.value)} /></label>
            <label>Medida / peso<input placeholder="ex.: aro 2 mm, 3 g" value={r.medida ?? ''} onChange={(e) => muda('medida', e.target.value)} /></label>
          </div>
          {r.semelhanca === 'muito_parecido' && (
            <label>O que muda em relação à nossa?<input placeholder="ex.: aro um pouco mais grosso" value={r.diferencas ?? ''} onChange={(e) => muda('diferencas', e.target.value)} /></label>
          )}
          {erro && <p className="aviso-erro">{erro}</p>}
          <div className="acoes-linha">
            <button type="button" className="botao botao-pequeno" disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar referência'}</button>
            <button type="button" className="botao-texto" onClick={() => { setR(null); setErro('') }}>Cancelar</button>
          </div>
        </div>
      ) : (
        <div className="opcoes" style={{ marginTop: 8 }}>
          <button type="button" className="chip" onClick={() => setR(vazio())}>+ Adicionar referência</button>
        </div>
      )}
    </section>
  )
}
