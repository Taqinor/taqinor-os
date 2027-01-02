# Lot 6 « À faire » : tâches écrites dans les plans

Aucune tâche n'est cochée : le bureau coche après rejeu à l'écran ou sur le test nommé. Code : 3a869ab850.
Numérotation : le numéro privé L5V-6xx donne ADEV/ADEP/AFAC 6xx. Ces numéros étaient libres sur `main` et sur les branches `l5-ventes` ; le « suivant libre » (ADEV164) aurait été pris en même temps par les lots 5, 7 et 9.

| Tâche | Plan | Titre | Numéro privé | État | Preuve |
|---|---|---|---|---|---|
| ADEV601 | `PLAN_AUDIT_DEVIS.md` | Lecture serveur de « À faire » en un appel | L5V-601 | construit, rejeu à l’écran dû | `test_a_faire.py` : test_forme_du_contrat_partage (+4) |
| ADEV602 | `PLAN_AUDIT_DEVIS.md` | Page « À faire », ses états et ses gestes | L5V-602 | construit, rejeu à l’écran dû | `AFairePage.test.jsx` : remplie : quatre groupes, leurs comptes, leurs montants et leur liste, en un seul appel (+3) |
| ADEV603 | `PLAN_AUDIT_DEVIS.md` | « Il a dit non » en deux clics, motif facultatif | L5V-603 | construit, rejeu à l’écran dû | `AFairePage.test.jsx` : deux clics suffisent, sans motif (+2) |
| ADEP604 | `PLAN_AUDIT_DEPLOY.md` | Menu Ventes avec « Plus », pastille et barre du téléphone | L5V-604 | construit, rejeu à l’écran dû | `menuVentes.test.jsx` : les écrans de tous les jours, la pastille, et « Plus » replié qui s’ouvre en un clic (+2) |
| ADEV605 | `PLAN_AUDIT_DEVIS.md` | « À facturer » : rien d'émis encore, brouillon compris | L5V-605 | construit, rejeu à l’écran dû | `test_a_faire.py` : test_accepte_normalement_reste_a_facturer_tant_que_rien_n_est_emis (+2) |
| ADEV606 | `PLAN_AUDIT_DEVIS.md` | Relance « préparée » puis « envoyée » après confirmation | L5V-606 | construit, rejeu à l’écran dû | `test_a_faire.py` : test_relance_preparee_reste_envoyee_quitte_puis_revient (+2) |
| ADEV607 | `PLAN_AUDIT_DEVIS.md` | Parties lues par le client, mesurées seulement | L5V-607 | construit, rejeu à l’écran dû | `test_a_faire.py` : test_les_parties_lues_de_la_plus_lue_a_la_moins_lue (+1) |
| ADEV608 | `PLAN_AUDIT_DEVIS.md` | Retenue de garantie nommée, hors du montant dû | L5V-608 | construit, rejeu à l’écran dû | `test_a_faire.py` : test_la_retenue_de_garantie_est_nommee_et_hors_du_montant |
| ADEP609 | `PLAN_AUDIT_DEPLOY.md` | Spec d'acceptation AMSG rejouée sur « À faire » | L5V-609 | construit, rejeu dû (specs non jouées en entier) | `amsg.spec.js` : Écran du commercial : ni « Appeler » ni WhatsApp (+1) |
| ADEV610 | `PLAN_AUDIT_TRANSVERSE.md` | Groupe « Chantiers à facturer » | L5V-610 | construit, rejeu à l’écran dû | `test_a_faire.py` : test_chantier_termine_reste_jusqu_a_la_derniere_facture_emise (+2) |
| ADEV611 | `PLAN_AUDIT_DEVIS.md` | Seule la version en vigueur est à facturer | L5V-611 | construit, rejeu à l’écran dû | `test_a_faire.py` : test_une_version_remplacee_quitte_la_page_et_sa_remplacante_acceptee_y_entre (+1) |
| ADEV612 | `PLAN_AUDIT_DEVIS.md` | « Relancer » absent quand le serveur refuserait | L5V-612 | construit, rejeu à l’écran dû | `test_a_faire.py` : test_une_relance_qui_serait_refusee_est_dite_avant_le_clic (+3) |
| ADEV613 | `PLAN_AUDIT_DEVIS.md` | Référence et montants lisibles au téléphone | L5V-613 | construit, rejeu à l’écran dû | `AFairePage.test.jsx` : remplie : la référence du document se lit aussi au téléphone |
| ADEV614 | `PLAN_AUDIT_DEVIS.md` | Chantier terminé, devis en révision : la somme reste visible | L5V-614 | construit, rejeu à l’écran dû | `test_a_faire.py` : test_chantier_fini_garde_son_reste_pendant_toute_la_revision (+1) |
| ADEV615 | `PLAN_AUDIT_DEVIS.md` | Une révision garde l'auteur de la vente | L5V-615 | construit, rejeu à l’écran dû | `test_a_faire.py` : test_la_revision_par_un_autre_laisse_la_vente_a_sa_commerciale (+1) |
| AFAC616 | `PLAN_AUDIT_FACTURATION.md` | « Totalité » annonce ce qui sera créé | L5V-616 | construit, rejeu à l’écran dû | `FacturerVenteDialog.test.jsx` : « Totalité » annonce ce qui sera créé, brouillon remplacé compris, jamais le reste hors brouillon (+1) |
| AFAC617 | `PLAN_AUDIT_FACTURATION.md` | Ligne sans produit : refus en clair | L5V-617 | construit et testé | `test_a_faire.py` : test_ligne_sans_produit_refus_clair_et_facturation_par_montant |
| AFAC618 | `PLAN_AUDIT_FACTURATION.md` | Fenêtre « Facturer » entière à 390 px | L5V-618 | construit, rejeu à l’écran dû | `FacturerVenteDialog.test.jsx` : au téléphone, les onglets passent à la ligne au lieu de sortir de la boîte |
| ADEV619 | `PLAN_AUDIT_DEVIS.md` | Rappel d'impayé à une personne opposée, avec un avis | L5V-619 | construit, rejeu à l’écran dû | `test_a_faire.py` : test_personne_opposee_sa_facture_se_relance_avec_un_avis_son_devis_non (+1) |
| ADEV620 | `PLAN_AUDIT_DEVIS.md` | « Voir la liste » : un groupe seul, toutes ses lignes | sans numéro privé | construit, rejeu à l’écran dû | `test_a_faire.py` : test_la_liste_d_un_groupe_rend_toutes_ses_lignes (+1) |
| ADEV621 | `PLAN_AUDIT_TRANSVERSE.md` | Cockpit et « Action requise » retirés, adresses gardées | sans numéro privé | construit, rejeu à l’écran dû | `module.config.test.jsx` : « À faire » ouvre l’app, puis les écrans de tous les jours, puis « Plus » (+1) |
| ADEV622 | `PLAN_AUDIT_DEVIS.md` | Vente en révision, rien de facturé, chantier non terminé | sans numéro privé, reste du lot 6 | décidé : ne pas construire (Reda, 02/01/2027) | sans objet |
| ADEV623 | `PLAN_AUDIT_DEVIS.md` | Révision envoyée : la vente apparaît deux fois | sans numéro privé, reste du lot 6 | non construit | à écrire |
| ADEV624 | `PLAN_AUDIT_DEVIS.md` | Devis déjà révisés par un autre : auteur d'origine | sans numéro privé, reste du lot 6 | non construit, compte d’abord (Reda, 02/01/2027) | `compter_revisions_auteur.py` |
| AFAC625 | `PLAN_AUDIT_FACTURATION.md` | Facturer ligne par ligne sans produit | sans numéro privé, reste du lot 6 | non construit | à écrire |
| ADEV626 | `PLAN_AUDIT_TRANSVERSE.md` | Rappel et onglet « à facturer » alignés sur les factures émises | sans numéro privé, reste du lot 6 | non construit | à écrire |
| AFAC627 | `PLAN_AUDIT_FACTURATION.md` | « Reste à facturer » : même définition que la page | sans numéro privé, reste du lot 6 | non construit | à écrire |
| ADEP628 | `PLAN_AUDIT_DEPLOY.md` | Sonde AMSG2 : lead factice sans « exemple » | sans numéro privé, reste du lot 6 | non construit | à écrire |
| ACHT629 | `PLAN_AUDIT_CHANTIERS.md` | « Aujourd'hui » des Chantiers : dire la révision en cours | sans numéro privé, reste du lot 6 | non construit | à écrire |

## Ce qui reste rouge sur ce poste, et pourquoi

- `check_test_placement.py` : trois fichiers de test neufs (`test_a_faire.py`, `menuVentes.test.jsx`, `AFairePage.test.jsx`) attendent la coche d'ADEV601, ADEP604 et ADEV602, qui citent chacun le leur.
- `test_empreintes_html_identiques` : trois empreintes résidentielles diffèrent ici ; même échec sur `main` et sur le commit qui les a enregistrées.
- `test_rattrapage_migration_sur_bom_persiste` : les réglages de test du poste coupent les migrations ; même échec sur `main`.
- `test_message_suit_le_journal_du_serveur` : PowerShell absent du poste.
- `test_feuille_neuve_jugee_par_les_tests_de_logique_pure` : même échec sur `main` sur ce poste.
