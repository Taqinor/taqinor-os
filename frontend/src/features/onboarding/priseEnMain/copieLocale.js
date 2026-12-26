/* PEM38 — la prise en main sans réseau : la dernière réponse `moi` et les ouvertures pas encore
   parties, gardées sur le téléphone et effacées à la déconnexion. Rien n'est jamais coché ici :
   un geste en file est « à envoyer », la coche vient du serveur.
   Extension EXPLICITE : `node --test` charge ce fichier sans bundler. */
import { createModuleOutboxStore } from '../../../lib/offlineStore.js'

export const CHANGEMENT = 'priseEnMain:copie'
const magasin = createModuleOutboxStore('prise_en_main') // le stockage des files, sous sa propre clé

const contenu = async () => (await magasin.load())[0] ?? { moi: null, ouvertures: [] }
async function changer(fn) {
  await magasin.update((c) => [fn(c[0] ?? { moi: null, ouvertures: [] })])
  globalThis.window?.dispatchEvent(new Event(CHANGEMENT))
}

export const effacer = () => magasin.save([])
globalThis.window?.addEventListener('taqinor:auth-logout', () => { effacer() })

export const ouverturesGardees = async () => (await contenu()).ouvertures

/* Lit `moi` et en garde la copie ; sans réponse du serveur, rend la dernière copie. */
export async function lireAvecCopie(lire) {
  let d
  try {
    d = await lire()
  } catch (err) {
    const copie = err?.response ? null : (await contenu().catch(() => null))?.moi
    if (copie) return copie
    throw err
  }
  if (d?.accorde) await changer((c) => ({ ...c, moi: d })).catch(() => {})
  else if (d?.accorde === false) await effacer().catch(() => {})
  return d
}

const refuse = (err) => err?.response?.status >= 400 && err.response.status < 500
const raison = (err) => err.response.data?.detail ?? 'refusé par le serveur'
const sans = (liste, cle) => liste.filter((o) => o.cle !== cle)

/* Signale une ouverture ; sans réseau, elle est gardée pour repartir. */
export async function signalerOuGarder(envoyer, cle) {
  try {
    await envoyer(cle)
  } catch (err) {
    if (err?.response) throw err
    await changer((c) => ({ ...c, ouvertures: [...sans(c.ouvertures, cle), { cle }] }))
  }
}

export async function rejouerOuvertures(envoyer) {
  for (const { cle, refus } of await ouverturesGardees()) {
    if (refus) continue
    try {
      await envoyer(cle)
      await changer((c) => ({ ...c, ouvertures: sans(c.ouvertures, cle) }))
    } catch (err) {
      if (!refuse(err)) return // toujours coupé : au prochain retour du réseau
      await changer((c) => ({ ...c, ouvertures: [...sans(c.ouvertures, cle), { cle, refus: raison(err) }] }))
    }
  }
}

// Le geste que prouve chaque saisie de la file du chantier.
const OP_DU_GESTE = {
  cocher_materiel: 'intervention.confirmer_charge', // une case cochée ne fait pas le geste
  pointer_arrivee: 'intervention.checkin',
  signer_securite: 'intervention.signer_safety',
  prendre_photos: 'intervention.photo',
  scanner_series: 'intervention.serial',
  noter_consommation: 'intervention.consommation_ligne',
  signaler_reserve: 'intervention.reserve',
  signer_fin_journee: 'intervention.signer_client',
  cloturer_chantier: 'intervention.terminer',
}

/* Les gestes pas encore cochés portent `attente` (à envoyer) ou `refus` (à refaire) ; `etat` et les
   comptes restent ceux du serveur. */
export function marquer(donnees, { ops = [], ouvertures = [] } = {}) {
  if (!donnees) return donnees
  const marque = (g) => {
    if (g.etat !== 'a_faire' && g.etat !== 'nouveau') return g
    const motifs = [
      ...ops.filter((o) => o.op_type === OP_DU_GESTE[g.cle]).map((o) => o.serverError),
      ...ouvertures.filter((o) => o.cle === g.cle).map((o) => o.refus),
    ]
    if (!motifs.length) return g
    return motifs.some((m) => !m) ? { ...g, attente: true } : { ...g, refus: motifs.at(-1) }
  }
  return { ...donnees, paliers: donnees.paliers.map((p) => ({ ...p, gestes: p.gestes.map(marque) })) }
}
