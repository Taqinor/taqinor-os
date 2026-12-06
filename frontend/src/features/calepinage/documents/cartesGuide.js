/* ACAL1193 — les CINQ cartes de l'écran Documents guidé (maquette `Documents.dc.html`), choisies parmi
   les pièces SERVIES : l'inventaire `documents/` (CALX291) et l'inventaire `sorties/` (CALX19).
   Rien n'est inventé : une pièce que le serveur ne publie pas pour ce calepinage n'a pas de carte ;
   une pièce publiée mais indisponible garde sa carte, grisée, avec le motif servi. Les titres et
   descriptions sont ceux de la maquette (texte fixe, aucun chiffre). */

const CARTES = [
  { cle: 'plan_pose', vignette: 'plan_pose', source: 'sortie', code: 'plan_pose_pdf', titre: 'Plan de pose pour l’équipe',
    description: 'Place de chaque panneau, distances aux bords du toit, chaînes en couleur. PDF.' },
  // ACAL1723 — l'ÉTAT de la carte (prête / il manque) est celui de la pièce `plan_cablage` servie ; ce qu'elle LIVRE est
  // le schéma unifilaire dessiné (`schema-unifilaire.pdf/`, ACAL1507), plus le plan de câblage (modules teintés).
  { cle: 'schema', vignette: 'schema', source: 'document', code: 'plan_cablage', livre: 'schema_unifilaire', titre: 'Schéma électrique',
    // R52 — « avec la section de chaque câble » retiré : le PDF n'écrit une section que si le calepinage porte des
    // longueurs de câble, et `documents/` ne sert aucune clé qui le dise. Pour le promettre de nouveau, le serveur
    // devrait publier, sur la pièce `plan_cablage`, un booléen « sections présentes » (au vu de `liaisons`).
    description: 'Des panneaux au compteur, en un seul schéma. PDF.' },
  { cle: 'note_calcul', vignette: 'note_calcul', source: 'sortie', code: 'note_calcul_pdf', titre: 'Note de calcul',
    description: 'Tension par temps froid, câbles, protections : chaque chiffre avec sa règle. PDF.' },
  { cle: 'rapport_etude', vignette: 'rapport_etude', source: 'document', code: 'rapport_etude', titre: 'Rapport d’étude',
    description: 'Production mois par mois, pertes, ombres, et ce que le calcul ne prend pas en compte. PDF.' },
  { cle: 'dxf', vignette: 'dxf', source: 'sortie', code: 'dxf', titre: 'Plan au format DXF',
    description: 'Pour AutoCAD ou un autre logiciel de dessin : chaque panneau numéroté, avec son pan et sa chaîne.',
    // ACAL1721 — le DXF porte N, PAN et CHAINE par module ; la chaîne n'y est écrite que si le câblage est publié.
    descriptionSansChaine: 'Pour AutoCAD ou un autre logiciel de dessin : chaque panneau numéroté, avec son pan.' },
]

/** ACAL1931 — le motif d'une pièce de `sorties/` quand l'inventaire entier n'a pas pu être lu : la carte
    reste à l'écran, grisée, au lieu de disparaître en silence (aucune donnée du serveur n'est inventée). */
export const MOTIF_SORTIES_ILLISIBLES = 'La liste des plans et exports n’a pas pu être lue : rechargez la page.'

/** Les cartes à montrer : `{cle, vignette, titre, description, source, code, entree, disponible, motif,
    apercu}` — `apercu` : 'html' (aperçu serveur de `documents/`), 'pdf' (la pièce PDF ouverte dans un
    onglet) ou `null` (le DXF ne s'affiche pas : pas de bouton). `sortiesIllisibles` : l'inventaire
    `sorties/` a refusé de se lire — ses cartes restent, grisées avec MOTIF_SORTIES_ILLISIBLES. */
export function cartesGuide(documents, sorties, { sortiesIllisibles = false } = {}) {
  return CARTES.flatMap((carteBrute) => {
    let carte = carteBrute
    const liste = carte.source === 'document' ? documents : sorties
    if (carte.source !== 'document' && sortiesIllisibles && !Array.isArray(liste)) {
      return [{ ...carte, entree: null, disponible: false, motif: MOTIF_SORTIES_ILLISIBLES, apercu: null }]
    }
    const entree = (liste || []).find((e) => e.code === carte.code)
    if (!entree) return []
    // ACAL1721 — sans chaîne publiée (pièce `plan_cablage` non prête), la carte ne promet pas de chaîne.
    const cablagePret = (documents || []).some((e) => e.code === 'plan_cablage' && e.disponible)
    if (carte.descriptionSansChaine && !cablagePret) carte = { ...carte, description: carte.descriptionSansChaine }
    let apercu = null
    if (carte.livre === 'schema_unifilaire') apercu = 'pdf'
    else if (carte.source === 'document' && entree.apercu) apercu = 'html'
    else if (entree.format === 'pdf') apercu = 'pdf'
    return [{ ...carte, entree, disponible: Boolean(entree.disponible), motif: entree.motif_indisponible || '', apercu }]
  })
}
