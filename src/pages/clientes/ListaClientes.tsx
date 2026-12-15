import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { normalizar } from '../../lib/clientes'
import ProximasDatas from '../../components/ProximasDatas'

type Linha = { id: string; nome: string; whatsapp: string | null; cidade: string | null; instagram: string | null }

export default function ListaClientes() {
  const [clientes, setClientes] = useState<Linha[] | null>(null)
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState(false)

  useEffect(() => {
    supabase
      .from('clientes')
      .select('id, nome, whatsapp, cidade, instagram')
      .order('nome')
      .then(({ data, error }) => (error ? setErro(true) : setClientes(data ?? [])))
  }, [])

  const filtradas = useMemo(() => {
    if (!clientes) return []
    const b = normalizar(busca)
    if (!b) return clientes
    const digitos = busca.replace(/\D/g, '')
    return clientes.filter(
      (c) =>
        normalizar(c.nome).includes(b) ||
        (c.instagram && normalizar(c.instagram).includes(b)) ||
        (digitos.length >= 3 && c.whatsapp?.replace(/\D/g, '').includes(digitos)),
    )
  }, [clientes, busca])

  return (
    <div>
      <div className="cabecalho-pagina">
        <h1 className="titulo-pagina">Clientes</h1>
        <Link to="/clientes/nova" className="botao botao-pequeno">+ Nova cliente</Link>
      </div>

      <ProximasDatas />

      <div className="cartao" style={{ marginTop: 16 }}>
        <input
          type="search"
          placeholder="Buscar por nome, Instagram ou telefone"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="campo-busca"
          aria-label="Buscar cliente"
        />
        {erro && <p className="aviso-erro">Não foi possível carregar as clientes.</p>}
        {clientes === null && !erro && <p className="texto-suave">Carregando…</p>}
        {clientes && clientes.length === 0 && (
          <p className="texto-suave">Nenhuma cliente cadastrada ainda. Toque em "+ Nova cliente".</p>
        )}
        {clientes && clientes.length > 0 && filtradas.length === 0 && (
          <p className="texto-suave">Nenhuma cliente encontrada para "{busca}".</p>
        )}
        <ul className="lista-clientes">
          {filtradas.map((c) => (
            <li key={c.id}>
              <Link to={`/clientes/${c.id}`} className="linha-cliente">
                <span className="avatar" aria-hidden="true">{c.nome.trim()[0]?.toUpperCase()}</span>
                <span>
                  <strong>{c.nome}</strong>
                  {(c.cidade || c.instagram) && (
                    <span className="texto-suave pequeno bloco">
                      {[c.instagram && '@' + c.instagram.replace(/^@/, ''), c.cidade].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {clientes && clientes.length > 0 && (
          <p className="texto-suave pequeno">{filtradas.length} de {clientes.length} clientes</p>
        )}
      </div>
    </div>
  )
}
