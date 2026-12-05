// AVPH1 — exemple de cadrage par emplacement photo de la visite (campagne
// L5 : photos illisibles = retour sur site). Texte court montré DANS la vue
// caméra, au moment de cadrer ; le `guide` servi par le serveur reste affiché
// sur la tuile, tel quel. Clés = codes des emplacements de
// `backend/django_core/apps/visites/visite_checklist.py` ; un code absent
// reçoit le cadrage générique.

export const CADRAGE_GENERIQUE = 'Sujet au centre, net et bien éclairé.'

const CADRAGES = {
  toiture_vue_generale: 'Tout le toit dans l’image, pris de loin ou d’en haut.',
  toiture_obstacles: 'Chaque obstacle avec le toit autour, pour voir l’ombre qu’il fait.',
  tableau_ouvert: 'Tableau ouvert, étiquettes et calibres lisibles.',
  tgbt_ouvert: 'TGBT ouvert, appareil de tête et étiquettes lisibles.',
  onduleur_mur: 'Le mur entier, avec un mètre déplié pour l’échelle.',
  cheminement_parcours: 'Le trajet des câbles, du toit vers l’onduleur.',
  general_facade: 'Toute la façade, depuis la rue.',
  toiture_structure_dessous: 'Mètre visible sur le chevron ou la panne.',
  toiture_etancheite: 'Joints et relevés en gros plan, nets.',
  toiture_lanterneaux: 'Chaque ouverture entière, avec son état visible.',
  comptage_plaque: 'Compteur en gros plan, chiffres lisibles.',
  comptage_contrat: 'La page entière, à plat, texte lisible.',
  acces_toiture: 'L’accès en entier : escalier, échelle ou trappe.',
  secours_existant: 'Plaque de l’appareil en gros plan, lisible.',
  accord_proprietaire: 'Le document entier, à plat, signature visible.',
  cellule_mt: 'Cellule entière, puis plaque en gros plan lisible.',
  transformateur_plaque: 'Plaque en gros plan, puissance et tension lisibles.',
  factures_mt: 'Une facture par photo, à plat, registres lisibles.',
}

export function cadragePourEmplacement(code) {
  return CADRAGES[code] || CADRAGE_GENERIQUE
}

/**
 * AVPH1 — emplacement suivant à photographier : le premier emplacement
 * REQUIS encore manquant ou à refaire après `codeCourant`, dans l'ordre des
 * catégories reçu (puis en reprenant au début). `null` quand il n'en reste
 * aucun. Rend `{categorie, code, libelle}`.
 */
export function emplacementSuivantManquant(categories, codeCourant) {
  const tous = []
  ;(categories || []).forEach((c) => (c.slots || []).forEach((s) => {
    tous.push({ categorie: c.categorie, code: s.code, libelle: s.libelle, requis: s.requis, etat: s.etat })
  }))
  const i = tous.findIndex((s) => s.code === codeCourant)
  const ordre = i < 0 ? tous : [...tous.slice(i + 1), ...tous.slice(0, i)]
  const s = ordre.find((e) => e.requis !== false && e.etat !== 'ok' && e.code !== codeCourant)
  return s ? { categorie: s.categorie, code: s.code, libelle: s.libelle } : null
}
