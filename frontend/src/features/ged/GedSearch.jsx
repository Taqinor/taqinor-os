// GED13, DT-42 — la recherche de la bibliothèque : un champ, trois puces qui se
// cumulent, et ce qu'elles trouvent (documents et pièces jointes des fiches).
// Sans critère, l'écran montre `children` : le dossier choisi.
import { useEffect, useState } from 'react'
import { BookmarkPlus, Inbox, Loader2, Search } from 'lucide-react'
import gedApi from '../../api/gedApi'
import { Button, Checkbox, EmptyState, Input, Label, toast } from '../../ui'
import { toutesLesPages } from './listesGed'
import { filtresPoses } from './filtresRecherche'
import PucesRecherche from './PucesRecherche'
import RaccourcisGed from './RaccourcisGed'
import ResultatsRecherche from './ResultatsRecherche'
import useRecherche, { AUCUN } from './useRecherche'

/** Une vue enregistrée, ancienne (`query`, `tagId`) ou d'aujourd'hui, en critères. */
function criteresDeLaVue({ criteres: c }, tags) {
  const tag = c?.tag ?? (c?.tagId ? { id: c.tagId, nom: tags.find((t) => t.id === c.tagId)?.nom ?? 'enregistrée' } : null)
  return {
    ...AUCUN, q: c?.q ?? c?.query ?? '', client: c?.client ?? null, type: c?.type ?? '',
    depuis: c?.depuis ?? '', jusqua: c?.jusqua ?? '', tag,
  }
}

function EnregistrerVue({ criteres, onFini }) {
  const [nom, setNom] = useState('')
  const [partagee, setPartagee] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const enregistrer = async (e) => {
    e.preventDefault()
    setEnvoi(true)
    try {
      await gedApi.createVue({ nom: nom.trim(), criteres, partagee })
      toast.success('Recherche enregistrée.')
      onFini()
    } catch {
      toast.error('Enregistrement impossible.')
      setEnvoi(false)
    }
  }
  return (
    <form onSubmit={enregistrer} className="flex flex-wrap items-end gap-2 rounded-md border border-border p-2">
      <div className="grid min-w-44 flex-1 gap-1">
        <Label htmlFor="ged-vue-nom">Nom de la recherche</Label>
        <Input id="ged-vue-nom" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex. Factures impayées" autoFocus />
      </div>
      <label className="flex min-h-9 items-center gap-1.5 text-sm max-md:min-h-11">
        <Checkbox style={{ minHeight: 0 }} checked={partagee} onCheckedChange={setPartagee} /> Partagée (toute la société)
      </label>
      <Button type="submit" size="sm" variant="secondary" disabled={!nom.trim() || envoi}>Enregistrer</Button>
      <Button type="button" size="sm" variant="ghost" onClick={onFini}>Annuler</Button>
    </form>
  )
}

/** DT-43 — rien trouvé : les mots restent ; enlever un filtre, ou parcourir. */
function RienTrouve({ criteres, onChanger, onEffacer }) {
  const filtres = filtresPoses(criteres)
  return (
    <EmptyState icon={Inbox}
      title={criteres.q ? `Aucune pièce trouvée pour « ${criteres.q} »` : 'Aucune pièce trouvée'}
      description={filtres.length ? 'Enlevez un filtre, ou parcourez les dossiers.' : 'Essayez un morceau du nom du fichier ou du client, ou parcourez les dossiers.'}
      action={(
        <span className="flex flex-wrap justify-center gap-2">
          {filtres.map((f) => (
            <Button key={f.cle} type="button" size="sm" variant="outline" onClick={() => onChanger(f.vide)}>Enlever « {f.libelle} »</Button>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={onEffacer}>Parcourir les dossiers</Button>
        </span>
      )} />
  )
}

function Trouve({ recherche, onOpenDocument }) {
  const { criteres, lecture, lu } = recherche
  if (lecture) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Recherche en cours…
      </p>
    )
  }
  if (lu.echec) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
        La recherche a échoué.
        <Button type="button" size="sm" variant="outline" onClick={recherche.relire}>Réessayer</Button>
      </div>
    )
  }
  if (!lu.pieces.length) {
    return <RienTrouve criteres={criteres} onChanger={recherche.changer} onEffacer={recherche.effacer} />
  }
  return (
    <>
      <div role="status">
        <h2 className="text-sm font-medium">
          {lu.total} {lu.total > 1 ? 'pièces trouvées' : 'pièce trouvée'}{criteres.q ? ` pour « ${criteres.q} »` : ''}
        </h2>
      </div>
      {lu.total > lu.pieces.length && (
        <p className="text-sm text-muted-foreground">Les {lu.pieces.length} plus récentes sont affichées : précisez la recherche.</p>
      )}
      <ResultatsRecherche pieces={lu.pieces} onOpenDocument={onOpenDocument} />
      <p className="text-xs text-muted-foreground">
        Un bout de mot suffit. La recherche regarde aussi les pièces jointes des fiches que vous avez le droit de voir.
      </p>
    </>
  )
}

/** `accueil` : aucun dossier choisi, les documents connus sont proposés. */
export default function GedSearch({ onOpenDocument, accueil = true, children }) {
  const recherche = useRecherche()
  const { criteres, active, changer } = recherche
  const [enregistre, setEnregistre] = useState(false)
  const [version, setVersion] = useState(0)
  const [tags, setTags] = useState([])
  useEffect(() => { // le nom de l'étiquette d'une ancienne vue
    toutesLesPages(gedApi.getTags).then(setTags).catch(() => setTags([]))
  }, [])
  const fini = () => { setEnregistre(false); setVersion((v) => v + 1) }
  return (
    <div className="grid min-w-0 content-start gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input type="search" value={criteres.q} onChange={(e) => changer({ q: e.target.value })} className="ps-9 max-md:min-h-11"
          placeholder="Nom d'un fichier, d'un client, référence…" aria-label="Rechercher une pièce" />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <PucesRecherche criteres={criteres} onChanger={changer} onEffacer={recherche.effacer} active={active} />
        {active && !enregistre && (
          <Button type="button" size="sm" variant="ghost" onClick={() => setEnregistre(true)}>
            <BookmarkPlus className="size-4" aria-hidden="true" /> Enregistrer
          </Button>
        )}
      </div>
      {active && enregistre && <EnregistrerVue criteres={criteres} onFini={fini} />}
      {active ? <Trouve recherche={recherche} onOpenDocument={onOpenDocument} /> : (
        <>
          {accueil && (
            <RaccourcisGed version={version} onOpenDocument={onOpenDocument}
              onVue={(vue) => changer(criteresDeLaVue(vue, tags))} />
          )}
          {children}
        </>
      )}
    </div>
  )
}
