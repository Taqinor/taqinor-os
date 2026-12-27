// Nouveau fichier car : la fiche (useLeadDraft) et le store (crmSlice : kanban, fenêtre « perdu ») suivent les mêmes écritures,
// et le store ne peut pas dépendre du hook de la fiche.
import { LOGOUT_EVENT, clearPrefetched } from './leadPrefetch'

// Une écriture du store ne retient pas l'enregistrement de la fiche plus longtemps que l'attente habituelle après une frappe.
const TOUR_DU_STORE_MS = 1500

// Les écritures d'un lead, TOUTES fenêtres confondues : une fiche fermée laisse partir son envoi, la fiche rouverte doit le
// connaître. `ecritures` = combien sont parties ; `enAttente` et `fin` = la file : combien de tours ne sont pas finis, et la fin
// du dernier demandé ; `enVol` = l'auteur (`null` : le store), les valeurs et la `fin` de chacune de celles qui sont chez le
// serveur ; `rendue` = la fiche la plus récente que le serveur a rendue.
const echanges = new Map()
export function echangeDe(id) {
  const cle = String(id)   // l'adresse donne un texte, la fiche un nombre
  if (!echanges.has(cle)) echanges.set(cle, { ecritures: 0, enAttente: 0, fin: null, enVol: new Set(), rendue: null })
  return echanges.get(cle)
}
/** occupe — une écriture de ce lead attend encore sa réponse, ou son tour. */
export const occupe = (echange) => echange.enAttente > 0 || echange.enVol.size > 0
/** finSuivante — la prochaine fin à attendre tant que ce lead est `occupe`. */
export const finSuivante = (echange) => (echange.enAttente ? echange.fin : [...echange.enVol][0].fin)
/** enVolAilleurs — les valeurs que d'AUTRES que `moi` sont en train d'enregistrer sur ce lead, ou `null`. */
export function enVolAilleurs(id, moi) {
  const autres = id == null ? [] : [...echangeDe(id).enVol].filter(({ auteur }) => auteur !== moi)
  return autres.length ? Object.assign({}, ...autres.map(({ valeurs }) => valeurs)) : null
}
/** plusAncienne — `a` date d'avant `b`, d'après le serveur (`date_modification`). */
export const plusAncienne = (a, b) => b?.date_modification != null
  && (a?.date_modification == null || a.date_modification < b.date_modification)
/** retenir — une réponse du serveur pour le lead `id`. Rend la plus récente connue : deux réponses peuvent se croiser. */
export function retenir(echange, id, lead) {
  if (!lead || String(lead.id) !== String(id)) return lead
  if (!plusAncienne(lead, echange.rendue)) echange.rendue = lead
  return echange.rendue
}

// Chaque fiche : `recevoir(id, auteur, action)` à chaque départ et retour d'écriture. Une fiche fermée écoute encore tant
// qu'une écriture qu'elle connaît attend sa réponse (`finie`) : c'est elle qui sait ce que l'utilisateur voulait.
export const fenetres = new Set()
const prevenir = (...faits) => fenetres.forEach(({ recevoir }) => recevoir(...faits))
export const oublierLesFermees = () => fenetres.forEach((fenetre) => { if (fenetre.finie()) fenetres.delete(fenetre) })

/** viderEchanges — plus aucune écriture attendue ; à la déconnexion, la session suivante n'attend pas celles d'avant. */
export function viderEchanges() { echanges.clear() }
if (typeof window !== 'undefined') window.addEventListener(LOGOUT_EVENT, viderEchanges)

// Aucune réponse du serveur, ou une panne : l'envoi a peut-être été écrit. Un refus (4xx), lui, n'a rien écrit.
export const reponsePerdue = (err) => !(err?.response?.status >= 400 && err.response.status < 500)

/** ecrire — `faire()` écrit `valeurs` sur le lead `id` et rend le lead écrit ; les autres fiches ouvertes sur ce lead en
 * connaissent le départ et l'issue. */
export async function ecrire(id, auteur, valeurs, faire) {
  const echange = echangeDe(id)
  let finir
  const envoi = { auteur, valeurs, fin: new Promise((ok) => { finir = ok }) }
  echange.ecritures += 1
  echange.enVol.add(envoi)
  prevenir(id, auteur, { type: 'AILLEURS' })
  let res = null
  let perdue = false
  let depassee = false   // une écriture plus récente a déjà répondu
  try {
    const reponse = await faire()
    res = retenir(echange, id, reponse)
    depassee = res !== reponse
    return res
  } catch (err) {
    perdue = reponsePerdue(err)
    throw err
  } finally {
    clearPrefetched(id)  // LW24 — la copie pré-chargée date d'avant l'écriture
    echange.enVol.delete(envoi)
    prevenir(id, auteur, { type: 'AILLEURS_FINI', valeurs, res, perdue, depassee })
    finir()
  }
}

/** suivreEcriture — le store écrit `valeurs` sur le lead `id`. Part tout de suite ; une fiche lue pendant ce temps se sait en
 * retard, et l'enregistrement de la fiche attend son tour, un temps borné : sans réponse, il part quand même. */
export function suivreEcriture(id, valeurs, faire) {
  const echange = echangeDe(id)
  const precedente = echange.enAttente ? echange.fin : null
  echange.enAttente += 1
  let minuteur
  const borne = new Promise((ok) => { minuteur = setTimeout(ok, TOUR_DU_STORE_MS) })
  const travail = ecrire(id, null, valeurs, faire)
  const tour = Promise.race([travail.catch(() => {}), borne]).then(() => {
    clearTimeout(minuteur)
    echange.enAttente -= 1   // avant `fin` : qui attend `fin` relit ce compte
  })
  echange.fin = Promise.all([precedente, tour])
  travail.catch(() => {}).then(oublierLesFermees)
  return travail
}
