// N2 — Vue kanban des chantiers : colonnes = entonnoir chantier canonique
// (statuses.js, miroir du backend), glisser-déposer via @dnd-kit/core, même
// langage visuel que le kanban des leads. Le parent gère le changement de
// statut (optimistic) ; cette vue ne mute rien directement.
// J43 — cartes portées sur le système de design (StatusPill, Progress, Select)
// SANS toucher au câblage du drag (dnd-kit) : la structure kb-* est conservée.
import { idsPretsAPoser } from '../../../features/installations/pretsAPoser'
import { demandeCourte } from '../../../features/installations/libelleArticle'
import { useEffect, useMemo, useRef, useState } from 'react'
import { MapPin, Zap, CalendarDays, ChevronRight, ChevronLeft } from 'lucide-react'
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import {
  INSTALLATION_STATUSES,
  STATUS_LABELS,
  statusLabel,
  STATUS_COLORS,
  canonicalStatus,
  etapesOffertes,
  refusDuGlisser,
  canonicalRank,
  datePoseDe,
  motDuMarche,
} from '../../../features/installations/statuses'
import {
  buildKanbanAnnouncements,
} from '../../../features/kanban/kanbanA11y'
import {
  StatusPill,
  Progress,
  Badge,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '../../../ui'
import { formatDate, formatNumber } from '../../../lib/format'
import useEstTelephone from '../../../hooks/useEstTelephone'
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion'
import { ColonneStatut, SelectReaffectation } from '../../../ui/kanbanAffectation'

// VX135 — dropAnimation dnd-kit par défaut désalignée des tokens de
// mouvement de l'app ; alignée --motion-*/--ease-out (tokens.css). Sous
// reduced-motion, quasi instantanée (dnd-kit exige une durée > 0).
const DROP_ANIMATION = { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
const DROP_ANIMATION_REDUCED = { duration: 1, easing: 'linear' }

// VX192 — alternative CLAVIER au glisser-déposer pour les chantiers (miroir du
// StageMover du kanban leads). Un <select> natif sous chaque carte n'offre que
// les statuts atteignables (« un seul pas dans l'entonnoir » ; toutes les étapes
// ouvertes par le serveur au Directeur, `etapesOffertes`) ; le changement passe par onChangeStatus (optimistic géré
// par le parent). stopPropagation : manipuler le select ne démarre jamais un
// drag ni n'ouvre la fiche.
export function StatusMover({ inst, onChangeStatus, sautDirecteur = false }) {
  if (!onChangeStatus) return null
  const current = canonicalStatus(inst.statut)
  const options = etapesOffertes({ ...inst, statut: current }, sautDirecteur)
  const stop = (e) => e.stopPropagation()
  return (
    <div
      className="kb-stage-mover"
      onClick={stop}
      onPointerDown={stop}
      onTouchStart={stop}
    >
      <label className="sr-only" htmlFor={`kc-statut-${inst.id}`}>
        Changer le statut du chantier {inst.reference || ''}
      </label>
      <select
        id={`kc-statut-${inst.id}`}
        className="form-control kb-stage-select"
        value={current}
        onChange={(e) => {
          const next = e.target.value
          if (next !== current) onChangeStatus(inst, next)
        }}
      >
        {options.map((s) => (
          <option key={s} value={s}>{statusLabel(s)}</option>
        ))}
      </select>
    </div>
  )
}

// VX192 — réassignation de l'installateur extraite de ChantierCard : c'est un
// contrôle INTERACTIF (Select) et ne peut donc pas vivre à l'intérieur du
// <button> d'ouverture de carte (imbrication interactive invalide). Rendu comme
// frère du bouton dans DraggableCard.
function ChantierReassign({ inst, users, onReassign }) {
  if (!onReassign) return null
  return (
    <SelectReaffectation valeur={inst.technicien_responsable} users={users} label="Installateur"
      onChange={(tech) => onReassign(inst, tech)} />
  )
}

// ACHT1301 — `retard` = {en_retard, jours} calculé par le SERVEUR (règle unique) :
// le mot et le nombre de jours servis, jamais la couleur seule.
const libelleRetard = (retard) => {
  if (retard?.en_retard !== true) return null
  const j = retard.jours
  return Number.isInteger(j) && j > 0 ? `En retard de ${j} jour${j > 1 ? 's' : ''}` : 'En retard'
}

function ChantierCard({ inst, isNew }) {
  const kwc = inst.puissance_installee_kwc
  const puissance = inst.type_installation === 'agricole' ? puissanceDe(inst) : kwc && `${kwc} kWc`
  // rejeu C1 — la date de pose servie par la liste (date_de_pose.py), lue par
  // la même fonction que la liste, la fiche et le calendrier (ACHT1522).
  const datePose = datePoseDe(inst)
  return (
    <div className="kb-card kc-card" style={{ '--kb-accent': STATUS_COLORS[canonicalStatus(inst.statut)] }}>
      <div className="kc-card-top">
        <span className="kc-card-ref">{inst.reference}</span>
        {/* VX218 — badge « Nouveau » : chantier assigné depuis ma dernière visite. */}
        {isNew && <Badge tone="success">Nouveau</Badge>}
        <StatusPill status={inst.statut} label={statusLabel(canonicalStatus(inst.statut))} dot={false} />
      </div>
      <div className="kc-card-sub">{inst.client_nom ?? '—'}</div>
      <div className="kc-chips">
        {inst.site_ville && (
          <span className="kc-chip"><MapPin className="kc-chip-icon" aria-hidden="true" />{inst.site_ville}</span>
        )}
        {puissance && (
          <span className="kc-chip"><Zap className="kc-chip-icon" aria-hidden="true" />{puissance}</span>
        )}
        {formatDate(datePose) !== '—' && (
          <span className="kc-chip"><CalendarDays className="kc-chip-icon" aria-hidden="true" />{formatDate(datePose)}</span>
        )}
        {/* ACHT1301 — retard SERVI (`retard`, règle unique serveur), jamais recalculé ici. */}
        {libelleRetard(inst.retard) && (
          <StatusPill tone="danger" label={libelleRetard(inst.retard)} dot={false} />
        )}
      </div>
      {Number.isInteger(inst.checklist_completion) && (
        <div className="kc-progress">
          <Progress
            value={inst.checklist_completion}
            tone={inst.checklist_completion === 100 ? 'success' : 'primary'}
          />
          <span className="kc-progress-label">{inst.checklist_completion}%</span>
        </div>
      )}
    </div>
  )
}

function DraggableCard({ inst, users, onReassign, isNew, onOpen, onChangeStatus, sautDirecteur }) {
  // ACHT1426 — `peut_modifier` SERVI par carte : faux = ni glisser, ni sélecteur
  // d'étape, ni réaffectation (le serveur répondrait 403).
  const fige = inst.peut_modifier === false
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: inst.id, data: { inst }, disabled: fige, attributes: ROLE_CARTE,
  })
  return (
    <div ref={setNodeRef}
         className={isDragging ? 'kb-drag-wrap kb-drag-source' : 'kb-drag-wrap'}>
      {/* VX192 — carte ouverte au clavier : <button> focalisable (Entrée/Espace
          ouvre la fiche) au lieu d'un <div onClick> non atteignable au clavier.
          La poignée de drag (listeners/attributes) est portée par ce bouton. Le
          bouton n'enveloppe QUE l'affichage : les contrôles interactifs
          (réassignation, sélecteur de statut) restent frères pour ne pas
          imbriquer d'interactif dans le bouton. */}
      <button
        type="button"
        className="kb-card-open"
        onClick={() => onOpen?.(inst)}
        {...(fige ? null : { ...listeners, ...attributes })}
      >
        <ChantierCard inst={inst} isNew={isNew} />
      </button>
      <ChantierReassign inst={inst} users={users} onReassign={fige ? undefined : onReassign} />
      <StatusMover inst={inst} sautDirecteur={sautDirecteur} onChangeStatus={fige ? undefined : onChangeStatus} />
    </div>
  )
}

