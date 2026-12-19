/* ACHT1104 — bloc « Prochaine action » de la fiche chantier (maquette Fiche).
   Affiche `prochaine_action` tel que le serveur le sert : rien n'est calculé ici.
   Le bouton or (un seul par écran) n'existe que si l'appelant fournit, pour le
   code servi, un gestionnaire : la table `gestes` est
   `{ [code]: { libelle, onClick, icone? } }`. Code inconnu ou absent : le texte
   reste, aucun faux bouton. Le libellé servi par le contrat (geste objet
   `{ code, libelle }`) prime sur celui de la table. */

function lireGeste(geste) {
  if (geste && typeof geste === 'object') return { code: geste.code ?? null, libelle: geste.libelle ?? null }
  return { code: typeof geste === 'string' && geste ? geste : null, libelle: null }
}

export default function ProchaineAction({ action = null, gestes = {}, niveauTitre = 2 }) {
  const Titre = `h${niveauTitre}`
  const servi = lireGeste(action?.geste)
  const branche = servi.code ? gestes?.[servi.code] : null
  const libelleBouton = servi.libelle || branche?.libelle || null
  const avecBouton = Boolean(branche && typeof branche.onClick === 'function' && libelleBouton)

  return (
    <section className="ch-prochaine" aria-label="Prochaine action">
      <Titre className="ch-prochaine__surtitre">Prochaine action</Titre>
      <p className="ch-prochaine__titre">{action?.libelle || 'À renseigner'}</p>
      {action?.detail ? <p className="ch-prochaine__detail">{action.detail}</p> : null}
      {avecBouton ? (
        <button type="button" className="ch-prochaine__bouton" onClick={branche.onClick}>
          {branche.icone ?? null}
          {libelleBouton}
        </button>
      ) : null}
    </section>
  )
}
