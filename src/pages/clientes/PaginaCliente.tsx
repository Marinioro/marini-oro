import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { linkInstagram, linkWhatsapp, nomeDaData, textoDia, type Cliente, type DataEspecial } from '../../lib/clientes'

export default function PaginaCliente() {
  const { id } = useParams()
  const [c, setC] = useState<Cliente | null>(null)
  const [datas, setDatas] = useState<DataEspecial[]>([])
  const [nomes, setNomes] = useState<Record<string, string>>({})
  const [indicou, setIndicou] = useState<{ id: string; nome: string } | null>(null)
  const [estado, setEstado] = useState<'carregando' | 'ok' | 'nao-achou'>('carregando')

  useEffect(() => {
    Promise.all([
      supabase.from('clientes').select('*').eq('id', id!).maybeSingle(),
      supabase.from('datas_especiais').select('id, tipo, descricao, dia, mes, ano').eq('cliente_id', id!).order('mes').order('dia'),
      supabase.from('perfis').select('id, nome'),
    ]).then(async ([cli, ds, ps]) => {
      if (!cli.data) return setEstado('nao-achou')
      setC(cli.data as Cliente)
      setDatas((ds.data ?? []) as DataEspecial[])
      setNomes(Object.fromEntries((ps.data ?? []).map((p) => [p.id, p.nome])))
      if (cli.data.indicada_por) {
        const { data } = await supabase.from('clientes').select('id, nome').eq('id', cli.data.indicada_por).maybeSingle()
        setIndicou(data)
      }
      setEstado('ok')
    })
  }, [id])

  if (estado === 'carregando') return <p className="texto-suave">Carregando…</p>
  if (estado === 'nao-achou' || !c) return <p>Cliente não encontrada. <Link to="/clientes">Voltar</Link></p>

  const wa = linkWhatsapp(c.whatsapp)
  const ig = linkInstagram(c.instagram)
  const quando = (iso: string) => new Date(iso).toLocaleDateString('pt-BR')

  return (
    <div className="pagina-cliente">
      <Link to="/clientes" className="link-voltar">← Clientes</Link>
      <div className="cabecalho-pagina">
        <h1 className="titulo-pagina">{c.nome}</h1>
        <Link to={`/clientes/${c.id}/editar`} className="botao botao-pequeno botao-claro">Editar</Link>
      </div>

      <div className="acoes-contato">
        {wa && <a className="botao botao-pequeno" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
        {ig && <a className="botao botao-pequeno botao-claro" href={ig} target="_blank" rel="noopener noreferrer">Instagram</a>}
        {c.email && <a className="botao botao-pequeno botao-claro" href={`mailto:${c.email}`}>E-mail</a>}
      </div>

      <div className="grade-cartoes">
        <section className="cartao">
          <h2>Contato</h2>
          <dl className="dados">
            <dt>WhatsApp</dt><dd>{c.whatsapp || '—'}</dd>
            <dt>Instagram</dt><dd>{c.instagram ? '@' + c.instagram.replace(/^@/, '') : '—'}</dd>
            <dt>E-mail</dt><dd>{c.email || '—'}</dd>
            <dt>Cidade</dt><dd>{c.cidade || '—'}</dd>
          </dl>
        </section>

        <section className="cartao">
          <h2>Preferências</h2>
          <dl className="dados">
            <dt>Ouro</dt><dd>{c.metais.length ? c.metais.join(', ') : '—'}</dd>
            <dt>Aro</dt><dd>{c.aro || '—'}</dd>
            <dt>Pedras</dt><dd>{c.pedras_favoritas || '—'}</dd>
          </dl>
          {c.anotacoes && <p className="anotacoes">{c.anotacoes}</p>}
        </section>

        <section className="cartao">
          <h2>Datas especiais</h2>
          {c.conjuge_nome && <p className="texto-suave pequeno">Marido / esposa: {c.conjuge_nome}</p>}
          {datas.length === 0 ? (
            <p className="texto-suave">Nenhuma data cadastrada.</p>
          ) : (
            <ul className="lista-simples">
              {datas.map((d) => (
                <li key={d.id}><strong>{nomeDaData(d, c.conjuge_nome)}</strong><br /><span className="texto-suave">{textoDia(d)}</span></li>
              ))}
            </ul>
          )}
        </section>

        <section className="cartao">
          <h2>Como chegou</h2>
          <p>{c.como_chegou || '—'}</p>
          {indicou && <p className="texto-suave">Indicada por <Link to={`/clientes/${indicou.id}`}>{indicou.nome}</Link></p>}
        </section>
      </div>

      <section className="cartao em-breve-bloco">
        <h2>Compras, encomendas, consertos e parcelas</h2>
        <p className="texto-suave">Vão aparecer aqui, com as fotos das peças, quando essas partes do programa estiverem prontas.</p>
      </section>

      <p className="texto-suave pequeno rodape-registro">
        Cadastrada em {quando(c.criado_em)}{c.criado_por && nomes[c.criado_por] ? ` por ${nomes[c.criado_por]}` : ''}
        {c.atualizado_em !== c.criado_em && ` · alterada em ${quando(c.atualizado_em)}${c.atualizado_por && nomes[c.atualizado_por] ? ` por ${nomes[c.atualizado_por]}` : ''}`}
      </p>
    </div>
  )
}
