import { useEffect, useId, useRef, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Plus } from 'lucide-react'
import api from '../../api/axios'
import savApi from '../../api/savApi'
import installationsApi from '../../api/installationsApi'
import ModaleCreationRapide from '../ModaleCreationRapide'
import ComboboxClient from '../ComboboxClient'
import {
  Button, Label, Textarea, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { toast } from '../../ui/confirm'
import { ChampTypeTicket } from '../../pages/sav/SavCommun'
import { formatDateFR } from '../../pages/sav/ticketsLogique'
import { StatutPill } from './TicketBadges'
import { techniciensPossibles } from './techniciens'
import { Bascule } from './cloture/Champs'
import MessageClient from './MessageClient'
import { upsertTicket } from '../../features/sav/store/ticketsSlice'
import { TICKET_PRIORITES } from '../../features/sav/ticketStatuses'
import useDroitMetier from '../../features/sav/useDroitMetier'
import { useCanListUsers } from '../../hooks/useHasPermission'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import { frErrRapide } from '../../lib/frErr'

/* XS-S1 / XS-F16 — « Nouveau ticket » depuis /sav : deux champs obligatoires,
   le reste facultatif dans la même fenêtre, les tickets déjà ouverts du client
   sous les yeux avant d'enregistrer, et le ticket créé s'ouvre. */

const VIDE = []
// Au-delà, des boutons ne tiennent plus : on passe à une liste déroulante.
const MAX_BOUTONS = 6
// Cibles de 44 px sur téléphone, pied de dialogue compris (frères suivants).
const CIBLES = '[&_button]:min-h-11 sm:[&_button]:min-h-0 [&~*_button]:min-h-11 sm:[&~*_button]:min-h-0'

// parametres-requete: client, page, page_size
const lireTickets = (client) => (p) => savApi.getTickets({ client, ...p })
// parametres-requete: annule, page, page_size
const lireChantiers = () => (p) => installationsApi.getInstallations({ annule: 'sans', ...p })
// parametres-requete: installation, page, page_size
const lireEquipements = (installation) => (p) => savApi.getEquipements({ installation, ...p })
// parametres-requete: page, page_size
const lireUtilisateurs = () => (p) => api.get('/users/', { params: p })

/* Lecture de confort : rien tant que `cle` est vide, et une panne ou un refus
   laisse la liste vide (le champ disparaît, la création reste possible). */
function useLecture(cle, lire) {
  const [lu, setLu] = useState({ cle: null, lignes: VIDE })
  useEffect(() => {
    if (!cle) return undefined
    let actif = true
    lireToutesLesPages(lire(cle))
      .then((lignes) => { if (actif) setLu({ cle, lignes }) })
      .catch(() => {})
    return () => { actif = false }
  }, [cle, lire])
  return cle && lu.cle === cle ? lu.lignes : VIDE
}

/* Un choix facultatif : un clic par bouton (un second clic retire le choix). */
function ChampChoix({ libelle, options, value, onChange }) {
  const id = useId()
  if (options.length === 0) return null
  if (options.length > MAX_BOUTONS) {
    return (
      <div className="grid gap-1.5">
        <Label htmlFor={id}>{libelle}</Label>
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={id}><SelectValue placeholder="Aucun choix" /></SelectTrigger>
          <SelectContent>
            {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    )
  }
  return (
    <div role="group" aria-labelledby={id} className="grid content-start gap-1.5">
      <span id={id} className="text-sm font-medium leading-none">{libelle}</span>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Bascule key={o.value} choisi={value === o.value}
                   className="max-w-full py-1 text-left sm:min-h-8"
                   onClick={() => onChange(value === o.value ? '' : o.value)}>
            {o.label}
          </Bascule>
        ))}
      </div>
    </div>
  )
}

function LigneOuverte({ ticket, memeEquipement, onOuvrir }) {
  const ouvrir = (e) => {
    // Ctrl / Cmd + clic : nouvel onglet, la saisie en cours reste ici.
    if (e.ctrlKey || e.metaKey || e.shiftKey) return
    e.preventDefault()
    onOuvrir(ticket)
  }
  return (
    <li className="grid gap-0.5 py-1.5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <a href={`/sav?id=${ticket.id}`} onClick={ouvrir}
           className="inline-flex min-h-11 items-center font-medium text-primary-text underline underline-offset-4 sm:min-h-0">
          Ouvrir {ticket.reference}
        </a>
        <span className="text-muted-foreground">{formatDateFR(ticket.date_ouverture)}</span>
        <StatutPill statut={ticket.statut} />
        {memeEquipement && <span className="text-xs font-semibold">Même équipement</span>}
      </div>
      {ticket.description && (
        <p className="line-clamp-2 break-words text-xs text-muted-foreground">{ticket.description}</p>
      )}
    </li>
  )
}

