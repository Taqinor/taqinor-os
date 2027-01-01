import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Badge, badgeVariants, Button, IconButton, StatusPill,
  Avatar, AvatarFallback, DatePicker, FieldSavedPulse,
  Popover, PopoverTrigger, PopoverContent,
  Dialog, DialogContent, DialogTitle,
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator,
} from '../../../ui'
import { initials } from '../../../ui/Avatar'
import { normalizePhoneE164, formatDate, formatNumber } from '../../../lib/format'
import { buildWaUrl } from '../../../lib/contactLinks'
import { signalerWhatsAppExemple } from '../../onboarding/priseEnMain/priseEnMainApi'
import useWhatsAppExemple from '../../onboarding/priseEnMain/useWhatsAppExemple'
import { useCarteDoree } from '../../onboarding/priseEnMain/commun'
import { useConfirmDialog, toast } from '../../../ui/confirm'
import { useDuplicateCheck } from '../../../hooks/useDuplicateCheck'
import { useIsAdminOrResponsable } from '../../../hooks/useHasPermission'
import crmApi from '../../../api/crmApi'
import { EVENEMENT_OUVRIR } from '../../ia/copilotMessages'
// CALX47 — la porte du module Calepinage, ouverte depuis la fiche du lead.
import calepinageApi from '../../../api/calepinageApi'
import AssigneePicker from '../../../components/AssigneePicker'
import useDroitMetier from '../../sav/useDroitMetier' // code fin, sinon palier (HasPermissionOrLegacy)
import ScoreBadge from '../ScoreBadge'
import StageControl from './StageControl'
// QJR654 — libellés de statut devis : la table unique de devisStatuts.js.
import { STATUT_DEVIS_LABELS as STATUT_DEVIS } from '../../ventes/devisStatuts'
import { CANAL_LABELS, RAISON_WHATSAPP_OPPOSE, latestDevisTotal, devisRetenu, formatMAD } from '../stages'
import { getField, leadOppose } from './draftCore'
import { releveEauRequis } from './missingFields'
import BadgeParcage from './BadgeParcage'
import RecontactFroid from './RecontactFroid'
import CinClientLie from './CinClientLie'
import { plusRecentContact } from '../contactReel'
import { catalogueCiBloque, raisonCatalogueCi } from './devisTabLogique'
// CAD152 — le panneau d'appel guidé : « Appeler » l'ouvre AVANT de composer.
import PanneauScriptAppel from '../relances/PanneauScriptAppel'
// SUIVI-BLOCAGE (30/09/2026) — la fenêtre « Appeler » montre la LIGNE de la
// prochaine touche (script, questions, puis l'issue et ses boutons), la même
// que la frise du « Suivi commercial » : avant, elle n'avait AUCUN moyen de
// saisir l'issue de l'appel.
import CadenceFrise from './sections/CadenceFrise'

// LW15 — Date locale « YYYY-MM-DD » depuis l'objet Date du DatePicker (jamais
// via toISOString → pas de décalage UTC, cf. classe de bug LW5).
function toIsoLocal(d) {
  if (!d) return ''
  const dt = d instanceof Date ? d : new Date(d)
  if (Number.isNaN(dt.getTime())) return ''
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const j = String(dt.getDate()).padStart(2, '0')
  return `${dt.getFullYear()}-${m}-${j}`
}

// LWC2 — « Dernier échange » : les seules touches HUMAINES du chatter (une
// modification de champ ou une création automatique n'est pas un échange).
// Vocabulaire de `kind` identique à `TimelineTab.matchesTimelineFilter`.
const ECHANGE_KINDS = new Set(['note', 'appel', 'whatsapp', 'email'])

// AGR417 — libellés des segments (`crm.Lead.TypeInstallation`) dans les
// bandeaux « incohérence » et « segment probable ».
const SEGMENT_LABELS = {
  residentiel: 'Résidentiel', commercial: 'Commercial',
  industriel: 'Industriel', agricole: 'Agricole',
}

// QJR590 — libellés des champs d'identité de `client_ecart`.
const ECART_LABELS = {
  nom: 'nom', prenom: 'prénom', email: 'e-mail', telephone: 'téléphone', adresse: 'adresse',
  // Client société (identité d'entreprise, et fiche à passer en entreprise).
  type_client: 'passage en entreprise', contact_nom: 'contact', contact_fonction: 'fonction',
  ice: 'ICE', rc: 'RC', if_fiscal: 'IF', adresse_siege: 'adresse du siège',
  tva_recuperable: 'TVA récupérable',
}

// Rail identité (zone gauche, 288px) : tout ce qu'on regarde AVANT d'appeler.
// Bannières intelligentes (LW18) · identité + contact cliquable (LW14) · étape
// (LW16 StageControl) · score expliqué (LW17) · triade responsable/prochaine
// action/relance (LW15) · chips de préparation QX28 (LW14) · pile d'actions
// (LW14).
//
// Contrat de props (blueprint D4 / lane 1) : { state, onAction, users,
// archiveBusy }. Lecture des champs via getField (brouillon-sur-serveur) ; les
// richesses serveur brutes (devis_auto, roof_point, client, score_reasons,
// next_activity, stage_since_days…) sur state.server. TOUTES les sorties/
// mutations passent par onAction (routé leaveGuard par le shell) — jamais de
// navigation/patch direct ici. Les liens tel:/wa.me et l'ouverture de la fiche
// client (nouvel onglet) n'altèrent pas le lead → hors garde de sortie.
// CAD152 — seule exception documentée : le panneau d'appel guidé écrit une
// réponse par le chemin de la fiche (PATCH, erreur sous le champ) puis
// demande `onAction('refresh')`, pour que le brouillon relise le serveur.
//
// Extensions onAction que le shell doit câbler (au-delà du contrat existant) :
//   'set-field' { key, value } → setField(key, value)  (responsable, relance)
//   'change-stage' key         → draft.changeStage(key) (StageControl)

// AIC34 — ouvre le Copilote avec le lead courant (aucun appel réseau ici : le
// panneau reçoit l'événement et envoie la question avec son contexte, AIC9).
function demanderALAssistant(leadId) {
  window.dispatchEvent(new CustomEvent(EVENEMENT_OUVRIR, {
    detail: {
      ecran: window.location.pathname,
      lead_id: leadId,
      question: 'Résume-moi ce lead avant mon appel',
      envoyer: true,
    },
  }))
}

