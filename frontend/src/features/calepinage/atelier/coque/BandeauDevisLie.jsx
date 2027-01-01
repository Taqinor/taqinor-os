import { libellePasseOutreDevisFige } from './projet'

/* ============================================================================
   P95 — L'ÉTAT DU DEVIS LIÉ, DIT SUR TOUTES LES ÉTAPES (bande d'alertes de la coque).
   Le compte que le gel arrête a déjà le bandeau « Lecture seule » de l'écran (`pv20-lecture-seule`). Le DIRECTEUR, à qui le
   serveur ouvre l'atelier (`devis_lie.conception_franchissable`), ne lisait rien et ne trouvait pas « Réviser » : il a ici le
   même bandeau (le motif du serveur), plus SON geste. Un devis ENVOYÉ laisse l'atelier modifiable : P95-02, seule l'étape
   Résultats disait que les changements n'y entrent pas. Tout est lu du design-context, rien n'est redéduit d'un rôle.
   ========================================================================== */

export default function BandeauDevisLie({ contexte, lectureSeule = false, onReviser = null, onPasserOutre = null }) {
  const lie = contexte?.calepinage?.devis_lie ?? null
  if (lectureSeule || lie?.id == null || contexte.archive === true) return null // archivé : `BandeauArchive` le dit, seul
  const peutReviser = Boolean(onReviser) && contexte.revision_possible === true && contexte.permissions?.peut_modifier !== false
  const passerOutre = libellePasseOutreDevisFige(contexte)
  if (lie.statut === 'envoye') {
    return (
      <div className="cal-alerte-entiere" data-testid="cal-devis-envoye" data-ton="info" role="status">
        <p><strong>Devis envoyé</strong></p>
        <p>{`Le devis ${lie.reference ? `${lie.reference} ` : ''}est chez le client et ne change plus : vos changements n’y entrent que par une nouvelle version.`}</p>
        {contexte.modifiable === true && contexte.permissions?.peut_modifier !== false && (
          <p>Le toit, les panneaux et l’étude restent modifiables ici : ils s’enregistrent dans ce dossier.</p>
        )}
      </div>
    )
  }
  if (!passerOutre) return null
  return (
    <div className="cal-alerte-entiere" data-testid="cal-devis-fige-directeur" data-ton="info" role="status">
      <p><strong>Lecture seule</strong></p>
      <p>{`${contexte.raison_lecture_seule || 'Le devis lié ne suit plus la conception.'} En tant que directeur, vous pouvez passer outre.`}</p>
      {/* L93 — deux gestes distincts : le sûr d'abord, plein ; le risqué à part, en contour (ils se lisaient comme une seule phrase). */}
      <div className="flex flex-wrap items-center gap-6">
        {peutReviser && (
          <button type="button" className="rounded-lg border border-primary bg-primary px-3 text-sm font-semibold text-primary-foreground"
            data-testid="acal-reviser-lecture-seule" onClick={() => onReviser(lie.id, lie.reference ?? '')}>
            Réviser (nouvelle version)
          </button>
        )}
        {onPasserOutre && <button type="button" className="rounded-lg border border-foreground/40 px-3 text-sm font-medium text-foreground" data-testid="cal-passer-outre-bandeau" onClick={onPasserOutre}>{passerOutre}</button>}
      </div>
    </div>
  )
}
