# Tâches écrites par la campagne L5 SAV (02/01/2027)

Chaque objet construit, corrigé, décidé ou laissé par la campagne a une ligne dans le plan du propriétaire de ses fichiers. **Aucune n'est cochée** : le poste coche.

- **Construit et testé** : le passage des essais nommés suffit.
- **Rejeu à jouer** : construit et testé, mais le geste écrit dans « Preuve en direct » reste à jouer.
- **Pas construit** : ce qui manque est dit.

Essais : 1 494 côté serveur (joués sur 8fac7ab579) et 497 côté écrans SAV (rejoués après l'allègement des pages client), tous verts le 02/01/2027. Aucune ligne n'a été rejouée seule « rouge avant le code ».

**Compte :** 97 lignes : 52 « rejeu à jouer », 24 « construit et testé », 20 « pas construit », 1 « écrit et testé, à appliquer par le poste ».

| Id | Plan | N° de la campagne | Objet | État | Preuve |
|---|---|---|---|---|---|
| ASAV129 | SAV | D1, XS-F1 | Proposer au bureau le message WhatsApp « demande reçue » à la création d'un ticket et « demande rouverte » à la réouverture | rejeu à jouer | `test_demande_recue_texte_choisi_par_le_fondateur`, `test_trace_ouverte_par_et_anti_doublon_par_cas` et 2 autre(s) |
| ASAV130 | SAV | D18, XS-F25 | Proposer un message quand le rendez-vous SAV est posé, déplacé ou annulé | rejeu à jouer | `test_rendez_vous_deplace_avant_apres_et_annule`, `test_rendez_vous_doublon_seulement_contre_la_derniere_trace` et 3 autre(s) |
| ASAV131 | SAV | D18, XS-F25 | Proposer ces mêmes messages depuis le calendrier, la date en lot et « Planifier la tournée » | rejeu à jouer | « seuls les tickets réellement changés sont à prévenir », « rien ne s’ouvre avant le clic » et 2 autre(s) |
| ASAV132 | SAV | D1, D18 | Régler les cinq textes dans Paramètres SAV, les textes approuvés servant par défaut | rejeu à jouer | `test_quatre_textes_approuves_mot_pour_mot`, `test_reglage_variable_inconnue_refusee_et_nommee` et 2 autre(s) |
| ASAV133 | SAV | D2, XS-F2 | Montrer au client, sur la page de suivi, les étapes datées, la raison d'une attente, la prochaine date et notre téléphone | rejeu à jouer | `test_cles_servies_exactement`, `test_etapes_des_cinq_statuts` et 3 autre(s) |
| ASAV134 | SAV | D2 | Éteindre le lien de suivi 90 jours après la clôture | construit et testé | `test_lien_eteint_90_jours_apres_cloture_puis_revit`, `test_sans_historique_la_date_de_resolution_fait_foi` et 1 autre(s) |
| ASAV135 | SAV | D2, XS-F18 | Vérifier le lien du QR dès l'ouverture et n'y montrer que le type d'appareil | rejeu à jouer | `test_type_d_appareil_seul`, `test_lien_mort` et 2 autre(s) |
| ASAV136 | SAV | D3, XS-F9 | Calculer « qui paie ? » en trois lignes, matériel, main-d'œuvre et déplacement | rejeu à jouer | `test_materiel_juge_a_l_ouverture`, `test_contrat_couvre_seulement_ce_qu_il_ecrit` et 3 autre(s) |
| ASAV137 | SAV | D3, XS-F9 | Laisser un responsable décider une ligne de couverture avec un motif | rejeu à jouer | `test_decision_du_responsable_journal_jamais_reecrit`, `test_decision_reservee_au_responsable_de_la_societe` et 2 autre(s) |
| ASAV138 | SAV | D3, « refuse until decided » | Refuser la facture et le devis de réparation automatiques tant qu'une ligne est à confirmer | rejeu à jouer | `test_ligne_a_confirmer_bloque_facture_et_devis`, `test_ligne_decidee_jamais_contredite` et 1 autre(s) |
| ASAV139 | SAV | D3 (relecture) | Avertir quand une décision de couverture contredit la facture déjà faite | construit et testé | `test_decision_contraire_a_une_facture_deja_faite`, « facture déjà faite » |
| ASAV140 | SAV | D3 (relecture) | Ne jamais produire une facture SAV vide, ni un déplacement payant facturé à zéro | construit et testé | `test_deplacement_payant_jamais_facture_a_zero`, `test_deplacement_payant_dit_a_la_facturation` |
| ASAV141 | SAV | tri H | Ne plus croire la case « sous garantie » cochée à la main sans équipement daté | construit et testé | `test_sans_equipement_la_case_cochee_ne_suffit_pas` |
| ASAV142 | SAV | D4, XS-F10 | Tenir le dossier de retour au fabricant : étapes, pièces attendues, échéances, relance | rejeu à jouer | `test_etapes_et_pieces_manquantes`, `test_ordre_et_dates_refuses` et 3 autre(s) |
| ASAV143 | SAV | D4 | Régler les délais de garantie par marque, champs vides au départ | rejeu à jouer | `test_reglage_vide_aucune_date`, `test_delais_par_marque_sans_casse_ni_accents` et 2 autre(s) |
| ASAV144 | SAV | D5, XS-F3 | Mettre un ticket en attente avec un motif et une date à revoir | rejeu à jouer | `test_motifs_internes_laissent_courir_le_delai`, `test_motif_client_met_le_delai_en_pause` et 3 autre(s) |
| ASAV145 | SAV | D5, XS-F3 | Montrer les attentes à relancer dans la liste et dans la vue « Action requise » | rejeu à jouer | `test_action_requise_au_jour_dit_pas_la_veille`, `test_en_attente_couvre_tous_les_motifs` et 2 autre(s) |
| ASAV146 | SAV | D6, XS-F19 | Cocher chaque point d'entretien « Bon », « Anomalie » ou « Sans objet » | rejeu à jouer | `test_anomalie_sans_photo_ni_mesure_refusee_en_nommant_le_point`, `test_photo_ou_mesure_suffit` et 3 autre(s) |
| ASAV147 | SAV | D6 | Poser les deux fiches approuvées de 8 points, réseau et pompage, sur les nouvelles visites | rejeu à jouer | `test_listes_mot_pour_mot_celles_approuvees`, `test_les_dix_anciens_points_remplaces_la_fiche_d_un_ticket_gardee` et 1 autre(s) |
| ASAV148 | SAV | D7, XS-F20 | Laisser le technicien saisir relevés de compteur et arrêts d'un appareil | rejeu à jouer | `test_technicien_et_gestionnaire_du_parc_saisissent`, `test_lecture_seule_et_sans_role_refuses` et 1 autre(s) |
| ASAV149 | SAV | D8, XS-F21 | Laisser le technicien lire les contrats et les retours fabricant des chantiers de son équipe, sans prix ni bouton d'écriture | rejeu à jouer | `test_le_technicien_lit_sans_aucun_montant`, `test_le_technicien_n_ecrit_rien` et 3 autre(s) |
| ASAV150 | SAV | D8 (relecture) | Donner la même portée de contrats à l'explorateur de données et à l'assistant | rejeu à jouer | `test_portee_d_equipe_par_role` ; reste : l'assistant est prouvé par l'essai nommé ; l'explorateur de données n'a pas d'essai qui montre un contrat d'une autre équipe refusé à un technicien |
| ASAV151 | SAV | D9, XS-F8 | Marquer une alarme « résolue » à la main, et le proposer à la clôture du ticket lié | rejeu à jouer | `test_resoudre_depuis_chaque_statut_ouvert`, `test_cloturer_le_ticket_ne_resout_pas_l_alarme` et 3 autre(s) |
| ASAV152 | SAV | D10, XS-F12 | Annoncer dans le devis de réparation une ligne « main-d'œuvre, à chiffrer » avec le temps relevé | rejeu à jouer | `test_temps_releve_sans_prix`, `test_main_oeuvre_decidee_couverte_rien_a_chiffrer` et 1 autre(s) |
| ASAV153 | SAV | D11, XS-S7 | Garder le brouillon de clôture sur le téléphone et dire l'état de chaque envoi | rejeu à jouer | « le texte survit à un rechargement », « au retour UN seul envoi » et 1 autre(s) |
| ASAV154 | SAV | D12 | Parquer les paliers d'escalade sans écran de réglage derrière un interrupteur éteint | construit et testé | `test_paliers_ignores_escalade_xsav6` |
| ASAV155 | SAV | D15, ACSV50 | Ne plus compter une panne après la pose comme une récidive de réparation | construit et testé | `test_une_pose_ne_fait_pas_une_recidive`, `test_pose_apres_depannage_garde_le_depannage` et 1 autre(s) |
| ASAV156 | SAV | D16, XS-F17 | Affecter automatiquement un technicien aux seules demandes de clients, par toutes les portes | construit et testé | `test_qr`, `test_email` et 3 autre(s) |
| ASAV157 | SAV | D17, XS-F23 | Montrer deux dates de garantie, « envers le client » et « par le fabricant » | rejeu à jouer | `test_fabricant_inconnu_jamais_deduit_de_la_pose`, `test_saisie_deux_dates_alertes_et_auteur` et 2 autre(s) |
| ASAV158 | SAV | D19, XS-F22 | Donner un reçu quand nous emportons l'appareil du client, et au retour | rejeu à jouer | `test_prendre_puis_rendre`, `test_recus` et 2 autre(s) |
| ASAV159 | SAV | D20 | Ajouter en une seule migration les champs facultatifs de D1, D3, D4, D5, D17, D18 et D19 | rejeu à jouer | reste : jouée sur deux bases neuves seulement, jamais sur une vraie base |
| ASAV160 | SAV | D21, XS-F24 | Régler un ticket à distance dès « Nouveau », en un geste | rejeu à jouer | `test_depuis_nouveau_deux_etapes_au_chatter_sans_intervention`, `test_page_publique_sans_etape_intervention` et 3 autre(s) |
| ASAV161 | SAV | D22, XS-F4 | Laisser le technicien d'un ticket voir et lier les appareils du chantier de ce ticket | rejeu à jouer | `test_son_chantier_oui_autre_chantier_non`, `test_ticket_retire_ou_annule_acces_retire` et 1 autre(s) |
| ASAV162 | SAV | « Yes, require them », D1 du rejeu 2 | Exiger cause et remède, ou un motif écrit, pour résoudre un ticket par toutes les portes | rejeu à jouer | `test_aucune_porte_ne_resout_sans_cause_ni_remede`, `test_toutes_les_portes_resolvent_un_ticket_codifie` et 2 autre(s) |
| ASAV163 | SAV | « Yes, require them » | Exiger cause et remède pour clôturer, quoi que ce soit qui ait résolu le ticket | rejeu à jouer | `test_aucune_porte_ne_cloture_sans_cause_ni_remede`, `test_le_motif_donne_en_resolvant_vaut_a_la_cloture_pas_apres_reouverture` et 1 autre(s) |
| ASAV164 | SAV | R1 du rejeu 3 | Reprendre la cause et le remède écrits par le technicien quand un ticket se résout tout seul, et dire ce qui manque | construit et testé | `test_reprise_depuis_le_compte_rendu`, `test_texte_libre_jamais_interprete` et 4 autre(s) |
| ASAV165 | SAV | XS-F4 | Choisir le chantier et l'équipement du client depuis la fiche du ticket | rejeu à jouer | « « Planifier » passe », « changer de chantier retire l'équipement » |
| ASAV166 | SAV | XS-F5 | Poser la date de tournée dans l'en-tête de la fiche | rejeu à jouer | `test_invalid_date_returns_400`, « montre la date du calendrier » et 1 autre(s) |
| ASAV167 | SAV | R4-1 du rejeu 4 | Retirer la date de tournée quand le champ est vidé | rejeu à jouer | `test_date_vide_retire_la_date`, `test_cle_oubliee_ne_retire_rien` et 2 autre(s) |
| ASAV168 | SAV | R4-2 du rejeu 4 | Garder « Planifié » sur un ticket clôturé comme une réouverture comptée | construit et testé | `test_planifier_un_ticket_cloture_est_une_reouverture` |
| ASAV169 | SAV | rejeu 2, « Demain » | Faire poser à « Demain » le prochain jour travaillé de la société | rejeu à jouer | `test_demain_dit_le_prochain_jour_travaille`, « « Demain » un samedi » et 1 autre(s) |
| ASAV170 | SAV | XS-F6 | Faire dire à la case d'enquête ce qu'elle fait | rejeu à jouer | « affiche le lien client » |
| ASAV171 | SAV | XS-F7 | Ouvrir LE ticket depuis toute notification du SAV et depuis « Ma file » | rejeu à jouer | `test_ma_file_lien_retard_et_annules` |
| ASAV172 | SAV | XS-F11 | Vider la date de résolution d'un retour fabricant rouvert | construit et testé | `test_sortie_de_resolu_vide_date_resolution` |
| ASAV173 | SAV | XS-F11 | Cacher le coût récupéré d'un retour fabricant à qui n'a pas le droit de voir les prix d'achat | construit et testé | `test_cout_recupere_rma_reserve_aux_prix_d_achat` |
| ASAV174 | SAV | ACSV53, XS-F12 | Reprendre dans le devis de réparation les mêmes pièces que la facture | rejeu à jouer | `test_devis_reprend_les_pieces_de_la_facture` |
| ASAV175 | SAV | ASAV4, XS-F13 | Juger la mention de garantie du rapport PDF à l'ouverture du ticket, pas au jour d'impression | rejeu à jouer | `test_mention_pdf_jugee_a_l_ouverture_pas_au_jour_d_impression` |
| ASAV176 | SAV | XS-F14 | Signaler une seule fois un appareil prêté et non rendu | construit et testé | `test_pret_en_retard_signale_une_seule_fois` |
| ASAV177 | SAV | XS-F15 | Montrer sur la fiche équipement ce qui a déjà été fait : tickets, pièces, remplacements, retours | rejeu à jouer | `test_quatre_lignes_dans_l_ordre`, `test_autre_societe_404` et 1 autre(s) |
| ASAV178 | SAV | XS-F26 | Montrer l'état de la supervision sur la fiche équipement | rejeu à jouer | `test_etats_sans_identifiants`, « supervision illisible » |
| ASAV179 | SAV | XS-F16 | Montrer les tickets déjà ouverts du client ou de l'équipement pendant la création | rejeu à jouer | `test_tickets_ouverts_du_client_et_de_l_equipement`, « son ticket ouvert en une ligne » |
| ASAV180 | SAV | ACSV57, XS-F16 | Citer la référence de la facture quand la fusion d'un doublon est refusée | construit et testé | `test_doublon_facture_refuse` |
| ASAV181 | SAV | XS-F18 | Noter « portail » le canal d'un ticket ouvert par le QR | construit et testé | `test_canal_ouverture_portail` |
| ASAV182 | SAV | fusion de main, PR 1836 | Réunir sur la page de suivi les étapes et la conversation du portail | rejeu à jouer | `test_le_lien_eteint_ne_recoit_plus_de_reponse`, `test_la_panne_suit_le_reglage_d_affectation_automatique` et 1 autre(s) |
| ASAV183 | SAV | relecture | Ne plus compter un brouillon WhatsApp ouvert comme un échange avec le client | construit et testé | `test_brouillon_whatsapp_ouvert_n_est_pas_un_echange` |
| ASAV184 | SAV | relecture | Ne jamais proposer ni accepter un compte de portail ou désactivé comme technicien | construit et testé | `test_compte_de_portail_jamais_technicien`, « ni un compte de portail ni un compte désactivé » |
| ASAV185 | SAV | N2 du rejeu 2 | Dire les refus avec le nom des statuts, jamais un code interne | rejeu à jouer | « n'affiche jamais le code interne » |
| ASAV186 | SAV | N3 du rejeu 2 | Ne dire « Aucun client » au calendrier qu'après une recherche | construit et testé | « n'est dit qu'après une recherche » |
| ASAV187 | SAV | XS-S1 | Ouvrir un ticket complet dans une seule fenêtre | rejeu à jouer | « ticket complet : une seule fenêtre », « un échec garde toute la saisie » |
| ASAV188 | SAV | XS-S3 | Ouvrir les retards, les tickets à risque, du jour et en attente en un clic, avec leur nombre | rejeu à jouer | `test_chaque_vue`, `test_compteur_suit_la_portee_et_les_filtres` et 2 autre(s) |
| ASAV189 | SAV | XS-S4 | Garder en tête de fiche statut, priorité, technicien, date et « Mettre à jour » | rejeu à jouer | « sont en tête, une seule fois chacun » |
| ASAV190 | SAV | XS-S5, XS-S12 | Clôturer sur un seul écran : photo, pièce, cause, remède, compte rendu | rejeu à jouer | `test_cloturer_porte_cause_motif_et_lieu_dans_le_meme_envoi`, « tout tient sur un seul écran » et 1 autre(s) |
| ASAV191 | SAV | relecture du lot 2 | Envoyer la pièce avant le statut à la clôture | construit et testé | « la pièce part avant le statut », « une pièce refusée arrête tout » |
| ASAV192 | SAV | XS-S6 | Enregistrer les champs modifiés de la fiche quand on passe à la résolution | construit et testé | « les autres saisies partent à l'ouverture », « envoie aussi les saisies faites après le refus » |
| ASAV193 | SAV | XS-S8 | Montrer les filtres actifs en étiquettes et les garder au rechargement | rejeu à jouer | « un filtre posé va dans l’adresse », « ouvrir puis fermer la fiche » |
| ASAV194 | SAV | XS-S9 | Donner 44 px aux boutons de la clôture et des pages publiques, 24 px ailleurs | rejeu à jouer | « un bouton « Filtres » déplie » ; reste : mesuré par captures ; aucun essai automatique ne mesure tous les écrans |
| ASAV195 | SAV | XS-S10 | Ne faire du chiffre du cockpit un lien que si le rôle peut ouvrir la page | construit et testé | « XS-S10 » |
| ASAV196 | SAV | XS-S11 | Affecter et dater plusieurs tickets en une confirmation | rejeu à jouer | `test_date_tournee_en_lot`, `test_date_tournee_en_lot_corps_invalide` et 2 autre(s) |
| ASAV197 | SAV | XS-B1 | Alléger la liste des tickets | rejeu à jouer | « une pastille de délai », « comptes par statut avec icône » |
| ASAV198 | SAV | XS-B3 | Réserver le rouge au retard et à l'erreur, et dire chaque état par un mot et une icône | rejeu à jouer | « la priorité se lit par un signe », « un ticket annulé est marqué en gris » |
| ASAV199 | SAV | XS-B4 | Replier les sections secondaires de la fiche et les événements automatiques | rejeu à jouer | « les sections secondaires sont repliées », « les notes se lisent » |
| ASAV200 | SAV | XS-B5, XS-B6 | Donner aux deux pages publiques la marque de la société et une issue en cas de panne | rejeu à jouer | « envoi de la note sans réseau », « porte le nom de la société » |
| ASAV201 | SAV | D6 du rejeu 1, rejeu 3 | Faire suivre au titre de la page de suivi l'étape en cours | construit et testé | « ticket « Nouveau » : « Demande reçue » », « jamais un statut en retard » |
| ASAV202 | SAV | contrôle du poids, PR 1823 | Ramener les pages `/suivi` et `/e` sous 250 Ko compressés | construit et testé | contrôle du poids |
| ASAV203 | SAV | limite connue | Interdire l'indexation de la page du QR | pas construit | manque : tout |
| ASAV204 | SAV | D16, limite connue | Affecter automatiquement un ticket créé par l'API publique | pas construit | manque : tout ; dire d'abord si ces tickets sont des demandes de clients au sens de D16 |
| ASAV205 | SAV | D18, limite connue | Garder un message « rendez-vous annulé » retenu la nuit | pas construit | manque : tout : garder l'ancienne date |
| ASAV206 | SAV | limite connue | Tracer à l'historique chaque changement de date de tournée | pas construit | manque : tout |
| ASAV207 | SAV | D4 | Saisir les délais et pièces de garantie des marques posées | pas construit | manque : les papiers, que Reda seul peut fournir ; aucun code |
| ASAV208 | SAV | D6 | Faire relire les deux fiches d'entretien par le technicien de Reda | pas construit | manque : la lecture ; aucun code avant |
| ASAV209 | SAV | XS-B7 | Ne rien imprimer de vide ni de codé sur le rapport d'intervention du client | pas construit | manque : tout ; regarder d'abord notre PDF, et fermer la ligne s'il est déjà bon |
| ASAV210 | SAV | ASAV46 | Dire si la puce d'échéance compte en jours ouvrés ou calendaires | pas construit | manque : la réponse de Reda, puis le code si elle change l'écran |
| ASAV211 | SAV | ACHT125 (coche antérieure) | Voir à l'écran que le parc est le même dans les deux ordres, relevé puis réception ou l'inverse | pas construit | manque : le rejeu ; aucun code connu à écrire |
| ACHT2039 | CHANTIERS | rejeu 4, réserve levée | Offrir cause et remède au bouton « Résoudre » d'une réserve née d'un ticket SAV | écrit et testé, à appliquer par le poste | manque : écrit et testé (3 essais d'écran) dans `docs/audits/l5-sav/a-appliquer/LOT11-cause-remede-reserve-levee.patch`, PAS appliqué : le poste l'applique |
| ACHT2040 | CHANTIERS | relecture | Ne plus compter une intervention annulée comme ouverte | pas construit | manque : tout |
| ACHT2041 | CHANTIERS | XS-F4, limite connue | Filtrer la liste des chantiers par client | pas construit | manque : tout |
| ACHT2042 | CHANTIERS | relecture | Filtrer par type les interventions récentes d'un chantier | pas construit | manque : tout |
| ALEA72 | LEAD | XS-S2 | Trouver un client par son téléphone dans la recherche rapide | pas construit | manque : tout |
| ASEC103 | SECURITE | XS-F7 | Ouvrir LE ticket depuis les activités, mentions et rappels | pas construit | manque : tout |
| ADEP112 | DEPLOY | D1 du rejeu 2 | Ne plus dire « les autres lignes ont bien été appliquées » quand toutes échouent | construit et testé | « toutes les lignes en échec » |
| ADEP113 | DEPLOY | XS-B2 | Donner aux bordures et aux champs un contraste de 3 pour 1 | pas construit | manque : tout |
| ADEP114 | DEPLOY | ACSV114, ACSV115 | Trouver pourquoi les essais navigateur ACSV114 et ACSV115 dépassent leur temps | pas construit | manque : tout : la cause n'a pas été cherchée |
| ADEP115 | DEPLOY | P121.1, P114.10 | Donner aux parcours navigateur du SAV des données réalistes | construit et testé | essai navigateur |
| ADEV164 | DEVIS | D10, limite connue | Garder au devis une ligne sans produit, main-d'œuvre ou déplacement | pas construit | manque : tout |
| ATOT63 | FACTURATION | D3, limite connue | Facturer un ticket SAV ligne par ligne selon « qui paie ? » | pas construit | manque : tout |
| L5F962 | ANALYSE | D21, limite connue | Montrer le taux de tickets réglés à distance | pas construit | manque : tout |
| L5F963 | ANALYSE | D8, limite connue | Borner les contrats d'entretien à l'équipe du technicien dans la recherche globale et le calendrier | pas construit | manque : tout |

## Déjà suivi ailleurs, pas réécrit

- **D13** et **D14** (pompage) : lignes AGRM38 et AGRM41 de `docs/PLAN.md` ; les réponses de Reda sont dans `decisions-a-poser.md`, « Réponses ».
- **Revenu récurrent des contrats** lu par un technicien : déjà corrigé sur `main` (`reporting/insights.py::recurring_revenue`).
- **ACSV57 et ACSV54** : la suppression d'un brouillon de facture libère déjà le ticket (`apps/ventes/tests/test_aud103_suppression_facture.py::test_suppression_brouillon_libere_le_ticket_sav`).
