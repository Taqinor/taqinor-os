# Vérification « lot14-a » — preuves RJd et P34 (calepinage L5)

Vérificateur neuf, lecture seule. Le code servi sur la pile est c5ea98c4e. Les sources sont les traces `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-RJd.md` et `preuves-P34.md`. Les captures et JSON sont dans `C:/dev/taqinor-pile-revue/tmp/preuves/RJd/` et `.../P34/`. Les lignes du plan viennent de `docs/plans/PLAN_AUDIT_CALEPINAGE.md`.

Règle appliquée : une clause n'est prouvée que si une capture la montre à l'écran. Une clause n'est pas prouvée si elle n'est vue que par l'API, sous un autre libellé, sur un autre montage, sans capture, ou si le mode sombre n'a pas été joué. D-ACAL-179 (`docs/audits/decisions.yml` l.6692) ne couvre que ACAL1727, 1958, 1803 et 1986. Aucune des tâches ci-dessous n'en relève.

La trace RJd dit elle-même avoir été reconstituée sans relire les JSON pour 1987, 2033, 1814, 1345 et 1739. J'ai donc relu ces JSON et ces captures directement.

Aucun montant ni nom de client dans ce fichier. La capture y_reload contient un nom de lead : il n'est pas repris ici.

---

## ACAL1987 (plan l.1891) — PAS COCHABLE

| Clause | Vu à l'écran ? | Preuve |
|---|---|---|
| Enregistrer par le bouton « Enregistrer le calepinage » | oui | a1987_2 : « Enregistré à 06:10 » |
| Une pose complète enregistrée lance la simulation d'elle-même | oui | a1987_3 : « Simulation en cours… La pose enregistrée est complète : la simulation est partie d'elle-même ». a1987.json `afterSave.simulation_automatique` = `en_cours:true`, job présent |
| Résultats affiche « en cours » puis le résultat | oui | a1987_3, puis a1987_4 « Simulation à jour · 06:11 » |
| Ré-enregistrer sans changement ne relance pas | **non** | Le 2e enregistrement est fait par l'API (`b1987.mjs::save()`), pas par le bouton. b1987_5 montre seulement l'en-tête inchangé |
| Pose incomplète : aucun job lancé, et l'écran dit ce qui manque | **non joué** | La trace l'admet |
| Preuve en direct | partielle | — |

Écart de montage : le JSON porte sur le calepinage 344, alors que la trace cite 351 et 352.

Le code est conforme : `backend/django_core/apps/calepinage/services/simulation_auto.py::_lancer` et `::etat_simulation_automatique`.

**Geste à jouer :**
1. Prendre une copie sans onduleur désigné et cliquer « Enregistrer le calepinage ».
2. Ouvrir Résultats et capturer la phrase « Il manque … ». Aucun « Simulation en cours… » ne doit apparaître. Lire `resultat/` : `manquants` doit être non vide et `job_id` nul.
3. Sur la pose complète, recliquer « Enregistrer » sans rien changer. Capturer l'en-tête, qui doit rester sur « Simulation à jour », et vérifier que `job_id` n'a pas changé.

## ACAL2033 (plan l.1961) — PAS COCHABLE

| Clause | Vu à l'écran ? | Preuve |
|---|---|---|
| Plusieurs enregistrements rapprochés : un job en cours, au plus un en file | **API seulement** | a2033r.json : les job_id des trois enregistrements sont 254, 255, 255 (coalescence). La file BackgroundJob n'a pas été lue |
| « Simulation en cours… » visible pendant le calcul | **non** | a2033r_1_encours ne montre que le squelette de chargement, sans texte (`t1` nul dans le JSON) |
| Le résultat final correspond au dernier enregistrement | oui | a2033r_2_resultat : 9 panneaux, « Simulation à jour 06:17 ». L'empreinte simulée b953f7a4 est celle du dernier enregistrement |
| Preuve en direct | partielle | — |

Le code est conforme : `simulation_auto.py::_lancer` l.214 réutilise le job en file (`_job_du_marqueur(..., 'STATUT_QUEUED')`).

**Geste à jouer :**
1. Faire trois enregistrements différents à l'écran.
2. Rester au moins 3 s sur Résultats et capturer « Simulation en cours… ».
3. Lister les BackgroundJob de ce calepinage : un seul doit être en cours et un seul en file.
4. Capturer le résultat final.

