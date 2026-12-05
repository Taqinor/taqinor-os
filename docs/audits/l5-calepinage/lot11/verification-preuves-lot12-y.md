# Vérification des preuves P21 (lot 12, relecteur y)

- Trace relue : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P21.md`
- Preuves : `C:/dev/taqinor-pile-revue/tmp/preuves/P21/`
- Pile servie : 2a28c75b2. Tête relue : `dev-lot13` @ 1dd575942.
- Plan : `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (ACAL1505 l. 1571, ACAL1520 l. 1680, ACAL1525 l. 1685, ACAL1514 l. 1674, ACAL1618 l. 1594, ACAL1900 l. 1620, ACAL1903 l. 1623).
- Lecture seule. Aucun fichier produit modifié. Ce rapport ne cite ni montant ni nom de client.

Fichiers cités inchangés entre 2a28c75b2 et HEAD : `git diff --stat 2a28c75b2 HEAD` sur constructeur.js, estimatorBrainV6.ts, matrix.ts, cibleProduction.ts et layoutEditor.ts ne sort rien. zones.ts change de 6 lignes (ACAL1523 `signalerPanActif` et la visibilité de la fenêtre des zones), sans toucher `liveActiveResult`. Les défauts ci-dessous restent donc présents en tête.

## 1. PROUVEE : verdict clause par clause

Le relecteur a joué sur ses propres objets (leads 279 et 280), pas sur ceux du plan. Ce n'est acceptable que si chaque clause est quand même lisible sur une capture.

### ACAL1505 : RÉSERVE

| Clause du plan | Tenue ? | Preuve |
|---|---|---|
| « % du besoin » ne montre plus 0 % sur toutes les lignes | oui | h_F_1440.json : 228 lignes (le plan dit 236), % de 36 à 220, aucune ligne à 0 % |
| carte « Couvre le besoin » ou « Aucune pose ne couvre » affichée pour un lead avec facture | oui (texte) | corps h_F_1440.json : « 9 panneaux suffisent (112 %) » |
| % cohérent avec la carte « 74 % » | non vérifié | ce % est maintenant autoconsommation ÷ consommation (T4-X7-002). C'est une autre grandeur, et aucune comparaison n'est faite |
| nombre posé inchangé (« reste 6 ») | à moitié | l'en-tête n'est lu qu'après (20 · 14,20), jamais avant |
| capture du tableau ET des cartes | non | le PNG ne montre ni les cartes ni l'en-tête « % du besoin » |

Geste à rejouer : à 1440 × 900, une capture qui montre les cartes et l'en-tête « % du besoin ». Lire l'en-tête « N panneaux » avant et après l'ouverture de « Comparer les poses ».

### ACAL1525 : RÉSERVE

| Clause | Tenue ? | Preuve |
|---|---|---|
| puces séparées | oui | 5 BUTTON, 52 px d'écart |
| kWh/an et % visibles dans 320 px sans défilement horizontal | non prouvé | tableau de 338 px dans un défileur de 384 px (sw = cw), docSW 1440. Le cadre fait 338 px et non ≤ 320. h320.out montre l'échec de la passe à 320 (selfail, puis timeout car « Comparer les poses » n'est pas visible) |
| « — » sans cible | oui | lead 280 : « — » sur 228/228 lignes |
| capture à côté de `t3-tableau-1.png` | non | le PNG ne montre ni les puces ni l'en-tête |

Le cas le plus étroit n'est pas testé. Entre 640 et 1279 px, le panneau fait 344 px (`styles/calepinage/56-coque-responsive.css` l. 446), soit un corps d'environ 300 px. À 1440, il fait 384 px (`50-coque-atelier.css` l. 446, padding 0 22px). `TableauComparatif.jsx` : `table w-full`, sans min-width.

Geste à rejouer : h.mjs à une largeur de 1024 ou 1279 px. Mesurer `scrollWidth` contre `clientWidth` du défileur, capturer, et garder la sortie console.

### ACAL1520 : RÉSERVE

| Clause | Tenue ? | Preuve |
|---|---|---|
| le bandeau « Déplacer les panneaux » lit 3,55 kWc pour 5 × 710 Wc | non capturé | le bandeau n'apparaît ni dans p_1520.png ni dans p_1520b.png. La sortie « PANEL » de p.mjs n'a pas été gardée |
| égal au badge d'en-tête | oui pour l'en-tête | p_1520.png : « 5 panneaux · 3,55 kWc » |
| objet du plan (calepinage 1968) | non | joué sur un autre objet |

Le code soutient l'affirmation. `roofPro11/layoutEditor.ts::renderLayoutPanel` calcule `kwc = kwcDuPan(count, moduleDuPan) || count * PANEL_KWC`, c'est-à-dire le watt du module du pan.

