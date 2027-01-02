// TP-45 — page « Journal des changements » : qui a changé quoi, et quand.
// Les filtres partent au serveur ; la liste est `SettingsAuditFeed`.
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import parametresApi from '../../api/parametresApi'
import { jourParle } from './jourParle'
import { ecartsJournal } from './ecartsJournal'
import { Button } from '../../ui'
import SettingsAuditFeed from './SettingsAuditFeed'
import { PhrasePortee } from './SectionEnregistrement'
import { TOUS_LES_ONGLETS } from './peConstants'

const PERIODES = [
  ['7', '7 derniers jours'], ['30', '30 derniers jours'],
  ['90', '3 derniers mois'], ['365', '12 derniers mois'],
  ['', 'Depuis le début'],
]

const bureau = () => window.matchMedia?.('(min-width: 1024px)').matches

const ilYA = (jours) => {
  const jour = new Date()
  jour.setDate(jour.getDate() - jours)
  return jour.toLocaleDateString('en-CA')
}

function Filtre({ nom, valeur, onChange, options }) {
  return (
    <select aria-label={nom} value={valeur}
      onChange={e => onChange(e.target.value)}
      className="h-9 max-md:h-11 max-sm:w-full rounded-md border border-border bg-background px-2 text-sm text-foreground">
      {options.map(([v, libelle]) => <option key={v} value={v}>{libelle}</option>)}
    </select>
  )
}

// « Clients et relances › Leads » : la famille, puis l'écran où corriger.
const chemin = ({ famille_label: famille, onglet }) => [
  famille, TOUS_LES_ONGLETS.find(t => t.key === onglet)?.label,
].filter(Boolean).join(' › ')

// Les valeurs entières d'une ligne : ce qui diffère, ou Avant et Après.
function Valeurs({ ligne }) {
  const ecarts = ecartsJournal(ligne)
  if (ecarts?.parties) {
    if (!ecarts.parties.length) {
      return <p className="text-sm text-foreground">Même contenu : aucune valeur n’a changé.</p>
    }
    return (
      <ul className="flex flex-col gap-2">
        {ecarts.parties.map((p) => (
          <li key={p.nom} className="rounded-md border border-border p-2 text-sm">
            <p className="text-xs text-muted-foreground">{p.nom}</p>
            <p className="break-words text-muted-foreground">
              {p.avant}{' → '}
              <strong className="font-medium text-foreground">{p.apres}</strong>
            </p>
          </li>
        ))}
      </ul>
    )
  }
  const { avant, apres } = ecarts ?? ligne
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-2">
      {[['Avant', avant], ['Après', apres]].map(([titre, texte]) => (
        <div key={titre} className={`min-w-0 rounded-md border p-2 ${titre === 'Après' ? 'border-foreground' : 'border-border'}`}>
          <p className="text-xs text-muted-foreground">{titre}</p>
          <p className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words text-sm font-medium text-foreground">
            {texte || '—'}
          </p>
        </div>
      ))}
    </div>
  )
}

function Detail({ ligne }) {
  return (
    <aside className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">{ligne.reglage}</h2>
        <p className="text-xs text-muted-foreground">{chemin(ligne)}</p>
      </div>
      <p className="text-sm text-muted-foreground">
        {[ligne.qui, jourParle(ligne.timestamp)].filter(Boolean).join(', ')}
      </p>
      {ligne.note
        ? <p className="text-sm text-foreground">{ligne.note}</p>
        : <Valeurs ligne={ligne} />}
      {ligne.onglet && <PhrasePortee section={ligne.onglet} />}
      {ligne.onglet && (
        <>
          <p className="text-xs text-muted-foreground">
            Pour revenir en arrière, ouvrez le réglage et corrigez la valeur.
          </p>
          <Button asChild className="self-start">
            <Link to={`/parametres?onglet=${ligne.onglet}`}>Ouvrir le réglage</Link>
          </Button>
        </>
      )}
    </aside>
  )
}

export default function JournalChangementsPage() {
  const [recherche, setRecherche] = useSearchParams()
  const [famille, setFamille] = useState('')
  const [personne, setPersonne] = useState('')
  // « Voir l'historique » montre tout l'écran, pas seulement le dernier mois.
  const onglet = recherche.get('onglet')
  const [periode, setPeriode] = useState(onglet ? '' : '30')
  const [choix, setChoix] = useState({ familles: [], personnes: [] })
  const [ligne, setLigne] = useState(null)
  const detail = useRef(null)
  // Sous 1024 px le détail passe au-dessus de la liste : on l'amène à l'écran.
  const choisir = (l) => {
    setLigne(l)
    if (!bureau()) setTimeout(() => detail.current?.scrollIntoView?.({ block: 'start' }), 0)
  }

  useEffect(() => {
    // Sans ces listes les filtres restent sur « tout » ; le journal, lui, dit
    // son propre échec.
    parametresApi.getAuditSections()
      .then(r => setChoix({
        familles: r.data?.familles ?? [], personnes: r.data?.personnes ?? [],
      }))
      .catch(e => console.debug('Filtres du journal indisponibles', e))
  }, [])

  const params = {
    ...(onglet && { onglet }),
    ...(famille && { famille }),
    ...(personne && { user: personne }),
    ...(periode && { date_debut: ilYA(Number(periode)) }),
  }
  const options = (tout, liste) => [
    ['', tout], ...liste.map(o => [String(o.value), o.label])]
  const filtrer = (poser) => (valeur) => { poser(valeur); setLigne(null) }

  return (
    <div className="flex flex-col gap-4 md:pl-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">Journal des changements</h1>
        <p className="text-sm text-muted-foreground">
          Qui a changé quoi, et quand. Les noms sont ceux des écrans.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Filtre nom="Famille" valeur={famille} onChange={filtrer(setFamille)}
          options={options('Toutes les familles', choix.familles)} />
        <Filtre nom="Personne" valeur={personne} onChange={filtrer(setPersonne)}
          options={options('Toutes les personnes', choix.personnes)} />
        <Filtre nom="Période" valeur={periode} onChange={filtrer(setPeriode)}
          options={PERIODES} />
        {onglet && (
          <Button type="button" variant="outline" size="sm"
            onClick={() => { setRecherche({}); setLigne(null) }}>
            Voir tous les réglages
          </Button>
        )}
      </div>
      <div className={ligne ? 'grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start' : ''}>
        {/* Au bureau, le premier changement est déjà ouvert à droite ; au
            téléphone le détail serait sous toute la liste : rien tant qu'on n'a
            pas choisi. */}
        <SettingsAuditFeed params={params} onChoisir={choisir} choisie={ligne?.id}
          limit={20} libellePlus="Voir plus"
          onLu={lignes => { if (bureau()) setLigne(lignes[0] ?? null) }} />
        {ligne && <div ref={detail} className="max-lg:order-first lg:sticky lg:top-4"><Detail ligne={ligne} /></div>}
      </div>
    </div>
  )
}