// ACHT1301 — câblage du glisser partagé par le kanban et la vue par étape :
// capteurs, annonces FR, refus « un pas à la fois » dit en clair.
// ACHT1500 (contrat `chantier_changer_statut`) — la phrase du refus local d'un
// dépôt, ou null s'il part au serveur. Le Directeur (`sautDirecteur`) n'est pas
// retenu, en avant comme en arrière : le serveur décide (dialogue commun « Passer
// outre »). Restent refusés ici les deux cas que le serveur refuse à tous : un chantier
// annulé, et un Clôturé (il se rouvre depuis sa fiche, avec un motif).
// eslint-disable-next-line react-refresh/only-export-components -- règle pure testée, lue par les seules vues de ce fichier
export function refusDuDepot(inst, versStatut, sautDirecteur = false) {
  const refus = refusDuGlisser(inst, versStatut)
  return refus && etapesOffertes(inst, sautDirecteur).includes(versStatut) ? null : refus
}

const UN_PAS = "un chantier ne peut avancer ou reculer que d'une étape à la fois."
// Verdict 3 (A9) — le lecteur d'écran entend le client, comme sur la carte, et un rôle en français.
const nomDit = (inst) => inst?.client_nom || inst?.reference
const ROLE_CARTE = { roleDescription: 'carte à déplacer' }
const TOUCHES_GLISSER = { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] }
const MODE_EMPLOI_CLAVIER = {
  draggable: 'Entrée ouvre la fiche. Pour déplacer la carte au clavier : Espace pour la saisir, '
    + 'les flèches pour la déplacer entre les colonnes, Espace ou Entrée pour la déposer, Échap pour annuler.',
}

function useGlisser(items, onChangeStatus, sautDirecteur = false) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    // VX192 — 0 dépendance : sensor clavier natif de @dnd-kit/core. Verdict 1 (G2) —
    // Espace saisit ; Entrée, jamais prise au départ, ouvre la fiche comme un clic.
    useSensor(KeyboardSensor, { keyboardCodes: TOUCHES_GLISSER }),
  )
  const [active, setActive] = useState(null)
  // VX192 — remplace window.alert (bloquant, inaccessible) par un bandeau
  // role="status" annoncé (patron du kanban leads « On ne recule pas… »).
  const [refusMsg, setRefusMsg] = useState('')
  const [issue, setIssue] = useState('') // Verdict 2 (D2) — issue d'un dépôt, pour le lecteur d'écran

  // VX192 — annonces FR partagées : traduit un id de chantier (référence) ou de
  // colonne (libellé de statut) pour le lecteur d'écran.
  const announcements = useMemo(() => {
    const byId = new Map((items ?? []).map((it) => [it.id, it]))
    const labelFor = (id) => {
      if (STATUS_LABELS[id]) return statusLabel(id)
      return nomDit(byId.get(id)) ?? String(id)
    }
    const refus = (a, over) => refusDuDepot(a.data?.current?.inst, over.id, sautDirecteur) && (
      `${labelFor(a.id)} reste à « ${statusLabel(canonicalStatus(a.data.current.inst.statut))} » : ${UN_PAS}`)
    // Verdict 2 (D2) — rien n'est annoncé « déplacé » avant la réponse du serveur : au survol la
    // carte est « au-dessus », au dépôt elle est « en cours d'enregistrement » ; l'issue suit.
    return {
      ...buildKanbanAnnouncements(labelFor, { refus }),
      onDragOver: ({ active: a, over }) => {
        if (!over) return `Carte ${labelFor(a.id)} en dehors des colonnes.`
        return `Carte ${labelFor(a.id)} au-dessus de la colonne ${labelFor(over.id)}${refus(a, over) ? ', dépôt impossible' : ''}.`
      },
      onDragEnd: ({ active: a, over }) => {
        const inst = a.data?.current?.inst
        if (!over || over.id === canonicalStatus(inst?.statut)) return `Carte ${labelFor(a.id)} reposée à sa place.`
        return refus(a, over) ?? `Carte ${labelFor(a.id)} : passage à « ${labelFor(over.id)} » en cours d'enregistrement.`
      },
    }
  }, [items, sautDirecteur])

  const handleDragEnd = ({ active: a, over }) => {
    setActive(null)
    const inst = a.data.current?.inst
    if (!inst || inst.peut_modifier === false || !over || over.id === canonicalStatus(inst.statut)) return
    // N2 — n'accepte qu'un mouvement d'un seul pas sur l'entonnoir : un dépôt
    // à plus d'un pas « snap back » (aucune mutation) avec un message FR.
    if (refusDuDepot(inst, over.id, sautDirecteur)) {
      setRefusMsg(`Mouvement impossible : ${UN_PAS}`)
      return
    }
    // Fin de lot L5 — refus du SERVEUR (ex. acompte non encaissé) : la page
    // renvoie la phrase en clair ; la carte n'a pas bougé dans le magasin, elle
    // revient d'elle-même dans sa colonne. Le message reste jusqu'au glisser suivant.
    Promise.resolve(onChangeStatus?.(inst, over.id, { auGlisser: true })).then((refus) => {
      if (typeof refus === 'string' && refus) { setRefusMsg(refus); return }
      const nom = nomDit(inst) ?? 'Ce chantier'
      // `null` = enregistré ; `undefined` = la personne a répondu « Annuler » à la confirmation.
      setIssue(refus === null ? `${nom} est passé à « ${statusLabel(over.id)} ».`
        : `${nom} reste à « ${statusLabel(canonicalStatus(inst.statut))} ».`)
    })
  }

  const dndProps = {
    sensors,
    accessibility: { announcements, screenReaderInstructions: MODE_EMPLOI_CLAVIER },
    onDragStart: ({ active: a }) => { setRefusMsg(''); setIssue(''); setActive(a.data.current?.inst ?? null) },
    onDragEnd: handleDragEnd,
    onDragCancel: () => setActive(null),
  }
  return { dndProps, active, refusMsg, issue, fermerRefus: () => setRefusMsg('') }
}

