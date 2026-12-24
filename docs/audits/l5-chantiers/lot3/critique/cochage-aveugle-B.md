# Cochage à l'aveugle, groupe B (ACHT1513 à 1528), tête `efd8759f37`

Jugement écrit sans ouvrir aucun rapport de session ni verdict du lot 3. Aucun fichier du produit ni du plan modifié.

- **Exécuté** : `npx vitest run` sur 14 fichiers `frontend/` (372 + 89 tests, 0 échec ; un premier essai avait repris 12 de ces 89) ; rendu réel de `SuiviClient.jsx` ; fonctions `_prenom` et `nom_public` extraites du source et appelées.
- **Lu, non exécuté** : tous les tests backend (il leur faut une base).
- Chemins backend relatifs à `backend/django_core/apps/installations/`, écran à `frontend/src/`.

## Bilan : 9 TENUE, 4 PARTIELLE, 0 NON TENUE, 0 INVÉRIFIABLE SANS L'ÉCRAN

ACHT1525 est TENUE par le code et les tests, avec une mesure à faire sur la pile (plus bas).

| Tâche | Verdict | Preuve (fichier:ligne, test) | Clause manquante |
|---|---|---|---|
| ACHT1513 | TENUE | `planning_semaine.py:277 qui_sort` et `:295 sorties_du_jour`, lues par `materiel_chantiers.py:273 _a_charger`, la grille du Planning, `synthese_chantiers.py` et `journee_terrain.py`. Tests `tests_materiel_chantiers.py:359` et `:379`. | aucune |
| ACHT1514 | TENUE | `jalon_reception.py:106 publier_jalon_statut`, `services.py:6678 chantiers_a_facturer`, migration `0148`. Tests de valeur `tests_adoc172_jalons_statut.py:252`, `:268` et le recul puis retour. « Installé » suit D-CHL5-23 modifiée par ACHT1533. | aucune |
| ACHT1515 | TENUE par la branche « sans donnée » | `journee_terrain.py:243` sert `null` ; `models_intervention.py` n'a que le départ déclaré et la fenêtre promise au client ; le contrat `ma_tournee_journee.json` le dit ; `MaJourneePage.jsx` omet la ligne. | aucune ; mais le cas « heure planifiée servie » n'existe pas : cocher veut dire « constaté absent », pas « heure livrée » |
| ACHT1516 | **PARTIELLE** | Tenu dans Ma journée : `journee_terrain.py::contact_site` passe par `peut_contacter`, l'ancienne clé est vidée ; test `tests_journee_terrain.py:127`. | Critère de fin « aucun numéro au technicien » : voir constat 3 |
| ACHT1517 | **PARTIELLE** | Tenu avec donnée : `journee_terrain.py::calculer_arrets` ; tests `tests_journee_terrain.py:254` et `:277`, `FinDeJournee.test.jsx:514`. | « sans donnée, `null` et la ligne est omise » : voir constat 5 |
| ACHT1518 | TENUE | `views/intervention_liens.py:109 JourChantierMixin.retrieve` par `jour_sur_total` ; affiché par `InterventionFieldExecution.jsx` et `FinDeJournee.jsx`. Test `tests_journee_terrain.py:415` ({n: 2, total: 3}, égal à Ma journée). | aucune |
| ACHT1519 | **PARTIELLE** | Tenu : `fin_de_pose`, `_etapes` (test `tests_suivi_client.py:263`), fenêtre d'arrivée vidée (`:238`), `technicien_nom` de la racine (`:392`). | « ni identifiant » et rien d'annoncé dans le passé : voir constats 1 et 2 |
| ACHT1520 | TENUE | `suivi_client.py:146 garanties`, `:178 nouvelles` ; `SuiviClient.jsx` omet les deux blocs vides. Tests `tests_suivi_client.py:153` et `:164`, `SuiviClient.test.jsx`. | aucune |
| ACHT1521 | TENUE | `terrain/etatJournee.js:31`, règle lue par Ma journée, Sur le toit et Fin de journée ; journée finie : « Voir le bilan du jour », aucun geste de travail. Tests `MaJourneePage.test.jsx`, `InterventionFieldExecution.materiel.test.jsx`. | aucune |
| ACHT1522 | TENUE | `InstallationsPage.jsx:112 poseKey` et la colonne « Pose prévue » de `views/ListView.jsx` lisent toutes deux `datePoseDe`. Test `InstallationsPage.cht28.test.jsx` (24, pas 10). | aucune |
| ACHT1525 | TENUE, mesure à l'écran à faire | `coque/EnteteModule.jsx`, `contexteCoque.js::useBadgeMateriel` (une source), `CoqueChantiers.jsx`. Test `RailChantiers.test.jsx`. | aucune dans le code |
| ACHT1527 | **PARTIELLE** | Tenu : `charge[]` en jours, conflits et remèdes nommés par `nom_personne` ; tests `tests_planning_semaine.py:297`, `PlanificationPage.test.jsx`. | « la légende couvre chaque état affiché » : voir constat 4 |
| ACHT1528 | TENUE | `views/commissioning.py:404 RetirerReserveView`, `selectors_recette.py::filtre_reserves_ouvertes`. Tests `tests_argent_chantier.py` : marque jamais efface, journal, motif, 403 technicien et commercial, 409 après signature puis Directeur seul (`:593`), 404 ailleurs ; `tests_reserve_retiree.py`. | aucune |

