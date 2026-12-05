# Critique lot 21 (b) : quatre branches, lecture seule

Date : 2026-12-05. Dépôt lu : `C:/dev/taqinor-os/.claude/worktrees/lot20-integration` (branche non changée, rien de committé).
Commandes : `git fetch origin` ; `git diff <base>...origin/<branche>` dans des fichiers de travail ; `git show origin/<branche>:<fichier>` ; scripts Python (`python -I`) et Node (`node --experimental-strip-types`) sur des copies des fonctions pures, écrits dans le dossier de travail de la session.

| Branche | Base | Commits |
|---|---|---|
| `lot21/coupures-restantes` | `origin/dev-lot20` | fa5ba74c4, 36b02ce00 (7 fichiers, +112/−52) |
| `lot21/simulation-vitesse` | `origin/dev-lot20` | 47050fe0b, 2f373334a, f8f7ac543, dbf09132d (9 fichiers, +256/−3) |
| `lot21/orientation-pan` | `origin/lot21/forme-fixation` | 0f56941fc (6 fichiers, +126/−18) |
| `lot21/retraits-aretes` | `origin/lot21/forme-fixation` | 82a20e41f (2 fichiers, +54/−2) |

---

## Constats de correction

### D1 — BLOQUANT avant fusion — `edgesUi.ts::setEdgeType` + `edges.ts::fusionnerAretesSaisies` : un seul retypage sur un pan SANS retrait société pose ensuite le retrait société sur TOUTES les arêtes du pan dans le document enregistré, alors que l'atelier n'en a appliqué qu'un

