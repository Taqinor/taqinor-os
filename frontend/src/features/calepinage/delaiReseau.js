// ACAL1905 — une réponse LENTE n'est pas une connexion COUPÉE. Deux gestes de l'atelier en dépendent :
//  (a) la lecture d'un résultat (`GET resultat/`, 5 à 17 s sur une pile chargée) : un délai dépassé se dit
//      « Calcul en cours… » avec « Réessayer » (EtatEcranAtelier), jamais « La connexion a expiré » ;
//  (b) un enregistrement dont la réponse n'est pas revenue : le serveur a pu l'écrire (gunicorn va au bout),
//      l'écran RELIT l'empreinte du document avant de dire quoi que ce soit.
import { avecPasseOutre } from '../../lib/passeOutre'
import calepinageApi from '../../api/calepinageApi'
import { LECTURE_LENTE } from '../../api/calepinage/simulation'
import { premiereErreurDeLaCoupure } from '../../lib/apiError'
import { errorMessageFrom, toastError } from '../../lib/toast'

/** Texte unique d'une lecture de résultat qui dépasse son délai (reconnu par EtatEcranAtelier, toujours rendu avec
    « Réessayer »). ACAL2075 (D-ACAL-228) : il nomme la simulation et dit quoi faire. */
export const MESSAGE_CALCUL_LENT = 'Calcul en cours… la lecture de la simulation prend plus de temps que prévu. '
  + 'Patientez un instant, puis cliquez sur « Réessayer ».'
export const MESSAGE_RESULTAT_INDISPONIBLE = 'Résultats indisponibles.'

/** Vrai pour un délai dépassé (axios `ECONNABORTED` / `ETIMEDOUT`) : aucune réponse HTTP n'est arrivée. */
export function estDelaiDepasse(err) {
  return !err?.response && (err?.code === 'ECONNABORTED' || err?.code === 'ETIMEDOUT')
}

/* ACAL2075 — une lecture de la simulation (Production, Raccordement, Tronçons) qui échoue sans délai dépassé : UNE
   phrase partagée qui nomme la simulation et le geste, rendue avec « Réessayer » (qui relance la lecture). */
export const MESSAGE_LECTURE_SIMULATION = 'La simulation n’a pas pu être lue : vérifiez la connexion puis réessayez.'
/* R42-20 — une réponse 5xx est SERVIE : la connexion marche, c'est le serveur qui a échoué. L'écran ne l'accuse pas. */
export const MESSAGE_LECTURE_SERVEUR = 'La simulation n’a pas pu être lue : le serveur a rencontré une erreur ; '
  + 'réessayez dans un instant.'

/** Message d'une lecture de la simulation en échec : un délai dépassé se dit « Calcul en cours… », une erreur 5xx accuse
    le serveur, le reste (aucune réponse) la connexion. */
export function messageLectureSimulation(err) {
  if (estDelaiDepasse(err)) return MESSAGE_CALCUL_LENT
  return err?.response?.status >= 500 ? MESSAGE_LECTURE_SERVEUR : MESSAGE_LECTURE_SIMULATION
}

/** Message d'erreur de la lecture du résultat : un délai dépassé n'accuse pas la connexion. */
export function messageResultatIndisponible(err) {
  return estDelaiDepasse(err) ? MESSAGE_CALCUL_LENT : MESSAGE_RESULTAT_INDISPONIBLE
}

/* ACAL1905 (S7-2 du lot 29) — l'enregistrement de la pose attend le délai des lectures lourdes (60 s, `LECTURE_LENTE`)
   au lieu des 20 s globaux : une réponse à 22 s aboutit (« Enregistré »). L'écran dit lui-même le refus ou l'expiration. */
export const ECRITURE_LENTE = { ...LECTURE_LENTE, suppressErrorToast: true }
/** Expiré ET relu inchangé : rien n'est confirmé, le geste est redonné ; la connexion n'est pas accusée. */
export const MESSAGE_ENREGISTREMENT_EXPIRE = 'Le serveur n’a pas répondu dans le délai : l’enregistrement n’est pas '
  + 'confirmé. Cliquez de nouveau sur « Enregistrer » pour réessayer.'

export const ESSAIS_RELECTURE = 3
const ATTENTE_RELECTURE_MS = 1500
const pause = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms))

