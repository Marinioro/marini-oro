import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { espacoUsado, linksDasFotos, tamanhoLegivel } from '../../lib/fotos'
import { real } from '../../lib/ouro'
import { TIPOS_PECA, calcularPreco, rotuloTipo } from '../../lib/pecas'
import { normalizar } from '../../lib/clientes'
import OuroDoDia from '../../components/OuroDoDia'

type Linha = {
  id: string; nome: string; tipo: string; metal: string | null; markup: number
  preco_venda: number | null; custo_total: number; foto_mini: string | null; ativa: boolean
}
const LIMITE_GRATIS = 1024 * 1024 * 1024

export default function ListaPecas() {
  const [pecas, setPecas] = useState<Linha[] | null>(null)
  const [links, setLinks] = useState<Record<string, string>>({})
  const [busca, setBusca] = useState('')
  const [tipo, setTipo] = useState('')
  const [espaco, setEspaco] = useState<number | null>(null)
  const [erro, setErro] = useState(false)

  useEffect(() => {
    supabase.from('pecas_resumo').select('id, nome, tipo, metal, markup, preco_venda, custo_total, foto_mini, ativa').eq('ativa', true).order('nome')
      .then(async ({ data, error }) => {
        if (error) return setErro(true)
        const lista = (data ?? []) as Linha[]
        setPecas(lista)
        setLinks(await linksDasFotos(lista.map((p) => p.foto_mini ?? '')))
      })
    espacoUsado().then(setEspaco)
  }, [])

  const filtradas = useMemo(() => {
    const b = normalizar(busca)
    return (pecas ?? []).filter((p) => (!tipo || p.tipo === tipo) && (!b || normalizar(p.nome).includes(b)))
  }, [pecas, busca, tipo])

  return (
    <div>
      <div className="cabecalho-pagina">
        <h1 className="titulo-pagina">Peças</h1>
        <Link to="/pecas/nova" className="botao botao-pequeno">+ Nova peça</Link>
      </div>
      <OuroDoDia />

      <div className="cartao" style={{ marginTop: 16 }}>
        <input type="search" className="campo-busca" placeholder="Buscar peça" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar peça" />
        <div className="opcoes" style={{ marginBottom: 8 }}>
          <button type="button" className={`chip ${!tipo ? 'ativo' : ''}`} onClick={() => setTipo('')}>Todas</button>
          {TIPOS_PECA.map((t) => (
            <button type="button" key={t.valor} className={`chip ${tipo === t.valor ? 'ativo' : ''}`} onClick={() => setTipo(tipo === t.valor ? '' : t.valor)}>{t.rotulo}</button>
          ))}
        </div>
        {erro && <p className="aviso-erro">Não foi possível carregar as peças.</p>}
        {pecas === null && !erro && <p className="texto-suave">Carregando…</p>}
        {pecas?.length === 0 && <p className="texto-suave">Nenhuma peça cadastrada ainda. Toque em "+ Nova peça".</p>}
        {pecas && pecas.length > 0 && filtradas.length === 0 && <p className="texto-suave">Nenhuma peça encontrada.</p>}
      </div>

      <div className="grade-pecas">
        {filtradas.map((p) => {
          const pr = calcularPreco(Number(p.custo_total), Number(p.markup), p.preco_venda == null ? null : Number(p.preco_venda))
          return (
            <Link key={p.id} to={`/pecas/${p.id}`} className="cartao-peca">
              <div className="cartao-peca-foto">
                {p.foto_mini && links[p.foto_mini] ? <img src={links[p.foto_mini]} alt="" loading="lazy" /> : <span aria-hidden="true">◇</span>}
              </div>
              <div className="cartao-peca-texto">
                <strong>{p.nome}</strong>
                <span className="texto-suave pequeno">{rotuloTipo(p.tipo)}{p.metal ? ` · ouro ${p.metal}` : ''}</span>
                <span className="preco-lista">{Number(p.custo_total) > 0 || p.preco_venda ? real(pr.preco, 0) : 'sem preço'}</span>
              </div>
            </Link>
          )
        })}
      </div>

      {espaco !== null && (
        <p className="texto-suave pequeno rodape-registro">
          Espaço das fotos: {tamanhoLegivel(espaco)} de 1 GB do plano grátis ({Math.round((espaco / LIMITE_GRATIS) * 100)}%)
        </p>
      )}
    </div>
  )
}
