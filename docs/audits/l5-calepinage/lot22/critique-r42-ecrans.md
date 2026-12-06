# Critique lot 22 — couloirs `defauts-r42` (A) et `defauts-ecrans` (B)

Critique en lecture seule, le 06/12/2026, sur le worktree `suspicious-pasteur-9b857a`. Tous les commits sont dans HEAD.
Traces relues : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R42.md`, `-R48.md`, `-R76.md`, `-R83.md`.
Aucun fichier du produit n'a été modifié et aucune commande git n'a écrit.
Les fichiers temporaires sont dans le scratchpad :
- les diffs : `r42.diff` et `ecrans.diff` ;
- les sorties vitest : `regsim-*.txt`, `base-*.txt` et `critique-vitest.txt` ;
- une copie de `27d4ee492` (merge-base avec `origin/main`) extraite par `git archive` dans `base27d/`.

## Ce qui a été lancé

| Commande | Résultat |
|---|---|
| `npx vitest run` sur 9 fichiers : BoutonDevis, PretAEnvoyer, PanneauDocuments, AffectationChaines, VerdictElectrique, DecisionsElectriques, SchemaUnifilairePanel, ReglagesGabaritsObstacle, CalepinageList | **9 files passed, 522 tests passed** (114 s) |
| `npx eslint` sur les 21 fichiers `.js/.jsx` touchés | propre (`ESLINT_OK`) |
| `python -m py_compile` sur les 6 fichiers `.py` touchés | `PYCOMPILE_OK` |
| `python -m flake8` sur ces 6 fichiers | uniquement des E501 à 79 colonnes (le dépôt n'a pas de configuration flake8 lue depuis `backend/django_core`), aucune autre erreur |
| Tests Django des commits `b48773032` et `32e6bc18b` | **NON LANCÉS** : Django est absent de l'hôte et le brief interdit Docker. Ils ont été relus ligne à ligne (voir plus bas). |
| Tests de `175f8dc82` (`apps/web/.../edgesUi.test.ts`) | **NON LANCÉS** : `apps/web/node_modules` est vide (`ls node_modules \| wc -l` → `0`) et `vitest.config.ts` importe `astro/config` |

---

## Couloir A — `origin/lot22/defauts-r42`

### c63c5562e — refus « surface sans module » — **BON AVEC RÉSERVE**

Ce qui est juste :
- Le message est bon : `geometrie.py::pans_du_document` l.751 nomme le champ par son libellé d'écran, « Module — puissance (Wc) ». Ce libellé existe :
  - dans `ModeTerrain.jsx:73` et `Ombriere.jsx:63` ;
  - dans les onglets « Terrain » et « Ombrière » de `atelier/onglets.js:49-50`.
- Il dit quoi faire : « Puis relancez « Générer le devis » ».
- La clé du corps (`poseSurfaces.%d.moduleWc`) ne change pas, donc le contrat est inchangé.
- `kind` est normalisé dans `KINDS_SURFACE`, ce qui empêche un KeyError sur `_NOM_ECRAN_SURFACE`.

**Réserve 1, gravité moyenne, message faux à l'écran.** Le jumeau dans la même fonction n'a pas été corrigé. `geometrie.py::pans_du_document` l.702 dit encore :

> « Pan « %s » : le module « %s » ne figure pas dans « modules » (modèles déclarés : %s). »

Ce texte montre la clé JSON « modules » et les identifiants bruts des modèles. Il remonte de la même façon par `validate_composition_for_layout`, qui lève `refusants[0]['refus']`, jusqu'au refus de « Générer le devis ». Le test front de la lane couvre seulement le TITRE (`zones.N.geometry.moduleId` → « Pan N · Module »), pas cette phrase.

**Réserve 2, mineure.** Le titre et la phrase ne se correspondent pas. `refusDevis.js::libelleChamp` titre « Surface de pose 1 · … » alors que la phrase dit « Champ au sol « X » ». « Surface de pose » n'apparaît à l'écran que comme libellé de repli (`surfacePose.js:308`).

### 5cee53ffa — « À compléter : N points » après « Générer le devis » — **BON**

- `BoutonDevis.jsx::titreEtatElectrique` lit `electrique.points`, servi par `devis.py` (`points_a_regler`).
- Il ne l'affiche que pour `a_completer`.
- Les appels de génération passent `suppressErrorToast: true` (`BoutonDevis.jsx:521,548`).
- Le point mineur est en OPTIONNEL.

### dee5cda40 — « un seul compte de points » — **À REPRENDRE**

Le but du commit est que le rail, « Prêt à envoyer ? » et le résumé d'affectation disent le même nombre. Ce n'est pas tenu dans deux cas, chacun avec un nombre faux à l'écran.

1. **Publication non lue ou lecture échouée.** Dans ce cas, le résumé d'affectation montre le compte à chaud `len(manquantes)`, le nombre que le commit déclare faux.
   - Code : `electrique/etatVerdict.js::etatAffiche` l.39-40. Si `publication` est `null`, ce n'est pas le compte du dossier qui est rendu, c'est `verdict.points`.
   - La lecture de la publication se fait dans `AffectationChaines.jsx:407-418`. Avant qu'elle réponde, et si elle échoue, le résumé dit « À compléter : 6 points » pendant que le rail et « Prêt à envoyer ? » disent N.
   - Le test du commit grave ce repli : `AffectationChaines.test.jsx:116`, `etatAffiche({etat:'a_completer',points:6}, null)` → `'À compléter : 6 points'`.
   - La cause racine est côté serveur et n'a pas été traitée : `views/electrique.py:337-343` fait points à chaud = `len(manquantes)`.
2. **Le rail se fige sur les autres étapes (régression créée par le commit).**
   - Le module `commun/lecturePretAEnvoyer.js` ajoute deux ensembles, `completes` et `tentees` (l.10-11), qui ne sont jamais vidés. `useCompleterLecturePret` (l.69-80) lance une lecture COMPLÈTE dès qu'on visite l'étape Électrique.
   - Ensuite `RailGuide.jsx:32-35` préfère `pret?.[etape]` au parcours relu (`aReglerDeLEtape(manque, …)`) pour TOUTES les étapes.
   - Or seuls Documents (`PanneauDocuments.jsx:1099`, `EtapeDocuments.jsx:19`) et Électrique (`EtapeElectrique.jsx:326`, `filtre="electrique"`) republient la lecture (grep `publierLecturePret(|<PretAEnvoyer`).
   - Cas concret :
     1. On passe par Électrique.
     2. On corrige un point de Panneaux et on enregistre.
     3. Le rail garde « 1 à régler » sur Panneaux jusqu'à une visite de Documents.
   - Avant le commit, les étapes autres qu'Électrique lisaient le parcours frais.
   - Constaté en lisant le code, **pas rejoué**.

Ce qui est juste : aucune boucle ni requête multipliée. `tentees` limite la relecture à une seule par id et par chargement de page, et `RailVertical` est le seul appelant.

Ce qu'il faut corriger :
- le compte du dossier doit faire foi même quand la publication n'est pas lue, ou le résumé doit montrer un état d'attente plutôt que 6 ;
- le store doit être invalidé à l'enregistrement (`enregistreLe`), ou bien le parcours frais doit primer pour les étapes que la lecture ne republie pas.

Point secondaire : avec dossier et verdict à chaud tous deux `a_completer`, le résumé d'une **proposition** montre le compte du dossier enregistré, pas celui de la proposition (l.39-40). Il faut décider lequel fait foi.

### 9609fe480 — Documents relus après l'enregistrement — **BON AVEC RÉSERVE** (moyenne)

Ce qui est juste :
- `useResource(..., { id, enregistreLe }, ...)` (l.649 et 656) relit à chaque enregistrement.
- La clé est sérialisée, donc il n'y a pas de boucle.

**Réserve, données d'un autre calepinage à l'écran.** Le commit remplace `if (loading)` / `if (error)` par `if (loading && !data)` / `if (error && !data)` (l.979-980).
- `useResource` garde l'ancien `data` quand la clé change.
- Si l'`id` change alors que le panneau reste monté, les cartes du calepinage A s'affichent sous B pendant la lecture, et **pour de bon si la lecture de B échoue**.
- Rien n'empêche ce maintien en place :
  - la route `module.config.jsx:60-61` (`() => <ToitureDesign mode="calepinage" />`) n'a pas de clé sur l'id ;
  - la clé de l'ErrorBoundary de `CoqueAtelier` (`${cleEtape}:${cleActive}`) ne contient pas l'id ;
  - des liens dans l'application mènent à un autre calepinage : `VariantesCompare.jsx:589`, `FicheCalepinage.jsx:402`, `PanneauProjet.jsx:320`.
- Non rejoué : il reste à voir si l'étape Documents demeure active pendant cette navigation.

Il y a aussi un échec silencieux. Si la relecture après enregistrement échoue, les cartes d'avant l'enregistrement restent sans aucun avis : c'est exactement le symptôme ACAL942, sans indication. Ce n'est pas pire qu'avant, où il n'y avait aucune relecture, mais c'est silencieux.

### 12d0b260a — requête de conteneur « Prêt à envoyer ? » en Expert — **BON**

- `.cdoc-pret { container-type: inline-size }` est posé sur une `<section>` (`GroupesPretAEnvoyer.jsx:388,428`) dont les parents sont de type bloc ou flex en colonne. Il n'y a donc pas de risque d'effondrement de largeur.
- La spécificité de `.cdoc-ligne .cdoc-regler` l'emporte bien.
- Non vu à l'écran.

---

## Couloir B — `origin/lot22/defauts-ecrans`

### ffa9b5637 — « Zone supprimée. » — **BON**

`ReglagesGabaritsObstacle.jsx::envoyer` reçoit le message `fait` de l'appelant. Le test est vert (inclus dans les 522).

### 175f8dc82 — le pan actif est lu sur l'état vivant — **BON (tests NON LANCÉS)**

`edgesUi.ts::deduits` construit le pan actif à partir du `ctx` vivant. À la lecture du diff, il n'y a pas d'effet de bord. Les tests ne sont pas lancés, voir le tableau plus haut.

### 74304e4a2 — refus du Lestage une seule fois — **BON**

- `ReglagesLestage.jsx` reçoit `suppressErrorToast`.
- L'enveloppe `error` est écartée de `refusParLigne`, avec un repli sur `messageRefus`.
- Les deux tests ajoutés, `ACAL572 …`, ne font pas partie des échecs, voir § ReglagesSimulation.

### 32e6bc18b — le refus cite le nom saisi — **BON**

Relu ligne à ligne contre le code réel :
- `RefusTest._refus` (`test_calx104_gabarits_obstacle.py:131-135`) renvoie `str(ctx.exception)`.
- `ReglageInvalide(ValueError)` (`parametres.py:21-30`) passe `message` à `super().__init__`, donc `str()` rend le message.
- `SOUCHE` (l.62-69) porte `libelle` et `source`. Après le retrait de `source` :
  - `inconnues` est vide, puisque `libelle` est dans `CLES` (l.115-116) ;
  - le refus « sans SOURCE » est levé avec `nom = 'Preuve-R83 souche'` et le champ `zones_types.preuve_r83_souche.source`.
  - Les quatre assertions tiennent, dont `assertNotIn('preuve_r83_souche', message)`, puisque le nom diffère de la clé par la casse et les tirets.
- Le second test (sans `libelle`) retombe sur la clé, donc « « souche » » est bien présent.

Insertion du nom saisi :
- C'est du texte brut. Il est inséré dans une chaîne déjà formatée : `SANS_GENRE_NI_FORME.format(cle=nom, …)` ne reformate pas la valeur, donc un `{` saisi est sans effet.
- React l'échappe à l'affichage.
- Aucune limite de longueur, mais le `libelle` enregistré n'en a pas non plus (`_texte`, l.108-113). Ce n'est pas un défaut nouveau.

Test **NON LANCÉ** (Django absent).

### be2a3a235 — Coffret du schéma sans recouvrement — **BON**

`SchemaUnifilairePanel.jsx::Coffret` découpe le texte avec `couperTexte(o.nom,17,2)` dans des `tspan`. Le test est vert.

### f93f9667e — étiquette de l'arrêt rapide — **BON AVEC RÉSERVE** (faible)

Question posée : peut-on enregistrer une décision sans question servie ?
- **Pendant la lecture**, non. La liste est désactivée (`DecisionsElectriques.jsx:188`, `questions === null`). « Enregistrer » reste actif (l.288), mais il ne renvoie que la réponse déjà enregistrée (`corpsDeDecisions` → `etat.arretRapide`, `DecisionsElectriques.helpers.js:58-65`). Aucune décision nouvelle n'est donc possible.
- **En cas d'échec de l'évaluation**, oui. `catch` → `setQuestions([])` (l.80). La liste devient active sous l'étiquette « Question du dossier indisponible » (l.85), avec les choix « Oui » / « Non ». On peut donc répondre et enregistrer une réponse à une question que l'écran ne nomme plus. Avant le commit, l'étiquette « Arrêt rapide » nommait au moins le sujet.
- Le serveur sert toujours cette question (tous les exemples de `calepinage_evaluation_electrique.json` et `protections.py::_QUESTIONS`), donc le cas se limite à l'échec de l'évaluation.
- Correction minimale : désactiver aussi la liste quand `questionArret` est absent.

### f4b4f43b8 — pastille de l'étape Électrique compacte — **BON**

Diff CSS relu, rien de bloquant. Non vu à l'écran.

### 3c667dbb4 — la Liste : le papier couvre la bande de 32 px — **BON**

Le `clip-path` a été relu, rien de bloquant. Non vu à l'écran.

### b48773032 — la copie d'une copie garde le nombre d'onduleurs et la longueur forcée — **BON** (test NON LANCÉ)

Relu contre `variantes.py::_resultat_de_la_copie` (l.426-472) et `equipements.py::options_de_la_conception` (l.284-297).

- **La règle est la même pour une copie et pour une copie de copie.**
  - Branche 3 (original lu par sa conception, autre lead) : elle écrit `nombre_onduleurs` et `longueur_chaine_forcee` depuis `options_de_la_conception({}, calepinage, {})`. La condition de pose (`_panneaux_poses(...) != panneaux`) est vérifiée sur la SOURCE au moment de la copie.
  - Copie de copie : la copie A porte déjà ces valeurs dans son entrée, et la copie B les reprend telles quelles (l.452-458). La copie duplique aussi la géométrie, donc la pose de B est celle de A.
- **Rien n'est recopié qui devrait être recalculé.** `nombre_onduleurs` et `longueur_chaine_forcee` sont les clés qu'A utilise elle-même (`electrique.py:1298-1303`). L'onduleur reste marqué « repris », donc jugé par `devis.raison_onduleur_repris_inadapte`.
- Ce que la lecture a établi :
  - L'original dont l'onduleur est désigné à la main garde maintenant aussi `nombre_onduleurs` dans sa première copie.
  - C'est ce qu'attendait déjà le test Q-a `test_onduleur_designe_a_la_main…` (l.345-357) : `copie['entree_electrique'] == {'onduleur_produit': 5, 'nombre_onduleurs': 1}` et `'nombre': 1`.
  - Avant ce commit, ce test ne pouvait pas passer, parce que `_resultat_du_modele` (l.371-382) filtre par `CHAMPS_ENTREE_DU_MODELE` (l.366-368), qui ne contient pas `nombre_onduleurs`.
  - Il a été commité ROUGE et non lancé (message de `083317680` : « Rouge / vert : NON LANCÉS »). R76 le rend cohérent à la lecture.
- Le nouveau test tient à la lecture : `_copier`, `CONCEPTION` à 24 panneaux, 2 onduleurs, chaînes de 12.
- **NON LANCÉ** (Django absent).

---

## ReglagesSimulation : les échecs viennent-ils du lot 22 ?

**Non.** Ce sont des attentes trop courtes sur une machine chargée, plus un échec antérieur au lot 22.

| Exécution | Résultat |
|---|---|
| Fichier entier sur HEAD | 8 failed / 76 passed. Ce ne sont pas les mêmes 4 que la lane : 7 « ACAL405 Démarrage rapide » et « #norme ». Toutes les erreurs sont des `findBy` à 1000 ms (« Unable to find … acal405-etat-b0_iam ») ou un dépassement de 20 s. |
| `-t ACAL405` seul sur HEAD | 10 failed / 16 passed, mêmes erreurs `findBy` |
| `-t ACAL405` sur HEAD avec `asyncUtilTimeout` 8000 ms (config et setup dans le scratchpad, aucun fichier du produit touché) | **26 passed / 0 failed** |
| `-t ACAL405` sur la **base 27d4ee492** (avant le lot 22), attente par défaut | **7 failed / 19 passed**, mêmes erreurs `findBy` |
| `-t ACAL397` sur HEAD, attentes 8 s et `--testTimeout 90000` | « enregistrer la norme » passe ; « #norme … focalisé » échoue (`document.activeElement` = `body`) |
| `-t ACAL397` sur la **base 27d4ee492**, mêmes attentes | même échec de focus sur « #norme » |

Pourquoi le lot 22 n'en est pas la cause :
- Sur le chemin de rendu, il ne change aucun fichier : `DemarrageRapide.jsx` est inchangé depuis la base.
- Les changements de `ReglagesSimulation.jsx` (`951b076bb`) ne touchent que `validerSection` et le `catch` de l'enregistrement.
- L'attente de l'ancre (`useOuvrirChamp`, ACAL1737, `7809bfaff`) est antérieure à la base.

Le focus « #norme » est un échec DÉJÀ PRÉSENT, à traiter hors lot 22.

---

## OPTIONNEL (style, robustesse)

- `5cee53ffa` :
  - `CarteDevisCree` affiche deux fois l'état quand il reste des manquantes : en tête, puis dans `cal-devis-indetermine`.
  - Le commentaire « Bloquant : le serveur refuse avant la création » est inexact quand il y a une dérogation (« Passer outre et générer »).
- `12d0b260a` : `.cdoc-pret-tete { gap: 8px }` dans `@container` n'a aucun effet, car la règle de la l.58, déclarée après, l'écrase.
- `32e6bc18b` : le refus « Réglage inconnu » liste encore les clés brutes (`CLES`). Seule l'API peut l'atteindre, pas l'écran.
- `dee5cda40` : si la relecture complète échoue, elle n'est jamais retentée avant le rechargement de la page (`tentees`).

## Non couvert

- Aucun test Django, ni ceux de `b48773032`, `32e6bc18b`, ni le test de `c63c5562e` (`test_acal_pans_du_document.py`).
- Les tests `apps/web` de `175f8dc82`.
- Aucun rejeu à l'écran : le rail figé de `dee5cda40`, le changement d'id de `9609fe480` et les CSS de `12d0b260a`, `f4b4f43b8` et `3c667dbb4` sont jugés sur le code seul.
