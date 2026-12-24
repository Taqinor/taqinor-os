# Contre-vérification : corrections de `srv-fiche` et `srv-regles` (24/12/2026)

Vérificateur neuf, lecture seule. Code jugé : `3d90cf6e44` (base `origin/main`). La branche a avancé pendant la
lecture (`5a43a8648e`) : les diffs de cette avance qui touchent `backend` ont été relus par mots-clés ; ils ne changent
aucun des points ci-dessous. Chemins relatifs à `backend/django_core/apps/` sauf mention contraire.

**Exécuté** : 18 tests sans base de `installations/tests_acht_machine_etats.py` (classes `PvReceptionAvantInstalleTests`,
`ContratChangerStatutTests`, `SautDEtapesReglesTests`), `Ran 18 tests … OK`, avec un faux module `weasyprint` hors du
dépôt (absent de ce poste) ; une sonde sans base sur `ActeEmettreView.post` (point 5).
**Non exécuté** : tous les tests à base (`TestCase`), donc ceux des points 1 à 4. Leur verdict vient de la lecture.

| Point | Verdict |
|---|---|
| 1. ACHT1528, réserve retirée ouverte nulle part | **NON TENU** : serveur tenu, deux écrans oubliés |
| 2. ACHT1528, refus par geste | TENU |
| 3. ACHT1510, dépensé nul, jamais partiel | TENU |
| 4. ACHT1908, un seul bon envoyé suffit | TENU sans étapes configurées ; **NON TENU** pour une société à étapes |
| 5. ACHT1428, ligne au journal après l'émission | TENU |
| 6. Tests de comportement | TENU, sauf l'ordre « émission puis journal », qu'aucun test ne garde |
| 7. Gel intact | TENU |

## Constats

### C1. Deux écrans montrent encore une réserve retirée comme « Ouverte », avec un bouton que le serveur refuse

- `frontend/src/pages/installations/ChantierGateTimeline.jsx:332-341` (`ReservesPanel`, fiche recette de la fiche
  chantier) : pastille « Ouverte » et bouton « Lever » selon `r.statut === 'ouverte'` seul.
- Même fichier, lignes 217-218 et 415 (`reserveRecetteOuverte`, `reservesPossible`) : une réserve de recette retirée
  rend cochable « Conforme avec réserves » ; le serveur refuse ensuite (`installations/serializers_commissioning.py:161`,
  `recette_a_reserve_ouverte`).
- `frontend/src/features/installations/InterventionCapturePanels.jsx:682-686` (`ReservesPanel`, monté par
  `InterventionsPage.jsx:418`, `MaJourneePage.jsx:1283` et `InterventionFieldExecution.jsx:938`) : pastille d'alerte avec
  `statut_display` et bouton « Résoudre » selon `r.statut !== 'resolue'` seul.
- Preuve : le serveur sert bien `retrait` sur ces listes (`installations/serializers.py:1100`, `services.py:2822`),
  mais `git show <tête>:<fichier> | grep -c retrait` rend 0 pour les deux fichiers, à `3d90cf6e44` comme à `5a43a8648e`.
- Pour qui : le bureau et le technicien voient un travail à faire qui n'existe plus ; leur clic reçoit un 409.
- Le constructeur le savait et l'a écrit « À router, écrans » (`rapports/srv-fiche.md`), mais personne ne l'a pris.

### C2. Société à étapes configurées : un bon envoyé sur deux ne fait pas avancer, sans un mot (ACHT1908)

- `installations/services.py:1998-1999` (`DEFAULT_LIFECYCLE_GATES`) : l'étape `approvisionnement` est bloquante et exige
  tout le matériel. `avancer_materiel_commande_si_couvert` (`services.py:6165`) passe par `changer_statut_chantier`, donc
  par cette garde, et rend `(False, raison)`.
- `stock/views/bon_commande_fournisseur.py:153-161` (`_mark_bcf_envoye`) ignore cette raison : l'utilisateur ne voit rien.
- Preuve : `installations/tests_revue_chantier_appro.py::test_etapes_amorcees_materiel_commande_a_l_envoi` attend
  explicitement « Signé » après l'envoi du seul bon A.
- **Ce n'est pas une régression** : ce test est identique sur `origin/main`, et le fichier de gel le cite
  (`test_gel_l5_chantiers.py:373`). Le constructeur l'a signalé (`rapports/srv-regles.md`, « à trancher si Reda veut
  « un bon suffit » là aussi »). Décision à prendre, pas un oubli de code : D-CHL5-17 (un bon envoyé) et la garde
  d'étape gelée (tout couvert) se contredisent pour ces sociétés.
- Non vérifié : si une société réelle a amorcé ses étapes (`POST /etapes-chantier/amorcer/`, geste du Directeur).

### C3. Aucun test ne garde l'ordre « émission réussie, puis journal » (ACHT1428)

- `installations/tests_acht_machine_etats.py::test_refus_servi_au_dossier_contractuel` appelle les fonctions de
  `regles_etape` une à une, avec `core.passe_outre.tracer` simulé. Il prouve que le refus n'écrit rien et que la
  fonction de trace écrit ; il ne passe pas par la vue.
- `documents/tests/test_contrats_rendu.py:1140` teste le 409 puis le 200 à « Installé », pas le passe-outre. Les tests
  avec l'en-tête de passe-outre (`test_contrats_api.py`) portent sur modifier, régénérer et rouvrir.
- Conséquence : remettre la trace avant l'émission dans `ActeEmettreView.post` ne ferait tomber aucun test trouvé.

## Détail par point

### 1. Lecteurs, un par un

Définition unique : `installations/selectors_recette.py:121` `filtre_reserves_ouvertes` (statut ouverte ET non retirée).

