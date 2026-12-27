# APOD5 : classement des 23 sondes APOD, avant 59c916c6be, après a424eeca72 (`origin/main`)

Compte : CORRIGÉ 21, REPRODUIT ENCORE 2 (tous deux partiels : 004, 008), SONDE CASSÉE NON ÉTABLI 0.

Portée de la preuve
- Chaque CORRIGÉ repose sur la LECTURE du code de `main`. Aucun test Django n'a été exécuté ; les tests cités existent, leur résultat n'a pas été constaté ici.
- Une sonde qui plante en APRÈS ne donne pas `repro` False. 16 sondes sur 23 n'ont donc PAS la sortie « APRÈS : repro False » que demande APOD5 : 001, 003, 005, 006, 007, 010, 011, 012, 013, 015, 016, 019, 026, 029, 030, 031.
- `repro` False obtenu : 009, 014, 027 (apres.log) et 020 (rejoué ici, voir plus bas). `repro` True : 004, 008, 017.
- Chemins relatifs à `backend/django_core/` sauf mention. Lignes de `main`. « l.N du journal » = ligne du verdict dans apres.log.

| Sonde (gravité) | Avant | Après | Case | Preuve |
|---|---|---|---|---|
| 001 (S2) | Erreur du lancement (`frontend/` absent). Rejoué ici : `repro` True | Erreur, l.13 : NameError `logging`, `core/passe_outre.py:42` | CORRIGÉ | `core/passe_outre.py::est_directeur` l.69-83 lit `passe_outre_directeur` (l.46), plus `journal_activite_voir` ; octroi refusé par `roles/serializers.py` l.200-206 et `roles/permissions_registre.py::CODES_NON_OCTROYABLES` l.1556-1564. La sonde n'exécute pas les imports, d'où l'erreur |
| 003 (S1) | REPRO | Erreur, l.25 : NameError `Decimal`, `apps/ventes/models_facturation.py:385` | CORRIGÉ | `ventes/domain/lignes.py::remplacer_lignes` l.1353-1360 garde les livraisons avant la suppression des lignes et les recrée ; refus 409 `livraison_enregistree` l.1155-1210 ; jumeaux par `garder_les_livraisons` l.1213-1251 |
| 004 (S2) | REPRO | REPRO, l.30 | REPRODUIT ENCORE, partiel : page client seule | Voir « 004 » |
| 005 (S2) | REPRO | Erreur, l.41 : bouchon sans `etude_params`, `vente_facturation.py:720` (code nouveau) | CORRIGÉ | `ventes/vente_facturation.py::_avoir_revision_a_confirmer` l.701-757 propose l'avoir quand l'instantané existe, sinon dit « Facturé au-delà du prix convenu » |
| 006 (S2) | REPRO | Erreur, l.52 : import `installations/nom_client.py` atteint via `documents/selectors.py:57` (code nouveau) | CORRIGÉ | `ventes/views/devis_edition.py::_gardes_mise_a_jour` l.215-224 appelle `controler_echeancier_vente` |
| 007 (S2) | REPRO | Erreur, l.63 : bouchon sans `_meta`, `modifiabilite.py:269` (code nouveau) | CORRIGÉ | `ventes/domain/modifiabilite.py::_effet_identite_figee` l.265-280, repris par `effet_edition_passe_outre` l.310-311 |
| 008 (S3) | REPRO | REPRO, l.68 | REPRODUIT ENCORE, partiel : échéancier | Voir « 008 » |
| 009 (S3) | REPRO | `repro` False, l.73 | CORRIGÉ | `modifiabilite.py::_dater_modification_acceptee` l.1349-1363 émet `devis_modifie_apres_acceptation` ; `crm/receivers.py` l.159-166 puis `crm/receivers_clients.py::_recalculer_commission_deal_on_devis_modifie`. Le module apporteurs est coupé par défaut (`apporteurs_actifs`). Le « 10000 » encore affiché par la sonde ignore l'événement |
| 010 (S1) | REPRO | Erreur, l.83 : import `EmailLog`, `suppression.py:175` (code nouveau) | CORRIGÉ | `facturation/suppression.py::blocage` l.259-267 : un avoir qui a remis du stock ferme la suppression à tous |
| 011 (S3) | REPRO | Erreur, l.94 : bouchon sans `dgi_statut`, `suppression.py:225` (code nouveau) | CORRIGÉ | `blocage` l.240-250 : paiement par lien, prélèvement et portail |
| 012 (S1) | REPRO | Erreur, l.104 : import `sortir_en_avance`, `reemission.py:23` (code nouveau) | CORRIGÉ | `facturation/reemission.py::refus_total_sous_le_paye` l.58-78, appelé par `facturation_ops.py::emettre_facture` l.127-129 ; pour le Directeur, `encaissements.py::sortir_en_avance` l.1068-1086 crée l'avance |
| 013 (S2) | REPRO | Erreur, l.115 : NameError `plafonner_au_materiel_dehors` (code nouveau) | CORRIGÉ | `ventes/domain/annulation_facture.py::stock_a_rendre_de_la_vente` l.503-508 n'écarte qu'un brouillon à référence provisoire |
| 014 (S2) | REPRO | `repro` False, l.120 | CORRIGÉ | `suppression.py::blocage` l.225-232 (DGI, immuable) ; `create_numbered(..., monotonic=True)` ; `phrase_numero` l.112-128. Conforme à D-APOD-2 |
| 015 (S2) | REPRO | Erreur, l.131 : NameError `_NOTE_REEMISSION`, `suppression.py:181` (code nouveau) | CORRIGÉ | `suppression.py::inventaire` l.171-216, `effet` l.271-303, `changements` l.306-332 nomment tout ce qui part |
| 016 (S3) | REPRO | Erreur, l.143 : NameError `logging`, `core/passe_outre.py:42` | CORRIGÉ | `facturation/views/facture.py::perform_destroy` l.343-346 exige `PeutEncaisser` |
| 017 (S3) | REPRO | REPRO, l.148 | CORRIGÉ (faux REPRO) | Voir « 017 » |
| 019 (S3) | REPRO | Erreur, l.159 : bouchon sans `fichier_pdf`, `facture_cycle.py:52` (code nouveau) | CORRIGÉ | `facture_cycle.py::_tracer_remise_brouillon` l.56-77 appelle `ventes/utils/pdf.py::figer_pdf_envoye` l.74-92 (copie sous une clé jamais réécrite) |
| 020 (S3) | Erreur du lancement (`frontend/` absent). Rejoué ici : `repro` True | Erreur du lancement, l.170. Rejoué ici : `repro` False | CORRIGÉ | `frontend/src/features/ventes/quote/hooks/usePersistanceDevis.js::persisterDevis` l.548 : si la première écriture est passée par le passe-outre, `suite` porte l'en-tête sur les trois écritures suivantes |
| 026 (S2) | REPRO | Erreur, l.183 : NameError `logging`, `core/passe_outre.py:42` | CORRIGÉ | `documents/builders.py::aligner_partage_portail_chantier` l.1383-1406 et `_aligner_partage_actes` l.1438-1459 ; `installations/serializers_gel_cloture.py::documents_remis_au_client` nomme ce qui a déjà été remis |
| 027 (S3) | REPRO | `repro` False, l.188 | CORRIGÉ | `installations/suppression_chantier.py` l.224-232 (annonce) et l.283-287 (`resilier_abonnements_installation`, même transaction) |
| 029 (S3) | REPRO | Erreur, l.200 : NameError `_retirer_version_du_portail`, `contrats/services.py:324` | CORRIGÉ | `documents/contrats/services.py::EFFET_REOUVERTURE_SIGNE` : « ses PDF signés sont retirés du portail du client jusqu'à sa nouvelle signature » ; même phrase à la régénération |
| 030 (S2) | REPRO | Erreur, l.210 : `routage_source`, `ged/services.py:6662` (code nouveau) | CORRIGÉ | `ged/services.py::router_document_module` par `ged/routage_source.py` : jamais le document d'un autre client ; `client_id` transmis par `ventes/utils/pdf.py` ; numéro de facture jamais réattribué |
| 031 (S1) | REPRO | Erreur, l.220 : import `sorties_de_stock`, `installations/services.py:1508` | CORRIGÉ | `annulation_facture.py::plafonner_au_materiel_dehors` l.477-488 déduit `installations/selectors_annulation.py::retours_valides_de_la_vente` l.48-64 ; commun à l'annulation et à la suppression |

