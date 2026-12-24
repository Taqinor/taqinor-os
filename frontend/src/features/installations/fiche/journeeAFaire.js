/* La journée de pose encore à faire la plus tôt datée : LA règle de
   `planification_pose._pose_ouverte` (à préparer ou prête, non annulée), donc
   celle que « Replanifier la pose » déplace. */
export const journeeAFaire = (interventions) => (interventions ?? [])
  .filter((i) => i?.type_intervention === 'pose' && !i.annulee && !i.date_realisee && i.date_prevue
    && ['a_preparer', 'prete'].includes(i.statut ?? 'a_preparer'))
  .sort((a, b) => a.date_prevue.localeCompare(b.date_prevue))[0] ?? null