- **Le changement.** La nouvelle condition `entree.retraitOrigine === 'societe' || entree.retraitM === undefined` pose la valeur de la table sur l'arête retypée même quand le pan ne porte encore aucun retrait société.
- **L'effet à l'enregistrement.** `fusionnerAretesSaisies` calcule `panSociete = some(retrait valide && retraitOrigine === 'societe')`. Dès que ce drapeau est vrai, la branche `else if (tableSociete && panSociete)` donne la valeur de la table à CHAQUE arête déduite, y compris celles qui n'ont aucune saisie. Cette fonction est appelée par `prefill.ts::serializeLayout` (l. 1065) avec `lireTableRetraits(...)`.
- **Contradiction avec la règle écrite.** Le commentaire du lot 20 dans la fusion dit : « Un pan qui ne porte AUCUN retrait société (plan rejoué, pan jamais fermé sous table) n'en reçoit pas ici ». ACAL1330, dans `roof-tool-pro11.ts::applyDevisHydration`, dit : « plan rejoué : sans retraits ajoutés ».
- **Scénario.** Un pan fermé avant la table, ou un plan rejoué. Arêtes déduites : égout, rive, faîtage, rive ; table : égout 0,4, rive 0,3, faîtage 0,2. L'utilisateur corrige l'arête 1 en « faîtage ».
  - En séance, `optimizer.ts::retraitsParArete` lit `activeArea().edges` : une seule arête porte 0,2.
  - Le document enregistré porte 0,4 / 0,2 / 0,2 / 0,3 sur les quatre arêtes.
  - Les panneaux de `geometry` ont été pavés avec un seul retrait, alors que `edges` en déclare quatre : le document se contredit.
  - À la réouverture, le premier re-pavage (n'importe quel geste) rogne l'anneau des quatre arêtes. Le nombre de panneaux peut donc baisser, et avec lui la production et le devis.
- **Preuve exécutée** (fusion et `setEdgeType` copiés tels quels, `node --experimental-strip-types`, fichier de travail `fusion.mts`) :
  ```
  ANCIEN  mémoire [[1,null]] | document [[0,"egout",null],[1,"faitage",null],[2,"faitage",null],[3,"rive",null]]
  NOUVEAU mémoire [[1,0.2]]  | document [[0,"egout",0.4],[1,"faitage",0.2],[2,"faitage",0.2],[3,"rive",0.3]]
  ```
- **Couverture par les tests.** Le test ajouté (`edgesUi.test.ts`, « 2 rives + 1 faîtage… ») appelle d'abord `poserRetraitsSurPanActif`, donc `panSociete` est déjà vrai. Le cas d'un pan sans retrait société n'est pas couvert.
- **Correction possible.** Ne poser la valeur sur une arête sans retrait que si le pan porte déjà un retrait société. Ou bien appliquer `poserRetraitsSociete` au pan entier en séance, pour que la séance et le document disent la même chose.

### A1 — À CORRIGER, BLOQUANT si lot 21 n'est pas déployé avant le 06/12/2026 00:00 (Casablanca) — `regles_calcul.py::RETRAIT_COUPURES_LE` sert aussi aux deux coupures retirées au lot 21

- **Le point.** `schema_electrique_ouvert` et `schema_ats_srm_ouvert` passent désormais par `_ouvert_hors_signature_anterieure`. Cette fonction ferme un devis signé électroniquement AVANT `RETRAIT_COUPURES_LE = datetime(2026, 12, 6, 0, 0, Africa/Casablanca)`, une date posée au lot 20 (commit 30c43b127).
  - Sur `origin/dev-lot20`, ces deux prédicats appellent encore `_ouvert_aux_nouveaux_rendus` (le diff les remplace). Avec le code du lot 20, un devis envoyé avant le 27/11 (ou le 02/12) garde donc l'ancien schéma.
  - Lot 20 n'est pas encore en production : `git grep RETRAIT_COUPURES_LE origin/main` ne rend rien.
- **Scénario.** Lot 21 est déployé après le 06/12 00:00. Un devis envoyé le 20/11 est signé électroniquement le 07/12 sous l'ancien schéma (sans ATS, « Compteur ONEE », ancien dessin). Après le déploiement, `signed_at >= RETRAIT_COUPURES_LE` le rouvre. Son PDF et sa page client montrent alors l'ATS, « Compteur SRM » et le schéma en blocs, ce qui viole « un devis signé électroniquement garde le rendu sous lequel il a été signé ».
- **Correction possible.** Une date de retrait par lot (celle du déploiement du lot 21), ou déployer lot 20 et lot 21 ensemble avant le 06/12 00:00. Le fichier de base porte déjà l'avertissement « À DÉPLOYER LE … si le déploiement glisse, reporter cette date ».

### C1 — À CORRIGER — `roof-tool-pro11.ts::applyDevisHydration` ne repose pas le sens choisi du pan ACTIF au rechargement, et l'enregistrement suivant l'efface

- **Le point.** `reposerSensDuPan` n'est appelé que dans `loadArea` (l. 2572 ; seule occurrence d'après `git grep` sur la branche). Le chargement du document (`applyDevisHydration`, l. 2085–2121) restaure vertices, pente, face et cible du pan actif, mais pas `pinned`/`sel.orient`/`pitchedLocks.layout`.
- **L'effacement.** `prefill.ts::serializeLayout` (l. 937) émet, pour le pan actif, `emettreSensChoisi(isActive ? sensEpingle(ctx) : a.orientationChoisie)`. Il lit l'état vivant, vide au démarrage, et non `a.orientationChoisie` désérialisé. `zones.ts::snapshotActiveAreaGeometry` → `memoriserSensDuPan` fait `delete pan.orientationChoisie` sans épingle.
- **Scénario.** Un document à un seul pan ; l'utilisateur épingle « Portrait » et enregistre (`orientationChoisie: 'portrait'`). Il rouvre le dossier : la puce « Au mieux » est enfoncée et le pavage d'un re-calcul est automatique. Le premier enregistrement retire `orientationChoisie`. La promesse du commit (« reposé à sa réouverture et gardé à l'enregistrement ») ne tient donc pas pour le pan actif, c'est-à-dire pour tout document à un seul pan.
- **Couverture par les tests.** Les tests (`prefill.test.ts`, « Lot 21 — le sens de pose choisi suit son pan ») appellent `reposerSensDuPan` à la main et ne passent pas par le chemin de démarrage.
- **Ce qui n'est PAS touché.** Le nombre de panneaux à la simple réouverture : la pose enregistrée est re-hydratée (`hydrateLayout`) et, au démarrage, le pavage reste celui d'avant la branche (aucune épingle).

---

## Réponses aux questions posées

### A — `lot21/coupures-restantes`
1. **Pagination.** Oui, le nombre de pages change pour un devis envoyé et non signé qui porte les deux conceptions rangées (D-ACAL-158) : l'annexe passe de 1 à 2 pages (`annexe_options.py::nombre_pages_annexe`). C'est la conséquence voulue par D-ACAL-194 (« retirer toutes directement »). Le total du pied de page suit : `generate_devis_premium.py` l. 3857 calcule `PAGES_TOTAL = 3 + … + nombre_pages_annexe(ANNEXES_OPTIONS)`. Tests : `test_regles_calcul_rendu_origine.py` l. 794 (`nombre_pages_annexe == 2`) et le cas `('envoye', avant, None, True)` ajouté à `AnnexeParOptionTests`. Aucun test ne rend un PDF entier pour compter ses pages dans ce cas ; je ne l'ai pas exécuté. Verdict : **ok**.
2. **Devis envoyé sans conception rangée.** Rien n'est rendu. `artefacts_rendu.py::ajouter_artefacts_rendu` exige `_design` (un dict non vide) avant toute clé d'annexe. `annexes_par_option` rend `[]` sans `_conceptions_figees`. `schema_electrique_public` ne sert que l'origine `rangee`. Verdict : **ok**. Voir OPTIONNEL O1 pour le cas d'une conception rangée mais non dessinable.
3. **Lecteurs.** `git grep` de `schema_electrique_ouvert|schema_ats_srm_ouvert|COUPURE_SCHEMA_*` hors tests ne trouve que `regles_calcul.py` (les définitions et `drapeaux_schema_electrique`) et `electrical_service.py::_options_de_dessin`/`_rendre_schema_de_l_annexe`. Les deux passent par le prédicat. Aucune lecture directe des dates (27/11, 02/12) dans `backend/django_core`, `frontend/src` ou `apps/web/src` (hors échantillons de contrat et la table de libellés `schemaElectrique.ts` l. 346, qui reste juste pour un devis signé). Verdict : **ok**.
4. **Signé électroniquement avant le retrait.** Rendu inchangé : `_ouvert_aux_nouveaux_rendus` est faux et `_signe_electroniquement_avant_retrait` est vrai, donc fermé. Tests : `signe=True`/`object()` dans les deux fichiers de test. Verdict : **ok**, sous la réserve A1 (date de retrait commune).

### B — `lot21/simulation-vitesse`
- **`valeurs.nombre`.** Ancien et nouveau code exécutés sur 26 entrées : None, bool, int, 10**400, ±0.0, nan, ±inf, 1e308, une sous-classe de float (y compris nan), Decimal (fini, NaN, 1e400), « ' 4 ' », « nan », « 1e400 », « abc », [], {}, complexe. **0 écart**, signe de −0.0 compris.
- **`etapes.energie_kwh`.** Ancien et nouveau exécutés sur `serie_chiffree` : `158.61168351999999` des deux côtés. Sur une colonne mixte (float, int, True, Decimal, '3', None, 'x', nan) : nan des deux côtés. Avec inf : inf des deux côtés.
- **`salissure._mois` / `_appliquer_par_mois`.** Ancien et nouveau extraits par AST et exécutés. Pour `_mois` : None, bool, 0, 1, 12, 13, −1, 6.0, 6.7, '6', ' 6 ', 'x', Decimal, nan, sans écart. Pour une série dont chaque colonne mêle float, int, bool, Decimal, chaîne, None, nan, inf, −0.0 : **0 écart**.
- **`ombrage_diffus._recomposer`.** `valeur * (g / ga)` et `valeur * rapport` font le même calcul à l'identique. Le quotient est maintenant calculé même quand aucune colonne d'énergie n'est lisible ; une division de flottants finis ne lève pas (`1e308/1e-308` exécuté : `inf`, pas d'exception).
- **`_refuser_si_modifiee`.** Pas de régression. L'ancien code lisait déjà les deux énergies APRÈS l'appel de l'étape (`chaine_pertes.py` l. 1828–1842). Une étape qui modifie la série en place et rend le même objet échappait donc déjà au refus : les deux lectures portaient sur l'objet déjà modifié. NaN reste refusé, car `_memes_energies(nan, nan)` est faux ; c'est testé. Voir O2 pour le trou d'avant la branche.
- Verdict : **ok** sur les cinq chemins rapides.

