// NT-13 — la pastille de la cloche ne compte que ce qu'on n'a pas encore VU.
// Les notifications enregistrées portent leur marque côté serveur (`vue_le`) ;
// les échéances CALCULÉES et les approbations n'ont pas de ligne en base : ce
// navigateur retient celles que la cloche ouverte a montrées.
import { cle } from '../../features/notifications/son'
import { retourCourt } from '../../lib/format'
import { safeGet, safeSet } from '../../lib/safeStorage'

const cleVues = (compte) => `taqinor:cloche-vues:${compte ?? ''}`
const RIEN = { cles: [], approbations: 0 }

export function lireVues(compte) {
  try {
    return { ...RIEN, ...JSON.parse(safeGet(cleVues(compte)) || '{}') }
  } catch {
    return RIEN
  }
}

/** Retient tout ce qui est affiché maintenant, et le rend. */
export function retenirVues(compte, cles, approbations) {
  const vues = { cles, approbations }
  safeSet(cleVues(compte), JSON.stringify(vues))
  return vues
}

/** Combien d'échéances et d'approbations sont apparues depuis. */
export function nonVues(cles, approbations, vues) {
  const connues = new Set(vues.cles)
  return cles.filter((c) => !connues.has(c)).length
    + Math.max(0, approbations - vues.approbations)
}

// VX208(a) — regroupe les notifications partageant le même `link` non vide :
// « 5 notifs même facture » ne doit plus faire 5 lignes mais UNE, pliée, avec
// son compteur. Les items sans `link` ne sont JAMAIS fusionnés (pas de fausse
// identité). `feed` est déjà trié du plus récent au plus ancien par le
// backend : la première occurrence rencontrée porte donc le titre le plus
// récent, conservé tel quel. `read` de l'entrée pliée n'est vrai que si
// TOUTES les occurrences sous-jacentes le sont (sinon elle reste « non lue »).
// NT-09 — seul le lien d'UN objet (`?id=12`, `/visites/12`) regroupe : deux alertes
// de stock qui ouvrent la même liste restent deux lignes.
const LIEN_D_UN_OBJET = /[=/][^=/?&]*\d/
export function regrouperParFiche(items) {
  const order = []
  const byKey = new Map()
  for (const n of items) {
    const key = LIEN_D_UN_OBJET.test(n.link || '') ? `link:${n.link}` : `id:${n.id}`
    const existing = byKey.get(key)
    if (existing) {
      existing.count += 1
      existing.ids.push(n.id)
      existing.read = existing.read && n.read
      // SEM-16 — « Terminé » les ferme toutes : la ligne nomme ce qu'elle réunit.
      // Le lundi, « Chraibi attend depuis 5 min » cachait « Ghita Chraibi, Tanger ».
      const nom = n.objet && n.objet !== existing.objet ? `${n.title} — ${n.objet}` : n.title
      if (n.title !== existing.title && !existing.aussi.includes(nom)) existing.aussi.push(nom)
    } else {
      const entry = { ...n, count: 1, ids: [n.id], aussi: [] }
      byKey.set(key, entry)
      order.push(entry)
    }
  }
  return order
}

const instant = (n) => Date.parse(n.created_at) || 0

/** `autres` remplacent ou rejoignent `lignes` : les clients à rappeler (L1),
 *  puis la plus récente d'abord. */
export function fusionner(lignes, autres) {
  const ids = new Set(autres.map((n) => n.id))
  return [...lignes.filter((n) => !ids.has(n.id)), ...autres]
    .sort((a, b) => Boolean(b.en_tete) - Boolean(a.en_tete) || instant(b) - instant(a) || b.id - a.id)
}

/** Les sections d'une vue. L1 — un client à rappeler reste en tête, même lu. */
export const sectionsDe = (lignes) => [
  ['À rappeler', lignes.filter((n) => n.en_tete)],
  ['Nouveau', lignes.filter((n) => !n.en_tete && !n.read)],
  ['Précédent', lignes.filter((n) => !n.en_tete && n.read)],
]

