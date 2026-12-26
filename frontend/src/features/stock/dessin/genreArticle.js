/* Stock L5 — le genre de dessin d'un article : d'abord le type déclaré de sa catégorie, sinon les mots de
   son nom et de sa catégorie. `null` = inconnu (l'écran dessine une boîte, jamais un autre matériel). */
const PAR_TYPE = {
  panneau: 'panneau', onduleur: 'onduleur', batterie: 'batterie', pompe: 'pompe', variateur: 'variateur', cable: 'cable',
  protection: 'coffret', coffret: 'coffret',
}
// Ordre voulu : le plus précis d'abord (« coffret variateur » est un coffret, « câble de pompe » un câble).
const PAR_MOT = [
  [/\bmc4\b|connecteur/, 'connecteur'],
  [/coffret|disjoncteur|parafoudre|sectionneur|fusible/, 'coffret'],
  [/\bcables?\b|touret/, 'cable'],
  [/crochet|fixation|\bvis\b|\bbrides?\b/, 'crochet'],
  [/\brails?\b|structure|profile/, 'rail'],
  [/variateur|\bvfd\b/, 'variateur'],
  [/pompe/, 'pompe'],
  [/batterie/, 'batterie'],
  [/onduleur/, 'onduleur'],
  [/panneau|module pv/, 'panneau'],
]
// Les appareils de tableau que la planche dessine un par un : reconnus au premier mot du nom seulement,
// pour qu'un coffret (ou un onduleur) qui en contient reste ce qu'il est.
const APPAREILS = [
  [/^disjoncteur\b.*\bdc\b/, 'disjoncteurDc'],
  [/^disjoncteur\b/, 'disjoncteurAc'],
  [/^parafoudre\b/, 'parafoudre'],
  [/^(interrupteur[- ])?sectionneur\b/, 'sectionneur'],
  [/^compteur\b.*\bmono/, 'compteurMono'],
  [/^compteur\b/, 'compteur'],
]
const sansAccent = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function genreArticle(produit) {
  if (!produit) return null
  const categorie = produit.categorie && typeof produit.categorie === 'object' ? produit.categorie : null
  const type = produit.categorie_type ?? categorie?.type_equipement
  const nom = sansAccent(produit.nom ?? produit.designation ?? produit.produit_nom)
  const appareil = APPAREILS.find(([motif]) => motif.test(nom))
  if (appareil) return appareil[1]
  if (PAR_TYPE[type]) return PAR_TYPE[type]
  const famille = sansAccent(categorie?.nom ?? produit.categorie_nom)
  for (const texte of [nom, famille]) {
    const trouve = texte && PAR_MOT.find(([motif]) => motif.test(texte))
    if (trouve) return trouve[1]
  }
  return null
}
