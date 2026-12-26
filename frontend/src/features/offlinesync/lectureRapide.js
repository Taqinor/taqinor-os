// Nouveau fichier car : la même attente courte sert « Ma journée », « Fin de journée » et « Sur le toit ».
import { readCache } from './readCache'

/* Tour 9 (T9-FIN-1) — connecté mais réseau muet : la requête restait pendante 20 s et l'écran vide, copie en poche.
   Avec une copie sur le téléphone, on n'attend que `ATTENTE_MS` ; la requête continue derrière et sa réponse remplace
   la copie. Sans copie, rien ne change : on attend la réponse. */
export const ATTENTE_MS = 1000
// Une lecture précédente n'a toujours pas répondu : le réseau est muet, inutile d'attendre autant.
export const ATTENTE_MUET_MS = 300
// Lectures repliées dont la réponse n'est pas encore venue, tous écrans confondus.
let pendantes = 0

/* Une saisie vient d'être acceptée : la relecture qui suit doit la montrer (le statut « Terminée » s'en déduit). La copie
   est alors périmée et le réseau vient de répondre : on attend la réponse, comme avant. */
export const APRES_ECRITURE_MS = 3000
let ecriteLe = -Infinity
export const noterEcritureAcceptee = () => { ecriteLe = Date.now() }

const suivis = new Map()
const suivi = (type, id) => {
  const cle = `${type}:${id}`
  if (!suivis.has(cle)) suivis.set(cle, { rang: 0, livre: 0 })
  return suivis.get(cle)
}

/** Rend la réponse de `appel`, ou rejette (code `REPLI_COPIE`) quand elle tarde et qu'une copie existe (à l'appelant de la
    lire). `garder(reponse)` = ce qui va dans la copie ; `tard(reponse)` = la réponse arrivée après le repli, quel que soit
    son délai (une relecture partie entre-temps, toutes les 10 s, ne la fait pas taire : elle vaut mieux que la copie), sauf
    si une réponse plus récente est déjà là, ou si une saisie acceptée depuis attend sa propre relecture. */
export function lectureRapide(type, id, appel, { garder, tard } = {}) {
  const s = suivi(type, id)
  s.rang += 1
  const rang = s.rang
  const partie = Date.now()
  return new Promise((rendre, rejeter) => {
    let finie = false
    let repliee = false
    const clore = () => { finie = true; clearTimeout(minuterie); if (repliee) pendantes -= 1 }
    const apresEcriture = Date.now() - ecriteLe < APRES_ECRITURE_MS
    const minuterie = apresEcriture ? null : setTimeout(async () => {
      const copie = await Promise.resolve(readCache.get(type, id)).catch(() => null)
      if (finie || !copie) return
      repliee = true
      pendantes += 1
      rejeter(Object.assign(new Error('Réseau muet : la copie du téléphone sert.'), { code: 'REPLI_COPIE' }))
    }, pendantes > 0 ? ATTENTE_MUET_MS : ATTENTE_MS)
    new Promise((ok) => { ok(appel()) }).then((reponse) => {
      clore()
      const recente = rang > s.livre
      if (recente) s.livre = rang
      if (repliee && recente) {
        Promise.resolve(readCache.put(type, id, garder(reponse))).catch(() => undefined)
        if (rang === s.rang || ecriteLe < partie) tard?.(reponse)
      }
      rendre(reponse)
    }, (err) => { clore(); rejeter(err) })
  })
}

/* La tournée du jour, lue par trois écrans. `copieDu` = heure de la copie affichée, `null` si elle vient du serveur. */
const abonnes = new Set()
const tardifs = new Set()
let copieDu = null
let arrivee = null
let servies = 0 // réponses du serveur : l'heure d'une copie lue pendant que l'une d'elles arrivait ne se dit plus
const dater = (valeur) => { if (valeur !== copieDu) { copieDu = valeur; abonnes.forEach((f) => f()) } }
export const copieDeTournee = {
  lire: () => copieDu,
  suivre: (f) => { abonnes.add(f); return () => abonnes.delete(f) },
}
const duServeur = () => { servies += 1; dater(null) }
/** `relire` est appelé quand la réponse arrive après le repli : sa lecture reçoit cette réponse, sans nouvelle requête. */
export const surTourneeTardive = (relire) => { tardifs.add(relire); return () => tardifs.delete(relire) }

export function tourneeRapide(date, appel) {
  if (arrivee?.date === date) return Promise.resolve(arrivee.reponse)
  const avant = servies
  return lectureRapide('tournee', date, appel, {
    garder: (r) => r.data?.stops ?? [],
    tard: (reponse) => {
      duServeur()
      arrivee = { date, reponse }
      try { tardifs.forEach((f) => f()) } finally { arrivee = null }
    },
  }).then((r) => { duServeur(); return r }, async (err) => {
    if (!(err?.response?.status < 500)) {
      const copie = await Promise.resolve(readCache.get('tournee', date)).catch(() => null)
      if (servies === avant) dater(copie?.cachedAt ?? null)
    }
    throw err
  })
}
