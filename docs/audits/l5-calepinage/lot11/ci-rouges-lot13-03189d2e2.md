# CI rouges PR #1599 (tête 03189d2e2) — lecture des journaux

Fichiers de test en cause : aucun n'a changé entre 03189d2e2 et HEAD (git diff --stat vide). Le code a changé
seulement sur ActionsSurfacePose.jsx, ModeTerrain.jsx (+test), sans lien avec ces échecs.

## Cause A (large) — bouton « Enregistrer » masqué à l'état propre : 6 tests vitest
`atelier/BarreEnregistrement.jsx::BarreEnregistrement` : `etatSeul = propre && !!textePropre && !erreur` rend un <span> et aucun <button>.
Les tests cherchent encore le bouton :
- shard 1 : pages/ventes/ToitureDesign.acalResyncRefus.test.jsx — « Revue — devis envoyé : Enregistrer la conception ne corrige pas le devis… » et
  « Passe-outre — devis accepté : l'enregistrement passé outre ne corrige pas le devis… » : expected vi.fn() to be called 1 times, but got 0
  (le helper `enregistrer()` fait findByRole('button',{name:/Enregistrer la conception/}) puis clic ; ici le clic a lieu sur autre chose ou le bouton est absent -> l'API n'est jamais appelée).
- shard 2 : pages/ventes/ToitureDesign.calepinage.test.jsx — « ACAL945 réseau coupé : Pas de réseau — enregistré sur ce téléphone… » (texte introuvable),
  « ACAL945 délai dépassé (ECONNABORTED)… » (/Le serveur n'a pas répondu/ introuvable),
  « H1 — chargement raté (design-context 504)… » (getAllByRole('button')[0] dans cal-enregistrer-calepinage : seul un role=status « ✓ Enregistré » existe).
- shard 3 : atelier/coque/etapes/EtapeResultats.test.jsx — « fin de simulation : le bandeau de la coque dit l'heure du calcul… » :
  Unable to find role="button" name /Simulation à jour · 14:32/ ; le texte est bien rendu (log l.2863) mais en <span role=status>, plus en bouton.
Correctif : adapter les tests (getByText / getByTestId('cal-etat-enregistrement') pour l'état propre) ; pour les ACAL945 et acalResyncRefus,
modifier d'abord la scène (ou partir d'un état « jamais enregistré ») avant de chercher le bouton. Non vérifié : lequel des deux cas (état propre ou erreur) vaut pour chaque test ; je n'ai pas lancé les tests en local.

## Cause B (étroite) — garde anti-invention des data-testid : frontend-static (node:test)
`not ok 472 - aucun data-testid="cal-*" hors contrat` : « hooks hors contrat : cal-docs-plan-cablage (documents/ColonneDocuments.jsx) ».
`ColonneDocuments.jsx` l.55 : data-testid={`cal-docs-plan-cablage-${carte.cle}`} (ACAL1723) ; le scanner retire `${…}` et obtient `cal-docs-plan-cablage`, absent de ALL_HOOKS
(`features/calepinage/e2eHooks.test.mjs`, liste autour des l.938-947 `cal-docs-*`) et du E2E_HOOKS.md.
Correctif : ajouter 'cal-docs-plan-cablage' à ALL_HOOKS et documenter dans E2E_HOOKS.md (test 471 vérifie la dérive doc/liste).
Un seul `not ok` ; eslint et check_no_danger : OK (« 0 usage non whitelisté »). Rien sur window is not defined.

## frontend-lint
Dépendance seule : échoue en 3 s via `echo "frontend-static=failure frontend-vitest-shard=failure"` puis exit 1. Aucun diagnostic propre.

## Non couvert
Fichiers du lot (affichageErp.ts, clavier.ts, etc.) : aucun échec ne les mentionne. Aucun test relancé en local.
