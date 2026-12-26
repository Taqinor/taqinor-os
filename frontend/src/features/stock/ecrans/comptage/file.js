import { adresses } from '../../commun/api'

/* Stock L5 — ce qui attend sur le téléphone, posé sur la feuille : un écran rouvert sait que le geste est fait. */

/** Une ligne avec des champs saisis par-dessus ; l'écart servi ne vaut plus pour un autre nombre. */
export function poser(ligne, champs) {
  const neuve = { ...ligne, ...champs }
  if (champs.quantite_comptee !== undefined && champs.ecart === undefined) neuve.ecart = null
  delete neuve.compte_le_lu
  return neuve
}

const deLaLigne = (gestes, ligne) => gestes.filter((g) => g.url === adresses.ligneComptage(ligne.id))

/** Le nombre de cette ligne qui attend d'être envoyé : on le remplace, on n'en empile pas un second. */
export const compteEnFile = (gardes, ligne) => deLaLigne(gardes, ligne).find((g) => g.corps?.quantite_comptee !== undefined)

// Un nombre refusé n'est plus « à envoyer » : ce qui était posé sur la ligne ne la couvre plus.
export const lignesVues = (lignes, posees, gardes, refuses) => lignes.map((l) => deLaLigne(gardes, l)
  .reduce((vue, g) => poser(vue, { ...g.corps, enAttente: true }), poser(l, deLaLigne(refuses, l).length ? {} : posees[l.id] ?? {})))

/** Les gestes de cette feuille et leur état, en une chaîne : quand elle change, la feuille se relit.
    Un geste gardé puis refusé garde sa clé : c'est l'état qui le dit. */
export const suiviDe = (lignes, gardes, refuses) => lignes.flatMap((l) => [
  ...deLaLigne(gardes, l).map((g) => `garde:${g.cle}`), ...deLaLigne(refuses, l).map((g) => `refus:${g.cle}`)]).join(' ')

/** Un nombre refusé APRÈS coup parce qu'un autre a compté : la même question qu'en direct, jamais un choix fait seul. */
export function conflitTardif(lignes, refuses) {
  for (const r of refuses) {
    const ligne = lignes.find((l) => r.url === adresses.ligneComptage(l.id))
    const valeur = r.corps?.quantite_comptee
    if (ligne?.compte && valeur !== undefined && ligne.quantite_comptee !== valeur && ligne.compte_le !== r.corps.compte_le_lu) {
      return { ligne, valeur, cle: r.cle }
    }
  }
  return null
}
