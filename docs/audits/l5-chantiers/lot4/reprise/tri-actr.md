# Tri des ACTR ouvertes (branche lane/l5ch4-acte-public-3, 2026-12-25)

Aucun test lancé par ce tri : un « A » est une proposition (code et test lus), les passages vitest viennent des rapports de lot, les tests Django cités n'ont jamais été lancés.

| ID | plan | verdict | surface | fichiers de sa ligne Files: | preuve / question / dépendance |
|---|---|---|---|---|---|
| ACTR45 | PLAN_AUDIT_CHANTIERS.md | A | onglet Contrats | frontend/src/pages/installations/contrats/SignaturePapierDialog.jsx, frontend/src/pages/installations/contrats/SignatureActe.test.jsx | frontend/src/pages/installations/contrats/SignaturePapierDialog.jsx:64 (min/max) ; test frontend/src/pages/installations/contrats/SignatureActe.test.jsx:214, :239 |
| ACTR46 | PLAN_AUDIT_CHANTIERS.md | A | onglet Contrats | frontend/src/pages/installations/contrats/ContratsChantier.jsx, frontend/src/pages/installations/contrats/ContratsChantier.test.jsx | frontend/src/pages/installations/contrats/ContratsChantier.jsx:27-28 (duree_jours/phone servis) ; test frontend/src/pages/installations/contrats/ContratsChantier.test.jsx:633, :651 |
| ACTR47 | PLAN_AUDIT_CHANTIERS.md | C | onglet Contrats | frontend/src/pages/installations/contrats/ContratsChantier.jsx, frontend/src/pages/installations/contrats/ContratsChantier.test.jsx | écran et test faits (frontend/src/pages/installations/contrats/ContratsChantier.jsx:456 ; ContratsChantier.test.jsx:665, :683) mais le serveur répond 409 au lieu de client_oppose:true quand l'opposition est sur le lead du chantier : dépend d'ACTR32 |
| ACTR48 | PLAN_AUDIT_CHANTIERS.md | A | page publique d'un acte | frontend/src/pages/installations/contrats/ActePublicPage.jsx, frontend/src/pages/installations/contrats/SignatureActe.test.jsx | frontend/src/pages/installations/contrats/ActePublicPage.jsx:253 ; test frontend/src/pages/installations/contrats/SignatureActe.test.jsx:427, :436, :455 |
| ACTR70 | PLAN_AUDIT_CHANTIERS.md | A | onglet Contrats | frontend/src/pages/installations/contrats/SignatureActeDialog.jsx, frontend/src/pages/installations/contrats/SignaturePapierDialog.jsx, frontend/src/pages/installations/contrats/outils.js, frontend/src/pages/installations/contrats/SignatureActe.test.jsx | frontend/src/pages/installations/contrats/outils.js:133 (+ SignatureActeDialog.jsx:26, SignaturePapierDialog.jsx:34) ; test frontend/src/pages/installations/contrats/SignatureActe.test.jsx:112, :124, :138 |
| ACTR71 | PLAN_AUDIT_CHANTIERS.md | A | onglet Contrats | frontend/src/pages/installations/contrats/ContratsChantier.jsx, frontend/src/pages/installations/contrats/useSoumission.js, frontend/src/pages/installations/contrats/outils.js, frontend/src/pages/installations/contrats/SignatureActeDialog.jsx, frontend/src/pages/installations/contrats/SignaturePapierDialog.jsx, frontend/src/pages/installations/contrats/ActeEditeur.jsx, frontend/src/pages/installations/contrats/ContratsChantier.test.jsx, frontend/src/pages/installations/contrats/ActeEditeur.test.jsx | frontend/src/pages/installations/contrats/outils.js:121 (+ ContratsChantier.jsx:143, ActeEditeur.jsx:389) ; test ContratsChantier.test.jsx:414-433, ActeEditeur.test.jsx:352-366, SignatureActe.test.jsx:172, :185 |
| ACTR49 | PLAN_AUDIT_CHANTIERS.md | A | page publique d'un acte | frontend/src/pages/installations/contrats/ActePublicPage.jsx, frontend/src/pages/installations/contrats/actePublicTextes.js, frontend/src/pages/installations/contrats/SignatureActe.test.jsx | frontend/src/pages/installations/contrats/ActePublicPage.jsx:178, :221 ; actePublicTextes.js:41, :82 ; test frontend/src/pages/installations/contrats/SignatureActe.test.jsx:379, :398 |
| ACTR72 | PLAN_AUDIT_CHANTIERS.md | A | onglet Contrats | frontend/src/pages/installations/contrats/ContratsChantier.jsx, frontend/src/pages/installations/contrats/outils.js, frontend/src/pages/installations/contrats/ContratsChantier.test.jsx | frontend/src/pages/installations/contrats/ContratsChantier.jsx:114-119 ; test ContratsChantier.test.jsx:298 |
| ACTR73 | PLAN_AUDIT_CHANTIERS.md | A | onglet Contrats | frontend/src/pages/installations/contrats/ContratsChantier.jsx, frontend/src/pages/installations/contrats/ContratsChantier.test.jsx | frontend/src/pages/installations/contrats/ContratsChantier.jsx:151-153 (409 => recharger) ; test ContratsChantier.test.jsx:335, :350 |
| ACTR74 | PLAN_AUDIT_CHANTIERS.md | A | onglet Contrats | frontend/src/pages/installations/contrats/ContratsChantier.jsx, frontend/src/pages/installations/contrats/ContratsChantier.test.jsx | frontend/src/pages/installations/contrats/ContratsChantier.jsx:70 (key chantier) ; test ContratsChantier.test.jsx:362 |
| ACTR75 | PLAN_AUDIT_CHANTIERS.md | A | onglet Contrats | frontend/src/pages/installations/contrats/SignatureActeDialog.jsx, frontend/src/pages/installations/contrats/SignaturePapierDialog.jsx, frontend/src/pages/installations/contrats/SignatureActe.test.jsx | frontend/src/pages/installations/contrats/SignatureActeDialog.jsx:48, SignaturePapierDialog.jsx:54 ; test SignatureActe.test.jsx:156 |
| ACTR76 | PLAN_AUDIT_CHANTIERS.md | A | onglet Contrats | frontend/src/pages/installations/contrats/ActeEditeur.jsx, frontend/src/pages/installations/contrats/ActeEditeur.test.jsx | frontend/src/pages/installations/contrats/ActeEditeur.jsx:555 (disabled={modifie}) ; test ActeEditeur.test.jsx:333 |
| ACTR77 | PLAN_AUDIT_CHANTIERS.md | A | onglet Contrats | frontend/src/pages/installations/contrats/ContratsChantier.jsx, frontend/src/pages/installations/contrats/ContratsChantier.test.jsx | frontend/src/pages/installations/contrats/ContratsChantier.jsx:490 ; test ContratsChantier.test.jsx:573 |
| ACTR31 | PLAN_AUDIT_DOCUMENTS.md | A | dossier contractuel serveur | backend/django_core/apps/documents/views_contrats.py, backend/django_core/apps/documents/serializers_contrats.py, backend/django_core/apps/documents/contract_samples/acte_contractuel.json, backend/django_core/apps/documents/tests/test_contrats_signature.py | backend/django_core/apps/documents/views_contrats.py:565 (duree_jours) ; test backend/django_core/apps/documents/tests/test_contrats_signature.py:36 (jamais lancé) |
| ACTR32 | PLAN_AUDIT_DOCUMENTS.md | B | dossier contractuel serveur | backend/django_core/apps/documents/views_contrats.py, backend/django_core/apps/documents/serializers_contrats.py, backend/django_core/apps/documents/contract_samples/acte_contractuel.json, backend/django_core/apps/documents/tests/test_contrats_signature.py | clé servie (backend/django_core/apps/documents/views_contrats.py:567) MAIS 409 client_oppose ajouté par 228ab5b8b6 (lot 3, views_contrats.py:536-540) contre D-ACTR-12=permis_affiche ; backend/django_core/apps/documents/tests/test_contrats_signature.py:207 attend 200 et backend/django_core/apps/documents/tests/test_contrats_api.py::test_whatsapp_client_oppose_aucun_lien attend 409 (lecture, non lancés) |
| ACTR90 | PLAN_AUDIT_DOCUMENTS.md | A | dossier contractuel serveur | backend/django_core/apps/documents/views_contrats.py, backend/django_core/apps/documents/contrats/selectors.py, backend/django_core/apps/documents/serializers_contrats.py, backend/django_core/apps/documents/contract_samples/acte_contractuel.json, backend/django_core/apps/documents/tests/test_contrats_signature.py | backend/django_core/apps/documents/views_contrats.py:241-255 ; tests backend/django_core/apps/documents/tests/test_contrats_signature.py:82, :96, :105, :118 (jamais lancés) |
| ACTR2 | PLAN_AUDIT_DOCUMENTS.md | B | dossier contractuel serveur | backend/django_core/apps/documents/contrats/services.py, backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/tests/test_contrats_dossier.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | ecarts_de_vente / vente_a_change absents ; test_contrats_vente.py n'existe pas |
| ACTR3 | PLAN_AUDIT_DOCUMENTS.md | C | dossier contractuel serveur | backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/contrats/selectors.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2 |
| ACTR4 | PLAN_AUDIT_DOCUMENTS.md | C | dossier contractuel serveur | backend/django_core/apps/documents/contrats/services.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2 |
| ACTR5 | PLAN_AUDIT_DOCUMENTS.md | C | dossier contractuel serveur | backend/django_core/apps/documents/receivers.py, backend/django_core/core/event_coverage.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR1, ACTR2 ; receivers.py n'écoute pas la vente |
| ACTR6 | PLAN_AUDIT_DOCUMENTS.md | C | contenu des PDF d'actes | backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2, 3, 9, 10, 11, 12 |
| ACTR7 | PLAN_AUDIT_DOCUMENTS.md | C | dossier contractuel serveur | backend/django_core/apps/documents/receivers.py, backend/django_core/apps/documents/contrats/services.py, backend/django_core/core/event_coverage.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2 ; aucun récepteur paiement_rejete/avoir_annule |
| ACTR8 | PLAN_AUDIT_DOCUMENTS.md | C | dossier contractuel serveur | backend/django_core/apps/documents/contrats/services.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2 ; emettre (backend/django_core/apps/documents/contrats/services.py) n'appelle pas _poser_duree_au_chantier |
| ACTR9 | PLAN_AUDIT_DOCUMENTS.md | C | contenu des PDF d'actes | backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/contrats/types.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2 ; _horizon prend la dernière tranche |
| ACTR10 | PLAN_AUDIT_DOCUMENTS.md | C | contenu des PDF d'actes | backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/contrats/textes.py, backend/django_core/apps/documents/contrats/textes_ar.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2, 9, 60 ; part_financeur absent |
| ACTR11 | PLAN_AUDIT_DOCUMENTS.md | C | contenu des PDF d'actes | backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2 |
| ACTR12 | PLAN_AUDIT_DOCUMENTS.md | C | contenu des PDF d'actes | backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2, 11 ; cible_facturee absent |
| ACTR13 | PLAN_AUDIT_DOCUMENTS.md | B | contenu des PDF d'actes | backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/tests/test_contrats_rendu.py | backend/django_core/apps/documents/contrats/contenu.py::_finaliser (l.1322) ne vide pas duree_libelle ; aucun test duree_tapee |
| ACTR14 | PLAN_AUDIT_DOCUMENTS.md | C | contenu des PDF d'actes | backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/contrats/textes.py, backend/django_core/apps/documents/contrats/textes_ar.py, backend/django_core/apps/documents/contrats/gabarits.py, backend/django_core/apps/documents/tests/test_contrats_rendu.py | dépend d'ACTR9, 10, 60 ; _prix_regle / _rien_a_la_signature absents |
| ACTR33 | PLAN_AUDIT_DOCUMENTS.md | B | signature à distance | backend/django_core/apps/documents/contrats/liens.py, backend/django_core/apps/documents/contrats/selectors.py, backend/django_core/apps/documents/public_views.py, backend/django_core/apps/documents/contract_samples/acte_contractuel.json, backend/django_core/apps/documents/tests/test_contrats_api.py, backend/django_core/apps/documents/tests/test_contrats_signature.py | backend/django_core/apps/documents/contrats/liens.py::jeton_public sans 'v' (dépendance ACTR31 faite) |
| ACTR34 | PLAN_AUDIT_DOCUMENTS.md | C | signature à distance | backend/django_core/apps/documents/serializers_contrats.py, backend/django_core/apps/documents/contrats/services.py, backend/django_core/apps/documents/views_contrats.py, backend/django_core/apps/documents/tests/test_contrats_api.py, backend/django_core/apps/documents/tests/test_contrats_signature.py | dépend d'ACTR30 ; aucun champ version dans les Corps* de serializers_contrats.py |
| ACTR35 | PLAN_AUDIT_DOCUMENTS.md | B | dossier contractuel serveur | backend/django_core/apps/documents/contrats/services.py, backend/django_core/apps/documents/tests/test_contrats_signature.py | backend/django_core/apps/documents/contrats/services.py::marquer_signe_papier : aucune borne basse emis_le |
| ACTR36 | PLAN_AUDIT_DOCUMENTS.md | B | dossier contractuel serveur | backend/django_core/apps/documents/contrats/liens.py, backend/django_core/apps/documents/tests/test_contrats_signature.py | backend/django_core/apps/documents/contrats/liens.py::telephone_du_client met le numéro du devis d'abord, sans contrôle du client |
| ACTR37 | PLAN_AUDIT_DOCUMENTS.md | C | signature à distance | backend/django_core/apps/documents/views_contrats.py, backend/django_core/apps/documents/public_views.py, backend/django_core/apps/documents/contrats/liens.py, backend/django_core/apps/documents/contrats/services.py, backend/django_core/apps/documents/tests/test_contrats_api.py, backend/django_core/apps/documents/tests/test_contrats_signature.py | dépend d'ACTR33 ; lien_prepare_le absent |
| ACTR38 | PLAN_AUDIT_DOCUMENTS.md | B | dossier contractuel serveur | backend/django_core/apps/documents/contrats/services.py, backend/django_core/apps/documents/tests/test_contrats_signature.py | preuve.pdf_signe absent |
| ACTR39 | PLAN_AUDIT_DOCUMENTS.md | B | page publique d'un acte | backend/django_core/apps/documents/public_views.py, backend/django_core/apps/documents/contract_samples/acte_public.json, backend/django_core/apps/documents/tests/test_contrats_signature.py | backend/django_core/apps/documents/public_views.py::ActePublicPdfView : aucun 503 |
| ACTR40 | PLAN_AUDIT_DOCUMENTS.md | B | signature à distance | backend/django_core/apps/documents/contrats/services.py, backend/django_core/apps/documents/tests/test_contrats_api.py, backend/django_core/apps/documents/tests/test_contrats_signature.py | backend/django_core/apps/documents/contrats/services.py::_valider_trace ne lit aucun pixel |
| ACTR41 | PLAN_AUDIT_DOCUMENTS.md | B | signature à distance | backend/django_core/apps/documents/public_views.py, backend/django_core/apps/documents/tests/test_contrats_signature.py | backend/django_core/apps/documents/public_views.py::_tracer_au_chantier : aucune ligne d'écart de nom |
| ACTR42 | PLAN_AUDIT_DOCUMENTS.md | B | contenu des PDF d'actes | backend/django_core/apps/documents/contrats/services.py, backend/django_core/apps/documents/contrats/rendu/composants.py, backend/django_core/apps/documents/contract_samples/acte_contractuel.json, backend/django_core/apps/documents/tests/test_contrats_signature.py | backend/django_core/apps/documents/contrats/services.py::_poser_signature écrit contenu['lieu'] après l'empreinte |
| ACTR60 | PLAN_AUDIT_DOCUMENTS.md | C | contenu des PDF d'actes | backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/contrats/textes.py, backend/django_core/apps/documents/contrats/textes_ar.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2 ; piece_vente / et_au_devis absents |
| ACTR61 | PLAN_AUDIT_DOCUMENTS.md | C | contenu des PDF d'actes | backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2 ; raison_sociale_a_confirmer absent |
| ACTR62 | PLAN_AUDIT_DOCUMENTS.md | B | dossier contractuel serveur | backend/django_core/apps/documents/contrats/selectors.py, backend/django_core/apps/documents/contrats/services.py, backend/django_core/apps/documents/tests/test_contrats_signature.py | backend/django_core/apps/documents/contrats/selectors.py::resume_acte : aucun avertissement de dépôt GED (ACTR31 faite) |
| ACTR63 | PLAN_AUDIT_DOCUMENTS.md | C | dossier contractuel serveur | backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2, 3, 6 ; aucun avertissement de statut (l'émission du PV avant Installé est déjà refusée, ACHT1428 ; le quitus ne l'est pas) |
| ACTR64 | PLAN_AUDIT_DOCUMENTS.md | C | contenu des PDF d'actes | backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2 ; contenu.py:806 remplace le détail arabe par _DETAILS_AR |
| ACTR65 | PLAN_AUDIT_DOCUMENTS.md | B | contenu des PDF d'actes | backend/django_core/apps/documents/contrats/services.py, backend/django_core/apps/documents/contrats/rendu/composants.py, backend/django_core/apps/documents/tests/test_contrats_rendu.py, backend/django_core/apps/documents/tests/test_contrats_signature.py | backend/django_core/apps/documents/contrats/rendu/composants.py::_boite_societe imprime date_document |
| ACTR66 | PLAN_AUDIT_DOCUMENTS.md | B | contenu des PDF d'actes | backend/django_core/apps/documents/contrats/rendu/composants.py, backend/django_core/apps/documents/contrats/rendu/documents.py, backend/django_core/apps/documents/contrats/rendu/libelles.py, backend/django_core/apps/documents/contrats/rendu/__init__.py, backend/django_core/apps/documents/tests/test_contrats_rendu.py | backend/django_core/apps/documents/contrats/rendu/__init__.py : NIVEAU_RENDU = 2 |
| ACTR43 | PLAN_AUDIT_DOCUMENTS.md | B | signature à distance | backend/django_core/apps/documents/public_views.py, backend/django_core/apps/documents/tests/test_contrats_signature.py | public_views.py n'a que PublicLinkRateThrottle (seau IP+jeton) |
| ACTR44 | PLAN_AUDIT_DOCUMENTS.md | C | dossier contractuel serveur | backend/django_core/apps/documents/contrats/services.py, backend/django_core/apps/documents/tests/test_contrats_signature.py, backend/django_core/apps/documents/tests/test_contrats_vente.py | dépend d'ACTR2, 4, 7 ; services.py ne trace que les passe-outre |
| ACTR67 | PLAN_AUDIT_DOCUMENTS.md | B | dossier contractuel serveur | backend/django_core/apps/documents/contrats/services.py, backend/django_core/apps/documents/contrats/contenu.py, backend/django_core/apps/documents/tests/test_contrats_signature.py | backend/django_core/apps/documents/contrats/services.py::_modele_de_langue ignore la variante |
| ACTR1 | PLAN_AUDIT_FACTURATION.md | B | autre | backend/django_core/apps/ventes/domain/facturation_vente.py, backend/django_core/core/events/facturation.py, backend/django_core/core/events/__init__.py, backend/django_core/core/event_catalog.py, backend/django_core/core/event_coverage.py, backend/django_core/apps/ventes/tests/test_echeancier_somme_total.py | echeancier_vente_modifie absent de core/events |
| ACTR30 | PLAN_AUDIT_TRANSVERSE.md | B | onglet Contrats | backend/django_core/apps/documents/contract_samples/acte_contractuel.json, frontend/src/pages/installations/contrats/SignatureActeDialog.jsx, frontend/src/pages/installations/contrats/SignaturePapierDialog.jsx, frontend/src/pages/installations/contrats/SignatureActe.test.jsx | aucune 'version' dans SignatureActeDialog.jsx / SignaturePapierDialog.jsx ni dans les Corps* |