function TicketsDejaOuverts({ tickets, equipement, onOuvrir }) {
  const id = useId()
  if (tickets.length === 0) return null
  const meme = (t) => Boolean(equipement) && String(t.equipement) === equipement
  const tries = [...tickets].sort((a, b) => meme(b) - meme(a))
  return (
    <section aria-labelledby={id} className="rounded-md border border-border bg-muted px-3 py-2">
      <h3 id={id} className="text-sm font-semibold">Déjà ouvert pour ce client : {tickets.length}</h3>
      <p className="text-xs text-muted-foreground">
        Si c’est la même panne, ouvrez le ticket existant.
      </p>
      <ul className="max-h-52 divide-y divide-border overflow-y-auto">
        {tries.map((t) => (
          <LigneOuverte key={t.id} ticket={t} memeEquipement={meme(t)} onOuvrir={onOuvrir} />
        ))}
      </ul>
    </section>
  )
}

const libelleChantier = (c) => [c.reference, c.site_ville].filter(Boolean).join(' · ')
const libelleEquipement = (e) => `${e.produit_nom ?? 'Produit'} — ${e.numero_serie ?? 'sans n° série'}`
const enOptions = (lignes, libelle) => lignes.map((l) => ({ value: String(l.id), label: libelle(l) }))

function ChampsFacultatifs({ saisie, poser }) {
  // Un rôle sans le droit de lire ne voit pas le champ : aucune lecture lancée.
  const voitChantiers = useDroitMetier('installation_voir')
  const peutReassigner = useDroitMetier('sav_reassign')
  const voitUtilisateurs = useCanListUsers()
  const chantiers = useLecture(voitChantiers && saisie.client ? 'tous' : '', lireChantiers)
  const duClient = chantiers.filter((c) => String(c.client) === String(saisie.client))
  const equipements = useLecture(saisie.installation, lireEquipements)
  const utilisateurs = useLecture(voitUtilisateurs && peutReassigner ? 'tous' : '', lireUtilisateurs)
  return (
    <div className="grid gap-3 border-t border-border pt-3">
      <p className="text-xs text-muted-foreground">Facultatif</p>
      <ChampChoix libelle="Priorité" options={TICKET_PRIORITES} value={saisie.priorite}
                  onChange={(priorite) => poser({ priorite })} />
      <ChampChoix libelle="Chantier" options={enOptions(duClient, libelleChantier)}
                  value={saisie.installation}
                  onChange={(installation) => poser({ installation, equipement: '' })} />
      <ChampChoix libelle="Équipement" options={enOptions(equipements, libelleEquipement)}
                  value={saisie.equipement} onChange={(equipement) => poser({ equipement })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <ChampChoix libelle="Technicien" options={enOptions(techniciensPossibles(utilisateurs), (u) => u.username)}
                    value={saisie.technicien} onChange={(technicien) => poser({ technicien })} />
        <ChampTypeTicket value={saisie.type} onValueChange={(type) => poser({ type })} />
      </div>
    </div>
  )
}

const SAISIE_VIDE = {
  client: null, description: '', type: 'correctif',
  priorite: '', installation: '', equipement: '', technicien: '',
}

// Seuls les champs réellement choisis partent : le serveur garde ses défauts.
function corpsTicket(s) {
  const corps = { client: Number(s.client), type: s.type, description: s.description.trim() }
  if (s.priorite) corps.priorite = s.priorite
  if (s.installation) corps.installation = Number(s.installation)
  if (s.equipement) corps.equipement = Number(s.equipement)
  if (s.technicien) corps.technicien_responsable = Number(s.technicien)
  return corps
}

function useSaisieTicket(onCree) {
  const dispatch = useDispatch()
  const [saisie, setSaisie] = useState(SAISIE_VIDE)
  const [erreurs, setErreurs] = useState({})
  const [erreur, setErreur] = useState(null)
  const [enCours, setEnCours] = useState(false)
  const poser = (champs) => setSaisie((s) => ({ ...s, ...champs }))
  const envoyer = async (e) => {
    e.preventDefault()
    const manque = {}
    if (!saisie.client) manque.client = 'Le client est requis.'
    if (!saisie.description.trim()) manque.description = 'La description est requise.'
    setErreurs(manque)
    if (Object.keys(manque).length) return
    setEnCours(true)
    setErreur(null)
    try {
      const { data } = await savApi.createTicket(corpsTicket(saisie))
      if (data?.id != null) dispatch(upsertTicket(data))
      toast.success('Ticket créé.')
      onCree(data)
    } catch (err) {
      setErreur(frErrRapide(err, 'La création du ticket a échoué.'))
      setEnCours(false)
    }
  }
  return { saisie, poser, erreurs, erreur, enCours, envoyer }
}

const Obligatoire = () => (
  <span className="ml-1 text-xs font-normal text-muted-foreground">(obligatoire)</span>
)

const MessageChamp = ({ children }) => (
  children ? <p className="text-xs text-destructive">{children}</p> : null
)

function Fenetre({ onFermer, onOuvrir, onCree }) {
  const { saisie, poser, erreurs, erreur, enCours, envoyer } = useSaisieTicket(onCree)
  const tickets = useLecture(saisie.client, lireTickets)
  // Client choisi : la liste rend le focus à son bouton, on passe aussitôt à la
  // description — la suite se tape sans clic de plus.
  const aDecrire = useRef(false)
  const suivre = (e) => {
    if (!aDecrire.current || e.target.id !== 'nt-client') return
    aDecrire.current = false
    document.getElementById('nt-description')?.focus()
  }
  const choisirClient = (client) => {
    if (String(client) === String(saisie.client)) return
    poser({ client, installation: '', equipement: '' })
    aDecrire.current = Boolean(client)
  }
  return (
    <ModaleCreationRapide
      open onFermer={onFermer} titre="Nouveau ticket"
      description="Enregistrez la demande du client."
      onSubmit={envoyer} error={erreur} busy={enCours}
      libelle="Créer et ouvrir le ticket" libelleEnCours="Création…">
      <div className={`grid min-w-0 gap-3 ${CIBLES}`}>
        <div className="grid gap-1.5" onFocus={suivre}>
          <Label htmlFor="nt-client">Client<Obligatoire /></Label>
          <ComboboxClient id="nt-client" value={saisie.client} onChange={choisirClient}
                          invalid={!!erreurs.client} />
          <MessageChamp>{erreurs.client}</MessageChamp>
        </div>
        <TicketsDejaOuverts tickets={tickets} equipement={saisie.equipement} onOuvrir={onOuvrir} />
        <div className="grid gap-1.5">
          <Label htmlFor="nt-description">Description de la demande<Obligatoire /></Label>
          <Textarea id="nt-description" rows={3} value={saisie.description}
                    invalid={!!erreurs.description}
                    onChange={(e) => poser({ description: e.target.value })} />
          <MessageChamp>{erreurs.description}</MessageChamp>
        </div>
        <ChampsFacultatifs saisie={saisie} poser={poser} />
      </div>
    </ModaleCreationRapide>
  )
}

/* Le bouton et sa fenêtre : la page n'a qu'à dire comment ouvrir un ticket. */
export default function NouveauTicket({ onOuvrir }) {
  const [ouvert, setOuvert] = useState(false)
  const [cree, setCree] = useState(null) // D1 — message « demande reçue ».
  const ouvrir = (ticket) => {
    setOuvert(false)
    if (ticket?.id != null) onOuvrir(ticket)
  }
  const apresCreation = (ticket) => {
    ouvrir(ticket)
    if (ticket?.id != null) setCree(ticket.id)
  }
  return (
    <>
      <Button size="sm" onClick={() => setOuvert(true)}><Plus /> Nouveau ticket</Button>
      {ouvert && <Fenetre onFermer={() => setOuvert(false)} onOuvrir={ouvrir} onCree={apresCreation} />}
      {cree != null && <MessageClient ticketId={cree} cas="recue" onFini={() => setCree(null)} />}
    </>
  )
}
