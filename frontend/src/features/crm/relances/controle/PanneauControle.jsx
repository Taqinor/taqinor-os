// L5S-161 — le contrôle par-dessus la file : panneau à droite sur ordinateur, plein écran au téléphone. La file
// reste montée dessous, avec sa ligne marquée et son défilement ; elle n'est relue qu'à la fermeture, et
// seulement si un geste a écrit. Le même contenu a son adresse, que le rail ouvre.
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '../../../../ui'
import { ADRESSE_CONTROLE } from '../libellesSuivi'

/** `children(signalerEcrit)` : le contrôle entier, monté seulement quand le panneau est ouvert. */
export default function PanneauControle({ children, onEcrit }) {
  const [ouvert, setOuvert] = useState(false)
  const [ecrit, setEcrit] = useState(false)
  const declencheur = useRef(null)
  const basculer = (v) => {
    setOuvert(v)
    if (!v && ecrit) { setEcrit(false); onEcrit() }
  }
  return (
    <Sheet open={ouvert} onOpenChange={basculer}>
      <SheetTrigger ref={declencheur} className="cs-carte__lien cs-carte__lien--suite focus-ring">
        Ouvrir{' '}<span className="sr-only">le contrôle</span>
      </SheetTrigger>
      <SheetContent
        side="right" className="crm-jetons cs-panneau" aria-describedby={undefined}
        // Le clavier revient au bouton sans faire défiler la file.
        onCloseAutoFocus={(e) => { e.preventDefault(); declencheur.current?.focus({ preventScroll: true }) }}
      >
        <header className="cs-panneau__tete">
          <SheetTitle>Contrôle{' '}<span className="sr-only">du suivi</span></SheetTitle>
          <Link to={ADRESSE_CONTROLE} className="cs-carte__lien focus-ring">Page entière</Link>
        </header>
        {children(() => setEcrit(true))}
      </SheetContent>
    </Sheet>
  )
}
