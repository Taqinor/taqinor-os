/* TP-40 — la PORTÉE de chaque réglage, du point de vue du bureau : ce qui
   change, et ce que le client garde. Clé = onglet de Paramètres (ou carte).

   Chaque phrase est vérifiée dans le code serveur et prouvée par le test nommé
   au-dessus d'elle (TP-41). Une section absente d'ici n'a pas de portée
   établie : elle n'affiche rien. On n'ajoute une phrase qu'avec son test. */

const ANCIENS = 'seuls les plus anciens peuvent encore suivre vos changements.'
const GARDE_A_L_ENVOI = 'valent pour les brouillons et les prochains devis. '
  + `Un devis déjà envoyé garde ceux du jour de son envoi ; ${ANCIENS}`

export const PORTEE_REGLAGES = {
  societe: [
    // ventes : test_portee_identite_de_la_societe ; factures :
    // test_rib_fige_a_l_emission, test_capital_et_forme_figes_a_l_emission,
    // test_facture_sans_instantane_suit_le_profil
    'Vaut pour les devis et factures en brouillon et pour les prochains. '
      + 'Un devis déjà envoyé garde vos coordonnées du jour de son envoi, '
      + `une facture celles du jour de son émission ; ${ANCIENS}`,
    // test_portee_rib_actuel_apres_signature_en_ligne
    'Après une signature en ligne, le client reçoit toujours votre RIB actuel.',
  ],
  // test_portee_logo_change_aussi_le_devis_envoye,
  // test_logo_et_signature_figes_a_l_emission
  logo: [
    'Un nouveau logo paraît aussi sur les devis déjà envoyés. Une facture '
      + 'garde le logo du jour de son émission ; seules les plus anciennes '
      + 'peuvent encore suivre vos changements.',
  ],
  // test_logo_et_signature_figes_a_l_emission
  signature: [
    'Vaut pour les factures en brouillon et les prochaines. Une facture garde '
      + 'la signature du jour de son émission ; seules les plus anciennes '
      + 'peuvent encore suivre vos changements.',
  ],
  // test_portee_un_lead_garde_son_responsable
  leads: [
    'Responsable et rotation : valent pour les prochains leads. Un lead déjà '
      + 'reçu garde son responsable.',
  ],
  devis: [
    // test_portee_echeancier_et_validite
    `Échéancier et validité : ${GARDE_A_L_ENVOI}`,
    // test_portee_tva_des_prochaines_lignes
    'TVA : vaut pour les prochains devis et les prochaines lignes, sauf les '
      + 'articles qui ont leur propre taux. Un taux déjà inscrit sur un devis '
      + 'ne change pas.',
    // test_portee_delais_changent_aussi_le_devis_envoye
    'Délais de visite et d’installation : le changement se voit aussi sur les '
      + 'devis déjà envoyés.',
  ],
  avance: [
    // test_portee_tarif_et_productible
    `Tarif ONEE moyen et productible : ${GARDE_A_L_ENVOI}`,
    // test_portee_delai_de_suivi_change_aussi_le_devis_envoye (agricole, CI)
    'Délai d’intervention du suivi : le changement se voit aussi sur les devis '
      + 'déjà envoyés (agricoles, commerciaux et industriels).',
  ],
  tarification: [
    // test_portee_tarif_et_productible,
    // test_page_publique_garde_sa_conso_apres_nouveaux_reglages
    `Barème ONEE résidentiel et redevance compteur : ${GARDE_A_L_ENVOI}`,
    // test_portee_charges_changent_aussi_le_devis_envoye,
    // test_portee_aide_fda_change_aussi_le_devis_envoye
    'Pompage agricole : les charges et la règle de l’aide FDA changent aussi '
      + 'sur les devis agricoles déjà envoyés.',
    // test_portee_credit_bail_change_aussi_le_devis_envoye
    'Crédit-bail nommé au client : le changement se voit aussi sur les devis '
      + 'déjà envoyés.',
  ],
  // test_portee_textes_envoye_brouillon_et_ancien
  documents: [
    'Vaut pour les brouillons et les prochains devis. Un devis déjà envoyé '
      + `garde les textes du jour de son envoi ; ${ANCIENS}`,
  ],
  // test_portee_modele_vaut_pour_les_prochains_messages (WhatsApp, e-mail)
  messages: ['Vaut pour les prochains messages. Un message déjà envoyé ne change pas.'],
  // test_portee_niveaux_prochaines_relances_seulement
  niveaux: [
    'Vaut pour les prochaines relances, même sur les factures déjà en retard. '
      + 'Les relances déjà faites gardent leur trace.',
  ],
  // test_portee_les_dossiers_gardent_leur_statut (chantiers et SAV ; aucun
  // écran ne lit encore les libellés du bon de commande)
  statuts: ['Change seulement l’affichage dans l’application. Les dossiers gardent leur statut.'],
  // test_portee_les_suivantes_suivent_le_reglage_pas_la_prevue
  cadences: [
    'Les relances déjà prévues gardent leur date et leur canal. Les suivantes, '
      + 'même sur un lead déjà en cours, suivent vos nouveaux réglages.',
  ],
}