Total 51 : A=14, B=18, C=19, D=0, E=0, F=0

## À signaler avant de construire
- ACTR32/ACTR47 : la branche porte deux comportements opposés (D-ACTR-12 « envoi permis, opposition affichée » contre le 409 de 228ab5b8b6). La décision est tranchée, donc B : retirer le 409 de ActeWhatsappView, son test et son exemple `exemple_409_client_oppose`. Un des deux tests serveur est forcément rouge aujourd'hui (déduit à la lecture).
- apps/documents/tests/test_contrats_api.py fait 2001 lignes (plafond 2000) : L4 et L9 doivent y retirer au moins autant qu'ils ajoutent.

## Lots de construction (B et C)

L1, L2, L3 sont à fichiers disjoints entre eux (parallèles). L4 à L10 partagent services.py / contenu.py / tests : À LA SUITE, dans cet ordre, après L1-L3.

### L1 (parallèle) : ACTR1
- backend/django_core/apps/ventes/domain/facturation_vente.py
- backend/django_core/core/events/facturation.py
- backend/django_core/core/events/__init__.py
- backend/django_core/core/event_catalog.py
- backend/django_core/core/event_coverage.py
- backend/django_core/apps/ventes/tests/test_echeancier_somme_total.py

### L2 (parallèle ; avant L4 (acte_contractuel.json)) : ACTR30
- backend/django_core/apps/documents/contract_samples/acte_contractuel.json
- frontend/src/pages/installations/contrats/SignatureActeDialog.jsx
- frontend/src/pages/installations/contrats/SignaturePapierDialog.jsx
- frontend/src/pages/installations/contrats/SignatureActe.test.jsx

