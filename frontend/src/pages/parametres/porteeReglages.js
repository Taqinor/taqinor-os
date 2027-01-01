/* TP-40 — la PORTÉE de chaque réglage, du point de vue du bureau : ce qui
   change, et ce que le client garde. Clé = onglet de Paramètres (ou carte).

   Chaque phrase est vérifiée dans le code serveur et prouvée par le test nommé
   au-dessus d'elle (TP-41). Une section absente d'ici n'a pas de portée
   établie : elle n'affiche rien. On n'ajoute une phrase qu'avec son test. */

const ANCIENS = 'seuls les plus anciens peuvent encore suivre vos changements.'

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
}
