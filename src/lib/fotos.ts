import { supabase } from './supabase'

/**
 * Fotos: cada foto é guardada em dois tamanhos, no bucket privado "fotos".
 *  - grande: lado maior 1600 px, JPEG 85% (~300-500 KB), boa para ver detalhes da joia ampliada;
 *  - mini: lado maior 480 px, JPEG 78% (~40 KB), para listas carregarem rápido no celular.
 * As fotos só abrem com login (links temporários, válidos por 1 hora).
 */

const BUCKET = 'fotos'

async function carregarImagem(arquivo: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    // Respeita a orientação da foto do celular
    return await createImageBitmap(arquivo, { imageOrientation: 'from-image' })
  } catch {
    const url = URL.createObjectURL(arquivo)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

async function reduzir(img: ImageBitmap | HTMLImageElement, ladoMaior: number, qualidade: number): Promise<Blob> {
  const w = 'naturalWidth' in img ? img.naturalWidth : img.width
  const h = 'naturalHeight' in img ? img.naturalHeight : img.height
  const escala = Math.min(1, ladoMaior / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * escala)
  canvas.height = Math.round(h * escala)
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error('Falha ao preparar a foto.'))), 'image/jpeg', qualidade))
}

/** Diminui e envia uma foto. Devolve os caminhos guardados. */
export async function enviarFoto(pasta: string, arquivo: File) {
  if (!arquivo.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.')
  const img = await carregarImagem(arquivo)
  const [grande, mini] = await Promise.all([reduzir(img, 1600, 0.85), reduzir(img, 480, 0.78)])
  const nome = crypto.randomUUID()
  const caminho = `${pasta}/${nome}.jpg`
  const caminhoMini = `${pasta}/${nome}_mini.jpg`
  const opcoes = { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' }
  const [a, b] = await Promise.all([
    supabase.storage.from(BUCKET).upload(caminho, grande, opcoes),
    supabase.storage.from(BUCKET).upload(caminhoMini, mini, opcoes),
  ])
  if (a.error || b.error) throw new Error('Não foi possível enviar a foto. Verifique a internet.')
  return { caminho, caminho_mini: caminhoMini }
}

/** Links temporários (1 hora) para mostrar fotos privadas. */
export async function linksDasFotos(caminhos: string[]): Promise<Record<string, string>> {
  const unicos = [...new Set(caminhos.filter(Boolean))]
  if (!unicos.length) return {}
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(unicos, 3600)
  const links: Record<string, string> = {}
  for (const d of data ?? []) if (d.path && d.signedUrl) links[d.path] = d.signedUrl
  return links
}

export async function espacoUsado(): Promise<number> {
  const { data } = await supabase.rpc('espaco_fotos')
  return Number(data ?? 0)
}

export function tamanhoLegivel(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2).replace('.', ',')} GB`
}
