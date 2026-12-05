# Fiche d'invariant — classe `K-PLANCHER-TACTILE-ECRASE`

- **Invariant** : « Sur écran tactile, une cible déclarée `min-h-12` / `min-h-14` mesure 48 / 56 px ; le plancher global de 44 px ne rabote jamais une cible plus haute. »
- **Née de** : T1-F1-019, T1-acc-AVIS31 ; même racine dans T1-acc-AVIS22 écart 1 et T1-acc-AVIS23 écart 2 (classés ailleurs pour leur autre écart).
- **Cause lue** : `frontend/src/styles/deploy/01-base.css`, bloc `@media (pointer: coarse) { button, [role="button"], … { min-height: 44px } }`, importé HORS couche par `frontend/src/index.css` ; Tailwind v4 range ses utilitaires dans `@layer utilities`, plus faible qu'une règle hors couche.
- **Où il peut être violé** — `git grep -nE "min-h-1[24]\b" ca90980e3 -- 'frontend/src/pages/visites/*.jsx' frontend/src/features/crm/workspace/VisiteTab.jsx` : 45 lignes (toutes rabotées à 44 px sur tactile aujourd'hui) ; à l'inverse `min-h-(0..10)` sur un bouton : 14 lignes (descendraient sous 44 px après la correction — à relire par AVIS48).
- **Matrice** (cible × condition) :
  | Cible | souris (fine) | tactile (coarse) | texte 200 % |
  |---|---|---|---|
  | « Vérifier et terminer » (min-h-14) | tient | casse (44, AVIS22) | à mesurer |
  | « En route » Ma journée (min-h-14) | tient | casse (44, AVIS23) | à mesurer |
  | Signature : Effacer / Enregistrer / Compte rendu (min-h-12) | tient | casse (44, AVIS31) | à mesurer |
  | Bouton sans min-h | n/a — 40 px voulu | tient (44) | tient |
- **Garde** : `frontend/src/styles/structure.test.mjs` (le plancher est dans `@layer base`), AVIS48 ; preuve géométrique au rejeu WebKit (jsdom ne calcule pas les tailles).
- **Cible du tour suivant** : oui (mesure DOM K7 sur tous les écrans du périmètre). **Propriétaire** : deploy (`PLAN_AUDIT_DEPLOY.md`).
- **Ce qu'elle ne couvre pas** : les champs `Input` (40 px par `--control-h`) et les liens texte (20 px) — AVIS57.
- **Question de sortie** : oui pour le plancher ; non pour un nouveau lien texte trop petit → mesure K7 du relecteur.

## Partie b (consolidation T1-b)
- **Doublon** : T1-B1-007 a la même racine que T1-F1-019 (plancher tactile hors couche) → couvert par AVIS48. Complément Ma journée (boutons « Y aller » / « Google Maps » fusionnés en une commande Itinéraire ≥ 48 px) dans AVIS323.
