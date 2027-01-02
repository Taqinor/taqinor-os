import { useMemo } from 'react'
import { STATUT_DISPLAY } from './devisListConstants.js'
import { getApiError } from '../../../lib/apiError.js'

// SPL204 — aides partagées de la liste des devis (DevisList.jsx et ses hooks
// sous devisList/). Jamais un import circulaire depuis DevisList.jsx.

// Extrait un message d'erreur lisible (français) d'une réponse DRF. Couvre
// {detail}, les erreurs de champ ({statut: [...]} — ex. garde de remise T17),
// et retombe sur un message générique sinon. Ne JAMAIS afficher de JSON brut.
export function frenchError(err, fallback) {
  // T4-U1-011 — une erreur axios SANS réponse (délai dépassé, réseau coupé) passe par le contrat canonique
  // (`getApiError`) : jamais « timeout of 20000ms exceeded » à l'écran, ni dans le toast de génération PDF.
  if (err && typeof err === 'object' && !err.response && (err.code || err.isAxiosError || typeof err.message === 'string')) {
    return getApiError(err, fallback).message
  }
  const data = err?.response?.data ?? err
  if (typeof data === 'string') return getApiError({ response: { data, headers: err?.response?.headers ?? {} } }, fallback).message
  if (data && typeof data === 'object') {
    if (data.detail) return String(data.detail)
    const first = Object.values(data).find(Boolean)
    if (Array.isArray(first) && first.length) return String(first[0])
    if (typeof first === 'string') return first
  }
  return fallback
}

// VX222 — « Relancer ce devis » : à partir de l'aperçu WhatsApp EXISTANT (même
// modale, mêmes données), on remplace UNIQUEMENT le texte du message wa.me par
// le RAPPEL. AMSG37 — ce texte est SERVI par `whatsapp-preview`
// (`message_relance` : gabarit `relance_devis` de la société, langue du lead) ;
// l'écran l'utilise tel quel, jamais un texte codé ici. On réutilise le numéro
// déjà normalisé côté serveur (base de `waData.wa_url`, avant le `?text=`).
// Aperçu-puis-clic : rien n'est envoyé automatiquement (règle manuel-wa.me).
export function buildRelanceMessage(waData) {
  return waData?.message_relance || ''
}
export function buildRelanceWaUrl(waData) {
  if (!waData?.wa_url || !waData?.message_relance) return null
  const base = waData.wa_url.split('?')[0]   // https://wa.me/<numéro normalisé>
  return `${base}?text=${encodeURIComponent(buildRelanceMessage(waData))}`
}

// ADEV44 (C-ADEV-001) — le corps du POST « Refuser » selon le contrat
// `apps/ventes/contract_samples/devis_refuser.json` : `motif` = le NOM du
// MotifPerte choisi (la vue le valide contre les motifs actifs de la société),
// `note` = le détail libre. Avant, l'écran envoyait `motif_perte: <id>` (clé
// jamais lue par la vue) + la note sous `motif` : tout refus tombait « sans
// motif ».
export function corpsRefus({ motifsPerte, motifId, note }) {
  const choisi = (motifsPerte || []).find(m => String(m.id) === String(motifId))
  const nom = (choisi?.nom ?? choisi?.libelle ?? '').trim()
  const corps = {}
  if (nom) corps.motif = nom
  const detail = (note || '').trim()
  if (detail) corps.note = detail.slice(0, 255)
  return corps
}

// SPL206 — dérivés de la synthèse de l'en-tête de page (move only).
// Nombre de jours calendaires entre aujourd'hui et une date ISO (peut être
// négatif). null si la date est absente/invalide.
function daysUntil(isoDate) {
  if (!isoDate) return null
  const target = new Date(isoDate)
  if (Number.isNaN(target.getTime())) return null
  const today = new Date()
  const a = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate())
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((a - b) / 86400000)
}

// ADEV9 (C-ADEV-003) — une version REMPLACÉE par une révision
// (`is_active === false`) n'est plus « en jeu » : la carte de synthèse compte
// l'installation UNE fois (sa version courante), comme le tableau de bord
// serveur (`selectors.devis_en_jeu`). Un devis sans champ `is_active` (ancien
// payload) reste compté.
export function devisEnJeu(d) {
  return d?.is_active !== false
}

// T6 — Résumé : nombre + total TTC par statut effectif (sur les devis chargés
// et en jeu).
export function syntheseParStatut(devis, effStatutOf) {
  const acc = {}
  for (const key of Object.keys(STATUT_DISPLAY)) acc[key] = { count: 0, total: 0 }
  for (const d of devis) {
    if (!devisEnJeu(d)) continue
    const key = effStatutOf(d)
    if (!acc[key]) acc[key] = { count: 0, total: 0 }
    acc[key].count += 1
    acc[key].total += Number(d.total_affiche ?? d.total_ttc ?? 0) || 0
  }
  return acc
}

