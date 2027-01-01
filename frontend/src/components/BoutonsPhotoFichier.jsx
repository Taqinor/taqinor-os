// DT-30 — au téléphone : « Photo » ouvre l'appareil, « Fichier » le choix des
// fichiers du téléphone. Même contrôle et mêmes rappels que `ui/FileUpload`.
import { useRef } from 'react'
import { Camera, FileText } from 'lucide-react'
import { Button } from '../ui'
import { formatFileSize, validateFiles } from '../ui/file-utils'

const IMAGES = 'image/png,image/jpeg,image/webp'

export default function BoutonsPhotoFichier({ accept, maxSize, onFiles, onReject, disabled, sujet = '', variantPhoto = 'outline', consigne = true }) {
  const appareil = useRef(null)
  const fichiers = useRef(null)
  const choisir = (e) => {
    const { accepted, rejected } = validateFiles(e.target.files, { accept, maxSize, multiple: true })
    e.target.value = ''
    if (rejected.length) onReject?.(rejected)
    if (accepted.length) onFiles(accepted)
  }
  const nom = (mot) => (sujet ? `${mot}, ${sujet}` : mot)
  return (
    <div className="grid gap-1.5">
      <div className="flex gap-2">
        <input ref={appareil} type="file" className="sr-only" tabIndex={-1} aria-label={nom('Prendre une photo')}
          accept={IMAGES} capture="environment" onChange={choisir} />
        <input ref={fichiers} type="file" className="sr-only" tabIndex={-1} aria-label={nom('Choisir des fichiers')}
          accept={accept} multiple onChange={choisir} />
        <Button type="button" variant={variantPhoto} className="min-h-11 flex-1" disabled={disabled}
          aria-label={nom('Photo')} onClick={() => appareil.current.click()}>
          <Camera aria-hidden="true" /> Photo
        </Button>
        <Button type="button" variant="outline" className="min-h-11 flex-1" disabled={disabled}
          aria-label={nom('Fichier')} onClick={() => fichiers.current.click()}>
          <FileText aria-hidden="true" /> Fichier
        </Button>
      </div>
      {consigne && (
        <p className="text-center text-xs text-muted-foreground">Photo ou PDF, {formatFileSize(maxSize).replace(',0', '')} au plus par fichier.</p>
      )}
    </div>
  )
}
