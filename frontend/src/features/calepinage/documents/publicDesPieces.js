/* D107-9 — à QUI s'adresse chaque pièce de l'écran Documents. Un seul registre, lu par les cartes guidées
   (`ColonneDocuments.jsx`) et par la vue Expert (`PanneauDocuments.jsx`) : les deux vues ne peuvent pas se contredire.
   Les codes sont ceux des inventaires servis `documents/` et `sorties/` ; `schema_unifilaire` est ce que livre la carte
   « Schéma électrique » et `kml` l'export hors inventaire. Une pièce sans public connu n'affiche rien : l'écran
   n'attribue jamais un destinataire au hasard. */

export const PUBLIC_CLIENT = 'Pour le client'
export const PUBLIC_POSE = 'Pour l’équipe de pose'
export const PUBLIC_DISTRIBUTEUR = 'Pour le distributeur d’électricité'
export const PUBLIC_INTERNE = 'Usage interne'

const PUBLIC_PAR_CODE = {
  // `documents/`
  rapport_etude: PUBLIC_CLIENT,
  rapport_ombrage: PUBLIC_INTERNE,
  export_projet_json: PUBLIC_INTERNE,
  plan_cablage: PUBLIC_POSE,
  manuel_proprietaire: PUBLIC_CLIENT,
  document_asbuilt: PUBLIC_INTERNE,
  dossier_fin_chantier: PUBLIC_CLIENT,
  diagramme_pertes: PUBLIC_INTERNE,
  presentation_compacte: PUBLIC_INTERNE,
  pertes_en_postes: PUBLIC_CLIENT,
  // `sorties/`
  planche_pdf: PUBLIC_POSE,
  planche_svg: PUBLIC_INTERNE,
  planche_png: PUBLIC_INTERNE,
  plan_pose_pdf: PUBLIC_POSE,
  plan_toiture_pdf: PUBLIC_POSE,
  plan_masse_pdf: PUBLIC_DISTRIBUTEUR,
  note_calcul_pdf: PUBLIC_DISTRIBUTEUR,
  dxf: PUBLIC_INTERNE,
  tableur_xlsx: PUBLIC_INTERNE,
  tableur_csv: PUBLIC_INTERNE,
  image_3d: PUBLIC_CLIENT,
  pack_technique: PUBLIC_POSE,
  plan_lestage_pdf: PUBLIC_POSE,
  // hors inventaire
  schema_unifilaire: PUBLIC_DISTRIBUTEUR,
  kml: PUBLIC_INTERNE,
}

/** Le public d'une pièce (« Pour le client »…), ou `null` quand son code n'est pas au registre. */
export function publicDeLaPiece(code) {
  return Object.hasOwn(PUBLIC_PAR_CODE, code) ? PUBLIC_PAR_CODE[code] : null
}
