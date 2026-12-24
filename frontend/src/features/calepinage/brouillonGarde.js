/* ============================================================================
   LE BROUILLON PROPOSÉ, GARDÉ TANT QUE L'UTILISATEUR N'A PAS CHOISI (constats 3, 4 et 10).
   ----------------------------------------------------------------------------
   Le travail courant s'écrit sous UNE clé locale et UNE place serveur (`brouillon.js`, `brouillonServeur.js`) : ce sont
   aussi celles du brouillon que le bandeau propose. Avant, le premier geste écrasait donc le proposé. Ici :

   * EN ATTENTE — à l'ouverture, les brouillons que la prochaine écriture détruirait (la clé courante, la copie serveur)
     sont retenus en mémoire : ouvrir sans rien toucher n'écrit rien ;
   * RANGÉ À PART — juste avant la première écriture (ou l'effacement qui suit un enregistrement), ils sont copiés sous
     `calepinage_brouillon_garde:<calepinage>:<utilisateur>:<horodatage>`, dans ce seul navigateur (le stockage miroir
     n'envoie pas ces clés). Le travail courant garde ainsi son filet normal, local et serveur ;
   * SUIVI — le brouillon sur lequel l'atelier a démarré (« Reprendre »), et ceux écrits depuis, ne sont pas « non
     choisis » : le travail qui les continue les remplace, un enregistrement les efface ;
   * LIGNÉE — chaque brouillon écrit retient les dates des états qu'il a remplacés (`remplace`, dans ce seul navigateur).
     Un état plus ancien du MÊME travail (la copie serveur en retard d'un envoi, une copie à part) se reconnaît ainsi : il
     suit le sort de ce travail, il n'est jamais reproposé. Sans cette preuve (écrit par un autre appareil), il est gardé.

   Un brouillon se reconnaît à son HORODATAGE. Aucune dépendance (ni DOM, ni autre module) : testé par `brouillon.test.mjs`.
   ========================================================================== */
const PREFIXE_BROUILLON = 'calepinage_brouillon'
const PREFIXE_GARDE = 'calepinage_brouillon_garde'

const suffixe = ({ calepinageId, utilisateurId }) => `${calepinageId ?? 'sans-id'}:${utilisateurId ?? 'anonyme'}`
const prefixeGarde = (ids) => `${PREFIXE_GARDE}:${suffixe(ids)}:`

function clesCommencantPar(storage, prefixe) {
  const cles = []
  try {
    for (let i = 0; i < (storage?.length ?? 0); i += 1) {
      const cle = storage.key(i)
      if (typeof cle === 'string' && cle.startsWith(prefixe)) cles.push(cle)
    }
  } catch { return [] }
  return cles
}

function lire(storage, cle) {
  try {
    const valeur = JSON.parse(storage.getItem(cle))
    return valeur && typeof valeur === 'object' && valeur.layout != null && 'horodatage' in valeur ? valeur : null
  } catch { return null }
}

/* La lignée d'un brouillon : bornée (les états les plus récents), absente quand il ne remplace rien. */
const LIGNEE_MAX = 500
export const champRemplace = (remplace) => (Array.isArray(remplace) && remplace.length ? { remplace: [...remplace].sort().slice(-LIGNEE_MAX) } : {})
/** Les dates de CE brouillon : la sienne et celles des états plus anciens du même travail. */
export const datesDeLignee = (brouillon) => [brouillon?.horodatage, ...(Array.isArray(brouillon?.remplace) ? brouillon.remplace : [])].filter(Boolean)

/** Range `brouillon` à part (`base` : l'empreinte sur laquelle il a été écrit). `false` si le stockage refuse. */
export function mettreDeCote(storage, ids, { layout, horodatage, etape, base, remplace }) {
  if (!storage) return false
  try {
    storage.setItem(`${prefixeGarde(ids)}${horodatage}`, JSON.stringify({ layout, horodatage, base: base ?? null, ...(etape ? { etape } : {}), ...champRemplace(remplace) }))
    limiterGardes(storage, ids, horodatage)
    return true
  } catch { return false }
}

/* Trois copies à part au plus : la plus ANCIENNE part — jamais celle qu'on vient de ranger, ni celle que le bandeau propose
   (la plus récente reste donc toujours). */
const GARDES_MAX = 3
function limiterGardes(storage, ids, rangee) {
  const intouchables = new Set([rangee, ouverture(ids).proposee])
  const dates = lireGardes(storage, ids).map((b) => b.horodatage).sort().reverse()
  const place = GARDES_MAX - dates.filter((date) => intouchables.has(date)).length
  dates.filter((date) => !intouchables.has(date)).slice(place).forEach((date) => storage.removeItem(`${prefixeGarde(ids)}${date}`))
}