## ACAL1814 (plan l.1804) — COCHABLE

Le texte est lisible après rechargement (y_after, y_reload), et y.json confirme la même valeur avant et après. Le montage est 351 et non le 2004 cité par le plan, qui n'existe pas sur la pile (les ids vont jusqu'à 354). Le geste est identique, sur un objet équivalent : je l'accepte.

## ACAL987 (plan l.1054) — PAS COCHABLE

| Clause | Vu ? | Preuve |
|---|---|---|
| Chaque onglet s'ouvre sans erreur | oui | a987.json : 43 onglets, 0 en erreur, aucune réponse 4xx ou 5xx. 15 ouverts par le rail, 28 par `?onglet=` |
| Documents dit « Conception enregistrée — il manque le calcul » | **non** | a987_documents est encore en « Chargement… » |
| La spec e2e nommée passe | **non lancée** | La trace l'admet |

**Geste à jouer :**
1. Lancer `frontend/e2e/calepinage-parcours.spec.js`, test « aucune erreur à l'ouverture », contre la pile.
2. Ouvrir Documents, attendre la fin du chargement et capturer la phrase.

## ACAL1739 (plan l.1787) — COCHABLE

Sur un toit en pente, ni « Recommandé » ni réglage d'inclinaison des modules : seul le curseur de pente `rp9-pitch-range` est présent (a1739b_pente, a1739.json). Sur un toit plat, « Recommandé ✓ » est affiché avec un angle et le curseur `rp9-tilt-range` (a1739_plat). Les deux cas sont bien distincts à l'écran. La réserve de la trace porte sur le premier essai a1739_pente, remplacé par a1739b.

## ACAL1444 (plan l.1668) — PAS COCHABLE

En mode clair, la clause est prouvée par a1444_light et a1444.json : SVG de 240 × 220, libellés en 12 px, « 90° » entier dans le SVG.

Deux clauses manquent :
- **Le mode sombre n'est pas joué.** a1444_dark est identique au clair, car l'émulation `colorScheme` ne change pas le thème de l'appli.
- **Le montage du plan n'est pas joué** : calepinage 1931 avec cheminée, poteau et arbre.

**Geste à jouer :**
1. Basculer le thème par le réglage de thème de l'appli, pas par l'émulation du navigateur.
2. Rouvrir « Course du soleil » sur un calepinage avec trois obstacles (cheminée, poteau, arbre).
3. Capturer en clair et en sombre.

## ACAL1441 (plan l.1665) — PAS COCHABLE, et un défaut vu

En mode clair, a1441_1_carte montre :
- le titre en tête de carte ;
- les boutons − et + d'environ 44 px ;
- « × Supprimer » de 44 px de haut ;
- la phrase dimensions et dégagement sur une seule ligne, en 14 px.

Clauses manquantes :
- le mode sombre ;
- la comparaison côte à côte avec la maquette ;
- le verdict d'un relecteur neuf exigé par la ligne du plan.

Défaut vu sur la même capture : le sélecteur « Type d'obstacle » dépasse de la carte (voir la section DÉFAUT ci-dessous). La tâche ne peut pas être cochée tant que ce dépassement existe.

**Geste à jouer (après correction) :**
1. Basculer le thème de l'appli en sombre.
2. Cliquer « Ajouter un obstacle », puis sur le toit.
3. Capturer la carte et la mettre à côté de la maquette.
4. Faire rendre le verdict FIDÈLE par un relecteur neuf.

## ACAL1443 — hors des PROUVEE (PARTIELLE dans la trace), non revérifiée

## ACAL1345 (plan l.1511, jumelle ACAL1916 [x] l.1834) — DÉFAUT PRODUIT, confirmé

**Constat**, dans a1345.json et a1345b :
- Passer de Zone 3 à Zone 2 (vide) laisse l'état « Enregistré ».
- Passer à Zone 1 donne « Modifications non enregistrées », dès le premier clic (a1345b).
- Après 10 s, un `PUT .../353/brouillon/` part, alors qu'aucune modification n'a été faite.

**Preuve de la cause.** Le script en lecture seule `diff353.mjs` compare le layout enregistré au brouillon : 52 écarts, aucun sur `activeAreaId` ni `outline`. Ils se répartissent ainsi :
- dans `zones[0]` et `zones[2]`, `geometry.panels[i].cx` dérive d'environ 1e-10 (exemple : -5.0080013871183375 devient -5.00800138705302) ;
- le dernier chiffre de `zones[0].geometry.origin[0]` change ;
- `zones[].result.annualKwh` dérive d'environ 1e-8 ;
- `result`, `billKwh` et `consumption` au niveau racine n'existent que dans le brouillon.