### L3 (parallèle ; avant L7 et L10) : ACTR66
- backend/django_core/apps/documents/contrats/rendu/composants.py
- backend/django_core/apps/documents/contrats/rendu/documents.py
- backend/django_core/apps/documents/contrats/rendu/libelles.py
- backend/django_core/apps/documents/contrats/rendu/__init__.py
- backend/django_core/apps/documents/tests/test_contrats_rendu.py

### L4 (à la suite (après L2)) : ACTR32, ACTR47, ACTR35, ACTR36, ACTR38
- backend/django_core/apps/documents/views_contrats.py
- backend/django_core/apps/documents/serializers_contrats.py
- backend/django_core/apps/documents/contract_samples/acte_contractuel.json
- backend/django_core/apps/documents/tests/test_contrats_signature.py
- backend/django_core/apps/documents/contrats/services.py
- backend/django_core/apps/documents/contrats/liens.py
- backend/django_core/apps/documents/tests/test_contrats_api.py

### L5 (à la suite (après L1, L4)) : ACTR2, ACTR3, ACTR4, ACTR5, ACTR7
- backend/django_core/apps/documents/contrats/services.py
- backend/django_core/apps/documents/contrats/contenu.py
- backend/django_core/apps/documents/tests/test_contrats_dossier.py
- backend/django_core/apps/documents/tests/test_contrats_vente.py
- backend/django_core/apps/documents/contrats/selectors.py
- backend/django_core/apps/documents/receivers.py
- backend/django_core/core/event_coverage.py

