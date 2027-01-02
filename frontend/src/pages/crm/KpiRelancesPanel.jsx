// MRY29 — Cockpit CRM : panneau KPI du moteur de relances. Deux appels
// (`kpi_premier_contact` + `kpi_cadences`, contrats MRY25/MRY19/MRY21),
// jamais un chiffre inventé — `null` (dénominateur 0) rend « — », jamais 0 %.
// Distinct de `CrmInsightsPanel.jsx` (SLA en heures, ROI, objectifs) —
// inchangé.
import { useEffect, useState } from 'react'
import { Target } from 'lucide-react'
import crmApi from '../../api/crmApi'
import {
  Card, CardHeader, CardTitle, CardDescription, CardContent, Spinner,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { formatPercent } from '../../lib/format'
import { assezDeCas, partOuCompte } from './controleSuiviTexte'
import BlocPanne from '../../features/crm/relances/BlocPanne'

const PERIODES = [
  { value: '7', label: '7 jours' },
  { value: '30', label: '30 jours' },
  { value: '90', label: '90 jours' },
]

// `null` (dénominateur 0, règle « aucun chiffre inventé ») → tiret, jamais 0.
// L5F-076 — à qui se rapportent les chiffres, dit par le serveur ; code inconnu ou absent : rien.
const PORTEES = { equipe: 'toute l’équipe', vos_leads: 'vos leads' }

const dash = (v) => (v === null || v === undefined ? '—' : v)
const pct = (v) => (v === null || v === undefined ? '—' : formatPercent(v, { decimals: 1 }))

function Metric({ label, value, hint }) {
  return (
    <div className="rounded-lg border border-border bg-card p-2.5">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-display text-lg font-semibold tabular-nums">{value}</div>
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  )
}

// Le compte derrière le pourcentage, quand le serveur le sert ; sinon le pourcentage, comme avant.
const partServie = (n, total, part) => (total === undefined ? pct(part) : partOuCompte(n, total, part))

export default function KpiRelancesPanel() {
  const [jours, setJours] = useState('30')
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState(false)
  const [contact, setContact] = useState(null)
  const [cadences, setCadences] = useState(null)
  // « Réessayer » : incrémenté, il relance les deux lectures.
  const [tentative, setTentative] = useState(0)

  useEffect(() => {
    let active = true
    queueMicrotask(() => { if (active) { setLoading(true); setErreur(false) } })
    Promise.all([
      crmApi.getKpiPremierContact({ jours }),
      crmApi.getKpiCadences({ jours }),
    ]).then(([c, k]) => {
      if (!active) return
      setContact(c.data)
      setCadences(k.data)
    }).catch(() => { if (active) setErreur(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [jours, tentative])

  // F6 — jamais un objectif INVENTÉ côté écran : `null` (pendant le
  // chargement, sur erreur, ou si une future réponse omettait ce champ)
  // affiche « — » dans le titre (ci-dessous), JAMAIS un « 5 » par défaut qui
  // mentirait sur l'objectif réel de la société
  // (`CompanyProfile.premier_contact_objectif_min`) — le titre était rendu
  // AVANT la résolution du chargement (hors du if/else loading ci-dessous),
  // donc affichait « 5 » en dur à chaque ouverture d'écran, même pour une
  // société qui a configuré un autre objectif.
  const objectif = contact?.objectif_minutes ?? null
  const portee = PORTEES[contact?.portee]

  return (
    <Card data-testid="kpi-relances-panel">
      <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Target className="h-4 w-4" /> Premier contact &amp; relances
          </CardTitle>
          <CardDescription>
            Objectif « rappelé en moins de {objectif ?? '—'} min ouvrées » et bilan des relances{portee && ` · ${portee}`}.
          </CardDescription>
        </div>
        <Select value={jours} onValueChange={setJours}>
          <SelectTrigger className="w-28" aria-label="Période"><SelectValue /></SelectTrigger>
          <SelectContent>
            {PERIODES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Spinner />
        ) : erreur ? (
          <BlocPanne onReessayer={() => setTentative((n) => n + 1)}>
            Les chiffres de premier contact et de relances n’ont pas pu être chargés.
          </BlocPanne>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Metric
              label={`Touchés en moins de ${objectif ?? '—'} min`}
              value={partOuCompte(contact?.nb_sous_objectif, contact?.nb_leads, contact?.pct_sous_objectif)}
              hint={assezDeCas(contact?.nb_leads) ? `${contact.nb_sous_objectif} sur ${contact.nb_leads} leads` : undefined}
            />
            <Metric
              label="Médiane (min ouvrées)" value={dash(contact?.mediane_minutes_ouvrees)}
              hint={objectif === null ? undefined : `objectif : ${objectif} min`}
            />
            <Metric
              label="Nuit rappelés avant 9 h 30"
              value={dash(contact?.nb_nuit_rappeles_avant_930)}
              hint={contact ? `sur ${contact.nb_nuit} lead(s) de nuit` : undefined}
            />
            <Metric label="Joints sous 5 j ouvrés" value={partServie(cadences?.joints_sous_5j, cadences?.leads_crees, cadences?.joints_sous_5j_pct)} />
            <Metric label="Relances complètes" value={dash(cadences?.cadences_completes)} />
            <Metric label="Arrêtées (joint)" value={dash(cadences?.cadences_arretees_joint)} />
            <Metric label="Perdus avec motif" value={partServie(cadences?.perdus_avec_motif, cadences?.perdus, cadences?.perdus_avec_motif_pct)} />
            <Metric label="Signatures" value={dash(cadences?.signatures)} />
            <Metric label="Devis envoyés" value={dash(cadences?.devis_envoyes)} />
            <Metric label="Tentatives avant abandon" value={dash(cadences?.tentatives_moy_avant_abandon)} />
          </div>
        )}
      </CardContent>
    </Card>
  )
}