Geste à rejouer : p.mjs, puis faire défiler `#rp9-layout-kwc` dans la vue, capturer et garder la sortie.

Jumeau non listé : le résumé de zone reste à 20 (observation b).

## 2. NON-JOUEE partielle : mise en place minimale et arbitrage

### Ce que les captures montrent déjà (t.mjs, u.mjs, toit 12 × 8)

- t_c5000.png : 5 panneaux, Plein sud 30° portrait, une rangée, 5 422 kWh/an. La clause « 5 000 donne 5 panneaux » d'ACAL1618 tient.
- t_c40000.png : 27 panneaux, 0° portrait, « au plus 26 000 kWh/an avec 27 panneaux en portrait ».
- u_flip.png (paysage imposé) : 24 panneaux Est-Ouest 10° paysage, « au plus 21 735 kWh/an avec 24 panneaux en paysage ».
- Sur ce toit, 27 portrait est le maximum des deux sens, et la phrase le dit. Mais le sens ne bascule jamais, donc la clause « la pose change de sens » n'est pas exercée.
- L'état final de « + » ne figure dans aucun fichier : t.json et t_plusfin.png manquent. u_plus.png montre l'en-tête à 27, mais pas le bouton désactivé.

Erreur dans la trace. ACAL1618 écrit « 12 000 → 14 panneaux donnent 12 679 », alors que t_c12000.png montre « 13 panneaux donnent 12 519 kWh/an » (Plein sud 25° portrait). Le couple 14 / 12 679 correspond au rendement paysage Est-Ouest de la passe v.mjs (environ 905,6 kWh par panneau).

### Mise en place qui force la bascule (ACAL1618 et ACAL1903)

Balayage du lead 279 (toit 10 × 7), plein sud, paysage contre portrait :

| Inclinaison | Paysage | Portrait |
|---|---|---|
| 30°, 25°, 20° | 12 | 7 |
| 5°, 10° | 16 | 14 |
| 0° | 20 | 14 |

En Est-Ouest, c'est l'inverse : portrait 20, paysage 12. Sans épinglage, le meilleur sens est donc à égalité à 20 entre les deux familles, et la bascule n'est pas garantie.

Geste minimal :

1. Lead 279, module 710 W.
2. Épingler l'inclinaison à 30° et la famille plein sud. Laisser le sens sur « Au mieux ».
3. Partir d'une petite pose portrait : Production visée 5 000, puis forcer 5 panneaux en portrait.
4. Taper 40 000.
5. Appuyer sur « + » jusqu'au bout.

Attendu :

- la phrase dit « au plus … avec 12 panneaux en paysage » ;
- la pose bascule en paysage ;
- « + » est désactivé à 12 ;
- 5 000 donne toujours 5 panneaux.

Capturer la phrase, la pose et le bouton, et garder la sortie console.

### Arbitrage : avec « Paysage » imposé, quel maximum ?

C'est le maximum du sens imposé.

- Le critère d'ACAL1903 est « la phrase annoncée est celle que « + » atteint ». Or « + » respecte le verrou de sens : `roofPro11/optimizer.ts::buildFlatLocks` (l. 765) pose `locks.layout` quand `ctx.pinned.has('orient')`.
- La clause « meilleur de portrait ou paysage » d'ACAL1618 et d'ACAL1903 vise le cas « Au mieux » (sens non épinglé).
- Le code actuel est cohérent avec cette lecture : `optimizer.ts::maxSensCarte` appelle `resoudreVivant({...buildFlatLocks(), need: MAX})`. u_flip.png le montre : 24 en paysage imposé, alors que 27 est possible en portrait.

## 3. DEFAUT : encore présent en tête ?

### ACAL1514 : DÉFAUT confirmé à HEAD

- Lieux :
  - `frontend/src/features/calepinage/atelier/coque/etapes/panneaux/constructeur.js::lireBesoin` (l. 96-115) ;
  - `frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.jsx::CombienDePanneaux` (`parTenue`, `figuresMax`, `ligneMax`).
- Cause : la capacité est lue par regex dans la phrase `#rp9-need-note` (`/(\d[\d\s]*)\s+tiennent/`, `/ce qui tient \(…\)/`, `/possible : … posés/`). Or `optimizer.ts::syncNeedControl` n'écrit un nombre que si la cible dépasse le toit ou en mode « le plus ». Quand la cible tient (« il reste de la place », « On pose N panneaux. ») ou quand une pose rouverte présente un écart (`panExistant.ts::noteEcartPoseRelue` : « 16 posés / 8 cible »), `tiennent` vaut null. Dans ce cas, « Le plus de panneaux » reste vide tant que `memoire.max` n'a pas été posé, ce qui n'arrive qu'après un clic.
- Plus petite correction (environ 3 lignes) :
  1. Dans `syncNeedControl`, publier `needNoteEl.dataset.tiennent = String(n)`, où n est le compte que donne `maxSensCarte`, c'est-à-dire ce que le clic donnera. À défaut, `capacite`.
  2. Dans `lireBesoin`, lire ce `dataset` en premier et garder la regex en secours.