// Verdict 1 (G6) — le refus reste affiché jusqu'à « Fermer » ou au glisser suivant
// (il s'effaçait en 4 s, trop court pour le lire).
function BandeauRefus({ msg, issue, onFermer }) {
  return (<>
    <span role="status" className="sr-only">{issue}</span>
    {msg && <div className="kb-recul-msg mb-2 flex items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/12 px-3 py-1.5 text-[13px] font-semibold text-destructive">
      <span role="status">{msg}</span>
      <button type="button" className="cte-fermer" onClick={onFermer}>Fermer</button>
    </div>}
  </>)
}

export default function KanbanView({ items, onOpen, onChangeStatus, users, onReassign, nouveauxIds, sautDirecteur = false }) {
  // VX135 — préférence reduced-motion lue en JS : tilt + dropAnimation
  // échappent tous deux au garde global CSS (transforms/animations posés
  // impérativement par dnd-kit).
  const prefersReducedMotion = usePrefersReducedMotion()
  const { dndProps, active, refusMsg, issue, fermerRefus } = useGlisser(items, onChangeStatus, sautDirecteur)

  const columns = useMemo(() => {
    const byCol = Object.fromEntries(INSTALLATION_STATUSES.map((s) => [s, []]))
    for (const it of items ?? []) {
      const col = canonicalStatus(it.statut)
      if (byCol[col]) byCol[col].push(it)
      else (byCol[INSTALLATION_STATUSES[0]]).push(it)
    }
    return INSTALLATION_STATUSES.map((s) => ({
      key: s, label: statusLabel(s), color: STATUS_COLORS[s], items: byCol[s],
    }))
  }, [items])

  return (
    <DndContext {...dndProps}>
      <BandeauRefus msg={refusMsg} issue={issue} onFermer={fermerRefus} />
      <div className="kb-board">
        {columns.map((col) => (
          <ColonneStatut key={col.key} col={col} vide="Aucun chantier">
            {col.items.map((inst) => (
              <DraggableCard key={inst.id} inst={inst} users={users} sautDirecteur={sautDirecteur}
                             onReassign={onReassign} onOpen={onOpen}
                             onChangeStatus={onChangeStatus}
                             isNew={nouveauxIds?.has(inst.id)} />
            ))}
          </ColonneStatut>
        ))}
      </div>
      <DragOverlay dropAnimation={prefersReducedMotion ? DROP_ANIMATION_REDUCED : DROP_ANIMATION}>
        {active ? (
          <div className={prefersReducedMotion ? 'kb-drag-overlay kb-drag-overlay--flat' : 'kb-drag-overlay'}>
            <ChantierCard inst={active} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

// ── ACHT1301 — vue « Tous les chantiers » par étape (maquette Chantiers) ──────
// Compteurs (titre, filtres, colonnes, « DH à encaisser ») = `chantiers/synthese/`
// calculée par le serveur sur TOUS les chantiers : rien n'est recompté ici.
// Cartes = clés servies de `GET chantiers/` ; absente ⇒ « à renseigner » ou omise.
// eslint-disable-next-line react-refresh/only-export-components -- mots partagés avec la vue « Carte »
export const NIVEAUX = { a_regler: 'à régler', a_surveiller: 'à surveiller', tout_va_bien: 'tout va bien' }
// Repli quand aucun montant « à encaisser » n'est servi (le montant garde la priorité).
const SOUS_TITRES = {
  signe: 'Acompte, puis commande', materiel_commande: 'En attente de livraison', planifie: 'Pose à venir',
  en_cours: 'Sur le toit cette semaine', installe: 'Réception à faire', receptionne: 'Solde, puis clôture',
}
const FILTRES = [
  { cle: 'tous', libelle: 'Tous', garde: () => true },
  { cle: 'en_retard', libelle: 'En retard', forme: 'a_regler', garde: (it) => it.retard?.en_retard === true },
  { cle: 'materiel_manquant', libelle: 'Matériel manquant', forme: 'a_regler', garde: (it) => it.materiel_manquant === true },
  { cle: 'prets_a_poser', libelle: 'Prêts à poser', forme: 'tout_va_bien', garde: (it, prets) => prets.has(it.id) },
]
// ACHT1400 — pictogramme « Par étape » de la maquette (trois colonnes de hauteurs inégales, celui du rail).
const IconeEtape = (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <rect x="3.5" y="4.5" width="5" height="15" rx="1.5" /><rect x="10" y="4.5" width="5" height="10" rx="1.5" /><rect x="16.5" y="4.5" width="4" height="7" rx="1.5" />
  </svg>
)
// ACHT1400 — pictogramme « Liste » de la maquette : trois traits (sans puces).
const IconeListe = (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" {...props}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </svg>
)
// ACHT1400 — « Par étape / Liste / Carte » (maquette). « Carte » n'existe que si la
// synthèse sert au moins une position de site.
// L'ancien écran (tableau, export, actions groupées, Kanban, Calendrier) reste entier
// derrière « Tableau complet », dans « Plus ».
const VUES = [{ value: 'etape', label: 'Par étape', Icone: IconeEtape }, { value: 'liste', label: 'Liste', Icone: IconeListe }]
const IconeCarte = (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0113 0c0 4.8-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" />
  </svg>
)
const VUE_CARTE = { value: 'carte', label: 'Carte', Icone: IconeCarte }
// eslint-disable-next-line react-refresh/only-export-components -- lue aussi par la page et la vue « Carte »
export const estSituee = (p) => Number.isFinite(p?.latitude) && Number.isFinite(p?.longitude)
// Verdict 2 — l'espace fine de `formatNumber` ne mesure qu'un pixel en Archivo 12 px (« 82320 ») :
// ici l'espace insécable ordinaire, celle de la maquette.
const nombreFr = (n) => formatNumber(n, { maxDecimals: 2 }).replaceAll('\u202f', '\u00a0')
const jourCourt = (iso) => {
  const [y, m, d] = String(iso).split('-').map(Number)
  return y && m && d ? new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }) : null
}

function Forme({ niveau, taille = 12 }) {
  if (!NIVEAUX[niveau]) return null
  return (
    <svg className={`cte-forme cte-forme--${niveau}`} width={taille} height={taille} viewBox="0 0 12 12" aria-hidden="true">
      {niveau === 'a_regler' ? <path d="M6 1l5 9.5H1z" /> : <circle cx="6" cy="6" r={niveau === 'a_surveiller' ? 4.6 : 5} />}
    </svg>
  )
}

export function MaterielCarte({ inst }) {
  const m = inst.materiel_resume
  const livraison = inst.livraison_prevue ? jourCourt(inst.livraison_prevue) : null
  // Verdict 1 (E7) — à l'étape Signé, rien n'est encore commandé ni sorti : ce qui manque
  // est « à commander » ; tout trouvé en stock se dit ainsi, sans le vert du matériel prêt.
  const signe = canonicalStatus(inst.statut) === INSTALLATION_STATUSES[0]
  if (m?.manques > 0 && m.commande_prete) return <span>Commande <strong className="cte-refus">à envoyer</strong></span>
  if (m?.manques > 0) return signe ? <span>Matériel à commander</span> : <span><strong className="cte-refus">Manque {m.manques}</strong></span>
  if (livraison && !['complet', 'pose'].includes(m?.etat)) return <span>Livraison <strong>{livraison}</strong></span>
  // Maquette « Crochets 3 demandés » : ce que l'équipe a demandé (lu avec la page) passe devant
  // « complet » tant que la pose n'est pas finie.
  const demande = canonicalRank(inst.statut) < canonicalRank('installe') ? demandeCourte(inst.demande_terrain) : null
  if (demande) return <span title={demande.entiere}>{demande.nom && `${demande.nom} `}<strong className="cte-demande">{demande.compte}</strong></span>
  if (!m?.libelle) return <span>Matériel à renseigner</span>
  if (m.etat === 'a_commander') return <span>Matériel {m.libelle}</span>
  if (signe && m.etat === 'complet') return <span>Matériel en stock</span>
  // Maquette — une pose datée montre le compte servi (« 14 / 14 »), en vert ; ailleurs « complet », le compte au survol.
  const datee = canonicalStatus(inst.statut) === 'planifie' && Boolean(datePoseDe(inst))
  if (m.etat === 'complet' && !datee) return <span title={`Matériel ${m.libelle}`}>Matériel <strong className="cte-ok">complet</strong></span>
  return <span>Matériel <strong className={['pose', 'complet'].includes(m.etat) ? 'cte-ok' : undefined}>{m.libelle}</strong></span>
}

// Phrase d'état SERVIE (`etat_carte`), préfixée du retard servi — carte et ligne.
// ACHT1904 — `sans_nouvelle_jours` servi par chantier (nul sous le seuil) : la ligne « à
// surveiller » de la maquette. Elle s'ajoute à la phrase servie, « à régler » compris (là, en
// mots courts : une seule ligne de plus sur la carte), et se tait si la phrase le dit déjà.
// `sansDate` (Liste) : la date de pose a sa colonne, la phrase ne la répète pas.
const DATE_DANS_PHRASE = /^(Pose prévue|\d+ articles? manquent? pour la pose) (?:le|du) (\d{1,2}) [^\s,]+/
const phraseSansDate = (libelle, iso) => {
  const m = DATE_DANS_PHRASE.exec(libelle ?? '')
  return m && Number(m[2]) === Number(String(iso ?? '').slice(8, 10)) ? libelle.replace(m[0], m[1]) : libelle
}
// Verdict 2 — une date dite dans une phrase servie ne se coupe jamais (« 24 / déc. ») et prend son
// jour de semaine quand une date servie de la carte (pose, livraison) la confirme.
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const DATE_DITE = /(?:(?:lun|mar|mer|jeu|ven|sam|dim)\. )?(le |du )?\b(\d{1,2}) (janv\.|févr\.|mars|avr\.|mai|juin|juil\.|août|sept\.|oct\.|nov\.|déc\.)/g
const datesEntieres = (phrase, inst) => phrase.replace(DATE_DITE, (tout, mot = '', jour, mois) => {
  const iso = [datePoseDe(inst), inst.livraison_prevue].find((d) => {
    const [, m, j] = String(d ?? '').slice(0, 10).split('-').map(Number)
    return j === Number(jour) && MOIS[m - 1] === mois
  })
  const semaine = iso ? jourCourt(String(iso).slice(0, 10)) : null
  return semaine ? `${mot === 'du ' ? 'du ' : ''}${semaine} ${mois}`.replaceAll(' ', '\u00a0') : `${mot}${jour}\u00a0${mois}`
})
// Une carte n'a que deux lignes de texte : les tournures longues du serveur y prennent les mots de
// la maquette, le texte servi reste entier au survol. Une phrase inconnue passe telle quelle.
// Verdict 3 (A1) — quand tout ne tient pas, le chiffre et son nom passent devant ; ce qui saute est
// dit ailleurs sur la carte (« Livraison » au pied) ou au survol.
const TOURNURES_DE_CARTE = [
  [/^Pose prévue le (\d+ \S+), acompte non reçu, (\d+ articles? manque(?:nt)?)$/, '$2, acompte non reçu, pose le $1'],
  [/^Pose en cours, prochaine journée le (\d+ [^\s,]+), (\d+ articles? manque(?:nt)?)$/, '$2 pour le $1'],
  [/^Pose en cours, prochaine journée le \d+ [^\s,]+, matériel en route.*$/, 'Pose en cours, matériel en route'],
  [/^Pose prévue le \d+ [^\s,]+, le client propose plutôt le /, 'Le client propose plutôt le '],
  [/^Pose prévue le \d+ [^\s,]+, à confirmer avec le client, matériel en route.*$/, 'Client à confirmer, matériel en route'],
  [/^Acompte reçu, matériel en route.* : date/, 'Matériel en route, date'],
  [/(, matériel en route), livraison \d+ \S+$/, '$1'],
  [/^Pose prévue le /, 'Pose le '],
  [/ pour la pose du /, ' pour le '],
  [/, à confirmer avec le client/, ', client à confirmer'],
  [/, prochaine journée le /, ', suite le '],
  [/^Acompte reçu, matériel complet : date de pose à fixer$/, 'Prêt à poser, date à fixer'],
  [/^Acompte reçu, matériel complet : date/, 'Matériel complet, date'],
  [/^Installé depuis (\d+ jours?), réception pas encore faite$/, 'Réception à faire, posé il y a $1'],
  [/^Installé, réception pas encore faite$/, 'Réception à faire'],
]
const phraseDeCarte = (phrase, inst, dossier) => {
  // Un dossier réseau en attente : le chantier n'est pas « prêt à poser ».
  const dite = dossier ? phrase.replace(/^Acompte reçu, matériel complet : /, 'Matériel complet, ') : phrase
  const courte = TOURNURES_DE_CARTE.reduce((t, [de, vers]) => t.replace(de, vers), dite)
  // Maquette « Pose jour 2 sur 4 · Équipe Hamza » : l'équipe servie par la carte.
  const equipe = /^Pose jour \d+ sur \d+$/.test(courte) && inst.equipe_nom
  return equipe ? `${courte} · ${/^[ée]quipe\b/i.test(equipe) ? equipe : `Équipe ${equipe}`}` : courte
}
// eslint-disable-next-line react-refresh/only-export-components -- règle pure, lue aussi par la vue « Carte »
export const niveauDe = (inst) => {
  if (libelleRetard(inst?.retard)) return 'a_regler'
  const { niveau, libelle } = inst?.etat_carte ?? {}
  // Maquette — « Prêt à poser, date à fixer » porte l'anneau doré : il reste une date à choisir.
  return niveau === 'tout_va_bien' && /date (?:de pose )?à fixer/i.test(libelle ?? '') ? 'a_surveiller' : niveau
}

export function EtatCarte({ inst, sansDate, carte = false }) {
  const etat = inst.etat_carte && { ...inst.etat_carte, libelle: phraseSansDate(inst.etat_carte.libelle, sansDate) }
  const retard = libelleRetard(inst.retard)
  const niveau = niveauDe(inst)
  const phrase = retard && !etat?.libelle?.includes(retard) ? [retard, etat?.libelle].filter(Boolean).join(' · ') : etat?.libelle
  const muet = inst.sans_nouvelle_jours
  const jours = Number.isInteger(muet) && !/sans nouvelle/i.test(etat?.libelle ?? '') ? `${muet}\u00a0jour${muet > 1 ? 's' : ''}` : null
  const relance = jours && `Client sans nouvelle depuis ${jours}`
  const courte = carte && niveau === 'a_regler'
  // Tour 8 (C8-2) — sur la carte, l'avertissement du dossier réseau, servi au bout de la phrase, prend sa propre ligne.
  const [, sansDossier, dossier] = (carte && /^(.+), (dossier réseau (?:à renseigner|refusé|non approuvé))$/.exec(phrase ?? '')) || [null, phrase]
  // Tour 7 (C6-2) — chantier planifié servi SANS date de pose (`date_pose` nul) : dit en seconde ligne quand la
  // phrase parle d'autre chose, tant que le serveur ne liste pas lui-même les autres manques.
  const sansDatePose = canonicalStatus(inst.statut) === 'planifie' && inst.date_pose === null
    && !Array.isArray(etat?.autres) && Boolean(etat?.libelle) && !/date/i.test(etat.libelle)
  // Tour 6 (C6-2) — `etat_carte.autres` (phrases servies) : les autres manques sont comptés à l'écran et nommés
  // au survol. Clé absente ⇒ rien : l'écran ne devine pas ce que le serveur ne dit pas.
  const autres = Array.isArray(etat?.autres) ? etat.autres : []
  // Tour 6 (C5-3) — réserves ouvertes servies : seconde ligne, l'argent garde la première.
  const n = inst.reserves_ouvertes
  const reserves = n > 0 && !/réserves? ouverte/i.test(etat?.libelle ?? '') && `${n}\u00a0réserve${n > 1 ? 's' : ''} ouverte${n > 1 ? 's' : ''}`
  return (<>
    {phrase && <LigneEtat niveau={niveau} entiere={autres.length ? [phrase, ...autres].join(' ; ') : carte ? phrase : undefined} autres={autres}
      phrase={datesEntieres(carte ? phraseDeCarte(sansDossier, inst, dossier) : phrase, inst)} />}
    {dossier && <LigneEtat niveau="a_surveiller" phrase={`D${dossier.slice(1)}`} />}
    {sansDatePose && <LigneEtat niveau="a_surveiller" phrase="Date de pose à fixer" />}
    {reserves && <LigneEtat niveau="a_surveiller" phrase={reserves} />}
    {relance && <LigneEtat niveau="a_surveiller" phrase={courte ? `Sans nouvelle, ${jours}` : relance} entiere={courte ? relance : undefined} />}
  </>)
}

function LigneEtat({ niveau, phrase, entiere, autres = [] }) {
  return (
    <span className={`cte-etat cte-etat--${niveau || 'neutre'}`} title={entiere}>
      <Forme niveau={niveau} />
      {NIVEAUX[niveau] && <span className="sr-only">{NIVEAUX[niveau]} : </span>}
      <span className="cte-etat-texte">
        {phrase}
        {autres.length > 0 && <>
          <span className="cte-autres" aria-hidden="true">{`+ ${autres.length}\u00a0autre${autres.length > 1 ? 's' : ''}`}</span>
          <span className="sr-only">{` ; ${autres.join(' ; ')}`}</span>
        </>}
      </span>
    </span>
  )
}

// Verdict 1 (E11) — « à choisir » tant que la pose n'est pas faite ; après, il n'y a
// plus rien à choisir.
const poseFaite = (inst) => canonicalRank(inst.statut) >= INSTALLATION_STATUSES.indexOf('installe')
// eslint-disable-next-line react-refresh/only-export-components -- règle pure, lue aussi par la vue « Liste »
export const sansEquipe = (inst) => (poseFaite(inst) ? 'Équipe non renseignée' : 'Équipe à choisir')

// « type · puissance » servis ; rien de servi ⇒ omis. Tour 6 (C5-8) — les mots du type sont ceux de la
// fiche (`motDuMarche`, partagé avec son bandeau).
// ACHT1949 — un pompage se dit en CV, celui de sa pompe ; CV inconnu ⇒ aucun chiffre, jamais les kWc des panneaux.
const puissanceDe = (inst) => {
  if (inst.type_installation === 'agricole') return inst.pompe_cv > 0 ? `${nombreFr(inst.pompe_cv)}\u00a0CV` : null
  const kwc = inst.puissance_kwc ?? inst.puissance_installee_kwc
  // ACHT1400 écart 3 — le nombre et « kWc » ne se séparent jamais à la coupure de ligne.
  return kwc != null && kwc !== '' ? `${nombreFr(kwc)}\u00a0kWc` : null
}
// eslint-disable-next-line react-refresh/only-export-components -- règle pure, lue aussi par la vue « Liste »
export const typeDe = (inst) => motDuMarche(inst.type_libelle ?? inst.type_installation_display)
// Tour 8 (C7-2) — un type qui remplit seul la largeur d'une carte (153 px) : la puissance
// passe alors à côté de la ville. Rien n'est coupé, rien ne prend une ligne de plus.
const typeSeul = (inst) => (typeDe(inst) ?? '').length > 20

export function TypePuissance({ inst, carte = false }) {
  const type = typeDe(inst)
  const puissance = carte && typeSeul(inst) ? null : puissanceDe(inst)
  if (!type && !puissance) return null
  return (
    <span className="cte-type">
      {type}{type && puissance ? ' · ' : null}{puissance && <span className="cte-puissance">{puissance}</span>}
    </span>
  )
}

function CarteEtape({ inst }) {
  return (
    <span className="cte-carte">
      <span className="cte-nom">{inst.client_nom || 'Client à renseigner'}</span>
      <span className="cte-ville">
        {inst.ville || inst.site_ville || 'Ville à renseigner'}
        {typeSeul(inst) && puissanceDe(inst) && <>{' · '}<span className="cte-puissance">{puissanceDe(inst)}</span></>}
      </span>
      <TypePuissance inst={inst} carte />
      <span className="sr-only">{inst.reference}</span>
      <EtatCarte inst={inst} carte />
      <span className="cte-pied">
        <MaterielCarte inst={inst} />
        {inst.equipe_initiale
          ? <span className="cte-equipe" role="img" aria-label={inst.equipe_nom || `Équipe ${inst.equipe_initiale}`}>{inst.equipe_initiale}</span>
          : <span className="cte-equipe cte-equipe--vide" role="img" aria-label={sansEquipe(inst)} />}
      </span>
    </span>
  )
}

function CarteGlissable({ inst, onOpen, vers }) {
  const fige = inst.peut_modifier === false || Boolean(vers) // ACHT1426 ; tour 6 (C6-3) : déjà en route
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: inst.id, data: { inst }, disabled: fige, attributes: ROLE_CARTE })
  // Verdict 2 (D3) — une carte qu'on ne peut pas glisser s'ouvre quand même : dnd-kit la
  // déclarerait désactivée (`aria-disabled`). Elle reste un bouton simple.
  return (
    <button ref={setNodeRef} type="button" className={isDragging ? 'cte-ouvrir cte-ouvrir--source' : 'cte-ouvrir'}
      onClick={vers ? undefined : () => onOpen?.(inst)} {...(vers ? { 'aria-busy': true, 'aria-disabled': true } : null)} {...(fige ? null : { ...listeners, ...attributes })}>
      <CarteEtape inst={vers ? { ...inst, retard: null, sans_nouvelle_jours: null, reserves_ouvertes: null, etat_carte: { niveau: null, libelle: `Passage à « ${statusLabel(vers)} » en cours…` } } : inst} />
    </button>
  )
}

