// D1 / D18 — brouillon WhatsApp proposé après un geste sur un ticket. Le texte
// vient des réglages de la société (servi par le serveur) ; rien ne part seul :
// un clic humain ouvre WhatsApp, puis la trace « ouvert » est notée.
import { useEffect, useMemo, useState } from 'react'
import savApi from '../../api/savApi'
import { Button } from '../../ui'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../ui/Dialog'
import { toast } from '../../ui/confirm'
import { frErrRapide } from '../../lib/frErr'
import { formatDateFR } from '../../pages/sav/ticketsLogique'
import { TICKET_OPEN_STATUSES } from '../../features/sav/ticketStatuses'

const LIBELLES = {
  recue: 'demande reçue',
  rouverte: 'demande rouverte',
  rdv_pose: 'rendez-vous posé',
  rdv_deplace: 'rendez-vous déplacé',
  rdv_annule: 'rendez-vous annulé',
}
// Refus dits à l'écran ; texte vide, déjà ouvert ou sans objet : rien du tout.
const REFUS_DITS = ['nuit', 'sans_telephone', 'client_oppose', 'variable_sans_valeur',
  'coordonnees_masquees']

function useBrouillon(ticketId, cas, ancienne) {
  const [lu, setLu] = useState(null)
  useEffect(() => {
    let actif = true
    const params = ancienne ? { cas, ancienne_date: ancienne } : { cas }
    Promise.resolve()
      .then(() => savApi.getMessageClient(ticketId, params))
      .then((r) => { if (actif) setLu(r.data) })
      .catch(() => {})
    return () => { actif = false }
  }, [ticketId, cas, ancienne])
  return lu
}

function ouvrirEtNoter(ticketId, cas, ancienne, brouillon) {
  // Ouverture dans le geste du clic (sinon le navigateur bloque la fenêtre).
  window.open(brouillon.lien_wa, '_blank', 'noopener')
  const corps = { cas, texte: brouillon.texte }
  if (ancienne) corps.ancienne_date = ancienne
  Promise.resolve()
    .then(() => savApi.traceMessageClient(ticketId, corps))
    .catch((err) => toast.error(frErrRapide(err, 'La trace du message n’a pas été notée.')))
}

const BOUTON = 'max-sm:min-h-11'

// D18 — les dates avant / après, puis « Prévenir le client » coché.
function RendezVous({ ancienne, nouvelle, prevenir, setPrevenir }) {
  const date = (d) => (d ? formatDateFR(d) : 'aucun rendez-vous')
  return (
    <div className="grid gap-2 text-sm">
      <dl className="grid grid-cols-2 gap-2">
        <div><dt className="text-muted-foreground">Avant</dt><dd className="font-medium">{date(ancienne)}</dd></div>
        <div><dt className="text-muted-foreground">Après</dt><dd className="font-medium">{date(nouvelle)}</dd></div>
      </dl>
      <label className="flex min-h-11 items-center gap-2 sm:min-h-6">
        <input type="checkbox" className="size-6" checked={prevenir}
               onChange={(e) => setPrevenir(e.target.checked)} />
        Prévenir le client
      </label>
    </div>
  )
}

