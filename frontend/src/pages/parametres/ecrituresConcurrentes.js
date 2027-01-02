// Deux personnes sur le même onglet : on n'envoie que ce que CETTE personne a
// changé, et on la prévient quand un champ qu'elle change a déjà été changé par
// quelqu'un d'autre depuis l'ouverture de la page.
const memeValeur = (a, b) => String(a ?? '') === String(b ?? '')

/** Les seuls champs de `saisi` qui diffèrent de `lu`. */
export const champsChanges = (lu, saisi, champs) => Object.fromEntries(
  champs.filter((c) => !memeValeur(lu?.[c], saisi[c])).map((c) => [c, saisi[c]]))

/** Les champs de `changes` que le serveur n'a plus à la valeur lue. */
export const champsEnConflit = (changes, lu, serveur) => Object.keys(changes).filter(
  (c) => serveur && !memeValeur(serveur[c], lu?.[c]) && !memeValeur(serveur[c], changes[c]))

/** Vrai si l'enregistrement peut partir : aucun conflit, ou choix assumé.
    `conflits` : `[{ quoi, serveur }]`. */
export const confirmerConflits = async (conflits, confirmer) => conflits.length === 0 || confirmer({
  title: 'Quelqu’un a modifié ce réglage entre-temps',
  description: `Valeur enregistrée maintenant : ${conflits
    .map(({ quoi, serveur }) => `${quoi} « ${String(serveur || 'vide').slice(0, 200)} »`).join(' ; ')}. `
    + 'Votre saisie la remplacerait.',
  confirmLabel: 'Garder ma version',
  cancelLabel: 'Ne pas enregistrer',
})
