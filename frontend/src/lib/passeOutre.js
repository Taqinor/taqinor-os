/* Passe-outre du directeur — règle fondateur du 03/12/2026, moitié écran.

   Reda : « i have had enough of you fixing things that cannot change, for
   commercials that is good, but not for director. I want to be able to do
   everything, and even suppress a bill. »

   Un gel par statut (devis accepté, facture émise, acte signé…) reste la
   règle de l'équipe. Quand le serveur le refuse à un DIRECTEUR, il marque son
   409 `passe_outre: "directeur"` (`core/passe_outre.py`, seule source de
   la règle). L'intercepteur de `api/axios.js` lit cette marque, pose la
   question ci-dessous, et rejoue la même requête avec l'en-tête
   `X-Taqinor-Passe-Outre: directeur`. Aucun écran n'a donc à écrire ce
   dialogue : il suffit qu'il laisse partir la requête.

   Module pur, sans React : la couche API ne connaît pas les composants. Le
   `ConfirmProvider` se BRANCHE ici au montage (même patron que
   `providers/session-bridge.js`). Tant que rien n'est branché, la réponse est
   « non » : le refus du serveur reste le refus. */

export const ENTETE_PASSE_OUTRE = 'X-Taqinor-Passe-Outre'
export const VALEUR_PASSE_OUTRE = 'directeur'

/** Le serveur dit-il que CE refus peut être passé outre par celui qui le
 *  reçoit ? Jamais deux fois pour la même requête : un rejeu refusé à son tour
 *  est un vrai refus. */
export function estRefusFranchissable(error) {
  return error?.response?.status === 409
    && error.response.data?.passe_outre === VALEUR_PASSE_OUTRE
    && !error.config?._passeOutre
}

/** La phrase du serveur, telle quelle : c'est elle que le Directeur relit
 *  avant de dire oui. */
export function messageDuRefus(error) {
  // Tour 6 (C5-2) — geste qui le demande (`passeOutreCourt`) : une conséquence servie en UNE phrase
  // nomme déjà ce qui manque, l'effet et la trace ; plusieurs phrases ⇒ le refus reste dit.
  const effet = effetDuPasseOutre(error)
  if (error?.config?.passeOutreCourt && effet && !/[.!?…]\s/.test(effet)) return ''
  const detail = error?.response?.data?.detail
  return typeof detail === 'string' && detail.trim()
    ? detail.trim()
    : 'Ce document est figé.'
}

/** La conséquence annoncée par le serveur (`passe_outre_effet`) : « le contrat
 *  sera réémis en version 3 », « ses 2 paiements seront supprimés avec elle ».
 *  Chaîne vide quand le geste n'a pas d'autre effet que lui-même. */
export function effetDuPasseOutre(error) {
  const effet = error?.response?.data?.passe_outre_effet
  return typeof effet === 'string' ? effet.trim() : ''
}

/** Une phrase servie sans point final ne se colle pas à la suivante (« … révisez-le Il reste accepté »). */
const enPhrase = (texte) => (/[.!?…]$/.test(texte) ? texte : `${texte}.`)

/** Le texte du dialogue — une seule formulation pour tout l'ERP : la phrase
 *  du refus, la conséquence si le serveur en annonce une, et la trace, dite
 *  une fois (C5-2 : l'effet servi dit souvent déjà où le geste est inscrit). */
export function texteDuDialogue(message, effet = '', motifExige = false) {
  return {
    title: 'Passer outre en tant que directeur ?',
    description: [message && enPhrase(message), effet && enPhrase(effet),
      !/\binscrite?s?\b/i.test(effet) && "Le geste sera inscrit au journal d'activité."].filter(Boolean).join(' '),
    // Décision du fondateur (24/12/2026) — le motif est proposé, jamais obligatoire ; il ne le devient que
    // si le SERVEUR vient de le réclamer (`motif_requis`), faute de quoi il refuserait encore.
    motif: motifExige ? true : 'facultatif',
    confirmLabel: 'Passer outre',
    cancelLabel: 'Annuler',
    destructive: true,
  }
}

const motifEcrit = (v) => (typeof v === 'string' ? v.trim() : '')

let demander = null

/** Branche la question (appelé par `ConfirmProvider`). `poser(message, effet, motifExige)`
 *  rend une promesse — `{motif}` (vide permis s'il n'est pas exigé, ou vrai) si le
 *  Directeur a confirmé. Rend la fonction qui débranche. */
export function brancherDemandePasseOutre(poser) {
  demander = typeof poser === 'function' ? poser : null
  return () => { if (demander === poser) demander = null }
}

// Une question à la fois. Le dialogue commun n'en montre qu'un : posée pendant
// qu'une autre attend, une seconde question fermait la première sur « non ».
let file = Promise.resolve()

/** Pose la question au Directeur, après celles déjà en attente. Sans dialogue
 *  branché, ou s'il échoue : « non » (le refus du serveur tient). Rend le motif
 *  écrit, ou vrai si le dialogue n'en a pas rendu ; faux sinon. `motifExige` :
 *  le serveur a réclamé le motif, un dialogue confirmé sans lui vaut « non ». */
export function demanderPasseOutre(message, effet = '', motifExige = false) {
  const poser = () => {
    if (!demander) return false
    try {
      return Promise.resolve(demander(message, effet, motifExige))
        .then((v) => motifEcrit(v?.motif) || v === true || (!motifExige && typeof v?.motif === 'string'), () => false)
    } catch {
      return false
    }
  }
  const reponse = file.then(poser)
  file = reponse.then(() => undefined)
  return reponse
}

/** Pose l'en-tête sur une config axios (rejeu de l'intercepteur, ou écran qui
 *  l'envoie d'emblée après sa propre confirmation). Rend la config. */
export function avecPasseOutre(config = {}, motif = '') {
  const entetes = config.headers
  if (entetes && typeof entetes.set === 'function') {
    entetes.set(ENTETE_PASSE_OUTRE, VALEUR_PASSE_OUTRE)
  } else {
    config.headers = { ...(entetes || {}), [ENTETE_PASSE_OUTRE]: VALEUR_PASSE_OUTRE }
  }
  config._passeOutre = true
  if (motifEcrit(motif)) config._motifPasseOutre = motifEcrit(motif)
  return config
}

/** Le serveur demande-t-il le motif d'un passe-outre déjà confirmé, pas encore envoyé ? */
export function motifDemande(error) {
  const champ = error?.response?.data?.motif_requis
  return error?.response?.status === 409 && typeof champ === 'string' && Boolean(champ)
    && Boolean(error.config?._passeOutre) && !error.config._motifEnvoye
}

/** Le motif n'entre dans le corps QUE si le serveur le demande : son second 409
 *  nomme le champ (`motif_requis: "motif_passe_outre"`, regles_etape.py). Plusieurs
 *  routes refusent une clé inconnue (calepinage) : l'envoyer partout fermerait
 *  leur passe-outre. Rend la config à rejouer, ou `null` (rien à compléter). */
export function rejeuAvecMotif(error) {
  const config = error?.config
  const champ = error?.response?.data?.motif_requis
  if (!motifDemande(error) || !config._motifPasseOutre) return null
  const motif = config._motifPasseOutre
  config._motifEnvoye = true // une seule fois : un second refus est un vrai refus
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    config.data.set(champ, motif)
    return config
  }
  let corps = config.data ?? {}
  if (typeof corps === 'string') {
    try { corps = JSON.parse(corps) } catch { return null }
  }
  if (!corps || typeof corps !== 'object' || Array.isArray(corps)) return null
  config.data = { ...corps, [champ]: motif }
  return config
}
