// Nouveau fichier car : la phrase et son « Réessayer » se rendent à l'identique dans quatre panneaux de photo.
import { Button } from '../../../ui'

export default function AvisPhotoSecurite({ photo, versSecurite }) {
  if (!photo.motif) return null
  return (
    <span className="flex flex-col items-start gap-1.5">
      <span role="status" className="text-[13px] font-medium">{photo.motif}</span>
      {photo.enPanne && (
        <Button type="button" variant="outline" className="min-h-12" onClick={photo.relire}>Relire les consignes</Button>)}
      {!photo.enPanne && versSecurite && (
        <Button type="button" variant="outline" className="min-h-12" onClick={versSecurite}>Signer la sécurité</Button>)}
    </span>
  )
}
