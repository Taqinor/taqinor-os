// Fiche ticket — suivi client, interventions et historique.
import { useState } from 'react'
import {
  Plus, StickyNote, Sparkles, Pencil, Wrench, History, Clock,
  Zap,
} from 'lucide-react'
import { timeAgo } from '../../lib/format'
// WIR19 — historique AuditLog record-scopé (visible au propriétaire du ticket
// sans la permission globale journal_activite_voir).
import ObjectHistoryButton from '../../features/audit/ObjectHistoryButton'
import TicketSuiviClientPanel from '../../pages/sav/TicketSuiviClientPanel'
import { INTERVENTION_TYPES } from '../../features/installations/statuses'
import {
  // APX30 — la liste des statuts OUVERTS vient de la source unique
  // (features/sav/ticketStatuses), jamais d'un littéral recopié ici.
  TICKET_OPEN_STATUSES,
} from '../../features/sav/ticketStatuses'
import {
  Button,
  Input,
  Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  FormField,
} from '../../ui'
import {
  formatDateFR,
} from '../../pages/sav/ticketsLogique'
import { SectionRepliee } from './SectionRepliee'

/** WR11/FG81+FG86 — SLA première réponse et suivi client. */
export function SectionSuiviClient({
  current, setCurrent, loadHistorique, onSaved, peutGerer, attenteBusy, reprendreApresAttente,
  mettreEnAttenteClient,
}) {
  return (
    <SectionRepliee icon={Clock} title="Suivi client & SLA"
                    resume={current.en_attente_client ? 'en attente client' : null}>
      <TicketSuiviClientPanel
        ticket={current}
        onUpdated={(t) => { setCurrent(t); loadHistorique(); onSaved?.() }}
      />
      {/* XSAV5 — pause/reprise SLA « en attente client ». */}
      <div className="flex items-center gap-2">
        {!peutGerer ? null : current.en_attente_client ? (
          <Button type="button" size="sm" variant="outline" loading={attenteBusy} onClick={reprendreApresAttente}>
            Reprendre après attente client
          </Button>
        ) : TICKET_OPEN_STATUSES.includes(current.statut) && !current.annule ? (
          <Button type="button" size="sm" variant="outline" loading={attenteBusy} onClick={mettreEnAttenteClient}>
            Mettre en attente client
          </Button>
        ) : null}
      </div>
    </SectionRepliee>
  )
}

/** Interventions (L313 — repliable). */
export function SectionInterventions({
  interventions, interv, setInterv, peutGerer, planBusy, planifierUnClic, intervBusy,
  addIntervention,
}) {
  return (
    <SectionRepliee icon={Wrench} title="Interventions" resume={interventions.length || null}>
      {/* WIR29 — création one-click depuis le ticket ; formulaire manuel conservé en option ci-dessous. */}
      {peutGerer && <div>
        <Button type="button" variant="outline" size="sm"
                loading={planBusy} onClick={planifierUnClic}>
          <Zap /> Planifier une intervention en un clic
        </Button>
      </div>}
      {interventions.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune intervention rattachée.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {interventions.map((iv) => (
            <li key={iv.id} className="rounded-lg border border-border bg-card p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{iv.type_intervention_display ?? iv.type_intervention}</span>
                <span className="text-xs text-muted-foreground">
                  Prévue {formatDateFR(iv.date_prevue)} · Réalisée {formatDateFR(iv.date_realisee)}
                </span>
              </div>
              <p className="mt-1 text-muted-foreground">
                {iv.technicien_nom ?? '—'}{iv.compte_rendu ? ` — ${iv.compte_rendu}` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Type">
          <Select value={interv.type_intervention}
                  onValueChange={(v) => setInterv((s) => ({ ...s, type_intervention: v }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {INTERVENTION_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Date prévue">
          <Input type="date" value={interv.date_prevue}
                 onChange={(e) => setInterv((s) => ({ ...s, date_prevue: e.target.value }))} />
        </FormField>
        <FormField label="Compte rendu" fullWidth>
          <Textarea rows={4} value={interv.compte_rendu}
                    onChange={(e) => setInterv((s) => ({ ...s, compte_rendu: e.target.value }))} />
        </FormField>
      </div>
      {peutGerer && <div>
        <Button type="button" variant="outline" size="sm"
                loading={intervBusy} disabled={!interv.type_intervention} onClick={addIntervention}>
          <Plus /> Ajouter une intervention
        </Button>
      </div>}
    </SectionRepliee>
  )
}

/** Historique (chatter) : les notes se lisent, les événements automatiques
    (création, modifications) attendent derrière un bouton (XS-B4). */
export function SectionHistorique({
  ticket, historique, noteBody, setNoteBody, postNote, peutGerer,
}) {
  const [toutVoir, setToutVoir] = useState(false)
  const notes = historique.filter((a) => a.kind === 'note')
  const autos = historique.length - notes.length
  const visibles = toutVoir ? historique : notes
  return (
    <SectionRepliee icon={History} title="Historique" ouverte>
      {/* WIR19 — traçabilité AuditLog de CE ticket, ouverte au propriétaire
          même sans la permission Journal globale. */}
      <div>
        <ObjectHistoryButton
          contentType="sav.ticket"
          objectId={ticket.id}
          label="Historique des modifications"
        />
      </div>
      <div className="flex gap-2">
        <Input placeholder="Écrire une note…" value={noteBody}
               onChange={(e) => setNoteBody(e.target.value)}
               onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); postNote() } }} />
        {peutGerer && <Button type="button" variant="outline" onClick={postNote}>Noter</Button>}
      </div>
      <div className="flex flex-col gap-2">
        {historique.length === 0 && <p className="text-sm text-muted-foreground">Aucune activité pour le moment.</p>}
        {visibles.map((a) => (
          <div key={a.id} className="rounded-lg border border-border bg-card p-2.5 text-sm">
            {a.kind === 'note' && (
              <span className="flex items-start gap-1.5">
                <StickyNote className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <span><strong>Note :</strong> {a.body}</span>
              </span>
            )}
            {a.kind === 'creation' && (
              <span className="flex items-start gap-1.5">
                <Sparkles className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" /> {a.body}
              </span>
            )}
            {a.kind === 'modification' && (
              <span className="flex items-start gap-1.5">
                <Pencil className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <span><strong>{a.field_label} :</strong> {a.old_value} → <strong>{a.new_value}</strong></span>
              </span>
            )}
            <span className="mt-0.5 block text-xs text-muted-foreground">
              — par {a.user_nom ?? '?'} · {timeAgo(a.created_at)}
            </span>
          </div>
        ))}
      </div>
      {autos > 0 && (
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={() => setToutVoir((v) => !v)}>
            {toutVoir ? 'masquer' : 'voir'} {autos} {autos > 1 ? 'événements automatiques' : 'événement automatique'}
          </Button>
        </div>
      )}
    </SectionRepliee>
  )
}
