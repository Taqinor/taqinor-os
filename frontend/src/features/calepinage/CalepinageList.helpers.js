// ENF22 — helpers extraits de CalepinageList.jsx (react-refresh/only-export-components) : le fichier composant n'exporte plus que des composants.

import { formatNumber } from '../../lib/format'
import { fuseauMaroc, heureMaroc, todayLocalIso } from '../../lib/dateLocale'

/* ACAL197 — LES STATUTS SERVIS (contrat `calepinage_liste.json`,
   `statuts_publies`) : le filtre les propose TOUJOURS, pas seulement ceux de la
   page courante. Gardée par un vitest contre l'échantillon de contrat. */
export const STATUTS_CALEPINAGE = [
  ['brouillon', 'Brouillon'],
  ['valide', 'Validé'],
  ['perime', 'Périmé'],
  ['refuse', 'Refusé'], // ACON28 — dernière décision d'approbation : un refus
]

/* Maquette « Liste » — la pastille d'état de chaque carte : classes sur les
   JETONS du thème (jamais une couleur littérale), pictogramme par état. */
export const STYLE_STATUT = {
  brouillon: 'bg-muted text-muted-foreground',
  valide: 'bg-success/10 text-success-text',
  perime: 'bg-warning/15 text-warning-text',
  refuse: 'bg-destructive/10 text-destructive',
}

/* Lot 69 — les pastilles de la maquette « Liste » v2 : l'étape commerciale servie (`etape_commerciale`).
   « Périmé » et « Refusé » (statut du calepinage) restent atteignables par le filtre « Statut » de « Filtres ». */
export const ETAPES_PUCES = [
  ['brouillon', 'Brouillon'],
  ['pret_a_envoyer', 'Prêt à envoyer'],
  ['devis_envoye', 'Devis envoyé'],
  ['signe', 'Signé'],
]

export const STYLE_ETAPE = {
  brouillon: 'bg-muted text-muted-foreground',
  pret_a_envoyer: 'bg-success/10 text-success-text',
  devis_envoye: 'bg-info/10 text-info',
  signe: 'bg-foreground text-background',
}

/** ACAL1310 — la pastille d'une carte dit la MÊME étape, avec le même libellé, que les pastilles qui comptent et
    filtrent. « Périmé » et « Refusé » (statut servi) s'ajoutent en alerte : ils ne remplacent pas l'étape. */
export function etatCarte(ligne) {
  const cle = ligne?.etape_commerciale
  const libelle = ETAPES_PUCES.find(([valeur]) => valeur === cle)?.[1] || null
  const alerte = (ligne?.statut === 'perime' || ligne?.statut === 'refuse') ? (ligne?.statut_libelle || null) : null
  if (!libelle && !alerte) return null
  return { cle, libelle, alerte, style: alerte ? STYLE_STATUT[ligne.statut] : STYLE_ETAPE[cle] }
}

const FR = (valeur, decimales) => formatNumber(Number(valeur), { decimals: decimales })

/** « JJ/MM » à l'heure du Maroc, l'année en plus quand ce n'est pas celle du jour ; '' pour un instant illisible. */
function jourMoisMaroc(instant, maintenant) {
  const d = new Date(instant || NaN)
  if (Number.isNaN(d.getTime())) return ''
  const [an, mois, jour] = todayLocalIso(d, fuseauMaroc(d)).split('-')
  const cetteAnnee = todayLocalIso(maintenant, fuseauMaroc(maintenant)).startsWith(an)
  return `${jour}/${mois}${cetteAnnee ? '' : `/${an}`}`
}

/** « 6,96 kWc · 12 panneaux · 11 480 kWh/an, simulation du 02/10 » — CHAQUE morceau seulement quand
    le serveur le sert (`kwc`, `layout_nb_panneaux`, `production_kwh_an`), jamais un chiffre fabriqué.
    La liste ne juge pas toute la simulation : son kWh/an n'est JAMAIS écrit nu, il porte la date de son
    calcul (`production_calculee_le`), à défaut « simulation non vérifiée ». Rend `[{ texte, fort }]` ; le kWc (`fort`) porte aussi `nombre` et `unite`,
    dessinés en grand chiffre et petite unité (langage v2). */