function ColonneEtape({ cle, ligne, replie, onBasculer, vide, sansCarte, sautDirecteur, children }) {
  const { setNodeRef, isOver, active } = useDroppable({ id: cle })
  // Rejeu 3 F — même règle que le dépôt (refusDuDepot) : une colonne à plus
  // d'un pas de la carte saisie ne prend jamais l'allure d'une cible acceptée.
  const refusee = !!active && refusDuDepot(active.data?.current?.inst, cle, sautDirecteur) != null
  const libelle = statusLabel(cle)
  const n = Number.isInteger(ligne?.nombre) ? ligne.nombre : null
  const ttc = ligne?.a_encaisser_ttc
  const sous = ttc != null && Number.isFinite(Number(ttc))
    ? <><strong>{nombreFr(ttc)}</strong> {ligne.filtree ? 'DH dus sur l’étape' : 'DH à encaisser'}</> : SOUS_TITRES[cle]
  const Chevron = replie ? ChevronRight : ChevronLeft
  return (
    <section ref={setNodeRef} id={`cte-col-${cle}`}
      className={`cte-col${replie ? ' cte-col--repliee' : ''}${sansCarte ? ' cte-col--sans-carte' : ''}${isOver && !refusee ? ' cte-col--survol' : ''}`}
      data-depot={refusee ? 'refuse' : undefined}
      aria-label={`${libelle}${n == null ? '' : `, ${n} chantier${n > 1 ? 's' : ''}`}${replie ? ', colonne repliée' : ''}`}>
      <div className="cte-col-tete">
        <div className="cte-col-titre"><h2>{libelle}</h2>{n != null && <span className="cte-compte">{n}</span>}</div>
        {/* Repliée, la colonne garde son montant : le total affiché est la somme des colonnes. */}
        {sous && (!replie || Number(ttc) > 0) && (
          <span className="cte-col-sous" title={ligne?.filtree && ttc != null ? 'À encaisser sur toute l’étape, filtre non compté' : undefined}>{sous}</span>
        )}
      </div>
      {onBasculer && (
        <button type="button" className="cte-deplier" aria-expanded={!replie} onClick={onBasculer}
          aria-label={`${replie ? 'Déplier' : 'Replier'} la colonne ${libelle}`}><Chevron aria-hidden="true" /></button>
      )}
      {!replie && <div className="cte-col-corps">{children}{vide}</div>}
    </section>
  )
}

