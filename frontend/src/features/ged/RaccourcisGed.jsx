// ZGED7/8/13 — favoris, documents récents et vues enregistrées : atteindre un
// document connu sans rien taper.
import { useCallback, useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, Clock, Star, Trash2 } from 'lucide-react'
import gedApi from '../../api/gedApi'
import { Badge, Button, IconButton, toast } from '../../ui'
import NomDeFichier from '../../ui/NomDeFichier'
import { toutesLesPages } from './listesGed'

function Groupe({ titre, icone, children }) {
  const Icone = icone
  return (
    <section aria-label={titre} className="min-w-0">
      <h3 className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
        {Icone && <Icone className="size-3.5" aria-hidden="true" />} {titre}
      </h3>
      <ul className="flex flex-col gap-1">{children}</ul>
    </section>
  )
}

function Lien({ nom, onClick }) {
  return (
    <button type="button" aria-label={nom} className="flex min-h-6 min-w-0 max-w-full max-md:min-h-11 items-center text-left text-sm hover:underline" onClick={onClick}>
      <NomDeFichier nom={nom} />
    </button>
  )
}

/** `version` change quand une vue vient d'être enregistrée. */
export default function RaccourcisGed({ version, onOpenDocument, onVue }) {
  const [favoris, setFavoris] = useState([])
  const [recents, setRecents] = useState([])
  const [vues, setVues] = useState([])
  const [deplie, setDeplie] = useState(false)
  const relireVues = useCallback(() => toutesLesPages(gedApi.getVues).then(setVues).catch(() => setVues([])), [])
  useEffect(() => {
    gedApi.getMesFavoris().then((r) => setFavoris(r.data.documents)).catch(() => setFavoris([]))
    gedApi.getMesRecents({ limit: 5 }).then((r) => setRecents(r.data.consultes)).catch(() => setRecents([]))
  }, [])
  useEffect(() => { relireVues() }, [relireVues, version])
  const supprimer = (vue) => gedApi.deleteVue(vue.id)
    .then(() => { toast.success('Vue supprimée.'); relireVues() })
    .catch(() => toast.error('Suppression impossible (vue d’un autre utilisateur ?).'))

  if (!favoris.length && !recents.length && !vues.length) return null
  const documents = (liste) => liste.map((d) => <li key={d.id}><Lien nom={d.nom} onClick={() => onOpenDocument?.(d, liste)} /></li>)
  const Fleche = deplie ? ChevronDown : ChevronRight
  return (
    <>
    {/* Au téléphone, une ligne à ouvrir : les dossiers restent visibles à l'arrivée. */}
    <Button type="button" variant="ghost" className="min-h-11 justify-start px-1 md:hidden" aria-expanded={deplie} onClick={() => setDeplie(!deplie)}>
      <Fleche className="size-4" aria-hidden="true" /> Favoris, récents et recherches
    </Button>
    <div className={`grid gap-3 sm:grid-cols-3${deplie ? '' : ' max-md:hidden'}`} data-testid="ged-favoris-recents-vues">
      {favoris.length > 0 && <Groupe titre="Favoris" icone={Star}>{documents(favoris)}</Groupe>}
      {recents.length > 0 && <Groupe titre="Récemment consultés" icone={Clock}>{documents(recents)}</Groupe>}
      {vues.length > 0 && (
        <Groupe titre="Recherches enregistrées">
          {vues.map((v) => (
            <li key={v.id} className="flex items-center gap-1.5">
              <Lien nom={v.nom} onClick={() => onVue(v)} />
              {v.partagee && <Badge tone="info">partagée</Badge>}
              <IconButton variant="ghost" size="sm" label={`Supprimer la recherche ${v.nom}`} onClick={() => supprimer(v)}>
                <Trash2 />
              </IconButton>
            </li>
          ))}
        </Groupe>
      )}
    </div>
    </>
  )
}