### C — `lot21/orientation-pan`
- **Ancien document sans le champ.** `deserializeLayout` n'ajoute aucune clé (`emettreSensChoisi(undefined)` = `{}`). Au démarrage, rien ne change. Dans `loadArea`, l'épingle héritée du pan quitté est désormais retirée ; c'est voulu, et un démarrage d'avant la branche commençait aussi sans épingle. Rechargement **à l'identique**.
- **Nombre de panneaux à la réouverture.** Pas de changement : la pose enregistrée est re-hydratée (ACAL28, PV27). Sans pose enregistrée, le pavage suit l'épingle qui était en vigueur à l'enregistrement.
- **Pan verrouillé (D-ACAL-196).** Les puces de sens ne consultent pas `motifPanVerrouille`, ni avant ni après la branche : le handler gardait déjà seulement `axisChangeAllowed()`. D-ACAL-196 ne vise que le curseur « Inclinaison fine » (l. 3721, inchangé). `reposerSensDuPan` ne fait que restaurer l'état enregistré. **Pas de contournement introduit.**
- **Duplication / copie vers un autre lead.** Aucune duplication de pan n'existe dans l'atelier (`git grep dupliquer` : obstacles et panneaux seulement). Le champ est dans `CLES_PAN_ATELIER` et voyage avec le JSON. La copie côté serveur vers un autre lead n'a **pas été vérifiée**.
- Constat C1 ci-dessus.