export default function IdentityRail({ state, onAction, onFusion, users = [], archiveBusy = false }) {
  const server = state.server || {}

  // ── Triade (LW15) : responsable · prochaine action · relance ────────────────
  // La relance pulse (FieldSavedPulse) au succès de sauvegarde qui suit une
  // édition faite depuis le rail. saveState hoisté (scalaire) pour la dep.
  const saveState = state.saveState
  const [relancePulse, setRelancePulse] = useState(0)
  const relancePendingRef = useRef(false)
  useEffect(() => {
    if (saveState === 'saved' && relancePendingRef.current) {
      relancePendingRef.current = false
      setRelancePulse((n) => n + 1)
    }
  }, [saveState])
  const owner = getField(state, 'owner')
  const relance = getField(state, 'relance_date')
  const nextActivity = server.next_activity
  const onRelanceChange = (d) => {
    relancePendingRef.current = true
    onAction('set-field', { key: 'relance_date', value: toIsoLocal(d) })
  }

  // ── Identité ───────────────────────────────────────────────────────────────
  const prenom = getField(state, 'prenom') || ''
  const nom = `${getField(state, 'nom') || ''} ${prenom}`.trim() || 'Lead'
  const societe = getField(state, 'societe')
  const ville = getField(state, 'ville')
  const sub = [societe, ville].filter(Boolean).join(' · ')
  const archived = !!server.is_archived
  // PEM21 (A-14) — fiche d'exemple : les gestes d'une vraie fiche ne s'offrent pas.
  const exemple = !!server.exemple

  // ── Score + raisons (LW17) ──────────────────────────────────────────────────
  const hasScore = server.score != null || server.score_label != null
  const scoreReasons = Array.isArray(server.score_reasons) ? server.score_reasons : []

  // ── Bannières intelligentes (LW18) : doublons · client_match · carte collée ──
  const leadId = server.id ?? null
  const { confirm } = useConfirmDialog()
  const [dups, setDups] = useState([])
  const [clientMatch, setClientMatch] = useState([])
  const [dupOpen, setDupOpen] = useState(false)
  useEffect(() => {
    if (!leadId) return undefined
    // LW43 — garde d'identité (patron `cancelled` LeadDetailPage.jsx) : une
    // réponse lente pour le lead A arrivant après la navigation vers B ne
    // peint plus les bannières doublons/client_match du lead B.
    let cancelled = false
    // GET paresseux, silencieux sur 404/vide (jamais de bruit).
    crmApi.getLeadDuplicates(leadId)
      .then((r) => { if (!cancelled) setDups(Array.isArray(r.data) ? r.data : []) })
      .catch(() => { if (!cancelled) setDups([]) })
    crmApi.getLeadClientMatch(leadId)
      .then((r) => { if (!cancelled) setClientMatch(Array.isArray(r.data) ? r.data : []) })
      .catch(() => { if (!cancelled) setClientMatch([]) })
    return () => { cancelled = true }
  }, [leadId])
  // VX239 — doublons EN DIRECT (téléphone/email tapés), fusionnés aux probables.
  const liveDups = useDuplicateCheck(
    getField(state, 'telephone'), getField(state, 'email'),
    { exclude: leadId ?? undefined },
  )
  const allDups = useMemo(() => {
    const map = new Map()
    for (const d of [...dups, ...liveDups]) {
      if (d && d.id != null && d.id !== leadId) map.set(d.id, d)
    }
    return [...map.values()]
  }, [dups, liveDups, leadId])
  // « Identité forte » (backend `match_fort`) : même e-mail ET même téléphone.
  // Le webhook du site ne fusionne plus rien — ce bandeau est ce qui dit au
  // commercial que c'est très probablement le même client. Absent (anciennes
  // réponses) ⇒ falsy ⇒ libellé strictement inchangé.
  const hasMatchFort = useMemo(
    () => allDups.some((d) => d && d.match_fort), [allDups])
  const doMerge = async (otherId) => {
    const ok = await confirm({
      title: 'Fusionner ce doublon dans la fiche courante ?',
      description: 'Le doublon sera archivé (jamais supprimé) et ses devis/activités rattachés à cette fiche.',
      confirmLabel: 'Fusionner',
      cancelLabel: 'Annuler',
      destructive: false,
    })
    if (!ok) return
    try {
      await crmApi.mergeLeads(leadId, [otherId])
      onFusion?.()
      setDups((d) => d.filter((x) => x.id !== otherId))
      onAction('refresh')
      setDupOpen(false)
    } catch (err) {
      toast.error(err?.response?.data?.detail ?? 'La fusion a échoué — réessayez.')
      onFusion?.()  // sans réponse, elle a pu avoir lieu : le parent relit sa liste
    }
  }

  /* CALX47 — « Ouvrir dans le module Calepinage ».
     La porte serveur est IDEMPOTENTE : un lead qui a déjà un calepinage
     ouvert reçoit CELUI-LÀ, jamais un second. L'atelier s'ouvre dans un
     NOUVEL onglet — comme la fiche client (LW14) : ce geste ne touche pas le
     brouillon du lead, il n'a donc rien à faire passer par la garde de
     sortie. Le refus du serveur est affiché tel quel, précédé du nom du geste
     — jamais un « non enregistré » générique. */
  // MAJEUR2b — fenêtre bloquée : l'écran le dit et donne le lien direct (même onglet, comme la référence de la fiche).
  const [calepinageBloque, setCalepinageBloque] = useState(null)   // { leadId, chemin }
  const ouvrirModuleCalepinage = async () => {
    setCalepinageBloque(null)
    // ACAL1271 — Safari iOS bloque un window.open posé après un await : l'onglet
    // est pré-ouvert ICI, dans le tap (patron VX48), puis dirigé vers l'atelier.
    // Sans `noopener` (il rendrait null) ; le lien opener est coupé à la main.
    const onglet = window.open('', '_blank')
    if (onglet) {
      try { onglet.opener = null } catch (err) {
        console.warn('IdentityRail.ouvrirModuleCalepinage : lien opener non coupé (l’onglet s’ouvre quand même)', err)
      }
    }
    try {
      const res = await calepinageApi.calepinages.depuisLead(leadId)
      const id = res?.data?.calepinage
      if (!id) {
        onglet?.close()
        toast.error('Module Calepinage : le serveur n’a rendu aucun '
          + 'calepinage — rien n’a été ouvert.')
        return
      }
      // P99-03 — pompage sans calepinage encore : l'atelier s'ouvre sur le champ au sol.
      const chemin = `/calepinage/${id}${!conceptionCalepinage && pompage ? '?onglet=terrain' : ''}`
      if (onglet) onglet.location.href = chemin
      else {
        window.open(chemin, '_blank', 'noopener')   // dernier essai : avec `noopener` son succès ne se lit pas
        setCalepinageBloque({ leadId, chemin })
      }
    } catch (err) {
      onglet?.close()
      const corps = err?.response?.data
      const motif = typeof corps === 'string'
        ? corps
        : (corps?.lead ?? corps?.company ?? corps?.detail)
      toast.error(`Module Calepinage : ${
        Array.isArray(motif) ? motif.join(' ') : (motif
          || 'le calepinage n’a pas pu être ouvert.')}`)
    }
  }

  // ── AGR417 (D-AGR-9) — segment : incohérence lead ↔ devis et suggestion ────
  // Deux blocs SERVIS par le détail du lead (contrat lead_pompage.json) :
  // `incoherence_segment` (AGR405) et `segment_suggere` (AGR406). Jamais rien
  // d'automatique : le bouton demande une confirmation, puis fait UN PATCH de
  // `type_installation` — le journal ancien→nouveau existant trace le geste.
  // `null` côté serveur ⇒ aucun bandeau.
  const incoherence = (server.incoherence_segment
    && typeof server.incoherence_segment === 'object')
    ? server.incoherence_segment : null
  const suggestion = (server.segment_suggere
    && typeof server.segment_suggere === 'object')
    ? server.segment_suggere : null
  // CIQ419 — un devis commercial/industriel sur un lead d'un autre type :
  // DEUX boutons (Commercial, Industriel), celui du mode du devis en premier.
  // Les autres segments gardent le bouton unique d'AGR417.
  const SEGMENTS_PRO = ['commercial', 'industriel']
  const choixIncoherence = !incoherence?.mode_devis ? []
    : SEGMENTS_PRO.includes(incoherence.mode_devis)
      ? [incoherence.mode_devis, ...SEGMENTS_PRO.filter((s) => s !== incoherence.mode_devis)]
      : [incoherence.mode_devis]
  const [segmentBusy, setSegmentBusy] = useState(false)
  const changerSegment = async (valeur) => {
    if (!leadId || !valeur || segmentBusy) return
    const libelle = SEGMENT_LABELS[valeur] || valeur
    const ok = await confirm({
      title: `Passer ce lead en « ${libelle} » ?`,
      description: 'Le type du lead change à la main ; le changement est '
        + 'tracé dans l’historique.',
      confirmLabel: `Passer en ${libelle}`,
      cancelLabel: 'Annuler',
      destructive: false,
    })
    if (!ok) return
    setSegmentBusy(true)
    try {
      await crmApi.updateLead(leadId, { type_installation: valeur })
    } catch (err) {
      const corps = err?.response?.data
      const motif = corps?.type_installation ?? corps?.detail
      toast.error(`Type du lead : ${Array.isArray(motif) ? motif.join(' ')
        : (motif || 'le changement n’a pas été enregistré.')}`)
    } finally {
      setSegmentBusy(false)
      onAction?.('refresh')  // acceptée, refusée ou sans réponse : relue
    }
  }

  // ── Contact (liens directs — jamais de mutation du lead) ────────────────────
  const telephone = (getField(state, 'telephone') || '').trim()
  const whatsapp = (getField(state, 'whatsapp') || '').trim()
  const email = (getField(state, 'email') || '').trim()
  const gpsLat = getField(state, 'gps_lat')
  const gpsLng = getField(state, 'gps_lng')
  const hasGps = gpsLat != null && gpsLat !== '' && gpsLng != null && gpsLng !== ''
  const callPhone = telephone || whatsapp
  // LW7 — bouton WhatsApp armé UNIQUEMENT sur un numéro normalisable (sinon
  // null). 25/08/2026 — E.164 générale : un numéro étranger arme aussi.
  const waPhone = normalizePhoneE164(whatsapp || telephone)
  // La raison d'un bouton grisé, écrite à côté (« invalide » seulement quand un numéro existe).
  const raisonNumero = !callPhone ? 'Aucun numéro sur cette fiche'
    : (!waPhone ? 'Numéro de téléphone invalide' : null)
  const oppose = leadOppose(state)

  // ── Préparation (chips QX28) ────────────────────────────────────────────────
  // L-TRACE (fondateur 25/08 : « when client draws his roof i still only
  // receive position ») — la donnée arrivait depuis toujours (webhook →
  // Lead.roof_outline → hydratation 3D), mais le badge écrasait « contour
  // tracé » et « simple point » sous le même libellé : le commercial ne
  // savait jamais qu'un tracé complet l'attendait dans l'écran 3D.
  const roofOutlineReady = Array.isArray(server.roof_outline)
    && server.roof_outline.length >= 3
  // ACAL1269 — pompage : ni toit ni facture d'électricité (champ au sol, gasoil).
  const pompage = getField(state, 'type_installation') === 'agricole'
  const roofReady = roofOutlineReady || !!server.roof_point
  const factureReady = server.facture_hiver != null && server.facture_hiver !== ''
  // T4-U1-022 — une consommation déclarée en kWh (sans facture) est une donnée d'énergie saisie : la puce ne dit
  // plus « Facture manquante » à côté du « Prêt à deviser » servi. La préparation, elle, reste celle du serveur.
  const consoKwhSaisie = !factureReady && server.conso_mensuelle_kwh != null && server.conso_mensuelle_kwh !== ''
  // ALEA50 — « prêt » inclut le catalogue C&I (postes fixes sans prix).
  const catalogueBloque = catalogueCiBloque(server.devis_auto)
  // T4-U3-017 — l'avertissement SERVI (kWh contredit par les factures, ACVI97) : pas « prêt », la raison nommée.
  const kwhContredit = server.avertissements?.kwh_factures || null
  const releveEau = releveEauRequis(server.devis_auto) // R11-30 — le moteur refuserait : pas « prêt »
  const devisReady = !!(server.devis_auto && server.devis_auto.pret) && !catalogueBloque && !kwhContredit && !releveEau
  const devisNotReadyMsg = kwhContredit || (catalogueBloque && raisonCatalogueCi(server.devis_auto))
    || (server.devis_auto && server.devis_auto.message) || releveEau?.message
    || 'Renseignez la facture du lead pour activer le devis automatique.'

  // PV22 — conception 3D DÉJÀ faite pour ce lead : `{kwc, image_url}` servis par
  // la fiche (PV78, RETRIEVE seulement — aucun appel réseau ajouté ici). NULL-SAFE :
  // sans conception le chip DISPARAÎT — jamais un « 0 kWc », jamais une vignette
  // vide (règle « fait vérifié ou rien »).
  const conception = (server.conception && typeof server.conception === 'object')
    ? server.conception : null
  const conceptionKwcBrut = conception?.kwc
  const conceptionKwc = (conceptionKwcBrut != null && conceptionKwcBrut !== '')
    ? Number(conceptionKwcBrut) : null
  const showConception = Number.isFinite(conceptionKwc) && conceptionKwc > 0
  const conceptionImage = (conception?.image_url || '').trim()
  // ACAL273 — « conçus » = kWc du calepinage OUVERT du lead (lead sans devis
  // chiffré) ; « vendus » = kWc des lignes du devis (puissance_kwc_du_devis).
  const conceptionCalepinage = (conception?.calepinage
    && typeof conception.calepinage === 'object'
    && conception.calepinage.id != null) ? conception.calepinage : null
  // R2-11 — « vendus » ne se dit que d'un devis ACCEPTÉ ; un devis en
  // brouillon / envoyé / refusé / expiré donne des kWc « devisés » ; sans devis
  // (clé `conception.devis` nulle ou absente) c'est la puissance « conçue ».
  const conceptionDevis = (conception?.devis && typeof conception.devis === 'object'
    && conception.devis.id != null) ? conception.devis : null
  // ACAL2021 (lot 25) — le kWc affiché est celui de la CONCEPTION. Un devis
  // accepté sert SA puissance (`devis.kwc`) : « vendus » seulement si elle est
  // celle de la conception (au centième affiché) ; sinon le kWc reste « conçus »
  // et la puissance vendue est dite à côté (illisible : rien n'est dit).
  const kwcVendu = conceptionDevis?.statut === 'accepte' && 'kwc' in conceptionDevis
    ? (Number.isFinite(Number(conceptionDevis.kwc)) && conceptionDevis.kwc !== null
      ? Number(conceptionDevis.kwc) : null)
    : undefined
  const kwcDevise = conceptionDevis && conceptionDevis.statut !== 'accepte'
    && conceptionDevis.kwc != null && conceptionDevis.kwc !== ''
    && Number.isFinite(Number(conceptionDevis.kwc)) ? Number(conceptionDevis.kwc) : null
  const memePuissance = kwcVendu === undefined
    || (kwcVendu !== null && Math.round(kwcVendu * 100) === Math.round(conceptionKwc * 100))
  const conceptionLibelle = !conceptionDevis
    ? 'conçus'
    : (conceptionDevis.statut === 'accepte'
      ? (memePuissance ? 'vendus'
        : (kwcVendu === null ? 'conçus'
          : `conçus · devis accepté ${formatNumber(kwcVendu, { decimals: 2 })} kWc`))
      : (kwcDevise !== null ? 'devisés' : 'conçus'))
  // Lot 51 — « devisés » dit les kWc des LIGNES du devis (`devis.kwc` servi), jamais ceux de la conception ;
  // devis illisible : la pastille retombe sur « conçus » (la puissance conçue, dite comme telle).
  const kwcAffiche = conceptionLibelle === 'devisés' ? kwcDevise : conceptionKwc
  // Y-3 — `estime` servi : aucun panneau posé, le kWc est un besoin estimé, jamais « conçus ».
  const besoinEstime = conception?.estime === true && conceptionLibelle.startsWith('conçus')
  const kwcTexte = `${formatNumber(kwcAffiche, { decimals: 2 })} kWc`

  // ── PUB53 — lien retour vers l'annonce Meta d'origine (pur frontend : le
  // serializer crm expose déjà `meta_ad_id` en '__all__', aucun sélecteur
  // adsengine n'est nécessaire côté lecture). Gaté aux rôles qui voient
  // /publicite (responsable/admin — même liste que module.config.jsx).
  const metaAdId = server.meta_ad_id || null
  const canSeePublicite = useIsAdminOrResponsable()
  const peutReassigner = useDroitMetier('crm_reassign'), peutModifier = useDroitMetier('crm_modifier') // ADRG20
  const showAdBadge = !!metaAdId && canSeePublicite

  // ── Faits clés (LWC2) — bande d'INFO qui remplace 4 des 6 boutons ──────────
  // ZÉRO nouvel appel réseau : tout sort du payload lead DÉJÀ chargé
  // (`devis[]` et `chatter_recent` sont embarqués par le GET détail, LW30).
  // Jamais `prix_achat` ni marge : le total TTC client, rien d'autre (règle #4).
  // Statut et référence viennent du MÊME devis que le montant.
  const dernierDevis = devisRetenu(server)
  const montantEstime = latestDevisTotal(server)
  const canal = getField(state, 'canal')
  const canalLabel = canal ? (CANAL_LABELS[canal] ?? canal) : null
  // `chatter_recent` est trié ÉPINGLÉS D'ABORD (backend LW28) : `[0]` n'est donc
  // pas la plus récente — on prend le max de `created_at`. Aucun fetch : si le
  // payload ne porte pas le chatter, la ligne disparaît, point (les points de
  // contact de l'onglet Historique, eux, coûtent une requête — hors sujet ici).
  const dernierEchange = useMemo(() => {
    const rows = Array.isArray(server.chatter_recent) ? server.chatter_recent : []
    let best = null
    for (const a of rows) {
      if (!a || !ECHANGE_KINDS.has(a.kind)) continue
      const t = Date.parse(a.created_at)
      if (Number.isNaN(t)) continue
      if (best == null || t > best) best = t
    }
    return best
  }, [server.chatter_recent])
  // Le mot « échange » exige un contact réel ce jour-là (règle du score, L5F-300).
  const contactLe = plusRecentContact(server.chatter_recent)
  const motEchange = contactLe && formatDate(contactLe) === formatDate(dernierEchange) ? 'Dernier échange' : 'Dernière activité'
  const hasFacts = !!(dernierDevis || conceptionCalepinage || canalLabel || dernierEchange != null)

  // ── Actions ─────────────────────────────────────────────────────────────────
  const alreadyClient = !!server.client
  const autresClients = clientMatch.filter((c) => c && c.id !== server.client)
  // QJR590 — écart d'identité lead ↔ fiche client (servi par le GET lead).
  const clientEcart = Array.isArray(server.client_ecart) ? server.client_ecart : []
  const [syncBusy, setSyncBusy] = useState(false)
  const synchroniserClient = () => {
    if (!leadId) return
    setSyncBusy(true)
    crmApi.synchroniserClient(leadId)
      .then(() => {
        toast.success('Fiche client mise à jour.')
        onAction?.('refresh')
      })
      .catch((err) => toast.error(err?.response?.data?.detail || 'Mise à jour de la fiche client impossible.'))
      .finally(() => setSyncBusy(false))
  }
  const messageExemple = useWhatsAppExemple(leadId, exemple)
  const carteDoree = useCarteDoree() // un seul doré à l'écran : celui du geste guidé
  const openWhatsApp = () => {
    if (oppose) return
    const url = messageExemple || buildWaUrl(waPhone)  // QJR635 — constructeur unique
    if (url) window.open(url, '_blank', 'noopener')
    if (exemple) signalerWhatsAppExemple(leadId) // Z26 A5-01 — texte lu ou non, il est ouvert
  }
  // Z11 A2-07 — la barre-pouce mobile passe par le même chemin que ce bouton.
  useEffect(() => {
    window.addEventListener('lw:open-whatsapp', openWhatsApp)
    return () => window.removeEventListener('lw:open-whatsapp', openWhatsApp)
  })
  const composer = () => {
    if (callPhone) window.location.href = `tel:${callPhone}`
  }
  // CAD152 — les deux `tel:` du rail (lien du numéro, « Appeler » du menu)
  // ouvrent d'abord le panneau d'appel guidé : script, questions encore à
  // poser, écriture par le chemin de la fiche. On compose DEPUIS le panneau.
  // Sans fiche enregistrée (création), rien à charger : on compose.
  const [panneauAppel, setPanneauAppel] = useState(false)
  // SUIVI-BLOCAGE — les touches actionnables du lead, lues par la frise
  // embarquée : `null` tant qu'on ne sait pas, `[]` quand aucune étape n'est
  // ouverte (le script s'affiche seul et l'issue se note via « Journaliser »).
  const [touchesAppel, setTouchesAppel] = useState(null)
  const [friseAppelToken, setFriseAppelToken] = useState(0)
  // A6-01 — une issue vient d'être notée dans CETTE fenêtre : sans autre touche,
  // elle le dit, au lieu du texte « Aucune étape » qui se lisait comme un échec.
  const [appelNote, setAppelNote] = useState(false)
  const call = () => {
    if (!callPhone) return
    if (leadId) { setTouchesAppel(null); setPanneauAppel(true) } else composer()
  }
  // SUIVI-BLOCAGE — la barre-pouce mobile (LeadWorkspace, `lw:open-appel`)
  // ouvre cette même fenêtre au lieu d'un `tel:` nu qui sautait le script.
  useEffect(() => {
    const ouvrir = () => { if (callPhone && leadId) { setTouchesAppel(null); setPanneauAppel(true) } }
    window.addEventListener('lw:open-appel', ouvrir)
    return () => window.removeEventListener('lw:open-appel', ouvrir)
  }, [callPhone, leadId])

  return (
    <>
    <aside className="lw-zone lw-rail-identity" data-testid="lw-identity-rail">
      {/* Bannières intelligentes (LW18) — en tête, tones sémantiques (jamais
          de hex : dark-mode par tokens). */}
      {!exemple && allDups.length > 0 && (
        <div className="lw-banner-card lw-banner-card--warning" role="status">
          <span>
            {allDups.length} doublon{allDups.length > 1 ? 's' : ''} probable{allDups.length > 1 ? 's' : ''}
            {hasMatchFort ? ' — très probablement le même client' : ''}
          </span>
          <Button type="button" size="sm" variant="outline" disabled={!peutModifier} onClick={() => setDupOpen(true)}>
            Examiner
          </Button>
        </div>
      )}
      {/* T4-X9-017 — le client DÉJÀ lié n'est pas une correspondance trouvée : son seul
          encart est « Client lié » plus bas. */}
      {!exemple && autresClients.length > 0 && (
        <div className="lw-banner-card lw-banner-card--info" role="status">
          <span>Ce contact correspond au client {autresClients[0].nom}</span>
          <a
            className="lw-banner-link"
            /* APX1 — `/crm/clients/:id` n'a JAMAIS existé côté routeur (404
               vérifié) : la fiche client s'ouvre par le lien profond `?id=`
               que ClientList lit déjà (VX220, `ClientList.jsx:71-75`). */
            href={`/crm?id=${autresClients[0].id}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Ouvrir la fiche
          </a>
        </div>
      )}
      {/* QJR590 (contrat lead_client_ecart.json) — le client lié, et l'écart
          entre la fiche client IMPRIMÉE sur les devis et le lead. */}
      {alreadyClient && (
        <div
          className={`lw-banner-card ${clientEcart.length ? 'lw-banner-card--warning' : 'lw-banner-card--info'}`}
          role="status"
          data-testid="lw-client-lie"
        >
          <span>
            Client lié : {server.client_nom || `#${server.client}`}
            {clientEcart.length > 0 && (
              <> — La fiche client diffère du lead ({clientEcart.map((c) => ECART_LABELS[c] || c).join(', ')})</>
            )}
          </span>
          {clientEcart.length > 0 && (
            <Button
              type="button" size="sm" variant="outline"
              disabled={syncBusy || !peutModifier}
              onClick={synchroniserClient}
            >
              Mettre à jour la fiche client
            </Button>
          )}
          <CinClientLie clientId={server.client} peutModifier={peutModifier} />

        </div>
      )}
      {/* AGR417 — incohérence de segment (AGR405) : le message est celui du
          serveur ; le bouton propose le changement, jamais automatique. */}
      {incoherence && (
        <div
          className="lw-banner-card lw-banner-card--warning" role="status"
          data-testid="lw-incoherence-segment"
        >
          <span>{incoherence.message}</span>
          {choixIncoherence.map((valeur) => (
            <Button
              key={valeur}
              type="button" size="sm" variant="outline"
              disabled={segmentBusy || !peutModifier}
              onClick={() => changerSegment(valeur)}
            >
              Passer en {SEGMENT_LABELS[valeur] || valeur}
            </Button>
          ))}
        </div>
      )}
      {/* AGR417 — segment suggéré (AGR406) : jamais écrit par le serveur. */}
      {suggestion && suggestion.valeur && (
        <div
          className="lw-banner-card lw-banner-card--info" role="status"
          data-testid="lw-segment-suggere"
        >
          <span>
            Segment probable : {(SEGMENT_LABELS[suggestion.valeur] || suggestion.valeur).toLowerCase()}
            {suggestion.raison ? ` (${suggestion.raison})` : ''} — à confirmer
          </span>
          {!choixIncoherence.includes(suggestion.valeur) && (
            <Button
              type="button" size="sm" variant="outline"
              disabled={segmentBusy || !peutModifier}
              onClick={() => changerSegment(suggestion.valeur)}
            >
              Passer en {SEGMENT_LABELS[suggestion.valeur] || suggestion.valeur}
            </Button>
          )}
        </div>
      )}
      {/* CRX36 — la bannière « Carte de visite détectée » (VX237) a été
          RETIRÉE : `state.cardPaste` n'a jamais été exposé par le moteur, et
          l'action 'apply-card' n'a jamais eu de câblage côté shell. Le bloc
          était donc inatteignable — une promesse d'UI morte. La rétablir
          suppose d'exposer l'état ET de câbler l'action, pas seulement de
          remettre le JSX. */}

      {/* Identité */}
      <header className="lw-rail-head">
        <Avatar size="lg" className="lw-rail-avatar">
          <AvatarFallback>{initials(nom)}</AvatarFallback>
        </Avatar>
        <div className="lw-rail-headtext">
          <p className="lw-rail-name">
            {nom}
            {archived && <span className="lw-rail-archived">Archivé</span>}
          </p>
          {sub && <p className="lw-rail-sub">{sub}</p>}
        </div>
      </header>

      {/* Étape + pourrissement (LW16) — le changement passe par le moteur
          (onAction('change-stage')) ; SIGNED ouvre la signature.
          ERR-QAH-CRM-CHATTER-STAGE-CHANGE-MISSING (28/09/2026) — le PATCH
          d'étape répond avec le sérialiseur d'ÉCRITURE (sans
          `chatter_recent`, LW30 ne l'embarque qu'au RETRIEVE) : SET_SERVER
          remplace `state.server` tel quel, donc « Historique » et « Historique
          en un coup d'œil » (qui retombent tous deux sur `chatter_recent`
          quand `historique` top-level est encore vide) se vident jusqu'au
          rechargement — alors que le serveur a bien écrit l'entrée « Étape :
          … ». On enchaîne un onAction('refresh') (GET détail complet, même
          geste que CAD152 après une réponse du panneau d'appel) pour
          rapporter `chatter_recent` À JOUR, jalon d'étape inclus. */}
      <StageControl
        disabled={!peutModifier}
        state={state}
        onChangeStage={(key) => {
          Promise.resolve(onAction('change-stage', key)).then(() => onAction('refresh'))
        }}
        onSigne={() => onAction('signe')}
      />

      <BadgeParcage lead={server} />
      {/* Le client d'un lead au Froid répond : un bouton, le serveur rouvre le dossier. */}
      <RecontactFroid lead={server} onDone={() => onAction('cadence-refresh')} />
      {/* Score expliqué (LW17) : popover des raisons (score_reasons). */}
      {hasScore && (
        <div className="lw-rail-score">
          <span className="lw-rail-label">Score</span>
          <Popover>
            <PopoverTrigger asChild>
              <ScoreBadge lead={server} asTrigger />
            </PopoverTrigger>
            <PopoverContent align="start" className="lw-rail-score-pop">
              <p className="lw-rail-score-title">Score de qualité — <span className="num">{server.score ?? 0}/100</span></p>
              {scoreReasons.length > 0 ? (
                <ul className="lw-rail-score-reasons">
                  {scoreReasons.map((r, i) => (
                    <li key={r.facteur ?? i}>
                      <Badge tone={r.points >= 0 ? 'success' : 'danger'}>
                        {r.points >= 0 ? '+' : ''}{r.points}
                      </Badge>
                      <span>{r.label}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="lw-rail-score-empty">Aucun facteur détaillé pour ce lead.</p>
              )}
              <p className="lw-rail-score-foot">Le score se recalcule à chaque modification.</p>
            </PopoverContent>
          </Popover>
        </div>
      )}

      {/* Contact cliquable */}
      {(callPhone || email || hasGps) && (
        <div className="lw-rail-contact">
          {callPhone && (
            <a
              className="lw-rail-contact-link" href={`tel:${callPhone}`}
              data-aide={exemple ? 'geste-noter-appel' : undefined}
              onClick={(e) => {
                if (!leadId) return
                e.preventDefault()
                setPanneauAppel(true)
              }}
            >
              ☎ {callPhone}
            </a>
          )}
          {email && (
            <a className="lw-rail-contact-link" href={`mailto:${email}`}>
              ✉ {email}
            </a>
          )}
          {hasGps && (
            <a
              className="lw-rail-contact-link lw-gps-link"
              href={`https://www.google.com/maps?q=${gpsLat},${gpsLng}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              📍 Voir sur la carte
            </a>
          )}
        </div>
      )}

      {/* Triade obligatoire (LW15) : responsable · prochaine action · relance */}
      <div className="lw-rail-triade">
        <div className="lw-rail-field">
          <span className="lw-rail-label">Responsable</span>
          <AssigneePicker
            users={users} disabled={!peutReassigner || exemple}
            value={owner ?? ''} nomServi={server.owner_nom}
            onChange={(id) => onAction('set-field', { key: 'owner', value: id ?? '' })}
          />
          {exemple && (
            <span className="text-xs text-muted-foreground">Fiche d’exemple : elle reste à votre nom.</span>
          )}
        </div>
        <div className="lw-rail-field">
          <span className="lw-rail-label">Prochaine action</span>
          {nextActivity ? (
            <span className="lw-rail-nextact" data-state={nextActivity.state}>
              ⏰ {nextActivity.summary} — {nextActivity.due_date}
            </span>
          ) : (
            <button
              type="button"
              className="lw-rail-nextact-empty"
              onClick={() => onAction('plan')}
              title="Aucune activité planifiée — planifier une prochaine action"
            >
              <Badge tone="warning" className="lw-badge-aa">Sans prochaine action</Badge>
              <span className="lw-rail-nextact-cta">Planifier</span>
            </button>
          )}
        </div>
        {/* A3-05 — le repère est le champ entier : sur le bouton de la date, la consigne posée
            au-dessus entrait dans le sélecteur et sa croix « Effacer la date » flottait dedans. */}
        <div className="lw-rail-field" data-aide={exemple ? 'geste-fixer-rappel' : undefined}>
          <span className="lw-rail-label">Relance le</span>
          <FieldSavedPulse pulseKey={relancePulse}>
            <DatePicker
              value={relance ? new Date(`${relance}T00:00:00`) : null}
              onChange={onRelanceChange}
              min={new Date()} // A4-07 — un rappel ne se fixe pas dans le passé
              disabled={!peutModifier}
              clearable
            />
          </FieldSavedPulse>
        </div>
      </div>

      {/* Chips de préparation QX28 (ui/Badge — tokens uniquement, dark-safe).
          LW45 — état « manquant » discret RÉTABLI : l'ancien en-tête (avant
          le shell LW10) stylait aussi ces chips en négatif quand la donnée
          manquait ; le refactor les avait réduits à une simple absence — plus
          aucun signal hors-survol du CTA « Devis automatique ». Toujours
          rendus désormais (tone="neutral", même famille discrète que les
          Badge neutres ailleurs dans l'app), jamais un doublon visuel du
          patron kanban `LeadCard.jsx` (QX28 y est volontairement l'INVERSE —
          micro-icônes denses, jamais de chip « manquant » — un choix
          délibéré pour cette carte-là, pas une régression à répliquer ici). */}
      <div className="lw-rail-chips">
        {!pompage && (<>
        <Badge
          tone={roofReady ? 'success' : 'neutral'}
          title={roofOutlineReady
            ? 'Le client a tracé le contour de son toit'
            : roofReady
              ? 'Un repère GPS de toiture a été capturé (site ou 3D)'
              : 'Aucun repère GPS de toiture pour le moment'}
        >
          {roofOutlineReady ? '⬠ Contour tracé' : `📍 ${roofReady ? 'Toit épinglé' : 'Toit non épinglé'}`}
        </Badge>
        <Badge
          tone={factureReady || consoKwhSaisie ? 'info' : 'neutral'}
          title={factureReady ? "Une facture d'électricité a été saisie"
            : consoKwhSaisie ? 'Une consommation mensuelle (kWh) a été déclarée' : "Aucune facture d'électricité saisie"}
        >
          🧾 {factureReady ? 'Facture saisie' : consoKwhSaisie ? 'Consommation saisie (kWh)' : 'Facture manquante'}
        </Badge>
        </>)}
        <Badge
          tone={devisReady ? 'success' : 'neutral'}
          title={devisReady ? 'Toutes les données nécessaires sont réunies pour générer un devis' : devisNotReadyMsg}
        >
          ⚡ {devisReady ? 'Prêt à deviser' : 'Devis non prêt'}
        </Badge>
        {/* PV22 — la toiture de ce lead a DÉJÀ été calepinée en 3D : puissance
            conçue + vignette du toit. Absent tant qu'aucune conception
            n'existe (jamais un chip « 0 kWc »). */}
        {showConception && (
          <Badge
            tone="success"
            title={besoinEstime
              ? 'Puissance estimée pour ce lead : aucun panneau n’est encore posé sur un toit'
              : (conceptionLibelle.startsWith('conçus')
                ? 'Puissance conçue sur le calepinage ouvert de ce lead'
                : (conceptionLibelle === 'vendus'
                  ? 'Puissance vendue : celle des lignes du devis accepté'
                  : 'Puissance devisée : celle des lignes du devis (pas encore accepté)'))}
            style={besoinEstime ? { whiteSpace: 'normal' } : undefined}
            data-testid="lw-chip-conception"
          >
            {conceptionImage && (
              <img
                src={conceptionImage}
                alt=""
                aria-hidden="true"
                style={{
                  width: 16, height: 16, objectFit: 'cover',
                  marginRight: 4, borderRadius: 2, display: 'inline-block',
                  verticalAlign: 'middle',
                }}
              />
            )}
            🛰️ {besoinEstime
              ? `Besoin estimé${factureReady ? ' d’après la facture' : ''} : ${kwcTexte}${conceptionLibelle.slice('conçus'.length)}`
              : `${kwcTexte} ${conceptionLibelle}`}
          </Badge>
        )}
        {/* PUB53 — traçabilité retour : ce lead vient d'une ad Meta →
            lien direct vers sa fiche « histoire complète » (PUB44). */}
        {showAdBadge && (
          <a
            href={`/publicite/ad/${encodeURIComponent(metaAdId)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={badgeVariants({ tone: 'primary' })}
            title="Ouvrir la fiche de l'annonce Meta à l'origine de ce lead"
          >
            📣 Vient de la pub
          </a>
        )}
      </div>

      {/* LWC2 — Faits clés : la pile de 6 boutons (260-300 px) rendait de la
          PLACE sans information ; ces 2-3 lignes rendent l'information qu'on
          cherchait en ouvrant la fiche. Aucune donnée nouvelle n'est chargée. */}
      {hasFacts && (
        <dl className="lw-facts">
          {dernierDevis && (
            <div className="lw-facts-line">
              <dt className="lw-facts-label">Montant estimé</dt>
              <dd className="lw-facts-value">
                <span className="lw-facts-amount num">{formatMAD(montantEstime)}</span>
                <StatusPill
                  status={dernierDevis.statut}
                  label={STATUT_DEVIS[dernierDevis.statut] ?? dernierDevis.statut}
                  dot={false}
                />
                {dernierDevis.reference && (
                  <a
                    className="lw-facts-ref"
                    href={`/ventes/devis?devis=${dernierDevis.id}`}
                    title={`Ouvrir le devis ${dernierDevis.reference}`}
                    data-testid="lw-lien-devis"
                  >
                    {dernierDevis.reference}
                  </a>
                )}
              </dd>
            </div>
          )}
          {/* R2-10 — le calepinage du lead, avec ou sans devis : référence
              + un clic pour l'ouvrir (le statut est celui du calepinage). */}
          {conceptionCalepinage && (
            <div className="lw-facts-line">
              <dt className="lw-facts-label">Calepinage</dt>
              <dd className="lw-facts-value">
                <a
                  className="lw-facts-ref"
                  href={`/calepinage/${conceptionCalepinage.id}`}
                  title="Ouvrir le calepinage de ce lead"
                  data-testid="lw-lien-calepinage"
                >
                  {conceptionCalepinage.reference || `CAL-${conceptionCalepinage.id}`}
                </a>
                {conceptionCalepinage.statut && (
                  <span className="lw-facts-ref">{conceptionCalepinage.statut}</span>
                )}
              </dd>
            </div>
          )}
          {canalLabel && (
            <div className="lw-facts-line">
              <dt className="lw-facts-label">Canal</dt>
              <dd className="lw-facts-value">{canalLabel}</dd>
            </div>
          )}
          {dernierEchange != null && (
            <div className="lw-facts-line">
              <dt className="lw-facts-label">{motEchange}</dt>
              <dd className="lw-facts-value num">{formatDate(dernierEchange)}</dd>
            </div>
          )}
        </dl>
      )}

      {/* LWC2 — 2 actions primaires + un menu « ⋯ » pour le reste. « WhatsApp »
          disparaît sous 768 px : la barre-pouce mobile (LeadWorkspace LW34) la
          porte déjà — c'était un doublon, pas une commodité. Les handlers sont
          EXACTEMENT ceux de l'ancienne pile (archiveBusy compris). */}
      {calepinageBloque && calepinageBloque.leadId === leadId && (
        <div className="lw-banner-card lw-banner-card--warning" role="alert" data-testid="lw-calepinage-bloque">
          Le navigateur a bloqué la nouvelle fenêtre.{' '}
          <a href={calepinageBloque.chemin}>Ouvrir le calepinage ici</a>
        </div>
      )}
      {oppose && <p className="gen-hint">{RAISON_WHATSAPP_OPPOSE}</p>}
      <div className="lw-rail-actions">
        {!oppose && (
          <Button
            type="button"
            variant="success"
            className="lw-rail-actions-wa"
            disabled={!waPhone}
            onClick={openWhatsApp}
            data-aide={exemple ? 'geste-envoyer-whatsapp' : undefined} data-aide-dore={exemple ? '' : undefined}
            title={waPhone ? 'Ouvrir WhatsApp avec ce contact' : raisonNumero}
          >
            🟢 WhatsApp
          </Button>
        )}
        <Button
          type="button"
          disabled={!devisReady}
          onClick={() => onAction('open-devis', 'auto')}
          variant={carteDoree ? 'outline' : 'default'}
          title={devisReady ? 'Créer le devis automatique (affiché ici)' : devisNotReadyMsg}
          // Nom accessible CANONIQUE — le libellé visuel est raccourci pour le
          // rail de 288px, mais le contrat e2e/lecteur d'écran garde
          // « Devis automatique » (classe de bug #29 : dérive de nom accessible).
          // Il COMMENCE par le libellé affiché : axe-core 4.14 compare par mots
          // entiers, « auto » n'est pas « automatique » (label-content-name-mismatch).
          aria-label="Devis auto — Devis automatique"
        >
          ⚡ Devis auto
        </Button>
        {/* ACAL904 — l'UNIQUE porte du calepinage, visible sans menu, sans
            condition de facture (D-ACAL-12 : le même calepinage à chaque fois). */}
        {!exemple && (
          <Button
            type="button"
            variant="outline"
            disabled={!leadId}
            onClick={ouvrirModuleCalepinage}
            title={conceptionCalepinage
              ? `Ouvrir le calepinage ${conceptionCalepinage.reference || `CAL-${conceptionCalepinage.id}`} de ce lead`
              : `Ouvrir le calepinage de ce lead pour dessiner son ${pompage ? 'champ au sol' : 'toit'}`}
          >
            {conceptionCalepinage ? 'Ouvrir le calepinage' : `Dessiner le ${pompage ? 'champ au sol' : 'toit'}${hasGps ? ' 📍' : ''}`}
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton
              type="button"
              variant="outline"
              label="Plus d'actions"
              className="lw-rail-actions-more"
            >
              <span aria-hidden="true">⋯</span>
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="lw-rail-actions-menu">
            <DropdownMenuItem
              disabled={!callPhone}
              onSelect={call}
              title={callPhone ? 'Appeler ce contact' : raisonNumero}
            >
              ☎ Appeler
            </DropdownMenuItem>
            {!exemple && (
              <>
                <DropdownMenuItem
                  disabled={!leadId}
                  onSelect={() => demanderALAssistant(leadId)}
                  title="Ouvrir l'assistant avec ce lead : résumé avant l'appel"
                >
                  Demander à l'assistant
                </DropdownMenuItem>
                {/* ACAL904 — plus de portes jumelles ici : « Dessiner le toit »
                    (bouton visible ci-dessus) est l'unique porte du calepinage ;
                    l'ancienne « Concevoir la toiture (3D) » lançait un devis
                    automatique (409 sans facture), elle est retirée. */}
                {/* LANE Q-C (fondateur 25/08/2026) — le commercial choisit quelles
                    informations demander au lead (défaut = ce qui manque),
                    toutes cochables/décochables avant l'envoi. */}
                <DropdownMenuItem
                  onSelect={() => onAction('questionnaire')}
                  title="Envoyer un lien de questionnaire au lead (2 min, sections cochables)"
                >
                  Envoyer un questionnaire
                </DropdownMenuItem>
                {!alreadyClient && (
                  <DropdownMenuItem disabled={!peutModifier}
                    onSelect={() => onAction('convert')}
                    title="Convertir ce lead en client (nouveau, existant, ou aucun)"
                  >
                    Convertir en client
                  </DropdownMenuItem>
                )}
                {/* MRY15 — raccourcis du moteur de relances (le choix complet de
                    cadence + l'arrêt avec motif vivent aussi dans Suivi
                    commercial, SectionPipeline) : jamais de crmApi direct ici
                    (contrat PerduPopover), tout passe par onAction. */}
                <DropdownMenuItem disabled={!peutModifier}
                  onSelect={() => onAction('relance-cadence')}
                  title="Relancer la cadence de contact de ce lead"
                >
                  Relancer la cadence
                </DropdownMenuItem>
                <DropdownMenuItem disabled={!peutModifier}
                  onSelect={() => onAction('relance-arreter')}
                  title="Arrêter les cadences de relance en cours (motif demandé)"
                >
                  Arrêter la cadence
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  destructive={!archived}
                  disabled={archiveBusy || !peutModifier}
                  onSelect={() => onAction('archive')}
                  title={archived ? 'Restaurer ce lead' : 'Archiver ce lead'}
                >
                  {archived ? 'Restaurer' : 'Archiver'}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {leadId && raisonNumero && <p className="lw-raison-numero lw-raison-numero--rail">{raisonNumero}</p>}
    </aside>

    {/* CAD152 — le panneau d'appel guidé, portalisé hors du rail (288 px :
        trop étroit pour un script et ses questions). Une réponse écrite
        rafraîchit la fiche par le moteur (`onAction('refresh')`) : le
        brouillon relit la valeur et le score recalculés par le serveur. */}
    {panneauAppel && leadId && (
      <Dialog open onOpenChange={(o) => { if (!o) { setPanneauAppel(false); setAppelNote(false) } }}>
        <DialogContent className="lw-appel-dialog" aria-describedby={undefined}>
          <DialogTitle>Appel — {nom}</DialogTitle>
          {/* La ligne de la prochaine touche, panneau d'appel ouvert : mêmes
              boutons que la frise (Appeler, Fait, Reporter…) — l'issue se
              saisit ICI, sans quitter la fenêtre. Chaque geste rafraîchit la
              fiche (`onAction('refresh')`) et la frise embarquée. */}
          <div className="flex flex-col gap-1" data-testid="lw-appel-touches">
            <CadenceFrise
              leadId={leadId}
              reloadToken={friseAppelToken}
              seulementActionnable
              appelOuvert
              onEtapes={setTouchesAppel}
              onChanged={(geste) => {
                if (geste === 'fait') setAppelNote(true)
                setFriseAppelToken((k) => k + 1); onAction('refresh')
              }}
            />
          </div>
          {/* AERR102 — lecture des étapes en échec : jamais « relancez la cadence ». */}
          {touchesAppel === 'echec' && (
            <div className="flex flex-wrap items-center gap-2" role="alert" data-testid="lw-appel-etapes-illisibles">
              <p className="text-xs text-muted-foreground">Étapes de suivi illisibles.</p>
              <Button
                type="button" size="sm" variant="outline"
                onClick={() => { setTouchesAppel(null); setFriseAppelToken((k) => k + 1) }}
              >
                Réessayer
              </Button>
            </div>
          )}
          {Array.isArray(touchesAppel) && touchesAppel.length === 0 && appelNote && (
            <div className="flex flex-wrap items-center gap-2" role="status" data-testid="lw-appel-note">
              <p className="text-sm">Appel noté.</p>
              <Button
                type="button" size="sm" variant="outline"
                onClick={() => { setPanneauAppel(false); setAppelNote(false) }}
              >
                Fermer et continuer
              </Button>
            </div>
          )}
          {Array.isArray(touchesAppel) && touchesAppel.length === 0 && !appelNote && (
            <>
              <p className="text-xs text-muted-foreground" data-testid="lw-appel-sans-touche">
                Aucune étape de suivi ouverte sur ce lead : le script reste lisible ci-dessous ;
                notez l’issue de l’appel dans l’historique (« Journaliser ») ou relancez la cadence
                depuis « Suivi commercial ».
              </p>
              <PanneauScriptAppel
                mode="fiche"
                leadId={leadId}
                telephone={callPhone}
                onComposer={composer}
                onLeadEcrit={() => onAction('refresh')}
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    )}

    {/* Dialog de fusion des doublons (LW18) — portalisé hors du rail. */}
    {dupOpen && (
      <Dialog open onOpenChange={(o) => { if (!o) setDupOpen(false) }}>
        <DialogContent className="lw-dup-dialog">
          <DialogTitle>Doublons probables</DialogTitle>
          <table className="lw-dup-table">
            <thead>
              <tr>
                <th>Nom</th>
                <th>Téléphone</th>
                <th>Ville</th>
                <th aria-label="Action" />
              </tr>
            </thead>
            <tbody>
              {allDups.map((d) => (
                <tr key={d.id}>
                  <td>{`${d.nom ?? ''} ${d.prenom ?? ''}`.trim() || '—'}</td>
                  <td>{d.telephone || '—'}</td>
                  <td>{d.ville || '—'}</td>
                  <td>
                    <Button type="button" size="sm" onClick={() => doMerge(d.id)}>
                      Fusionner ici
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DialogContent>
      </Dialog>
    )}
    </>
  )
}
