# Reprise serveur-niveau15 (ACAL2065) — branche cloud/serveur-niveau15, tête 3e83a6a3c1

**Aucune migration.** B2 garde la trace du retour EN BASE dans le chatter du devis
(DevisActivity : old_value = ancien niveau, écrit dans la même transaction que la
montée) ; aucune table ajoutée. Le JSON de sauvegarde reste une copie en plus, jamais écrasée.

| Point | État | Commit | Rouge (avant) | Vert (après) | Mutants |
|---|---|---|---|---|---|
| B1 valeurs rendues, 3 sorties | fait (+ correction demandée de test_drapeaux_regles_seuls_comptes_a_part, dite dans le commit) | 96f5f66c0a | Ran 30 FAILED (failures=5) | Ran 44 OK (3 modules dry-run) | 3 mutants rouges |
| F3 chatter sans code interne | fait | 20ad860719 | Ran 1 FAILED (failures=4) | Ran 31 OK (module) | — (le rouge est l'ancien texte) |
| B2 trace en base, retour à blanc par défaut | fait, sans migration | dedfdc0111 | Ran 34 FAILED (failures=3, errors=12) | Ran 34 OK | sans filtre d'origine : rouge ; sans filtre société de la ligne : rouge ; retour à blanc qui écrit : rouge ; entrée de fichier écrasée : rouge |
| F1 --ids obligatoire, refus nommé | fait | 63a7883f4b | Ran 37 FAILED (failures=4) | Ran 51 OK (3 modules dry-run) | sans --ids obligatoire : rouge (failures=1) ; sans contrôle de la liste : rouge (errors=2) |
| F6 référence dans la liste à l'écran | fait | 7e67464722 | Ran 37 FAILED (failures=6) | Ran 51 OK | le rouge est l'ancien en-tête sans référence |
| T statut changé entre tri et verrou | fait (test seul : le code le gérait déjà) | 3e83a6a3c1 | mutant sans `statut__in=statuts` sous verrou : Ran 1 FAILED (failures=1), le devis accepté montait | Ran 1 OK | voir colonne rouge |
| B3 | rien à faire | — | — | — | — |

Rejeu final : `apps.ventes.tests.test_acal_dryrun_niveau_15_seul apps.ventes.tests.test_acal_dryrun_inclinaison_20
apps.ventes.tests.test_acal_dryrun_pdf_lot10 apps.parametres.tests_pvgis_profils` → **Ran 104 tests in 8.071s — OK**.
flake8 (--extend-ignore=E501) et py_compile sur les 3 fichiers touchés : OK.

Tests adaptés (pas affaiblis) : les appels d'écriture passent `--ids` ;
`test_autre_societe_jamais_touchee` attend maintenant le refus nommé ;
`test_liste_sans_montant_ni_reference` → `test_liste_sans_montant_avec_reference`
(sur instruction F6 : référence exigée, société et nom de client interdits, contrôle
des nombres inchangé hors des deux lignes `--ids`, elles-mêmes fixées mot pour mot).

## Séquence exacte en production (options telles que le code les accepte)

`<N>` = identifiant de la société ; `<ids>` = identifiants internes séparés par des
virgules, sans espace ; `<fichier.json>` = chemin de la sauvegarde.

1. **À blanc** (rien n'est écrit, transaction en lecture seule) :
   `python manage.py acal_dryrun_niveau_15_seul --company <N>`
   (facultatif : `--detail`, `--limit K`, `--statuts envoye,expire`, `--ids <ids>` ; `--reseau` autorise PVGIS en ligne).
   La LISTE donne par devis : identifiant, référence, statut, ancien niveau, noms des figures qui changent.
   Juste avant le verdict : `pour monter toute la LISTE relue : --appliquer --ids <ids>` et
   `pour ne monter que les devis qui changent : --appliquer --ids <ids>`.
2. **Liste relue** : le fondateur relit la LISTE à l'écran et retient `<ids>`.
3. **Écriture** :
   `python manage.py acal_dryrun_niveau_15_seul --company <N> --appliquer --ids <ids> --sauvegarde <fichier.json> --confirmer-production`
   (`--confirmer-production` exigé seulement si l'environnement est de production.)
   Si un devis de la liste a changé depuis (statut, niveau, signature, autre société) : tout est refusé,
   chaque devis est nommé avec sa raison, rien n'est écrit ; relancer l'étape 1.
   `--dry-run` avec `--appliquer` : refusé.
4. **Vérification** : relancer l'étape 1 avec `--ids <ids>` (les devis montés sortent de la liste,
   comptés « déjà au niveau 15 ou plus ») ; relancer l'étape 3 telle quelle : chaque devis dit
   « déjà monté au niveau 15 par cette commande, rien à faire », `devis montés au niveau 15 : 0`.
   En cas de `devis en échec`, relancer exactement la même commande de l'étape 3.
5. **Retour arrière à blanc** (par défaut, rien n'est écrit) :
   `python manage.py acal_dryrun_niveau_15_seul --company <N> --retour-arriere --ids <ids> --sauvegarde <fichier.json>`
   (`--ids` et `--sauvegarde` facultatifs à blanc ; le fichier n'est qu'une copie contrôlée, l'ancien niveau est relu en base.)
   Fin de sortie : `pour écrire ce retour : --retour-arriere --appliquer --ids <ids>`.
6. **Retour arrière réel** :
   `python manage.py acal_dryrun_niveau_15_seul --company <N> --retour-arriere --appliquer --ids <ids> --sauvegarde <fichier.json> --confirmer-production`
   (`--ids` obligatoire ; `--sauvegarde` facultatif ; refus par devis : changé depuis la montée, signé, statut autre qu'envoyé/expiré, désaccord fichier/base.)

## Non vérifié
- Rien n'a été lancé contre une vraie base ni la production ; séquence déduite du code et des tests.
- Étape 4 « relancer l'étape 1 avec --ids » : suit la logique du code (niveau ≥ 15 = hors tâche), pas de test dédié.
- Suites voisines, lint-imports et build front non lancés (CI).
- Pendant la première exécution rouge de F1, le proxy a signalé une tentative de connexion vers l'hôte PVGIS
  (refusée) ; non reproduite au rejeu final, origine non recherchée.