## Constats de correction

### 1. ACHT1519 : l'identifiant du technicien sort encore sur la page du client
- `suivi_client.py:289` sert `equipe.chef_prenom` par `_prenom` (`:67`), qui ne refuse que « @ ». La racine `technicien_nom` passe par `nom_public` (`:73`), plus stricte.
- Exécuté avec `first_name = username = 'hamza.connexion'` : `_prenom` rend `'hamza.connexion'`, `nom_public` rend `None`.
- Rendu réel de `SuiviClient.jsx` avec cette valeur : « L'équipe de hamza.connexion s'occupe de votre pose. »
- Le test `test_technicien_nomme_au_client_jamais_un_compte` (`tests_suivi_client.py:392`) joue exactement ce compte mais n'affirme que `technicien_nom`.
- Même faiblesse par lecture pour le conseiller : `entete_chantier.py::_conseiller` sert `first_name` tel quel.
- Correction attendue : `chef_prenom` par `nom_public`, et l'assertion sur tout le corps public.

### 2. ACHT1519 : une pose datée d'hier est annoncée au futur
- Le serveur sert `pose.a_venir = false` et `date_debut` = hier (le test `:238` l'affirme). `SuiviClient.jsx` ne lit jamais `pose.a_venir` (seule occurrence du mot dans le composant : l'état d'une puce, ligne 141).
- Rendu réel le 24/12/2026 pour une pose du 23, étape 3 : « Votre pose est prévue mercredi 23 décembre » (`SuiviClient.jsx:323`).
- La ligne d'heure d'arrivée est bien omise ; c'est le titre qui reste. Aucun test d'écran ne couvre une date passée.

### 3. ACHT1516 : le numéro d'un client opposé reste lisible hors de Ma journée
- `serializers.py:343 InterventionSerializer.contact_site_telephone` sert le numéro brut, sans `peut_contacter`, en liste et en détail ; `JourChantierMixin.retrieve` ne le masque pas.
- `/interventions` est ouverte au rôle terrain (`module.config.jsx:142`, droit `installation_voir`) et rend `TrajetPanel` (`InterventionsPage.jsx:397`), qui affiche ce numéro en lien d'appel et en vCard (`InterventionFieldExecution.jsx`, bloc « Accès au site »).
- L'emplacement écrit de la tâche ne vise que Ma journée ; c'est son critère de fin qui n'est pas atteint. Établi par lecture, non rejoué avec un compte Technicien.

### 4. ACHT1527 : la légende ne couvre pas le conflit
- `planning_semaine.py:37 LEGENDE` a quatre entrées : confirmé, à confirmer, proposé, indisponible.
- La grille affiche aussi le conflit (cadre `--ch-refus`, `66-planning.css:111` et `:172`). L'ancienne légende de repli de `PlanificationPage.jsx` l'expliquait (« Bordure orange et ⚠ : deux chantiers le même jour ») ; dès que la légende est servie, cette ligne disparaît.
- Atténuation : la carte en conflit porte aussi une alerte en toutes lettres.

### 5. ACHT1517 : sans donnée, les lignes ne sont pas omises
- Sans série relevée, `panneaux_poses` est `null` mais l'écran écrit « à renseigner, panneaux posés » (`FinDeJournee.jsx::Chiffre`).
- Sans photo, le serveur sert `chantier_nettoye = false`, pas `null`, et l'écran propose « Chantier nettoyé : prendre la photo ».
- Ce comportement est voulu et testé, et aucun chiffre n'est inventé. Je n'ai trouvé aucune décision dans `DECISIONS-2312.md` qui remplace la clause : soit l'écrire, soit appliquer la tâche.

## À mesurer sur la pile
- **ACHT1525** : position x du champ de recherche à 1440 px sur les quatre écrans, surtout le Planning (« Autres vues » dans la réserve d'en-tête). Calculée à 699 px depuis `61-coque.css`, si la réserve reste sous 168 px.

## Non couvert
- Tests backend non exécutés ; aucun rejeu en direct (« Preuve en direct » des tâches) ; aucun rendu sur téléphone.

## OPTIONNEL (hors verdict)
- Tests placés ailleurs que dans le fichier cité par le plan : ACHT1514 (`tests_adoc172_jalons_statut.py`), ACHT1518 (`tests_journee_terrain.py`), ACHT1528 (`tests_reserve_retiree.py`, `tests_argent_chantier.py`).
- ACHT1513 : le cas « jour 4 sur 4 » du plan n'est pas joué, le test couvre le jour 1 sur 1.
- ACHT1528 : `selectors.py::reserve_resume` (pont qualité) ne dit pas qu'une réserve est retirée.
- `ma_tournee_journee.json` : la description garde la phrase « `panneaux_poses` `null` (aucun compteur de pose par jour n'existe) », contredite plus loin par ACHT1517.
