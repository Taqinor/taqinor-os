# Relecture adverse — lot25/telephone
Tête relue : 5bbfbd092e · base : origin/dev-lot25 2909ce1b8b · 15/12/2026
Tâches visées : ACAL1813 (voile « deux doigts » visible sans geste, commit 879a556637), ACAL1982 (pastilles et légende qui couvrent
le toit sur téléphone, commit 5bbfbd092e). Aucun golden, aucune liste d'exceptions, aucun `contract_samples` touché (`git diff --stat`).
## Exécuté
- frontend : `vitest run EtapeToit.test.jsx` 84/84 ; `node --test src/**/themeAtelier.test.mjs` 32 pass / 0 fail ; eslint des 3 fichiers : propre.
- Mutant ACAL1982 (retirer l'appel `piecesDuTelephone` dans `cadrageZoneLibre.js::margesCouvertes`) : ROUGE (2 tests).
- Mutant ACAL1813/1982 CSS (retirer `opacity: 0` du voile ; remettre `max-width: calc(100% - 24px)`) : ROUGE (tests 31 et 32).
- Appelant réel lu : `margesCouvertes` sert `usePlanALEntreeDEtape` (recadrage à 0 / 1,5 / 4 / 8 s), `useAtelierBoot` et `useAtelierVues`.
  Les cinq sélecteurs ajoutés existent dans le DOM réel : `cal-sur-carte-resume` (EtapeToit), `cal-pan-puce`, `cal-carte-soleil`,
  `cal-pan-legende`, `cal-pan-lecteur` (EtapePanneaux), `cal-coque-statut` (BandeauxCoque), `cal-coque-sur-carte` (CoqueAtelier).
- Règle du voile : `.rp9-host #rp9-map .maplibregl-cooperative-gesture-screen:not(.maplibregl-show)` ; MapLibre 6.4.1 ne met
  `.maplibregl-show` que pendant le geste à un doigt : le voile reste donc atteignable quand il doit l'être.
- La vue client (HabillageClient) est rendue dans le même `.rp9-host` : la règle s'y applique aussi.
## Bloquant
- B1 (conformité au texte, ACAL1813) — plan.md l. 1803 demande un test ROUGE d'abord dans `frontend/e2e/calepinage_tactile.spec.js`
  (« chargement sans geste : voile invisible à 3 s ») et une preuve vivante (WebKit iPhone 13, captures à 3, 9 et 15 s). La branche
  ne livre qu'un test qui lit le TEXTE de la feuille CSS (`themeAtelier.test.mjs`) : il prouve que la règle est écrite, pas que
  le voile est invisible sur un téléphone (ordre de chargement de la feuille MapLibre, spécificité réelle, classe posée par
  `gestesCarte.ts` non vérifiés). Ni le spec e2e ni `gestesCarte.ts` ne sont touchés.
- B2 (conformité au texte, ACAL1982) — plan.md l. 1885 vise `58-telephone.css` et `BandeauxCoque.jsx` et demande la mesure de
  recouvrement en navigateur. La branche change `56-coque-responsive.css` et `cadrageZoneLibre.js`, preuve uniquement jsdom avec
  rectangles simulés. Avec les mesures du test lui-même (carte 120→600, haut couvert jusqu'à 139+8, bas depuis 236−8), la bande
  libre pour le toit fait environ 105 px sur 480 : le toit ne serait plus caché, mais l'utilisabilité réelle n'est pas démontrée.
  Réponse à la question posée : NON prouvé utilisable sur téléphone par l'appelant réel.
## Facultatif
- Étape Électrique : sa pastille est `cel-pastille`, non comptée dans `piecesDuTelephone` (jumeau, hors clause qui vise Panneaux/Toit).
- Une pièce qui apparaît après 8 s (légende ouverte tard) ne provoque pas de recadrage.
- Avant l'arrivée de la feuille MapLibre, le voile n'est pas stylé : à vérifier dans la preuve navigateur de B1.
- Le nouveau `top: 164px` (état vide) est un nombre fixe ; il dépend de la hauteur du bandeau au-dessus.
## Non vérifié
- Aucun navigateur ni appareil (pas de Playwright WebKit lancé) ; captures et mesures de recouvrement réelles absentes.
A REPRENDRE:
- B1 ACAL1813 : écrire le test e2e demandé (voile invisible à 3 s sans geste) et joindre la preuve WebKit iPhone 13.
- B2 ACAL1982 : mesure de recouvrement en navigateur réel (ou amender la tâche sur les fichiers visés) avant de cocher.