// Dérivés de la synthèse (T6 / T15 / T16), calculés par le composant principal
// (l'en-tête de page lit `expiringSoon` aussi pendant le chargement/l'erreur).
export function useDevisListSynthese(devis, effStatutOf) {
  // T6 — Résumé : nombre + total TTC par statut effectif (sur les devis chargés).
  const summary = useMemo(() => syntheseParStatut(devis, effStatutOf), [devis, effStatutOf])

  // T15 — Devis envoyés expirant dans ≤ 7 jours (et pas encore expirés).
  // ADEV9 — une version remplacée n'expire plus « bientôt » : elle n'est plus en jeu.
  const expiringSoon = useMemo(() => devis.filter(d => {
    if (!devisEnJeu(d)) return false
    if (d.statut !== 'envoye' || d.is_expired) return false
    const days = daysUntil(d.date_expiration)
    return days !== null && days >= 0 && days <= 7
  }), [devis])

  // T16 — Répartition batterie sur les devis acceptés (option_acceptee).
  const batteryInsight = useMemo(() => {
    let avec = 0; let sans = 0
    for (const d of devis) {
      if (d.statut !== 'accepte' || !devisEnJeu(d)) continue
      if (d.option_acceptee === 'avec_batterie') avec += 1
      else if (d.option_acceptee === 'sans_batterie') sans += 1
    }
    return { avec, sans }
  }, [devis])
  return { summary, expiringSoon, batteryInsight }
}

/** CIQ325 — le libellé du format complet annonce le VRAI nombre de pages ; ACAL1222 (D-AMOT-8) : le premium résidentiel en rend 3 ou 4, il n'en promet aucun. */
export function libelleFormatComplet({ targetIsAgricole, targetMode }) {
  if (targetIsAgricole) {
    return 'Document agricole complet (3 pages — eau et argent, fonctionnement, équipement et signature)'
  }
  if (targetMode === 'commercial') {
    return 'Document commercial (3 pages — votre installation, l\'investissement et son retour, conditions et signature)'
  }
  if (targetMode === 'industriel') {
    return 'Document industriel (4 pages — synthèse, équipements, rentabilité, conditions et signature)'
  }
  return 'Devis premium — options, analyse, garanties'
}

/** Le nom d'un format, le même dans le dialogue PDF et dans l'aperçu. */
export function libelleFormat(pdfMode, { targetIsAgricole, targetMode }) {
  if (pdfMode !== 'onepage') return libelleFormatComplet({ targetIsAgricole, targetMode })
  return targetIsAgricole ? 'Version courte (1 page)' : 'Devis une page (liste produits uniquement, sans graphiques)'
}

/* Le devis d'une fiche d'exemple se reconnaît à sa référence (`EXEMPLE-…`), comme côté serveur. */
export const estDevisExemple = (d) => String(d?.reference ?? '').startsWith('EXEMPLE-')

// XSAL16 — libellés FR des sections suivies sur la proposition web (miroir de
// `_ENGAGEMENT_SECTIONS` côté serveur, apps/ventes/public/lecture_views.py).
// source-choix: ventes.public.lecture_views._ENGAGEMENT_SECTIONS
const ENGAGEMENT_LABELS = {
  hero: 'accueil', prix: 'prix', etude: 'étude', garanties: 'garanties', signature: 'signature',
}

// Résume l'engagement par section en une phrase courte (« 2 min sur le prix,
// 30 s sur l'étude ») — null sans aucune section suivie (comportement QJ1
// inchangé, aucun badge affiché).
export function engagementSummary(engagement) {
  const entries = Object.entries(engagement || {}).filter(([, v]) => v?.seconds > 0)
  if (entries.length === 0) return null
  entries.sort((a, b) => b[1].seconds - a[1].seconds)
  return entries.map(([section, v]) => {
    const label = ENGAGEMENT_LABELS[section] ?? section
    const mins = Math.round(v.seconds / 60)
    const duree = mins >= 1 ? `${mins} min` : `${v.seconds} s`
    return `${duree} sur ${label}`
  }).join(' · ')
}

const montantConnu = (valeur) => {
  const n = parseFloat(valeur)
  return Number.isFinite(n) ? n : null
}

// L'option est choisie : plus aucune alternative à montrer.
export const optionChoisie = (d) => !!d.option_acceptee || d.statut === 'accepte'

// Revue du 02/01/2027 (G1, G2) — LE montant d'un devis, écrit en grand dans la liste, le panneau et le menu, additionné
// par l'en-tête et suivi par le tri : `total_affiche`, servi par le moteur du document — l'option SIGNÉE quand elle est
// connue, sinon l'option que le document met en avant. Rend { grand, autre: { option, ttc } | null } : `autre` est
// l'option encore ouverte, jamais après la signature.
export function montantsDuDevis(d) {
  const grand = d.total_affiche ?? d.total_ttc ?? null
  const ttc = { sans: d.comparaison_options?.sans?.ttc, avec: d.comparaison_options?.avec?.ttc }
  if (optionChoisie(d) || d.nb_options !== 2 || montantConnu(ttc.sans) === null || montantConnu(ttc.avec) === null) {
    return { grand, autre: null }
  }
  const est = (option) => Math.abs(montantConnu(ttc[option]) - montantConnu(grand)) < 0.011
  const option = est('avec') ? 'sans' : est('sans') ? 'avec' : null
  return { grand, autre: option && !est(option) ? { option, ttc: ttc[option] } : null }
}

// Le montant fêté est celui de l'option ACCEPTÉE, servi par le serveur (`comparaison_options`, la source de
// `SigneDialog`). Inconnu → null : aucun montant plutôt que celui de l'autre option.
export function montantSigne(d, option) {
  const servi = d.nb_options === 2
    ? d.comparaison_options?.[option === 'sans_batterie' ? 'sans' : 'avec']?.ttc
    : (d.total_affiche ?? d.total_ttc)
  return montantConnu(servi)
}
