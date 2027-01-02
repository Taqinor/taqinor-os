// DT-39 — ce que la recherche trouve : documents de la bibliothèque et pièces
// jointes des fiches, chaque ligne disant d'où elle vient.
import { useState } from 'react'
import { Share2 } from 'lucide-react'
import { Link, useInRouterContext } from 'react-router-dom'
import { estPhoto, provenanceTrouvee } from '../../components/provenancePiece'
import Vignette from '../../components/Vignette'
import VisionneusePhoto from '../../components/VisionneusePhoto'
import { ROUTE } from '../../lib/search/entityRoutes'
import { Button } from '../../ui'
import NomDeFichier from '../../ui/NomDeFichier'
import { usePeutEnvoyerUnLien } from './droits'
import PartageDialog from './PartageDialog'

const FICHES = {
  'crm.lead': 'lead', 'crm.client': 'client', 'ventes.devis': 'devis',
  'facturation.facture': 'facture', 'installations.installation': 'chantier', 'sav.equipement': 'equipement',
}

function LienFiche({ origine }) {
  const route = ROUTE[FICHES[origine?.model]]
  const dansRouteur = useInRouterContext()
  if (!route || !dansRouteur) return null
  return (
    <Button size="sm" variant="outline" className="max-md:min-h-11" asChild>
      <Link to={route(origine.id)} aria-label={`Ouvrir la fiche : ${origine.libelle}`}>
        <span className="md:hidden">Fiche</span><span className="max-md:hidden">Ouvrir la fiche</span>
      </Link>
    </Button>
  )
}

function Trouvee({ piece: p, onOuvrir, onPartager }) {
  const contenu = (
    <>
      <NomDeFichier nom={p.nom} className="font-medium" />
      <span className="text-xs text-muted-foreground">{provenanceTrouvee(p)}</span>
    </>
  )
  const dit = [p.nom, provenanceTrouvee(p)].filter(Boolean).join(', ') // d'où elle vient s'entend aussi
  const forme = 'grid min-w-0 flex-1 basis-40 content-center text-left hover:underline'
  return (
    <li className="flex flex-wrap items-center gap-2 py-2 text-sm">
      <Vignette source={p.source} id={p.id} mime={p.mime} />
      {onOuvrir
        ? <button type="button" aria-label={dit} className={forme} onClick={onOuvrir}>{contenu}</button>
        : <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={dit} className={forme}>{contenu}</a>}
      {onPartager && (
        <Button type="button" size="sm" variant="outline" className="max-md:min-w-11" aria-label={`Partager ${p.nom}`} onClick={onPartager}>
          <Share2 aria-hidden="true" /> <span className="max-md:hidden">Partager</span>
        </Button>
      )}
      <LienFiche origine={p.origine} />
    </li>
  )
}

export default function ResultatsRecherche({ pieces, onOpenDocument }) {
  const [photo, setPhoto] = useState(null)
  const [partage, setPartage] = useState(null)
  const peutPartager = usePeutEnvoyerUnLien()
  const photos = pieces.filter((p) => p.source === 'piece' && estPhoto(p))
  const documents = pieces.filter((p) => p.source === 'document').map((p) => ({ id: p.id, nom: p.nom }))
  const ouvrir = (p) => {
    if (p.source === 'document') return onOpenDocument && (() => onOpenDocument({ id: p.id, nom: p.nom }, documents))
    return estPhoto(p) ? () => setPhoto(photos.indexOf(p)) : null
  }
  return (
    <>
      <ul className="divide-y divide-border" aria-label="Résultats de recherche">
        {pieces.map((p) => (
          <Trouvee key={`${p.source}-${p.id}`} piece={p} onOuvrir={ouvrir(p)}
            onPartager={peutPartager && p.source === 'document' ? () => setPartage(p) : null} />
        ))}
      </ul>
      {partage && <PartageDialog document={partage} onClose={() => setPartage(null)} />}
      <VisionneusePhoto index={photo} onIndex={setPhoto} onFermer={() => setPhoto(null)}
        photos={photos.map((p) => ({ url: p.url, filename: p.nom, legende: provenanceTrouvee(p) }))} />
    </>
  )
}
