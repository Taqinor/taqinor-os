// Fiche ticket — l'en-tête de DÉCISION (XS-S4), collant en haut de la fiche :
// statut, priorité, technicien et « Mettre à jour ». Seul exemplaire de ces
// champs (mêmes `fields` que le formulaire), le refus d'enregistrement avec eux.
import { useEffect, useState } from 'react'
import { AlertTriangle, Save } from 'lucide-react'
import savApi from '../../api/savApi'
import { TICKET_PRIORITES, statusLabel } from '../../features/sav/ticketStatuses'
import { ymdLocal } from '../../pages/sav/ticketsLogique'
import {
  Button,
  FormField,
  Input,
  Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { AttenteTicket } from './AttenteTicket'

function Champ({ libelle, children }) {
  return (
    <FormField label={libelle} className="min-w-0 gap-1 [&>label]:text-xs [&>label]:text-muted-foreground">
      {children}
    </FormField>
  )
}

/** Refus du serveur, et le forçage motivé d'une clôture sans facture (ACSV60). */
function Refus({
  saveError, forcerSansFacture, peutTaguer, motifSansFacture, setMotifSansFacture, saving,
  cloturerSansFacture,
}) {
  return (
    <>
      {saveError && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-sm text-destructive">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span className="break-words">{saveError}</span>
        </div>
      )}
      {forcerSansFacture && peutTaguer && (
        <div className="flex flex-col gap-2 rounded-lg border border-border p-2 text-sm" data-testid="cloture-sans-facture">
          <label htmlFor="motif-sans-facture" className="font-medium">Motif de la clôture sans facture</label>
          <Textarea id="motif-sans-facture" rows={2} value={motifSansFacture}
                    onChange={(e) => setMotifSansFacture(e.target.value)}
                    placeholder="Ex. : geste commercial" />
          <Button type="button" variant="outline" loading={saving}
                  disabled={!motifSansFacture.trim()} onClick={cloturerSansFacture}>
            Clôturer sans facture
          </Button>
        </div>
      )}
    </>
  )
}

const dansNJours = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return ymdLocal(d)
}

