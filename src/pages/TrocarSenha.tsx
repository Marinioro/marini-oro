import { useState } from 'react'
import { FormularioSenha } from './NovaSenha'

export default function TrocarSenha() {
  const [ok, setOk] = useState(false)
  return (
    <div className="pagina-estreita">
      <h1 className="titulo-pagina">Trocar senha</h1>
      {ok && <p className="aviso-ok" role="status">Senha trocada com sucesso.</p>}
      <div className="cartao">
        <FormularioSenha aoSalvar={() => setOk(true)} textoBotao="Trocar senha" />
      </div>
    </div>
  )
}