### L6 (à la suite) : ACTR8, ACTR9, ACTR11, ACTR12, ACTR60
- backend/django_core/apps/documents/contrats/services.py
- backend/django_core/apps/documents/tests/test_contrats_vente.py
- backend/django_core/apps/documents/contrats/contenu.py
- backend/django_core/apps/documents/contrats/types.py
- backend/django_core/apps/documents/contrats/textes.py
- backend/django_core/apps/documents/contrats/textes_ar.py

### L7 (à la suite) : ACTR10, ACTR13, ACTR14, ACTR61, ACTR64
- backend/django_core/apps/documents/contrats/contenu.py
- backend/django_core/apps/documents/contrats/textes.py
- backend/django_core/apps/documents/contrats/textes_ar.py
- backend/django_core/apps/documents/tests/test_contrats_vente.py
- backend/django_core/apps/documents/tests/test_contrats_rendu.py
- backend/django_core/apps/documents/contrats/gabarits.py

### L8 (à la suite) : ACTR6, ACTR63, ACTR67, ACTR44
- backend/django_core/apps/documents/contrats/contenu.py
- backend/django_core/apps/documents/tests/test_contrats_vente.py
- backend/django_core/apps/documents/contrats/services.py
- backend/django_core/apps/documents/tests/test_contrats_signature.py

