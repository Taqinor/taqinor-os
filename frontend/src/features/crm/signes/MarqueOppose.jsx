// « Ne plus contacter », en toutes lettres : la ligne du tableau, la ligne du
// téléphone et la carte portent le même signe.
// Nouveau fichier car : trois écrans le montrent, il n'a sa place dans aucun.
import { estOppose } from '../stages'

export default function MarqueOppose({ lead }) {
  if (!estOppose(lead)) return null
  return <span className="sg-oppose">Ne plus contacter</span>
}
