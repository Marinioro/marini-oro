import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import TelaAcesso from '../components/TelaAcesso'

/** Formulário de senha nova, usado no link de "esqueci a senha" e em "Trocar senha". */
export function FormularioSenha({ aoSalvar, textoBotao = 'Salvar senha' }: { aoSalvar: () => void; textoBotao?: string }) {
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (senha.length < 10) return setErro('A senha precisa ter pelo menos 10 caracteres.')
    if (!/[a-z]/.test(senha) || !/[A-Z]/.test(senha) || !/\d/.test(senha))
      return setErro('Use letras minúsculas, maiúsculas e pelo menos um número.')
    if (senha !== confirma) return setErro('As duas senhas não são iguais.')
    setEnviando(true)
    const { error } = await supabase.auth.updateUser({ password: senha })
    setEnviando(false)
    if (error) {
      if (/different from the old/i.test(error.message)) return setErro('A senha nova precisa ser diferente da atual.')
      return setErro('Não foi possível salvar. Tente de novo ou peça um link novo.')
    }
    setSenha('')
    setConfirma('')
    aoSalvar()
  }

  return (
    <form onSubmit={salvar} className="formulario">
      <p className="texto-suave">Mínimo de 10 caracteres, com letras maiúsculas, minúsculas e números.</p>
      <label>
        Senha nova
        <input type="password" autoComplete="new-password" required
          value={senha} onChange={(e) => setSenha(e.target.value)} />
      </label>
      <label>
        Repita a senha
        <input type="password" autoComplete="new-password" required
          value={confirma} onChange={(e) => setConfirma(e.target.value)} />
      </label>
      {erro && <p className="aviso-erro" role="alert">{erro}</p>}
      <button className="botao" disabled={enviando}>{enviando ? 'Salvando…' : textoBotao}</button>
    </form>
  )
}

export default function NovaSenha() {
  const { fimRecuperacao } = useAuth()
  return (
    <TelaAcesso titulo="Criar senha nova">
      <FormularioSenha
        aoSalvar={() => {
          window.history.replaceState(null, '', import.meta.env.BASE_URL)
          fimRecuperacao()
        }}
      />
    </TelaAcesso>
  )
}