**Cause.**
- `apps/web/src/scripts/roof-tool-pro11.ts::selectArea` appelle `::loadArea`, qui fait `recalc()` puis `layoutEditor.hydrateLayout(geo.panels, geo.origin, …)`.
- `apps/web/src/scripts/roofPro11/prefill.ts::serializeLayout` (l.947-952) re-sérialise la zone active depuis le plan vivant : seules les zones inactives sont recopiées telles quelles depuis `geometrieEnregistree`.
- Cet aller-retour en flottants change les derniers chiffres.
- `frontend/src/features/calepinage/brouillonServeur.js::empreinteSansVue` hache les flottants bruts (`hacherLayout`, djb2 sur JSON.stringify). `ToitureDesign.jsx` l.377, 402 et 492 utilise cette empreinte pour l'état « modifié » et pour le brouillon.
- La garde ACAL1916 (`prefill.ts::selectionSansChangement`, comparaison exacte `memeJson`) ne couvre que la re-sélection de la même zone.
- Zone 2 ne déclenche rien parce qu'elle est vide : il n'y a aucun panneau à re-sérialiser.

**Correctif minimal.** Dans `brouillonServeur.js::empreinteSansVue` seulement, arrondir les nombres finis (par exemple à 1e-6) avant `hacherLayout`. Le contenu du brouillon et de l'enregistrement reste inchangé.

Pour les clés racine `result`, `billKwh` et `consumption` : soit les ajouter aux clés dérivées exclues de l'empreinte, soit vérifier qu'elles sont déjà présentes dans l'enregistrement. Ce point n'est pas vérifié côté enregistrement.

Alternative : dans `serializeLayout`, émettre `geometrieEnregistree` telle quelle pour une zone active qui n'a pas été touchée.

Test de garde à ajouter : sélectionner tour à tour deux zones avec panneaux, sans rien changer, puis vérifier que l'empreinte est égale à celle de l'enregistrement.

## DÉFAUT — le sélecteur « Type d'obstacle » sort de la carte (vu sur a1441_1_carte) — DÉFAUT PRODUIT, confirmé

**Constat.** Le sélecteur se termine vers 1395 px alors que le bord droit de la carte est vers 1385 px. Le sélecteur « Provenance », juste en dessous, tient dans la carte (fin à 1368 px).

**Cause.**
- `apps/web/src/scripts/roofPro11/obstaclesUi.ts::ensureTypePicker` (l.384-404) crée `label.rp9-obs-type-row` contenant `select#rp9-obs-type.rp9-input`.
- `frontend/src/styles/calepinage/51-etape-toit.css` l.278-281 met la rangée en `display:flex; justify-content:space-between`. Seul `#rp9-obs-provenance` reçoit `flex:1 1 0; min-width:0; max-width:100%; text-overflow:ellipsis` (commit dfb77e0bc).
- `#rp9-obs-type` garde donc le `min-width:auto` d'un élément flex : il prend la largeur de son option la plus longue et déborde.
- `roofbuilder.css` l.352 (`.rp9-host .rp9-input`) ne fixe aucune largeur.
- `git diff c5ea98c4e..HEAD` ne touche ni ce CSS ni obstaclesUi.ts : le défaut est toujours présent à HEAD.
- `verification-preuves-lot12-v.md` l.66 proposait déjà de corriger les deux sélecteurs ; seul Provenance l'a été.

**Correctif minimal.** Étendre la règle existante, l.281 de `51-etape-toit.css`, au type :

```
.cal-coque #rp9-obs-edit .rp9-obs-type-row #rp9-obs-type,
.cal-coque #rp9-obs-edit .rp9-obs-provenance-row #rp9-obs-provenance { flex: 1 1 0; min-width: 0; max-width: 100%; text-overflow: ellipsis; }
```

## ACAL1306 (plan l.1465, reprise par ACAL1725 l.1773) — PAS COCHABLE

Vus :
- les groupes et une ligne par contrôle (coche, titre, phrase, « ? ») sur k2_docs_tall ;
- la légende « Bon / À régler / Bloque le devis » ;
- le filtre Électrique, mais seulement comme vue de l'étape Électrique (k1_elec, 2 lignes).

