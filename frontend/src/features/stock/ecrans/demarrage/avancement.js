import { compte } from '../../commun/mots'

/* Où en est chaque étape, d'après ce que le serveur sert. */
const PAS = ['non', 'Pas commencé']

export default function etapes({ brouillon, bilan, comptage, lieux, compteurs }) {
  const articles = compteurs?.total
  const un = brouillon ? [['encours', 'En cours'], `${compte(brouillon.lignes.length, 'article lu', 'articles lus')}, rien n'est encore écrit.`]
    : bilan ? [['fait', 'Fait'], `${compte(bilan.ecrits, 'article écrit', 'articles écrits')}.`]
      : [articles > 0 ? ['fait', compte(articles, 'article')] : articles === 0 ? PAS : null, 'Votre tableur : noms, références, quantités.']
  let deux = null
  if (lieux) deux = lieux.length > 1 ? ['fait', compte(lieux.length, 'lieu', 'lieux')] : PAS
  let trois = null
  if (comptage) {
    trois = comptage.fini ? ['fait', 'Fait']
      : comptage.comptes > 0 ? ['encours', `${comptage.comptes} comptés sur ${comptage.total}`] : PAS
  }
  let quatre = null
  if (compteurs) {
    const sans = compteurs.seuil_a_definir
    quatre = sans >= compteurs.total ? PAS : sans === 0 ? ['fait', 'Fait'] : ['encours', `${sans} à définir`]
  }
  return [
    { titre: 'Vos articles', etat: un[0], texte: un[1] },
    { titre: 'Vos lieux', etat: deux, texte: 'Le dépôt et les camionnettes.' },
    { titre: 'Premier comptage', etat: trois, texte: 'Lieu par lieu, en plusieurs fois si besoin.' },
    { titre: 'Seuils', etat: quatre, texte: 'À partir de quand vous prévenir.' },
  ]
}
