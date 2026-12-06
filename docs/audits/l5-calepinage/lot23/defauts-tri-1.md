# Lot 23 — lane defauts-tri-1 (06/12/2026)

Base `origin/dev-lot23`, branche `lot23/defauts-tri-1`. Preuve par lecture du code de la base (ni Django ni tests lancés ici).

## ACAL710 — DÉJÀ CORRIGÉ
Commit `2192bf61b` (« ACAL710 (lot22) - la garantie fabricant s'affiche telle que servie (84,9, pas 85) »).
`frontend/src/features/calepinage/production/LigneSurLaDuree.jsx` l.20 : `pourcent = formatNumber(pct, { maxDecimals: 4 }) + ' %'`,
utilisé l.51 (ligne) et l.75 (tableau) ; plus aucun `decimals: 0` sur la garantie. Test : `PanneauProduction.test.jsx` l.1481
(« une garantie servie à 84,9 s’affiche 84,9 (pas 85), ligne et tableau »).

## ACAL554 — DÉJÀ CORRIGÉ
Commit `407b9712c` (ACAL554 / ACAL1527). `layoutEditor.ts::hydrateLayout` ne vide plus l'historique de l'atelier qu'avec
`nouveauDocument` (l.1725, l.1746), passé seulement au chargement du document (`roof-tool-pro11.ts` l.2138) ; chaque vidage passe par
`viderHistoriqueAtelier` (l.1189) qui resynchronise ↶ / ↷. Le report n'efface donc plus sa photo. Test : `zones.test.ts` « ACAL554 / ACAL1527 ».

## ACAL574 — DÉJÀ CORRIGÉ
Commit `c7a884a11`. `panVerrouille.ts::refuserGestePente` refuse aussi sur `existant` (phrase de `panExistant.ts::motifPanExistant`),
avant toute écriture ; tous les gestes pente/azimut de `roof-tool-pro11.ts` (l.3692 `penteRefusee`, l.3695–3737, `gesteCurseurPente` l.3762)
y passent, et `panActifRang` rend le vrai `AreaRecord` (qui porte `existant`). Test : `zones.test.ts` « pan existant ⇒ refus ».

## ACAL584 — DÉJÀ CORRIGÉ (D7, D8, et D9 en passant)
- D7 : `b60a00672` — « Gauche » repose le pavage d'origine (mémorisé par pan, `20985a805`), en un geste annulable ; refus dit si l'origine est perdue.
- D8 : `a2e779e4c` — cause établie : « Centre » sur une pose déjà centrée poussait une photo d'historique pour un geste invisible ;
  `monterAlignementRangees` (l.306) ne photographie ni ne pose plus quand rien ne bouge (note « rien n’a bougé »).
- D9 : `bb679af81` — la note de disposition dit le geste fait, plus « dossier rechargé ».
Tests : `alignementRangees.test.ts` (blocs D7, D8).

## ACAL515 — QUESTION AU FONDATEUR (rien codé)
Défaut réel et encore présent : `siteRotation.ts::pivoterSite` (l.60) compte `Number(r.panels) > 0` (pose automatique, rafraîchie par
`zones.ts::pivoterSiteActif`) comme « panneaux posés » ; or tout pan est auto-pavé et vider un pan est refusé : « retirez la pose avant
de pivoter le site » est impossible à satisfaire à l'écran.
Question : au pivot du site, que fait-on de la pose ?
- Option A : seule la pose RÉELLEMENT saisie à la main (géométrie enregistrée, placement libre) bloque le pivot ; la pose automatique est
  abandonnée et le pan est re-pavé après le pivot (un seul Annuler rend l'état d'avant).
- Option B : tout pan posé, automatique compris, est pivoté avec ses panneaux (les centres tournent aussi), sans re-paver.
Recommandation : A (le pavage automatique se recalcule, seule une pose manuelle mérite le refus, et le message actuel disparaît).
