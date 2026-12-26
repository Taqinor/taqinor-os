const ETATS = {
  actif: 'Le client a déjà un accès à son espace.',
  retire: "L'accès du client à son espace a été retiré : il se rouvre dans « Portail client », « Comptes d'accès ».",
  absent: "Le client n'a pas encore d'accès à son espace : un administrateur peut le créer.",
}

/* D-CHL5-46 — l'accès du client à son espace, dit au bureau. Le bouton n'est là que si le serveur l'accepte
   (`peut_creer`) ; `dit` est la phrase du serveur (créé, e-mail parti ou non). `surLaCarte` : la carte des
   identifiants, juste au-dessus, dit déjà l'accès absent et porte le geste ; il n'est pas répété ici. */
export default function AccesClient({ acces, occupe, dit, onCreer, refus, surLaCarte }) {
  if (!acces) return null
  return (
    <>
      {surLaCarte && !dit ? null : acces.peut_creer && !dit
        ? <p className="ch-reception__note ch-reception__liens"><button type="button" className="ch-reception__lien" disabled={occupe} onClick={onCreer}>Créer l&apos;accès du client</button></p>
        : <p className="ch-reception__note" role="status">{dit ?? ETATS[acces.etat]}</p>}
      {refus}
    </>
  )
}
