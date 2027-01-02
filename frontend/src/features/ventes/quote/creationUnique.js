// UN SEUL DEVIS PAR SAISIE (module PUR) — la demande de création et sa clé d'idempotence.
// ---------------------------------------------------------------------------
// Le serveur rejoue le premier devis si on lui renvoie la MÊME clé avec le MÊME corps ; la même clé avec un autre
// corps est un 409. Quand l'issue d'un envoi est inconnue (coupure, page rechargée avant la réponse), le premier
// corps est donc renvoyé TEL QUEL : le devis rendu est le sien, et ce que le vendeur a changé depuis lui est
// appliqué ensuite par une modification (`aReporter`).

const memeCible = (a, b) => String(a?.lead ?? '') === String(b?.lead ?? '')
  && String(a?.client ?? '') === String(b?.client ?? '')
const identiques = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * @param {object}   corps     ce que l'écran crée maintenant
 * @param {object}   enCours   { cle, corps? } — `corps` présent : envoi précédent à l'issue inconnue
 * @param {function} envoyer   (corps, cle) → réponse
 * @param {function} incertain (erreur) → l'issue de cet envoi est-elle inconnue ?
 * @param {function} noter     ({ cle, corps? }) — gardé sur l'appareil AVANT l'envoi
 * @param {function} nouvelleCle
 * @returns {Promise<{ data: object, aReporter: boolean }>}
 */
export async function creerUneSeuleFois({ corps, enCours, envoyer, incertain, noter, nouvelleCle }) {
  let { cle, corps: precedent } = enCours ?? {}
  // Autre lead ou autre client : c'est un autre devis, jamais la suite du premier.
  if (precedent && !memeCible(precedent, corps)) { cle = null; precedent = null }
  cle = cle || nouvelleCle()
  const tenter = async (envoye) => {
    noter({ cle, corps: envoye })
    try {
      return (await envoyer(envoye, cle)).data
    } catch (err) {
      if (!incertain(err)) noter({ cle }) // refus net : rien n'existe, la clé est libre
      throw err
    }
  }
  if (precedent && !identiques(precedent, corps)) {
    try {
      return { data: await tenter(precedent), aReporter: true }
    } catch (err) {
      if (incertain(err)) throw err
    }
  }
  return { data: await tenter(corps), aReporter: false }
}
