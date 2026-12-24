# Cochage à l'aveugle E — ACHT1342, 1400 à 1408, 1434, 1993

Vérificateur neuf, lecture seule, 24/12/2026. Tête au début : `2763d62d61` ; à la fin : `a80cd7af3a` (deux plis arrivés pendant la lecture : « journee » `64dc35c642`, « chantiers » `a80cd7af3a`).
Lus : le texte des tâches, le code, les tests, les maquettes et les captures `preuve-4/`. Non lus : rapports, verdicts, autres `cochage-aveugle-*`.

## Ce qui a été exécuté

| Commande | Tête | Résultat |
|---|---|---|
| `npx vitest run src/pages/installations src/features/installations` | 64dc35c642 | 86 fichiers, 1394 tests, verts |
| `npx vitest run src/pages/interventions` + EcranHorsLigne, WelcomeMoment, BottomTabBar | 64dc35c642 | 10 fichiers, 169 tests, verts |
| `npx vitest run src/pages/installations` (après le pli « chantiers ») | a80cd7af3a | 42 fichiers, 620 tests, verts |
| `python scripts/tests/test_check_api_shapes.py` puis `check_api_shapes.py` | 64dc35c642 | 100 tests OK ; 395 endpoints, 0 dette |

Non exécuté : aucun test Django (base interdite par la consigne), aucune pile locale, aucun écran ouvert.

## Règle suivie pour ACHT1342 et ACHT1400 à 1408

Leur « fini quand » a deux moitiés : (a) chaque écart nommé est levé ou dit « gardé » avec sa raison ; (b) « un relecteur neuf juge la capture (la variante « serveur réel ») à côté de » la maquette. J'ai comparé les captures aux maquettes. Quand le code de l'écran a changé APRÈS la capture, la moitié (b) n'est pas prouvée pour le code d'aujourd'hui : verdict NON JUGEABLE SANS L'ÉCRAN, avec ce qu'il faut regarder. vitest ne mesure ni pixels ni CSS.

| Écran | Capture lue (UTC) | Dernier code (UTC) | Capture valable |
|---|---|---|---|
| 1342 TelJournee | 07:15 | 07:39 | non |
| 1400 Chantiers | 06:13 à 06:15 | 07:48 | non |
| 1401 Fiche | 06:16 à 06:17 | 07:02 | non |
| 1402 Aujourd'hui | 06:14 | 06:52 | non |
| 1403 Matériel | 06:13 | 07:38 | non |
| 1404 Planning | 06:13 | 07:29 | non |
| 1405 Réception | 07:08 | 07:24 | non |
| 1406 TelClient | 07:05 | 07:34 | non |
| 1407 TelIntervention | 07:03 à 07:19 | 07:39, « Rafale » seulement | oui pour les écarts nommés |
| 1408 TelPhotos | 07:20 à 07:27 | 06:05 | oui |

## Verdicts

