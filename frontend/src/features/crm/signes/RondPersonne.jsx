// Le rond aux initiales : fond pâle, couleur stable par personne, qui ne veut rien dire.
import { initials } from '../../../ui/Avatar'
import { initiale } from './initiale'

// Fond puis texte. Ni le rouge du retard, ni le vert de « gagné ».
const TEINTES = [
  ['#e7ecfb', '#22347a'],
  ['#fbeede', '#7a4a12'],
  ['#f6e6ef', '#7a2452'],
  ['#e6f1f6', '#1d5266'],
  ['#efeaf9', '#48307e'],
]

function teinteDe(nom) {
  const [fond, texte] = TEINTES[[...nom].reduce((somme, c) => somme + c.charCodeAt(0), 0) % TEINTES.length]
  return { background: fond, color: texte }
}

/**
 * @param {string} nom    nom complet : initiales, couleur, survol
 * @param {number} [taille] diamètre en px (24, 26, 28, 32 ou 40 dans la maquette)
 * @param {boolean} [muet]  vrai quand le nom est déjà écrit à côté
 * @param {1|2} [lettres]   nombre d'initiales affichées
 * @param {boolean} [arrete] compte inactif : rond grisé, et c'est dit même quand `muet`
 */
export default function RondPersonne({ nom, taille = 28, muet = false, lettres = 2, arrete = false }) {
  const texte = String(nom ?? '').trim()
  const inactif = arrete && texte !== ''
  const libelle = inactif ? `${texte}, compte inactif` : texte || 'Personne non désignée'
  const etat = (!texte && 'vide') || (inactif && 'arrete')
  let acces = { role: 'img', 'aria-label': libelle }
  if (muet) acces = inactif ? { role: 'img', 'aria-label': 'compte inactif' } : { 'aria-hidden': true }
  return (
    <span
      className={`sg-rond${etat ? ` sg-rond-${etat}` : ''}`}
      style={{ ...(etat ? null : teinteDe(texte)), width: taille, height: taille, fontSize: taille >= 40 ? 16 : 12 }}
      title={libelle}
      {...acces}
    >
      {initiale(texte, lettres) || '?'}
    </span>
  )
}

// Un compte numéroté (« Commercial 1 ») garde son numéro : « C1 ».
function initialesResponsable(nom) {
  const net = String(nom).trim()
  return /\d$/.test(net) ? `${net[0].toUpperCase()}${net.slice(-1)}` : initials(net)
}

/**
 * Le responsable d'un lead : « moi » en bleu nuit et lettres or, les autres en pâle.
 * @param {string} [nom] responsable du lead (`owner_nom`)
 * @param {string} [moi] identifiant du compte connecté, dans la même forme
 */
export function Responsable({ nom, moi, taille = 24 }) {
  if (!nom) return <span className="sg-resp sg-resp-aucun">Sans responsable</span>
  return (
    <span className="sg-resp" title={nom}>
      <span
        aria-hidden="true"
        className={`sg-rond ${moi && nom === moi ? 'sg-rond-moi' : 'sg-rond-autre'}`}
        style={{ width: taille, height: taille, fontSize: 12 }}
      >
        {initialesResponsable(nom) || '?'}
      </span>
      <span className="sg-resp-nom">{nom}</span>
    </span>
  )
}
