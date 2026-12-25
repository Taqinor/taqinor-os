import { useState } from 'react'

const ETATS = {
  actif: 'Le client a déjà un accès à son espace.',
  retire: "L'accès du client à son espace a été retiré : il se rouvre dans « Portail client », « Comptes d'accès ».",
  absent: "Le client n'a pas encore d'accès à son espace : un administrateur peut le créer.",
}

/* D-CHL5-46 — l'accès du client à son espace, dit au bureau. Le bouton n'est là que si le serveur l'accepte
   (`peut_creer`) ; le résultat affiché est la phrase du serveur (créé, e-mail parti ou non). */
export default function AccesClient({ acces, occupe, onCreer, refus }) {
  const [dit, setDit] = useState(null)
  if (!acces) return null
  return (
    <>
      {acces.peut_creer && !dit
        ? <p className="ch-reception__note ch-reception__liens"><button type="button" className="ch-reception__lien" disabled={occupe} onClick={() => onCreer(setDit)}>Créer l&apos;accès du client</button></p>
        : <p className="ch-reception__note" role="status">{dit ?? ETATS[acces.etat]}</p>}
      {refus}
    </>
  )
}
