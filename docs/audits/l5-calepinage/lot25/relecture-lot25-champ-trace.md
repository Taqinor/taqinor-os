# Relecture adverse — lot25/champ-trace
Tête relue : 09753ecab2 · base : origin/dev-lot25 2909ce1b8b (une seule base de fusion) · 15/12/2026
Tâches visées : ACAL2073 (D-ACAL-264 « garder le contour ») ; « J1 » (contour tracé tourné selon l'azimut). Texte de la critique J1 introuvable dans docs/audits (git grep sur toutes les refs) : J1 jugé d'après les messages de commit.
## Exécuté
- vitest ModeTerrain.test.jsx + useAtelierBoot.test.js : 65/65 verts ; `node --test e2eHooks.test.mjs` : 3/3 ; eslint des 8 fichiers touchés : 0 erreur.
- Mutants (arbre jetable, remis propre) : contourVersRangees = identité → 7 rouges ; versCarteDepuisRangees = null → 1 rouge ; useAtelierBoot `sol = false` → 3 rouges ; documentSurfacePose sans `vertices` → 7 rouges.
- Jeu « ancien format » : champ tracé 40 m (est) × 12 m (nord) par `creerChampSol`, azimut 180/90/135/270. Demande produite par
  `demanderPlanSurfaceDepuis` de dev-lot25 ET de la branche, passée au VRAI moteur Python (`calepinage_json`, venv, sans base) :
  ancien code 136 modules à tous les azimuts (rangées est-ouest) ; branche 136 (180°), 126 (90°/270°), 90 (135°).
- Puis chaque plan relu par les fonctions de la branche (vitest ad hoc ; scripts et sorties dans scratchpad/j1) et par la planche serveur (Python).
## Réponse à la question centrale (champ tracé enregistré AVANT le lot, azimut ≠ sud)
- Rien ne marque le repère d'un plan (aucune clé de version/repère) ; aucune migration ; la lecture n'est pas tolérante : 2D décide sur `kind` + `vertices` + azimut saisi.
- (a) 2D mode terrain : les tables de l'ancien plan (rangées est-ouest) sont tournées de -azimut : 192/272 coins hors contour à 90°/270°, 152/272 à 135° ; à 180° 0/272.
  Sur dev-lot25 ce dessin était déjà faux (206/272 hors contour, rectangle non centré) : faux avant, faux autrement après (rangées dessinées nord-sud alors que le plan stocké est est-ouest).
- (b) 3D (atelier et page client, même `scene3d`) : non touchée par cette branche → ancien plan juste (0/272), mais un plan NOUVEAU (calculé tourné) y sort du contour (180/252 coins à 90°).
- (c) planche PDF : ancien plan juste (0/136) ; plan nouveau faux (voir B2).
- Panneaux déjà posés : ni nombre ni production ne bougent tant qu'on ne recalcule pas (`pans_poses::_pan_de_surface` lit `engine.modules` et `rowAzimuthDeg`, la même valeur que l'écran).
  « Enregistrer » sans recalcul garde les anciennes tables à l'identique (vérifié) : pas d'écrasement silencieux, mais le dessin faux reste. Au recalcul : 136 → 126 ou 90 modules, kWc 97,92 → 90,72 ou 64,8 (module fictif 720 Wc).
- Sources de l'orientation : 2D = saisie du formulaire (relue de `rowAzimuthDeg`, plan invalidé si on la change) ; 3D et planche = rien (cette branche) ; serveur = `rowAzimuthDeg`. Pas la même règle partout.
## Bloquant
- B1 — jumeau 3D oublié : `apps/web/.../poseSurfaces.ts::construireChampSolPose` pose les tables d'un champ tracé calculé par cette branche dans le repère est/nord :
  à 90° 180/252 coins de tables hors du contour, à 135° 100/180 (scratchpad/j1/3d-base.json, code 3D identique ici). Atelier ET page client (viewerFullBoot → scene3d). Corrigé par lot25/champ-trace-3d : ne pas fusionner celle-ci seule.
- B2 — jumeau planche oublié : `backend/.../services/planche.py::_surfaces_de_pose` dessine `contourM` (original, est/nord) et `engine.tables` (repère tourné) sans rotation :
  plan nouveau à 90° = 90/126 coins de tables hors contour, et les cotes d'ensemble passent de 40 × 12 m à 40 × 39,2 m (chiffre faux imprimé sur le PDF de pose).
  Preuve : `venv/bin/python -I scratchpad/j1/planche.py` → « NOUVEAU az=90 tables=63 coins_hors_contour=90/126 etendue=(-20.0,-19.6,20.0,19.6) ».
- B3 — données existantes relues dans le mauvais repère : `ModeTerrain.helpers.js::vueDuChamp` (via `versCarteDepuisRangees`) tourne un plan calculé AVANT le lot (atelier dev-lot25, contour non tourné) :
  192/272 coins hors contour à 90°, sans aucun message invitant à recalculer. Il faut un marqueur de repère sur `engine` (ou une relecture tolérante / un « recalculez »), le même pour 2D, 3D et planche.
## Facultatif
- Le test 2D J1 n'utilise qu'une table fictive (`cx 0, cy 0`) : il ne vérifie pas que les tables tombent dans le contour.
- L'ancien test « taux du rectangle » est remplacé : conforme à D-ACAL-264, pas un affaiblissement.
- `cal-devis-signe` ajouté au contrat des repères e2e : hors tâche, sans risque.
## Non vérifié
- Ombrière et façade tracées : contour envoyé tel quel, rangées toujours le long de x quel que soit l'azimut (même défaut J1, non traité, non mesuré).
- Devis déjà envoyé lié à un champ recalculé (les chiffres changent au recalcul) : chemin de resynchronisation non relu.
- Pas de rejeu navigateur ; `tsc` d'apps/web non lancé (pas d'eslint configuré dans apps/web).
A REPRENDRE:
- B1 3D non mise à jour (fermée seulement par champ-trace-3d)
- B2 planche PDF : tables hors contour et cotes fausses pour un champ tracé non plein sud
- B3 plans enregistrés avant le lot relus tournés, sans marqueur ni migration
