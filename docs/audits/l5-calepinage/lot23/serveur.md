# Lot 23 — lane serveur (06/12/2026)

## ACAL1625 — déjà corrigé avant cette lane
Le verdict (`lot22/verdicts-R44.md`, 04:37) décrit un motif collectif qui disait « lue » la page HelioScope refusée.
Le commit `baa46be67` (05:07, ancêtre de la base du lot 23) a déjà corrigé `plages_usuelles.py::_motif_absence`
(`_refusee` : la page dont le motif de l'étape dit « refuse » / « HTTP 403 » est rangée sous « non lue (refus du site) »).
Preuve : harnais pur sur le module réel (`valeurs.nombre` simulé), étapes salissure / horizon / iam : le motif sert les 9 pages
PVsyst sous « pages lues, sans bande applicable » et la page HelioScope sous « non lue (refus du site) ».
Test existant : `tests/test_calx141_contrat_cascade.py` (« non lue (refus du site) », l.580-604). Rien changé.

## ACAL2018 — déjà corrigé avant cette lane
Le défaut décrit (`ventes/conception/porte_calepinage.py` importe `apps.calepinage.services.simulation`) date d'une tête
antérieure (`1002216d0`). À la base du lot 23, `production_du_plan_par_defaut` importe `apps.calepinage.services.refus_simulation`
(module léger, commit `0cbd991ed`), aucun fichier non-test de `apps/ventes` n'importe `services.simulation`, le contrat
`.importlinter` « ventes-n-importe-pas-la-simulation-du-calepinage » existe et `FacadeDuRefusTest` (`test_plan_par_defaut.py`)
garde l'identité de la classe. `lint-imports` : « 22 kept, 0 broken ». Rien changé (et `porte_calepinage.py` est hors
périmètre de la lane).
