# Preuves P43 (relecteur v2, 2026-12-05)

Pile de revue (front 5251, API 8041), compte anon_admin, Chromium Playwright 1440 x 900, clair, mode Expert. Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/P43/`.

## Montage
- Lead d'essai « Preuve-P43 essai … » (id 1655). Calepinage 382 « Preuve-P43 A » = duplication (API) du calepinage 355 (6 panneaux, complet, simulé), rattaché au lead 1655. Les ids cités par les tâches (1931, etc.) n'existent pas sur la pile.
- Un lead ne porte qu'un calepinage ouvert (409 à la 2e duplication) : un lead par cas.

## Tableau (écrit au fur et à mesure)

| id | verdict | clauses vues | capture |
|---|---|---|---|
| ACAL1405 | PROUVEE | Calepinage 382, Expert. Saisie date 2025-03-14, source « Orthophoto communale », provenance « mesurée au télémètre » puis hauteur 6, Enregistrer (« Enregistré à 07:53 »), rechargement : `#rp9-image-date`=2025-03-14, `#rp9-image-date-source`=Orthophoto communale, `#rp9-shade-height`=6,0, `#rp11-bat-source`=mesurée au télémètre ; sous le champ « Hauteur saisie : 6,0 m (mesurée au télémètre). » | `a1405_relu_hauteur.png`, `a1405_relu_date.png` (script `a1405c.mjs`) |

Remarque 1405 (hors verdict) : si la hauteur est saisie AVANT la provenance, elle est refusée (champ vide) avec la bulle « Hauteur non enregistrée — champ « Provenance de la hauteur » à renseigner » ; l'ordre n'est pas évident, la bulle l'explique (`a1405_saisie.png` avait été pris dans cet état).
