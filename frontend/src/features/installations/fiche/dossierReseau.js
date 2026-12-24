/* Dossier réseau (loi 82-21) — `non_concerne` est aussi la valeur de DÉPART du régime et du
   statut. Le serveur seul sait si quelqu'un l'a dit : son point « Prêt à poser » est alors
   acquis. Sinon le champ est vide, « À renseigner » ; choisir « Non concerné » est alors une
   vraie réponse, donc envoyée (seuls les champs modifiés partent). */
export function valeurDossier(chantier, cle) {
  const v = chantier?.[cle] || 'non_concerne'
  const point = chantier?.pret_a_poser?.points?.find((p) => p?.cle === 'dossier_82_21')
  return v === 'non_concerne' && point?.ok !== true ? '' : v
}
