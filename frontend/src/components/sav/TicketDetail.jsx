// Fiche d'un ticket SAV : état et gestes ici, affichage dans les TicketDetail*.jsx voisins.
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import {
  AlertTriangle, FileText,
  Sparkles,
  ShieldCheck,
  Paperclip,
} from 'lucide-react'
import { useConfirm } from '../../providers/confirm-context'
import { updateTicket } from '../../features/sav/store/ticketsSlice'
import savApi from '../../api/savApi'
import stockApi from '../../api/stockApi'
import api from '../../api/axios'
// WIR178 — même sélecteur client (recherche /crm/clients/search/) que le
// quick-create ⌘K (TicketQuickCreateModal) et DevisGenerator.
// NTMOB15 — scan QR/code-barres natif : sélectionne directement l'équipement
// concerné au lieu d'une recherche manuelle dans la liste déroulante.
import { downloadBlob } from '../../utils/downloadBlob'
import installationsApi from '../../api/installationsApi'
import { fetchAllPages, lireToutesLesPages } from '../../utils/fetchAllPages'
import AttachmentsPanel from '../../components/AttachmentsPanel'
// PACT174 — tags de l'enregistrement (records.TaggedItem, FG9), voisin direct
// d'AttachmentsPanel : même contrat `model`/`id`, même feuille de style
// `records-panels.css`. Écriture réservée responsable/admin côté serveur, d'où
// le `readOnly` piloté par le rôle.
import TagChipInput from '../../components/TagChipInput'
import { useCanListUsers, useIsAdminOrResponsable } from '../../hooks/useHasPermission'
import useDroitMetier from '../../features/sav/useDroitMetier' // ACSV62 / ADRG39
import TicketChecklistPanel from '../../pages/sav/TicketChecklistPanel'
import TicketAdvancedPanel from '../../pages/sav/TicketAdvancedPanel'
import TicketWorksheetPanel from '../../pages/sav/TicketWorksheetPanel'
import { useIsMobile } from '../../ui/ResponsiveDialog'
import {
  TICKET_STATUSES,
} from '../../features/sav/ticketStatuses'
import {
  Textarea,
  Form, FormField, useDirtyGuard,
  toast,
} from '../../ui'
import {
  ACTION_DU_STATUT, assistantRequis, chargeFicheTicket, dateAPoser, frError, messageRefusFiche,
} from '../../pages/sav/ticketsLogique'
import useChampsFiche from '../../pages/sav/useChampsFiche'
import { techniciensPossibles } from './techniciens'
import { useChantiersDuClient, useEquipementsDuChantier } from './useContexteChantier'
import { AvisMontantReserve } from '../../pages/sav/SavCommun'
import { SectionRepliee } from './SectionRepliee'
import GardeAppareil from './GardeAppareil'
import { todayLocalIso as todayISO } from '../../lib/dateLocale'
import { ActionsTicket, DialogueAnnulation } from './TicketDetailActions'
import ClotureTicket from './ClotureTicket'
import { FileMessages } from './MessageClient'
import { messageRdv } from './messagesRendezVous'
import { SectionHistorique, SectionInterventions, SectionSuiviClient } from './TicketDetailActivite'
import { BandeauAnnule, BandeauARenseigner, CadreDetail, MentionGarantie, TitreTicket } from './TicketDetailCadre'
import QuiPaie from './QuiPaie'
import { EnTeteDecision } from './TicketDetailDecision'
import { SectionContexte, SectionSuivi, SectionTicket } from './TicketDetailChamps'
import { SectionPiecesConsommees, SectionPiecesUnifiees } from './TicketDetailPieces'

// ASAV51 — catalogue lu EN ENTIER (toutes les pages DRF), jamais la page 1 :
// le 101e produit / le 51e chantier doivent se choisir.
const lireTout = (appel) => fetchAllPages(
  (page) => appel({ page, page_size: 200 }).then((r) => r.data),
).then((res) => (Array.isArray(res) ? res : (res?.results ?? [])))

// VX31 — boîte de réception SAV : sur grand viewport (≥1280px, xl Tailwind),
// le détail du ticket vit dans un panneau latéral PERSISTANT à côté de la liste
// (pattern inbox Linear/Plain) au lieu du tiroir `Sheet` plein-tiroir. Sous ce
// seuil (tablette/mobile), le `Sheet` reste le fallback inchangé. On réutilise
// le hook media-query de `ResponsiveDialog` (M158) avec une requête inversée —
// « pas mobile » devient ici « assez large pour le split-view ».
const DESKTOP_SPLIT_QUERY = '(min-width: 1280px)'
function useIsDesktopSplit() {
  return useIsMobile(DESKTOP_SPLIT_QUERY)
}

// AERR25 — l'enveloppe remonte la fiche à chaque changement de ticket : son
// état local (champs, en-tête, actions) ne survit jamais d'un ticket à l'autre.
export function TicketDetail(props) {
  return <TicketDetailCorps key={props.ticket.id} {...props} />
}

