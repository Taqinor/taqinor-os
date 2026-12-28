/* L5S-207 — signe d'état : la forme (triangle, anneau, point) ET un mot, pour se
   lire sans la couleur. `children` précise le mot ; sans lui, le mot de l'état. */
const MOTS = { regler: 'à régler', surveiller: 'à surveiller', ok: 'tout va bien' }

export default function SigneEtat({ etat, children }) {
  if (!Object.hasOwn(MOTS, etat)) return null
  return <span className={`cs-signe cs-signe--${etat}`}>{children || MOTS[etat]}</span>
}
