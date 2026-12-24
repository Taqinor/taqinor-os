/* ============================================================================
   R105-2 — LE BROUILLON D'AVANT UN CHANGEMENT FAIT AILLEURS.
   ----------------------------------------------------------------------------
   La clé d'un brouillon porte l'empreinte du document SERVEUR sur lequel l'atelier a ouvert (`brouillon.js`). Quand une
   autre session enregistre, cette empreinte change : le brouillon reste rangé sous l'ancienne clé. Avant, l'ouverture
   suivante retirait ces clés sans un mot (`purgerBrouillonsOrphelins`) — le travail non enregistré disparaissait en
   silence. Règle : un brouillon que l'utilisateur n'a pas choisi d'abandonner n'est jamais retiré sans le dire. Il est
   PROPOSÉ, marqué `perime` (l'écran dit « le dossier a été modifié depuis »), avec deux gestes : le reprendre sur la
   nouvelle version (`rebaserBrouillonPerime`) ou l'effacer (`effacerBrouillonsPerimes`).

   Seule exception, sans perte : une copie IDENTIQUE au document servi ne porte rien de non enregistré, elle est retirée.
   Logique PURE (stockage injecté), testée par `brouillon.test.mjs`.
   ========================================================================== */
import { construireCle, ecrireBrouillon, lireBrouillon } from './brouillon.js'
import { champRemplace, lireGardes, retirerCopies } from './brouillonGarde.js'
import { brouillonLocalAProposer, memeDocument } from './brouillonServeur.js'

/** Les clés de brouillon de CE calepinage et de CET utilisateur rangées sous une AUTRE empreinte que `hashBase`. */
function clesDesAutresEmpreintes({ storage, calepinageId, utilisateurId, hashBase }) {
  if (!storage || typeof storage.key !== 'function') return []
  const courante = construireCle({ calepinageId, utilisateurId, hashBase })
  const prefixe = courante.slice(0, courante.lastIndexOf(':') + 1)
  const cles = []
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const cle = storage.key(i)
      if (typeof cle === 'string' && cle.startsWith(prefixe) && cle !== courante) cles.push(cle)
    }
  } catch {
    return []
  }
  return cles
}

const retirer = (storage, cle) => { try { storage.removeItem(cle); return true } catch { return false } }

/**
 * Le brouillon d'avant le changement à PROPOSER (`{layout, horodatage, perime: true}`), ou `null`. Le plus récent qui
 * porte un travail non enregistré ; les autres restent rangés (proposés à leur tour, jamais retirés ici).
 */
export function brouillonPerimeAProposer({ storage, calepinageId, utilisateurId, hashBase, layoutServi = null }) {
  let meilleur = null
  for (const cle of clesDesAutresEmpreintes({ storage, calepinageId, utilisateurId, hashBase })) {
    const brouillon = lireBrouillon(storage, cle)
    if (!brouillon || brouillon.layout == null) continue
    if (layoutServi && memeDocument(brouillon.layout, layoutServi)) { retirer(storage, cle); continue }
    const t = Date.parse(brouillon.horodatage)
    if (!meilleur || (Number.isFinite(t) ? t : -Infinity) > meilleur.t) {
      meilleur = { t: Number.isFinite(t) ? t : -Infinity, brouillon }
    }
  }
  if (!meilleur) return null
  const { layout, horodatage, etape, remplace } = meilleur.brouillon
  return { layout, horodatage, perime: true, ...(typeof etape === 'string' && etape ? { etape } : {}), ...champRemplace(remplace) }
}

/**
 * Constats 3 et 4 — LE brouillon de ce navigateur à proposer, ou `null` : le plus récent entre celui de la clé courante
 * (`courant`), celui d'avant un changement fait ailleurs, et ceux rangés à part faute de choix (`brouillonGarde.js`) —
 * `perime` quand ils portent une autre empreinte. Une copie rangée à part identique au document servi est retirée.
 */
export function brouillonLocalLePlusRecent({ courant, storage, calepinageId, utilisateurId, hashBase, layoutServi = null }) {
  const ids = { calepinageId, utilisateurId }
  const candidats = [brouillonLocalAProposer(courant, layoutServi), brouillonPerimeAProposer({ storage, ...ids, hashBase, layoutServi })]
  for (const { base, ...brouillon } of lireGardes(storage, ids)) {
    if (layoutServi && memeDocument(brouillon.layout, layoutServi)) retirerCopies(storage, ids, [brouillon.horodatage])
    else candidats.push(base === hashBase ? brouillon : { ...brouillon, perime: true })
  }
  return candidats.reduce(lePlusRecent, null)
}

/** Le plus récent des deux ; à égalité (ou date illisible) le premier. */
export function lePlusRecent(a, b) {
  if (!a || !b) return a ?? b ?? null
  const date = ({ horodatage }) => { const t = Date.parse(horodatage); return Number.isFinite(t) ? t : -Infinity }
  return date(b) > date(a) ? b : a
}

/**
 * « Reprendre mon brouillon sur la nouvelle version » : le brouillon est re-rangé sous l'empreinte SERVIE (même date),
 * par `miroir` quand il est donné (la copie serveur suit), puis SON ancienne clé est retirée du stockage LOCAL seul
 * (jamais par le miroir : son effacement partirait au serveur après l'envoi). `false` si l'écriture a échoué — rien
 * n'est alors retiré.
 */
export function rebaserBrouillonPerime({ storage, miroir = null, calepinageId, utilisateurId, hashBase }, brouillon) {
  if (!brouillon || brouillon.layout == null) return false
  const cle = construireCle({ calepinageId, utilisateurId, hashBase })
  if (!ecrireBrouillon(miroir ?? storage, cle, brouillon.layout, brouillon.horodatage, brouillon.etape, brouillon.remplace)) return false
  effacerBrouillonsPerimes({ storage, calepinageId, utilisateurId, hashBase }, brouillon)
  return true
}

/**
 * « Effacer ce brouillon » (geste choisi) : retire du stockage local le brouillon PROPOSÉ, reconnu par son horodatage.
 * Les autres brouillons périmés n'ont pas été montrés : ils restent rangés et seront proposés à leur tour.
 */
export function effacerBrouillonsPerimes({ storage, calepinageId, utilisateurId, hashBase }, brouillon) {
  if (!brouillon?.horodatage) return 0
  return clesDesAutresEmpreintes({ storage, calepinageId, utilisateurId, hashBase })
    .filter((cle) => lireBrouillon(storage, cle)?.horodatage === brouillon.horodatage && retirer(storage, cle)).length
}
