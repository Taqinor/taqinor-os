import {
  useMemo, useState, useEffect, useCallback, Fragment,
} from 'react'
import texteDuSuivi from './texteDuSuivi'
import { ChevronDown, ChevronRight, Megaphone, Paperclip, Pin, PinOff } from 'lucide-react'
import { Button } from '../../../ui'
import crmApi from '../../../api/crmApi'
import NoteComposer from './NoteComposer'
import {
  TIMELINE_FILTERS, matchesTimelineFilter, compterFiltre, libelleAutomatiques,
  canalDeEntree, dateEnColonne, horodatage,
} from './timelineFiltres'
import RondCanal from './RondCanal'
import { OUTCOME_LABELS, parseMarketingTouch } from '../../../components/ChatterTimeline'
import useCanaux from '../useCanaux'
import { CANAL_LABELS } from '../stages'
import NonCharge from './NonCharge'
import { DROITE_A_GAUCHE, nombresIsoles } from './nombresIsoles'
import JournalRelance from './sections/JournalRelance'
import { formatDate } from '../../../lib/format'
import { jourTitre } from '../relances/datesSuivi'
import { toastError, errorMessageFrom } from '../../../lib/toast'
import useDroitMetier from '../../sav/useDroitMetier' // ADRG121 — code fin, sinon palier
import { useEpingle, useFuseau } from './filHooks'

// LW20 — Onglet Historique : le chatter devient le fil unique — en-tête
// multi-touch (points-contact/), quatre filtres (L5F-222), note épinglée (backend
// LW28), composer
// (note + pièce jointe + CallLogPopover) porté tel quel — SAUF que l'état du
// composer vient du MOTEUR (`props.composer`, jamais un `useState` local) :
// une note tapée sur un lead ne peut plus structurellement fuiter sur un
// autre (blueprint D2, recon 05 P1#4).

// Historique du lead — le filtre n'est plus retenu d'un lead à l'autre ni d'une session à l'autre (il cachait les
// notes du client sous « Appels » choisi sur une autre fiche) : un lead s'ouvre TOUJOURS sur « Échanges » ; le
// choix tient tant que CE lead reste ouvert.

const LIBELLES_DEVIS = {
  devis_sent: 'Devis envoyé',
  devis_opened: 'Proposition ouverte',
  devis_signed: 'Devis signé',
  devis_refused: 'Devis refusé',
  devis_engagement: 'Engagement proposition',
}

// Le même texte posé au milieu d'un titre français : isolé, avec son propre sens.
const dansLaLigne = (texte) => (DROITE_A_GAUCHE.test(texte ?? '') ? <bdi>{nombresIsoles(texte)}</bdi> : texte)

function PieceJointe({ a }) {
  if (!a.attachment_url) return null
  return (
    <a href={a.attachment_url} target="_blank" rel="noopener noreferrer" className="lw-fil__piece">
      <Paperclip size={14} strokeWidth={1.8} aria-hidden="true" /> {a.attachment_filename || 'Pièce jointe'}
    </a>
  )
}

// Titre et détail d'une entrée. `note` : le titre est le texte d'une note (bulle).
// L5F-216 — le journal sert des dates « 2026-12-28 » : la fiche les écrit en clair.
const datesEnClair = (valeur) => (typeof valeur === 'string'
  ? valeur.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (jour) => jourTitre(jour))
  : valeur)

