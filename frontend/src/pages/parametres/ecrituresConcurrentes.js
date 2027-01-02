// Deux personnes sur le même onglet : on n'envoie que ce que CETTE personne a
// changé, et on la prévient quand un champ qu'elle change a déjà été changé par
// quelqu'un d'autre depuis l'ouverture de la page.
import { useCallback } from 'react'
import { useConfirmDialog } from '../../ui/confirm'

const objet = (v) => v !== null && typeof v === 'object'
// « 7.00 » servi et « 7 » tapé sont la même valeur ; « 007 » et « 7 » (un ICE,
// un téléphone) ne le sont pas.
const nombre = (v) => typeof v === 'number' || /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v)
const memeValeur = (a, b) => {
  if (objet(a) || objet(b)) return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
  const [x, y] = [a ?? '', b ?? '']
  return String(x) === String(y)
    || (x !== '' && y !== '' && nombre(x) && nombre(y) && Number(x) === Number(y))
}

/** Une valeur telle qu'on la dit dans une phrase ; `null` = elle ne se dit pas. */
export const direValeur = (v) => {
  if (typeof v === 'boolean') return v ? 'oui' : 'non'
  if (objet(v)) return null
  const texte = String(v ?? '').trim()
  return texte || 'vide'
}

/** Les seuls champs de `saisi` qui diffèrent de `lu`. */
export const champsChanges = (lu, saisi, champs = Object.keys(saisi)) => Object.fromEntries(
  champs.filter((c) => !memeValeur(lu?.[c], saisi[c])).map((c) => [c, saisi[c]]))

/** `[{ cle, nom, avant, apres }]` pour la barre d'enregistrement. `noms` :
    libellés d'écran ; un champ sans libellé compte sans être nommé. */
export const listerChangements = (lu, saisi, noms = {}, champs) =>
  Object.keys(champsChanges(lu, saisi, champs)).map((cle) => ({
    cle, nom: noms[cle] ?? '', avant: direValeur(lu?.[cle]), apres: direValeur(saisi[cle]),
  }))

/** Les champs de `changes` que le serveur n'a plus à la valeur lue. */
export const champsEnConflit = (changes, lu, serveur) => Object.keys(changes).filter(
  (c) => serveur && !memeValeur(serveur[c], lu?.[c]) && !memeValeur(serveur[c], changes[c]))

/** Vrai si l'enregistrement peut partir : aucun conflit, ou choix assumé.
    `conflits` : `[{ quoi, serveur }]`. */
export const confirmerConflits = async (conflits, confirmer) => conflits.length === 0 || confirmer({
  title: 'Quelqu’un a modifié ce réglage entre-temps',
  description: `Valeur enregistrée maintenant : ${conflits
    .map(({ quoi, serveur }) => {
      const valeur = direValeur(serveur)
      return valeur === null ? `${quoi} (changé)` : `${quoi} « ${valeur.slice(0, 200)} »`
    }).join(' ; ')}. `
    + 'Votre saisie la remplacerait.',
  confirmLabel: 'Garder ma version',
  cancelLabel: 'Ne pas enregistrer',
})

/** Avant d'écrire : relit le réglage (`lire`), compare aux valeurs lues à
    l'ouverture (`lu`) et demande quoi garder. Rend les seuls champs changés,
    ou `null` si la personne renonce ; une relecture en échec est levée.
    Deux écritures dans la même seconde passent encore entre la relecture et
    l'envoi : seul le profil de la société a un verrou côté serveur. */
export function useEcritureSure() {
  const { confirm } = useConfirmDialog()
  return useCallback(async ({ lire, lu, saisi, champs, noms = {} }) => {
    const changes = champsChanges(lu, saisi, champs)
    if (Object.keys(changes).length === 0) return changes
    const serveur = await lire()
    const conflits = champsEnConflit(changes, lu, serveur)
      .map((c) => ({ quoi: noms[c] ?? 'ce réglage', serveur: serveur[c] }))
    return (await confirmerConflits(conflits, confirm)) ? changes : null
  }, [confirm])
}
