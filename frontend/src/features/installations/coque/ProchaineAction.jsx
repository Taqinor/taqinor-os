/* ACHT1104 — bloc « Prochaine action » de la fiche chantier (maquette Fiche).
   Affiche `prochaine_action` tel que le serveur le sert : rien n'est calculé ici.
   Le bouton or (un seul par écran) n'existe que si l'appelant fournit, pour le
   code servi, un gestionnaire : la table `gestes` est
   `{ [code]: { libelle, onClick, icone? } }`. Code inconnu ou absent : le texte
   reste, aucun faux bouton. Le libellé servi par le contrat (geste objet
   `{ code, libelle }`) prime sur celui de la table. `refus` : texte d'un envoi
   refusé, dit avant le bouton ; `occupe` : envoi en cours. `fin` : le chantier est
   terminé (« Chantier clôturé »), rien n'est « à renseigner ». */

function lireGeste(geste) {
  if (geste && typeof geste === 'object') return { code: geste.code ?? null, libelle: geste.libelle ?? null }
  return { code: typeof geste === 'string' && geste ? geste : null, libelle: null }
}

// C2 — sans bouton, le bloc dit QUI agit (jamais un bouton mort). Les gestes
// de vente ne sont servis qu'avec ``ventes_voir`` + ``prix_vente_voir``
// (apps/installations/prochaine_action.py, ``_GESTES_VENTE``) ; le reste du
// chantier s'écrit avec ``installation_gerer``.
const QUI_AGIT_VENTE = 'À faire depuis la vente, par un profil qui voit les montants.'
const QUI_AGIT = {
  demander_acompte: QUI_AGIT_VENTE,
  facturer_etape: QUI_AGIT_VENTE,
  terminer_pose: 'À faire sur place, par l’équipe de pose.',
  confirmer_pose: 'À faire par le bureau : il appelle ou écrit au client.',
}
const QUI_AGIT_CHANTIER = 'À faire par le responsable du chantier.'

export default function ProchaineAction({ action = null, gestes = {}, niveauTitre = 2, refus = null, occupe = false, fin = null }) {
  const Titre = `h${niveauTitre}`
  const servi = lireGeste(action?.geste)
  const branche = servi.code ? gestes?.[servi.code] : null
  const libelleBouton = servi.libelle || branche?.libelle || null
  const avecBouton = Boolean(branche && typeof branche.onClick === 'function' && libelleBouton)

  return (
    <section className="ch-prochaine" aria-label="Prochaine action">
      <Titre className="ch-prochaine__surtitre">Prochaine action</Titre>
      <p className="ch-prochaine__titre">{action?.libelle || fin || 'À renseigner'}</p>
      {action?.detail ? <p className="ch-prochaine__detail">{action.detail}</p> : null}
      {refus ? <p role="alert" className="ch-prochaine__detail">{refus}</p> : null}
      {avecBouton ? (
        <button type="button" className="ch-prochaine__bouton" onClick={branche.onClick}
          disabled={occupe} aria-busy={occupe || undefined}>
          {branche.icone ?? null}
          {libelleBouton}
        </button>
      ) : action ? (
        <p className="ch-prochaine__qui">{QUI_AGIT[action.cle] ?? QUI_AGIT_CHANTIER}</p>
      ) : null}
    </section>
  )
}
