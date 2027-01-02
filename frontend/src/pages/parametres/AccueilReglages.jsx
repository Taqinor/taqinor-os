// Accueil des Paramètres : une grande recherche au centre, ce qu'il reste à
// régler et les derniers changements à droite. La recherche elle-même vit dans
// ParametresEntreprise (`resultats`) : mêmes résultats que dans le menu.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import parametresApi from '../../api/parametresApi'
import { useHasPermission, useIsAdmin, useIsAdminOrResponsable } from '../../hooks/useHasPermission'
import { Button, Card, CardContent } from '../../ui'
import EchecLecture from './EchecLecture'
import MiseEnRoute from './MiseEnRoute'
import ResteARegler from './ResteARegler'
import { jourParle } from './jourParle'

const EXEMPLES = ['relance', 'TVA', 'validité du devis', 'mot de passe']

/** Les trois derniers changements ; rien sans le droit de lire le journal. */
function DerniersChangements() {
  const droit = useHasPermission('journal_activite_voir')
  const palier = useIsAdminOrResponsable()
  const permis = droit && palier
  const [lignes, setLignes] = useState([])
  const [erreur, setErreur] = useState(null)
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    if (!permis) return undefined
    let perime = false
    parametresApi.getAudit({ limit: 3, offset: 0 })
      .then(r => { if (!perime) { setLignes(r.data?.results ?? []); setErreur(null) } })
      .catch(e => { if (!perime) setErreur(e || true) })
    return () => { perime = true }
  }, [permis, essai])

  if (!permis) return null
  return (
    <Card data-testid="derniers-changements">
      <CardContent className="flex flex-col pt-4 sm:pt-5">
        <h3 className="border-b border-border pb-2 text-sm font-semibold text-foreground">Derniers changements</h3>
        <EchecLecture erreur={erreur} onRetry={() => setEssai(n => n + 1)} />
        {!erreur && lignes.length === 0 && (
          <p className="py-2 text-xs text-muted-foreground">Aucun changement pour l’instant.</p>
        )}
        {lignes.map(l => (
          <div key={l.id} className="border-b border-border py-2">
            <p className="text-[13px] font-medium text-foreground">{l.reglage}</p>
            {l.apres && (
              <p className="line-clamp-2 break-words text-xs text-foreground">
                {l.avant ? `${l.avant} → ${l.apres}` : l.apres}
              </p>
            )}
            <p className="truncate text-xs text-muted-foreground first-letter:uppercase">
              {[l.qui, jourParle(l.timestamp)].filter(Boolean).join(', ')}
            </p>
          </div>
        ))}
        <Link to="/parametres/journal" className="inline-flex items-center pt-2 text-[13px] font-medium text-foreground underline max-md:min-h-11">
          Voir tout le journal
        </Link>
      </CardContent>
    </Card>
  )
}

function Resultat({ r, premier, onOuvrir }) {
  const nom = `Ouvrir « ${r.titre} »`
  const bouton = { variant: premier ? 'default' : 'outline', className: 'shrink-0 max-sm:w-full max-md:min-h-11' }
  const texte = premier ? 'Ouvrir le réglage' : 'Ouvrir'
  return (
    <li data-testid="resultat-accueil"
      className={`flex flex-wrap items-center gap-3 border-b border-border px-3 py-3 ${premier ? 'rounded-lg bg-muted/60' : ''}`}>
      <div className="min-w-0 flex-1 basis-48">
        <p className="text-sm font-semibold text-foreground">{r.titre}</p>
        <p className="text-xs text-muted-foreground">{r.chemin}</p>
        {r.valeur != null
          ? <p className="truncate text-xs text-foreground">Aujourd’hui : {r.valeur}</p>
          : <p className="truncate text-xs text-muted-foreground">{r.mots}</p>}
      </div>
      {r.to
        ? <Button asChild {...bouton}><Link to={r.to} aria-label={nom}>{texte}</Link></Button>
        : <Button type="button" {...bouton} aria-label={nom} onClick={() => onOuvrir(r.tab, r.champ)}>{texte}</Button>}
    </li>
  )
}

export default function AccueilReglages({ search, setSearch, resultats, onOuvrir, profile, peutRegler }) {
  const cherche = search.trim().length >= 2
  // La liste de mise en route est au Directeur seul ; les autres gardent le manque.
  const Manques = useIsAdmin() ? MiseEnRoute : ResteARegler
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <h2 className="mb-3 font-display text-xl font-bold tracking-tight text-foreground">Quel réglage cherchez-vous ?</h2>
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-foreground" aria-hidden="true" />
            <input type="search" value={search} onChange={e => setSearch(e.target.value)}
              aria-label="Rechercher un réglage" placeholder="Un mot suffit : relance, ICE, TVA…"
              className="h-14 w-full rounded-xl border-2 border-foreground bg-card pl-12 pr-14 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden" />
            {search && (
              <button type="button" onClick={() => setSearch('')} aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg bg-muted text-foreground">
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
          {!cherche && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>Par exemple :</span>
              {EXEMPLES.map(mot => (
                <Button key={mot} type="button" variant="outline" size="sm" className="max-md:min-h-11"
                  onClick={() => setSearch(mot)}>{mot}</Button>
              ))}
            </div>
          )}
          <div role="status" className="mt-3 text-xs text-muted-foreground">
            {cherche && (resultats.length === 0
              ? `Aucun réglage pour « ${search.trim()} ». Essayez un autre mot, ou le menu.`
              : `${resultats.length} réglage${resultats.length > 1 ? 's' : ''} pour « ${search.trim()} ».`)}
          </div>
          {cherche && (
            <ul className="m-0 mt-2 list-none p-0">
              {resultats.map((r, i) => <Resultat key={r.id} r={r} premier={i === 0} onOuvrir={onOuvrir} />)}
            </ul>
          )}
        </CardContent>
      </Card>
      <div className="flex flex-col gap-5">
        {peutRegler && profile && <Manques profile={profile} onOuvrir={onOuvrir} />}
        <DerniersChangements />
      </div>
    </div>
  )
}
