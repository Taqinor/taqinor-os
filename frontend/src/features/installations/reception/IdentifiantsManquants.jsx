/* Les identifiants de l'application manquent au dossier : la carte de la maquette, sans bouton mort.
   RC7-6 — la phrase dépend du profil : on n'envoie pas le bureau « demander au bureau ». */
export default function IdentifiantsManquants({ sansMontant }) {
  return (
    <div className="ch-reception__identifiants">
      <div><span className="ch-reception__rond" role="img" aria-label="manque" /><strong>Identifiants de l'application</strong></div>
      <p>{sansMontant ? 'Pas encore créés : demandez-les au bureau.' : 'Pas encore créés, à faire ailleurs.'}</p>
    </div>
  )
}
