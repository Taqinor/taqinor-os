/* PEM21 — sur la fiche d'exemple ouverte et sur son devis d'essai (référence `EXEMPLE-…`). Les
   boutons d'envoi restent là : le serveur refuse, et son message s'affiche. `avis` : le manque que
   le serveur a dit à la création (numéro absent du profil), passé par la navigation. */
import { useLocation } from 'react-router-dom'

export default function BandeauExemple({ className = '' }) {
  const avis = useLocation().state?.avisExemple
  return (
    <div role="note" className={`rounded-lg border border-dashed border-muted-foreground px-3 py-2 text-sm ${className}`}>
      <p className="m-0 font-semibold">Fiche d’exemple — rien n’est envoyé à un client</p>
      {avis && <p className="m-0 mt-1 text-muted-foreground">{avis}</p>}
    </div>
  )
}