/** La ligne dont le geste est mis en avant. */
export const premiereNonLue = (sections) => sections.flatMap(([, l]) => l).find((n) => !n.read)

/** NT-35 — pendant la lecture : les lignes connues se mettent à jour sur place,
 *  les nouvelles et les répétitions attendent qu'on les demande. */
export function tenirAPart(connues, recues) {
  const parId = new Map(recues.map((n) => [n.id, n]))
  const avant = new Map(connues.map((n) => [n.id, n]))
  const arrivee = (n) => avant.get(n.id)?.created_at !== n.created_at
  return {
    lignes: connues.map((n) => {
      const fraiche = parId.get(n.id)
      return fraiche && !arrivee(fraiche) ? fraiche : n
    }),
    arrivees: recues.filter(arrivee),
  }
}

/** Envoie `geste(id)` pour chaque notification d'une ligne, la première d'abord :
 *  un refus se dit une seule fois, et rien n'est fait à moitié. */
export const pourChacune = (ids, geste) => geste(ids[0])
  .then(() => Promise.all(ids.slice(1).map((id) => geste(id))))

/** Le texte sous le titre d'une ligne : la phrase du serveur ; sinon ce que le
 *  titre (remplacé par le nom du dossier) disait, puis le texte servi. Rien de
 *  ce que le serveur a écrit ne disparaît : trop long, il se coupe à l'écran. */
export function texteDe(n) {
  if (n.phrase) return n.phrase
  const corps = String(n.body || '').split('\n').map((l) => l.trim()).filter(Boolean).join(' ')
  if (!n.objet || corps.startsWith(n.title)) return corps
  return [n.title, corps].filter(Boolean).join(/[.!?]$/.test(n.title) ? ' ' : ' : ')
}

/** « Terminé » range le rappel, pas la tâche : il ne faut pas laisser croire l'inverse. */
export const messageTermine = (n) => (n.event_type === 'taches_rappel'
  ? `${avecNom('Rappel rangé', n)} La tâche reste à faire.` : avecNom('Terminé', n))

export const messageReporte = (n, c) => `${avecNom('Reporté', n)} ${c.libelle}, ${retourCourt(c.quand)}.`

/** La bulle d'un geste dit sur quoi il a porté. */
export function avecNom(debut, n) {
  const nom = String(n.objet || n.title || '').replace(/[.!?\s]+$/, '')
  return nom ? `${debut} : ${nom}.` : `${debut}.`
}

/** Un seul identifiant : la bulle suivante remplace la précédente. */
export const BULLE = { id: 'notification-geste' }

const TAPE_MS = 500

/** Une tape = une carte. `retiree()` quand une carte s'en va ; `filtrer`
 *  (onClickCapture) ignore la tape qui suit. Le clavier (`detail` 0) passe. */
export function uneTapeUneCarte() {
  let quand = -Infinity
  return {
    retiree: () => { quand = Date.now() },
    filtrer: (e) => {
      if (!e.detail || Date.now() - quand >= TAPE_MS || !e.target.closest('[data-ligne] button, .nb-approbation button')) return
      e.preventDefault()
      e.stopPropagation()
    },
  }
}

/** Ce que dit l'arrivée, à l'écran et au lecteur d'écran : le dossier et la
 *  phrase s'il y en a une, leur nombre s'il y en a plusieurs. */
export function annonceArrivee(recues, connues = new Set()) {
  const neuves = recues.filter((n) => !n.read && !connues?.has(cle(n)))
  if (neuves.length > 1) return [`${neuves.length} nouvelles notifications`]
  const [n] = neuves
  return n
    ? ['Nouvelle notification', { description: [n.objet || n.title, texteDe(n)].filter(Boolean).join(' : ') }]
    : ['Nouvelle notification']
}