function lireEntree(entree) {
  // Les phrases du serveur se lisent avec les mots de l'écran (« suivi », « étape ») ; une note tapée reste telle quelle.
  const a = { ...entree, body: texteDuSuivi(entree.body) }
  const resultat = OUTCOME_LABELS[a.outcome]
  const avec = (mot) => (a.body ? <>{mot} : {dansLaLigne(a.body)}</> : mot)
  switch (a.kind) {
    case 'note':
      if (parseMarketingTouch(a.body)) {
        return {
          titre: <><Megaphone size={14} strokeWidth={1.8} aria-hidden="true" /> <strong>Marketing&nbsp;:</strong> {a.body}</>,
        }
      }
      return { titre: nombresIsoles(a.body), note: true, detail: ['Note'] }
    case 'appel': {
      const canal = canalDeEntree(a)
      const mot = { 'appel-repondu': 'Appel répondu', 'appel-sans-reponse': 'Appel sans réponse' }[canal] ?? 'Appel'
      return { titre: avec(mot), detail: ['joint', 'non_joint'].includes(a.outcome) ? [] : [resultat] }
    }
    case 'whatsapp': return { titre: dansLaLigne(a.body) || 'Message WhatsApp', detail: ['WhatsApp', resultat] }
    case 'email': return { titre: avec('E-mail'), detail: [resultat] }
    case 'creation': return { titre: a.body || 'Lead créé' }
    case 'modification':
      return { titre: <>{a.field_label}&nbsp;: {datesEnClair(a.old_value)} → <strong>{datesEnClair(a.new_value)}</strong></> }
    default:
      if (LIBELLES_DEVIS[a.kind]) return { titre: LIBELLES_DEVIS[a.kind], detail: [a.body] }
      return { titre: a.body || 'Autre événement' }
  }
}

function BoutonEpingle({ a, onTogglePin }) {
  return (
    <button
      type="button"
      className="lw-fil__epingler"
      onClick={() => onTogglePin(a)}
      aria-label={a.pinned ? 'Désépingler cette note' : 'Épingler cette note'}
      title={a.pinned ? 'Désépingler' : 'Épingler en tête'}
    >
      {a.pinned
        ? <PinOff size={14} strokeWidth={1.8} aria-hidden="true" />
        : <Pin size={14} strokeWidth={1.8} aria-hidden="true" />}
    </button>
  )
}

// L5F-223 — ce qui est épinglé est nommé pour ce que c'est : un appel ne passe jamais pour une note.
const NOMS_EPINGLE = { note: 'Note épinglée', appel: 'Appel épinglé' }

// La note épinglée (ou toute entrée épinglée), sinon la dernière note écrite par une personne : en haut du fil, hors
// du défilement. `entrees` est triée de la plus récente à la plus ancienne.
export function EnHaut({ entrees, fuseau, onTogglePin }) {
  const epinglees = entrees.filter((a) => a.pinned)
  // La note épinglée, sinon la dernière note : un appel ou un message épinglé ne prend pas la place de la note.
  const noteEpinglee = epinglees.some((a) => matchesTimelineFilter(a, 'notes'))
  const derniere = noteEpinglee ? null : entrees.find((a) => !a.pinned && matchesTimelineFilter(a, 'notes') && a.body)
  const montrees = derniere ? [...epinglees, derniere] : epinglees
  if (montrees.length === 0) return null
  return (
    <div className="lw-fil__epingles">
      {montrees.map((a) => {
        const nom = a.pinned ? NOMS_EPINGLE[a.kind] ?? 'Entrée épinglée' : 'Dernière note'
        return (
          <div className="lw-fil__epingle" key={a.id}>
            <Pin size={14} strokeWidth={1.8} aria-hidden="true" />
            <div>
              <strong>{nom} · {dateEnColonne(a.created_at, fuseau).court}</strong>
              <div className="lw-fil__texte" dir="auto">
                {nombresIsoles(texteDuSuivi(a.body)) || a.attachment_filename || lireEntree(a).titre}
              </div>
            </div>
            {a.pinned && <BoutonEpingle a={a} onTogglePin={onTogglePin} />}
          </div>
        )
      })}
    </div>
  )
}

function Entree({ a, date, onTogglePin }) {
  const { titre, note, detail = [] } = lireEntree(a)
  const morceaux = (a.pinned ? [`${NOMS_EPINGLE[a.kind] ?? 'Entrée épinglée'} en haut du fil`] : detail).filter(Boolean)
  // Les jalons de devis ne s'épinglent pas (id textuel, hors du journal).
  const epinglable = onTogglePin && !String(a.kind).startsWith('devis_')
  return (
    <div className={`lw-fil__ev lw-fil__ev--${a.kind}`}>
      <div className="lw-fil__date" title={date.titre}>
        <span>{date.jour}</span>
        <span>{date.heure}</span>
      </div>
      <RondCanal canal={canalDeEntree(a)} />
      <div className="lw-fil__corps">
        <div
          className={`lw-fil__titre${note ? ' lw-fil__dit lw-fil__texte' : ''}`}
          dir={note ? 'auto' : undefined}
        >
          {titre}
        </div>
        <div className="lw-fil__detail">
          {morceaux.map((m) => <Fragment key={m}>{m} · </Fragment>)}
          {a.user_nom ? <>par <bdi>{a.user_nom}</bdi></> : 'automatique'}
          {a.bulk && <span className="lw-fil__masse">en masse</span>}
          <PieceJointe a={a} />
        </div>
      </div>
      {epinglable && <BoutonEpingle a={a} onTogglePin={onTogglePin} />}
    </div>
  )
}