### L9 (à la suite) : ACTR33, ACTR34, ACTR37, ACTR39, ACTR40
- backend/django_core/apps/documents/contrats/liens.py
- backend/django_core/apps/documents/contrats/selectors.py
- backend/django_core/apps/documents/public_views.py
- backend/django_core/apps/documents/contract_samples/acte_contractuel.json
- backend/django_core/apps/documents/tests/test_contrats_api.py
- backend/django_core/apps/documents/tests/test_contrats_signature.py
- backend/django_core/apps/documents/serializers_contrats.py
- backend/django_core/apps/documents/contrats/services.py
- backend/django_core/apps/documents/views_contrats.py
- backend/django_core/apps/documents/contract_samples/acte_public.json

### L10 (à la suite) : ACTR41, ACTR42, ACTR43, ACTR62, ACTR65
- backend/django_core/apps/documents/public_views.py
- backend/django_core/apps/documents/tests/test_contrats_signature.py
- backend/django_core/apps/documents/contrats/services.py
- backend/django_core/apps/documents/contrats/rendu/composants.py
- backend/django_core/apps/documents/contract_samples/acte_contractuel.json
- backend/django_core/apps/documents/contrats/selectors.py
- backend/django_core/apps/documents/tests/test_contrats_rendu.py

(ACTR47 : vérification seule après ACTR32, aucun fichier front à modifier a priori.)

## Questions fermées (D)

Aucune : les D-ACTR-1 à 14 sont toutes répondues (docs/audits/decisions.yml).
