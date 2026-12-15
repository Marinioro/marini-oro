import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { linksDasFotos } from '../../lib/fotos'
import { real } from '../../lib/ouro'
import { calcularPreco, pct, rotuloCategoria, rotuloTipo, vezes, type Peca } from '../../lib/pecas'
import Galeria, { type FotoMostrada } from '../../components/Galeria'
import Concorrencia from '../../components/Concorrencia'
import EstoquePeca from '../../components/EstoquePeca'

type CustoLinha = {
  id: string; categoria: string; descricao: string | null; fornecedor: string | null
  gramas: number | null; preco_grama: number | null; quantidade: number; valor_unitario: number | null; total: number
}

export default function PaginaPeca() {
  const { id } = useParams()
  const [p, setP] = useState<Peca | null>(null)
  const [custos, setCustos] = useState<CustoLinha[]>([])
  const [fotos, setFotos] = useState<FotoMostrada[]>([])
  const [nomes, setNomes] = useState<Record<string, string>>({})
  const [estado, setEstado] = useState<'carregando' | 'ok' | 'nao-achou'>('carregando')

  useEffect(() => {
    Promise.all([
      supabase.from('pecas').select('*').eq('id', id!).maybeSingle(),
      supabase.from('pecas_custos').select('*').eq('peca_id', id!).order('ordem'),
      supabase.from('pecas_fotos').select('id, caminho, caminho_mini').eq('peca_id', id!).order('ordem').order('criado_em'),
      supabase.from('perfis').select('id, nome'),
    ]).then(async ([pe, cs, fs, ps]) => {
      if (!pe.data) return setEstado('nao-achou')
      setP(pe.data as Peca)
      setCustos((cs.data ?? []) as CustoLinha[])
      setNomes(Object.fromEntries((ps.data ?? []).map((x) => [x.id, x.nome])))
      const fl = fs.data ?? []
      const links = await linksDasFotos(fl.flatMap((f) => [f.caminho, f.caminho_mini]))
      setFotos(fl.filter((f) => links[f.caminho_mini]).map((f) => ({ id: f.id, mini: links[f.caminho_mini], grande: links[f.caminho] ?? links[f.caminho_mini] })))
      setEstado('ok')
    })
  }, [id])

  if (estado === 'carregando') return <p className="texto-suave">Carregando…</p>
  if (estado === 'nao-achou' || !p) return <p>Peça não encontrada. <Link to="/pecas">Voltar</Link></p>

  const custoTotal = custos.reduce((s, c) => s + Number(c.total), 0)
  const pr = calcularPreco(custoTotal, Number(p.markup), p.preco_venda == null ? null : Number(p.preco_venda))
  const detalhe = (c: CustoLinha) =>
    c.categoria === 'ouro'
      ? `${String(c.gramas).replace('.', ',')} g × ${real(Number(c.preco_grama))}`
      : `${Number(c.quantidade) !== 1 ? `${String(c.quantidade).replace('.', ',')} × ${real(Number(c.valor_unitario))}` : ''}`
  const quando = (iso: string) => new Date(iso).toLocaleDateString('pt-BR')

  return (
    <div className="pagina-cliente">
      <Link to="/pecas" className="link-voltar">← Peças</Link>
      <div className="cabecalho-pagina">
        <h1 className="titulo-pagina">{p.nome}</h1>
        <Link to={`/pecas/${p.id}/editar`} className="botao botao-pequeno botao-claro">Editar</Link>
      </div>
      <p className="texto-suave">{rotuloTipo(p.tipo)}{p.metal ? ` · ouro ${p.metal}` : ''}{p.descricao ? ` · ${p.descricao}` : ''}</p>

      {fotos.length > 0 ? <Galeria fotos={fotos} /> : <p className="texto-suave pequeno">Sem fotos. Toque em "Editar" para acrescentar.</p>}

      <div className="grade-cartoes">
        <section className="cartao">
          <h2>Preço</h2>
          <div className="quadro-preco vertical">
            <div><span className="rotulo">Preço de venda</span><strong>{real(pr.preco)}</strong><span className="texto-suave pequeno">margem {pct(pr.margem)} · {vezes(pr.markupReal)}</span></div>
            <div><span className="rotulo">À vista (10% de desconto)</span><strong>{real(pr.aVista)}</strong><span className="texto-suave pequeno">margem {pct(pr.margemAVista)}</span></div>
            <div><span className="rotulo">Sugerido ({vezes(Number(p.markup))})</span><span>{real(pr.sugerido)}</span></div>
          </div>
          {pr.abaixoDoPadrao && <p className="aviso-atencao">Preço abaixo de × 2 do custo.</p>}
        </section>

        <section className="cartao">
          <h2>Custo</h2>
          {custos.length === 0 ? <p className="texto-suave">Nenhum custo lançado.</p> : (
            <ul className="lista-simples">
              {custos.map((c) => (
                <li key={c.id} className="linha-custo-ver">
                  <span>
                    <strong>{rotuloCategoria(c.categoria)}</strong>{c.descricao ? ` · ${c.descricao}` : ''}
                    <span className="texto-suave pequeno bloco">{[detalhe(c), c.fornecedor].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span>{real(Number(c.total))}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="custo-total">Custo total: <strong>{real(custoTotal)}</strong></p>
        </section>
      </div>

      <EstoquePeca pecaId={p.id} custoPeca={custoTotal} minimoInicial={p.estoque_minimo ?? 0} />
      <Concorrencia pecaId={p.id} nossoPreco={pr.preco} />

      <p className="texto-suave pequeno rodape-registro">
        Cadastrada em {quando(p.criado_em)}{p.criado_por && nomes[p.criado_por] ? ` por ${nomes[p.criado_por]}` : ''}
        {p.atualizado_em !== p.criado_em && ` · alterada em ${quando(p.atualizado_em)}${p.atualizado_por && nomes[p.atualizado_por] ? ` por ${nomes[p.atualizado_por]}` : ''}`}
      </p>
    </div>
  )
}
