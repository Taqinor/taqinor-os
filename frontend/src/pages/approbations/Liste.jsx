import { CheckCircle2, ChevronRight, XCircle } from 'lucide-react'
import { Badge, Button, Card, Checkbox } from '../../ui'
import { formatMAD } from '../../lib/format'
import BandeAnnulation from './BandeAnnulation'
import {
  SOURCE_LABELS, CASE_TACTILE, CIBLE_TELEPHONE, aUnMontant, attenteEnMots, cleDe, nomDe, titreDe,
} from './mots'

/* La liste « À décider » : une carte par demande, le même DOM au bureau et au
   téléphone (la mise en page seule change). Aucun bouton ni case là où le
   serveur refuse (`peut_decider: false`) : sa raison est écrite à la place. Clé
   absente (ancien serveur) : la ligne reste décidable, le serveur tranche. */

const decidable = (r) => r.peut_decider !== false
// Ce que le serveur refuserait en lot ne se coche pas : il dit pourquoi.
const cochable = (r) => decidable(r) && !r.motif_hors_lot

function Ligne({ r, cochee, onCocher, occupee, onDecider, onOuvrir, raison }) {
  const cle = cleDe(r)
  const titre = titreDe(r)
  const attente = attenteEnMots(r.anciennete_jours)
  return (
    <Card data-testid={`approbation-ligne-${cle}`} className="p-3 sm:p-4">
      <div className="flex flex-wrap items-start gap-3">
        {decidable(r) ? (
          <Checkbox
            className={`mt-0.5 ${CASE_TACTILE}`}
            aria-label={`Choisir ${titre}`}
            checked={cochee && cochable(r)}
            disabled={!cochable(r)}
            title={r.motif_hors_lot || undefined}
            onCheckedChange={(v) => onCocher(v === true)}
          />
        ) : <span aria-hidden="true" className="size-4.5 shrink-0" />}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <button
            type="button"
            onClick={() => onOuvrir(r)}
            className="relative flex min-h-0 items-center gap-1 self-start text-left font-semibold text-foreground after:absolute after:inset-x-0 after:-inset-y-2.5 after:content-[''] hover:underline"
          >
            {titre}
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
          <span className="text-sm text-muted-foreground">
            {[r.demandeur, SOURCE_LABELS[r.source] || r.source].filter(Boolean).join(' · ')}
          </span>
          {r.detail && <span className="text-sm text-foreground">{r.detail}</span>}
          {/* L5 B3 — le rouge est réservé au retard et à l'urgent. */}
          {(r.en_retard || attente) && (
            <span className={r.en_retard ? 'text-sm font-medium text-destructive' : 'text-sm text-muted-foreground'}>
              {r.en_retard ? ['En retard', attente].filter(Boolean).join(' · ') : attente}
            </span>
          )}
          <span className="flex flex-wrap gap-1.5 empty:hidden">
            {['urgente', 'haute'].includes(r.priorite) && (
              <Badge tone={r.priorite === 'urgente' ? 'danger' : 'warning'}>{r.priorite}</Badge>
            )}
            {/* VX218 — relance ou escalade déjà envoyée ; jamais relancée : rien. */}
            {r.niveau_escalade && (
              <Badge tone="warning">{r.niveau_escalade === 'escalade' ? 'Escaladée' : 'Relancée'}</Badge>
            )}
            {r.ma_demande && <Badge tone="neutral">Ma demande</Badge>}
            {nomDe(r.au_nom_de) && <Badge tone="info">Au nom de {nomDe(r.au_nom_de)}</Badge>}
          </span>
        </div>
        {aUnMontant(r) && (
          <span className="whitespace-nowrap text-right text-base font-semibold tabular-nums">{formatMAD(r.montant)}</span>
        )}
        {decidable(r) ? (
          <div className="flex justify-end gap-2 max-md:w-full max-md:[&>button]:flex-1">
            <Button
              size="sm" className={CIBLE_TELEPHONE} variant="secondary"
              disabled={occupee === cle}
              onClick={() => onDecider(r, 'approuver')}
              data-testid={`approbation-approve-${cle}`}
            >
              <CheckCircle2 /> Approuver
            </Button>
            <Button
              size="sm" className={CIBLE_TELEPHONE} variant="outline"
              disabled={occupee === cle}
              onClick={() => onDecider(r, 'refuser')}
              data-testid={`approbation-reject-${cle}`}
            >
              <XCircle /> Refuser
            </Button>
          </div>
        ) : r.motif_blocage ? (
          <p className="w-full text-sm text-muted-foreground md:w-auto md:max-w-xs">{r.motif_blocage}</p>
        ) : null}
        {decidable(r) && r.motif_hors_lot && r.motif_hors_lot !== r.detail && (
          <p className="w-full text-sm text-muted-foreground">{r.motif_hors_lot}</p>
        )}
        {raison && <p role="alert" className="w-full text-sm text-destructive">{raison}</p>}
      </div>
    </Card>
  )
}

