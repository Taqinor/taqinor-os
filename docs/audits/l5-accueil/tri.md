# Tri A-J — accueil et boîte d'approbations (L5.md §3 étape 1)

Source : `tri-candidats.txt` (128 lignes) + recherche des cases ouvertes (660 lignes) dans `docs/plans`, `docs/PLAN*.md`,
`docs/backlog`, `ERROR_PLAN`, `FRONTEND_GAP_PLAN`, `WEB_PLAN`, croisée avec les noms de fichiers et routes du périmètre.
Aucune tâche manquée trouvée par cette recherche. Aucun test lancé.

## Tâches du périmètre (2)

Aucune ne porte sur `pages/home` ni `pages/approbations` eux-mêmes : les deux touchent l'accueil par les badges.

| id | plan | propriétaire des fichiers | lettre | clause(s) décisive(s) | preuve |
|---|---|---|---|---|---|
| ADEV116 | docs/plans/PLAN_AUDIT_DEVIS.md:689 | devis (`ventes/dashboard_view.py`, `ventes/reports.py`) — hors accueil | C | Construit. `acceptes`, `devis_avec_facture`, `kwc_signes`, `total`/`envoyes`/pipeline inchangés et V2 acceptée sont affirmés ; `accepted_with_pmt` (cycle moyen) lit bien `signes` (`dashboard_view.py` l.328) mais aucun test ne l'affirme. Lien accueil : marginal (`kpi_ventes` alimente `kpi-federes`, mais le badge Ventes prend les kWc conçus). | `backend/django_core/apps/ventes/tests/test_adev9_devis_en_jeu.py::DevisEnJeuTests::test_v1_acceptee_revisee_compte_une_fois` (non relancé) |
| ATCH11 | docs/plans/PLAN_TACHES.md:447 | taches (`useBadgeTaches.js`, `tachesApi.js`, `captureQueue.js`) — hors accueil | D | Aucun écouteur `taqinor:auth-logout` dans `useBadgeTaches.js` ni `tachesApi.js` ; `reinitialiserBadgeTaches` n'est appelé par aucun code hors tests. La pastille Tâches de la grille d'accueil (`useAppBadges`) garde le cache du compte précédent jusqu'à expiration (60 s). | `frontend/src/features/taches/useBadgeTaches.js::reinitialiserBadgeTaches` (lecture + grep) |

## Compte

A 0 · B 0 · C 1 · D 1 · E 0 · F 0 · G 0 · H 0 · I 0 · J 0 — total 2. Hors périmètre : 126.

## Défaut vu en passant (aucune tâche ouverte ne le porte)

- `backend/django_core/apps/reporting/reports.py::_badges_depuis_tuiles` : le badge de l'app Ventes est la somme des kWc conçus
  (`ventes_kwc_concus`, première tuile positive de `ventes/reports.py::kpi_ventes`, seul provider `ventes`). La fonction
  `_valeur_de_badge` dit n'afficher qu'un COMPTEUR, mais admet tout flottant positif ; `HomeMenu.jsx` (l.146-149) rend
  `badge.valeur` sans unité. Établi par lecture du code, pas vu à l'écran.

## Annexe — hors périmètre