export default function MessageClient({ ticketId, cas, ancienne, nouvelle, onFini, onEnvoye }) {
  const brouillon = useBrouillon(ticketId, cas, ancienne)
  const [prevenir, setPrevenir] = useState(true)
  const pret = Boolean(brouillon?.texte && brouillon?.lien_wa)
  const refus = REFUS_DITS.includes(brouillon?.code) ? brouillon.raison : null
  if (!pret && !refus) return null
  const rdv = cas.startsWith('rdv_')
  const aEnvoyer = pret && prevenir
  const envoyer = () => {
    ouvrirEtNoter(ticketId, cas, ancienne, brouillon)
    onEnvoye?.()
    onFini()
  }
  return (
    <Dialog open onOpenChange={(ouverte) => { if (!ouverte) onFini() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Message « {LIBELLES[cas]} » {pret ? 'prêt' : 'non proposé'}</DialogTitle>
          <DialogDescription>
            {pret ? 'C’est enregistré. Rien n’est envoyé sans votre clic.' : refus}
          </DialogDescription>
        </DialogHeader>
        {rdv && pret && (
          <RendezVous ancienne={ancienne} nouvelle={nouvelle}
                      prevenir={prevenir} setPrevenir={setPrevenir} />
        )}
        {aEnvoyer && (
          <p className="min-w-0 whitespace-pre-wrap rounded-lg [overflow-wrap:anywhere] bg-muted px-3 py-2 text-sm">
            {brouillon.texte}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" className={BOUTON} onClick={onFini}>
            {aEnvoyer ? 'Ne pas envoyer' : 'Fermer'}
          </Button>
          {aEnvoyer && <Button className={BOUTON} onClick={envoyer}>Envoyer sur WhatsApp</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const cleDe = (m) => `${m.id}:${m.cas}`

// En lot : on ne garde que les clients à qui un message peut être proposé.
function useBrouillons(messages) {
  const [lus, setLus] = useState([])
  useEffect(() => {
    let actif = true
    Promise.all(messages.map((m) => Promise.resolve()
      .then(() => savApi.getMessageClient(m.id, m.ancienne
        ? { cas: m.cas, ancienne_date: m.ancienne } : { cas: m.cas }))
      .then((r) => ({ message: m, ...r.data }))
      .catch(() => null)))
      .then((tous) => { if (actif) setLus(tous) })
    return () => { actif = false }
  }, [messages])
  return lus.filter((l) => l && (l.texte || REFUS_DITS.includes(l.code))
    && messages.includes(l.message))
}

function ListeMessages({ messages, onOuvrir, onFermer }) {
  const lignes = useBrouillons(messages)
  if (lignes.length === 0) return null
  return (
    <Dialog open onOpenChange={(ouverte) => { if (!ouverte) onFermer() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Clients à prévenir</DialogTitle>
          <DialogDescription>À ouvrir un par un : rien n’est envoyé tout seul.</DialogDescription>
        </DialogHeader>
        <ul className="max-h-72 divide-y divide-border overflow-y-auto">
          {lignes.map(({ message: m, texte, raison }) => (
            <li key={cleDe(m)} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>{m.reference} · {LIBELLES[m.cas]}</span>
              {texte
                ? <Button variant="outline" size="sm" className={BOUTON} aria-label={`Ouvrir ${m.reference}`}
                          onClick={() => onOuvrir(m)}>Ouvrir</Button>
                : <span className="text-muted-foreground">{raison}</span>}
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="outline" className={BOUTON} onClick={onFermer}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* Un seul message : il s'ouvre ; plusieurs : une liste, jamais de rafale. */
export function FileMessages({ messages, setMessages, onEnvoye }) {
  const [choisi, setChoisi] = useState(null)
  const courant = messages.length === 1 ? messages[0] : messages.find((m) => m === choisi)
  if (courant) {
    return (
      <MessageClient key={cleDe(courant)} ticketId={courant.id} cas={courant.cas}
                     ancienne={courant.ancienne} nouvelle={courant.nouvelle} onEnvoye={onEnvoye}
                     onFini={() => setMessages(messages.filter((m) => m !== courant))} />
    )
  }
  if (messages.length === 0) return null
  return <ListeMessages messages={messages} onOuvrir={setChoisi} onFermer={() => setMessages([])} />
}

// Message retenu la nuit, ou fermé sans envoyer : il se reprend depuis la fiche.
// Le serveur tranche ; rien ne s'affiche sans texte réglé ni une fois ouvert.
export function MessagesARetrouver({ ticket, proposer }) {
  const { id, reference, statut, annule, date_tournee: jour } = ticket
  const messages = useMemo(() => {
    const aVenir = jour && jour >= new Date().toLocaleDateString('en-CA')
    if (annule) return aVenir ? [{ id, reference, cas: 'rdv_annule', ancienne: jour }] : []
    return [
      statut === 'nouveau' && { id, reference, cas: 'recue' },
      aVenir && TICKET_OPEN_STATUSES.includes(statut)
        && { id, reference, cas: 'rdv_pose', nouvelle: jour },
    ].filter(Boolean)
  }, [id, reference, statut, annule, jour])
  const lignes = useBrouillons(messages).filter((l) => l.texte || l.code === 'nuit')
  if (lignes.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2">
      {lignes.map(({ message: m, texte }) => (!texte ? (
        // Retenu : la fiche le garde en vue, le bouton reviendra à l'heure ouvrée.
        <p key={cleDe(m)} className="w-full text-sm text-muted-foreground">
          Message « {LIBELLES[m.cas]} » en attente : il pourra être envoyé ici pendant les heures et jours travaillés.
        </p>
      ) : (
        <Button key={cleDe(m)} type="button" variant="outline" size="sm" className={BOUTON}
                onClick={() => proposer(m)}>
          Message « {LIBELLES[m.cas]} »
        </Button>
      )))}
    </div>
  )
}
