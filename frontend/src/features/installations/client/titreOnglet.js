// Le titre d'onglet de la page publique, posé par la page seule : l'aperçu interne du suivi
// laisse l'onglet de l'ERP tel quel. Marque = nom servi ; sans suivi servi, titre neutre (D-CHL5-16).
export function titreOnglet(suivi) {
  if (!suivi) return 'Suivi de votre intervention'
  return ['Suivi de votre installation', suivi.societe?.nom].filter(Boolean).join(' · ')
}
