import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { ETAPAS, dataBR, hojeISO, type Etapa } from '../../lib/vendas'

type Linha = {
  id: string; venda_id: string; descricao: string; quantidade: number; etapa: Etapa
  data_prevista: string | null; ourives: string | null
  venda: { data: string; cancelada: boolean; cliente: { nome: string } | null } | null
}

/** Encomendas em andamento, por etapa, com as atrasadas em destaque. */
export default function Encomendas() {
  const [itens, setItens] = useState<Linha[] | null>(null)

  useEffect(() => {
    supabase.from('venda_itens')
      .select('id, venda_id, descricao, quantidade, etapa, data_prevista, ourives, venda:vendas(data, cancelada, cliente:clientes(nome))')
      .eq('sob_encomenda', true).neq('etapa', 'entregue').order('data_prevista', { ascending: true, nullsFirst: false })
      .then(({ data }) => setItens(((data ?? []) as unknown as Linha[]).filter((i) => !i.venda?.cancelada)))
  }, [])

  const hoje = hojeISO()
  const atrasadas = (itens ?? []).filter((i) => i.data_prevista && i.data_prevista < hoje)

  return (
    <div>
      <h1 className="titulo-pagina">Encomendas</h1>
      <p className="texto-suave">Peças vendidas que ainda vão ser entregues. Toque numa para mudar a etapa.</p>
      {itens === null && <p className="texto-suave">Carregando…</p>}
      {itens?.length === 0 && <p className="cartao texto-suave">Nenhuma encomenda em andamento.</p>}
      {atrasadas.length > 0 && <p className="aviso-atencao">{atrasadas.length} encomenda(s) com a entrega prevista já passada.</p>}

      <div className="colunas-etapas">
        {ETAPAS.filter((e) => e.valor !== 'entregue').map((e) => {
          const lista = (itens ?? []).filter((i) => i.etapa === e.valor)
          return (
            <section key={e.valor} className="cartao">
              <h2>{e.rotulo} <span className="texto-suave pequeno">({lista.length})</span></h2>
              {lista.length === 0 && <p className="texto-suave pequeno">Nada aqui.</p>}
              <ul className="lista-simples">
                {lista.map((i) => {
                  const atrasada = i.data_prevista && i.data_prevista < hoje
                  return (
                    <li key={i.id}>
                      <Link to={`/vendas/${i.venda_id}`} className="linha-encomenda">
                        <strong>{i.quantidade > 1 ? `${i.quantidade}× ` : ''}{i.descricao}</strong>
                        <span className="texto-suave pequeno bloco">{i.venda?.cliente?.nome}{i.ourives ? ` · ${i.ourives}` : ''}</span>
                        <span className={`pequeno bloco ${atrasada ? 'aviso-velho' : 'texto-suave'}`}>
                          {i.data_prevista ? `Previsão ${dataBR(i.data_prevista)}${atrasada ? ' · atrasada' : ''}` : 'Sem previsão de entrega'}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}
