import { compte, decaler, jour, majuscule, nomCourt, nombreDe, pluriel, uniteDe } from '../../commun/mots'
import { genreArticle } from '../../dessin/genreArticle'

/* « Aujourd'hui » : les phrases, faites des seules valeurs servies par la lecture. */

/* Une section en panne se dit à sa place, avec ces mots. */
export const PANNES = {
  en_retard: "Les commandes en retard n'ont pas pu se charger.",
  livraisons: "Les livraisons n'ont pas pu se charger.",
  a_charger: "Les chargements n'ont pas pu se charger.",
  a_rendre: "Les retours de chantier n'ont pas pu se charger.",
  sans_chargement: "Vos chantiers sans chargement n'ont pas pu se charger.",
  comptages: "Les comptages n'ont pas pu se charger.",
  comptage_initial: "Le comptage de départ n'a pas pu se charger.",
  a_verifier: "Les points à vérifier n'ont pas pu se charger.",
  demandes: "Les demandes des équipes n'ont pas pu se charger.",
  a_commander: "À commander n'a pas pu se charger.",
}
/* Qui dit quoi : les deux cartes du bureau, puis les deux accueils du téléphone. */
export const A_GAUCHE = ['en_retard', 'livraisons', 'a_charger', 'a_rendre']
export const A_DROITE = ['comptage_initial', 'comptages', 'a_verifier', 'demandes']
export const AU_MAGASIN = [...A_GAUCHE, 'comptages', 'comptage_initial']
export const AU_TECHNICIEN = ['a_charger', 'a_rendre', 'sans_chargement', 'demandes']

/** Le nom au milieu d'une phrase : « onduleur Deye 12 kW ». Seuls les mots de métier perdent leur majuscule. */
export function dansLaPhrase(a) {
  const dit = nombreDe(1, { ...a, unite: '' })
  return dit.startsWith('1 ') && !dit.startsWith('1 × ') ? dit.slice(2) : nomCourt(a)
}
export const liste = (articles = []) => articles.map((a) => nombreDe(a.reste, a)).join(', ')

const GENERIQUES = { panneau: 'Panneau', onduleur: 'Onduleur', batterie: 'Batterie', cable: 'Câble', coffret: 'Coffret', connecteur: 'Connecteur', pompe: 'Pompe', variateur: 'Variateur', crochet: 'Crochet', rail: 'Rail' }
/** Ce qui est resté dans la camionnette, en mots courts : « 6 rails », « 40 m de câble ». */
export function rendu(a) {
  const mot = GENERIQUES[genreArticle(a)]
  return nombreDe(a.quantite, mot ? { nom: mot, unite: uniteDe(a) } : a)
}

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

export const manques = (c) => (c.manque ?? []).filter((m) => m?.nom)

/** Où en est la commande de ce qui manque, d'après les clés servies ; `null` = rien de servi. */
export function suiteManque(m, datePose, dire, qui = null) {
  const le = (iso) => dire(iso, { relatif: false })
  // Arrivée après la pose : la phrase garde la date de pose et l'équipe, pour que le retard se voie.
  const apres = (iso) => (iso && datePose && iso > datePose ? `, après la pose du ${le(datePose)}${qui ? `, ${qui}` : ''}` : '')
  if (m.commande === 'non') {
    if (!m.au_plus_tot) return 'Pas encore commandé.'
    const pose = m.au_plus_tot === datePose ? ', le jour de la pose' : apres(m.au_plus_tot)
    return `Pas encore commandé. Commandé aujourd'hui, il arrive au plus tôt ${le(m.au_plus_tot)}${pose}.`
  }
  if (m.commande === 'brouillon') return 'Commande en brouillon, pas encore envoyée.'
  if (m.commande === 'envoyee') return m.arrivee_prevue ? `Commande envoyée, attendue ${le(m.arrivee_prevue)}${apres(m.arrivee_prevue)}.` : 'Commande envoyée.'
  return null
}

/** Les lignes de la carte de gauche, rangées par urgence. `auj` = jour du serveur (« AAAA-MM-JJ »). */
export function ranger({ en_retard: retards, livraisons, a_charger: charger, a_rendre: rendre }, auj) {
  const lendemain = decaler(auj, 1)
  const aujourdhui = []
  const apres = []
  const enRetard = (retards ?? []).map((r) => ({ genre: 'retard', cle: `x${r.bon_commande_id}`, ...r }))
  // La pose du jour passe devant les livraisons.
  const duJour = []
  for (const l of livraisons ?? []) {
    (l.date_prevue <= auj ? aujourdhui : apres).push({ genre: 'livraison', cle: `l${l.bon_commande_id}`, date: l.date_prevue, ...l })
  }
  for (const c of charger ?? []) {
    const date = c.installation?.date_pose
    // Posé aujourd'hui ou avant : toujours « Aujourd'hui ». Demain : seulement s'il reste à charger.
    const aCharger = !c.charge && !manques(c).length
    const jourPose = c.jour === 'aujourdhui' || (date && date <= auj)
    const maintenant = date ? date <= auj || (aCharger && date <= lendemain) : aCharger
    const groupe = c.jour === 'en_retard' ? enRetard : jourPose ? duJour : maintenant ? aujourdhui : apres
    groupe.push({ genre: 'chantier', cle: `c${c.installation?.id}`, date, ...c })
  }
  for (const r of rendre ?? []) aujourdhui.push({ genre: 'rendre', cle: `r${r.installation_id}-${r.emplacement?.id}`, ...r })
  apres.sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.genre === 'chantier' ? -1 : 1) - (b.genre === 'chantier' ? -1 : 1))
  return {
    retard: enRetard,
    aujourdhui: [...duJour, ...aujourdhui],
    apres,
    jour: (iso, options) => jour(iso, { auj, ...options }),
  }
}

/* `null` = le serveur refuse la section à ce compte (sauf panne, dite à part). Le nom commun quand tout le
   groupe est refusé, sinon le nom de la seule section refusée. « À commander » le dit dans sa propre carte. */
const GROUPES = [
  ['Achats', [['en_retard', 'Commandes en retard'], ['livraisons', 'Livraisons attendues']]],
  ['Chargements', [['a_charger', 'Chargements'], ['a_rendre', 'Retours de chantier']]],
  ['Comptages', [['comptages', 'Comptages']]],
  ['Points à vérifier', [['a_verifier', 'Points à vérifier']]],
]

export function interdits(donnees) {
  const refusee = ([cle]) => donnees[cle] === null && !donnees.sections_en_erreur?.includes(cle)
  return GROUPES.flatMap(([nom, sections]) => {
    const refusees = sections.filter(refusee)
    return refusees.length === sections.length ? [nom] : refusees.map(([, seul]) => seul)
  })
}
