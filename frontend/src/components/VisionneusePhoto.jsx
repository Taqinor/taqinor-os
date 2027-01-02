// Une photo en grand, au-dessus de la fiche ouverte. Fenêtre Radix dans un
// portail : elle occupe l'écran même depuis un volet, et Échap ou la croix ne
// ferment qu'elle, la fiche dessous reste ouverte.
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/Dialog'
import { IconButton } from '../ui'

export default function VisionneusePhoto({ photos, index, onIndex, onFermer }) {
  const photo = index == null ? null : photos[index]
  if (!photo) return null
  const plusieurs = photos.length > 1
  const aller = (pas) => onIndex((index + pas + photos.length) % photos.length)
  const auClavier = (e) => {
    const pas = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!pas || !plusieurs) return
    e.preventDefault()
    aller(pas)
  }
  return (
    <Dialog open onOpenChange={(ouvert) => { if (!ouvert) onFermer() }}>
      <DialogContent
        showClose={false}
        onKeyDown={auClavier}
        onClick={(e) => { if (e.target === e.currentTarget) onFermer() }}
        className="flex h-dvh max-h-none w-screen max-w-none items-center justify-center rounded-none border-0 bg-black/90 p-4"
      >
        <img src={photo.url} alt={photo.filename} className="max-h-[80dvh] max-w-full rounded-md object-contain" />
        <IconButton label="Fermer" variant="outline" className="absolute end-3 top-3 size-11" onClick={onFermer}>
          <X />
        </IconButton>
        {plusieurs && (
          <>
            <IconButton label="Précédent" variant="outline" className="absolute start-3 top-1/2 size-11" onClick={() => aller(-1)}>
              <ChevronLeft />
            </IconButton>
            <IconButton label="Suivant" variant="outline" className="absolute end-3 top-1/2 size-11" onClick={() => aller(1)}>
              <ChevronRight />
            </IconButton>
          </>
        )}
        <div className="absolute inset-x-4 bottom-4 text-center text-sm text-white">
          <DialogTitle className="truncate text-sm font-medium text-white">{photo.filename}</DialogTitle>
          <DialogDescription className="text-sm text-white">
            {[photo.legende, plusieurs && `${index + 1} sur ${photos.length}`].filter(Boolean).join(' · ') || 'Photo'}
          </DialogDescription>
        </div>
      </DialogContent>
    </Dialog>
  )
}
