import { libellePasseOutreDevisFige } from './projet'

/* ============================================================================
   P95 — L'ÉTAT DU DEVIS LIÉ, DIT SUR TOUTES LES ÉTAPES (bande d'alertes de la coque).
   Le compte que le gel arrête a déjà le bandeau « Lecture seule » de l'écran (`pv20-lecture-seule`). Le DIRECTEUR, à qui le
   serveur ouvre l'atelier (`devis_lie.conception_franchissable`), ne lisait rien et ne trouvait pas « Réviser » : il a ici le
   même bandeau (le motif du serveur), plus SON geste. Tout est lu du design-context, rien n'est redéduit d'un rôle.
   ========================================================================== */

export default function BandeauDevisLie({ contexte, lectureSeule = false, onReviser = null, onPasserOutre = null }) {
  const lie = contexte?.calepinage?.devis_lie ?? null
  if (lectureSeule || lie?.id == null) return null
  const peutReviser = Boolean(onReviser) && contexte.revision_possible === true && contexte.permissions?.peut_modifier !== false
  const passerOutre = libellePasseOutreDevisFige(contexte)
  if (!passerOutre) return null
  return (
    <div className="cal-alerte-entiere" data-testid="cal-devis-fige-directeur" data-ton="info" role="status">
      <p><strong>Lecture seule</strong></p>
      <p>{`${contexte.raison_lecture_seule || 'Le devis lié ne suit plus la conception.'} En tant que directeur, vous pouvez passer outre.`}</p>
      <div>
        {peutReviser && (
          <button type="button" data-testid="acal-reviser-lecture-seule" onClick={() => onReviser(lie.id, lie.reference ?? '')}>
            Réviser (nouvelle version)
          </button>
        )}
        {onPasserOutre && <button type="button" data-testid="cal-passer-outre-bandeau" onClick={onPasserOutre}>{passerOutre}</button>}
      </div>
    </div>
  )
}
