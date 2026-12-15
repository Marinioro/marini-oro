import { useEffect, useState } from 'react'

export type FotoMostrada = { id: string; mini: string; grande: string }

/** Miniaturas que abrem em tela cheia com um toque (com setas e fechar). */
export default function Galeria({ fotos, aoRemover }: { fotos: FotoMostrada[]; aoRemover?: (id: string) => void }) {
  const [aberta, setAberta] = useState<number | null>(null)

  useEffect(() => {
    if (aberta === null) return
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAberta(null)
      if (e.key === 'ArrowRight') setAberta((i) => (i === null ? null : (i + 1) % fotos.length))
      if (e.key === 'ArrowLeft') setAberta((i) => (i === null ? null : (i - 1 + fotos.length) % fotos.length))
    }
    window.addEventListener('keydown', tecla)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', tecla)
      document.body.style.overflow = ''
    }
  }, [aberta, fotos.length])

  if (!fotos.length) return null

  return (
    <>
      <div className="galeria">
        {fotos.map((f, i) => (
          <div key={f.id} className="galeria-item">
            <button type="button" className="galeria-botao" onClick={() => setAberta(i)} aria-label={`Ampliar foto ${i + 1}`}>
              <img src={f.mini} alt={`Foto ${i + 1}`} loading="lazy" />
            </button>
            {aoRemover && (
              <button type="button" className="galeria-remover" onClick={() => aoRemover(f.id)} aria-label={`Tirar foto ${i + 1}`}>×</button>
            )}
          </div>
        ))}
      </div>
      {aberta !== null && fotos[aberta] && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label="Foto ampliada" onClick={() => setAberta(null)}>
          <img src={fotos[aberta].grande} alt={`Foto ${aberta + 1} ampliada`} onClick={(e) => e.stopPropagation()} />
          <button type="button" className="lightbox-fechar" onClick={() => setAberta(null)} aria-label="Fechar">×</button>
          {fotos.length > 1 && (
            <>
              <button type="button" className="lightbox-seta esq" aria-label="Foto anterior"
                onClick={(e) => { e.stopPropagation(); setAberta((aberta - 1 + fotos.length) % fotos.length) }}>‹</button>
              <button type="button" className="lightbox-seta dir" aria-label="Próxima foto"
                onClick={(e) => { e.stopPropagation(); setAberta((aberta + 1) % fotos.length) }}>›</button>
              <span className="lightbox-contador">{aberta + 1} / {fotos.length}</span>
            </>
          )}
        </div>
      )}
    </>
  )
}