### D — `lot21/retraits-aretes`
- **Zéro explicite.** Il n'est pas écrasé. `retraitM: 0` est un nombre fini, donc gardé, et la condition `=== undefined` est fausse. Exécuté : `[{"index":1,"type":"faitage","manuel":true,"retraitM":0}]`.
- **Retrait « effacé volontairement ».** Aucune action de l'atelier n'efface un retrait d'arête : `git grep retraitM` ne trouve d'écrivain que dans `setEdgeType` et `retraitsSociete.ts`. Il n'existe donc pas d'état « effacé » distinct de « jamais saisi ». À chaque retypage, une arête sans retrait reçoit la valeur de la table. C'est cohérent avec `poserRetraitsSociete` (`aSaisi = retraitM != null && origine !== 'societe'`). Pas de constat.
- **Cohérence avec `fusionnerAretesSaisies`.** Incohérente : voir D1 (BLOQUANT).

### E — Tests affaiblis
- **coupures-restantes.** Les `assertFalse` changés en `assertTrue` le sont pour « envoyé avant, non signé » : c'est le comportement exigé par D-ACAL-194. Chaque ancien cas fermé est conservé avec `signe=True`. Le test `test_l_annexe_d_un_devis_signe_avant…` est mis en boucle sans perdre d'assertion. **Aucun affaiblissement.**
- **simulation-vitesse, orientation-pan, retraits-aretes.** Les fichiers de test n'ont que des ajouts (diff `--stat` : insertions seulement). **Aucun affaiblissement.**
- **Manques.** Le cas D1 (pan sans retrait société) et le chemin de démarrage du cas C1 ne sont pas testés.

---

## OPTIONNEL (hors correction, ou d'avant la branche)
- **O1** (d'avant la branche, élargi par A) — `electrical_service.py::rendre_schema_electrique_du_devis` → `_document_de_l_option`. Quand la conception RANGÉE n'est pas dessinable (format ancien, bloquant), l'annexe dessine une étude calculée À LA LECTURE (`_etude_a_la_lecture`), tandis que la nomenclature imprimée dessous reste celle qui est rangée (`data["electrical_design"]`). C'était vrai pour les brouillons ; c'est désormais vrai pour les devis envoyés non signés. Pour un format ancien, l'ancien chemin `_sld_svg` → `_artefact_rejouable` rejouait aussi depuis les lignes courantes, donc l'écart pratique est faible. Non exécuté.
- **O2** (d'avant la branche) — `chaine_pertes.py::_refuser_si_modifiee` ne détecte pas une étape omise qui modifie la série EN PLACE et rend le même objet : l'énergie « avant » est lue après l'appel. Le garde-fou complet demanderait de lire l'énergie avant `appliquer(serie, contexte)`.
- **O3** — `clearEditorState` (« + Ajouter une zone ») ne vide ni `pitchedLocks.layout` ni `pinned`. Un pan neuf en pente hérite du verrou de sens du pan précédent, et maintenant `orientationChoisie` l'enregistre. Le pavage de ce pan était déjà fait sous ce verrou avant la branche ; l'écart vient seulement de la persistance.
- **O4** — A : aucun test « envoyé avant la coupure, signé électroniquement APRÈS `RETRAIT_COUPURES_LE` → ouvert » propre aux deux prédicats du schéma. La règle commune est couverte au lot 20, mais je ne l'ai pas relue.

## Non couvert
- Rendu PDF réel et décompte des pages (pas de Docker).
- Aucun test vitest ni Django exécuté : le dépôt d'intégration ne peut pas changer de branche. Les preuves sont des lectures et des exécutions isolées des fonctions pures.
- `scripts/mesure_simulation_calepinage.py` (outil de mesure, hors produit) n'a pas été relu.
- La copie d'un calepinage vers un autre lead côté serveur (C) n'a pas été vérifiée.

## Verdicts
- `lot21/coupures-restantes` : conforme à D-ACAL-194 ; à fusionner seulement si lot 21 est déployé avant le 06/12/2026 00:00 Casablanca, sinon corriger d'abord la date de retrait (A1).
- `lot21/simulation-vitesse` : OK, les chemins rapides sont strictement équivalents (exécuté) ; aucune régression du garde-fou.
- `lot21/orientation-pan` : à corriger (C1) : le sens choisi du pan actif n'est pas reposé au rechargement et il est effacé à l'enregistrement suivant ; pas de régression du nombre de panneaux.
- `lot21/retraits-aretes` : BLOQUANT (D1) : un retypage sur un pan sans retrait société inscrit au document des retraits sur toutes les arêtes, qui n'ont pas été appliqués au pavage en séance.
