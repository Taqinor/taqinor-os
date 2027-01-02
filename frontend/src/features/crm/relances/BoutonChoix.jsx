import { useContext } from 'react'
import { Button } from '../../../ui'
import { ChoixSobres } from './marqueSuivi'

/* L5S-212 — un choix parmi plusieurs (réponse, genre de report, pièce). Dans la file, le choix pris se lit
   à son cadre et à son fond, jamais en doré : le doré dit le geste à faire. Ailleurs, rien ne change. */
export default function BoutonChoix({ choisi, ...props }) {
  const sobre = useContext(ChoixSobres)
  if (!choisi) return <Button {...props} variant="outline" />
  return sobre
    ? <Button {...props} variant="secondary" className="border border-foreground" />
    : <Button {...props} variant="default" />
}