// ACHT1400 (N1) — un filtre, une recherche ou « Mes chantiers » actif : le titre et
// les en-têtes de colonne comptent les cartes AFFICHÉES (la synthèse servie porte
// sur tous les chantiers). Verdict 2 (D4) — le montant servi, qui ne suit pas le filtre,
// reste affiché et dit sa portée : « dus sur l'étape ».
const comptesAffiches = (colonnes, parEtape) => Object.fromEntries(
  Object.entries(colonnes).map(([cle, liste]) => [cle, {
    cle, nombre: liste.length, filtree: true, a_encaisser_ttc: parEtape?.find((l) => l.cle === cle)?.a_encaisser_ttc ?? null }]))
const pluriel = (n) => `${n} chantier${n > 1 ? 's' : ''}`

// lot 2 — « Aller à l'étape » : sur téléphone le tableau (sept colonnes) défile
// de côté ; ce raccourci nomme les colonnes qui ONT des cartes et y mène. Rien
// n'est masqué : les colonnes vides restent, plus étroites (63-tous-les-chantiers.css).
const allerA = (cle) => document.getElementById(`cte-col-${cle}`)?.scrollIntoView?.({ inline: 'start', block: 'nearest' })

// ACHT1400 — cadre commun à « Par étape » et « Liste » : titre, filtres à pastilles,
// sélecteur de vue, message « rien à montrer » et pied (légende).
export function CadreTousLesChantiers({ vue, items, synthese, mine, onMine, onTous, onVue, restreint = false, attente = false, aucun = null, bandeau, aide, children, filtre: filtreImpose, onFiltre }) {
  // La page tient la pastille pour qu'elle suive les vues ; sans elle, état local.
  const [filtreLocal, setFiltreLocal] = useState('tous')
  const filtre = filtreImpose ?? filtreLocal
  const setFiltre = onFiltre ?? setFiltreLocal
  const colonnes = useMemo(() => {
    const prets = idsPretsAPoser(synthese) ?? new Set()
    const garde = FILTRES.find((f) => f.cle === filtre)?.garde ?? (() => true)
    const par = Object.fromEntries(INSTALLATION_STATUSES.map((s) => [s, []]))
    for (const it of items ?? []) {
      if (garde(it, prets)) (par[canonicalStatus(it.statut)] ?? par[INSTALLATION_STATUSES[0]]).push(it)
    }
    return par
  }, [items, synthese, filtre])
  // « Prêts à poser » : le même ensemble servi que l'accueil et que le filtre ; les autres, le compte servi.
  const comptes = { ...synthese?.filtres, prets_a_poser: idsPretsAPoser(synthese)?.size ?? synthese?.filtres?.prets_a_poser }
  const enCours = synthese?.en_cours
  const actif = filtre !== 'tous' || restreint
  const affiches = INSTALLATION_STATUSES.filter((s) => s !== 'cloture').reduce((n, s) => n + colonnes[s].length, 0)
  // Rien en cours ne correspond, mais un chantier clôturé si : il est trouvé, et dit clôturé.
  const clos = actif && affiches === 0 ? colonnes.cloture.length : 0
  let titre = 'Tous les chantiers'
  // Verdict 1 (G3) — le titre garde la largeur du titre plein (`data-gabarit`) : les
  // pastilles ne bougent pas quand un filtre s'active.
  const plein = Number.isInteger(enCours) ? `${pluriel(enCours)} en cours` : titre
  if (attente) titre = 'Chargement…'
  else if (Number.isInteger(enCours)) titre = clos ? `${clos} trouvé${clos > 1 ? 's' : ''} (clôturé${clos > 1 ? 's' : ''})` : actif ? `${affiches} affiché${affiches > 1 ? 's' : ''} sur ${enCours}` : plein
  // lot 2 (G1) — « Tous » retire TOUT : le filtre de la vue et, via la page,
  // « Mes chantiers » et la recherche. Il n'est pressé que si rien ne restreint.
  const choisir = (cle) => { setFiltre(cle); if (cle === 'tous') onTous?.() }
  const presse = (cle) => filtre === cle && (cle !== 'tous' || !restreint)
  return (
    <div className="cte-ecran">
      <div className="cte-rangee">
        <h1 className="cte-titre" data-gabarit={plein}>{titre}</h1>
        <div role="group" aria-label="Filtrer les chantiers" className="cte-filtres">
          {FILTRES.map(({ cle, libelle, forme }) => (
            <button key={cle} type="button" className="cte-pilule" aria-pressed={presse(cle)} onClick={() => choisir(cle)}>
              <Forme niveau={forme} taille={11} />{libelle}
              {Number.isInteger(comptes[cle]) && (
                <span className={`cte-pilule-n cte-pilule-n--${forme ?? 'tous'}`}>{comptes[cle]}</span>
              )}
            </button>
          ))}
          {onMine && <button type="button" className="cte-pilule" aria-pressed={!!mine} aria-busy={attente || undefined} onClick={onMine}>Mes chantiers</button>}
        </div>
        {onVue && (
          <div role="group" aria-label="Choisir la vue" className="cte-vues">
            {(synthese?.positions?.some(estSituee) ? [...VUES, VUE_CARTE] : VUES).map((choix) => {
              const { value, label, Icone } = choix
              return (
                <button key={value} type="button" aria-pressed={value === vue} onClick={() => onVue(value)}>
                  <Icone aria-hidden="true" />{label}
                </button>
              )
            })}
          </div>
        )}
      </div>
      {/* Verdict 1 (G3) — messages posés PAR-DESSUS le tableau (63-tous-les-chantiers.css) : il ne descend plus. */}
      <div className="cte-corps" aria-busy={attente || undefined}>
        {children({ colonnes, actif })}
        {aucun && !attente && (
          <p className="cte-vide cte-vide--filtre cte-vide--aucun" role="status">{aucun}</p>
        )}
        {!aucun && actif && !attente && affiches === 0 && !clos && (
          <p className="cte-vide cte-vide--filtre" role="status">
            Aucun chantier en cours ne correspond à ces filtres ou à cette recherche.{onTous ? ' « Tous » les retire.' : ''}
          </p>
        )}
        {bandeau}
      </div>
      <div className="cte-legende">
        <span className="cte-legende-texte">
          {aide}
        </span>
        {Object.entries(NIVEAUX).map(([niveau, mot]) => <span key={niveau}><Forme niveau={niveau} taille={11} />{mot}</span>)}
      </div>
    </div>
  )
}

