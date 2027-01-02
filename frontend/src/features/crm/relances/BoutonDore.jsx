import { useContext } from 'react'
import { Button } from '../../../ui'
import { SansDore } from './marqueSuivi'

/* L5S-212 — le bouton principal d'un panneau du suivi : doré, sauf quand la ligne dit que le doré de
   l'écran est ailleurs ou qu'un appel est en cours (`SansDore`). Hors de la file, rien ne change. */
export default function BoutonDore(props) {
  return <Button {...props} variant={useContext(SansDore) ? 'outline' : 'default'} />
}