| Lecteur | Où | Retirée exclue |
|---|---|---|
| garde de remise | `services.py:2787` `raison_reserves_bloquantes` | oui |
| réception définitive | `services.py:2936` `raison_refus_reception_definitive` | oui |
| « conforme avec réserves » | `services.py:2995` `recette_a_reserve_ouverte` | oui |
| PV industriel | `selectors.py:3120` `pv_recette_ci`, lu par `documents/builders.py` | oui |
| portail client | `selectors.py:3170` `recette_ci_portail` | oui |
| compte rendu, PDF et lien public | `intervention_pdf.py:213`, `selectors.py:2591` | oui |
| carte de la liste, prochaine action | `carte_chantier.py` `_reserves_ouvertes`, `prochaine_action.py` | oui |
| compteur d'intervention | `serializers.py:462` et préchargement `views/intervention.py:79` | oui, les deux chemins |
| ticket SAV résolu | `receivers.py:235` | oui |
| `GET chantiers/{id}/reserves/` | `views/installation.py:1802`, `services.py:2822` | listée exprès, avec `retrait` |
| `GET interventions/{id}/reserves/` | `views/intervention.py:1745` | listée exprès, avec `retrait` |
| écran Réception | `ReceptionChantier.jsx:193-194, 403-427` | oui, aucun geste offert |
| écran fiche recette | `ChantierGateTimeline.jsx:218, 332-341` | **non (C1)** |
| volet Réserves d'une intervention | `InterventionCapturePanels.jsx:682-686` | **non (C1)** |

### 2. Refus par geste (409 `refuser_reserve_retiree`)

| Geste | Garde | Test (`installations/tests_reserve_retiree.py`) |
|---|---|---|
| lever | `services.py:2862` `lever_reserve_chantier`, sous verrou | `test_lever_refuse` |
| modifier | `views/intervention.py:1880` | `test_modifier_refuse` |
| résoudre, rouvrir | `views/intervention.py:1909` | `test_resoudre_et_rouvrir_refuses` |
| devis de réparation | `views/intervention_liens.py` `devis_de_reserve` | `test_devis_de_reparation_refuse` |

### 3. Dépensé à ce jour

- `installations/argent_chantier.py` `_depense` : une ligne validée utilisée à prix d'achat nul ou hors catalogue rend
  `(None, None)`, sans repli. `_valeur_du_materiel_sorti` : un seul article sorti sans prix rend `None`.
- La clé `cout` n'est servie que si le compte est Directeur ET voit les prix d'achat ; sinon elle est absente. Tests :
  `test_administrateur_sans_cout`, `test_directeur_sans_prix_achat_voir_sans_cout`, et six tests `test_acht1510_*`.
- **Hors de ce diff, déjà sur `origin/main`** : `GET chantiers/{id}/cout/` (`views/installation.py:1653`, `IsAdminRole`)
  sert le `prix_achat` ligne à ligne et la marge à tout porteur de `roles_gerer`, donc aussi à l'Administrateur, et il
  compte 0 pour un article sans prix. Lu par `PlanificationPage.jsx:839`.
- **Hors du texte d'ACHT1510** : `cout.prevu`, servi à côté de `depense`, reste un total partiel quand un article de la
  nomenclature n'a pas de prix d'achat (`services.py` `_bom_material_cost`, prix compté 0). Directeur seul.

### 4. Bon envoyé

- Les trois chemins d'envoi (`envoyer`, e-mail, WhatsApp) passent par `_mark_bcf_envoye`, avec `exiger_couverture=False`.
- `tests_revue_chantier_appro.py:316` `test_acht1908_deux_fournisseurs_un_seul_bon_envoye_fait_avancer` : vraie API,
  deux bons, un seul envoyé, étape relue en base.
- Voir C2 pour les sociétés à étapes.

### 5. Journal du PV

- `documents/views_contrats.py:368-393` `ActeEmettreView.post`. Sonde sans base (émission, transaction et trace
  simulées, vue et règle réelles), ordre des appels observé :

| Étape | Compte | En-tête | Émission | Réponse | Appels |
|---|---|---|---|---|---|
| Signé | équipe | oui | sans objet | 409 | aucun |
| Signé | Directeur | non | sans objet | 409 | aucun |
| Signé | Directeur | oui | refusée | 409 | émission |
| Signé | Directeur | oui | réussie | 200 | émission, puis journal |
| Installé | Directeur | oui | réussie | 200 | émission |

### 6. Tests

- De comportement (vraie API, base relue, sans simulation) : `tests_reserve_retiree.py`, les `test_acht1510_*`, les
  `test_acht1908_*`. Aucune assertion toujours vraie trouvée.
- Partiel : ACHT1428, voir C3.

### 7. Gel

`git diff --stat origin/main...HEAD -- '*test_gel_l5_chantiers.py' '*test_regime.py'` : vide, aux deux têtes.

## Non couvert

- Aucun test à base lancé ; aucun écran ouvert dans un navigateur.
- Constat 4 de la critique `srv-regles` (PV publié par la signature du bon de livraison) : hors des sept points, non
  contre-vérifié.

## OPTIONNEL

- `regles_etape.garder_emission_pv_reception` n'a aucun appelant de production, et trace AVANT l'émission : un futur
  appelant réintroduirait le défaut. Trois tests l'appellent, aucun code de production.
- Aucun test du refus de joindre une photo à une réserve retirée (`views/commissioning.py:390`, garde présente).
- Modifier et résoudre contrôlent le retrait sans verrou, contrairement à lever et au devis.
- Une réception partielle confirmée passe un bon brouillon à « envoyé » sans faire avancer le chantier
  (`stock/services.py:1742`) ; antérieur à ce lot.
