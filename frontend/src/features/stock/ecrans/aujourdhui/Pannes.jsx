import { EtatLecture } from '../../commun/Pieces'
import { PANNES } from './textes'

/* Une phrase et « Réessayer » par section de `parmi` que le serveur n'a pas pu lire. */
export default function Pannes({ donnees, parmi, relire }) {
  const noms = parmi.filter((s) => donnees.sections_en_erreur?.includes(s))
  if (!noms.length) return null
  return <div className="st-pannes">{noms.map((s) => <EtatLecture key={s} erreur={PANNES[s]} relire={relire} />)}</div>
}