const jourLong = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(
  'fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

const jourCourt = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(
  'fr-FR', { weekday: 'short', day: 'numeric' })

/** Ce que le calendrier de la société dit d'un jour ; `null` tant qu'il n'a pas répondu. */
function useJourTravaille(date) {
  const [lu, setLu] = useState(null)
  useEffect(() => {
    let actif = true
    Promise.resolve()
      .then(() => savApi.getJourTravaille(date))
      .then((r) => { if (actif) setLu({ ...r.data, date }) })
      .catch(() => { if (actif) setLu({ date }) })
    return () => { actif = false }
  }, [date])
  return lu?.date === date ? lu : null
}

/** Les deux dates courantes en un clic (XS-F5). Demain chômé : le bouton pose, et
    nomme, le jour travaillé suivant. Il attend la réponse pour ne pas poser un dimanche. */
function RaccourcisDate({ value, set }) {
  const aujourdhui = dansNJours(0)
  const demain = dansNJours(1)
  const lu = useJourTravaille(demain)
  const suivant = lu?.travaille === false ? lu.prochain : demain
  const bouton = (jour, libelle, props) => (
    <Button type="button" size="sm" className="h-7 flex-1 px-2 text-xs" {...props}
            variant={value === jour ? 'secondary' : 'outline'} aria-pressed={value === jour}
            onClick={() => set('date_tournee', jour)}>
      {libelle}
    </Button>
  )
  return (
    <div className="flex gap-1">
      {bouton(aujourdhui, 'Aujourd’hui')}
      {suivant === demain
        ? bouton(demain, 'Demain', { disabled: !lu })
        : bouton(suivant, jourCourt(suivant), { title: `Prochain jour travaillé : ${jourLong(suivant)}` })}
    </div>
  )
}

/** Le client voit cette date : un jour non travaillé se dit, avec le suivant. */
function AvisJourChome({ date, set }) {
  const lu = useJourTravaille(date)
  if (lu?.travaille !== false) return null
  return (
    <div role="status" className="flex flex-col gap-1 text-xs">
      <p className="text-destructive">{jourLong(date)} : jour non travaillé. Le client verra cette date.</p>
      <Button type="button" size="sm" variant="outline" className="h-auto min-h-7 whitespace-normal px-2 text-xs"
              onClick={() => set('date_tournee', lu.prochain)}>
        Choisir {jourLong(lu.prochain)}
      </Button>
    </div>
  )
}

/** XS-F5 — la date de tournée du calendrier, posée ou changée depuis la fiche. */
function ChampTournee({ datePosee, value, set, peutGerer }) {
  return (
    <Champ libelle="Date de tournée">
      <Input type="date" aria-label="Date de tournée" value={value ?? ''} disabled={!peutGerer}
             onChange={(e) => set('date_tournee', e.target.value)} />
      {peutGerer && value && value !== datePosee && <AvisJourChome date={value} set={set} />}
      {peutGerer && <RaccourcisDate value={value} set={set} />}
      {datePosee && !value && (
        <p className="text-xs text-muted-foreground">
          La date du {jourLong(datePosee)} sera retirée avec « Mettre à jour ».
        </p>
      )}
    </Champ>
  )
}

export function EnTeteDecision({
  isDesktopSplit, datePosee, fields, set, statutsProposes, technicienOptions, peutGerer, peutReassigner,
  saving, save, cibleDirecte, reglableADistance, cloturer, ticket, onTicket, ...refus
}) {
  return (
    <>
      <section
        aria-label="Décision"
        // Les marges négatives annulent le retrait intérieur de l'enveloppe
        // (`p-4` panneau, `p-5` tiroir) : le bandeau colle au bord, opaque.
        className={`sticky z-10 flex shrink-0 flex-col gap-2 border-b border-border bg-card py-3 ${
          isDesktopSplit ? '-top-4 -mx-4 px-4' : '-top-5 -mx-5 px-5'}`}
      >
        <div className="grid grid-cols-2 gap-2">
          <Champ libelle="Statut">
            <Select value={fields.statut} onValueChange={(v) => set('statut', v)} disabled={!peutGerer}>
              <SelectTrigger aria-label="Statut"><SelectValue /></SelectTrigger>
              <SelectContent>
                {statutsProposes.map((k) => <SelectItem key={k} value={k}>{statusLabel(k)}</SelectItem>)}
              </SelectContent>
            </Select>
          </Champ>
          <Champ libelle="Priorité">
            <Select value={fields.priorite} onValueChange={(v) => set('priorite', v)}>
              <SelectTrigger aria-label="Priorité"><SelectValue /></SelectTrigger>
              <SelectContent>
                {TICKET_PRIORITES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Champ>
          <Champ libelle="Technicien responsable">
            <Select value={fields.technicien_responsable ? String(fields.technicien_responsable) : '__none'}
                    onValueChange={(v) => set('technicien_responsable', v === '__none' ? '' : v)}
                    disabled={!peutReassigner}>
              <SelectTrigger aria-label="Technicien responsable">
                {/* À 375 px les tirets cèdent leur place : « Non assigné » reste entier. */}
                <SelectValue>
                  {fields.technicien_responsable ? undefined : (
                    <span>
                      <span className="hidden sm:inline">— </span>Non assigné
                      <span className="hidden sm:inline"> —</span>
                    </span>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">— Non assigné —</SelectItem>
                {technicienOptions.map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>{u.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Champ>
          <ChampTournee datePosee={datePosee} value={fields.date_tournee} set={set} peutGerer={peutGerer} />
        </div>
        {peutGerer && (
          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {reglableADistance && (
              <Button type="button" variant="ghost" disabled={saving} className="px-1 sm:px-4"
                      onClick={() => cloturer('resolu', 'a_distance')}>
                Réglé à distance
              </Button>
            )}
            {cibleDirecte && (
              <Button type="button" variant="outline" disabled={saving} className="px-3 sm:px-4" onClick={() => cloturer(cibleDirecte)}>
                {cibleDirecte === 'resolu' ? 'Résoudre' : 'Clôturer'}
              </Button>
            )}
            <Button data-aide="geste-traiter-ticket" type="button" className="px-3 sm:px-4" loading={saving} onClick={save}>
              {/* À 375 px, l'icône cède sa place : les trois gestes tiennent sur une ligne. */}
              <Save className="hidden sm:block" /> Mettre à jour
            </Button>
          </div>
        )}
        <Refus saving={saving} {...refus} />
      </section>
      <AttenteTicket key={ticket.id} ticket={ticket} peutGerer={peutGerer} onTicket={onTicket} />
    </>
  )
}
