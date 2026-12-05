# Vérification indépendante des preuves R7 (lot 17-h) — 2026-12-05

Vérificateur en lecture seule, branche `dev-lot15`. Sources :
- la trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R7.md` ;
- les scripts et sorties R7 (`C:/dev/taqinor-pile-revue/tmp/preuves/R7/` : `lib.mjs`, `o1`..`o6`, `a1295*`, `a1296`, `a1297`, `seuil`, `manu`, `b1`, `BC.txt`, captures) ;
- le texte des tâches dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md` ;
- le code réel.

Le rapport ne contient ni montant ni nom de client.

## PARTIE 1 — La pose remplacée par le nombre recommandé à l'entrée de Panneaux

### Verdict : DÉFAUT CONFIRMÉ

L'effet fautif est dans `frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.jsx::CombienDePanneaux`, aux lignes 266 à 282 environ. Il a été introduit par le commit 9566a44ab, « ACAL1331 : la pose de depart suit la facture quand la cible arrive apres le premier rendu ».

```js
useEffect(() => {
  if (calculEnCours) calculVu.current = true
  if (!calculVu.current || aLaMain.current || lectureSeule) return
  if (cibleServie > 0 && departEditable && etat.max) {
    aLaMain.current = true
    g.besoin(cibleServie)
  }
}, [calculEnCours, cibleServie, departEditable, etat.max, lectureSeule])
```

L'effet ne vérifie jamais que le calepinage est vierge. Or `etat.max` vient de `panneaux/constructeur.js::poseMax`, qui renvoie vrai dès que `figures.panneaux === besoin.tiennent`. Une pose **enregistrée** qui remplit le toit est donc vue comme « au maximum ». `g.besoin(n)` écrit alors `rp9-need-input` et émet un événement `input`. Le moteur `optimizer.ts::liveResolveFlat` re-résout ensuite la pose avec le nombre de la cible.

### Conditions exactes du déclenchement

Toutes les conditions suivantes doivent être réunies :
1. L'étape Panneaux est montée pendant que la conception du lead est encore en cours de calcul. `lectures.js::useCibleFactures` renvoie alors `calcul_en_cours === true` et relit la route automatiquement. C'est typiquement le cas dans les secondes qui suivent la création ou la modification du lead.
2. La cible (`cible.panneaux > 0`) arrive **pendant ce montage**.
3. La pose affichée est égale à ce qui tient (`poseMax`), **y compris quand cette pose est enregistrée**.
4. `rp9-need-input` est éditable et le poste n'est pas en lecture seule.
5. Aucun geste de la main n'a encore eu lieu pendant ce montage (`aLaMain` est faux).

Le chemin de démarrage du moteur n'est pas en cause. `roof-tool-pro11.ts::applyDevisHydration` et `imposeTarget` conservent la pose : `repartirCibleVendue` garde les objectifs enregistrés et `layoutEditor.hydrateLayout` rejoue les panneaux.

Deux autres pistes sont écartées :
- La règle moteur existante `roofPro11/tailleAuto.ts::documentVierge` / `tailleAutoEnVigueur` limite déjà la taille automatique à un document vierge et à une pose non tenue (`panExistant.ts::poseTenue`). Le bouclier React l'ignore.
- `prefill.ts` écrit `poseManuelle`, mais aucun lecteur n'existe dans `apps/web/src` ni dans `frontend/src` (grep). Cette piste est donc sans effet.

### Pourquoi 411 et 414, et pas 412 ni 415 (d'après les sorties R7)

| Calepinage | Ce que montrent les sorties R7 | Effet |
|---|---|---|
| 411 | La cible est arrivée pendant le montage o2. | 16 → 6 |
| 412 | o5 est resté sur « calcul en cours » ; la cible n'est pas arrivée pendant le montage. a1295 a été ouvert plus tard, cible déjà présente, donc `calculVu` est resté faux. | Pose conservée |
| 415 | o6 a été ouvert environ 42 s après la création ; la cible était déjà présente, donc `calculVu` est resté faux. | 19 conservé |
| 414 | Le scénario est plausible lors du premier passage a1296, environ 11 s après la création. Mais le `.out` de ce passage a été écrasé. | **Reconstruction, non prouvée** |

### Ce qui a changé côté serveur

