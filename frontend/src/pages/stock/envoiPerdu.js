import { frenchError } from '../../lib/frenchError'

/** Le thunk ne rend que le message du navigateur quand aucune réponse n'est arrivée ; on le dit en français. */
export const sansReponse = (err) => typeof err === 'string' && /^(Network Error|timeout |Request aborted)/.test(err)
export const REPONSE_PERDUE = frenchError({ message: 'Network Error' })

/* Après une réponse perdue : le serveur porte-t-il déjà ce que ce formulaire voulait enregistrer ? Seules les
   valeurs changées depuis l'ouverture comptent ; vide, `null` et objet vide se valent, « 7200 » vaut « 7200.00 ». */
function valeurNue(v) {
  if (v === null || v === undefined || v === '') return null
  if (typeof v !== 'object') return typeof v !== 'boolean' && /^-?\d+(\.\d+)?$/.test(v) && (typeof v === 'number' || String(v).includes('.')) ? Number(v) : v
  if (!Array.isArray(v) && 'id' in v) return valeurNue(v.id)
  const paires = Object.entries(v).map(([k, x]) => [k, valeurNue(x)]).filter(([, x]) => x !== null).sort()
  return paires.length ? JSON.stringify(paires) : null
}
const memeValeur = (a, b) => {
  const [x, y] = [valeurNue(a), valeurNue(b)]
  return x === null || y === null ? x === y : typeof x === 'number' || typeof y === 'number' ? Number(x) === Number(y) : x === y
}
function dejaEnregistre(voulu, avant, serveur) {
  const cle = (k) => (k === 'categorie_id' || k === 'fournisseur_id' ? k.slice(0, -3) : k)
  const changes = Object.keys(voulu).filter((k) => k !== 'lock_version' && !memeValeur(voulu[k], avant[cle(k)]))
  return changes.length > 0 && changes.every((k) => memeValeur(voulu[k], serveur[cle(k)]))
}

/** Enregistre ; un « conflit de version » après une réponse perdue est souvent notre propre envoi qui est passé. */
export async function enregistrerOuRelire({ envoyer, relire, voulu, avant, perdue }) {
  try {
    return await envoyer()
  } catch (refus) {
    if (refus?.code !== 'conflit_version' || !perdue) throw refus
    const serveur = await relire()
    if (!dejaEnregistre(voulu, avant, serveur)) throw refus
    return serveur
  }
}
