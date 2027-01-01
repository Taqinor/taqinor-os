// DT-39 — ce que la recherche trouve : documents de la bibliothèque et pièces
// jointes des fiches, chaque ligne disant d'où elle vient.
import { useState } from 'react'
import { Camera, FileText } from 'lucide-react'
import { Link, useInRouterContext } from 'react-router-dom'
import { estPhoto, provenanceTrouvee } from '../../components/provenancePiece'
import VisionneusePhoto from '../../components/VisionneusePhoto'
import { ROUTE } from '../../lib/search/entityRoutes'
import { Button } from '../../ui'
import NomDeFichier from '../../ui/NomDeFichier'

const FICHES = {
  'crm.lead': 'lead', 'crm.client': 'client', 'ventes.devis': 'devis',
  'facturation.facture': 'facture', 'installations.installation': 'chantier',
}

function LienFiche({ origine }) {
  const route = ROUTE[FICHES[origine?.model]]
  const dansRouteur = useInRouterContext()
  if (!route || !dansRouteur) return null
  return (
    <Button size="sm" variant="outline" asChild>
      <Link to={route(origine.id)} aria-label={`Ouvrir ${origine.libelle}`}>Ouvrir la fiche</Link>
    </Button>
  )
}

function Trouvee({ piece: p, onOuvrir }) {
  const Icone = estPhoto(p) ? Camera : FileText
  const contenu = (
    <>
      <NomDeFichier nom={p.nom} className="font-medium" />
      <span className="text-xs text-muted-foreground">{provenanceTrouvee(p)}</span>
    </>
  )
  const forme = 'grid min-w-0 flex-1 basis-40 content-center text-left hover:underline'
  return (
    <li className="flex flex-wrap items-center gap-2 py-2 text-sm">
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted">
        <Icone className="size-4 text-muted-foreground" aria-hidden="true" />
      </span>
      {onOuvrir
        ? <button type="button" aria-label={p.nom} className={forme} onClick={onOuvrir}>{contenu}</button>
        : <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={p.nom} className={forme}>{contenu}</a>}
      <LienFiche origine={p.origine} />
    </li>
  )
}

export default function ResultatsRecherche({ pieces, onOpenDocument }) {
  const [photo, setPhoto] = useState(null)
  const photos = pieces.filter((p) => p.source === 'piece' && estPhoto(p))
  const ouvrir = (p) => {
    if (p.source === 'document') return onOpenDocument && (() => onOpenDocument({ id: p.id, nom: p.nom }))
    return estPhoto(p) ? () => setPhoto(photos.indexOf(p)) : null
  }
  return (
    <>
      <ul className="divide-y divide-border" aria-label="Résultats de recherche">
        {pieces.map((p) => <Trouvee key={`${p.source}-${p.id}`} piece={p} onOuvrir={ouvrir(p)} />)}
      </ul>
      <VisionneusePhoto index={photo} onIndex={setPhoto} onFermer={() => setPhoto(null)}
        photos={photos.map((p) => ({ url: p.url, filename: p.nom, legende: provenanceTrouvee(p) }))} />
    </>
  )
}
