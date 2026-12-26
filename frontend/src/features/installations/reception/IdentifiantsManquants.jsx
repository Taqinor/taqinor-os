/* Les identifiants de l'application manquent au dossier : la carte de la maquette, sans bouton mort.
   RC7-6 — la phrase dépend du profil : on n'envoie pas le bureau « demander au bureau ».
   D-CHL5-46 — `acces` (servi au bureau seul) : un accès créé, même retiré, est dit par `AccesClient` ; la carte
   s'efface. Sans cette clé, le terrain ignore si le bureau l'a créé : on ne l'affirme pas. « Créer maintenant »
   (maquette) n'est là que si le serveur accepte ce geste de ce compte (`peut_creer`). */
export default function IdentifiantsManquants({ sansMontant, acces, occupe, onCreer }) {
  if (acces && acces.etat !== 'absent') return null
  const dit = sansMontant ? 'Absents du dossier : demandez-les au bureau.'
    : !acces ? 'Pas encore créés, à faire ailleurs.'
    : acces.peut_creer ? 'à créer avec le client' : 'à créer avec le client par un administrateur'
  return (
    <div className="ch-reception__identifiants">
      <div><span className="ch-reception__rond" role="img" aria-label="manque" /><strong>Identifiants de l'application</strong></div>
      <div className="ch-reception__creer">
        <p>{dit}</p>
        {acces?.peut_creer && onCreer ? (
          <button type="button" className="ch-reception__bouton" disabled={occupe} aria-label="Créer maintenant l'accès du client" onClick={onCreer}>Créer maintenant</button>
        ) : null}
      </div>
    </div>
  )
}
