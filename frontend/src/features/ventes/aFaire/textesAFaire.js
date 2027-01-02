// Ventes L5 — les phrases de la page « À faire ». Fonctions pures ; les dates du
// serveur sont des jours (`AAAA-MM-JJ`), comparés entre eux sans fuseau.

export const ROUTE_A_FAIRE = '/ventes/a-faire'
const JOUR_MS = 86_400_000

const enJour = (iso) => new Date(`${iso}T00:00:00Z`)
export const joursEntre = (de, a) => Math.round((enJour(a) - enJour(de)) / JOUR_MS)

export const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

/** « 12/01 » ; l'année s'ajoute quand la date est loin (plus de 300 jours). */
export function dateCourte(iso, aujourdhui) {
  const [annee, mois, jour] = iso.split('-')
  return Math.abs(joursEntre(iso, aujourdhui)) > 300 ? `${jour}/${mois}/${annee}` : `${jour}/${mois}`
}

/** « Jeudi 14 janvier ». */
export function dateEnTete(iso) {
  const texte = enJour(iso).toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
  })
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

const quand = (iso, aujourdhui) => {
  const jours = joursEntre(iso, aujourdhui)
  if (jours === 0) return "aujourd'hui"
  return jours === 1 ? 'hier' : `le ${dateCourte(iso, aujourdhui)}`
}

const prepare = (iso, jour) => `Message préparé le ${dateCourte(iso, jour)}. Envoyé ?`

/** Le motif servi par le serveur, dans la ligne. */
export const relanceBloquee = (motif) =>
  `Pas de relance WhatsApp : ${motif.charAt(0).toLowerCase()}${motif.slice(1)}`

/** Une vente en cours de révision ne se facture qu'une fois la nouvelle version acceptée. */
export const revisionEnCours = (r) =>
  `Devis révisé ${r.reference} (${r.statut_libelle.toLowerCase()}) : à faire accepter avant de facturer`

/** Ce que l'on sait de la relance d'une facture. */
export function suiviFacture(f, jour) {
  if (f.message_prepare_le) return prepare(f.message_prepare_le, jour)
  return f.derniere_relance ? `Dernière relance le ${dateCourte(f.derniere_relance, jour)}` : 'Jamais relancée'
}

/** La pastille d'un devis envoyé : son échéance quand elle approche, sinon son envoi. */
export function etatDevisEnvoye(d, jour) {
  if (d.date_validite) {
    const reste = joursEntre(jour, d.date_validite)
    if (reste < 0) return { ton: 'warning', texte: `Expiré le ${dateCourte(d.date_validite, jour)}` }
    if (reste === 0) return { ton: 'warning', texte: "Expire aujourd'hui" }
    if (reste <= 7) return { ton: 'warning', texte: `Expire dans ${pluriel(reste, 'jour')}` }
  }
  return { ton: 'info', texte: d.date_envoi ? `Envoyé le ${dateCourte(d.date_envoi, jour)}` : 'Envoyé' }
}

/** Les trois parties les plus lues, puis combien d'autres. */
function lues(parties) {
  const reste = parties.length - 3
  return parties.slice(0, 3).join(', ') + (reste > 0 ? ` et ${reste} autre${reste > 1 ? 's' : ''} partie${reste > 1 ? 's' : ''}` : '')
}

/** Ouvertures du lien. Zéro ouverture vue ne prouve pas que le client n'a pas lu. */
function ouvertures(d, jour) {
  if (!d.nombre_vues) return "Pas d'ouverture vue"
  const vu = `Ouvert ${d.nombre_vues} fois`
  const quandVu = d.derniere_vue
    ? `${vu}, ${d.nombre_vues > 1 ? 'la dernière ' : ''}${quand(d.derniere_vue, jour)}` : vu
  return d.parties_lues.length ? `${quandVu}. A lu : ${lues(d.parties_lues)}` : quandVu
}

export function suiviDevis(d, jour) {
  if (d.message_prepare_le) return prepare(d.message_prepare_le, jour)
  const vues = ouvertures(d, jour)
  return d.derniere_relance ? `${vues}. Relancé le ${dateCourte(d.derniere_relance, jour)}` : vues
}
