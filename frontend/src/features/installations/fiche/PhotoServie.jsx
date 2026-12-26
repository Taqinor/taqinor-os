import { useState } from 'react'
import usePhotosReservees, { PHOTOS_RESERVEES } from './usePhotosReservees'

/* Une photo que le serveur refuse à ce compte (ou qui ne se charge pas) est dite en
   mots, jamais montrée comme une image cassée. `lien` : la photo s'ouvre en grand. */
export default function PhotoServie({ src, alt, lien = null }) {
  const [refusee, setRefusee] = useState(null)
  if (refusee === src) return <span className="ch-photo-refusee">Photo non accessible</span>
  const image = <img src={src} alt={alt} loading="lazy" onError={() => setRefusee(src)} />
  return lien ? <a href={src} target="_blank" rel="noopener noreferrer" aria-label={lien}>{image}</a> : image
}

/* Les vignettes d'une entrée du fil : celles qui sont refusées sont comptées en UNE
   phrase (répétée par vignette, elle faisait déborder le fil au téléphone). `reste` :
   photos de l'entrée qui n'ont pas de vignette ici, dites « +7 » comme la maquette. Un compte à qui le serveur
   refuse ces photos le lit en mots : aucune image demandée, aucun lien. */
export function VignettesServies({ vignettes, style, styleImage, reste = 0, onReste }) {
  const [refusees, setRefusees] = useState([])
  const visibles = vignettes.filter((v) => !refusees.includes(v.url))
  const n = vignettes.length - visibles.length
  if (usePhotosReservees() && vignettes.length + reste > 0) return <span className="ch-photo-refusee">{PHOTOS_RESERVEES}</span>
  return (
    <span className="ch-fil__vignettes" style={style}>
      {visibles.map((v) => (
        <a key={v.id} href={v.url} target="_blank" rel="noopener noreferrer" className="ch-fil__vignette"
          aria-label={`Voir en grand : ${v.nom || 'photo du chantier'}`}>
          <img src={v.url} alt={v.nom || 'Photo du chantier'} loading="lazy" style={styleImage}
            onError={() => setRefusees((r) => [...r, v.url])} />
        </a>
      ))}
      {n > 0 && <span className="ch-photo-refusee">{n > 1 ? `${n} photos non accessibles` : 'Photo non accessible'}</span>}
      {reste > 0 && (onReste
        ? <button type="button" className="ch-fil__reste" aria-label={`Voir les photos du chantier (${reste} de plus)`} onClick={onReste}>+{reste}</button>
        : <span className="ch-fil__reste">+{reste}</span>)}
    </span>
  )
}