/**
 * Après un enregistrement sans réponse : relit l'empreinte « document » du calepinage. Rend la NOUVELLE empreinte si
 * elle diffère de celle envoyée (l'écriture a abouti), sinon `null` (elle n'a pas abouti — ou le serveur ne répond pas
 * encore). Quelques lectures espacées : l'écriture peut encore être en vol au premier essai.
 */
export async function relireEmpreinteApresDelai(calepinageId, empreinteEnvoyee, estLeDocumentEnvoye, attendre = pause) {
  for (let essai = 0; essai < ESSAIS_RELECTURE; essai += 1) {
    if (essai > 0) await attendre(ATTENTE_RELECTURE_MS)
    try {
      const res = await calepinageApi.calepinages.layout(calepinageId)
      const empreinte = res?.data?.empreinte_document
      if (typeof empreinte === 'string' && empreinte && empreinte !== empreinteEnvoyee) {
        // Une empreinte changée n'est NOTRE réussite que si le document relu est celui que nous avons envoyé : un autre
        // onglet ou un collègue a pu écrire entre-temps (notre écriture a alors reçu un 409 arrivé trop tard). Dans ce
        // cas rien n'est dit « enregistré », l'empreinte de l'autre n'est pas adoptée et le prochain essai aura son 409.
        return estLeDocumentEnvoye?.(res?.data?.roof_layout) === true ? empreinte : null
      }
    } catch (err) {
      if (err?.response) return null // un refus du serveur n'est pas un délai : on laisse le message d'origine
    }
  }
  return null
}

/**
 * Rejeu 24 — après une écriture dont la réponse manque ou échoue, relit l'état servi (`lire()`) jusqu'à ce qu'il dise
 * l'écriture faite (`estFaite(valeur)`) : la valeur relue, sinon `null`. Le serveur va au bout de la requête même quand le
 * navigateur a cessé d'attendre ; une réponse SERVIE en échec n'est relue qu'une fois (`essais: 1`). `poursuivre()` faux
 * (l'écran est quitté) : plus aucune lecture.
 */
export async function relireApresEcriture(lire, estFaite, { essais = ESSAIS_RELECTURE, attendre = pause, poursuivre = () => true } = {}) {
  for (let essai = 0; essai < essais; essai += 1) {
    if (essai > 0) await attendre(ATTENTE_RELECTURE_MS)
    if (!poursuivre()) return null
    const valeur = await lire()
    if (estFaite(valeur)) return valeur
  }
  return null
}

/**
 * Lance `ecrire()` ; si sa réponse n'arrive pas dans le délai, relit par `lire()` (réponse HTTP). Quand `estFaite(data)`
 * reconnaît ce qui a été envoyé, rend la réponse de la lecture ; sinon (ou relecture en échec) relance l'erreur d'origine.
 */
export async function ecrireOuRetrouver(ecrire, lire, estFaite, attendre) {
  try {
    return await ecrire()
  } catch (err) {
    if (!estDelaiDepasse(err)) throw err
    const relue = await relireApresEcriture(() => lire().catch(() => null), (r) => r != null && estFaite(r.data ?? {}),
      { attendre })
    if (relue) return relue
    throw err
  }
}

/**
 * Lance `ecrire()` ; si sa réponse n'arrive pas dans le délai, relit l'état du serveur. Une empreinte changée = l'écriture a
 * abouti : on rend une réponse `{data: {empreinte_document}}` comme celle que l'écriture aurait rendue. Sinon l'erreur
 * d'origine est relancée (rien n'a été écrit : l'écran peut dire « réessayez »).
 */
export async function ecrireOuRelire(ecrire, calepinageId, empreinteEnvoyee, estLeDocumentEnvoye, attendre = pause) {
  try {
    return await ecrire()
  } catch (err) {
    if (!estDelaiDepasse(err)) throw err
    const relue = await relireEmpreinteApresDelai(calepinageId, empreinteEnvoyee, estLeDocumentEnvoye, attendre)
    if (relue) return { data: { empreinte_document: relue }, headers: {} }
    throw err
  }
}

