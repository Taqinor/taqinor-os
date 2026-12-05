# Preuves P41 — Batterie, Résultats (relecteur v2, 2026-12-05)

Pile de revue (front 5251, API 8041), compte anon_admin, 1440 x 900, clair. Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/P41/`.

## Montage
- Les ids 1997 et 2041 n'existent pas sur la pile (ids 1 à 381). Aucun calepinage simulé de la pile ne porte de batterie (vérifié par `GET resultat/` sur les 37 simulés : bloc batterie nul).
- Lead « Preuve-P41 P41 … » (id 1654). Calepinage 381 « Preuve-P41 A » = duplication (API, montage) du calepinage 355 (6 panneaux, complet) rattachée au lead 1654.
- Société en météo « pluriannuel » (lu dans `resultat/meteo.mode` : `pluriannuel`, années 2014-2023) : aucune écriture aux réglages.
- Simulation 381 lancée (jobs 445 et 446), en file « queued » plusieurs minutes (pile partagée).

(Sections par tâche ci-dessous, ajoutées au fur et à mesure.)