- Clause 2 (« Couvrir la facture » garde son %) : OK, « ≈ 71 % » sur k2_avant et sur k2_apres.
- Clause 3 (pas de changement de sens silencieux) : non provoquée.

### ACAL1900 : DÉFAUT faux (mal attribué). Reclasser en NON-JOUEE partielle

- Le relecteur attend 16 dans « Le plus de panneaux ». Cette carte doit montrer le maximum (27), jamais la pose actuelle. Qu'elle soit vide relève du défaut ACAL1514, pas d'ACAL1900.
- La « carte » d'ACAL1900 est la carte Recommandation de l'Expert (`peindreCartePosee`, « 16 × 710 W »). Elle n'a pas été relue après le rechargement.
- Tenu : w_reload.png montre l'en-tête « 16 · 11,36 » et « Pose actuelle » à 16.
- Non tenu :
  - l'écart n'est pas relu à 16 (« 16 posés / 8 cible ») ;
  - le geste diffère du plan : « − » depuis 27 avec une cible de 8, au lieu de « Remplir automatiquement » avec une cible de 5 ;
  - les jumeaux 60 et 27 ne sont pas joués ;
  - « Enregistrer » est masqué à l'état propre (D-ACAL-180), et w_reload ne montre aucun bouton. Le clic a pu tomber dans `catch 'enr click fail'`, et la sortie n'a pas été gardée. Le hash identique ne prouve donc aucune écriture.

## 4. Observations à confirmer

### (a) « Comparer les poses » calcule les kWc avec un module de 720 Wc : CONFIRMÉ

- `apps/web/src/lib/estimatorBrainV6.ts` l. 379 : `const kwc = (placedCount * PANEL2_WATT) / 1000;`.
- `PANEL2_WATT = 720` (`apps/web/src/lib/roofPro2.ts` l. 25).
- Rendu sans étiquette par `roofPro11/matrix.ts` l. 233 (`r.kwc`). Le tableau affiche donc 14,4 face à 14,20 dans l'en-tête (20 × 710).
- Les colonnes kWh/an et % partent du même watt.
- Seules les cartes portent l'étiquette « Estimation (module de référence 720 Wc) » (`chiffresVariante.ts::texteChiffresVariante`).
- Correction : ajouter `moduleWatt` à `MatrixV6Options` et passer `wattPose()` depuis les deux appels (`matrix.ts` l. 296 et `optimizer.ts` l. 1698). À défaut, étiqueter la colonne.

### (b) Après « − » jusqu'à 5, le résumé de zone dit encore 20 : CONFIRMÉ PAR LE CODE

- `roofPro11/zones.ts::liveActiveResult` (l. 503) renvoie `{ panels: w.placedCount, kwc: w.kwc, … }` depuis `ctx.liveResult.winner`.
- zones.ts ne lit jamais `layoutState`.
- Le geste « − » (`layoutEditor.ts` vers la l. 1784) appelle `renderCustomLayout`, qui appelle `snapshotActiveAreaResult` puis `renderAreasPanel`. Le gagnant n'a pas changé, donc le résumé reste à 20.
- Correction : quand `ctx.layoutMode && ctx.layoutState`, prendre `occupied.size` et mettre kWc et kWh à l'échelle n / placedCount.
- Non confirmé : l'élément exact qui affiche « 20 × 710 W ». La sortie de p.mjs n'a pas été gardée.

## 5. Non couvert

- Aucun rejeu en direct.
- Largeur 1024 ou 1279 px pour ACAL1525.
- Élément « 20 × 710 W » de l'observation (b).
- Clause 3 d'ACAL1514.
- État final de « + » pour ACAL1618 et ACAL1903 : fichiers manquants.

## 6. Remarques (optionnel)

- Le « 26 000 » de la phrase est rond. `cibleProduction.ts::phraseCible` ne fait aucun arrondi au millier, ce qui suggère une coïncidence, mais l'origine n'est pas vérifiée.
- Deux dimensionnements cohabitent sur le même écran : 8 pour la carte facture, 9 dans le balayage.
- L'intro du balayage dit encore « Aucun objectif saisi » alors qu'elle calcule déjà une cible depuis la facture.
- Avec un sens imposé, la phrase pourrait signaler que l'autre sens tient davantage.