### ACHT1342 — NON JUGEABLE SANS L'ÉCRAN (écarts traités dans le code)
- Preuve : `frontend/src/pages/interventions/MaJourneePage.jsx`, `styles/chantiers/67-ma-journee.css`. `MaJourneePage.test.jsx` prouve : « Fin de journée » dans « Plus », un seul bouton or, croix à 48 px, « Appeler le client », puce GPS dans « À faire sur ce chantier », compteurs au bon pluriel. La hauteur du pli n'est affirmée que par classe ou règle CSS, pas mesurée.
- Capture de 07:15 : très proche (3 lignes au-dessus de l'or, pas de bande beige).
- À regarder, technicien, `/ma-journee`, 390×844, deux arrêts du jour : trois lignes du matériel lisibles au-dessus du bouton or ; titre du haut entier (code de langue retiré le 24 à 07:39) ; barre du bas dès le chargement ; bloc « Demain » (« À charger » dit la même chose que l'écran Matériel).

### ACHT1400 — NON JUGEABLE SANS L'ÉCRAN (écarts traités dans le code)
- N1 : `views/KanbanView.jsx::comptesAffiches` ; `InstallationsPage.cht28.test.jsx` clique « En retard » et affirme « 0 affiché sur 1 », et la vue Carte suit le filtre. Le titre et les colonnes comptent bien les cartes affichées.
- N3 : `63-tous-les-chantiers.css`, `align-self: stretch`, CSS seule. N4 : « client à confirmer » vient du serveur, seulement avant confirmation. « Tout est à jour » : `InstallationsPage.jsx:749`. Vue Carte seulement avec une position servie (`estSituee`).
- Liste : refaite dans le cadre de la maquette. Kanban et Calendrier ouvrent TOUJOURS l'ancien écran (`InstallationsPage.jsx:355`, `enCadre`), mais derrière « Tableau complet », non retenu à la visite suivante ; raison écrite dans `KanbanView.jsx` au-dessus de `VUES` (la maquette n'a que Par étape / Liste / Carte). Gardé avec raison.
- À regarder, Directeur, `/chantiers`, 1440×900 : cartes « à régler » portant la nouvelle seconde ligne « Sans nouvelle, N jours » (arrivée à 07:48, aucune capture), sans texte coupé ni colonne qui déborde ; filtre « En retard » puis recherche : titre et têtes de colonnes ; champ de recherche à 40 px ; vue Carte.

### ACHT1401 — NON JUGEABLE SANS L'ÉCRAN (écarts traités dans le code)
- « à facturer » : lien quand la vente est connue (`fiche/ArgentChantier.jsx:35-44,92`, transmis par `FicheChantier.jsx:130,226`) ; `ArgentChantier.test.jsx` couvre avec et sans adresse. Dépôt de photo : `FilChantier.jsx:184-189`, le test dépose un fichier et l'envoi part. Vignettes de 44 px : `FilChantier.jsx:220-223`, testées.
- À regarder, Directeur, `/chantiers?id=<démo>`, 1440×900 : une entrée du fil AVEC photo (aucune sur les captures lues) ; un fichier glissé sur le fil ; le bandeau d'un chantier « En cours », où le bloc bleu nuit n'a pas de bouton.

### ACHT1402 — NON JUGEABLE SANS L'ÉCRAN (écarts traités ou gardés avec raison)
- N2 : `64-aujourdhui.css:265`. N4 : `64-aujourdhui.css:85-111`. N5 : geste « Replanifier et prévenir » servi par `synthese_chantiers.py`, testé dans `AujourdhuiChantiers.test.jsx:181-198` ; jumeau `FicheChantier.jsx:188-193`. T1-7 : l.534. T1-8 : l.862.
- N3 : « Donner des nouvelles » ouvre un dialogue (testé). « Fixer la réception » reste un lien, vers `/chantiers/reception?id=`, raison écrite en tête du fichier : gardé.
- À regarder, Directeur, 1440×900 : plus de « déc.. » (visible sur la capture de 06:14, corrigé ensuite, `tests_carte_chantier.py::test_m4_un_seul_point_final` non exécuté) ; libellés courts sans retour à la ligne ; titre du dialogue décollé du bord ; le compte « 13 dont 10 à l'heure et 0 en retard » (3 non dits sur la capture).

### ACHT1403 — NON JUGEABLE SANS L'ÉCRAN (écarts traités dans le code)
- `ecrans/MaterielChantiers.jsx` : lien de fiche l.367 et 418 ; « Liste limitée à » l.609 ; titre d'onglet l.653. `MaterielChantiers.test.jsx` prouve le lien `/chantiers?id=107`, le sous-titre après recherche, le plafond dans la liste, Ctrl K, « Liste de chargement ». N5 : `65-materiel.css:301`. N2 : plus de points de suspension sur les lignes, un seul reste, le nom d'équipe (l.288).
- À regarder, Directeur, `/chantiers/materiel`, 1440×900 : la page entière ne défile pas (31 px avant) ; marge haute des deux dialogues ; noms longs non coupés ; bloc « À charger » avec des articles.

### ACHT1404 — NON JUGEABLE SANS L'ÉCRAN (écarts traités ou gardés avec raison)
- N2 : `PlanificationPage.jsx:1326`. N3 : `66-planning.css:32`. N5 : hachures l.1660-1674, testées.
- T1-5 : le bouton « Planifier » de l'en-tête N'EXISTE PAS, et le test rouge annoncé non plus. Remplacé par la poignée de « À placer » (glisser ou toucher), « comme la maquette » (commentaire ACHT1404 T1-5) ; `PlanificationPage.test.jsx:617` prouve que la poignée ouvre le dialogue. Écart au texte de la tâche, gardé avec raison.
- À regarder, Directeur, `/planification`, 1440×900 : « Charge de la semaine » visible (coupée sous le pli à 06:13, page de 1254 px) ; cadre de conflit non caché par la carte étirée ; glisser une carte sur un jour ; titre du dialogue.

### ACHT1405 — NON JUGEABLE SANS L'ÉCRAN (un écart à trancher)
- T2-1 : tracé servi après signature, `reception/ReceptionChantier.jsx:638`, testé (`ReceptionChantier.test.jsx:728`). T2-3 : `71-reception.css:301-360`, capture à 1180×820 exactement. Bandeau sans référence et plus de « Tout le détail » : testés. « Photo » présent ; « Dicter » omis avec raison (contrat).
- T2-4 « aucun message après « Lever » » : le code demande une confirmation AVANT (l.684) et range ensuite la réserve derrière « 1 levée » ; AUCUN message n'est affiché après, alors que l'ajout en a un (« Réserve notée », l.522). Le test l.183-201 prouve la confirmation et le rangement, pas un message. Aucune raison « gardé » n'est écrite.
- À regarder, Directeur, réception, 1180×820 : l'état SIGNÉ (aucune capture lue ne le montre) avec le tracé ; lever une réserve et juger si le passage à « 1 levée » se voit sans message ; le bas de la liste des pièces, qui défile dans sa carte.

### ACHT1406 — NON JUGEABLE SANS L'ÉCRAN (écarts traités ou gardés avec raison)
- `client/SuiviClient.jsx` : salutation l.53-72, nouvelles l.179-200, garanties seulement si saisies l.202-216, conseiller l.468-477, titre d'onglet et phrase de pied omis avec raison l.423-428 (aucun envoi automatique n'existe). `SuiviClient.test.jsx:607-630,693` prouve « Bonjour M. Bennani » et le conseiller nommé, sur l'exemple du contrat seulement.
- À regarder, lien public, 390×844, chantier dont le client a une civilité et le lead un commercial : « Bonjour M. X » et « Salma, suit votre dossier » (les captures lues montrent « Bonjour Youssef » et le contact de la société) ; un document publié.