export function VueParEtape({ items, synthese, onOpen, onChangeStatus, mine, onMine, onTous, onVue, onListeStatut, restreint = false, attente, aucun, sautDirecteur = false, filtre, onFiltre, enRoute = {} }) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const { dndProps, active, refusMsg, issue, fermerRefus } = useGlisser(items, onChangeStatus, sautDirecteur)
  const [clotureOuverte, setClotureOuverte] = useState(false)
  // Tour 3 — au téléphone, le tableau s'ouvre sur la première étape qui a des chantiers.
  const telephone = useEstTelephone()
  const boardRef = useRef(null)
  const amene = useRef(false)
  useEffect(() => {
    const board = boardRef.current
    if (!telephone || amene.current || !board || !items?.length) return
    amene.current = true
    const col = board.querySelector('.cte-col:not(.cte-col--sans-carte)')
    if (col) board.scrollLeft += col.getBoundingClientRect().left - board.getBoundingClientRect().left
  }, [telephone, items])
  const aide = (items ?? []).some((it) => it.peut_modifier !== false) && ( // ACHT1441 — même lecture que DraggableCard (ACHT1426)
    <span>
      Glisser une carte d&apos;une colonne à la suivante fait avancer le chantier ; si quelque chose manque, l&apos;écran dit quoi.
    </span>
  )
  return (
    <CadreTousLesChantiers vue="etape" items={items} synthese={synthese} mine={mine} onMine={onMine} filtre={filtre} onFiltre={onFiltre}
      onTous={onTous} onVue={onVue} restreint={restreint} attente={attente} aucun={aucun} bandeau={<BandeauRefus msg={refusMsg} issue={issue} onFermer={fermerRefus} />} aide={aide}>
      {({ colonnes, actif }) => {
        const comptes = actif ? comptesAffiches(colonnes, synthese?.par_etape) : null
        const remplies = INSTALLATION_STATUSES.filter((s) => colonnes[s].length > 0)
        return (<>
          {remplies.length > 0 && remplies.length < INSTALLATION_STATUSES.length && (
            <nav className="cte-saut" aria-label="Aller à une étape">
              <span>Chantiers dans :</span>
              {remplies.map((cle) => (
                <button key={cle} type="button" className="cte-lien" onClick={() => allerA(cle)}>
                  {`${statusLabel(cle)} · ${colonnes[cle].length}`}
                </button>
              ))}
            </nav>
          )}
          <DndContext {...dndProps}>
            <div className="cte-board" ref={boardRef}>
              {INSTALLATION_STATUSES.map((cle) => (
                <ColonneEtape key={cle} cle={cle} sautDirecteur={sautDirecteur} ligne={comptes ? comptes[cle] : synthese?.par_etape?.find((l) => l.cle === cle)}
                  replie={cle === 'cloture' && !clotureOuverte && !(actif && remplies.length === 1 && remplies[0] === 'cloture')} sansCarte={colonnes[cle].length === 0}
                  onBasculer={cle === 'cloture' ? () => setClotureOuverte((o) => !o) : undefined}
                  vide={cle === 'cloture' && colonnes[cle].length === 0 ? (
                    // Fin de lot L5 — Clôturé déplié sans carte chargée : jamais muet.
                    <p className="cte-vide">
                      Aucun chantier clôturé chargé dans ce tableau.
                      {onListeStatut && (
                        <button type="button" className="cte-lien" onClick={() => onListeStatut('cloture')}>
                          Ouvrir la liste des chantiers clôturés
                        </button>
                      )}
                    </p>
                  ) : null}>
                  {attente && !items?.length && cle !== 'cloture' && <span className="cte-squelette" aria-hidden="true" />}
                  {colonnes[cle].map((inst) => <CarteGlissable key={inst.id} inst={inst} onOpen={onOpen} vers={enRoute[inst.id]} />)}
                </ColonneEtape>
              ))}
            </div>
            <DragOverlay dropAnimation={prefersReducedMotion ? DROP_ANIMATION_REDUCED : DROP_ANIMATION}>
              {active ? <div className="cte-ouvrir cte-ouvrir--glisse"><CarteEtape inst={active} /></div> : null}
            </DragOverlay>
          </DndContext>
        </>)
      }}
    </CadreTousLesChantiers>
  )
}