/**
 * T4-B4-002 — une LECTURE restée sans réponse (délai de 20 s dépassé sur une pile chargée, réseau coupé : le navigateur
 * la montre « annulée ») est relancée par l'écran encore monté, au lieu de laisser un message mort. Un refus SERVI
 * (réponse HTTP avec code) n'est jamais relancé : il se dit tel quel.
 */
export async function lireAvecReprise(lire, essais = 2) {
  let derniere = null
  for (let essai = 0; essai < essais; essai += 1) {
    try {
      return await lire()
    } catch (err) {
      if (err?.response) throw err
      derniere = err
    }
  }
  throw derniere
}

/* ACAL1946 — une génération peut dépasser le délai du client : le serveur a peut-être créé le devis. Chaque DEMANDE
   (calepinage + corps) porte une clé `Idempotency-Key`, la même à chaque renvoi : sans réponse, l'écran renvoie UNE
   fois la MÊME demande (le serveur rejoue la réponse de la première). Jamais deux devis, et jamais « Réessayez » à
   l'aveugle. La clé est oubliée dès qu'une réponse est servie.
   R13 — un 409 « en cours » (`idempotency_en_cours`) est une réponse SERVIE : il remonte aussitôt, avec la raison du
   serveur, et le bouton se libère (avant : treize envois silencieux, chacun jusqu'au délai de 120 s du client, sous
   « Génération… »). Sa clé est GARDÉE : le geste suivant reprend la même demande et reçoit la réponse mémorisée.
   Lot 51 (rejeu 20) — `attente` : la relance de l'écran pendant l'attente de la simulation ne dit rien d'une réponse
   perdue (pas de toast « La réponse n'est pas arrivée ») : l'écran attend encore et renvoie la même demande. */
export const MESSAGE_GENERATION_NON_CONFIRMEE = 'Le serveur n’a pas confirmé la génération du devis. Rechargez la page '
  + 'avant de recommencer : si le devis a été créé, il y apparaît (« Resynchroniser le devis »).'
const RENVOIS_GENERATION = 1
const clesGeneration = new Map()
const nouvelleCle = () => globalThis.crypto?.randomUUID?.()
  || `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`

/* ACAL1439 — l'option `suppressErrorToast` coupe le toast global pour les refus SERVIS (dits dans l'encadré) ; une
   requête restée SANS RÉPONSE garde le toast que l'intercepteur d'`api/axios.js` lui aurait donné : délai dépassé
   toujours, coupure du réseau une fois par coupure ; même texte (`errorMessageFrom`). */
export function direSansReponse(err) {
  if (!err || err.response || err.code === 'ERR_CANCELED') return
  if (err.code === 'ECONNABORTED' || premiereErreurDeLaCoupure()) toastError(errorMessageFrom(err))
}

/* ACAL2145 (B3) — `passeOutre` : le Directeur a déjà passé outre le couple panneau / onduleur dans CE geste ; le renvoi
   avec son motif de dérogation porte aussi l'en-tête, sinon le couple le refuse à nouveau et le dialogue revient (boucle). */
export async function genererSansDoublon(calepinageId, corps, { attente = false, passeOutre = false } = {}) {
  const demande = `${calepinageId}|${JSON.stringify(corps)}`
  if (!clesGeneration.has(demande)) clesGeneration.set(demande, nouvelleCle())
  const config = { suppressErrorToast: true, idempotencyKey: clesGeneration.get(demande) }
  if (passeOutre) avecPasseOutre(config)
  let derniere
  for (let essai = 0; essai <= RENVOIS_GENERATION; essai += 1) {
    try {
      const res = await calepinageApi.calepinages.genererDevis(calepinageId, corps, config)
      clesGeneration.delete(demande)
      return res
    } catch (err) {
      const enVol = err?.response?.status === 409 && err.response.data?.code === 'idempotency_en_cours'
      if (enVol) throw err
      if (err?.response || err?.code === 'ERR_CANCELED') {
        clesGeneration.delete(demande)
        throw err
      }
      derniere = err
    }
  }
  if (!attente) direSansReponse(derniere)
  const detail = MESSAGE_GENERATION_NON_CONFIRMEE // la clé est GARDÉE : le prochain envoi reprend la même demande
  throw Object.assign(new Error(detail), { response: { status: 0, data: { detail } } })
}
