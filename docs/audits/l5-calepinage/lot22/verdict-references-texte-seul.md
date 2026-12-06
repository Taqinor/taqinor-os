# Lot 22 : vérification « texte seul » des fichiers de référence (lane `lot22/refus-references`)

Vérificateur en lecture seule, 06/12/2026. Pli : `1ad4298f3 Fold lot22/refus-references` (parents `3fd581209` et `4f06bbe35`).
Commits vérifiés : c0dd717e3, 7534dab19, bc98576d2, d8915f07f, 4f06bbe35. HEAD au moment de la vérification : `1dd2ad9cc`.
La règle appliquée est la décision du fondateur du 06/12/2026 : un fichier de référence ne change que si SEUL un texte y change, et seulement si un vérificateur confirme qu'aucun chiffre n'y bouge.

## Verdict : **TEXTE SEUL CONFIRMÉ**

Sur les 4 fichiers de référence touchés, seules 7 chaînes changent. Aucune clé, aucune structure, aucun nombre ni aucun booléen ne bouge, et aucun chiffre ne disparaît d'une phrase. Chaque nouvelle chaîne est, caractère pour caractère, celle que le code produit aujourd'hui.
Quelques écarts restent hors des fichiers de référence. Ils ne bloquent pas ce verdict (voir « Écarts hors référence »).

## Preuve 1 : parcours JSON avant / après

Les scripts sont dans le dossier temporaire et non dans le dépôt : `cmpjson.py` pour le parcours, `emetteurs.py` pour la comparaison au code. Méthode :
- chaque fichier est chargé à `<sha>^` puis à `<sha>`, et les deux arbres sont parcourus ensemble ;
- le script contrôle l'ordre des clés, la longueur des listes et le type de chaque valeur ;
- il compare chaque valeur qui n'est pas du texte avec `==` et `repr` ;
- pour chaque chaîne changée, il compare les nombres trouvés dans l'ancienne et dans la nouvelle phrase (`\d+([.,]\d+)?`), ainsi que les codes de tâche (`[A-Z]{2,}\d+`).

Pour reproduire : `PYTHONIOENCODING=utf-8 python cmpjson.py <dépôt>`.

| Fichier | Commit | Valeurs non textuelles comparées | Écarts de structure | Écarts de valeurs non textuelles | Chaînes changées | Chiffres perdus | Fichier identique à HEAD |
|---|---|---|---|---|---|---|---|
| `tests/golden_simulation/cascade_pluriannuelle_casablanca.json` | c0dd717e3 | 323 | 0 | 0 | 1 | aucun | oui |
| `contract_samples/calepinage_simulation.json` | 7534dab19 | 1797 | 0 | 0 | 3 | aucun | oui |
| `contract_samples/calepinage_releve.json` | d8915f07f | 86 | 0 | 0 | 1 | aucun | oui |
| `contract_samples/calepinage_evaluation_electrique.json` | 4f06bbe35 | 124 | 0 | 0 | 2 | aucun (le « 2 » reste « 2 ») | oui |

Deux commits ne touchent aucun fichier de référence : bc98576d2, et la partie « blocs » de 4f06bbe35 (`git show --name-status`).
Le commit de fusion ne touche que les fichiers de la lane : `diff` entre `git diff 1ad4298f3^1 1ad4298f3 --name-only` et l'union des 5 commits, résultat « merge files == lane files ».
Aucun des 4 fichiers n'a changé depuis : `git diff --stat 4f06bbe35 HEAD -- <4 fichiers>` ne renvoie rien.

Codes de tâche : aucune des 7 chaînes de référence n'en portait. Le « CAL153 » retiré par 4f06bbe35 l'a été dans `services/etapes/batterie.py::MOTIF_SANS_CAPACITE` : c'est un code de tâche, pas un chiffre, et aucun fichier de référence ne le portait.

## Preuve 2 : chaque nouvelle chaîne est celle que le code produit

