// Verificação automática de segurança do acesso (somente no projeto de TESTE).
// Uso: node scripts/verificar-acesso.mjs
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const ler = (arq) =>
  Object.fromEntries(
    readFileSync(arq, 'utf8').split(/\r?\n/).filter((l) => l.includes('=')).map((l) => {
      const i = l.indexOf('=')
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()]
    }),
  )

const pub = ler('.env.teste')
const sec = ler('.segredos/teste.env')
if (!pub.VITE_SUPABASE_URL.includes('tkmzwaydxgcopntaoopr')) throw new Error('Só rodar no projeto de teste!')

const admin = createClient(sec.SUPABASE_URL, sec.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
const novoCliente = () => createClient(pub.VITE_SUPABASE_URL, pub.VITE_SUPABASE_KEY, { auth: { persistSession: false } })

let falhas = 0
const ok = (cond, msg) => { console.log(`${cond ? 'OK   ' : 'FALHA'} ${msg}`); if (!cond) falhas++ }
const senha = () => randomBytes(12).toString('base64url') + 'Aa1'

async function criarUsuaria(email, nome) {
  const p = senha()
  const { data, error } = await admin.auth.admin.createUser({ email, password: p, email_confirm: true })
  if (error) throw error
  if (nome) {
    const { error: e2 } = await admin.from('perfis').insert({ id: data.user.id, nome })
    if (e2) throw e2
  }
  return { id: data.user.id, email, senha: p }
}

const membro = await criarUsuaria(`verif.membro.${Date.now()}@marinioro.test`, 'Verificação (membro)')
const estranha = await criarUsuaria(`verif.estranha.${Date.now()}@marinioro.test`, null)

let clienteTeste, pecaTeste, fotoTeste, cotacaoTeste, vendaTeste
let anon, e
try {
  // 1. Sem login
  anon = novoCliente()
  const a1 = await anon.from('perfis').select('*')
  ok(a1.error || (a1.data ?? []).length === 0, 'sem login: não vê perfis')
  const a2 = await anon.from('historico').select('*')
  ok(a2.error || (a2.data ?? []).length === 0, 'sem login: não vê histórico')
  const a3 = await anon.auth.signUp({ email: `intrusa.${Date.now()}@marinioro.test`, password: senha() })
  ok(!!a3.error, 'cadastro público está desligado')

  // 2. Membro logado
  const m = novoCliente()
  const lm = await m.auth.signInWithPassword({ email: membro.email, password: membro.senha })
  ok(!lm.error, 'membro consegue entrar')
  const m1 = await m.from('perfis').select('id, nome')
  ok(!m1.error && m1.data.some((x) => x.id === membro.id), 'membro vê os perfis')
  const m2 = await m.from('perfis').update({ nome: 'Verificação (membro) alterado' }).eq('id', membro.id).select()
  ok(!m2.error && m2.data.length === 1, 'membro altera o próprio nome')
  const m3 = await m.from('historico').select('*').eq('registro_id', membro.id)
  const alteracao = (m3.data ?? []).find((h) => h.acao === 'UPDATE')
  ok(!!alteracao && alteracao.quem === membro.id, 'histórico registrou QUEM alterou')
  const m4 = await m.from('historico').delete().eq('registro_id', membro.id).select()
  ok(!!m4.error || (m4.data ?? []).length === 0, 'membro NÃO consegue apagar o histórico')
  const m5 = await m.from('historico').insert({ tabela: 'x', acao: 'INSERT' })
  ok(!!m5.error, 'membro NÃO consegue inventar linhas no histórico')

  // 3. Pessoa logada mas sem perfil (não é sócia)
  e = novoCliente()
  await e.auth.signInWithPassword({ email: estranha.email, password: estranha.senha })
  const e1 = await e.from('perfis').select('*')
  ok(!e1.error && e1.data.length === 0, 'logada sem perfil: não vê nada')
  const e2 = await e.from('historico').select('*')
  ok(!e2.error && e2.data.length === 0, 'logada sem perfil: não vê o histórico')

  // 4. Clientes (parte 2)
  const amanha = new Date(Date.now() + 36 * 3600 * 1000)
  const c1 = await m.from('clientes').insert({ nome: 'Cliente de Teste (verificação)', metais: ['amarelo'] }).select('id').single()
  ok(!c1.error && !!c1.data, 'membro cadastra cliente')
  clienteTeste = c1.data?.id
  const d1 = await m.from('datas_especiais').insert({ cliente_id: clienteTeste, tipo: 'aniversario', dia: amanha.getUTCDate(), mes: amanha.getUTCMonth() + 1 }).select('id').single()
  ok(!d1.error, 'membro cadastra data especial')
  const p1 = await m.rpc('proximas_datas', { dias: 3 })
  ok(!p1.error && (p1.data ?? []).some((x) => x.cliente_id === clienteTeste), 'aviso de próximas datas mostra a cliente')
  const u1 = await m.from('clientes').update({ aros: [{ mao: 'direita', dedo: 'anelar', aro: '14' }] }).eq('id', clienteTeste).select('atualizado_por').single()
  ok(!u1.error && u1.data?.atualizado_por === membro.id, 'cliente guarda QUEM alterou')
  const h1 = await m.from('historico').select('quem, acao').eq('tabela', 'clientes').eq('registro_id', clienteTeste)
  ok((h1.data ?? []).some((x) => x.acao === 'UPDATE' && x.quem === membro.id), 'histórico registra alteração de cliente')
  const x1 = await m.from('clientes').delete().eq('id', clienteTeste).select()
  ok(!!x1.error || (x1.data ?? []).length === 0, 'cliente NÃO pode ser apagada pelo programa')
  const s1 = await m.from('clientes').insert({ nome: '   ' })
  ok(!!s1.error, 'não salva cliente sem nome')

  const ac1 = await anon.from('clientes').select('*')
  ok(ac1.error || (ac1.data ?? []).length === 0, 'sem login: não vê clientes')
  const ac2 = await anon.from('datas_especiais').select('*')
  ok(ac2.error || (ac2.data ?? []).length === 0, 'sem login: não vê datas especiais')
  const ac3 = await anon.rpc('proximas_datas', { dias: 365 })
  ok(!!ac3.error || (ac3.data ?? []).length === 0, 'sem login: não vê próximas datas')
  const ac4 = await anon.from('clientes').insert({ nome: 'intrusa' })
  ok(!!ac4.error, 'sem login: não cadastra cliente')

  const e3 = await e.from('clientes').select('*')
  ok(!e3.error && e3.data.length === 0, 'logada sem perfil: não vê clientes')
  const e4 = await e.from('clientes').insert({ nome: 'intrusa' })
  ok(!!e4.error, 'logada sem perfil: não cadastra cliente')
  const e5 = await e.rpc('proximas_datas', { dias: 365 })
  ok(!e5.error && (e5.data ?? []).length === 0, 'logada sem perfil: não vê próximas datas')

  // 5. Peças, custos, fotos e ouro (parte 3)
  const pc = await m.from('pecas').insert({ nome: 'Peça de Teste (verificação)', tipo: 'anel', markup: 2 }).select('id').single()
  ok(!pc.error && !!pc.data, 'membro cadastra peça')
  pecaTeste = pc.data?.id
  const cu = await m.from('pecas_custos').insert([
    { peca_id: pecaTeste, categoria: 'ouro', gramas: 3, preco_grama: 500, quantidade: 1 },
    { peca_id: pecaTeste, categoria: 'pedra', descricao: 'brilhante', quantidade: 2, valor_unitario: 600 },
    { peca_id: pecaTeste, categoria: 'mao_de_obra', valor_unitario: 550, quantidade: 1 },
  ]).select('total')
  if (cu.error) console.log('   erro:', cu.error.message)
  ok(!cu.error && cu.data?.map((x) => Number(x.total)).join(',') === '1500,1200,550', 'custo de cada linha calculado certo (3 g × 500; 2 × 600; 550)')
  const rs = await m.from('pecas_resumo').select('custo_total').eq('id', pecaTeste).single()
  ok(Number(rs.data?.custo_total) === 3250, 'custo total da peça = 3.250')
  const xp = await m.from('pecas').delete().eq('id', pecaTeste).select()
  ok(!!xp.error || (xp.data ?? []).length === 0, 'peça NÃO pode ser apagada pelo programa')

  // Foto: um JPEG mínimo válido
  const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64')
  fotoTeste = `pecas/${pecaTeste}/verificacao.jpg`
  const up = await m.storage.from('fotos').upload(fotoTeste, jpeg, { contentType: 'image/jpeg' })
  ok(!up.error, 'membro envia foto')
  const lk = await m.storage.from('fotos').createSignedUrl(fotoTeste, 60)
  const baixou = lk.data?.signedUrl ? (await fetch(lk.data.signedUrl)).ok : false
  ok(baixou, 'membro vê a foto (link temporário)')
  const publico = await fetch(`${pub.VITE_SUPABASE_URL}/storage/v1/object/public/fotos/${fotoTeste}`)
  ok(!publico.ok, 'foto NÃO abre por endereço público direto')
  const rmf = await m.storage.from('fotos').remove([fotoTeste])
  const aindaExiste = (await admin.storage.from('fotos').list(`pecas/${pecaTeste}`)).data?.some((f) => f.name === 'verificacao.jpg')
  ok(!!rmf.error || aindaExiste, 'membro NÃO apaga arquivo de foto pelo programa')
  const esp = await m.rpc('espaco_fotos')
  ok(!esp.error && Number(esp.data) > 0, 'espaço usado pelas fotos aparece')

  const cot = await m.from('cotacoes_ouro').insert({ dia: '2000-01-01', grama_18k: 500, fonte: 'verificação', manual: true }).select('id').single()
  ok(!cot.error, 'membro registra ouro do dia')
  cotacaoTeste = cot.data?.id
  const cot2 = await m.from('cotacoes_ouro').insert({ dia: '2000-01-01', grama_18k: 501, fonte: 'verificação', manual: true })
  ok(!!cot2.error, 'não grava duas cotações no mesmo dia')
  const cot3 = await m.from('cotacoes_ouro').insert({ dia: '2000-01-02', grama_18k: 5, fonte: 'verificação', manual: true })
  ok(!!cot3.error, 'recusa ouro com valor absurdo')

  const rf = await m.from('pecas_referencias').insert({ peca_id: pecaTeste, loja: 'Vivara', preco: 12900, pedra: 'brilhante', pontos: '40 pontos', link: 'https://www.vivara.com.br/x' })
  ok(!rf.error, 'membro cadastra referência da concorrência')
  const rf2 = await m.from('pecas_referencias').insert({ peca_id: pecaTeste, loja: 'X', preco: 10, link: 'javascript:alert(1)' })
  ok(!!rf2.error, 'recusa link que não é de site (segurança)')
  // Estoque (parte 4)
  await m.from('pecas').update({ estoque_minimo: 3 }).eq('id', pecaTeste)
  const es1 = await m.from('estoque_itens').insert({ peca_id: pecaTeste, quantidade: 2, local: 'alessandra' }).select('id').single()
  ok(!es1.error, 'membro lança peça no estoque')
  const es2 = await m.from('estoque_itens').insert({ peca_id: pecaTeste, local: 'cliente' })
  ok(!!es2.error, 'não lança "com uma cliente" sem o nome da cliente')
  const es3 = await m.from('estoque_itens').insert({ peca_id: pecaTeste, local: 'juliana', dono: 'consignado' })
  ok(!!es3.error, 'não lança consignado sem dizer de quem é')
  const er = await m.from('estoque_resumo').select('quantidade, abaixo_do_minimo').eq('peca_id', pecaTeste).single()
  ok(er.data?.quantidade === 2 && er.data?.abaixo_do_minimo === true, 'estoque soma 2 e avisa que está abaixo do mínimo (3)')
  const es4 = await m.from('estoque_itens').update({ ativo: false }).eq('id', es1.data?.id)
  ok(!!es4.error, 'não tira do estoque sem data e motivo')
  const es5 = await m.from('estoque_itens').delete().eq('id', es1.data?.id).select()
  ok(!!es5.error || (es5.data ?? []).length === 0, 'item de estoque NÃO pode ser apagado')
  // Vendas (parte 5)
  const semCli = await m.from('vendas').insert({ vendedora: 'alessandra', recebedora: 'alessandra', forma_pagamento: 'pix_vista', total: 100 })
  ok(!!semCli.error, 'venda SEM cliente NÃO salva (direto no banco)')
  const semCli2 = await m.rpc('registrar_venda', { venda: { vendedora: 'alessandra', recebedora: 'alessandra', forma_pagamento: 'pix_vista', total: 100 }, itens: [{ origem: 'nova', descricao: 'x', preco_unitario: 100 }] })
  ok(!!semCli2.error, 'venda SEM cliente NÃO salva (pela tela)')
  const vd = await m.rpc('registrar_venda', {
    venda: { cliente_id: clienteTeste, vendedora: 'alessandra', recebedora: 'juliana', forma_pagamento: 'pix_parcelado', parcelas: 3, desconto_tipo: 'valor', desconto: 500, total: 9500 },
    itens: [
      { origem: 'estoque', peca_id: pecaTeste, estoque_item_id: es1.data?.id, descricao: 'Peça de teste', preco_unitario: 6500, custo_unitario: 3250 },
      { origem: 'nova', descricao: 'Encomenda teste', quantidade: 1, preco_unitario: 3500, custo_unitario: 1500, sob_encomenda: true, data_prevista: '2000-01-01' },
    ],
  })
  ok(!vd.error && !!vd.data, 'venda com cliente salva')
  vendaTeste = vd.data
  const vr = await m.from('vendas_resumo').select('total, custo, lucro, tem_encomenda_aberta').eq('id', vendaTeste).single()
  ok(Number(vr.data?.total) === 9500 && Number(vr.data?.custo) === 4750 && Number(vr.data?.lucro) === 4750 && vr.data?.tem_encomenda_aberta === true, 'venda: total 9.500, custo 4.750 (congelado), lucro 4.750, encomenda aberta')
  const er2 = await m.from('estoque_resumo').select('quantidade').eq('peca_id', pecaTeste).single()
  ok(er2.data?.quantidade === 1, 'venda deu baixa de 1 unidade no estoque (2 → 1)')
  await m.from('pecas_custos').update({ valor_unitario: 9999 }).eq('peca_id', pecaTeste).eq('categoria', 'mao_de_obra')
  const vr2 = await m.from('vendas_resumo').select('custo').eq('id', vendaTeste).single()
  ok(Number(vr2.data?.custo) === 4750, 'mudar o custo da peça depois NÃO muda o lucro da venda antiga')
  const xv = await m.from('vendas').delete().eq('id', vendaTeste).select()
  ok(!!xv.error || (xv.data ?? []).length === 0, 'venda NÃO pode ser apagada')
  const cv = await m.rpc('cancelar_venda', { venda_id: vendaTeste, motivo: 'teste' })
  const er3 = await m.from('estoque_resumo').select('quantidade').eq('peca_id', pecaTeste).single()
  ok(!cv.error && er3.data?.quantidade === 2, 'cancelar a venda devolve a peça ao estoque (1 → 2)')
  const vA = await anon.rpc('registrar_venda', { venda: { cliente_id: clienteTeste }, itens: [] })
  const vE = await e.rpc('registrar_venda', { venda: { cliente_id: clienteTeste, vendedora: 'alessandra', recebedora: 'alessandra', forma_pagamento: 'pix_vista', total: 1 }, itens: [{ origem: 'nova', descricao: 'x', preco_unitario: 1 }] })
  ok(!!vA.error && !!vE.error, 'sem login e sem perfil: não registra venda')
  for (const t of ['pecas', 'pecas_custos', 'pecas_fotos', 'pecas_resumo', 'cotacoes_ouro', 'pecas_referencias', 'estoque_itens', 'estoque_resumo', 'vendas', 'venda_itens', 'vendas_resumo']) {
    const r1 = await anon.from(t).select('*')
    const r2 = await e.from(t).select('*')
    ok((r1.error || (r1.data ?? []).length === 0) && (r2.error || (r2.data ?? []).length === 0), `sem login e sem perfil: não vê ${t}`)
  }
  const upA = await anon.storage.from('fotos').upload(`pecas/x/intrusa.jpg`, jpeg, { contentType: 'image/jpeg' })
  const upE = await e.storage.from('fotos').upload(`pecas/x/intrusa.jpg`, jpeg, { contentType: 'image/jpeg' })
  ok(!!upA.error && !!upE.error, 'sem login e sem perfil: não envia foto')
  const lkE = await e.storage.from('fotos').createSignedUrl(fotoTeste, 60)
  ok(!!lkE.error || !lkE.data?.signedUrl, 'logada sem perfil: não consegue link da foto')
  const pcE = await e.from('pecas').insert({ nome: 'intrusa' })
  ok(!!pcE.error, 'logada sem perfil: não cadastra peça')
} finally {
  // Limpa os dados temporários criados só para esta verificação.
  if (vendaTeste) await admin.from('vendas').delete().eq('id', vendaTeste)
  if (clienteTeste) await admin.from('clientes').delete().eq('id', clienteTeste)
  if (fotoTeste) await admin.storage.from('fotos').remove([fotoTeste])
  if (pecaTeste) await admin.from('pecas').delete().eq('id', pecaTeste)
  if (cotacaoTeste) await admin.from('cotacoes_ouro').delete().eq('id', cotacaoTeste)
  // Limpa as usuárias temporárias criadas só para esta verificação.
  await admin.auth.admin.deleteUser(membro.id)
  await admin.auth.admin.deleteUser(estranha.id)
}

console.log(falhas ? `\n${falhas} verificação(ões) falharam.` : '\nTodas as verificações passaram.')
process.exit(falhas ? 1 : 0)
