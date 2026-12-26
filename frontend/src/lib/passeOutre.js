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
/** Le champ du CORPS où part le motif écrit dans le dialogue — la clé que lit le serveur
 *  (`core/passe_outre.py::CHAMP_MOTIF`). Seule constante côté écran. */
export const CHAMP_MOTIF_PASSE_OUTRE = 'motif_passe_outre'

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
  // Un gel de document clos répond sous `verrouillee`, les autres sous `detail`.
  const detail = error?.response?.data?.detail ?? error?.response?.data?.verrouillee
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
export function texteDuDialogue(message, effet = '') {
  return {
    title: 'Passer outre en tant que directeur ?',
    description: [message && enPhrase(message), effet && enPhrase(effet),
      !/\binscrite?s?\b/i.test(effet) && "Le geste sera inscrit au journal d'activité."].filter(Boolean).join(' '),
    // Décision du fondateur (25/12/2026) — le motif est proposé, jamais obligatoire : tracé s'il est écrit.
    motif: 'facultatif',
    confirmLabel: 'Passer outre',
    cancelLabel: 'Annuler',
    destructive: true,
  }
}

const motifEcrit = (v) => (typeof v === 'string' ? v.trim() : '')

let demander = null

/** Branche la question (appelé par `ConfirmProvider`). `poser(message, effet)` rend une
 *  promesse — `{motif}` (vide permis) ou vrai si le Directeur a confirmé. Rend la fonction qui débranche. */
export function brancherDemandePasseOutre(poser) {
  demander = typeof poser === 'function' ? poser : null
  return () => { if (demander === poser) demander = null }
}

// Une question à la fois. Le dialogue commun n'en montre qu'un : posée pendant
// qu'une autre attend, une seconde question fermait la première sur « non ».
let file = Promise.resolve()

/** Pose la question au Directeur, après celles déjà en attente. Sans dialogue
 *  branché, ou s'il échoue : « non » (le refus du serveur tient). Rend le motif
 *  écrit, ou vrai si le Directeur a confirmé sans en écrire ; faux sinon. */
export function demanderPasseOutre(message, effet = '') {
  const poser = () => {
    if (!demander) return false
    try {
      return Promise.resolve(demander(message, effet))
        .then((v) => motifEcrit(v?.motif) || v === true || typeof v?.motif === 'string', () => false)
    } catch {
      return false
    }
  }
  const reponse = file.then(poser)
  file = reponse.then(() => undefined)
  return reponse
}

/** Écrit (ou retire, `valeur` absente) une clé dans le corps d'une config axios à rejouer :
 *  objet, JSON déjà sérialisé ou FormData. Rend faux quand le corps ne s'y prête pas. */
function ecrireDansCorps(config, champ, valeur) {
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (valeur === undefined) config.data.delete(champ)
    else config.data.set(champ, valeur)
    return true
  }
  let corps = config.data ?? {}
  if (typeof corps === 'string') {
    try { corps = JSON.parse(corps) } catch { return false }
  }
  if (!corps || typeof corps !== 'object' || Array.isArray(corps)) return false
  const { [champ]: _ancien, ...reste } = corps
  config.data = valeur === undefined ? reste : { ...reste, [champ]: valeur }
  corpsEnJson(config)
  return true
}

/** Le corps rejoué est un objet : il part en JSON. Un premier envoi SANS corps (« Émettre »,
 *  « Remettre en brouillon ») a laissé `application/x-www-form-urlencoded` sur la config (axios
 *  l'écrit lui-même) ; gardé, il encodait le motif en formulaire et le serveur répondait 415. */
function corpsEnJson(config) {
  const entetes = config.headers
  if (entetes && typeof entetes.set === 'function') {
    entetes.set('Content-Type', 'application/json')
    return
  }
  const autres = Object.entries(entetes || {}).filter(([nom]) => nom.toLowerCase() !== 'content-type')
  config.headers = { ...Object.fromEntries(autres), 'Content-Type': 'application/json' }
}

/** Pose l'en-tête sur une config axios (rejeu de l'intercepteur, ou écran qui
 *  l'envoie d'emblée après sa propre confirmation). Rend la config.
 *  Décision du fondateur (25/12/2026) — le motif est facultatif, mais ÉCRIT il part
 *  TOUJOURS avec le geste, dans `motif_passe_outre` : le serveur l'inscrit au journal. */
export function avecPasseOutre(config = {}, motif = '') {
  const entetes = config.headers
  if (entetes && typeof entetes.set === 'function') {
    entetes.set(ENTETE_PASSE_OUTRE, VALEUR_PASSE_OUTRE)
  } else {
    config.headers = { ...(entetes || {}), [ENTETE_PASSE_OUTRE]: VALEUR_PASSE_OUTRE }
  }
  config._passeOutre = true
  if (config._retry) config._retry = false // le rejeu garde son droit au refresh du 401
  if (motifEcrit(motif)) {
    if (ecrireDansCorps(config, CHAMP_MOTIF_PASSE_OUTRE, motifEcrit(motif))) config._motifDansCorps = true
  }
  return config
}

/** Une route qui refuse toute clé inconnue (calepinage : 400 nommant la clé) ne doit pas
 *  voir son passe-outre fermé par le motif : le geste repart UNE fois sans lui. Rend la
 *  config à rejouer, ou `null`. Le motif n'est alors pas tracé pour cette route. */
export function rejeuSansMotif(error) {
  const config = error?.config
  if (error?.response?.status !== 400 || !config?._motifDansCorps || config._motifRetire) return null
  let dit = ''
  try { dit = JSON.stringify(error.response.data ?? '') } catch { return null }
  if (!dit.includes(CHAMP_MOTIF_PASSE_OUTRE)) return null
  config._motifRetire = true
  return ecrireDansCorps(config, CHAMP_MOTIF_PASSE_OUTRE, undefined) ? config : null
}