function TicketDetailCorps({ ticket, onClose, onSaved }) {
  const [relectures, setRelectures] = useState(0) // remonte pièces jointes + checklist
  const dispatch = useDispatch()
  const allTickets = useSelector((s) => s.tickets.items)
  const id = ticket.id
  const [current, setCurrent] = useState(ticket)
  // PACT174 — poser/retirer un tag est réservé responsable/admin côté serveur
  // (records.TaggedItemViewSet) : le champ reste en lecture seule pour les
  // autres rôles au lieu de proposer une action qui finirait en 403.
  // ERR-SAV-TECH-USERS-403 — `GET /users/` n'est appelé que si la permission
  // servie le permet (sinon repli direct sur les techniciens assignés).
  const peutTaguer = useIsAdminOrResponsable(), peutListerUsers = useCanListUsers()
  const confirmer = useConfirm() // AERR82
  const peutVentes = useDroitMetier('ventes_creer'), peutStock = useDroitMetier('stock_mouvement'), peutGerer = useDroitMetier('sav_gerer'), peutReassigner = useDroitMetier('sav_reassign'), peutLireChantiers = useDroitMetier('installation_voir') // ADRG22 / ADRG115
  const F =(k, d = '') => current?.[k] ?? d

  // VX216(b) — l'intervention qui a RÉSOLU ce ticket : la plus récemment
  // réalisée parmi `current.interventions` (TicketInterventionSerializer,
  // déjà exposé par l'API — aucun champ backend manquant). N'affiche rien
  // pour un ticket jamais résolu par une intervention (résolution à distance,
  // manuelle...).
  const resolvingIntervention = useMemo(() => {
    const list = (current.interventions ?? []).filter((iv) => iv.date_realisee)
    if (list.length === 0) return null
    return list.reduce((latest, iv) =>
      (!latest || iv.date_realisee > latest.date_realisee ? iv : latest), null)
  }, [current.interventions])

  const { initialFields, fields, set, remettreReserves } = useChampsFiche(current)

  // ASAV54 — référentiels cause / remède + assistant de résolution/clôture.
  const [causes, setCauses] = useState([])
  const [remedes, setRemedes] = useState([])
  const [clotureCible, setClotureCible] = useState(null)
  const [canalPropose, setCanalPropose] = useState(null) // XS-F24
  const [enregistree, setEnregistree] = useState(null) // réponse du dernier enregistrement (`champs_ignores`)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)
  // ACSV60 — clôture d'un ticket facturable non facturé : forçage motivé.
  const [forcerSansFacture, setForcerSansFacture] = useState(false)
  const [motifSansFacture, setMotifSansFacture] = useState('')

  const dirty = useMemo(
    () => Object.keys(initialFields).some((k) => String(fields[k] ?? '') !== String(initialFields[k] ?? '')),
    [fields, initialFields],
  )

  const [equipements, relireEquipements] = useEquipementsDuChantier(fields.installation) // XS-F4
  const chantiers = useChantiersDuClient(current.client, peutLireChantiers && peutGerer)
  // NTMOB15 — scan QR/code-barres natif de l'équipement concerné.
  const [equipScannerOpen, setEquipScannerOpen] = useState(false)
  const [users, setUsers] = useState([])
  const [interventions, setInterventions] = useState([])
  // L316 — date prévue pré-remplie à aujourd'hui (éditable).
  const [interv, setInterv] = useState(
    { type_intervention: 'depannage', date_prevue: todayISO(), compte_rendu: '' })
  const [intervBusy, setIntervBusy] = useState(false)
  // L303/L11 — surface les échecs autrefois silencieux (note/intervention/pièce).
  const [actionError, setActionError] = useState(null)

  const [historique, setHistorique] = useState([])
  const [noteBody, setNoteBody] = useState('')

  // N46 — pièces consommées (le stock peut être décrémenté).
  const [pieces, setPieces] = useState([])
  const [produits, setProduits] = useState([])
  // WIR117/XSAV25 — pièces catalogue compatibles avec l'équipement lié : le
  // picker les propose EN PREMIER (jamais une erreur si aucune n'est mappée).
  const [piecesCompatibles, setPiecesCompatibles] = useState([])
  const [pieceForm, setPieceForm] = useState(
    { produit: '', quantite: '1', decrement: false })
  const [pieceBusy, setPieceBusy] = useState(false)
  // ACNC26 — clé de pose créée à l'ouverture du formulaire, renouvelée au succès ;
  // retrait en cours (« Retirer » désactivé pendant l'envoi).
  const [clePiece, setClePiece] = useState(() => globalThis.crypto?.randomUUID?.())
  const [retraitEnCours, setRetraitEnCours] = useState(null)
  const [annulerOpen, setAnnulerOpen] = useState(false)
  const [motif, setMotif] = useState('')
  const [confirmVide, setConfirmVide] = useState(false) // L300 — confirmation motif vide

  // WIR232/ZMFG8/XMFG10 — vue unifiée Ajout/Retrait/Recyclage des pièces
  // (getTicketPiecesUnifiees existait déjà, sans aucun appelant) + formulaire
  // de retrait TRAÇABLE (le « Retirer » de la section « Pièces consommées »
  // ci-dessus SUPPRIME la consommation sans laisser de trace ; ceci crée un
  // PieceRetiree distinct avec sa destination).
  const [piecesUnifiees, setPiecesUnifiees] = useState(null)
  const [retirerForm, setRetirerForm] = useState({
    produit: '', quantite: '1', destination: 'rebut', operation: 'retrait',
    numero_serie: '', serie_neuve: '',
  })
  const brouillonEnCours = dirty || !!(noteBody.trim() || interv.compte_rendu || pieceForm.produit || retirerForm.produit || motif) // AERR159/AERR184
  useDirtyGuard(brouillonEnCours)
  const [serieNeuveError, setSerieNeuveError] = useState(null)
  const [equipementNeuf, setEquipementNeuf] = useState(null)
  const [retirerBusy, setRetirerBusy] = useState(false)
  const [retirerError, setRetirerError] = useState(null)

  const loadPieces = () => {
    savApi.getTicketPieces(id).then((r) => setPieces(r.data)).catch(() => {})
  }
  const loadPiecesUnifiees = () => {
    // Optionnel comme `getPiecesCompatibles` ci-dessus : des mocks partiels
    // préexistants dans d'autres tests rendent TicketDetail sans forcément
    // mocker cette méthode.
    savApi.getTicketPiecesUnifiees?.(id)
      ?.then((r) => setPiecesUnifiees(r.data)).catch?.(() => {})
  }
  const retirerPiece = async () => {
    if (!retirerForm.produit) return
    setRetirerBusy(true)
    setRetirerError(null)
    setSerieNeuveError(null)
    setEquipementNeuf(null)
    try {
      const rr = await savApi.retirerTicketPiece(id, {
        produit: retirerForm.produit,
        quantite: retirerForm.quantite,
        destination: retirerForm.destination,
        operation: retirerForm.operation,
        numero_serie: retirerForm.numero_serie || undefined,
        serie_neuve: retirerForm.serie_neuve || undefined,
      })
      // ASAV10 — l'appareil neuf entré au parc est affiché et le parc rechargé.
      const neuf = rr?.data?.equipement_neuf ?? null
      setEquipementNeuf(neuf)
      if (neuf) relireEquipements()
      toast.success('Pièce retirée.')
      // WIR232 — 400 : le formulaire ne se vide QUE sur succès.
      setRetirerForm({
        produit: '', quantite: '1', destination: 'rebut', operation: 'retrait',
        numero_serie: '', serie_neuve: '',
      })
      loadPiecesUnifiees()
      loadHistorique()
    } catch (err) {
      const sn = err?.response?.data?.serie_neuve
      if (sn) setSerieNeuveError(Array.isArray(sn) ? sn.join(' ') : String(sn))
      else setRetirerError(frError(err, 'Retrait impossible.'))
    } finally {
      setRetirerBusy(false)
    }
  }

  const [messages, setMessages] = useState([]) // D1 / D18 — brouillons à proposer.
  const proposer = (m) => m && setMessages((deja) => [...deja, m])
  const reloadAll = async () => {
    try {
      const r = await savApi.getTicket(id)
      setCurrent(r.data)
    } catch (err) {
      toast.error(frError(err, 'Rechargement du ticket impossible.'))
    }
  }
  const loadHistorique = () => savApi.getTicketHistorique(id).then((r) => setHistorique(r.data)).catch(() => {})
  const loadInterventions = () => {
    // ENF15 — toutes les pages (jamais la seule page 1).
    lireToutesLesPages((params) => installationsApi.getInterventions({ ticket: id, ...params }))
      .then(setInterventions).catch(() => {})
  }

  // L'assistant écrit pièces, photos, notes et compte rendu : tout est relu.
  const relireEcritsAssistant = () => {
    loadHistorique()
    setRelectures((n) => n + 1)
    if (peutGerer) { loadPieces(); loadPiecesUnifiees() }
    if (peutLireChantiers) loadInterventions()
  }

  const chargerFiche = useEffectEvent(() => {
    loadHistorique()
    if (peutLireChantiers) loadInterventions() // ADRG115 — lecture du module chantiers
    if (peutGerer) loadPieces() // ADRG115 — routes sav_gerer, même en GET
    if (peutGerer) loadPiecesUnifiees()
    lireTout((params) => api.get('/stock/produits/', { params }))
      .then(setProduits).catch(() => {})
    // WIR117/XSAV25 — pièces compatibles avec l'équipement lié (compatibles
    // d'abord dans le picker). Vide silencieusement si pas d'équipement mappé,
    // et aussi si savApi.getPiecesCompatibles est absent (mocks partiels
    // préexistants dans d'autres tests qui rendent TicketDetail).
    if (peutGerer) savApi.getPiecesCompatibles?.(id)
      ?.then((r) => setPiecesCompatibles(r.data?.results ?? [])).catch?.(() => {})
    // Liste des techniciens — best effort (réservé admin) ; sinon dropdown vide.
    if (peutListerUsers) lireToutesLesPages((params) => api.get('/users/', { params })).then((l) => setUsers(techniciensPossibles(l))).catch(() => {})
    // ASAV54 — référentiels cause / remède (tolère les mocks partiels).
    if (savApi.getCausesDefaillance) {
      lireTout(savApi.getCausesDefaillance).then(setCauses).catch(() => {})
    }
    if (savApi.getRemedesDefaillance) {
      lireTout(savApi.getRemedesDefaillance).then(setRemedes).catch(() => {})
    }
  })
  useEffect(() => { chargerFiche() }, [id])

  // NTMOB15 — scanner le QR/n° de série de l'équipement concerné sélectionne
  // directement l'option correspondante (même endpoint de résolution N20 que
  // EquipementsPage.jsx). Un équipement scanné hors du chantier de CE ticket
  // n'est jamais accepté — la liste `equipements` est déjà scopée au chantier.
  const handleEquipScanned = async (value) => {
    setEquipScannerOpen(false)
    try {
      const res = await stockApi.resolveCode(value)
      if (res.data?.type !== 'equipement') {
        toast.error('Ce code ne correspond pas à un équipement.')
        return
      }
      const found = equipements.find((e) => e.id === res.data.id)
      if (!found) {
        toast.error("Cet équipement n'appartient pas à ce chantier.")
        return
      }
      set('equipement', String(found.id))
      toast.success(`Équipement lié : ${found.produit_nom ?? 'Produit'}.`)
    } catch (err) {
      toast.error(err?.response?.status === 404
        ? 'Équipement introuvable pour ce code.'
        : 'Lecture du code impossible.')
    }
  }

  // ASAV42 — statuts proposés = statut courant + `statuts_suivants` servi par
  // le serveur (jamais une copie du graphe côté écran). Repli : tous, si le
  // serveur ne sert pas la clé.
  const statutsProposes = Array.isArray(current.statuts_suivants)
    ? TICKET_STATUSES.filter((k) => k === current.statut || current.statuts_suivants.includes(k))
    : TICKET_STATUSES

  // XS-S5 — clôture directe : la prochaine marche permise, « Résoudre » d'abord.
  const cibleDirecte = !peutGerer || current.annule ? null
    : ['resolu', 'cloture'].find((k) => k !== current.statut && current.statuts_suivants?.includes(k)) ?? null

  // D21 — « Réglé à distance » aussi depuis « Nouveau » et « Planifié ».
  const reglableADistance = cibleDirecte === 'resolu'
    || (peutGerer && !current.annule && ['nouveau', 'planifie'].includes(current.statut))

  // WIR117/XSAV25 — options du picker de pièces : compatibles d'abord (groupe
  // dédié), puis le reste du catalogue (dédupliqué des compatibles).
  const { piecesCompatiblesOpts, piecesAutresOpts } = useMemo(() => {
    const ids = new Set(piecesCompatibles.map((c) => c.piece_id))
    return {
      piecesCompatiblesOpts: piecesCompatibles,
      piecesAutresOpts: produits.filter((p) => !ids.has(p.id)),
    }
  }, [piecesCompatibles, produits])

  // Envoie les champs CHANGÉS (`chargeFicheTicket`) et reprend le ticket servi.
  const envoyerChamps = async (data = chargeFicheTicket(fields, current)) => {
    const servi = await dispatch(updateTicket({ id, data })).unwrap()
    setCurrent(servi)
    remettreReserves(servi)
    setEnregistree(servi)
  }

  // XS-F5 — `date_tournee` ne se PATCHe pas : l'action du calendrier la pose.
  const poserDate = async (date) => {
    if (!date) return
    const r = await savApi.replanifierTicket(id, date)
    if (r?.data) setCurrent(r.data)
  }

  // XS-S5 — `cibleDirecte` : le bouton de l'en-tête ouvre l'assistant sans passer
  // par le champ « Statut ».
  const save = async (cibleDirecte = null, canal = null) => {
    setCanalPropose(canal)
    // XS-S6 — l'assistant n'envoie que cause/remède : les autres saisies partent avant.
    const assistant = cibleDirecte ?? (assistantRequis(fields, current) ? fields.statut : null)
    if (cibleDirecte) set('statut', current.statut)
    const date = dateAPoser(fields, current)
    const champsEnvoyes = Object.keys(chargeFicheTicket(fields, current)).length > 0
    if (current.date_tournee && !fields.date_tournee) set('date_tournee', current.date_tournee)
    if (assistant && !champsEnvoyes && !date) { setClotureCible(assistant); return }
    setSaving(true)
    setSaveError(null)
    setForcerSansFacture(false)
    setEnregistree(null)
    let etape = 'champs'
    try {
      // Relecture B1 — champs d'abord, action de statut ensuite : un refus des champs
      // ne change PAS le statut. ASAV14 — date_resolution posée par le serveur.
      // Rien d'autre que la date : pas de PATCH vide.
      if (champsEnvoyes || !date) await envoyerChamps()
      etape = 'date'
      await poserDate(date)
      if (date && !assistant) proposer(messageRdv(current, current.date_tournee, date))
      etape = 'statut'
      // Déjà enregistré : la liste le montre, même si l'assistant est annulé.
      if (assistant) { setClotureCible(assistant); onSaved?.(); return }
      const action = fields.statut && fields.statut !== current.statut ? savApi[ACTION_DU_STATUT[fields.statut]] : null
      const r = action ? await action(id) : null
      if (r?.data) setCurrent(r.data)
      if (action && fields.statut === 'nouveau') proposer({ id, reference: current.reference, cas: 'rouverte' })
      loadHistorique()
      toast.success('Ticket mis à jour')
      onSaved?.()
    } catch (err) {
      setSaveError(messageRefusFiche(etape, frError(err, 'Échec de la mise à jour.'), { champsEnvoyes, avecDate: !!date }))
      setForcerSansFacture(err?.response?.data?.code === 'ticket_non_facture')
      // ASAV42 — refus : rien n'a été écrit, la fiche reprend l'état serveur.
      try {
        const r = await savApi.getTicket(id)
        setCurrent(r.data)
        set('statut', r.data?.statut ?? current.statut)
      } catch (errRecharge) {
        toast.error(frError(errRecharge, 'Rechargement du ticket impossible.'))
      }
    } finally {
      setSaving(false)
    }
  }

  // ACSV60 — « Clôturer sans facture » (responsable/admin) : motif obligatoire.
  const cloturerSansFacture = async () => {
    const motifForce = motifSansFacture.trim()
    if (!motifForce) return
    setSaving(true)
    setSaveError(null)
    try {
      const data = chargeFicheTicket(fields, current) // XS-S6 — même règle que `save`.
      if (Object.keys(data).length) await envoyerChamps(data)
      await poserDate(dateAPoser(fields, current))
      await savApi.cloturerTicket(id, { sans_facture: true, motif: motifForce })
      const r = await savApi.getTicket(id)
      setCurrent(r.data)
      set('statut', r.data?.statut ?? current.statut)
      setForcerSansFacture(false)
      setMotifSansFacture('')
      loadHistorique()
      toast.success('Ticket clôturé sans facture')
      onSaved?.()
    } catch (err) {
      setSaveError(frError(err, 'Échec de la clôture sans facture.'))
    } finally {
      setSaving(false)
    }
  }

  const postNote = async (pourLeClient) => {
    const body = noteBody.trim()
    if (!body) return
    setActionError(null)
    try {
      const r = await savApi.noterTicket(id, body, pourLeClient)
      setHistorique((h) => [r.data, ...h])
      setNoteBody('')
      return true
    } catch (err) { setActionError(frError(err, "Échec de l'ajout de la note.")) }
  }

  // XSAV23 — insertion d'une réponse type (macro) depuis TicketAdvancedPanel.
  const insererMacro = async (reponseTypeId) => {
    setActionError(null)
    try {
      const r = await savApi.noterTicketAvecMacro(id, reponseTypeId)
      setHistorique((h) => [r.data, ...h])
      toast.success('Réponse type insérée')
      await reloadAll()
    } catch (err) { setActionError(frError(err, "Échec de l'insertion de la réponse type.")) }
  }

  const addIntervention = async () => {
    if (!interv.type_intervention) return
    setIntervBusy(true)
    setActionError(null)
    try {
      const nullable = (v) => (v === '' || v === undefined ? null : v)
      await installationsApi.createIntervention({
        installation: current.installation,
        ticket: id,
        type_intervention: interv.type_intervention,
        date_prevue: nullable(interv.date_prevue),
        compte_rendu: nullable(interv.compte_rendu),
      })
      setInterv({ type_intervention: 'depannage', date_prevue: todayISO(), compte_rendu: '' })
      loadInterventions()
      loadHistorique()
    } catch (err) {
      setActionError(frError(err, "Échec de l'ajout de l'intervention."))
    } finally { setIntervBusy(false) }
  }

  // WIR29 — bouton « Planifier en un clic » : crée l'intervention pré-remplie
  // via `POST tickets/{id}/planifier-intervention/` (apps.installations.services,
  // frontière cross-app déjà respectée côté backend) et passe le ticket en
  // PLANIFIE si besoin. Le formulaire manuel ci-dessous reste disponible en option.
  const [planBusy, setPlanBusy] = useState(false)
  const planifierUnClic = async () => {
    setPlanBusy(true)
    setActionError(null)
    try {
      const r = await api.post(`/sav/tickets/${id}/planifier-intervention/`)
      loadInterventions()
      loadHistorique()
      await reloadAll()
      toast.success(`Intervention #${r.data?.intervention_id} planifiée`)
      onSaved?.()
    } catch (err) {
      setActionError(frError(err, 'Échec de la planification en un clic.'))
    } finally { setPlanBusy(false) }
  }

  const addPiece = async () => {
    if (!pieceForm.produit) return
    // ASAV53 — plus de garde locale « Stock insuffisant » : elle jugeait sur
    // la liste de produits chargée (pièce compatible absente → faux « 0 en
    // stock »). La garde serveur ERR80 décide, son message est affiché tel quel.
    setPieceBusy(true)
    setActionError(null)
    try {
      await savApi.addTicketPiece(id, {
        produit: pieceForm.produit,
        quantite: pieceForm.quantite || '1',
        decrement: pieceForm.decrement,
      }, { idempotencyKey: clePiece })
      setClePiece(globalThis.crypto?.randomUUID?.())
      setPieceForm({ produit: '', quantite: '1', decrement: false })
      loadPieces()
      loadHistorique()
    } catch (err) {
      setActionError(frError(err, "Échec de l'ajout de la pièce."))
    } finally { setPieceBusy(false) }
  }
  const removePiece = async (p) => {
    // AERR82 — confirmation qui nomme la pièce et la quantité.
    if (!await confirmer({ title: `Retirer ${p.produit_nom} × ${p.quantite} de ce ticket ?`, confirmLabel: 'Retirer', destructive: true })) return
    setActionError(null)
    setRetraitEnCours(p.id)
    try {
      await savApi.removeTicketPiece(id, p.id)
      loadPieces()
      loadHistorique()
    } catch (err) { setActionError(frError(err, 'Échec du retrait de la pièce.')) } finally { setRetraitEnCours(null) }
  }

  const annuler = async () => {
    setActionError(null)
    try {
      await savApi.annulerTicket(id, motif)
      proposer(messageRdv(current, current.date_tournee, null))
      setAnnulerOpen(false)
      setMotif('')
      await reloadAll()
      loadHistorique()
      onSaved?.()
    } catch (err) { setActionError(frError(err, "Échec de l'annulation.")) }
  }
  const reactiver = async () => {
    setActionError(null)
    try {
      await savApi.reactiverTicket(id)
      await reloadAll()
      loadHistorique()
      onSaved?.()
    } catch (err) { setActionError(frError(err, 'Échec de la réactivation.')) }
  }
  const telechargerRapport = async () => {
    // L314/L11 — échec PDF affiché via le bloc d'erreur in-modal standard.
    setActionError(null)
    try {
      const r = await savApi.rapportPdf(id)
      downloadBlob(r.data, `rapport-intervention-${current.reference || id}.pdf`)
    } catch (err) {
      setActionError(frError(err, 'Rapport indisponible.'))
    }
  }

  // ── XSAV3/XFSM1/XCTR4 — devis de réparation / facturation depuis le ticket ──
  const [devisBusy, setDevisBusy] = useState(false)
  const [factureBusy, setFactureBusy] = useState(false)
  const creerDevis = async () => {
    setActionError(null)
    setDevisBusy(true)
    try {
      const r = await savApi.creerDevisTicket(id)
      toast.success(`Devis ${r.data?.devis_reference ?? ''} créé (brouillon)`)
      setCurrent((c) => ({ ...c, devis_id_ext: r.data?.devis_id }))
      loadHistorique()
      onSaved?.()
    } catch (err) {
      setActionError(frError(err, 'Impossible de créer le devis.'))
    } finally { setDevisBusy(false) }
  }
  // ASAV3 — UNE seule porte de facturation (« Facturer » → /facturer/). Un 403
  // récidive affiche « override responsable requis » ; seul un responsable/admin
  // peut confirmer « Facturer quand même » (renvoie override: true).
  const [overrideRequis, setOverrideRequis] = useState(false)
  const facturer = async (override = false) => {
    setActionError(null)
    setFactureBusy(true)
    try {
      const r = await savApi.facturerTicket(id, override)
      setOverrideRequis(false)
      toast.success(`Facture ${r.data?.facture_reference ?? ''} générée (${r.data?.couverture ?? ''})`)
      if (r.data?.avertissement) toast.warning(r.data.avertissement)
      setCurrent((c) => ({ ...c, facture_id_ext: r.data?.facture_id }))
      loadHistorique()
      onSaved?.()
    } catch (err) {
      if (err?.response?.status === 403) {
        setOverrideRequis(true)
        setActionError(frError(err, 'Override responsable requis pour facturer ce ticket.'))
      } else {
        setActionError(frError(err, 'Impossible de facturer ce ticket.'))
      }
    } finally { setFactureBusy(false) }
  }

  // L308 — options de technicien. Si /users/ renvoie vide (endpoint admin),
  // on alimente le dropdown depuis les techniciens déjà assignés sur les
  // tickets (id + nom) afin que les non-admins puissent quand même assigner.
  const technicienOptions = useMemo(() => {
    const seen = new Map(users.map((u) => [String(u.id), { id: u.id, label: u.username }]))
    for (const t of users.length ? [] : allTickets ?? []) {
      if (t.technicien_responsable && t.technicien_nom
          && !seen.has(String(t.technicien_responsable))) {
        seen.set(String(t.technicien_responsable),
          { id: t.technicien_responsable, label: t.technicien_nom })
      }
    }
    // Garder l'assigné courant même s'il n'apparaît pas ailleurs.
    if (current.technicien_responsable && current.technicien_nom
        && !seen.has(String(current.technicien_responsable))) {
      seen.set(String(current.technicien_responsable),
        { id: current.technicien_responsable, label: current.technicien_nom })
    }
    return [...seen.values()]
  }, [users, allTickets, current.technicien_responsable, current.technicien_nom])

  const linkedEquip = equipements.find((e) => String(e.id) === String(fields.equipement))
  // ASAV45 — la garantie effective est celle SERVIE par le serveur
  // (`sous_garantie_effectif`), jamais recalculée localement sur la seule
  // date constructeur.
  const garantieCalculee = current.sous_garantie_effectif || null

  // VX31 — sur grand viewport, le panneau est un aside PERSISTANT à côté de la
  // liste (jamais un tiroir plein-tiroir qui masque la DataTable) ; sous le
  // seuil desktop, le `Sheet` plein-tiroir reste le fallback mobile/tablette
  // inchangé (mêmes CollapsibleSection, même contenu — seule l'enveloppe change).
  const isDesktopSplit = useIsDesktopSplit()

  const titleContent = <TitreTicket current={current} />

  // L299/L1 — bandeau de garantie de l'équipement lié.
  // ASAV45 — fin de garantie EFFECTIVE servie (max légale / constructeur) ;
  // ASAV111 — le verdict (en cours / expirée) est celui du serveur, jugé à
  // l'ouverture du ticket : aucun calcul de jours sur la date du navigateur.
  const finGarantie = current.equipement_fin_garantie_effective
    ?? current.equipement_fin_garantie
  const baseGarantie = current.equipement_fin_garantie_effective
    && current.equipement_fin_garantie_effective !== current.equipement_fin_garantie
    ? ' (légale)' : ''
  const headerContent = <MentionGarantie current={current} finGarantie={finGarantie} baseGarantie={baseGarantie} />

  return (
    <CadreDetail
      isDesktopSplit={isDesktopSplit} reference={current.reference} titleContent={titleContent}
      headerContent={headerContent} brouillonEnCours={brouillonEnCours} onClose={onClose}
    >
      <FileMessages messages={messages} setMessages={setMessages} />
      {current.annule && <BandeauAnnule current={current} peutGerer={peutGerer} reactiver={reactiver} />}
      <BandeauARenseigner current={current} peutGerer={peutGerer} />

      <EnTeteDecision
        ticket={current} onTicket={(t) => { setCurrent(t); loadHistorique(); onSaved?.() }}
        isDesktopSplit={isDesktopSplit} datePosee={current.date_tournee} fields={fields} set={set} statutsProposes={statutsProposes}
        technicienOptions={technicienOptions} peutGerer={peutGerer} peutReassigner={peutReassigner}
        saving={saving} save={() => save()} cibleDirecte={cibleDirecte} reglableADistance={reglableADistance} cloturer={save} saveError={saveError} forcerSansFacture={forcerSansFacture}
        peutTaguer={peutTaguer} motifSansFacture={motifSansFacture}
        setMotifSansFacture={setMotifSansFacture} cloturerSansFacture={cloturerSansFacture}
      />

      {/* XS-S5 — l'assistant en un écran ; le lien d'enquête préparé reste ici. */}
      <ClotureTicket
        key={current.id} ticket={current} cible={clotureCible} canal={canalPropose} onFermer={() => setClotureCible(null)}
        onRefusNonFacture={(message) => {
          // ACSV105 — refus « non facturé » : forçage dans la fiche.
          setClotureCible(null)
          setSaveError(message)
          setForcerSansFacture(true)
          set('statut', current.statut)
          relireEcritsAssistant()
        }}
        onTermine={async () => {
          toast.success('Ticket mis à jour')
          await reloadAll()
          relireEcritsAssistant()
          onSaved?.()
        }}
      />

      {/* XS-B4 — hors du formulaire : la fiche équipement a le sien. */}
      <SectionContexte
        current={current} fields={fields} set={set} chantiers={chantiers} equipements={equipements}
        equipScannerOpen={equipScannerOpen} setEquipScannerOpen={setEquipScannerOpen}
        handleEquipScanned={handleEquipScanned} garantieCalculee={garantieCalculee}
        linkedEquip={linkedEquip} finGarantie={finGarantie}
      />
      <QuiPaie key={`${current.id}-${current.equipement}-${current.installation}`}
               cible="ticket" id={current.id} />

      <Form onSubmit={(e) => { e.preventDefault(); save() }} className="gap-6">
        {/* ── Infos ── */}
        <SectionTicket
          current={current} fields={fields} set={set}
          resolvingIntervention={resolvingIntervention} enregistree={enregistree}
        />

        {/* ── Suivi ── */}
        <SectionSuivi
          current={current} fields={fields} set={set} causes={causes} remedes={remedes}
          peutTaguer={peutTaguer}
        />
      </Form>

      {/* D19 — appareil du client emporté puis rendu. */}
      <GardeAppareil key={`garde-${id}`} ticketId={id} peutGerer={peutGerer} />

      {/* ── Tags & pièces jointes ── */}
      <SectionRepliee icon={Paperclip} title="Pièces jointes et étiquettes">
        {/* PACT174 — TagChipInput (FG9) enfin monté : même modèle/id que les
            pièces jointes juste en dessous. */}
        <TagChipInput model="sav.ticket" id={id} readOnly={!peutTaguer} />
        <AttachmentsPanel key={`pj-${relectures}`} model="sav.ticket" id={id} />
      </SectionRepliee>

      {/* ── WR11/FG81+FG86 — SLA première réponse + lien de suivi client ── */}
      <SectionSuiviClient
        current={current} setCurrent={setCurrent} loadHistorique={loadHistorique}
        onSaved={onSaved} proposer={proposer} peutGerer={peutGerer}
      />

      {/* ── WR11/FG82 — checklist de visite de maintenance ── */}
      <SectionRepliee icon={ShieldCheck} title="Checklist de maintenance">
        {peutGerer && <TicketChecklistPanel key={`ck-${relectures}`} ticketId={id} />}
      </SectionRepliee>

      {/* ── WIR119/ZMFG6 — feuille de maintenance (worksheet) à remplir ── */}
      <SectionRepliee icon={FileText} title="Feuille de maintenance">
        {peutGerer && <TicketWorksheetPanel ticketId={id} />} {/* ADRG132 — route sav_gerer */}
      </SectionRepliee>

      {/* ── XSAV12/21/27/28, ZSAV8/9 — actions avancées (fusion, similaires,
           triage IA, macros, prêts équipement, conversion lead, suivre). ── */}
      <SectionRepliee icon={Sparkles} title="Actions avancées">
        <TicketAdvancedPanel
          ticket={current}
          onNoteInsert={insererMacro}
          onSaved={async () => {
            // ASAV59 — après une fusion : fiche, pièces, historique et liste.
            await reloadAll()
            setRelectures((n) => n + 1) // ASAV126
            loadPieces()
            loadPiecesUnifiees()
            loadHistorique()
            onSaved?.()
          }} />
      </SectionRepliee>

      {/* ── Interventions (L313 — repliable) ── */}
      <SectionInterventions
        interventions={interventions} interv={interv} setInterv={setInterv} peutGerer={peutGerer}
        planBusy={planBusy} planifierUnClic={planifierUnClic} intervBusy={intervBusy}
        addIntervention={addIntervention}
      />

      {/* ── Pièces consommées (N46) — L313 repliable ── */}
      <SectionPiecesConsommees
        pieces={pieces} peutGerer={peutGerer} peutStock={peutStock}
        retraitEnCours={retraitEnCours} removePiece={removePiece} pieceForm={pieceForm}
        setPieceForm={setPieceForm} piecesCompatiblesOpts={piecesCompatiblesOpts}
        piecesAutresOpts={piecesAutresOpts} pieceBusy={pieceBusy} addPiece={addPiece}
      />

      {/* ── Pièces du ticket (WIR232/ZMFG8) : vue unifiée Ajout/Retrait/
          Recyclage + formulaire de retrait traçable ── */}
      <SectionPiecesUnifiees
        piecesUnifiees={piecesUnifiees} produits={produits} retirerForm={retirerForm}
        setRetirerForm={setRetirerForm} serieNeuveError={serieNeuveError} peutGerer={peutGerer}
        retirerBusy={retirerBusy} retirerPiece={retirerPiece} equipementNeuf={equipementNeuf}
        retirerError={retirerError}
      />

      {/* ── Instructions (WIR233/ZMFG5) — distinct de la description et du
          chatter ; enregistrée avec le reste du ticket (bouton Mettre à jour
          de la fiche, même mécanisme que les autres champs `fields`). ── */}
      <SectionRepliee icon={FileText} title="Instructions" resume={fields.instructions?.trim() ? 'à lire' : null}>
        <FormField label="Instructions d'intervention" htmlFor="ticket-instructions">
          <Textarea id="ticket-instructions" rows={4} value={fields.instructions}
                    onChange={(e) => set('instructions', e.target.value)} />
          <AvisMontantReserve reponse={enregistree} champ="instructions" />
        </FormField>
      </SectionRepliee>

      {/* ── Historique (chatter) — L313 repliable ── */}
      <SectionHistorique
        ticket={ticket} historique={historique} noteBody={noteBody} setNoteBody={setNoteBody}
        postNote={postNote} peutGerer={peutGerer}
      />

      {/* L303/L311/L314/L11 — échecs d'action (note/intervention/pièce/PDF)
          surfacés ici plutôt qu'avalés silencieusement. */}
      {actionError && (
        <div role="alert"
             className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      <ActionsTicket
        current={current} onClose={onClose} onSaved={onSaved} peutGerer={peutGerer}
        peutVentes={peutVentes} peutTaguer={peutTaguer} setAnnulerOpen={setAnnulerOpen}
        devisBusy={devisBusy} creerDevis={creerDevis} factureBusy={factureBusy}
        facturer={facturer} overrideRequis={overrideRequis}
        telechargerRapport={telechargerRapport}
      />

      <DialogueAnnulation
        annulerOpen={annulerOpen} setAnnulerOpen={setAnnulerOpen} current={current} motif={motif}
        setMotif={setMotif} confirmVide={confirmVide} setConfirmVide={setConfirmVide}
        annuler={annuler}
      />
    </CadreDetail>
  )
}