export function morceauxMesures(ligne, maintenant = new Date()) {
  const morceaux = []
  const kwc = ligne?.kwc
  if (typeof kwc === 'number' && kwc > 0) {
    morceaux.push({ texte: `${FR(kwc, 2)} kWc`, fort: true, nombre: FR(kwc, 2), unite: 'kWc' })
  }
  const nb = ligne?.layout_nb_panneaux
  if (typeof nb === 'number' && nb > 0) morceaux.push({ texte: `${nb} panneau${nb > 1 ? 'x' : ''}`, fort: false })
  const prod = ligne?.production_kwh_an
  if (typeof prod === 'number' && prod > 0) {
    const jour = jourMoisMaroc(ligne?.production_calculee_le, maintenant)
    morceaux.push({ texte: `${FR(prod, 0)} kWh/an, simulation ${jour ? `du ${jour}` : 'non vérifiée'}`, fort: false })
  // Une simulation existe mais ne décrit plus le dossier : le serveur n'en sert pas le chiffre
  // (`production_kwh_an` nul) et le dit — la carte aussi, jamais un ancien chiffre muet.
  } else if (ligne?.production_nature === 'simulation_perimee') {
    morceaux.push({ texte: 'simulation à refaire', fort: false })
  }
  return morceaux
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre']
/* P94-08 — le jour lu au Maroc, comme sur les documents, jamais dans le fuseau du poste. */
const jourDe = (d) => new Date(todayLocalIso(d, fuseauMaroc(d))) // minuit UTC de ce jour

/** « Modifié aujourd'hui à 14:41 » · « Modifié hier à 17:20 » · « Modifié 18 novembre »
    (l'année s'ajoute hors de l'année courante). `null` sans date servie. */
export function modifieDe(iso, maintenant = new Date()) {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return null
  const ecart = Math.round((jourDe(maintenant) - jourDe(d)) / 86400000)
  if (ecart === 0) return `Modifié aujourd'hui à ${heureMaroc(d)}`
  if (ecart === 1) return `Modifié hier à ${heureMaroc(d)}`
  const jour = jourDe(d)
  const an = jour.getUTCFullYear()
  const annee = an === jourDe(maintenant).getUTCFullYear() ? '' : ` ${an}`
  return `Modifié ${jour.getUTCDate()} ${MOIS[jour.getUTCMonth()]}${annee}`
}

/** Initiales (2 lettres au plus) d'un nom complet ; `null` sans nom. */
export function initiales(nom) {
  // Des lettres seulement : une parenthèse ou un chiffre ne fait pas une initiale.
  const lettres = String(nom || '').split(/\s+/).map((m) => m.match(/\p{L}/u)?.[0]).filter(Boolean)
  if (!lettres.length) return null
  return lettres.slice(0, 2).join('').toUpperCase()
}

/** La ville de la carte : celle du lead (ACAL1750 — `client_apercu` n'a plus de ville, le client n'en a pas). */
export const villeDe = (ligne) => ligne?.lead?.ville || null

/** Ce que la carte dit du projet, comme une personne le lit (maquette « Liste » :
    « Villa Bennani » puis « Casablanca ») : le NOM du client rattaché (à défaut celui du
    lead) en titre, la ville dessous ; le nom propre du calepinage (technique) descend en
    petit seulement quand il diffère. Sans rattachement, le nom propre reste le titre. */
export function identiteCarte(ligne) {
  const lie = ligne?.client_apercu?.nom || ligne?.client?.nom || ligne?.lead?.nom || null
  const propre = ligne?.nom || ligne?.reference || 'Calepinage'
  return { titre: lie || propre, ville: villeDe(ligne), propre: lie && lie !== propre ? propre : null }
}

/** Vrai quand les pixels d'un aperçu (RGBA, échantillon réduit) sont TOUS blancs ou
    transparents : un rendu qui n'a rien dessiné — mieux vaut « Aucun aperçu ». */
export function apercuVide(rgba) {
  if (!rgba || !rgba.length) return false
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const [r, g, b, a] = [rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3]]
    if (a > 8 && (r < 245 || g < 245 || b < 245)) return false
  }
  return true
}

/** ACAL1333 — le signal du pied de carte, lu sur le verdict « Prêt à envoyer ? » RANGÉ :
    « N points à régler » (N > 0), « À relire » quand le document a changé depuis, sinon rien
    (jamais lu, ou rien à régler : aucun signal inventé). */
export function signalCarte(ligne) {
  const n = ligne?.points_a_regler
  if (typeof n === 'number' && n > 0) return { ton: 'regler', texte: `${n} point${n > 1 ? 's' : ''} à régler` }
  if (ligne?.points_a_regler_perime === true) return { ton: 'relire', texte: 'À relire' }
  return null
}

/** ACAL1336 — `apercu_toit` servi (`{viewBox, contours: [[[x, y], …]]}`, 0 à 100) → `{viewBox,
    contours: ['x,y x,y …']}` pour des `<polygon>` ; `null` sans tracé lisible (un contour de moins
    de trois points lisibles est ignoré). Aucune mise à l'échelle ici : le serveur l'a faite. */
export function traceDuToit(apercu) {
  const lisible = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])
  const contours = (Array.isArray(apercu?.contours) ? apercu.contours : [])
    .map((c) => (Array.isArray(c) ? c.filter(lisible) : []))
    .filter((c) => c.length >= 3)
    .map((c) => c.map(([x, y]) => `${x},${y}`).join(' '))
  return contours.length ? { viewBox: apercu.viewBox || '0 0 100 100', contours } : null
}

/** « 6 projets » / « 1 projet » / « 0 projet » (le français n'accorde qu'au-delà de 1). */
export const nombreProjets = (n) => `${n} projet${n > 1 ? 's' : ''}`
