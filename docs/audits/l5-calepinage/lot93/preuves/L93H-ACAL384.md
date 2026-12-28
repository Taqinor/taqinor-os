# ACAL384 — les images de référence du module (relecteur G, relance 8)

**Verdict : non rejouée dans cette relance.** Seul l'état du dépôt a été lu, à 15:20 UTC le 28/12/2026 (tête `2936514677` et branche `dev-lot95-local`).

| Clause | Verdict | Mesure |
|---|---|---|
| « chaque écran a sa capture de référence » | **NON TENUE** | `git ls-tree` sur `frontend/e2e` : la spec est là, aucune image sous `calepinage-visuel.spec.js-snapshots/` |
| « la spec saute avec une raison nommée là où la carte n'est pas servie » | NON JOUÉE | l'ERP d'essai sert la carte. Le texte de la spec est « carte non servie : PUBLIC_MAPTILER_KEY… » |
| « `toHaveScreenshot` compare chaque écran » | NON JOUÉE | au lot 94 : rouge deux fois sur Documents (L93G-25), image prise avant la fin du calcul du lead |

L93G-25 : la spec attend maintenant la fin de ce calcul (commit `94dc37b396`). Lu dans le fichier, **pas joué**.
Les huit images de ma copie de travail (`r-g/copie`) datent de ce matin, ont été faites sous Windows et sur une tête plus ancienne : elles ne peuvent pas servir de référence.

COCHABLE : NON — À CORRIGER : lancer le workflow `calepinage-visuel-images.yml`, relire ses 8 images et les ranger sous `frontend/e2e/calepinage-visuel.spec.js-snapshots/`, puis rejouer la spec sans mise à jour. Texte de la ligne : « carte indisponible » → « carte non servie »
