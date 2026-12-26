import { compte, jour, libre, lieu, nomCourt, quantite } from '../../commun/mots'

/* Stock L5 — les règles d'un comptage, communes au bureau et au téléphone. Rien n'est calculé qui ne soit
   servi : une valeur absente rend `null` et l'écran omet sa zone. */

/* Les codes du serveur (échantillon comptage_par_lieu.json) et leurs mots, dans l'ordre des boutons. */
export const RAISONS = {
  manque: [['sortie_oubliee', 'Sortie pas notée'], ['casse', 'Cassé'], ['perte', 'Perdu ou volé'],
    ['erreur_de_comptage_precedent', 'Mal compté avant'], ['autre', 'Je ne sais pas']],
  surplus: [['retour_oublie', 'Retour pas noté'], ['entree_oubliee', 'Réception mal notée'],
    ['erreur_de_comptage_precedent', 'Mal compté avant'], ['autre', 'Je ne sais pas']],
}
export const nomRaison = (sens, code) => RAISONS[sens]?.find(([c]) => c === code)?.[1] ?? null

/** L'écart d'une ligne comptée ; `null` tant qu'elle n'est pas comptée (l'attendu reste caché). */
export function ecartDe(l) {
  if (!l?.compte) return null
  if (l.ecart !== null && l.ecart !== undefined) return l.ecart
  if (l.quantite_theorique === null || l.quantite_theorique === undefined) return null
  return l.quantite_comptee - l.quantite_theorique
}
/** Un stock négatif se dit comme sur Mouvements : « 0, il en manque 8 ». */
export function stockDit(valeur, unite = '') {
  const { disponible, manque } = libre(valeur)
  return manque ? `${quantite(disponible, unite)}, il en manque ${quantite(manque, unite)}` : quantite(valeur, unite)
}
export const sensDe = (ecart) => (ecart < 0 ? 'manque' : 'surplus')
export const motEcart = (ecart, unite = '') => (ecart < 0 ? `il en manque ${quantite(-ecart, unite)}` : `${quantite(ecart, unite)} de plus`)
export const signe = (n, unite = '') => `${n > 0 ? '+' : '−'}${quantite(Math.abs(n), unite)}`
/* Au milieu d'une phrase, un nom de métier perd sa majuscule ; une marque la garde. */
const METIER = /^(Panneau|Onduleur|Batterie|Variateur|Coffret|Connecteur|Rail|Crochet|Pompe|Disjoncteur|Parafoudre|Sectionneur|Compteur|Structure|Câble)\b/
export const enPhrase = (nom, rang) => (rang && METIER.test(nom) ? nom[0].toLowerCase() + nom.slice(1) : nom)

/** La case lue dans `rangement` (« allée B, B1 » se dit « B1 » sur la feuille) ; `null` s'il n'est pas servi. */
export const codeCase = (article) => article?.rangement?.split(', ').pop() ?? null
export const nomDit = (article, ligne) => nomCourt(article) || ligne.designation

/** Les écarts qui restent à appliquer. */
export const aAppliquer = (lignes) => lignes.filter((l) => ecartDe(l) && !l.applique_le)

const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const morceaux = (iso) => /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
export function jourCourt(iso) {
  const m = morceaux(iso)
  return m ? `${+m[3]} ${MOIS_COURTS[+m[2] - 1]}` : null
}
const joursDepuis = (iso, auj) => {
  const [a, b] = [morceaux(iso), morceaux(auj)]
  if (!a || !b) return null
  return Math.round((Date.UTC(+b[1], +b[2] - 1, +b[3]) - Date.UTC(+a[1], +a[2] - 1, +a[3])) / 86400000)
}
const LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
/** « Lundi 28 décembre ». */
export function jourEntier(auj) {
  const mot = jour(auj, { relatif: false, auj })
  const m = morceaux(auj)
  return mot && m ? `${mot[0].toUpperCase()}${mot.slice(1)} ${LONGS[+m[2] - 1]}` : null
}

/** Les deux lignes d'une tuile de lieu (lieux_stock.json). */
export function textesLieu(l, auj, heure) {
  const encours = l.comptage_en_cours
  if (encours) {
    const chiffres = encours.comptes !== undefined && encours.total !== undefined ? `, ${encours.comptes} sur ${encours.total}` : ''
    const qui = [encours.par, encours.depuis ? `depuis ${heure(encours.depuis)}` : null].filter(Boolean).join(', ')
    return [`En cours${chiffres}`, qui || null]
  }
  const d = l.dernier_comptage
  if (!d) return ['Jamais compté', 'à compter en premier']
  const ecarts = d.ecarts === null || d.ecarts === undefined ? null : d.ecarts === 0 ? 'aucun écart' : compte(d.ecarts, 'écart')
  const n = joursDepuis(d.date, auj)
  return [[jourCourt(d.date), ecarts].filter(Boolean).join(', '), n === null ? null : n === 0 ? "aujourd'hui" : `il y a ${compte(n, 'jour')}`]
}

/** « Allée B, dépôt » ; le seul nom du lieu quand l'intitulé le répète. */
export function titreComptage(s) {
  const ou = lieu(s.emplacement_nom)
  if (!s.intitule || s.intitule === s.emplacement_nom || s.intitule === ou) return ou || s.reference
  return ou ? `${s.intitule}, ${ou[0].toLowerCase()}${ou.slice(1)}` : s.intitule
}
export const compteurs = (lignes) => ({
  total: lignes.length,
  comptes: lignes.filter((l) => l.compte).length,
  ecarts: lignes.filter((l) => ecartDe(l)).length,
})
export const personnes = (lignes) => [...new Set(lignes.map((l) => l.compte_par).filter(Boolean))]
