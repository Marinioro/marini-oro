import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { buscarProximasDatas, nomeDaData, textoFaltam, type ProximaData } from '../lib/clientes'

/** Quadro "Próximas datas especiais": quem procurar para sugerir um presente. */
export default function ProximasDatas({ dias = 30 }: { dias?: number }) {
  const [datas, setDatas] = useState<ProximaData[] | null>(null)
  const [erro, setErro] = useState(false)

  useEffect(() => {
    buscarProximasDatas(dias).then(setDatas).catch(() => setErro(true))
  }, [dias])

  return (
    <section className="cartao proximas">
      <h2>Próximas datas especiais</h2>
      <p className="texto-suave pequeno">Nos próximos {dias} dias: quem procurar para sugerir um presente.</p>
      {erro && <p className="aviso-erro">Não foi possível carregar as datas.</p>}
      {datas === null && !erro && <p className="texto-suave">Carregando…</p>}
      {datas?.length === 0 && <p className="texto-suave">Nenhuma data especial nos próximos {dias} dias.</p>}
      {datas && datas.length > 0 && (
        <ul className="lista-datas">
          {datas.map((d) => (
            <li key={d.data_id}>
              <Link to={`/clientes/${d.cliente_id}`} className="linha-data">
                <span className={`selo-dias ${d.faltam <= 7 ? 'urgente' : ''}`}>{textoFaltam(d.faltam)}</span>
                <span>
                  <strong>{d.cliente_nome}</strong>
                  <span className="texto-suave">
                    {' · '}{nomeDaData(d, d.conjuge_nome)}
                    {d.anos ? ` (${d.anos} ${d.tipo === 'casamento' ? 'anos de casados' : 'anos'})` : ''}
                    {' · '}{new Date(d.proxima + 'T12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
