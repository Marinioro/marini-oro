import { useEffect, useState } from 'react'
import { informarOuroDeHoje, ouroDeHoje, real, voltarParaMercado, type Cotacao } from '../lib/ouro'

/** Quadro "Ouro 18k hoje", com atualização automática e correção manual. */
export default function OuroDoDia({ aoMudar }: { aoMudar?: (c: Cotacao | null) => void }) {
  const [c, setC] = useState<Cotacao | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [editando, setEditando] = useState(false)
  const [valor, setValor] = useState('')
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState('')

  useEffect(() => {
    ouroDeHoje().then(({ cotacao, aviso }) => {
      setC(cotacao)
      setAviso(aviso)
      setCarregando(false)
      aoMudar?.(cotacao)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function salvar() {
    setErro('')
    const n = Number(valor.replace(/\./g, '').replace(',', '.'))
    if (!(n >= 50 && n <= 5000)) return setErro('Digite o valor do grama do ouro 18k em reais (ex.: 520,00).')
    try {
      const nova = await informarOuroDeHoje(n, obs)
      setC(nova); setAviso(null); setEditando(false); aoMudar?.(nova)
    } catch {
      setErro('Não foi possível salvar. Tente de novo.')
    }
  }

  async function mercado() {
    setErro('')
    try {
      const nova = await voltarParaMercado()
      setC(nova); setAviso(null); aoMudar?.(nova)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível buscar o valor de mercado.')
    }
  }

  const hoje = c && c.dia === new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

  return (
    <section className="cartao ouro">
      <div className="ouro-linha">
        <div>
          <span className="rotulo">Ouro 18k {hoje ? 'hoje' : ''}</span>
          <strong className="ouro-valor">{carregando ? '…' : c ? `${real(c.grama_18k)}/g` : '—'}</strong>
          {c && (
            <span className="texto-suave pequeno bloco">
              {c.manual ? `Valor ${c.fonte}` : 'Preço de mercado, conferido em duas fontes'}
              {c.grama_24k && !c.manual ? ` · ouro puro ${real(c.grama_24k)}/g` : ''}
            </span>
          )}
        </div>
        {!editando && (
          <button type="button" className="botao-texto" onClick={() => { setEditando(true); setValor(c ? String(c.grama_18k).replace('.', ',') : '') }}>
            Corrigir
          </button>
        )}
      </div>
      {aviso && <p className="aviso-erro">{aviso}</p>}
      {editando && (
        // Não é <form> porque este quadro também aparece dentro do formulário da peça
        <div className="formulario" style={{ marginTop: 10 }}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); salvar() } }}>
          <label>Valor do grama 18k hoje (R$)<input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} autoFocus /></label>
          <label>De onde veio? (opcional)<input placeholder="ex.: cotação do Lúcio" value={obs} onChange={(e) => setObs(e.target.value)} /></label>
          {erro && <p className="aviso-erro">{erro}</p>}
          <div className="acoes-linha">
            <button type="button" className="botao botao-pequeno" onClick={salvar}>Salvar valor de hoje</button>
            {c?.manual && <button type="button" className="botao botao-pequeno botao-claro" onClick={mercado}>Voltar ao preço de mercado</button>}
            <button type="button" className="botao-texto" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </section>
  )
}
