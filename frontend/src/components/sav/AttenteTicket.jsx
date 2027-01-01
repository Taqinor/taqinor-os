// D5 — la fiche ticket : « On attend » quoi, et « Revoir le » quand. Le serveur
// reste seul juge (date refusée, délai en pause) : rien n'est prérempli.
import { useState } from 'react'
import savApi from '../../api/savApi'
import { TICKET_OPEN_STATUSES } from '../../features/sav/ticketStatuses'
import { frError, ymdLocal } from '../../pages/sav/ticketsLogique'
import {
  Button, FormField, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { MOTIFS_ATTENTE, dateRelance, motifAttente, relanceDepassee } from './attente'

const DELAI_CONTINUE = 'Le délai continue. Il ne s\'arrête que quand on attend le client.'
const DELAI_ARRETE_APRES = 'Le délai s\'arrête tant qu\'on attend le client.'
const DELAI_ARRETE = 'Le délai du client est arrêté.'

function messageRefus(err, repli) {
  const data = err?.response?.data
  const champ = data?.retour_le ?? data?.motif
  return champ ? [champ].flat().join(' ') : frError(err, repli)
}

function EnAttente({ ticket, motif, peutGerer, busy, reprendre }) {
  const iso = ticket.attente_retour_le
  return (
    <>
      <p className="text-sm font-medium">On attend : {motif.label}</p>
      {iso && (
        <p className={`text-sm ${relanceDepassee(iso) ? 'text-destructive' : ''}`}>
          Revoir le {dateRelance(iso)}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {motif.value === 'client' ? DELAI_ARRETE : DELAI_CONTINUE}
      </p>
      {peutGerer && (
        <Button type="button" variant="outline" className="min-h-11 self-start" loading={busy}
                onClick={reprendre}>
          {motif.reprise}
        </Button>
      )}
    </>
  )
}

function Demande({ busy, attendre }) {
  const [motif, setMotif] = useState('')
  const [retourLe, setRetourLe] = useState('')
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2">
        <FormField label="On attend" className="min-w-0 gap-1">
          <Select value={motif} onValueChange={setMotif}>
            <SelectTrigger aria-label="On attend" className="min-h-11">
              <SelectValue placeholder="Choisir" />
            </SelectTrigger>
            <SelectContent>
              {MOTIFS_ATTENTE.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Revoir le" className="min-w-0 gap-1">
          <Input type="date" aria-label="Revoir le" className="min-h-11" min={ymdLocal(new Date())}
                 value={retourLe} onChange={(e) => setRetourLe(e.target.value)} />
        </FormField>
      </div>
      <p className="text-xs text-muted-foreground">
        {motif === 'client' ? DELAI_ARRETE_APRES : DELAI_CONTINUE}
      </p>
      <Button type="button" variant="outline" className="min-h-11 self-start" loading={busy}
              disabled={!motif || !retourLe}
              onClick={() => attendre({ motif, retour_le: retourLe })}>
        Mettre en attente
      </Button>
    </>
  )
}

export function AttenteTicket({ ticket, peutGerer, onTicket }) {
  const [busy, setBusy] = useState(false)
  const [erreur, setErreur] = useState(null)
  const motif = motifAttente(ticket)
  const ouvert = TICKET_OPEN_STATUSES.includes(ticket.statut) && !ticket.annule
  if (!motif && !(ouvert && peutGerer)) return null

  const envoyer = async (appel, repli) => {
    setBusy(true)
    setErreur(null)
    try {
      onTicket((await appel()).data)
    } catch (err) { setErreur(messageRefus(err, repli)) } finally { setBusy(false) }
  }

  return (
    <section aria-label="Attente" className="flex flex-col gap-2 rounded-lg border border-border p-3">
      {motif ? (
        <EnAttente ticket={ticket} motif={motif} peutGerer={peutGerer} busy={busy}
                   reprendre={() => envoyer(
                     () => savApi.reprendreTicket(ticket.id), 'Impossible de reprendre.')} />
      ) : (
        <Demande busy={busy} attendre={(corps) => envoyer(
          () => savApi.attenteClientTicket(ticket.id, corps), 'Impossible de mettre en attente.')} />
      )}
      {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
    </section>
  )
}
