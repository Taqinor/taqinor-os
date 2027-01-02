// Lot 7 — « Où ça en est » : la phrase qui suit la pastille de statut, et les dates courtes de la liste. Tout est
// lu dans les champs servis (ouvertures, corrections, échéance) ; rien n'est supposé. Une seule phrase par devis :
// celle qui appelle un geste passe avant les autres.
import { todayLocalIso } from '../../../lib/dateLocale.js'
import { toNumber, formatMAD } from '../../../lib/format.js'
import { chantierEnCours } from '../../../features/ventes/devisStatuts.js'

// Le JOUR d'un instant, à l'heure du Maroc ; une date seule (AAAA-MM-JJ) est déjà un jour.
function jourDe(valeur) {
  if (!valeur) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return valeur
  const d = new Date(valeur)
  return Number.isNaN(d.getTime()) ? null : todayLocalIso(d)
}

const joursEntre = (de, a) => Math.round((Date.parse(a) - Date.parse(de)) / 86400000)

// « 13/01 » cette année, « 13/01/2025 » sinon.
export function dateCourte(valeur, aujourdhui = todayLocalIso()) {
  const jour = jourDe(valeur)
  if (!jour) return '—'
  const [a, m, j] = jour.split('-')
  return a === aujourdhui.slice(0, 4) ? `${j}/${m}` : `${j}/${m}/${a}`
}

export function dateComplete(valeur) {
  const jour = jourDe(valeur)
  if (!jour) return '—'
  const [a, m, j] = jour.split('-')
  return `${j}/${m}/${a}`
}

export function joursDepuis(valeur, aujourdhui = todayLocalIso()) {
  const jour = jourDe(valeur)
  return jour ? Math.max(0, joursEntre(jour, aujourdhui)) : null
}

export function jourParle(valeur, aujourdhui = todayLocalIso()) {
  const jours = joursDepuis(valeur, aujourdhui)
  if (jours === 0) return 'aujourd’hui'
  if (jours === 1) return 'hier'
  return `le ${dateCourte(valeur, aujourdhui)}`
}

function phraseOuvertures(d, aujourdhui) {
  const fois = d.nombre_vues ?? (d.deja_consulte ? 1 : 0)
  if (!fois) return 'Pas d’ouverture vue'
  const quand = d.derniere_consultation ? jourParle(d.derniere_consultation, aujourdhui) : ''
  const debut = `Ouvert ${fois} fois`
  if (!quand) return debut
  return fois === 1 ? `${debut}, ${quand}` : `${debut}, la dernière ${quand}`
}

// Une ANOMALIE ne quitte jamais la rangée (le reste est dans le panneau du devis). La plus grave d'abord.
export function anomalies(d, { pdfEchec } = {}) {
  const bc = d.bon_commande_etat
  return [
    pdfEchec?.[d.id] && 'PDF en échec',
    bc?.mismatch && (bc.exists ? 'Bon de commande annulé' : 'Sans bon de commande'),
    chantierEnCours(d.chantier) && 'Chantier en cours, composition gelée',
    d.corrige_non_relu && 'Corrigé après envoi, pas relu',
  ].filter(Boolean)
}

// Ce que la page attend encore du serveur pour ce devis.
function attentePdf(d, { pdfGenerating, pdfSuivi, pdfSlowPoll } = {}) {
  if (pdfSlowPoll?.[d.id]) return 'PDF toujours en cours…'
  if (pdfSuivi?.[d.id]) return 'PDF en cours de génération…'
  return pdfGenerating?.[d.id] ? 'Génération du PDF…' : ''
}

// → { texte, alerte, titre } ; `alerte` colore la phrase (anomalie, à facturer, échéance proche).
export function ouEnEst(d, pdf = {}, aujourdhui = todayLocalIso()) {
  const plat = (texte) => ({ texte, alerte: false, titre: texte })
  const alerte = (texte) => ({ texte, alerte: true, titre: texte })
  const points = anomalies(d, pdf)
  if (points.length > 0) {
    const autres = points.length - 1
    return { ...alerte(autres ? `${points[0]} (+${autres})` : points[0]), titre: points.join(' · ') }
  }
  const attente = attentePdf(d, pdf)
  if (attente) return plat(attente)
  if (d.statut === 'envoye' && d.is_active === false) {
    return plat(`Remplacée par ${d.superseded_by_ref || 'une version plus récente'}`)
  }
  if (d.statut === 'brouillon') return plat(d.range_le ? `Rangé ${jourParle(d.range_le, aujourdhui)}` : 'Pas encore envoyé')
  if (d.a_facturer) return alerte('À facturer')
  if (d.statut !== 'envoye' && d.statut !== 'expire') return plat('')
  if (d.expire_bientot && d.date_expiration) {
    return alerte(jourDe(d.date_expiration) === aujourdhui ? 'Expire aujourd’hui' : `Expire le ${dateCourte(d.date_expiration, aujourdhui)}`)
  }
  return plat(phraseOuvertures(d, aujourdhui))
}

// « 61 200 MAD », et les centimes seulement quand le document en porte : jamais un montant arrondi.
export function montantListe(valeur) {
  const n = toNumber(valeur)
  if (n === null) return '—'
  return formatMAD(n, { decimals: Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2 })
}
