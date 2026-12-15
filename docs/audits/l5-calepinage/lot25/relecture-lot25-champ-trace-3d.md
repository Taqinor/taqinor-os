# Relecture adverse — lot25/champ-trace-3d
Tête relue : dd5d4f37b0 · base : origin/dev-lot25 2909ce1b8b · 15/12/2026
Contient lot25/champ-trace (09753ecab2 ancêtre, vérifié `git merge-base --is-ancestor`) : tout ce qui est dit de champ-trace vaut ici.
Ajoute 2 commits (7be9882f56, dd5d4f37b0), 2 fichiers : `apps/web/.../poseSurfaces.ts` (+45) et son test (+104).
Tâches visées : « J1 » (3D d'un champ tracé ; couverture d'ombrière). Texte de la critique J1 introuvable dans docs/audits.
## Exécuté
- vitest apps/web poseSurfaces.test.ts : 81/81 ; vitest frontend (fichiers de champ-trace) : 65/65 ; eslint frontend : 0 erreur ; eslint apps/web : pas de configuration (non applicable).
- Mutants (remis propres) : `retourCarte` → null : 3 rouges ; retrait de la compensation de la couverture d'ombrière : 3 rouges ; ordre de rotation 'ZXY' → 'XYZ' : 1 rouge (135°).
- Jeu « ancien format » (champ tracé 40 × 12 m, plan du VRAI moteur Python calculé avec la demande de dev-lot25) et « nouveau format » (demande de la branche),
  rendus par `construireMaillagesPose` dans l'arbre de la branche et dans celui de dev-lot25 (vitest ad hoc, sorties scratchpad/j1/3d-*.json, rect3d-*.json).
## Réponse à la question centrale (champ tracé enregistré avant le lot, azimut ≠ sud)
- (b) 3D atelier ET page client (`viewerFullBoot` → `scene3d` → `construireMaillagesPose`) : dev-lot25 0/272 coins de tables hors contour ; branche 192/272 à 90° et 270°, 152/272 à 135° ;
  les tables tournent (axe (1,0) → (0,1) à 90°) et sortent du champ. 180° : inchangé, au bit près.
- (a) 2D et (c) planche : voir la relecture de champ-trace (2D tourne aussi l'ancien plan ; planche juste pour l'ancien plan, fausse pour le nouveau).
- Nombre et production inchangés tant qu'on ne recalcule pas ; aucune migration, aucun marqueur de repère, aucune relecture tolérante.
- 2D et 3D ne décident pas sur la même source : 2D tourne seulement un champ TRACÉ (`estSurfaceTracee` : `vertices` ≥ 3), 3D tourne tout `kind === 'sol'` non plein sud (`retourCarte`). Planche : jamais.
## Bloquant
- B1 — régression 3D sur les plans existants : `poseSurfaces.ts::retourCarte` / `volumesTables` tournent de -azimut des tables calculées avant le lot dans le repère est/nord.
  Preuve : 3d-base.json « ANCIEN az=90 : 0/272 » contre 3d-ct3d.json « ANCIEN az=90 : 192/272, axeTable0 [0,1] ». Visible par le client (page de proposition 3D).
- B2 — régression 3D sur un champ NON tracé (rectangle largeur × profondeur du mode terrain, cas courant, données neuves comprises) :
  `retourCarte` ne teste pas `vertices`, il tourne les tables d'un rectangle déjà dans le repère des rangées alors que l'emprise ne tourne pas.
  Preuve : rectangle 20 × 10 m, azimut 90°, plan du vrai moteur (34 modules) : dev-lot25 « 0/68 coins hors emprise », branche « 68/68 » (rect3d-*.json). Aucun test de la branche ne couvre ce cas.
- B3 — hérité de champ-trace, non corrigé ici : planche PDF (`planche.py::_surfaces_de_pose`) sans rotation, tables hors contour et cotes 40 × 39,2 m au lieu de 40 × 12 m pour un plan nouveau à 90°.
- B4 — hérité : 2D du mode terrain relit l'ancien plan tourné (192/272 coins hors contour à 90°), sans marqueur ni invitation à recalculer.
## Facultatif
- Couverture d'ombrière : la compensation garde la direction de pente (Rz(-az)·Rx·Rz(az), axe de pente inchangé, raisonnement non exécuté) ; le test n'essaie que l'inclinaison 0.
- `retourCarte` recopie la règle « 180° ou non saisi = identité » de `ModeTerrain.helpers.js::azimutDeRotation` au lieu de la partager : deux règles à tenir alignées.
## Non vérifié
- Ombrière et façade tracées : rangées toujours le long de x quel que soit l'azimut (défaut J1 laissé, déclaré par le commit).
- Devis envoyé lié à un champ recalculé ; rejeu navigateur ; `tsc` d'apps/web.
A REPRENDRE:
- B1 3D : anciens plans tracés non plein sud tournés hors du contour (atelier et page client)
- B2 3D : champ rectangle non tracé non plein sud, toutes ses tables hors de l'emprise
- B3 planche PDF non mise à jour (hérité)
- B4 2D : anciens plans relus tournés (hérité)
