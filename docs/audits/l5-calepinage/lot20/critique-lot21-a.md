# Critique lot 21 (a), en lecture seule. 2026-12-05

Base : `origin/dev-lot20`. Branches lues avec `git diff origin/dev-lot20...origin/<b>` et `git show origin/<b>:<fichier>`, dans `C:/dev/taqinor-os/.claude/worktrees/lot20-integration` (branche non changée, aucun commit).
Tentatives de fusion : `git merge-tree --write-tree` (aucune écriture dans l'arbre de travail).

## Constats bloquants (à résoudre AVANT ou PENDANT la fusion des trois branches)

### B1. BLOQUANT : `desequilibre-tests` et `forme-fixation` fusionnées ensemble font planter les tests D-ACAL-196
- Fichiers : `apps/web/src/scripts/roofPro11/zones.test.ts` (describe « D-ACAL-196 — le curseur … », branche `desequilibre-tests`) et `apps/web/src/scripts/roofPro11/panVerrouille.ts::memoireCurseur` (branche `forme-fixation`).
- Scénario : `forme-fixation` fait lire `el.dataset` dans `memoireCurseur` (`lire` : `delete el.dataset.valeurAffichee` ; `remettre` : `el.dataset.valeurAffichee ?? derniere`). Le nouveau test de `desequilibre-tests` passe un faux curseur `{ value: '30' }`, sans `dataset`.
- Preuve exécutée : `memoireCurseur` copié mot pour mot depuis `origin/lot21/forme-fixation`, puis appelé avec le faux curseur du test (`scratchpad/memo.mjs`) :
  `lire THROWS: TypeError Cannot convert undefined or null to object` / `remettre THROWS: TypeError Cannot read properties of undefined (reading 'valeurAffichee')`.
  Les deux `it` de ce describe sont donc rouges dès que les deux branches sont fusionnées.
- En plus, `git merge-tree origin/lot21/desequilibre-tests origin/lot21/forme-fixation` donne `CONFLICT (content): zones.test.ts`, sur la ligne d'import de `./panVerrouille` (conflit facile à résoudre).
- Correction attendue : le faux curseur du test porte `dataset: {}` et `ownerDocument`, comme celui du test de `forme-fixation`.

### B2. BLOQUANT : `desequilibre-tests` et `onduleur-repris`, conflit sur l'exemple du contrat, et aucun des deux côtés n'est juste
- Fichier : `backend/django_core/apps/calepinage/contract_samples/calepinage_raccordement.json`, `exemple_vide.verdicts[desequilibre_phases].detail`.
- `git merge-tree origin/lot21/desequilibre-tests origin/lot21/onduleur-repris` donne `CONFLICT (content)` sur cette ligne. `raccordement.py` et `test_calx243_equilibrage_phases.py` fusionnent sans conflit.
- Côté `desequilibre-tests` : la phrase « le déséquilibre est publié » (fausse quand les phases ne sont pas saisies, ce que corrige `onduleur-repris`).
- Côté `onduleur-repris` : la bonne phrase, mais avec « Seuil de déséquilibre entre **chaînes** ».
- Après fusion, le producteur `MOTIF_SANS_SEUIL_ET_SANS_PHASES` est construit avec `_reglage_nom('seuil_desequilibre_pct')`. Or `desequilibre-tests` renomme ce réglage en « … entre phases » (`parametres_cles.py`, diff lu). Si l'intégrateur reprend la ligne de `onduleur-repris` telle quelle, `test_sans_seuil_ni_phases_le_verdict_ne_dit_pas_publie` et `ContratCalx205Test` (égalité stricte producteur = exemple) échouent.
- Résolution exacte : prendre le texte de `onduleur-repris` avec « entre phases ».

## À CORRIGER

### C1. `desequilibre-tests`, test affaibli (G) : D-ACAL-196
- `zones.test.ts` : l'ancien test vérifiait dans le VRAI `onTilt` (`roof-tool-pro11.ts`) que `penteRefusee(` est appelé avant `pinned.add('tilt')` et `sel = {`. Le nouveau test recompose lui-même `memoireCurseur` et `refuserGestePente` dans un assistant `geste` qu'il définit.
- Si `onTilt` cesse d'appeler `penteRefusee`, plus aucun test n'échoue. `git grep penteRefusee|onTilt|memoTilt` sur la branche ne trouve aucun autre test de ce câblage.
- La branche `forme-fixation` garde l'ancien test. Après fusion, garder les deux tests.

### C2. `onduleur-repris`, phrase en partie fausse avec deux options : `services/devis_apercu.py::_ecarts`
- Scénario : onduleur repris X. L'option « Sans batterie » porte X, l'option « Avec batterie » porte un hybride Y (bascule D-ACAL-159).
- `autres` = [Avec], d'où la phrase « L'onduleur repris de l'original « X » n'est pas celui que le devis portera (« Y ») : … le devis portera un autre onduleur. » Or une des deux options du devis porte bien X.
- La phrase ne nomme pas l'option concernée (`LIBELLE_OPTION` est disponible). Le jumeau `MESSAGE_ECART` a la même forme, le défaut est donc hérité, mais la tâche demandait une phrase vraie dans chaque cas.
- Cas voisin : une option sans onduleur donne `porte = 'aucun'`, et la phrase dit pourtant « portera un autre onduleur ».
- Ce message n'est vu que par le vendeur (aperçu), aucun chiffre n'est touché. Le choix de l'onduleur ne change pas : le diff ne touche que `_ecarts`.

## Vérifié correct (ok)

- **A. `diodes._affiner_chaine` / `appliquer`** (onduleur-repris) : ok.
  - La règle reprend exactement `mismatch_ombrage._mesurer_chaine` (libres + série ; `modules_equipes` = `equipes_chaine` de la même mesure).
  - La hausse est bornée : `affinee = min(max(brute, courant_serie), derivation)`, et `derivation` vient de mismatch, qui compte déjà les modules équipés comme libres avant ce lot.
  - Exécuté (`scratchpad/diodes_check.py` sur la fonction de la branche, bornes recalculées indépendamment) :
    - aucun équipé : perte 3,960 % ;
    - C équipé : 1,980 % ;
    - C et D équipés : 0,000 %, avec la raison ;
    - **A (non ombré) équipé : 3,960 %**, donc équiper un module qui n'est pas ombré ne fait rien monter ;
    - module équipé sans bandes lues : 3,3000 (borné). Avant, ce cas donnait `None`, donc `derivation`, la borne haute. Ce cas ne peut donc que baisser.
  - `modules_equipes` absent ou vide : ensemble vide, comportement d'avant (test `test_aucun_equipe_inchange`).
  - Seuil absent : `mesurer_les_chaines` omet l'étape avant tout calcul.
  - Le test `test_partiellement_equipee…` est un cas chiffré indépendant (0,2/10,1), recalculé à la main et exécuté.
  - Non couvert : un drapeau `optimiseur: true` sans optimiseur au devis. La règle vient d'ACAL733 (`_modules_equipes`), elle existe déjà et mismatch l'applique déjà ; ce lot ne l'élargit pas.
- **B. `_verdict_desequilibre`** : les trois cas sont cohérents sur chaque branche prise seule.
  - `exemple` et `exemple_limite_saisie` : phases 3 et 11,4 %, la phrase « publié » est vraie.
  - `exemple_vide` : phases null, nouvelle phrase.
  - Avec seuil : inchangé.
  - `motif` n'est jamais vide quand `desequilibre` vaut None (`repartition_des_phases`, lignes 896-918), donc pas d'erreur sur `.rstrip`.
  - Le front affiche `detail` tel quel (`Raccordement.jsx:438`).
- **C. `pompage._enregistrer_dernier`** : ok.
  - Le refus sort sans rien écrire (`return` dans `except`).
  - Le motif du Directeur sort mot pour mot : il vient de `detail['pompage']` (liste), non plus de l'itération des chaînes `detail`/`passe_outre`.
  - Grep des lecteurs de `refus.detail` dans `apps/calepinage/views/` : seul `sorties.py:196`, qui transmet le dict sans l'itérer. Pas de jumeau fautif.
- **D.** Le produit supprimé ou d'une autre société est géré : `get_produit_scoped` fait un `.filter().first()` et rend None, d'où « produit inconnu ». Le mot est identique à ses jumeaux `devis.py:1170` et `devis_retenu.py:239`. Pas de doublon avec la désignation, puisque `pop` est fait avant la boucle.
- **E. `forme-fixation`** :
  - `removeFreePanels` refuse de vider le pan et ignore les rangs invalides (test PV30).
  - `retirerPanneauxPoses` produit une seule photo `recordFreeHistory`, jetée par `dropFreeHistory` (libre et atelier) quand rien ne change : même schéma que `freeRemoveAt`.
  - En pose libre, `perModule` suit `freeState.panels` (`pointsPosesDuPan`), donc `posesLibres[i]` est défini. L'identité est vérifiée par le centre, et le retrait est refusé en entier si un seul module a bougé (test).
  - `poserValeurCurseur` est branché dans `optimizer.ts::syncTiltControl`.
- **F.** `brouillonEcritParCePoste` : la clé utilisateur est extraite comme dans `construireCle`, et la clé `calepinage_brouillon_poste:` n'est touchée ni par `purgerBrouillonsOrphelins` ni par `estBrouillon` (préfixes avec `:`). `dupliquer` passe bien `suppressErrorToast`. `RetourRemise` lit `numero` et `deja_remise`, conformes à `versions_document.py` et au contrat `remise`.

## Non couvert
- Aucun test exécuté dans Django : pas de pytest ni de venv local, la suite tourne dans Docker.
- Je n'ai pas vérifié que `registreAtelier.modules(pan)[i]` suit l'ordre des modules posés en pose libre (étiquettes « nº »).
- Je n'ai pas vérifié l'effet de la hausse de production des diodes sur un devis déjà envoyé ou signé : quel rendu est figé ?
- Frontend : je n'ai pas exécuté les tests vitest.

## OPTIONNEL
- Après fusion B2, la branche `else` (motif ≠ `MOTIF_SANS_PHASES`) ajoutée par `onduleur-repris` dans `_verdict_desequilibre` devient du code mort : la branche anticipée de `desequilibre-tests` passe avant elle. Il restera deux libellés pour le même cas : garder un seul producteur.
- `pompage._enregistrer_dernier` : si un jour le refus porte un autre champ que `pompage` (par ex. `MESSAGE_ARCHIVE`, champ `calepinage`), le motif devient `''`. Aujourd'hui ce cas est inaccessible, car `get_object` refuse le POST sur un calepinage archivé (`calepinages.py:472-484`). Un repli sur toutes les listes serait plus sûr.
- `CarteChaineOmbragee.helpers::chainesTouchees` masque désormais une chaîne qui a un écart de bornes mais aucun module sous le seuil. Le filtre `ombresNonEquipes` côté front fait doublon : `modules_ombres` exclut déjà les modules équipés côté serveur (`_mesurer_chaine`).
- `PanneauDocuments.jsx` : la JSDoc « La liste des motifs… » est maintenant attachée à `retourDeRemise`. Quand `numero` vaut null, « identique à la dernière version » peut être faux pour une remise dédoublonnée sur une version plus ancienne.
- `removeCells` en pose libre ne met pas à jour `layoutNoteEl` (« Panneau retiré — N posés »), contrairement à `freeRemoveAt`.

## Verdicts
- `lot21/desequilibre-tests` : non fusionnable tel quel. B1 (faux curseur sans `dataset`, rouge dès que `forme-fixation` est fusionnée), B2 (conflit sur l'exemple du contrat, à résoudre avec « entre phases »), C1 (garder le test du câblage de `onTilt`).
- `lot21/onduleur-repris` : fusionnable sur le fond. B2 se règle au moment de la fusion. C2 est à corriger (nommer l'option).
- `lot21/forme-fixation` : fusionnable seule. Le défaut B1 apparaît à la fusion avec `desequilibre-tests` et se corrige dans le test de celle-ci.
