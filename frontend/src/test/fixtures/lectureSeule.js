/* Lot 69 — les champs encore modifiables d'un écran rendu en lecture seule (attendu : aucun).
   `:disabled` tient compte du `<fieldset disabled>` qui les entoure, comme le navigateur. */
export function champsOuverts(racine) {
  const champs = [...racine.querySelectorAll('input, select, textarea, [role="checkbox"]')]
  if (champs.length === 0) throw new Error('Aucun champ rendu : le contrôle ne prouverait rien.')
  return champs.filter((champ) => !champ.matches(':disabled')).map((champ) => champ.id || champ.dataset.testid || champ.outerHTML)
}