### ACHT1407 — TENUE
- F : `InterventionFieldExecution.materiel.test.jsx`, « le temps 4 mène à l'écran Fin de journée ». C : une seule pastille d'envoi dans le bandeau, testée. D : champs et bouton photo habillés, « Arrivée sur le chantier », description : lus sur TelToit-18, 16, 21, 28, 30. Le changement de 07:39 ne touche que « Rafale ».
- Réserves : E, la notification ne couvre plus le bandeau mais couvre « Choisir une photo » (TelToit-30) ; hors ligne, « Tout est envoyé » côtoie « Hors ligne : tout est gardé sur le téléphone » (TelToit-32), vrai mais lu ensemble. « Rafale » neuve : aucune capture.

### ACHT1408 — TENUE
- `terrain/FinDeJournee.test.jsx` : le statut a le rôle `status` et aucun bouton ne dit « envoyée » ; aucun rond vide ; après « Terminer », la page rouverte relit le mot enregistré. « Pour le client » présent sur TelFin-10. Captures postérieures au code.
- Réserves : TelFin-13 (rechargement SANS réseau) est une page toute blanche ; le Given ne parle pas du hors ligne, et la capture vient peut-être d'un serveur sans service worker : à revoir sur le paquet construit. Titre « Terminer la journée ? » proche du bord.

### ACHT1434 — TENUE par le code (test non exécuté)
- Pas de ligne dans PLAN_AUDIT_CHANTIERS ; ligne propre : `docs/plans/PLAN_AUDIT_SECURITE.md:385`.
- `authentication/management/commands/seed_demo.py:356-362` : la facture FAC-DEMO-0001 n'a plus de bon de commande, donc plus de facture hors tranche. `authentication/tests/test_seed_demo_company.py::test_prochaine_echeance_decoule_de_l_echeancier` affirme : rien hors tranche, et la première échéance servie égale la tranche à faire de l'échéancier. La route lit ce même état (`apps/installations/argent_chantier.py::argent_du_chantier`).
- Non fait ici : le test (base) et la lecture de `…/argent/` sur une base semée à neuf ; `preuves/ACHT1434-base-neuve.md` existe, volontairement non lu. Une base déjà semée garde l'ancienne facture.

### ACHT1993 — TENUE
- Pas de ligne dans PLAN_AUDIT_CHANTIERS (citée l.695) ; ligne propre : `docs/plans/PLAN_AUDIT_TRANSVERSE.md:1065`.
- `scripts/api_shapes_lecture.py::_parcours_propre` et `_fonction_locale`, lus par `check_api_shapes.py::ShapeReader`. Tests l.150 et 163 de `test_check_api_shapes.py`. Vérifié par mutation : avec `ast.walk` à la place, les clés fantômes reviennent.
- Réserve : pour l'exemple exact du Given, `Response([carte(x) for x in qs])` (liste à la racine), la garde rend « forme inconnue » (sonde exécutée) : aucun faux rouge, mais aucun contrôle non plus. Le « fini quand » est tenu ; le Then (« la forme servie est celle de la liste de cartes ») ne l'est pas pour une liste à la racine.

## Compte
TENUE 4 (1407, 1408, 1434, 1993) ; NON JUGEABLE SANS L'ÉCRAN 8 (1342, 1400 à 1406) ; PARTIELLE 0 ; NON TENUE 0.
