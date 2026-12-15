import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

type Baixo = { peca_id: string; nome: string; quantidade: number; estoque_minimo: number }

/** Aviso das peças que estão abaixo do estoque mínimo. Não mostra nada se estiver tudo certo. */
export default function AvisoEstoque() {
  const [baixos, setBaixos] = useState<Baixo[]>([])

  useEffect(() => {
    supabase.from('estoque_resumo').select('peca_id, nome, quantidade, estoque_minimo').eq('abaixo_do_minimo', true).order('nome')
      .then(({ data }) => setBaixos((data ?? []) as Baixo[]))
  }, [])

  if (!baixos.length) return null
  return (
    <section className="cartao aviso-estoque">
      <h2>Estoque acabando</h2>
      <ul className="lista-simples">
        {baixos.map((b) => (
          <li key={b.peca_id}>
            <Link to={`/pecas/${b.peca_id}`}><strong>{b.nome}</strong></Link>
            <span className="texto-suave"> · tem {b.quantidade}, mínimo {b.estoque_minimo}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