/** Les brouillons rangés à part pour ce calepinage et ce compte : `{layout, horodatage, base, etape?, remplace?}`. */
export function lireGardes(storage, ids) {
  return clesCommencantPar(storage, prefixeGarde(ids)).map((cle) => lire(storage, cle)).filter(Boolean)
}

/* Toutes les clés de ce navigateur qui portent un brouillon de ce calepinage : rangés à part, et sous une clé de brouillon. */
const clesDesCopies = (storage, ids) => [prefixeGarde(ids), `${PREFIXE_BROUILLON}:${suffixe(ids)}:`].flatMap((p) => clesCommencantPar(storage, p))

/** Tous les brouillons de ce calepinage et de ce compte dans ce navigateur, où qu'ils soient rangés. */
export const lireCopies = (storage, ids) => clesDesCopies(storage, ids).map((cle) => lire(storage, cle)).filter(Boolean)

/**
 * Retire du stockage LOCAL toutes les copies des brouillons datés de `horodatages` : rangées à part, et sous les clés de
 * brouillon (sauf `sauf`). Jamais un autre brouillon ; jamais d'envoi au serveur (`removeLocal` du miroir).
 */
export function retirerCopies(storage, ids, horodatages, { sauf = null } = {}) {
  const vises = new Set(horodatages)
  if (!storage || vises.size === 0) return
  for (const cle of clesDesCopies(storage, ids)) {
    if (cle === sauf || !vises.has(lire(storage, cle)?.horodatage)) continue
    try { (storage.removeLocal ?? storage.removeItem).call(storage, cle) } catch { return }
  }
}

/* L'état de CETTE ouverture de l'atelier, par calepinage et par compte : remis à neuf à chaque ouverture. */
const ouvertures = new Map()
const ouverture = (ids) => {
  const cle = suffixe(ids)
  if (!ouvertures.has(cle)) ouvertures.set(cle, { enAttente: new Map(), suivis: new Set(), aEcrit: false, proposee: null })
  return ouvertures.get(cle)
}

export const ouvrirGarde = (ids) => { ouvertures.delete(suffixe(ids)) }

/** Le travail de cette ouverture CONTINUE ce brouillon (repris au départ, ou écrit par elle : `ecrit`). */
export function suivre(ids, horodatage, { ecrit = false } = {}) {
  const etat = ouverture(ids)
  if (ecrit) etat.aEcrit = true
  if (!horodatage) return
  etat.suivis.add(horodatage)
  etat.enAttente.delete(horodatage)
}
/** Le bandeau propose ce brouillon : sa copie à part ne part pas pour faire de la place. */
export const proteger = (ids, horodatage) => { ouverture(ids).proposee = horodatage ?? null }
export const horodatagesSuivis = (ids) => [...ouverture(ids).suivis]

/** Le travail continué par cette ouverture emporte ses états PLUS ANCIENS (`remplace`) : eux aussi sont suivis. */
export function suivreLignees(storage, ids) {
  const { suivis } = ouverture(ids)
  if (!storage || suivis.size === 0) return
  for (const copie of lireCopies(storage, ids)) {
    if (suivis.has(copie.horodatage)) datesDeLignee(copie).forEach((date) => suivre(ids, date))
  }
}

/* Les dates remplacées par un brouillon lui-même GARDÉ (à part, ou en attente de l'être) : inutile de les garder aussi. */
const datesRemplacees = (brouillons) => new Set(brouillons.flatMap(({ remplace }) => (Array.isArray(remplace) ? remplace : [])))

/** Un brouillon non choisi que la prochaine écriture détruirait : à ranger à part avant elle — tout de suite (dans
    `storage`) quand cette ouverture a déjà écrit (la copie serveur, lue sans retarder l'ouverture, peut arriver après). */
export function mettreEnAttente(ids, brouillon, storage = null) {
  const etat = ouverture(ids)
  if (brouillon?.layout == null || etat.suivis.has(brouillon.horodatage)) return
  if (storage && datesRemplacees(lireGardes(storage, ids)).has(brouillon.horodatage)) return
  if (etat.aEcrit && storage && mettreDeCote(storage, ids, brouillon)) return
  etat.enAttente.set(brouillon.horodatage, brouillon)
}
export const oublierEnAttente = (ids, horodatage) => ouverture(ids).enAttente.delete(horodatage)

/** Range à part tout ce qui attend. `false` dès qu'un rangement échoue : l'appelant ne doit alors RIEN écraser. */
export function rangerEnAttente(storage, ids) {
  const { enAttente } = ouverture(ids)
  const remplacees = datesRemplacees([...enAttente.values(), ...lireGardes(storage, ids)])
  for (const [horodatage, brouillon] of enAttente) {
    if (!remplacees.has(horodatage) && !mettreDeCote(storage, ids, brouillon)) return false
    enAttente.delete(horodatage)
  }
  return true
}
