import { compte } from '../../commun/mots'

/* Où en est chaque étape, d'après ce que le serveur sert. */
const PAS = ['non', 'Pas commencé']

export const CLES = ['articles', 'lieux', 'comptage', 'seuils']

/* L'état gardé par société fait foi ; les mots précisent avec ce que les autres lectures savent. */
function servi(etape, etat) {
  if (!etape) return etat
  if (etape.etat === 'a_faire') return PAS
  const [sorte, mot] = etat ?? []
  if (etape.etat === 'en_cours') return ['encours', sorte === 'encours' ? mot : 'En cours']
  return ['fait', sorte === 'fait' ? mot : 'Fait']
}

export default function etapes({ guide, brouillon, incertain, relus, bilan, comptage, lieux, compteurs }) {
  const articles = compteurs?.total
  const ecrits = (n, deja) => (!n && deja ? compte(deja, 'article déjà au catalogue', 'articles déjà au catalogue')
    : compte(n, 'article écrit', 'articles écrits'))
  let un
  if (brouillon?.faites?.length) un = [['encours', 'En cours'], `${ecrits(brouillon.ecrits, brouillon.deja)}, des lignes restent à corriger.`]
  else if (brouillon) {
    // Un envoi resté sans réponse : on ne dit jamais que rien n'est écrit.
    const suite = !incertain ? "rien n'est encore écrit" : relus ? `${relus.nombre} sur ${relus.sur} au catalogue` : "on ne sait pas ce qui est écrit"
    un = [['encours', 'En cours'], `${compte(brouillon.lignes.length - brouillon.vides.length, 'article lu', 'articles lus')}, ${suite}.`]
  }
  else if (bilan) un = [['fait', 'Fait'], `${ecrits(bilan.ecrits, bilan.deja)}.`]
  else un = [articles > 0 ? ['fait', compte(articles, 'article')] : articles === 0 ? PAS : null, 'Votre tableur : noms, références, quantités.']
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
  const liste = [
    { titre: 'Vos articles', etat: un[0], texte: un[1] },
    { titre: 'Vos lieux', etat: deux, texte: 'Le dépôt et les camionnettes.' },
    { titre: 'Premier comptage', etat: trois, texte: 'Lieu par lieu, en plusieurs fois si besoin.' },
    { titre: 'Seuils', etat: quatre, texte: 'À partir de quand vous prévenir.' },
  ]
  return liste.map((e, i) => {
    const etape = guide?.etapes?.find((s) => s.cle === CLES[i])
    return { ...e, cle: CLES[i], etat: servi(etape, e.etat), servi: etape ?? null }
  })
}