export default function Liste({
  lignes, groupes, cochees, onCocher, actionsLot, occupee, onDecider, onOuvrir,
  attentes, onAnnuler, raisons,
}) {
  const choisissables = lignes.filter((r) => cochable(r) && !attentes[cleDe(r)])
  const choisies = choisissables.filter((r) => cochees.has(cleDe(r)))
  const tout = choisissables.length > 0 && choisies.length === choisissables.length

  const cocher = (cles, coche) => {
    const n = new Set(cochees)
    cles.forEach((c) => (coche ? n.add(c) : n.delete(c)))
    onCocher(n)
  }

  const retard = groupes ? lignes.filter((r) => r.en_retard) : []
  const sections = retard.length === 0
    ? [{ id: 'toutes', lignes }]
    : [
      { id: 'retard', titre: `En retard (${retard.length})`, lignes: retard },
      { id: 'ensuite', titre: `Ensuite (${lignes.length - retard.length})`, lignes: lignes.filter((r) => !r.en_retard) },
    ].filter((s) => s.lignes.length > 0)

  if (lignes.length === 0) {
    return <p className="py-4 text-sm text-muted-foreground">Aucune demande ne correspond.</p>
  }

  return (
    <div className="flex flex-col gap-3">
      {choisissables.length > 0 && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <Checkbox
            className={CASE_TACTILE}
            aria-label="Tout sélectionner"
            checked={tout ? true : choisies.length > 0 ? 'indeterminate' : false}
            onCheckedChange={() => cocher(choisissables.map(cleDe), !tout)}
          />
          Tout cocher
        </label>
      )}
      {choisies.length > 0 && (
        <div
          role="region"
          aria-label={`${choisies.length} ligne(s) sélectionnée(s)`}
          className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted p-2"
        >
          <span className="text-sm font-medium">
            {choisies.length} {choisies.length > 1 ? 'choisies' : 'choisie'}
          </span>
          {actionsLot(choisies)}
        </div>
      )}
      {sections.map((s) => (
        <div key={s.id} className="flex flex-col gap-2">
          {s.titre && <h3 className="text-sm font-semibold text-foreground">{s.titre}</h3>}
          <ul className="flex flex-col gap-2">
            {s.lignes.map((r) => (
              <li key={cleDe(r)}>
                {attentes[cleDe(r)] ? (
                  <BandeAnnulation r={r} attente={attentes[cleDe(r)]} onAnnuler={onAnnuler} />
                ) : (
                  <Ligne
                    r={r}
                    cochee={cochees.has(cleDe(r))}
                    onCocher={(v) => cocher([cleDe(r)], v)}
                    occupee={occupee}
                    onDecider={onDecider}
                    onOuvrir={onOuvrir}
                    raison={raisons[cleDe(r)]}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