export default function TimelineTab({
  state, historique, historiqueNonLu, refreshHistorique, composer, setComposer, resetComposer, onAction,
  sansEnHaut = false,
}) {
  const leadId = state.leadId
  const peutNoter = useDroitMetier('crm_modifier') // ADRG121 — POST noter exige IsResponsableOrAdmin

  // LW30 — `chatter_recent` (embarqué sur le GET du lead) alimente le PREMIER
  // rendu sans attendre le round-trip `/historique/` ; dès que `historique`
  // (rafraîchi par le shell au montage, et par nos propres actions) a des
  // entrées, il devient la source (plus complet — jusqu'à N entrées, pas
  // limité à 50, et déjà rafraîchi après une action locale).
  const chatterRecent = state.server?.chatter_recent

  // CRX37 — jalons du cycle de vie des devis (envoyé / ouvert / signé /
  // refusé). Le fil les dessine avec les échanges ; leur SOURCE est
  // `crm.selectors.lead_jalons_devis`, adossé au sélecteur cross-app
  // `ventes.selectors.devis_events_for_lead`. GET paresseux (une fois par
  // lead) ; une erreur ne lève pas de toast, elle se lit sur place (« Non
  // chargé »), comme pour les points de contact plus bas.
  // Ce qui a été lu ou raté pour CE lead ('lu' / 'rate') ; une relecture ratée après un succès ne signale rien.
  const [lectures, setLectures] = useState({ pour: leadId })
  const noter = useCallback((pour, cle, issue) => setLectures((prev) => {
    const base = prev.pour === pour ? prev : { pour }
    return base[cle] === 'lu' ? base : { ...base, [cle]: issue }
  }), [])
  const [essai, setEssai] = useState(0)
  const [jalonsDevis, setJalonsDevis] = useState([])
  const [jalonsPour, setJalonsPour] = useState(leadId)
  if (jalonsPour !== leadId) {
    setJalonsPour(leadId)
    setJalonsDevis([])
  }
  // Relus aussi quand l'historique relu (useHistoriqueLead) a CHANGÉ : un devis ouvert/signé par le client apparaît
  // sans recharger la page (aucun sondage de plus).
  // Le passage de l'historique vide à sa première lecture fraîche n'est pas un changement (une seule lecture à l'ouverture).
  const signatureBrute = `${historique?.length ?? 0}:${historique?.[0]?.id ?? ''}`
  const [premiere, setPremiere] = useState({ leadId, sig: null })
  if (premiere.leadId !== leadId) setPremiere({ leadId, sig: null })
  else if (premiere.sig === null && signatureBrute !== '0:') setPremiere({ leadId, sig: signatureBrute })
  const signatureHistorique = premiere.sig === null || signatureBrute === premiere.sig ? 'ouverture' : signatureBrute
  useEffect(() => {
    if (!leadId) return undefined
    let annule = false
    crmApi.getLeadJalonsDevis(leadId)
      .then((r) => {
        if (annule) return
        const recus = r?.data?.results
        setJalonsDevis(Array.isArray(recus) ? recus : [])
        noter(leadId, 'jalons', 'lu')
      })
      .catch(() => { if (!annule) noter(leadId, 'jalons', 'rate') })
    return () => { annule = true }
  }, [leadId, signatureHistorique, essai, noter])

  const chatter = useMemo(
    () => ((historique && historique.length > 0) ? historique : (chatterRecent ?? [])),
    [historique, chatterRecent],
  )
  // Fusion + retri chronologique. Les jalons portent un `id` TEXTUEL
  // (« devis-42-sent ») : aucune collision avec les `id` numériques du
  // chatter. Une note épinglée (le serveur la sert en premier) garde SA date.
  const entries = useMemo(
    () => [...chatter, ...jalonsDevis].sort((a, b) => horodatage(b.created_at) - horodatage(a.created_at)),
    [chatter, jalonsDevis],
  )
  const fuseau = useFuseau()

  const [choix, setChoix] = useState({ leadId, filtre: 'echanges', ouvert: false })
  const filter = choix.leadId === leadId ? choix.filtre : 'echanges'
  const autoOuvert = choix.leadId === leadId && choix.ouvert
  const changeFilter = useCallback((key) => setChoix({ leadId, filtre: key, ouvert: false }), [leadId])
  const basculerAuto = () => setChoix({ leadId, filtre: filter, ouvert: !autoOuvert })
  const filtered = entries.filter((a) => matchesTimelineFilter(a, filter))
  // « Échanges » ne cache pas l'automatique : il le regroupe. Rien n'est donc « masqué » sous cette puce.
  const autos = filter === 'echanges' ? entries.filter((a) => !filtered.includes(a)) : []
  const masques = entries.length - filtered.length - autos.length

  // FG204 — en-tête « 1er contact / dernier contact / N touches ». GET
  // paresseux (une fois par lead), silencieux si vide ; une erreur se lit sur
  // place (jamais de toast pour un enrichissement passif).
  const [touch, setTouch] = useState(null)
  // Reset pendant le rendu (jamais de setState synchrone en effet — lint v7),
  // le GET paresseux reste en effet avec garde d'annulation.
  const [touchFor, setTouchFor] = useState(leadId)
  if (touchFor !== leadId) {
    setTouchFor(leadId)
    setTouch(null)
  }
  useEffect(() => {
    if (!leadId) return undefined
    let cancelled = false
    crmApi.getLeadPointsContact(leadId)
      .then((r) => {
        if (cancelled) return
        setTouch(r.data)
        noter(leadId, 'contacts', 'lu')
      })
      .catch(() => { if (!cancelled) noter(leadId, 'contacts', 'rate') })
    return () => { cancelled = true }
  }, [leadId, essai, noter])

  // PACT104 — la collection racine `/crm/points-contact/` (créer un point de
  // contact) n'avait aucun appelant : la lecture agrégée ci-dessus était
  // câblée, l'écriture manquait. Un point ajouté ici recharge IMMÉDIATEMENT
  // le résumé multi-touch déjà affiché ci-dessus — jamais un second calcul
  // d'attribution côté client.
  const [pcOpen, setPcOpen] = useState(false)
  const [pcForm, setPcForm] = useState({ canal: 'site_web', source: '', detail: '' })
  // L5F-210 — la liste vient des Paramètres ; le journal n'ENREGISTRE que les canaux du modèle
  // (`PointContact.canal`, mêmes clés que CANAL_LABELS) : un canal ajouté se lit, il ne se choisit pas.
  const { proposables: canaux = [], labels: libellesCanaux = {} } = useCanaux()
  const acceptes = canaux.filter((c) => c.value in CANAL_LABELS)
  const canalChoisi = acceptes.length === 0 || acceptes.some((c) => c.value === pcForm.canal)
    ? pcForm.canal : acceptes[0].value
  const [pcSaving, setPcSaving] = useState(false)

  const ajouterPointContact = (event) => {
    event.preventDefault()
    if (!leadId) return
    setPcSaving(true)
    crmApi.createPointContact({
      lead: leadId, canal: canalChoisi, source: pcForm.source, detail: pcForm.detail,
    })
      .then(() => crmApi.getLeadPointsContact(leadId))
      .then((r) => {
        setTouch(r.data)
        setPcForm({ canal: 'site_web', source: '', detail: '' })
        setPcOpen(false)
      })
      .catch((err) => toastError(errorMessageFrom(
        err, "Le point de contact n'a pas pu être enregistré — réessayez.")))
      .finally(() => setPcSaving(false))
  }

  // Le journal du plan de relance (causes de chaque ligne) : fermé, lu à la demande.
  const [journalDe, setJournalDe] = useState(null)
  const journalOuvert = journalDe === leadId && leadId != null

  const togglePin = useEpingle(leadId, refreshHistorique)

  const rate = (cle) => lectures.pour === leadId && lectures[cle] === 'rate'
  const nonLus = [
    historiqueNonLu && 'journal',
    rate('jalons') && 'jalons des devis',
    rate('contacts') && 'points de contact',
  ].filter(Boolean)
  const toutRelire = () => {
    refreshHistorique?.()
    setEssai((n) => n + 1)
  }
  // Rien à montrer ET le fil n'a pas été lu en entier : jamais « Aucune activité ».
  const videNonLu = entries.length === 0 && (historiqueNonLu || rate('jalons'))
  // L5F-287 — un fil sans entrée n'est « vide » qu'une fois LU : la lecture de la fiche (`chatter_recent`) et les
  // jalons sont arrivés. Avant, on écrit « Chargement du journal… » et aucune puce n'annonce de nombre.
  const [ficheLue, setFicheLue] = useState(null)
  if (Array.isArray(chatterRecent) && ficheLue !== leadId) setFicheLue(leadId)
  const enAttente = Boolean(leadId) && entries.length === 0 && !videNonLu
    && !(ficheLue === leadId && lectures.pour === leadId && lectures.jalons === 'lu')

  // Le mois est redit dès qu'on remonte sur un mois passé : la colonne ne porte que le jour.
  const ceMois = dateEnColonne(new Date().toISOString(), fuseau).mois
  const lignes = (liste, depart = ceMois) => {
    let precedent = depart
    const rendu = []
    let groupeRendu = false
    for (const a of liste) {
      const date = dateEnColonne(a.created_at, fuseau)
      // Le groupe tient la place de l'événement automatique le plus récent.
      if (!groupeRendu && autos.length > 0 && depart === ceMois && horodatage(autos[0].created_at) >= horodatage(a.created_at)) {
        rendu.push(<Fragment key="auto">{groupeAuto(precedent)}</Fragment>)
        groupeRendu = true
      }
      const nouveau = date.mois && date.mois !== precedent
      precedent = date.mois || precedent
      rendu.push(
        <Fragment key={a.id}>
          {nouveau && <div className="lw-fil__mois">{date.moisEcrit}</div>}
          <Entree a={a} date={date} onTogglePin={togglePin} />
        </Fragment>,
      )
    }
    if (!groupeRendu && autos.length > 0 && depart === ceMois) {
      rendu.push(<Fragment key="auto">{groupeAuto(precedent)}</Fragment>)
    }
    return rendu
  }

  const groupeAuto = (mois) => (
    <>
      <button type="button" className="lw-fil__auto" aria-expanded={autoOuvert} onClick={basculerAuto}>
        {autoOuvert
          ? <ChevronDown size={14} strokeWidth={1.8} aria-hidden="true" />
          : <ChevronRight size={14} strokeWidth={1.8} aria-hidden="true" />}
        <span>{libelleAutomatiques(autos)}</span>
      </button>
      {autoOuvert && autos.map((a) => {
        const date = dateEnColonne(a.created_at, fuseau)
        const autreMois = date.mois && date.mois !== mois
        return (
          <Fragment key={a.id}>
            {autreMois && <div className="lw-fil__mois">{date.moisEcrit}</div>}
            <Entree a={a} date={date} onTogglePin={togglePin} />
          </Fragment>
        )
      })}
    </>
  )

  return (
    <div className="lw-context-timeline lw-fil">
      <div className="lw-fil__tete">
        <h3>Le fil du lead</h3>
        <div className="lw-fil__puces" role="group" aria-label="Filtrer le fil">
          {TIMELINE_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              className="lw-fil__puce"
              aria-pressed={filter === f.key}
              onClick={() => changeFilter(f.key)}
            >
              {f.label}
              {f.compte && !videNonLu && !enAttente && <> <b>{compterFiltre(entries, f.key)}</b></>}
            </button>
          ))}
        </div>
      </div>
      {peutNoter && (
        <NoteComposer
          leadId={leadId}
          composer={composer}
          setComposer={setComposer}
          resetComposer={resetComposer}
          refreshHistorique={refreshHistorique}
          onAction={onAction}
        />
      )}

      {!sansEnHaut && <EnHaut entrees={entries} fuseau={fuseau} onTogglePin={togglePin} />}

      {/* Arrive après une lecture réseau : SOUS la zone de note, qui ne descend pas. */}
      {touch && touch.count > 0 && (
        <div className="lw-context-touch-summary">
          <span>1er contact&nbsp;: {formatDate(touch.timeline?.[0]?.date_contact)}</span>
          <span>
            Dernier contact&nbsp;:
            {' '}{formatDate(touch.timeline?.[touch.timeline.length - 1]?.date_contact)}
          </span>
          {/* Essai 6 — le détail tapé à l'ajout d'un point de contact se lit ici : chaque contact, avec son canal,
              sa source et son détail. Fermé à l'arrivée : la ligne garde sa hauteur. */}
          <details data-testid="points-contact-liste">
            <summary>{touch.count} contact{touch.count > 1 ? 's' : ''}</summary>
            <ul>
              {(touch.timeline ?? []).map((p) => (
                <li key={p.id}>
                  {[formatDate(p.date_contact), libellesCanaux[p.canal] ?? p.canal, p.source].filter(Boolean).join(' · ')}
                  {p.detail && <> — <span dir="auto">{p.detail}</span></>}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}

      {nonLus.length > 0 && <NonCharge quoi={nonLus.join(', ')} onReessayer={toutRelire} />}
      {/* La suite du fil défile seule ; « Ajouter un point de contact » la termine, jamais
          entre la note et le fil (L5F-220). */}
      <div className="lw-fil__suite">
        {!videNonLu && (filtered.length === 0 && autos.length === 0
          ? (
            <p className="gen-hint chatter-empty">
              {enAttente ? 'Chargement du journal…' : 'Aucune activité pour le moment.'}
            </p>
          )
          : lignes(filtered)
        )}
        {/* Fondateur 9 — une seule ligne discrète : le nombre d'entrées que le filtre cache (rien à 0). */}
        {masques > 0 && (
          <p className="gen-hint" data-testid="timeline-masques">
            {masques === 1 ? '1 élément masqué par le filtre' : `${masques} éléments masqués par le filtre`}
          </p>
        )}
        {leadId != null && (
          <div className="lw-context-journal">
            <Button
              type="button" variant="ghost" size="sm" aria-expanded={journalOuvert}
              onClick={() => setJournalDe(journalOuvert ? null : leadId)}
            >
              Journal du plan de relance
            </Button>
            {journalOuvert && <JournalRelance leadId={leadId} reloadToken={signatureHistorique} />}
          </div>
        )}
        <div className="lw-context-touch-add">
          <Button type="button" variant="ghost" size="sm" onClick={() => setPcOpen((o) => !o)}>
            {pcOpen ? 'Annuler' : 'Ajouter un point de contact'}
          </Button>
          {pcOpen && (
            <form onSubmit={ajouterPointContact} className="lw-context-touch-form">
              <select
                value={canalChoisi}
                onChange={(e) => setPcForm({ ...pcForm, canal: e.target.value })}
                aria-label="Canal du point de contact"
              >
                {canaux.map((c) => (
                  <option key={c.value} value={c.value} disabled={!(c.value in CANAL_LABELS)}>
                    {c.value in CANAL_LABELS ? c.label : `${c.label} (pas encore accepté par le journal)`}
                  </option>
                ))}
              </select>
              <input
                placeholder="Source (ex. campagne Meta)"
                value={pcForm.source}
                onChange={(e) => setPcForm({ ...pcForm, source: e.target.value })}
                aria-label="Source du point de contact"
              />
              <input
                placeholder="Détail"
                value={pcForm.detail}
                onChange={(e) => setPcForm({ ...pcForm, detail: e.target.value })}
                aria-label="Détail du point de contact"
              />
              <Button type="submit" disabled={pcSaving}>
                {pcSaving ? 'Enregistrement…' : 'Enregistrer'}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