Manquants :
- la capture de référence k2_docs_tall est en 1440 × 1700, pas en 1440 × 900 ;
- aucune comparaison côte à côte avec `docs/audits/l5-calepinage/maquettes/Documents.dc.html` et aucun verdict FIDÈLE ;
- la ligne dorée « Régler dans Toit » n'est pas vue : le calepinage 1 a aujourd'hui 19 contrôles dont 4 à régler, alors que le plan attend 7 contrôles dont 1 ;
- l'ordre des groupes vu est Électrique, Panneaux, Résultats, Toit, à confronter à la maquette ;
- la troncature d'une phrase de plus de deux lignes n'est pas montrée.

**Geste à jouer :**
1. Monter une conception avec exactement un point à régler dans Toit.
2. En 1440 × 900, ouvrir Documents et capturer la ligne dorée « Régler dans Toit » et une phrase longue tronquée.
3. Mettre la capture à côté de la maquette et faire rendre le verdict.

## ACAL1307 (plan l.1466, reprise par ACAL1726 l.1774) — PAS COCHABLE

Vus :
- les cinq cartes avec vignette (k2_docs_tall, d1_documents) ;
- « Générer le devis → » doré sur le calepinage 9 (p9_docs.png, vérifié à l'image) ;
- l'empreinte absente du mode guidé (p9_docs.png, vérifié) et présente en Expert (p9_empreinte.png, « EMPREINTE DE LA CONCEPTION », vérifié).

Manquants :
- aucune comparaison côte à côte avec la maquette et aucun verdict FIDÈLE ;
- le rail « 1 à régler » sous Toit n'est pas vu dans l'état attendu : p9_docs montre Toit à 1, Électrique à 2 et Résultats à 1 ;
- « Aperçu » et « Télécharger » ne sont pas vus actifs sur Note de calcul et Rapport d'étude, grisées parce que la simulation est périmée ;
- les captures sont en 1440 × 1000, pas en 1440 × 900.

L'écart « Aperçu et ⤓ par carte » contre « un seul couple dans le panneau d'aperçu » relève de la reprise ACAL1726, pas de D-ACAL-179.

**Geste à jouer :**
1. Prendre une conception à simulation fraîche avec un seul point Toit.
2. En 1440 × 900, ouvrir Documents en mode guidé.
3. Capturer Aperçu et Télécharger actifs sur les cinq cartes, le rail et le bouton doré.
4. Comparer à la maquette.

---

## Tableau récapitulatif

| Tâche | Verdict | Ce qui manque ou ce qui casse |
|---|---|---|
| ACAL1987 | PAS COCHABLE | Ré-enregistrement sans changement fait par l'API, pas au bouton. Cas « pose incomplète » non joué |
| ACAL2033 | PAS COCHABLE | « Simulation en cours… » non vu (squelette seul). File de jobs vue par l'API seulement |
| ACAL1814 | COCHABLE | Fait sur 351 au lieu de 2004, absent de la pile |
| ACAL987 | PAS COCHABLE | Documents en chargement. Spec e2e non lancée |
| ACAL1739 | COCHABLE | — |
| ACAL1444 | PAS COCHABLE | Mode sombre et montage à trois obstacles non joués |
| ACAL1441 | PAS COCHABLE | Mode sombre, comparaison à la maquette et relecteur neuf manquants, plus le défaut du sélecteur |
| ACAL1345 | DÉFAUT PRODUIT | Flottants re-sérialisés et hachés bruts : `brouillonServeur.js::empreinteSansVue` |
| Sélecteur « Type d'obstacle » | DÉFAUT PRODUIT | `51-etape-toit.css` l.278-281 : `#rp9-obs-type` n'a pas `min-width:0` |
| ACAL1306 | PAS COCHABLE | Pas en 1440 × 900, pas de comparaison à la maquette, pas de ligne dorée Toit, pas de troncature |
| ACAL1307 | PAS COCHABLE | Pas de comparaison à la maquette, rail « 1 à régler » non vu, Aperçu et Télécharger non vus actifs, pas en 1440 × 900 |
| ACAL1443 | non revérifiée | PARTIELLE dans la trace |

Non couvert : ACAL1443 ; les tâches P34 NON-JOUEE (1705, 1703, 1543, 1506, 1342, 1323, 906) ; aucun test lancé.