## 001 et 020 : erreurs du lancement en AVANT
- `scripts/sonde.py::extraire` (l.280-293) n'extrait que `backend/django_core`, `STAGES.py` et `scripts`. Les deux sondes lisent aussi un fichier de `frontend/`, présent dans les DEUX commits (`git cat-file -e`).
- Rejeu en mémoire, fichier manquant servi par `git show <sha>:<chemin>`, rien écrit : 001 avant `repro: true`, après même NameError ; 020 avant `repro: true`, après `repro: false`, `en_tete_passe_outre_reporte_dans_persisterDevis: true`.

## 004 : REPRODUIT ENCORE, partiel (S2)
- Serveur et PDF corrigés : `modifiabilite.py::_debut_sur_accepte` l.1337-1346 capture la version acceptée ; `_dater_modification_acceptee` date la modification ; `generate_devis_premium.py::_marques_correction_html` l.1246-1259 imprime « Modifié le … après acceptation ».
- Le REPRO de la sonde ne prouve rien : elle ne charge pas `_debut_sur_accepte`, dont l'absence est avalée. Son propre mutant donne 1 avant et 0 après.
- Reste réel : l'API publique sert la date (`apps/ventes/public_views.py:1558`), mais la page ne la lit pas. `apps/web/src/pages/proposition/[...token].astro` l.5049-5056 n'affiche que « Document mis à jour le … ».
- D-APOD-3 exige la mention sur « le PDF et la page client ». Tâche APOD76 encore `[ ]` (docs/WEB_PLAN.md:935). C'est un travail ouvert, pas un choix du fondateur.

