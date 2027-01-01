# Paramètres, lots 1 et 2 : rapport (01/01/2027)

> Lots 3 à 7 : `l5-pp-parametres-lots3-7.md`.

Branche `l5-pp/parametres-lot1`, partie de `origin/main` 0bf8ae99. 16 tâches faites sur 16 ; TP-14 garde une retouche hors lot. Aucune PR, aucune migration.

| tâche | commit | test (rouge vu avant le correctif, sauf mention) |
|---|---|---|
| TP-01 Mon compte pour tous | 2d246518, c4336b43, 9e9b986e | `MonCompte.test.jsx`, `Header.test.jsx` |
| TP-02 téléphone : contenu d'abord | e34d76a2, 9e9b986e | `SettingsSidebar.mobile.test.jsx` ; Chromium 390×844 : 1er champ à 696 px |
| TP-03 menu sans refus | 22ee0622 | `Header.test.jsx` (règle lue dans les routes) |
| TP-04 champs vides | 8aec9cc2 | `SecuriteCompteSection.test.jsx` |
| TP-05 appareils en clair | de7bfdc3 | `lireAppareil.test.js` |
| TP-06 niveaux de relance au journal | f5c2f758 | `test_recouvrement.TestJournalNiveauxRelance` |
| TP-07 toute écriture tracée | 395e4911 | `tests_journal_reglages` (4 mutants rouges) ; 7 trous trouvés et tracés |
| TP-08 avertir à la fermeture | d667d6d0, 28f24b47 | `fermeture.test.jsx` |
| TP-09 Messages : échec dit | d73b5420 | `ParametresEntreprise.echecLecture.test.jsx` |
| TP-10 lectures ratées dites | 89d49b6c | même fichier |
| TP-11 vide seulement après lecture | eaed1f0a | tests Référentiels, Réalisations, Statuts, Alertes KPI |
| TP-12 lien vers la TVA | dda21595 | `ParametresEntreprise.tvaDefaut.test.jsx` |
| TP-13 aperçus sans accolades | b2b755a0, 9e9b986e | `MessagesSection.apercu.test.jsx` + contrat `messages_variables.json` (test serveur : pas vu rouge) |
| TP-14 palier de licence (ERR125) | 6d2740d0 | `CodeDuPalierAfficheTests` (les deux vues) |
| TP-15 cadences lisibles | 1f4de49c | `CadenceRelanceEditor.largeur.test.jsx` ; Chromium 1440 : 0 coupe |
| TP-16 403 sans le droit | 48151e54 | `DroitRetireGestesReelsTests` ; 2 routes étaient ouvertes (import de configuration, purge du journal), fermées |

**Lancé.** Écrans (Paramètres, en-tête, routeur) : 820 tests verts ; eslint 0 erreur ; build vert sur la branche complète. Serveur (`parametres`, `adminops`, `facturation`, `test_recouvrement`) : 1884 tests, 14 en échec ; les mêmes 14 échouent sur `main` dans ce montage (base sans migrations, MinIO absent). `lint-imports` 23 tenus ; gardes `backend-lint-fast` et forme du code vertes.

**À faire à l'assemblage (gardes `stage-names` rouges, laissées exprès)** : régénérer `python scripts/assistant_carte_erp.py`, mettre CODEMAP à jour (route `/mon-compte`) puis `codemap_fingerprint.py --write` ; 11 fichiers de test neufs à citer avec « Nouveau fichier car : » sur les tâches cochées du plan.
Deux autres gardes rouges ici tiennent à la machine : `test_nightly_qa_scripts` (pwsh absent), `test_ci_guards` (node:test interrompu, même échec sur `main` ici).

**À faire ailleurs** : `authentication/views_console.py` `_plan_et_sieges` : sortir `plan_code_for_company` du `try/except Exception`, qui cache la panne. Le vrai palier s'affiche déjà.

**Non lancé** : base avec toutes les migrations, tests avec MinIO, CI, vrai navigateur sur les échecs de lecture, la TVA et les aperçus.

**Vu hors lot** : plusieurs vues écrivent le réglage puis le journal sans transaction commune ; étapes de cadence posées toutes seules non tracées ; règle d'automatisation importée tracée en partie ; longues valeurs coupées dans le journal ; l'aperçu montre « M. » quand l'envoi laisse la civilité vide (lu dans le code) ; titre d'en-tête coupé à 390 px.
PP-03 : pas d'accolades chez le client avec les textes livrés ou enregistrés à l'écran (lu dans le code, aucun envoi réel) ; une accolade seule non fermée passe encore.

**Choix pris, à corriger au besoin** : confirmation du nouveau mot de passe gardée (absente de la maquette) ; « Mon compte » est une entrée du menu de l'avatar (un clic de plus que la cible).
**Question fondateur** : refuser à l'enregistrement un message avec une accolade seule ? Conseil : oui.
