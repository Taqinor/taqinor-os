/* Les identifiants de l'application manquent au dossier : la carte de la maquette, sans bouton mort.
   RC7-6 — la phrase dépend du profil : on n'envoie pas le bureau « demander au bureau ».
   D-CHL5-46 — `acces` (servi au bureau seul) : un accès créé, même retiré, est dit par `AccesClient` ; la
   carte s'efface. Sans cette clé, le terrain ignore si le bureau l'a créé : on ne l'affirme pas. */
export default function IdentifiantsManquants({ sansMontant, acces }) {
  if (acces && acces.etat !== 'absent') return null
  const dit = sansMontant ? 'Absents du dossier : demandez-les au bureau.'
    : acces ? 'Pas encore créés.' : 'Pas encore créés, à faire ailleurs.'
  return (
    <div className="ch-reception__identifiants">
      <div><span className="ch-reception__rond" role="img" aria-label="manque" /><strong>Identifiants de l'application</strong></div>
      <p>{dit}</p>
    </div>
  )
}