| id | fichier:ligne | raison |
|---|---|---|
| ADCG17 | docs/plans/PLAN_AUDIT_DEPLOY.md:518 | QA nocturne du poste, hors écrans |
| VEIL41 | docs/plans/PLAN_VEILLE.md:140 | jeton veille pub, hors écrans |
| ACAL351 | docs/plans/PLAN_AUDIT_CALEPINAGE.md:497 | acceptation calepinage, autre écran |
| ATCH1 | docs/plans/PLAN_TACHES.md:385 | coquille Tâches hors ligne seulement |
| ATCH5 | docs/plans/PLAN_TACHES.md:393 | effacement local Tâches, sans accueil |
| ATCH64 | docs/plans/PLAN_TACHES.md:431 | jetons flux Tâches, backend taches |
| ATCH69 | docs/plans/PLAN_TACHES.md:441 | comptage journée Tâches, sans accueil |
| NTCPQ39 | docs/plans/PLAN_CRM_VENTES.md:57 | module cpq parqué |
| NTCPQ43 | docs/plans/PLAN_CRM_VENTES.md:62 | module cpq parqué |
| NTCPQ44 | docs/plans/PLAN_CRM_VENTES.md:63 | module cpq parqué |
| NTMKT36 | docs/plans/PLAN_CRM_VENTES.md:71 | module marketing parqué |
| QJR145 | docs/audit-parcours-devis-surfaces-non-auditees.md:589 | PDF ou site web ventes |
| QJR153 | docs/audit-parcours-devis-surfaces-non-auditees.md:597 | PDF ou site web ventes |
| QJW13 | docs/audit-parcours-devis-surfaces-non-auditees.md:614 | PDF ou site web ventes |
| PUB107 | docs/PLAN2.md:1002 | boîte WhatsApp publicité, autre écran |
| PUB111 | docs/PLAN2.md:1006 | publicité, autre module |
| PUB132 | docs/PLAN2.md:1012 | publicité, autre module |
| PUB133 | docs/PLAN2.md:1013 | publicité, autre module |
| - | docs/innovation-deploiement.md:62 | case de réglage, pas une tâche |
| NTPRO22 | docs/backlog/FULL_SAAS_PLAN.md:48 | module immobilier, autre écran |
| NTPRO26 | docs/backlog/FULL_SAAS_PLAN.md:58 | module immobilier, autre écran |
| NTAGR20 | docs/backlog/FULL_SAAS_PLAN.md:158 | module agriculture, autre écran |
| NTAGR25 | docs/backlog/FULL_SAAS_PLAN.md:166 | module agriculture, autre écran |
| NTEDU20 | docs/backlog/FULL_SAAS_PLAN.md:237 | module éducation, autre écran |
| NTEDU35 | docs/backlog/FULL_SAAS_PLAN.md:244 | module éducation, autre écran |
| NTSVC14 | docs/backlog/FULL_SAAS_PLAN.md:282 | module services, autre écran |
| NTSRV4 | docs/backlog/PHASE2_PLAN.md:55 | boîte SAV, autre module |
| NTSRV13 | docs/backlog/PHASE2_PLAN.md:65 | boîte SAV, autre module |
| NTSRV45 | docs/backlog/PHASE2_PLAN.md:111 | boîte SAV, autre module |
| NTSRV47 | docs/backlog/PHASE2_PLAN.md:117 | notification ticket SAV, autre module |
| NTNRG17 | docs/backlog/PHASE2_PLAN.md:217 | module énergie, autre écran |
| NTNRG25 | docs/backlog/PHASE2_PLAN.md:231 | module énergie, autre écran |
| NTPRJ4 | docs/backlog/PHASE2_PLAN.md:258 | module projets, autre écran |
| NTPRJ5 | docs/backlog/PHASE2_PLAN.md:260 | module projets, autre écran |
| NTPRJ35 | docs/backlog/PHASE2_PLAN.md:330 | module projets, autre écran |
| NTPRJ39 | docs/backlog/PHASE2_PLAN.md:338 | module projets, autre écran |
| NTCOL1 | docs/backlog/PHASE2_PLAN.md:402 | module mailsync/collaboration, autre écran |
| NTCOL2 | docs/backlog/PHASE2_PLAN.md:404 | module mailsync/collaboration, autre écran |
| NTCOL3 | docs/backlog/PHASE2_PLAN.md:406 | module mailsync/collaboration, autre écran |
| NTCOL4 | docs/backlog/PHASE2_PLAN.md:408 | module mailsync/collaboration, autre écran |
| NTCOL5 | docs/backlog/PHASE2_PLAN.md:410 | module mailsync/collaboration, autre écran |
| NTCOL6 | docs/backlog/PHASE2_PLAN.md:412 | module mailsync/collaboration, autre écran |
| NTCOL7 | docs/backlog/PHASE2_PLAN.md:414 | module mailsync/collaboration, autre écran |
| NTCOL10 | docs/backlog/PHASE2_PLAN.md:422 | module mailsync/collaboration, autre écran |
| NTCOL12 | docs/backlog/PHASE2_PLAN.md:426 | module mailsync/collaboration, autre écran |
| NTCOL14 | docs/backlog/PHASE2_PLAN.md:432 | module mailsync/collaboration, autre écran |
| NTCOL15 | docs/backlog/PHASE2_PLAN.md:434 | module mailsync/collaboration, autre écran |
| NTCOL16 | docs/backlog/PHASE2_PLAN.md:436 | module mailsync/collaboration, autre écran |
| NTCOL17 | docs/backlog/PHASE2_PLAN.md:438 | boîte mentions records, autre route |
| NTCOL18 | docs/backlog/PHASE2_PLAN.md:440 | digest notifications, autre écran |
| NTCOL19 | docs/backlog/PHASE2_PLAN.md:442 | module mailsync/collaboration, autre écran |
| NTCOL25 | docs/backlog/PHASE2_PLAN.md:458 | module mailsync/collaboration, autre écran |
| NTCOL27 | docs/backlog/PHASE2_PLAN.md:466 | module mailsync/collaboration, autre écran |
| NTCOL28 | docs/backlog/PHASE2_PLAN.md:468 | module mailsync/collaboration, autre écran |
| NTCOL30 | docs/backlog/PHASE2_PLAN.md:474 | module mailsync/collaboration, autre écran |
| NTCOL32 | docs/backlog/PHASE2_PLAN.md:480 | module mailsync/collaboration, autre écran |
| NTCOL35 | docs/backlog/PHASE2_PLAN.md:488 | module mailsync/collaboration, autre écran |
| NTCOL36 | docs/backlog/PHASE2_PLAN.md:490 | module mailsync/collaboration, autre écran |
| NTCOL38 | docs/backlog/PHASE2_PLAN.md:496 | module mailsync/collaboration, autre écran |
| NTCOL41 | docs/backlog/PHASE2_PLAN.md:504 | module mailsync/collaboration, autre écran |
| NTCOL42 | docs/backlog/PHASE2_PLAN.md:506 | module mailsync/collaboration, autre écran |
| NTCOL43 | docs/backlog/PHASE2_PLAN.md:508 | module mailsync/collaboration, autre écran |
| NTCOL44 | docs/backlog/PHASE2_PLAN.md:512 | module mailsync/collaboration, autre écran |
| NTJUR21 | docs/backlog/PHASE2_PLAN.md:555 | module juridique, autre écran |
| NTJUR34 | docs/backlog/PHASE2_PLAN.md:586 | paramètres juridique, autre module |
| NTJUR45 | docs/backlog/PHASE2_PLAN.md:606 | module juridique, autre écran |
| NTHCM18 | docs/backlog/PHASE2_PLAN.md:642 | module RH, autre écran |
| NTESG17 | docs/backlog/PHASE2_PLAN.md:1175 | module ESG, autre écran |
| NTESG32 | docs/backlog/PHASE2_PLAN.md:1192 | catalogue KPI ESG, pas badges |
| VAO2 | docs/backlog/PHASE2_PLAN.md:1357 | veille appels d'offres, autre |
| VAO44 | docs/backlog/PHASE2_PLAN.md:1359 | veille appels d'offres, autre |
| VAO4 | docs/backlog/PHASE2_PLAN.md:1360 | veille appels d'offres, autre |
| ODX14 | docs/backlog/PHASE2_PLAN.md:1410 | déplacement config ventes, backend |
| ACAL1705 | docs/audits/l5-calepinage/T2/consolidation/lot-D-taches.md:21 | écran calepinage, autre campagne |
| ACAL1706 | docs/audits/l5-calepinage/T2/consolidation/lot-D-taches.md:23 | écran calepinage, autre campagne |
| ACAL1754 | docs/audits/l5-calepinage/T2/consolidation/lot-D-taches.md:121 | écran calepinage, autre campagne |
| ACAL1801 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:12 | écran calepinage, autre campagne |
| ACAL1802 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:14 | écran calepinage, autre campagne |
| ACAL1804 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:18 | écran calepinage, autre campagne |
| ACAL1809 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:30 | écran calepinage, autre campagne |
| ACAL1815 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:44 | écran calepinage, autre campagne |
| ACAL1820 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:54 | écran calepinage, autre campagne |
| ACAL1822 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:58 | écran calepinage, autre campagne |
| ACAL1825 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:64 | écran calepinage, autre campagne |
| ACAL1826 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:66 | écran calepinage, autre campagne |
| ACAL1827 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:68 | écran calepinage, autre campagne |
| ACAL1828 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:70 | écran calepinage, autre campagne |
| ACAL1829 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:72 | écran calepinage, autre campagne |
| ACAL1830 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:74 | écran calepinage, autre campagne |
| ACAL1831 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:76 | écran calepinage, autre campagne |
| ACAL1832 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:78 | écran calepinage, autre campagne |
| ACAL1833 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:80 | écran calepinage, autre campagne |
| ACAL1834 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:82 | écran calepinage, autre campagne |
| ACAL1835 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:84 | écran calepinage, autre campagne |
| ACAL1836 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:86 | écran calepinage, autre campagne |
| ACAL1837 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:88 | écran calepinage, autre campagne |
| ACAL1838 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:90 | écran calepinage, autre campagne |
| ACAL1839 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:92 | écran calepinage, autre campagne |
| ACAL1840 | docs/audits/l5-calepinage/T2/consolidation/lot-E-taches.md:96 | écran calepinage, autre campagne |
| ACAL1424 | docs/audits/l5-calepinage/T2/consolidation/lot-A-taches.md:58 | panneau calepinage ; déjà coché au plan |
| ACAL1439 | docs/audits/l5-calepinage/T2/consolidation/lot-A-taches.md:88 | écran calepinage, autre campagne |
| ACAL1502 | docs/audits/l5-calepinage/T2/consolidation/lot-B-taches.md:13 | écran calepinage, autre campagne |
| ACAL1527 | docs/audits/l5-calepinage/T2/consolidation/lot-B-taches.md:65 | écran calepinage, autre campagne |
| ACAL1543 | docs/audits/l5-calepinage/T2/consolidation/lot-B-taches.md:97 | écran calepinage, autre campagne |
| ACAL1602 | docs/audits/l5-calepinage/T2/consolidation/lot-C-taches.md:16 | écran calepinage, autre campagne |
| ACAL1604 | docs/audits/l5-calepinage/T2/consolidation/lot-C-taches.md:20 | écran calepinage, autre campagne |
| ACAL1606 | docs/audits/l5-calepinage/T2/consolidation/lot-C-taches.md:24 | écran calepinage, autre campagne |
| ACAL1608 | docs/audits/l5-calepinage/T2/consolidation/lot-C-taches.md:28 | écran calepinage, autre campagne |
| ACAL1617 | docs/audits/l5-calepinage/T2/consolidation/lot-C-taches.md:46 | écran calepinage, autre campagne |
| ACAL1631 | docs/audits/l5-calepinage/T2/consolidation/lot-C-taches.md:76 | écran calepinage, autre campagne |
| ACAL1647 | docs/audits/l5-calepinage/T2/consolidation/lot-C-taches.md:108 | écran calepinage, autre campagne |
| ACAL1911 | docs/audits/l5-calepinage/T3/consolidation/lot-O-taches.md:16 | écran calepinage, autre campagne |
| ACAL1912 | docs/audits/l5-calepinage/T3/consolidation/lot-O-taches.md:17 | écran calepinage, autre campagne |
| ACAL1933 | docs/audits/l5-calepinage/T3/consolidation/lot-O-taches.md:55 | écran calepinage, autre campagne |
| ACAL1935 | docs/audits/l5-calepinage/T3/consolidation/lot-O-taches.md:57 | écran calepinage, autre campagne |
| ACAL1946 | docs/audits/l5-calepinage/T3/consolidation/lot-O-taches.md:68 | écran calepinage, autre campagne |
| ACAL1972 | docs/audits/l5-calepinage/T3/consolidation/lot-O-taches.md:82 | écran calepinage, autre campagne |
| ACAL1978 | docs/audits/l5-calepinage/T3/consolidation/lot-O-taches.md:85 | écran calepinage, autre campagne |
| WAUD15-b | docs/WEB_PLAN.md:552 | site vitrine apps/web |
| WAUD49-b | docs/WEB_PLAN.md:597 | site vitrine apps/web |
| AGRM13 | docs/PLAN.md:1798 | démarche agricole, hors ERP |
| AGRM19 | docs/PLAN.md:1804 | démarche agricole, hors ERP |
| DRAFT165-47 | docs/rapport-orphelines.md:490 | service non exposé, autre module |
| DRAFT165-54 | docs/rapport-orphelines.md:497 | service non exposé, autre module |
| DRAFT165-85 | docs/rapport-orphelines.md:528 | service non exposé, autre module |
| DRAFT165-86 | docs/rapport-orphelines.md:529 | service non exposé, autre module |
