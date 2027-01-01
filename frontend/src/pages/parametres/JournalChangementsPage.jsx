// TP-45 — page « Journal des changements » : qui a changé quoi, et quand.
// Les filtres partent au serveur ; la liste est `SettingsAuditFeed`.
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import parametresApi from '../../api/parametresApi'
import { dateHeureMaroc } from '../../lib/format'
import { Button } from '../../ui'
import SettingsAuditFeed from './SettingsAuditFeed'

const PERIODES = [
  ['7', '7 derniers jours'], ['30', '30 derniers jours'],
  ['90', '3 derniers mois'], ['365', '12 derniers mois'],
  ['', 'Depuis le début'],
]

const ilYA = (jours) => {
  const jour = new Date()
  jour.setDate(jour.getDate() - jours)
  return jour.toLocaleDateString('en-CA')
}

function Filtre({ nom, valeur, onChange, options }) {
  return (
    <select aria-label={nom} value={valeur}
      onChange={e => onChange(e.target.value)}
      className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground">
      {options.map(([v, libelle]) => <option key={v} value={v}>{libelle}</option>)}
    </select>
  )
}

function Detail({ ligne }) {
  return (
    <aside className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">{ligne.reglage}</h2>
        <p className="text-xs text-muted-foreground">{ligne.famille_label}</p>
      </div>
      <p className="text-sm text-muted-foreground">
        {ligne.qui || '—'}, {dateHeureMaroc(ligne.timestamp)}
      </p>
      {ligne.note ? <p className="text-sm text-foreground">{ligne.note}</p> : (
        [['Avant', ligne.avant], ['Après', ligne.apres]].map(([titre, texte]) => (
          <div key={titre} className="rounded-md border border-border p-2">
            <p className="text-xs text-muted-foreground">{titre}</p>
            <p className="whitespace-pre-wrap break-words text-sm text-foreground">
              {texte || '—'}
            </p>
          </div>
        ))
      )}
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
    <div className="flex flex-col gap-4 p-4">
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
      <div className={ligne ? 'grid gap-4 lg:grid-cols-[1fr_20rem]' : ''}>
        <SettingsAuditFeed params={params} onChoisir={setLigne} choisie={ligne?.id} />
        {ligne && <Detail ligne={ligne} />}
      </div>
    </div>
  )
}
