import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_KEY as string

if (!url || !key) {
  throw new Error('Configuração do Supabase ausente (.env).')
}

export const ambiente = (import.meta.env.VITE_AMBIENTE as string) || 'teste'

export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
    storageKey: `marini-${ambiente}`,
  },
})

// O aviso de "link de senha nova" (PASSWORD_RECOVERY) acontece logo ao abrir o link,
// antes de as telas existirem. Por isso escutamos aqui, assim que o programa carrega,
// e guardamos a informação para a tela de login usar depois.
let recuperacaoPendente = false
const ouvintes = new Set<() => void>()

supabase.auth.onAuthStateChange((evento) => {
  if (evento === 'PASSWORD_RECOVERY') {
    recuperacaoPendente = true
    ouvintes.forEach((f) => f())
  }
})

export function veioDoLinkDeSenha() {
  return recuperacaoPendente
}

export function aoReceberLinkDeSenha(f: () => void) {
  ouvintes.add(f)
  return () => ouvintes.delete(f)
}

export function limparLinkDeSenha() {
  recuperacaoPendente = false
}