Script `emetteurs.py`, exécuté hors Django (module pur, ou constante lue dans le code source sans l'exécuter).

| Chemin JSON | Code qui produit la phrase | Résultat |
|---|---|---|
| cascade…`/attendu/cascade/etapes[11]/motif_omission_non_compare` | `services/thermique.py::perte_thermique({}, [])`, sans `etapes/thermique.py::PHRASE_FORFAIT`, puis `etapes/__init__.py::etape_omise(champ='fiche_module.temp_coeff_pmax_pct_c')` (champ donné par `etapes/thermique.py::_champ_manquant`) | ÉGAL |
| simulation `/exemple`, `/exemple_borne_haute`, `/exemple_profil_publie` …`/pointe/motif_absence` | `services/batterie.py` l.1833-1836 (`StrategieInvalide`, champ `seuil_effacement_kw`), puis `etapes/champs_nommes.py::avec_champ(…, 'batterie.seuil_effacement_kw')` | ÉGAL ×3 |
| relevé `/appliquer_cote/refus_jeton_manquant_400/base_empreinte` | `services/layout.py::MESSAGE_JETON_MANQUANT` (repris par `services/releve.py` l.578) et `views/schemas_calepinages.py::JETON_MANQUANT` | ÉGAL (les deux) |
| électrique `/exemple_a_completer/publication/motifs[1]/libelle` | `services/electrique.py::_motifs_de_la_norme` (phrase de repli) | ÉGAL |
| électrique `/exemple_a_completer/publication/phrase` | `services/synthese_publication.py` l.51 (« Aucun motif bloquant ; %s %s à compléter : %s ») avec ce libellé | ÉGAL |

Dans le corps du refus du jeton, la clé reste `base_empreinte`. Pour la norme, `code: NORME_NON_APPLICABLE` et `statut: omis` ne changent pas.

## Preuve 3 : relecture du diff de code

Aucune condition, aucune clé de corps de réponse, aucun `champ=`, aucun statut HTTP et aucun nombre ne change. Ce qui change :
- **`thermique.py`, `electrique.py`, `performance.py`, `etapes/{batterie,hors_reseau,autoconsommation}.py`** : seules les phrases changent. Le `{heures}` de `MOTIF_TEMPERATURE` et le « 25 °C » restent.
- **`chaine_pertes.py`** : seules les phrases changent. Les `champ=CLE_REGLAGE_*` restent. Les noms viennent de `parametres_cles.registre` et de `parametres_cles.libelles_de_cle`, des lectures pures qui ne créent pas de cycle d'import.
  - Le pré-contrôle `manquants_simulation.py::motif_mode_meteo_du_refus` (l.49) cherche « n'est pas choisi ». Ce mot est toujours dans la nouvelle phrase.
- **`layout.py`** : la nouvelle constante `MESSAGE_ZONE_MANQUANTE` est ajoutée. `champ='zone_id'` ne change pas.
- **`etapes/*::_omission`** : la fonction appelle désormais `avec_champ`, et le suffixe passe de « Champ manquant : « clé » » à « À renseigner : nom », ou à rien si le champ n'a pas de nom à l'écran.
  - Personne ne relit ce suffixe dans le motif d'un bloc. `grep "Champ manquant"` dans `frontend/src` et `apps/web/src` ne renvoie aucun résultat.
  - Côté serveur, ceux qui lisent ce suffixe (`a_renseigner.py`, `plan_par_defaut.py::_champ_de_fiche`, `rapport/champs_lisibles.py`) lisent le `motif_omission` des étapes de cascade, construit par `etape_omise`, qui ne change pas.
  - `performance.py::motif_pr_corrige_temperature` n'a aucun lecteur en dehors de `performance.py` (grep).
- **Tests** : aucune garde n'est retirée, chaque `assertIn(clé)` devient `assertIn(nom)` plus `assertNotIn(clé)`.
  - Le passage de `assertNotIn('OMIS')` à `assertNotRegex(r'(?i)\bomise?s?\b')` durcit la garde sur ce qu'elle vise : elle attrape maintenant aussi « omis », « est omise », « Omis : ».
  - Ce n'est pas un sur-ensemble strict : « OMISSION » en majuscules ou « STATUT_OMIS » passaient l'ancienne garde et passent la nouvelle. C'est un cas hypothétique, rangé dans les remarques optionnelles.
- **Fusion** : le changement de `test_acal_batterie_declaration.py` dans le pli est exactement celui de la lane (3 lignes). Le reste de l'écart entre `4f06bbe35` et `1ad4298f3` vient de l'autre parent.

## Preuve 4 : ce qui tourne sur l'hôte

- `python -m unittest -v apps.calepinage.tests.test_lot22_champs_nommes` : 4 tests, OK.
- `check_api_shapes.py` : OK, « 361 endpoint(s)… 0 dette(s) », exit 0.
- `check_tests_source_regex.py` : OK, l'allowlist n'a reçu aucun nouveau test.
- `check_forme_code.py --base origin/main` (base db4114126) : ÉCHEC, 8 constats C20, tous fichiers confondus :
  - FICHIER_MUR `apps/web/src/scripts/roof-tool-pro11.ts` (+7) ;
  - FICHIER_MUR `calepinage/services/chaine_pertes.py` (+4) : le commit bc98576d2 ajoute à lui seul 18 lignes physiques et en retire 7 (un import et 3 constantes `NOM_*`), il y contribue donc probablement. La part exacte n'a pas été mesurée ;
  - FICHIER_MUR `calepinage/services/electrique.py` (+1) : pas la lane, qui remplace 1 ligne par 1 ligne (`--numstat 1 1`) ;
  - FICHIER_MUR `ventes/quote_engine/builder.py` (+11) ;
  - FICHIER_MUR `ventes/quote_engine/generate_devis_premium.py` (+4) ;
  - FICHIER_MUR `ventes/tests/test_regles_calcul_nouveaux_rendus.py` (+41) ;
  - FONCTION_MUR `builder.py::build_quote_data` (+5) ;
  - FONCTION_MUR `generate_devis_premium.py::apply_quote_data` (+2).
- Non lancé, faute de Django et de `rest_framework` sur l'hôte : `test_lot22_motifs_de_blocs`, `test_lot22_jeton_manquant`, `test_calx163`, `test_calx179_pr`, `test_calx153`, `test_calx178`, `test_calx189` (ils s'arrêtent à l'import avec `ModuleNotFoundError: rest_framework`), ainsi que tous les tests Django modifiés.

## Preuve 5 : `calepinage_pertes_cascade.json`, ll.110 et 191

La lane a raison, ce texte n'est produit par aucun code. `grep "taux d'indisponibilit\|Aucun taux d"` sur les `.py` de `backend/django_core` ne trouve rien dans calepinage. `services/etapes/indisponibilite.py` l.91 dit « Aucune fenêtre d'arrêt saisie pour cette installation… ».
Le fichier n'est pas touché, ce qui est correct. Le défaut était là avant la lane : un fichier de référence porte une phrase qu'aucun code ne produit. Il est à traiter ailleurs.

## Écarts hors référence (non bloquants pour le verdict, pas des chiffres)

`services/etapes/champs_nommes.py::_NOMS` : deux noms ne sont pas l'intitulé d'un champ à l'écran, contrairement à ce que dit la lane.
- `rendement_ar_pct` → « Rendement aller-retour » : aucun champ de l'écran ne porte ce nom. `grep -i "aller-retour"` dans `frontend/src` ne trouve que des commentaires techniques, et `rendement_ar_pct` n'apparaît pas dans `frontend/src`. Le nom est servi quand le motif vient de `etapes/batterie.py` l.558.
- `capacite_utile_kwh` → « Capacité utile » : dans `PanneauBatterie.jsx` l.324, c'est une valeur affichée (`<Stat>`), pas un champ à remplir. Le champ de la fiche s'appelle « Capacité utilisable (kWh) » (`pages/stock/ProduitForm.jsx` l.1881). Le motif est servi depuis `etapes/batterie.py` l.550.
- `tou_heures` → « Tranche de chaque heure » vient de `pages/parametres/TarificationSection.jsx::LIBELLES_CHAMPS` (l.558), la table des messages d'erreur de cet écran, et non d'une `<label>`. Ce choix est acceptable.

Les autres noms se retrouvent tels quels dans `features/calepinage` (`PanneauBatterie.jsx`, `PanneauBatterie.helpers.js`, `Raccordement.helpers.js`, `SecoursBatterie.jsx`, `FenetresBatterie.jsx`) ou dans `ProduitForm.jsx` (vérifié par grep, un nom à la fois). « Seuil d'effacement », le seul de ces noms présent dans un fichier de référence, correspond à `PanneauBatterie.helpers.js` l.18, « Seuil d'effacement (kW) ».

## Les phrases qu'un client ou un utilisateur lit : avant → après (pour le fondateur)

Aucun chiffre ne change dans ces phrases. Seuls les mots changent : les noms techniques disparaissent et le nom du champ à l'écran les remplace.

1. Étape de perte due à la chaleur (écran et rapport)
   - Avant : « La fiche du panneau ne porte pas son coefficient de puissance (« temp_coeff_pmax_pct_c ») : la perte thermique ne peut pas être calculée. »
   - Après : « La fiche du panneau ne porte pas son coefficient de puissance (« Coefficient de température Pmax ») : la perte thermique ne peut pas être calculée. »
2. Batterie classée par la pointe (écran)
   - Avant : « … aucun seuil n'est deviné. Champ manquant : « batterie.seuil_effacement_kw ». »
   - Après : « … aucun seuil n'est deviné. À renseigner : Seuil d'effacement. »
   - Même règle pour tous les blocs batterie, site isolé et autoconsommation : la phrase finit par « À renseigner : <nom du champ à l'écran>. », ou elle s'arrête si le champ n'a pas de nom à l'écran.
3. Enregistrement sans l'empreinte du document (écran)
   - Avant : « Jeton manquant : envoyez base_empreinte, l'empreinte du document ouvert. »
   - Après : « Il manque l'empreinte du document ouvert : rechargez le calepinage, puis recommencez. »
4. Zone non désignée (écran)
   - Avant : « Zone manquante : zone_id est obligatoire. »
   - Après : « Zone manquante : indiquez la zone à modifier. »
5. Pas de norme électrique (écran et verdict de publication)
   - Avant : « … sections, chutes de tension et check-list de terre sont OMISES »
   - Après : « … ne sont pas calculées »
6. Blocs non calculés (écran et rapport client, section autoconsommation)
   - Avant : « Le bloc « batterie » est omis. »
   - Après : « La batterie n'est pas calculée. »
   - De même, « Le bloc « hors_reseau » est omis » devient « Le fonctionnement hors réseau n'est pas calculé », et « Le bloc « autoconsommation » est omis » devient « L'autoconsommation n'est pas calculée ».
   - « elle se lit sur la fiche du pack (CAL153) » devient « elle se lit sur la fiche du pack ».
7. Météo non choisie (écran, refus de simulation)
   - Avant : « Renseignez « parametres.simulation.mode_meteo » avec sa source — tmy ou pluriannuel. »
   - Après : « Renseignez « Mode météo (année type ou fenêtre pluriannuelle) » avec sa source — Année type (TMY) ou Plusieurs années réelles. »
   - Même chose pour la fenêtre d'années : « Fenêtre d'années météo » au lieu de « parametres.simulation.fenetre_annees ».
8. Indicateur de performance corrigé en température (lu par un client d'API, aucun écran)
   - Le nom technique du coefficient devient « Coefficient de température Pmax ».
   - « Champ manquant : « fiche_module.… » » devient « Renseignez-le sur la fiche du module. »
   - Les noms de colonnes « gi_w_m2 » et « t_cell_c » sont retirés.