- **Layout enregistré : inchangé.** Le bandeau « Enregistré à 10:34 » ne bouge pas, et o4 rouvre le calepinage à 16.
- **Brouillon serveur : écrit avec 6.** Le bandeau « Reprendre le brouillon du 10:36 » l'atteste.
- **Risque de perte de données.** Un clic sur « Enregistrer » ou sur « Reprendre le brouillon » écrirait 6 et écraserait la pose. Cela contredit :
  - D-ACAL-75 (rejouer la pose enregistrée) ;
  - D-ACAL-76 (dimensionner seulement un calepinage vierge) ;
  - le « Given » et la clause Persistance d'ACAL1331 ;
  - ACAL1900 (une pose tenue n'est jamais reposée par un travail de fond).

### Reproduction minimale

1. Créer un lead avec une facture.
2. Dupliquer un calepinage dont la pose enregistrée remplit le toit.
3. L'ouvrir aussitôt et cliquer sur Panneaux.
4. Attendre l'arrivée de la cible. Le compte passe à la cible sans aucun geste.

### Correctif minimal

- Conditionner l'effet à un document vierge, avec la même règle que `tailleAuto.ts::documentVierge`. Par exemple, le script publie un attribut `data-vierge` sur `rp9-need-input`, que `constructeur.js::lireBesoin` lit. Autre possibilité : exiger `!poseTenue`.
- Ajouter le test rouge « pose enregistrée = max, cible arrivée après le premier rendu ⇒ nombre inchangé ». Dans `EtapePanneaux.test.jsx`, le test ACAL1331 (vers la ligne 478) ne couvre que `besoin:'400', lePlus:true`.

### Point secondaire non tranché

Avec le seuil à 0,99, 414 et 415 affichent 9 panneaux au lieu des 19 enregistrés. Ce comportement correspond au filtre CALX115 : `optimizer.ts::filtrageSeuil` puis `poseSousSeuil`, et `shadingUi.ts` (le champ seuil appelle `recalcDisplays`, qui re-résout même une pose tenue). Je n'ai pas vérifié si la baisse est annoncée à l'utilisateur.

## PARTIE 2 — Relecture des verdicts de R7

### Écarts communs à toute la preuve R7

- `lib.mjs` fixe la fenêtre à **1440×1000**, alors que la maquette `maquette_Panneaux.png` est en 1440×900.
- La trace R7 ne contient **aucun verdict FIDÈLE contre `Panneaux.dc.html`**. La ligne 1298 de R7 le dit elle-même.

### ACAL1295 (déclaré PROUVÉE) → NON COCHABLE

- Il manque la comparaison FIDÈLE avec la maquette v2, et les captures sont en 1000 px de haut.
- La clause Persistance (réouverture) n'a pas été jouée.
- La carte « Couvrir la facture » lit la cible servie, pas `rp9-reco`. C'est conforme au code actuel, mais à noter pour T4-X8-012.
- Écart : après un clic sur « Au mieux », ce choix n'apparaît jamais actif. Dans `a1295` (5_aumieux), l'affichage reste Portrait ; dans `a1295b`, il reste Paysage.
  - La puce `auto` de l'ancien outil se comporte de la même façon : elle est résolue vers la mise en page gagnante. Ce n'est donc pas une régression.
  - Mais le troisième choix n'est jamais visible comme sélectionné. Le composant en cause est le `Segmente` « Sens de pose » de `EtapePanneaux.jsx`.

### ACAL1297 (déclaré PROUVÉE) → NON COCHABLE

- La pastille n'affiche que Panneaux et Puissance. Production et « De la facture » sont absents, remplacés par une phrase. Sur le calepinage 1 (simulé), la clause « lit panneaux, puissance, production et part de la facture » n'est donc pas remplie.
- Il manque le verdict FIDÈLE, et les captures sont en 1000 px de haut.
- Points prouvés :
  - le dégradé de la légende (lecture du `linear-gradient`) ;
  - Hiver/Été (`data-sun-season`, dates 06-20 et 12-20) ;
  - ▶ fait avancer l'heure (de 12 à 10/11).

### ACAL1299 (partielle) → NON COCHABLE

- Le contrôle R7 « layout serveur identique, 0 clé » a lu `calepinage/calepinages/412/layout/`. Or l'affectation vit dans la réponse électrique : `r.data.electrique.affectation`, dans `relancerAffectationAuto` de `AffectationChaines.jsx`. La persistance n'est donc pas prouvée par cette preuve.
- Aucune comparaison avec la maquette n'a été faite.

### ACAL619 (partielle) → NON COCHABLE

Le texte de la bulle a été lu, mais le tableau « Tension par temps froid » n'a pas été vu.

### ACAL1298 et ACAL1300

Non jouées par R7. Le verdict FIDÈLE est absent.

### Observations de R7

1. **Année 2028 — confirmée, comportement voulu.** `apps/web/src/scripts/roof-tool-pro11.ts::SCENE_DATE_REF_YEAR = 2028` est une convention CALX119 : une année bissextile fixe, dont seuls le mois et le jour comptent. `dayOfYearToDateValue` renvoie par exemple « 2028-12-20 », et le lecteur Guidé affiche « 20 décembre » sans l'année.
   - Remarque OPTIONNELLE : `HeureLegale.jsx::anneeDuChampSoleil` réutilise cette année pour la phrase sur l'heure légale. On pourrait prendre l'année courante.
2. **Étiquette « Chaîne 2 » posée sur des modules — DÉFAUT CONFIRMÉ.**
   - Localisation : `apps/web/src/scripts/roofPro11/electrique3d.ts::etiquettesChaines` (vers la ligne 492), qui place l'étiquette à `Math.max(...c.points.map(p => p[1])) + 1.4`, soit 1,4 m au nord de la rangée la plus haute de **sa propre** chaîne. Appelant : `scene3d.ts::poserEtiquettesChaines`.
   - Effet : pour une chaîne qui n'est pas la plus au nord, l'étiquette tombe sur les modules de la chaîne voisine. La capture `a1299_1_auto.png` montre « Chaîne 2 » sur la rangée 2 de la chaîne 1, alors que la chaîne 2 occupe les rangées 3 et 4.
   - Correctif minimal : ancrer l'étiquette au y maximal de **tous** les modules du pan, ou au barycentre de la chaîne.
3. **« Raccorder automatiquement » sans retour — confirmé.**
   - Localisation : `frontend/src/features/calepinage/plan/AffectationChaines.jsx::BarreRaccordement`. En cas de succès avec chaînes et sans alerte, `raccorder()` fait `return undefined` et aucun message n'est posé. Seuls `arme`, `refus` et `aEnregistrer` affichent quelque chose.
   - Correctif minimal : une ligne `role="status"` « Chaînes formées : N ».
   - Le texte de la tâche ne l'exige pas : c'est un défaut d'ergonomie.

### Mise en place pour rendre jouables ACAL1296, ACAL935 et ACAL642

**ACAL1296 — d'où vient le seuil d'ombrage.**
- Le seuil vient du dossier, `roof_layout.optimisation.seuilAccesSolaire`. À défaut, il vient de la société : `simulation.seuil_acces_retrait.valeur` (Réglages, GET `calepinage/parametres/`, clé dans `backend/.../parametres_cles.py`, transmise par `contexteAtelier.js::reglagesAtelierDesParametres`). Côté moteur, c'est `shadingUi.ts::seuilRetraitDesReglages` puis `seuilEffectif`.
- Difficulté : CALX115 (`optimizer.ts::poseSousSeuil`) retire **avant la pose** les emplacements sous ce même seuil. Il reste donc rarement un module sous le seuil, et la proposition CAL235 `#rp9-solar-access-apply` (« Retirer ces modules », via `proposeShadedRemoval`) n'apparaît pas.
- Deux montages candidats, **non vérifiés par un rejeu** :
  - (a) une pose enregistrée en placement libre (`geometry.mode === 'free'`, réhydratée telle quelle) contre un obstacle de cheminée à hauteur saisie, puis le seuil saisi ;
  - (b) une période mensuelle de carte de chaleur : `solarAccess` utilise `heatmapMonth`, alors que le filtre se fonde sur la valeur annuelle.

**ACAL935.** Selon le texte de la tâche, il faut le calepinage 1 de REV-F1 : 8 modules, sans matériel. On construit donc un calepinage de 8 modules sans onduleur ni matériel désigné ; « Générer le devis » doit alors encadrer « À compléter : N points ».

**ACAL642.**
1. Prendre un pan de 20 modules en 2 rangées de 10, avec une chaîne de 20 modules.
2. Régler `entree_electrique.cheminement.pans.<clé>.motif_affectation = 'u'`.
3. Ouvrir « Affectation des chaînes ».

## Bilan

- **Partie 1 : DÉFAUT CONFIRMÉ** dans `EtapePanneaux.jsx::CombienDePanneaux`. L'affichage et le brouillon serveur sont modifiés ; le layout enregistré ne l'est pas, mais il est exposé à un écrasement.
- **Partie 2 :** ACAL1295, 1297, 1299 et 619 sont NON COCHABLES ; 1298 et 1300 n'ont pas été jouées.
- **Défauts confirmés :**
  - `EtapePanneaux.jsx::CombienDePanneaux` ;
  - `electrique3d.ts::etiquettesChaines` ;
  - `AffectationChaines.jsx::BarreRaccordement` (absence de retour, ergonomie).
- **Non couvert :**
  - le rejeu navigateur (aucun rejeu effectué) ;
  - la preuve de 414 (sortie R7 écrasée) ;
  - l'annonce de la baisse 19 → 9 sous seuil ;
  - les montages d'ACAL1296.
