# Lot 26, écrans du calepinage : rapport de la session cloud

Branche `cloud/lot26-ecrans`, partie d'`origin/lot25/pli-2` (7a54110870), tête d00a3a88a9 · 15/12/2026.
Rien de coché, aucun plan modifié, aucune PR, aucun golden, `contract_samples`, liste d'exceptions ni `*.baseline.json` modifié.

## En bref

| tâche | état | commits | cochable ? |
|---|---|---|---|
| ACAL1917 (+ clause d'ACAL1514) | PARTIEL : le code dit tout ce qui est servi ; le % de la carte non choisie n'existe pas côté serveur | e9e81cbc09 | non, demande au serveur ci-dessous |
| ACAL1193 | déjà faite en rendu (17 contrôles pour 22 au plus) ; test ajouté | b7854f94b3 | non : la mesure sur la pile et la base restent à relever, et voir l'alerte ci-dessous |
| ACAL1643 | barres déjà en largeur relative ; test ajouté | 9e04642ef5 | clause des barres : oui après capture ; clause « chiffres clés » non regardée |
| ACAL1644 | corrigée (refus en mots, champs à 44 px par classe) | e770794401, d00a3a88a9 | après vue à l'écran (hauteurs réelles, « 10 / 14 / 80 » entiers) |
| ACAL1655 | corrigée pour la liste fermée ; 2 phrases de même famille restent, tenues par un golden | 09628c9f5c, 848dc16b19, b916f4ff06 | après la suite Django en CI |
| ACAL1828 | les 4 écarts déjà tenus ; garde des jetons complétée | 62cef2fa3b | verdict FIDÈLE dû au poste |
| ACAL1831 | les 4 écarts déjà tenus ; aucun commit | aucun | verdict FIDÈLE dû au poste |
| ACAL1824 | garde existante complétée (sommets du toit cadré) ; NON JOUÉE | 13c55dc7e1 | non : « rouge sur la tête » à constater au poste |

Contrôles sur la tête : vitest `src/features/calepinage` 123 fichiers, 3 156 tests verts ; `apps/web` `consommationMois.test.ts` 22/22 ; `node --test` `themeAtelier`, `e2eHooks`, `budget` verts ; eslint 0 sur les fichiers frontend changés ; `MotifsEnFrancaisDeMetierTest` 7/7 joué sans base (réglages Django minimaux). Non joués : la suite Django avec base, toute spec Playwright, tout rendu à l'écran.

Écart à la consigne « un commit par tâche » : ACAL1644 et ACAL1655 en ont deux et trois, parce que le relecteur neuf a fait reprendre les deux tâches après leur premier commit (branche déjà poussée, pas de réécriture d'historique).

## Par tâche

### ACAL1917, avec la clause restée d'ACAL1514
- Déjà tenu : panneaux et kWc des deux cartes à l'ouverture et au rechargement.
- Corrigé (`frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.jsx::CombienDePanneaux`, une lecture `partDeLaTaille(kwc)` sur `couvertureServie`) : la carte dont la taille est celle de la part servie dit « ≈ N % de la consommation » ; l'autre dit « part de la consommation non calculée pour cette taille (calculée pour X kWc) ». Avant : rien sur « Le plus de panneaux » à l'ouverture.
- Tests : `frontend/src/features/calepinage/ComparerModules.test.jsx::ACAL1917 — rechargement sur « Le plus » : les deux cartes disent panneaux, kWc et part de la consommation` et `::ACAL1917 — ouverture sur « Couvrir la facture » : « Le plus de panneaux », non choisie, dit aussi ses trois chiffres`. Rouge avant : « Received: Le plus de panneaux20 panneaux · 14,20 kWc » (aucune part).
- RESTE, et c'est la clause : une seule des deux cartes peut avoir son pourcentage à un instant donné. `chiffrage.couverture_pct` n'est servi qu'au kWc de la conception ; `cible_factures` ne porte aucune part ; l'écran n'a pas de série horaire pour la calculer.
- **Demande exacte au serveur :**
  1. `GET calepinages/<pk>/cible-factures/` sert en plus `cible_factures.couverture_pct = {valeur, unite: '%', etat}`, à la taille des factures, gardée quand la conception est relancée sur une autre pose ;
  2. une lecture de la part à une taille donnée pour « Le plus de panneaux » (taille mesurée par l'outil de pose) : `GET calepinages/<pk>/couverture/?kwc=<x>` → `{kwc, couverture_pct: {valeur, etat}, motif}`. Le calcul existe (`apps/calepinage/services/cible_couverture.py::_couverture_pct`) mais n'est servi que par le balayage asynchrone par objectif. Le contrat (`contract_samples`) d'abord.
- À savoir pour le pli : `cloud/reprises-ecrans` modifie le même composant (ACAL1829, légende ; ACAL1514, phrase « à recalculer »). Ce commit REMPLACE la phrase « à recalculer » : au pli, garder la version du lot 26 pour `CombienDePanneaux` et son test.
- Facultatif relevé : le même kWc écrit « 14,20 kWc » et « (calculée pour 14,2 kWc) » sur une même carte.

### ACAL1193
- Déjà tenu : 1 onglet au niveau essentiel (`parcoursGuide.js::ESSENTIELS`), Dossiers et Approbation ouvrables en expert, rien supprimé.
- Test ajouté : `frontend/src/features/calepinage/documents/PanneauDocuments.test.jsx::ACAL1193 — niveau essentiel (mode expert éteint) : mêmes contrôles que la mesure d'écran (désactivés compris), au plus 22` : 17 contrôles comptés. Mutant (`{vueExpert}` toujours rendu) : rouge « 75 contrôles visibles (22 au plus) ».
- Maquette v2 (`maquettes-v2/Documents.dc.html`, D-ACAL-233) : 24 contrôles comptés hors coque, pas 22 (le 22 est le compte de la v1). Phrase proposée : « au plus 24 contrôles dans son panneau (la maquette v2 en dessine 24) ».
- **Alerte du relecteur, lue dans le code, à confirmer sur la pile avant de cocher :** en mode guidé, Documents est une étape pleine (`.cal-coque-plein`) ; la mesure d'écran compte les contrôles de `cal-panneau-etape` et `cal-onglet-panneau`, que cet écran ne monte pas. La base `mode_guide.par_etape.documents` (38 aujourd'hui) pourrait donc « baisser » vers 0 pour une mauvaise raison. La mesure doit viser le conteneur de l'étape pleine.
- Non testé : un groupe de « Prêt à envoyer ? » ouvert (il ajoute des « ? »).

### ACAL1643
- Déjà tenu : `apps/web/src/scripts/roofPro11/consommationMois.ts::htmlBarres` pose `flex: 1 1 0; min-width: 0` sur chaque barre, conteneur à 100 %.
- Test ajouté : `consommationMois.test.ts::ACAL1643 — barres en largeur relative` (lit le style des barres rendues). Mutant `width:40px` : rouge. Il double en partie un test existant.
- Reste : la clause « les chiffres clés du panneau ne se chevauchent plus » n'a pas été regardée (autre fichier) ; captures 1440 × 900 et 375 px au poste (calepinage 1997, 3 mois saisis).

### ACAL1644
- Déjà tenu : champs d'appareil et De / À / Jusqu'à par `Champ` (`min-h-11`), un par ligne ; cases « hors réseau » / « groupe » sur un libellé à 44 px ; table chemin → mots.
- Corrigé : les champs simples de `PanneauBatterie.jsx` passent à 44 px ; tout refus réel du serveur sort en mots (`PanneauBatterie.helpers.js::refusEnMots`). Inventaire des refus de `services/batterie.py` et `services/batterie_declaration.py` : fenêtres (illisible, heures, recouvrement), état de charge visé, durée de secours, appareils, part et plafond effaçables, les trois champs de coupures (avec la question de l'écran : « De combien d'heures ? »…), réserve nue + appareils. Un refus inconnu reste visible en clair ; avec une clé technique dedans, phrase générale « Ce champ est refusé par le serveur : corrigez la saisie. ».
- Tests (`frontend/src/features/calepinage/atelier/PanneauBatterie.test.jsx`) : `refus de la forme réelle du serveur`, `un chemin inconnu de la table ne s'affiche jamais brut`, dix formes en `it.each` « refus réel du serveur », `chaque champ de la déclaration … hauteur tactile de 44 px`. Rouge avant la reprise : 9 échecs ; le mutant « retirer `startsWith(libelle)` » est maintenant rouge.
- Deux tests existants réalignés au titre de D-ACAL-228 (ils exigeaient le chemin brut ou la clé `seuil_effacement_kw`).
- Reste : hauteurs réelles et « 10 », « 14 », « 80 » entiers à 1440 et 375 px (la garde est par classe : jsdom ne rend pas la mise en page) ; les refus de `services/electrique.py` ne sont pas inventoriés ; la reprise d00a3a88a9 n'a pas été relue par un second relecteur.

### ACAL1655
- Déjà tenu : aucune des phrases de la liste fermée ne sort plus des textes servis ; `ombrage_diffus.py` et `diodes.py` inchangés.
- Corrigé dans `chaine_pertes.py` (6 lignes, en place) : « GAIN », « PLURIANNUEL (CALX178) », « demandée NUE », « SON pas », « RÉCENTES » ; dans `etapes/qualite_module.py` : « pour être VUE » → « pour être visible ».
- Test : `backend/django_core/apps/calepinage/tests/test_calx141_contrat_cascade.py::MotifsEnFrancaisDeMetierTest` (7 cas, lus sur les textes réellement servis). Six mutants posés et remis, tous rouges (GAIN, PLURIANNUEL, NUE, SON, RÉCENTES, VUE).
- RESTE, non touché parce que le golden `tests/golden_simulation/cascade_pluriannuelle_casablanca.json` recopie ces textes (l.323 et 466, clé `motif_omission_non_compare`) : « pour être VUE » dans `etapes/neige.py` l.56 ; « elle ferait passer un chiffre du logiciel pour une donnée constructeur » dans `etapes/mppt.py` l.82. Aussi relevés : « HORS CHAÎNE » (`AVERTISSEMENT_HORS_CHAINE`, assertionné par `test_acal_pertes_preseance.py` l.156), « (pvcalculation=0) » dans un texte servi, le motif de `spectral` hors du format « non calculé : cause ».
- Non joué : la suite Django avec base ; flake8 (absent ici, `py_compile` seul).

### ACAL1828
- Les quatre écarts sont tenus par le code : carte assombrie (`apps/web/.../underlay.ts::peintureFondSelonTheme`, saturation −0,15, luminosité 0,94, suivi du thème par `mapDraw.ts`) ; étape active `#e2b54a` / `#0c1335` ; « Générer le devis » `#f3f5fb` texte bleu nuit ; panneau `#121a3f` rayon 20, bandeau `rgba(12,19,53,.82)` flouté. Vérifié par le relecteur contre `maquettes-v2/ToitSombre.dc.html` (écarts 3 et 4).
- Test ajouté : deux jetons non gardés (`--cal-marine`, `--cal-marine-texte`) entrent dans `frontend/src/features/calepinage/themeAtelier.test.mjs` (table `JETONS_V2`). Mutant (`--cal-marine` sombre remis à 12 19 53) : rouge « --cal-marine (sombre) ». Mutant de la carte (`raster-brightness-max` à 1) : rouge sur le test existant d'`underlay.test.ts`.
- Reste : planche v1 | v2 | réel et verdict au poste ; lisibilité sur photo réelle (pas de clé de fond de carte sur la pile de revue).

### ACAL1831
- Les quatre écarts sont tenus (`frontend/src/styles/calepinage/53-etape-electrique.css`, classes `csch-*`) : carte rayon 22 sur quadrillage 22 px, titre 18 px, boîtes `rx` 16 / bande 18 avec filet à 14 % et ombre douce, « Télécharger (PDF) » 52 px rayon 14 graisse 700. Vérifié par le relecteur contre `maquettes-v2/Schema.dc.html`. Test existant `EtapeSchema.test.jsx` vert (24/24).
- Écarts restants pour le relecteur au poste, avec leur correction chiffrée : bouton DXF `padding 0 18px`, graisse 700, filet 14 % → maquette 20 px, 600, 18 % (le PDF y perd environ 4 px : mesurer avant) ; « Cartouche » collé à la légende (0 px, maquette environ 25 px, règle `.cel-section` hors des `csch-*`, relevé R48 non rejoué) ; dimensions 916 × 796 non vérifiables ici (la hauteur dépend du bandeau « Site non localisé »).
- La ligne « Câbles » sans norme électrique est corrigée sur `cloud/reprises-ecrans` (444e9fdcf6), pas ici.

### ACAL1824
- Un bloc « K-COUCHE-FIXE » existait dans `frontend/e2e/calepinage-mesures-ecran.spec.js` (helper `recouverts`, trois tailles, étapes Toit et Panneaux, Horizon, relevé après Terminer, vue client).
- Ajouté : `sommetsDuToitRecouverts` (chaque sommet du contour projeté à l'écran ; l'élément au-dessus doit être la carte ou un descendant), aux étapes Toit et Panneaux, aux trois tailles.
- NON JOUÉE (pas de pile) : la spec se charge (`--list`, 15 tests), eslint 0. Au poste, depuis `frontend` : `npx playwright test e2e/calepinage-mesures-ecran.spec.js -g "K-COUCHE-FIXE"` ; mutant : retirer la zone réservée d'ACAL1812, elle doit rougir.
- Limites lues par le relecteur : faux vert possible (un contrôle de carte flottant est DANS le conteneur de la carte ; une pièce en `pointer-events: none` est invisible pour `elementFromPoint`) ; faux rouge possible si la caméra ne cadre pas le toit (étape Panneaux, 390 × 664).
- Non couvert de la matrice : le message hors ligne de l'atelier et « Pas de réseau » du relevé, le voile de geste, le thème sombre. Repères manquants (non ajoutés) : message hors ligne, voile de geste, sommets du toit. Fréquence de la spec : ni `E2E_HOOKS.md` ni les workflows ne la nomment.

## Relecture neuve (opus)
Rapport complet relu avant de rendre la main : 3 points bloquants, tous repris (ACAL1644 : deux refus réels sortaient encore avec une clé technique → d00a3a88a9 ; ACAL1655 : test qui ne gardait que 2 corrections sur 5, et phrase de `qualite_module.py` sans test → b916f4ff06). Les deux reprises n'ont pas été relues une seconde fois. Verdicts du relecteur : ACAL1828 et ACAL1831 « déjà tenues » confirmées ; ACAL1917 juste mais non finie ; ACAL1193 à confirmer sur la pile.
