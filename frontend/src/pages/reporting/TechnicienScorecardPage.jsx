import { useEffect, useMemo, useState } from 'react'
import { UserCog } from 'lucide-react'
import api from '../../api/axios'
import fetchAllPages from '../../utils/fetchAllPages'
import reportingApi from '../../api/reportingApi'
import {
  Card, CardContent, EmptyState, Select, SelectTrigger, SelectValue,
  SelectContent, SelectItem,
} from '../../ui'
import { PageHeader } from '../../ui/PageHeader'
import { ChargementPage } from '../../ui/ChargementPage'
import { TableauLignes } from '../../ui/TableauDefilant'
import { StateBlock } from '../../components/StateBlock'
import { usePeriode } from '../../features/reporting/socle/usePeriode'
import { pct, jours } from '../../features/reporting/socle/formats'
import SelecteurPeriode from '../../features/reporting/socle/SelecteurPeriode'
import { useChargementRapport } from './useChargementRapport'

/* ============================================================================
   XFSM17 — Scorecard technicien (coaching), `reporting/insights/
   technicien-scorecard/`. Combine interventions terminées, jours-homme par
   intervention, pannes revenues, ponctualité et taux d'occupation — comparé à la MOYENNE
   ÉQUIPE. Réservé responsable/admin (jamais visible du technicien
   lui-même). `?technicien=<id>` est REQUIS côté backend.
   ========================================================================== */

const nombre = (v) => (v == null ? '—' : v)

// Chaque définition reprend le calcul serveur (`technicien_scorecard.py`).
const LIGNES = [
  { cle: 'interventions_terminees', label: 'Interventions terminées', format: nombre,
    definition: 'Interventions prévues sur la période, terminées ou validées.' },
  { cle: 'duree_reelle_moyenne_jours', label: 'Durée moyenne par intervention (jours-homme)', format: jours,
    definition: 'Temps sur site multiplié par la taille de l’équipe, en journées de 8 heures.' },
  { cle: 'taux_recidive_pct', label: 'Pannes revenues', format: pct,
    definition: 'Part des tickets du technicien marqués comme le retour d’une panne.' },
  { cle: 'ponctualite_pct', label: 'Arrivées à l’heure', format: pct,
    definition: 'Part des arrivées sur site dans le créneau promis.' },
  { cle: 'utilisation_pct', label: 'Taux d’occupation', format: pct,
    definition: 'Interventions affectées, comptées une journée chacune, rapportées aux jours disponibles. Calculé seulement avec une date de début et de fin.' },
]

function Fiche({ params }) {
  // parametres-requete: technicien, from, to
  const { data, loading, error, recharger } = useChargementRapport(reportingApi.technicienScorecard, params)
  if (loading) return <ChargementPage />
  if (error || !data) {
    return <StateBlock error="Impossible de charger le scorecard." onRetry={recharger} />
  }
  return (
    <Card>
      <CardContent className="p-0 sm:p-0">
        <TableauLignes enveloppe="overflow-x-auto" className="w-full border-collapse text-sm" aria-label="Scorecard technicien vs moyenne équipe"
          tete={(
            <thead>
              <tr className="border-b border-border">
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">Indicateur</th>
                <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">Technicien</th>
                <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">Moyenne équipe</th>
              </tr>
            </thead>
          )}>
          {LIGNES.map(({ cle, label, format, definition }) => (
            <tr key={cle} className="border-b border-border/60 last:border-b-0">
              <td className="px-3 py-2 text-sm text-foreground">
                {label}
                <div className="text-xs text-muted-foreground">{definition}</div>
              </td>
              <td className="px-3 py-2 text-right text-sm font-medium tabular-nums">{format(data.scorecard?.[cle])}</td>
              <td className="px-3 py-2 text-right text-sm text-muted-foreground tabular-nums">{format(data.moyenne_equipe?.[cle])}</td>
            </tr>
          ))}
        </TableauLignes>
      </CardContent>
    </Card>
  )
}

export default function TechnicienScorecardPage() {
  const { periode, params, changer } = usePeriode()
  const [techniciens, setTechniciens] = useState([])
  const [technicienId, setTechnicienId] = useState('')
  const [listeEnEchec, setListeEnEchec] = useState(false)
  const [essaiListe, setEssaiListe] = useState(0)

  useEffect(() => {
    let active = true
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      api.get('/users/', { params: { page, page_size: pageSize } }).then((r) => r.data))
      .then((rows) => {
        if (!active) return
        setTechniciens(Array.isArray(rows) ? rows : (rows?.results ?? []))
        setListeEnEchec(false)
      })
      .catch(() => { if (active) setListeEnEchec(true) })
    return () => { active = false }
  }, [essaiListe])

  const technicienOptions = useMemo(
    () => techniciens.map((u) => ({ value: String(u.id), label: u.username })),
    [techniciens],
  )

  const demande = useMemo(() => ({ technicien: technicienId, ...params }), [technicienId, params])

  return (
    <div className="page">
      <PageHeader
        title="Scorecard technicien"
        subtitle="Un technicien comparé à la moyenne de l’équipe : interventions, durée, pannes revenues, ponctualité, occupation."
      />
      <SelecteurPeriode periode={periode} onChange={changer} />
      <StateBlock error={listeEnEchec && 'Impossible de charger la liste des techniciens.'}
        onRetry={() => setEssaiListe((n) => n + 1)} />

      <div className="mb-4 flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Technicien</span>
        <Select value={technicienId} onValueChange={setTechnicienId}>
          <SelectTrigger className="w-64" aria-label="Choisir un technicien">
            <SelectValue placeholder="Choisir un technicien…" />
          </SelectTrigger>
          <SelectContent>
            {technicienOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {!technicienId ? (
        <EmptyState
          icon={UserCog}
          title="Choisissez un technicien"
          description="Le scorecard s’affiche une fois un technicien sélectionné."
          className="my-6"
        />
      ) : (
        <Fiche params={demande} />
      )}
    </div>
  )
}
