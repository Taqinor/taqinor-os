PRÊT À JUGER a6f1a1d9ad

# Lot 91 — cloud B (écran) : rapport

Liste fermée : M0 (ACAL700), M1 = B79, M2 = B76, M3 = B77, M4 = B80, M5 = B78, M6 = B81.

Branche `lot91/cloud-b-ecran`, tirée de `origin/dev-lot90` (`e9cde341e3`). Cette base ne portait pas encore `fc012b8db4` ni
`a622ef1f0f` : ma branche du lot 90 (`e79d92c1c5`) y est donc fusionnée. Trois messages de commit disent « lot 90 » : ces commits ont
été écrits avant le gel et reportés ici (B77 à B80). Ils ne sont pas sur la branche du lot 90.

## M0 — ACAL700, résultat incomplet : phrase de la maquette

- **Phrase** : « C'est un plafond : 3 pertes ne sont pas encore comptées. Le chiffre réel sera plus bas. », mot pour mot
  `maquettes-v2/ResultatsIncomplet.dc.html`, ligne 84. Au singulier : « 1 perte n'est pas encore comptée. »
- **Inchangé** : les autres blocs, dont la ligne « et N autres … pertes manquantes » et « Renseigner les N pertes manquantes »
  (texte servi par le serveur).
- **Tests** : `PanneauProduction.test.jsx`, plus `DiagrammePertes.test.jsx` et `EtapeResultats.test.jsx`, qui citaient la même phrase ;
  ce mot seulement. 5 rouges sans le correctif, 358 verts avec. Le libellé du rejeu `lotC-resultats-bureau.mjs` suit.
- **Geste** : dossier à résultat incomplet, étape Résultats, carte sombre du haut.

## B76 — vue client au téléphone, dossier 773 à 44,6 % : corrigée

- **Commit** : `979aedb6c5`.
- **Cause** : ce n'est pas la forme du toit. Le code ne reconnaissait un téléphone que si la carte était PLUS HAUTE que large. Sur un
  dossier déjà simulé, la feuille des chiffres monte (361 px sur 773, d'après `L90H-6.md`) : la carte, qui s'arrête à la feuille, est
  alors plus basse que large (environ 390 × 387). La largeur minimale de 84 % était perdue et la hauteur bornait la maison.
- **Correctif** : le téléphone se reconnaît à la largeur seule (`cadrageToit.ts`).
- **Test** : `cadrageToit.test.ts`, « B23 / B59 », hauteur 387 ajoutée aux six formes. Sans correctif : 6 rouges, de 45 à 71 % de la
  largeur. Avec : 51 verts.
- **Non vérifié** : la hauteur de 387 px est DÉDUITE de la fiche ; je n'ai pas le dossier 773 et la 3D ne démarre pas ici.
- **Geste** : dossier 773, 390 × 844, « Montrer au client » : la maison prend 80 à 95 % de la largeur.

## B77 — tablette, étape Panneaux sans simulation : corrigée

- **Commit** : `7cc0aef290`.
- **Cause** : chaque phrase d'état prenait sa propre rangée, et les raisons (« simulation en attente ») élargissaient les cases, ce qui
  rejetait le « ? » seul sur une rangée de plus.
- **Correctif** : à la tablette, les mots reviennent à la ligne dans leur case (jamais un nombre). Les phrases d'état (à refaire, en
  cours, incomplète, deux tailles, non raccordés, hors ligne) passent derrière le bouton, qui devient « ! » et nomme chacune. Restent
  toujours visibles : « Aucune production simulée » et l'échec de lecture avec « Réessayer ».
- **Test** : `calepinage-mesures-hauteurs.spec.js`, « B77 ». Mesuré avant : 113 px, deux rangées. Après : une rangée, 84 px au plus,
  aussi avec les textes les plus longs.
- **Non vérifié** : le « ! » n'a été vu sur aucun dossier réel ; la fiche ne dit pas quelles phrases portait celui à 193 px.
- **Geste** : 1180 × 820 au doigt, dossier non simulé, étape Panneaux ; toucher « ! » pour lire les phrases.

## B78 — étape Résultats à 1280 × 720 : corrigée

