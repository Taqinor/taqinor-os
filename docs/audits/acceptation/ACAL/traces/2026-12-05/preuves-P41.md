# Preuves P41 — Batterie, Résultats (relecteur v2, 2026-12-05)

Pile de revue (front 5251, API 8041), compte anon_admin, 1440 x 900, clair. Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/P41/`.

## Montage
- Les ids 1997 et 2041 n'existent pas sur la pile (ids 1 à 381). Aucun calepinage simulé de la pile ne porte de batterie (vérifié par `GET resultat/` sur les 37 simulés : bloc batterie nul).
- Lead « Preuve-P41 P41 … » (id 1654). Calepinage 381 « Preuve-P41 A » = duplication (API, montage) du calepinage 355 (6 panneaux, complet) rattachée au lead 1654.
- Société en météo « pluriannuel » (lu dans `resultat/meteo.mode` : `pluriannuel`, années 2014-2023) : aucune écriture aux réglages.
- Simulation 381 lancée (jobs 445 et 446), en file « queued » plusieurs minutes (pile partagée).

(Sections par tâche ci-dessous, ajoutées au fur et à mesure.)

## Etat d'avancement (écrit au fur et à mesure)
- Calepinage 381 : batterie du stock (produit 1073, lu au stock, aucune écriture au catalogue) déclarée par API (montage) avec stratégie « autoconso » et fenêtres charge [10-13] / décharge [18-21] pour le cas ACAL1911.
- File de simulation de la pile : les jobs 440 à 446 sont restés « queued » / « running » pendant plus de 30 minutes (un job de la pile a déjà échoué sur « La simulation a dépassé le temps alloué »). Aucune simulation de mon montage n'a abouti à ce moment ; tout ce qui exige un résultat simulé (tuile batterie, heures sans import, « Réserve déduite », courbe d'état de charge, « ? » des tuiles) dépend d'elle.

### ACAL970 (partiel, avant simulation)
- Clause 2 (Batterie : plus de liste grise ni de case native), calepinage 381, onglet Batterie, mode Expert, 1440 x 900, thème clair : capture `C:/dev/taqinor-pile-revue/tmp/preuves/P41/a970_batterie_declaration.png` (script `a970.mjs`, sorties `a970` en console). Lue : Stratégie et Couplage sont des listes à fond blanc bordées comme les champs « Nombre de packs » / « Seuil d'effacement » ; la case « Le site est hors réseau » est une case stylée (carré arrondi) avec libellé, pas la case native.
- Clause 1 (« Par pan » : colonnes séparées et « — » avant simulation) : sur le calepinage 381 non simulé, l'onglet Production affiche « Production pas encore calculée » + « Lancer la simulation » ; le libellé « Par pan » n'est pas dans le DOM (compte 0, `b970.json`), capture `b970_parpan_avant_simulation.png`. Le tableau « Par pan » n'est donc pas atteignable avant simulation sur cet écran : clause non vue.
