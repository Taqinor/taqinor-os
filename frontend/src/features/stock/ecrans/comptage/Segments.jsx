import { ecartDe } from './regles'

/* Un segment par article : compté (vert), avec un écart (brique barré), pas encore compté (vide). */
export default function Segments({ lignes, courant = null }) {
  const comptes = lignes.filter((l) => l.compte).length
  return (
    <span className="st-segments" role="img" aria-label={`${comptes} articles comptés sur ${lignes.length}`}>
      {lignes.map((l) => (
        <span key={l.id} data-etat={!l.compte ? 'vide' : ecartDe(l) ? 'ecart' : 'ok'} data-courant={l.id === courant || undefined} />
      ))}
    </span>
  )
}