- **Commit** : `7cc0aef290`.
- **Initiales** : voulues. `Resultats.dc.html` écrit J F M A M J J A S O N D.
- **Cause** : sous 760 px de haut, la zone n'est plus un conteneur mesuré ; `100cqh` valait toute la fenêtre et la rangée prenait 434 px.
- **Correctif** : à cette taille, tuiles serrées et rangée calée sur la hauteur visible. Bas des initiales : 802 px avant, 581 après.
- **Test** : même spec, « B78 » : douze initiales visibles avec un et deux bandeaux, tracé d'au moins 150 px.
- **Geste** : 1280 × 720, dossier simulé, étape Résultats : les douze initiales se lisent sans défiler.

## B79 — fenêtre de révision cachée par l'avis : corrigée

- **Commit** : `dfdef46546`.
- **Correctif** : l'avis « La version… est créée » passe après la fermeture de la fenêtre, y compris si l'on choisit de rester.
- **Test** : `reviserDevis.test.jsx`, test « lot 90 » : l'ordre fenêtre puis avis est vérifié pour les deux réponses.
- **Geste** : réviser un devis envoyé : total et boutons dégagés, l'avis paraît ensuite.
- **Motif d'une ligne retirée (D-ACAL-387)** : la fenêtre dit « Faisait double avec « … » » sous la ligne retirée, au-dessus de sa
  quantité et de son prix. Même test, nourri de la réponse décrite par `test_d_acal_387…` : rouge sans le correctif, vert avec.

## B80 — éditeur de devis, catalogue en 502 : corrigée

- **Commit** : `4f2c06c07f`.
- **Correctif** : un bandeau dit « Le catalogue des produits n'a pas pu être lu. Les lignes du devis sont gardées telles quelles. »
  avec « Réessayer ». Les lignes gardent leur désignation ; la recherche dit l'échec au lieu de « Aucun produit ».
- **Test** : `DevisGeneratorEditionAtomique.test.jsx`, « B80 ».
- **Garde déplacée** : `LeadDevisPanel.wiring.test.mjs` lisait la lecture paginée dans `DevisGenerator.jsx` ; elle l'exige maintenant dans
  `useCatalogueProduits.js`, et interdit toute lecture directe dans le générateur.
- **Témoins recapturés, changement voulu** : `gestes-autofill-residentiel.txt` et `gestes-recalcul-dimensionnement.txt`. Une ligne dont
  le produit n'est pas dans le catalogue lu montre sa désignation au lieu de « — Produit — » (14 lignes par témoin, rien d'autre).
- **Geste** : bloquer une page de `stock/produits/`, ouvrir un devis, puis « Réessayer ».

## B81 — deux constats

- **« Impossible de charger » avec « Générer le devis » : corrigé** (`185cc5d3cb`). La lecture du contexte échoue seule ; les Résultats
  viennent d'une autre requête et s'affichent. Sans contexte, l'atelier ignore le devis lié et proposait d'en générer un. Le bouton
  n'est plus offert tant que le contexte n'est pas lu ; « Réessayer » reste. Test : `ToitureDesign.calepinage.test.jsx`, « H1 —
  chargement raté », rouge sans le correctif. L'origine de la panne vue une fois sur 992 n'est pas établie.
- **148 panneaux annoncés, aucun dessiné : donnée d'essai, aucun code changé.** L'exemple du contrat `roof_layout_v2.schema.json`, posé
  par l'API (`poserToitParApi`), donne exactement 148 : 146 sont un simple nombre sur des surfaces de pose, sans dessin, et les
  panneaux des pans ont leur origine à environ 8 km du toit tracé. Reproduit ici avec ce document. Que 1077 vienne de ce document est
  DÉDUIT du compte identique, à confirmer sur le dossier.

## Contrôles joués

- `frontend`, toute la suite vitest, sur `a6f1a1d9ad` (base `dev-lot90` à jour) : 18 467 verts, 1 205 fichiers ; `npm run lint` : 0.
- `apps/web`, construction puis toute la suite, sur `979aedb6c5` : 11 742 verts, 366 fichiers.
- Playwright Chromium, sur `979aedb6c5` : `calepinage-mesures-hauteurs` 9 verts ; `calepinage-mesures-ecran` 44 verts ;
  `calepinage_tactile` vert en deux passages (l'essai WebKit est sauté, WebKit n'est pas installé ici).
- Un premier passage tactile avait rendu 16 rouges : ma base locale n'avait pas les tables apportées par la nouvelle base du lot
  (`onboarding_priseenmain…`). Base complétée, tous verts.
- B79 et B80 : tests rejoués avec les fichiers d'avant, 2 rouges ; avec le correctif, verts.
- Aucun Python modifié. Rien pour cloud A.
