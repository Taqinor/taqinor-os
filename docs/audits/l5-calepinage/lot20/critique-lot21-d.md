# Critique lot 21 (d) : `lot21/outil-toit-3` (D1, C1, O3), lecture seule

Date : 2026-12-05. Tête jugée : `origin/lot21/outil-toit-3` = 24d124b05 (66405b256 D1, e58a6aaf1 C1, 24d124b05 O3).
Constats d'origine : `critique-lot21-b.md` (D1 bloquant, C1, O3).

Méthode :
- Worktree jetable `scratchpad/critique-toit3`, détaché sur `origin/lot21/outil-toit-3`.
- `git diff origin/lot21/outil-toit-2...origin/lot21/outil-toit-3` (8 fichiers, +134/−9), dans le contexte de `origin/lot21/forme-fixation...origin/lot21/outil-toit-3` (12 fichiers, +340/−27).
- vitest 4.1.9 au premier plan, avec un `node_modules` emprunté par jonction et une config minimale hors dépôt (`oxc.tsconfig: false`, parce qu'`astro` est absent du `node_modules` emprunté).
- Un test jetable `zzCritique.test.ts`, écrit dans le worktree jetable et jamais committé.
- Build `vite build` du frontend, puis `frontend/scripts/check_bundle_budget.mjs`.

## Tests exécutés
- `edgesUi.test.ts`, `edges.test.ts`, `prefill.test.ts`, `prefill.roundtrip.test.ts`, `cablageLot2.test.ts` : **Test Files 5 passed, Tests 195 passed (195)**.
- Test jetable (5 scénarios), exécuté sur la tête puis sur le code `outil-toit-2` (`edges.ts` et `edgesUi.ts` de `outil-toit-2` posés le temps du test, puis restaurés). Sortie :

```
                 TÊTE (outil-toit-3)                                   outil-toit-2
(a)  séance {"0":"egout:0.4"}  doc {}                                  idem
(a2) séance {"0":"egout:0.4"}  doc {"0":"egout:0.8"}                   idem
(b)  séance {"0":"egout:0.4"}  doc {"2":"egout:0.4"}  idem2 true       idem
(r)  fermeture []  séance {}   doc {}                                  séance {"1":"rive:0.3"} doc {"1":"rive:0.3"}
(z)  séance {"1":"noue:0"}     doc {"1":"noue:0"}                      séance {"1":"noue:0","2":"rive:0.3"} doc idem
```

---

## 1. D1 : fermé pour le chemin du retypage, mais avec un manque (À CORRIGER, R1)

**Code lu.**
- `edges.ts::panSousTable` est le seul critère, partagé : un pan est « sous table » s'il porte au moins un retrait valide d'origine `societe`.
- `edgesUi.ts::setEdgeType` (l. 245) pose la table sur une arête sans retrait seulement si `panSousTable(active.edges)` est vrai.
- `fusionnerAretesSaisies` (l. 110) lit le même critère.
- Aucun autre écrivain de `retraitOrigine` hors tests (grep : `edges.ts`, `edgesUi.ts`, `retraitsSociete.ts` seulement).

**Vérifié.**
- **Séance = document après un retypage.**
  - Pan sans retrait société : aucun retrait n'est posé, ni en séance ni dans le document. Test de la lane « D1 — pan SANS retrait société », vert.
  - Pan sous table : même résultat (test « D1 — pan SOUS table », vert, et (z)).
- **Deuxième enregistrement idempotent.**
  - `serializeLayout` ne mute pas `ctx.areas` : (b) `idem2 true`.
  - Rouvrir puis ré-enregistrer redonne le même document : `reenregistre toEqual doc` dans les deux tests de la lane, verts.
- **Un 0 tapé survit.** Un 0 saisi traverse deux retypages (`rive` puis `noue`) : (z) `{"1":"noue:0"}`. Le test de la lane couvre aussi ce cas, vert.
- **Le nombre de panneaux ne baisse plus en silence par un retypage.** L'anneau rouvert est égal à l'anneau de séance (`supplementsParArete(rouvert) == supplementsParArete(séance)`), test vert.
- **Ce n'est pas vrai pour toute la chaîne d'enregistrement** : voir (a) et (b) ci-dessous, deux défauts d'avant la branche.

### R1 — À CORRIGER (spec ACAL562, retypage) — `edges.ts::panSousTable` / `edgesUi.ts::setEdgeType` : le test « au moins un retrait société » ne dit pas si le pan a été fermé sous une table
- **Le cas.** La table de la société ne contient aucun des types déduits à la fermeture. Exemple : table « rive 0,3 / faîtage 0,2 » sans égout, ou un pan dont toutes les arêtes déduites sont `inconnue`.
- **Ce qui se passe.**
  - `poserRetraitsSurPanActif` ne pose rien.
  - Le pan n'est donc pas « sous table », et retyper une arête en `rive` ne pose plus aucun retrait.
- **Preuve (r).**
  - Sur la tête : `fermeture []  séance {}  doc {}`.
  - Sur `outil-toit-2` : `{"1":"rive:0.3"}` en séance ET dans le document, donc cohérent et conforme.
- **Ce que cela contredit.**
  - Le but de 82a20e41f : « une arête sans retrait reçoit celui du nouveau type ».
  - Le critère de fin d'ACAL562 (« 2 rives, 1 faîtage, 1 égout → 3 retraits distincts lus au réglage »), dès que la table ne porte pas l'égout.
- **Effet.**
  - Il y a plus de panneaux que la règle de la société n'en permet.
  - La ligne d'état dit seulement « Arête nº2 : Rive (corrigé à la main) ».
  - La séance et le document restent d'accord : ce n'est donc pas une contradiction du document, c'est un retrait manquant.
- **Le résultat dépend de l'ordre des gestes** (z). Retyper l'égout en `noue` PUIS une arête en `rive` donne `{}`. L'ordre inverse donne `{2: rive 0,3}`.
- **Correction proposée.** Un marqueur explicite « fermé sous table », posé par `retraitsSociete.ts::poserRetraitsSurPanActif` quand la table est servie et que le plan n'est pas rejoué. Ce marqueur est porté par le pan (`AreaRecord`, `CLES_PAN_ATELIER`, sérialisé) et lu par `panSousTable`. Autre voie : au retypage d'un pan fermé sous table, appliquer `poserRetraitsSociete` au pan entier.
- **Pas une régression par rapport à la base** `forme-fixation` : avant 82a20e41f, un retypage ne posait jamais de retrait. C'est une régression par rapport à `outil-toit-2`.

---

## 2. Les trois restes signalés par la lane

### (a) Sans table servie, les retraits société sont retirés du document : RÉEL, ATTEIGNABLE, d'avant la branche. **À CORRIGER**
- **Code.** `prefill.ts::serializeLayout` (l. 1066) passe `lireTableRetraits(...)`, qui rend `{}`, un objet donc vrai. Dans `fusionnerAretesSaisies`, `else if (tableSociete && panSociete)` est pris avec `valeur === undefined`. La branche « sans table lisible » (`else if (deSociete && saisie?.type === type)`) n'est jamais atteinte depuis l'enregistrement : seul `couleursAretes` (l. 217) appelle la fusion sans table.
- **Preuve (a).**
  - Séance `{"0":"egout:0.4"}`, anneau `{"0":0.4}`.
  - Document `{}`, anneau `{}`.
- **Atteignable.**
  - `frontend/.../useAtelierBoot.js::chargerReglagesAtelier` fait `.catch(() => null)` : un refus de droits ou une panne réseau sur `parametres.get()` donne `reglagesAtelier = null`.
  - Un utilisateur sans droit sur les paramètres vide donc, à chaque « Enregistrer », les retraits société des dossiers qu'il rouvre.
- **Variante (a2), même cause : la société change sa table entre deux séances.** Séance 0,4, document 0,8. L'enregistrement re-dérive la table courante, alors que la pose de la séance a été faite avec l'ancienne valeur.
- **Gravité.**
  - La géométrie enregistrée vient de la séance (avec retrait), alors que les arêtes enregistrées n'en ont pas : le document se contredit.
  - À la réouverture, la pose relue est gardée. Au premier re-pavage (n'importe quel geste), l'anneau perd le retrait.
  - Le nombre de panneaux peut alors MONTER au-delà de la règle de la société (a), ou BAISSER (a2 avec une table plus grande), sans qu'aucun écran le dise.
- **Origine.** b261a33da (lot 20), dans la base `forme-fixation` (`git merge-base --is-ancestor` : vrai). Les trois commits n'y touchent pas.
- **Correction proposée.** Dans `fusionnerAretesSaisies`, ne re-dériver que si la table est NON vide (`Object.keys(tableSociete).length`), sinon garder le retrait société de la séance. Pour (a2), garder la valeur de séance d'une arête société dont le type n'a pas changé, plutôt que la table courante (ou re-poser en séance à l'ouverture). La règle est à trancher : « la table courante fait foi » contre « séance = document ».

### (b) Type re-déduit après la fermeture : RÉEL, ATTEIGNABLE, d'avant la branche. **À CORRIGER**
- **Code.** Les retraits société ne sont posés qu'à `close()` (`roof-tool-pro11.ts` l. 2431). La puce « Face du pan » (l. 3677–3688) change `facingAzimuthDeg` d'un pan en pente fermé puis appelle `pitchedRecompute()`, sans re-poser les retraits. Ajouter un pan voisin change aussi la déduction des arêtes d'un pan existant (les `voisins` de `deduceEdgeTypes`).
- **Preuve (b)** : face passée de 180 à 0 après la fermeture.
  - Séance : retrait sur l'arête 0 (anneau `{"0":0.4}`).
  - Document : retrait sur l'arête 2 (anneau `{"2":0.4}`).
- **Gravité.** La séance a pavé avec le retrait sur l'arête 0, le document le déclare sur l'arête 2. Au premier re-pavage après réouverture, l'anneau change de côté : le nombre de panneaux et la production peuvent changer sans message.
- **Origine.** Même règle du lot 20 (« le retrait société suit le type courant »), appliquée seulement à l'enregistrement, pas en séance.
- **Correction proposée.** Re-poser les retraits société en séance quand la déduction d'un pan sous table change (changement de face ou de pente, ajout ou suppression d'un voisin), par la même fonction pure, avant le re-pavage. Ou bien ne pas re-dériver à l'enregistrement une arête non `manuel`.

### (c) Un pan neuf hérite de `pitchedLocks.margin` : RÉEL, d'avant la branche. **OPTIONNEL**
- `orientationDocument.ts::repartirSansSensChoisi` retire `layout` mais pas `margin`. La marge n'est pas enregistrée dans le document (aucune lecture de `pitchedLocks` dans `prefill.ts`). `clearEditorState` ne l'a jamais remise à zéro (ligne remplacée : `sel = {...}` seulement).
- **Effet.** Le pavage du pan neuf en pente suit la marge verrouillée au lieu de l'optimum. La puce enfoncée suit la marge retenue (`optimizer.ts` l. 1509–1510), et le badge « Recommandé » reste sur la marge recommandée : l'écran montre donc l'écart, sans dire que c'est un héritage.
- Correction triviale : ajouter `delete ctx.pitchedLocks.margin` dans `repartirSansSensChoisi`. Même remarque pour les épingles `family`, `tilt`, `azimuth` et `margin` du toit plat : elles restent dans `pinned` alors que `sel` revient aux valeurs par défaut (d'avant la branche).

---

## 3. C1 et O3

**C1 : ok.**
- `hydratation.ts::appliquerHydratationAuCtx` (l. 141) appelle `reposerSensDuPanRelu` après `choixConception`. Il est appelé depuis `applyDevisHydration` → `appliquerHydratation`, avant `close()` et donc avant le premier pavage.
- Le pan choisi est le même que celui du boot :
  - `hydrateFromDevis` résout `activeAreaId` sur un pan existant (`prefill.ts` l. 1761–1763) ;
  - le boot fait `activeAreaId = h.activeAreaId ?? areas[0].id` ;
  - `reposerSensDuPanRelu` prend `find(id) ?? zones[0]`.
- `reposerSensDuPan` écrit les deux représentations (épingle du toit plat et verrou de pente). Il est donc indépendant de `ctx.roofType`, qui n'est pas encore posé à ce moment.
- `liveResolveFlat` recalcule `useRecommended` depuis les verrous (`optimizer.ts` l. 1031–1032) : l'épingle reposée pilote bien le pavage.
- Boot lead (`hydrateFromLead`, sans `zones`), section `zones` du Rail (`zonesSection`) et proposition de consommation n'ont pas de `zones` : aucun effet.
- Document ancien (pan sans sens choisi) : aucune action, l'épingle ACAL29 relue reste. Test vert.
- Multi-pans : les pans non actifs gardent `a.orientationChoisie` désérialisé ; `addArea` capture le pan quitté avant `clearEditorState`.

**O3 : ok.**
- `ctx.sel` passe par le setter (`roof-tool-pro11.ts` l. 875–878) ; `pinned` et `pitchedLocks` sont les références stables (l. 881–882).
- `addArea` fait `snapshotActiveAreaGeometry()` AVANT `clearEditorState()` : le sens du pan quitté est gardé.
- « Effacer » repart sans sens. Test vert.

## 4. Tests et poids

**Tests : aucun affaiblissement.**
- Les seules lignes retirées dans les fichiers de test de la tranche sont deux imports élargis (`edgesUi.test.ts`, `prefill.test.ts`).
- Dans le contexte complet, `cablageLot2.test.ts` (a5f942a2e, hors des trois commits) remplace `proposal.indices.map` par `proposalBrute.indices.map`. La ligne suit le vrai code : `shadingUi.ts` l. 1268 contient `proposalBrute.indices.map(etiquetteModule)` (changement f93d8dfe5, dans la base, qui porte son propre test).

**Poids : mesuré sur ce poste**, `vite build` du frontend avec le `node_modules` de `C:/dev/taqinor-os/frontend`, qui peut différer de la CI.
- Chunk `roof-tool-Bf6Ahv96.js` : 2 273 709 o bruts, **621,3 Ko gzip** selon `check_bundle_budget.mjs`, sous le plafond de 665 Ko. Sortie : « OK — budget respecté » (total 4073,7 / 4215 Ko ; 631 chunks / 635).
- Source non-test ajoutée : +2 830 / −689 caractères pour les trois commits (+7 883 / −1 843 pour la branche entière), commentaires compris. C'est négligeable une fois minifié.
- La base n'a pas été mesurée, donc l'écart exact n'est pas mesuré. La mesure CI de référence (650,4 Ko) a été prise sur le runner.

## OPTIONNEL
- **O-a.** Ce qu'on attend de (c) : sur le toit plat, `clearEditorState` garde `pinned` (famille, inclinaison, azimut, marge) avec un `sel` revenu aux valeurs par défaut (d'avant la branche).
- **O-b.** `reposerSensDuPan` ajoute l'épingle `orient` du toit plat aussi sur un pan en pente. C'est le même comportement que `loadArea` et c'est sans effet sur le pavage en pente, mais `choixConception` l'enregistre.
- **O-c.** Le commentaire de `fusionnerAretesSaisies` (« sans table lisible : gardé seulement si le type n'a pas changé ») décrit une branche que l'enregistrement n'atteint jamais (voir (a)).

## Non couvert
- Pas de rendu navigateur réel. Le scénario (b) a été joué en faisant tourner la face dans le harnais ; le cas d'un voisin ajouté a été lu dans le code, pas exécuté.
- La copie d'un calepinage vers un autre lead côté serveur n'a pas été vérifiée.
- Le build de la base n'a pas été fait : l'écart de poids est estimé, pas mesuré.

## Verdict : **FUSIONNABLE APRÈS CORRECTIONS**
- **Aucun constat BLOQUANT introduit par les trois commits.** D1 est fermé pour le retypage, C1 et O3 sont corrects.
- **À corriger avant de déclarer « séance = document »** (aucun de ces défauts n'est introduit par cette branche, sauf R1) :
  1. **R1.** `edges.ts::panSousTable` + `edgesUi.ts::setEdgeType` (+ `retraitsSociete.ts::poserRetraitsSurPanActif` pour le marqueur) : un pan fermé sous une table qui ne contient aucun de ses types déduits ne reçoit plus le retrait d'une arête retypée. C'est une régression par rapport à `outil-toit-2`, et le critère de fin d'ACAL562 n'est pas tenu quand la table ne porte pas l'égout.
  2. **(a).** `edges.ts::fusionnerAretesSaisies` (table vide = « pas de table », et (a2) une table changée) : les retraits société sont retirés du document, ou leur valeur y est changée, alors que la séance les a appliqués.
  3. **(b).** `roof-tool-pro11.ts` (handler `[data-facing]`, `addArea` et les voisins) + `edges.ts::fusionnerAretesSaisies` : un type re-déduit après la fermeture déplace le retrait dans le document seulement.
- **Optionnel.** `orientationDocument.ts::repartirSansSensChoisi` : retirer aussi `pitchedLocks.margin` (c).