## 008 : REPRODUIT ENCORE, partiel (S3)
- Corrigé pour l'en-tête (`devis_edition.py:771`), le remplacement des lignes (l.627-682), la ligne seule (`ligne_devis.py:291`) et l'étude (`devis_etudes.py:395-403`) : `sans_changement` est posé et `_tracer_entree` l.602 n'écrit rien. La sonde appelle `tracer_passe_outre_edition` directement, sans ces gardes : son REPRO n'est pas une preuve.
- Reste, établi par lecture, non exécuté : PUT de l'échéancier avec des tranches identiques sur un devis refusé ou expiré. `devis_facturation.py::echeancier_vente` l.451-452 accorde le passe-outre ; `facturation_vente.py::modifier_echeancier_vente` n'écrit rien si `entrees == devis.echeancier` ; aucun appel ne pose `sans_changement` ; `DevisViewSet.finalize_response` écrit donc la ligne et la note.
- Calepinage : exclu par le fondateur (registre PF13 l.108).
- Aucune décision ne couvre l'échéancier. Effet limité au journal et au fil internes : aucun montant, aucun client.

## 017 : faux REPRO
- `modifiabilite.py::consigner_correction_apres_envoi` l.1454-1466 écrit la trace dans la transaction ; appelée par `modifier_echeancier_vente` sous `transaction.atomic()`.
- La sonde bouchonne `current_request` à None. En production le lecteur de requête est branché (`apps/audit/apps.py:34-36`, middleware `settings/base.py:426`).

## Non vérifié
- Aucun test Django, frontend ou navigateur exécuté.
- 008 : gestes BOQ, OPTIONS, TAILLE et DERIVE sans changement non examinés jusqu'au bout.
- 009 : chaîne lue, jamais jouée avec le module apporteurs actif.

## OPTIONNEL
- Réparer les 16 sondes qui plantent si APOD5 doit porter un vrai `repro` False.
- `scripts/sonde.py::extraire` : ajouter `frontend/src` à l'archive.
- Numéro d'AVOIR encore réutilisable après suppression (`phrase_numero` l.148-152) ; D-APOD-2 ne parle que des factures.
- `frontend/src/features/portail/client/PortailClientDevis.jsx:180` ne montre, lui aussi, que « mis à jour le ».
- GED : un ancien document sans `routage_client_id` peut encore être pris pour le bon.
