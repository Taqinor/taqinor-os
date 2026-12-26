import { compte, jour, majuscule, pluriel, quantite } from '../../commun/mots'
import { genreArticle } from '../../dessin/genreArticle'

/* « Aujourd'hui » : les phrases, faites des seules valeurs servies par la lecture. */

/** « Pompe OSP 7,5 CV » → « pompe OSP 7,5 CV » ; un sigle ou une marque en tête reste tel quel. */
export const enMinuscule = (nom = '') => (/^\p{Lu}\p{Ll}/u.test(nom) ? nom[0].toLowerCase() + nom.slice(1) : nom)

/** Le premier mot du nom prend le pluriel : « panneau Jinko » → « panneaux Jinko ». */
const auPluriel = (nom) => nom.replace(/^\p{L}+/u, (m) => (/[sxz]$/.test(m) ? m : /(au|eu)$/.test(m) ? `${m}x` : `${m}s`))

/** 72, 'u', « Panneau Jinko 710 Wc » → « 72 panneaux Jinko 710 Wc ». */
export function article(valeur, unite, nom) {
  const q = quantite(valeur, unite)
  if (q === null) return enMinuscule(nom)
  if (q.includes(' ') && unite && q.endsWith(` ${unite}`)) return `${q} de ${enMinuscule(nom)}`
  return `${q} ${Number(valeur) >= 2 ? auPluriel(enMinuscule(nom)) : enMinuscule(nom)}`
}
export const liste = (articles = []) => articles.map((a) => article(a.reste, a.unite, a.nom)).join(', ')

const GENERIQUES = { panneau: 'panneau', onduleur: 'onduleur', batterie: 'batterie', cable: 'câble', coffret: 'coffret', connecteur: 'connecteur', pompe: 'pompe', variateur: 'variateur', crochet: 'crochet', rail: 'rail' }
/** Ce qui est resté dans la camionnette, en mots courts : « 6 rails », « 40 m de câble ». */
export const rendu = (a) => article(a.quantite, a.unite, GENERIQUES[genreArticle(a)] ?? a.nom)

/** « d'Atlas Solaire », « de Métal Toiture ». */
export const de = (nom = '') => (/^[aeiouyàâéèêîôûh]/i.test(nom) ? `d'${nom}` : `de ${nom}`)
export const equipe = (nom) => (!nom ? null : /^équipe /i.test(nom) ? nom : `Équipe ${nom}`)

/** « lundi 28 décembre » (jour du Maroc). */
export const jourComplet = (instant) => new Date(instant).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Casablanca' })

/** « Commencé par Omar : 3 articles prêts sur 5. » */
export function avancement({ commence_par: par, articles_prets: prets, articles_total: total }) {
  if (total == null) return null
  const fait = prets > 0 ? `${compte(prets, 'article')} ${pluriel(prets, 'prêt')} sur ${total}.` : `${compte(total, 'article')} à préparer.`
  return par ? `Commencé par ${par} : ${fait}` : majuscule(fait)
}

export const manques = (c) => (c.manque ?? []).filter((m) => m?.designation)

/** Les lignes de la carte de gauche, rangées par urgence. `auj` = jour du serveur (« AAAA-MM-JJ »). */
export function ranger({ en_retard: retards, livraisons, a_charger: charger, a_rendre: rendre }, auj) {
  const lendemain = new Date(Date.parse(`${auj}T12:00:00Z`) + 86400000).toISOString().slice(0, 10)
  const aujourdhui = []
  const apres = []
  for (const l of livraisons ?? []) {
    (l.date_prevue <= auj ? aujourdhui : apres).push({ genre: 'livraison', cle: `l${l.bon_commande_id}`, date: l.date_prevue, ...l })
  }
  for (const c of charger ?? []) {
    const date = c.installation?.date_pose
    const maintenant = !c.charge && !manques(c).length && (!date || date <= lendemain)
    ;(maintenant ? aujourdhui : apres).push({ genre: 'chantier', cle: `c${c.installation?.id}`, date, ...c })
  }
  for (const r of rendre ?? []) aujourdhui.push({ genre: 'rendre', cle: `r${r.installation_id}-${r.emplacement?.id}`, ...r })
  apres.sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.genre === 'chantier' ? -1 : 1) - (b.genre === 'chantier' ? -1 : 1))
  return {
    retard: (retards ?? []).map((r) => ({ genre: 'retard', cle: `x${r.bon_commande_id}`, ...r })),
    aujourdhui,
    apres,
    jour: (iso, options) => jour(iso, { auj, ...options }),
  }
}
