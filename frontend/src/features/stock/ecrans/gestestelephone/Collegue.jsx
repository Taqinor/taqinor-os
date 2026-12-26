import { useCallback } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { lectures } from '../../commun/api'
import { heure, jour } from '../../commun/mots'
import useLecture from '../../commun/useLecture'

const FAIT = { chargement: 'a chargé cette liste', retour: 'a rendu ce matériel' }

/** « Omar a chargé cette liste à 08:41 » : le dernier geste d'un collègue, lu au journal. Sans réponse, rien. */
export default function Collegue({ chantier, genre, auj, className = 'st-etat' }) {
  const moi = useSelector((s) => s.auth.user?.id)
  const lire = useCallback(() => lectures.journal({ genre, installation: chantier, page_size: 5 }), [genre, chantier])
  const g = useLecture(lire).donnees?.results?.find((x) => !x.annulee_par)
  if (!g?.par || g.par.id === moi) return null
  const date = g.date.slice(0, 10)
  return (
    <p className={className} role="status">
      <span>{g.par.nom} {FAIT[genre]} {date === auj?.genere_le?.slice(0, 10) ? '' : `${jour(date, { relatif: false })} `}à {heure(g.date)}</span>
      <Link className="st-collegue__voir" to={`/stock/mouvements?chantier=${chantier}`}>Voir</Link>
    </p>
  )
}
