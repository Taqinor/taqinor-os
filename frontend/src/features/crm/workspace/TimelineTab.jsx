import { useMemo, useState, useEffect, useCallback } from 'react'
import { Button } from '../../../ui'
import api from '../../../api/axios'
import crmApi from '../../../api/crmApi'
import NoteComposer from './NoteComposer'
import { TIMELINE_FILTERS, matchesTimelineFilter } from './timelineFiltres'
import ChatterTimeline from '../../../components/ChatterTimeline'
import NonCharge from './NonCharge'
import { formatDate } from '../../../lib/format'
import { toastError, errorMessageFrom } from '../../../lib/toast'
import useDroitMetier from '../../sav/useDroitMetier' // ADRG121 — code fin, sinon palier

// LW20 — Onglet Historique : le chatter devient le fil unique — en-tête
// multi-touch (points-contact/), filtre par type persisté, notes épinglées en
// tête (backend LW28) via `ChatterTimeline`'s `pinned`/`onTogglePin`, composer
// (note + pièce jointe + CallLogPopover) porté tel quel — SAUF que l'état du
// composer vient du MOTEUR (`props.composer`, jamais un `useState` local) :
// une note tapée sur un lead ne peut plus structurellement fuiter sur un
// autre (blueprint D2, recon 05 P1#4).

// Historique du lead — le filtre n'est plus retenu d'un lead à l'autre ni d'une session à l'autre (il cachait les
// notes du client sous « Devis » / « Appels » choisi sur une autre fiche) : un lead s'ouvre TOUJOURS sur « Tous » ; le
// choix tient tant que CE lead reste ouvert.

// PACT104 — vocabulaire STRICTEMENT réutilisé de `Lead.Canal` (aucun nouveau
// jeu de valeurs inventé — même contrat que le serveur, `models.py:282`).
const CANAL_OPTIONS = [
  ['meta_ads', 'Publicité Meta'],
  ['whatsapp_ctwa', 'WhatsApp/CTWA'],
  ['site_web', 'Site web'],
  ['google_ads', 'Google Ads'],
  ['reference', 'Référence'],
  ['telephone', 'Téléphone'],
  ['walk_in', 'Visite/Walk-in'],
  ['autre', 'Autre'],
]

export default function TimelineTab({
  state, historique, historiqueNonLu, refreshHistorique, composer, setComposer, resetComposer, onAction,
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
  // refusé). `ChatterTimeline` sait rendre ces quatre `kind` depuis QX32 et le
  // filtre « Devis » ci-dessus les attend — il ne manquait que la SOURCE :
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
  // chatter. Les notes épinglées (LW28) restent en tête, comme les sert le
  // backend — un jalon n'est jamais épinglé.
  const entries = useMemo(() => {
    if (jalonsDevis.length === 0) return chatter
    const horodatage = (a) => a?.created_at || ''
    return [...chatter, ...jalonsDevis].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
      return horodatage(b).localeCompare(horodatage(a))
    })
  }, [chatter, jalonsDevis])

  const [choix, setChoix] = useState({ leadId, filtre: 'tous' })
  const filter = choix.leadId === leadId ? choix.filtre : 'tous'
  const changeFilter = useCallback((key) => setChoix({ leadId, filtre: key }), [leadId])
  const filtered = entries.filter((a) => matchesTimelineFilter(a.kind, filter, a.body))
  const masques = entries.length - filtered.length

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
  const [pcSaving, setPcSaving] = useState(false)

  const ajouterPointContact = useCallback((event) => {
    event.preventDefault()
    if (!leadId) return
    setPcSaving(true)
    crmApi.createPointContact({
      lead: leadId, canal: pcForm.canal, source: pcForm.source, detail: pcForm.detail,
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
  }, [leadId, pcForm])

  // ── Épingler / désépingler (backend LW28) ────────────────────────────────
  const togglePin = useCallback((item) => {
    if (!leadId) return
    const path = item.pinned ? 'desepingler' : 'epingler'
    api.post(`/crm/leads/${leadId}/activites/${item.id}/${path}/`)
      .then(() => refreshHistorique?.())
      .catch((err) => toastError(errorMessageFrom(err, "L'action n'a pas pu être effectuée — réessayez.")))
  }, [leadId, refreshHistorique])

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

  return (
    <div className="lw-context-timeline">
      <div className="lw-context-touch-add">
        <Button type="button" variant="ghost" size="sm" onClick={() => setPcOpen((o) => !o)}>
          {pcOpen ? 'Annuler' : 'Ajouter un point de contact'}
        </Button>
        {pcOpen && (
          <form onSubmit={ajouterPointContact} className="lw-context-touch-form">
            <select
              value={pcForm.canal}
              onChange={(e) => setPcForm({ ...pcForm, canal: e.target.value })}
              aria-label="Canal du point de contact"
            >
              {CANAL_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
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

      <div className="lw-context-filter" role="group" aria-label="Filtrer l'historique">
        {TIMELINE_FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            className={`lw-context-filter-chip${filter === f.key ? ' is-active' : ''}`}
            aria-pressed={filter === f.key}
            onClick={() => changeFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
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

      {/* Arrive après une lecture réseau : SOUS la zone de note, qui ne descend pas. */}
      {touch && touch.count > 0 && (
        <div className="lw-context-touch-summary">
          <span>1er contact&nbsp;: {formatDate(touch.timeline?.[0]?.date_contact)}</span>
          <span>
            Dernier contact&nbsp;:
            {' '}{formatDate(touch.timeline?.[touch.timeline.length - 1]?.date_contact)}
          </span>
          <span>{touch.count} touche{touch.count > 1 ? 's' : ''}</span>
        </div>
      )}

      {nonLus.length > 0 && <NonCharge quoi={nonLus.join(', ')} onReessayer={toutRelire} />}
      {!videNonLu && (
        <ChatterTimeline
          entries={filtered}
          pinned
          onTogglePin={togglePin}
        />
      )}
      {/* Fondateur 9 — une seule ligne discrète : le nombre d'entrées que le filtre cache (rien à 0). */}
      {masques > 0 && (
        <p className="gen-hint" data-testid="timeline-masques">
          {masques === 1 ? '1 élément masqué par le filtre' : `${masques} éléments masqués par le filtre`}
        </p>
      )}
    </div>
  )
}
