/* DOC-PUBLIC — à qui s'adresse chaque pièce des étapes Documents (guidée et Expert).
   Le serveur ne sert aucune clé « public » sur `documents/` ni `sorties/` : c'est une table D'ÉCRAN, unique (publics
   tranchés par D-ACAL-372), rangée par code servi (`schema_unifilaire` : la carte guidée qui livre le schéma). Un code inconnu ne dit rien — jamais deviné. */
const CLIENT = 'Pour : le client'
const POSEUR = 'Pour : le poseur'
const DISTRIBUTEUR = 'Pour : le distributeur'
const INTERNE = 'Usage interne'

const PUBLICS = {
  rapport_etude: CLIENT,
  rapport_ombrage: INTERNE,
  manuel_proprietaire: CLIENT,
  document_asbuilt: INTERNE,
  dossier_fin_chantier: CLIENT,
  presentation_compacte: INTERNE,
  pertes_en_postes: CLIENT,
  image_3d: CLIENT,
  export_projet_json: INTERNE,
  diagramme_pertes: INTERNE,
  kml: INTERNE,
  dxf: INTERNE,
  tableur_xlsx: INTERNE,
  tableur_csv: INTERNE,
  plan_cablage: POSEUR,
  planche_pdf: POSEUR,
  planche_svg: POSEUR,
  planche_png: POSEUR,
  plan_pose_pdf: POSEUR,
  plan_toiture_pdf: POSEUR,
  plan_lestage_pdf: POSEUR,
  pack_technique: POSEUR,
  schema_unifilaire: DISTRIBUTEUR,
  note_calcul_pdf: DISTRIBUTEUR,
  plan_masse_pdf: DISTRIBUTEUR,
}

export function publicDe(code) {
  return PUBLICS[code] ?? ''
}
