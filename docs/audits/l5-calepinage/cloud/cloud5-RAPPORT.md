PRÊT À JUGER 538694596a

Branche `lot69/cloud5b-suite`, posée sur `origin/lot69/integration-85` (f78e8e23f9). Détail des faits :
`docs/audits/l5-calepinage/CLOUD5B-SUITE.md` (section « Suite du 25/12 »).

## Contrôle complet (une fois, 25/12, sur 538694596a)
- Gardes `scripts/ci_guards.py` (`backend-lint-fast` + `stage-names`, 264 gardes) : 16 rouges sur la branche,
  les 16 MÊMES noms sur l'assemblage f78e8e23f9 seul. Aucune propre à la branche, aucune corrigée par elle.
- Comparaison à `origin/main` : NON FAITE (`main` n'est pas fusionnable sans arbitrage, voir plus bas).
- Vitest page + calepinage + API : 146 fichiers, 5 116 tests, 0 rouge. Lint calepinage, pages ventes, harnais : 0.
- Non lancés : suite frontend entière, `apps/web`, Django, e2e, CI.

Les 16 gardes rouges de l'assemblage (à traiter par l'assembleur ; `lint-imports` n'est pas installé ici) :
- Check ancres des taches v3 : fichier::symbole resolu, jamais fichier:ligne nu (AMET83)
- Check filtre de chemins ci.yml : lectures croisees frontend (ADEP13)
- Check money rounding convention — no new round() on money (YDATA8/QJR4)
- Check override-registry write sites — no unregistered override write (QJR6)
- Check paramètres de requête frontend ⊆ schéma OpenAPI (ENF D1 : aucun ?x= non déclaré)
- Check seuils électriques (aucun seuil sans source, CALX250)
- Check test determinism (no sleeps / unfrozen live-clock assertions)
- Check écrivains du layout calepinage (aucun écran hors atelier, ACAL317)
- Lint imports (import-linter contracts — M3)
- Test des garde-fous des scripts de QA de nuit (QAH11)
- Test the clés du document roof_layout_v2 (exemple + écrivain, ACAL343) checker itself
- Test the electrical-threshold-source checker itself (CALX250)
- Test the override-registry checker itself (QJR6)
- Test the écrivains du layout calepinage (aucun écran hors atelier, ACAL317) checker itself
- Tests de la garde determinisme des tests (ADEP24)
- Tests de la garde filtre de chemins (ADEP13)

## À arbitrer
1. Fusion de `origin/main` (235d6c3b2a) : conflit dans `services/empreinte_livrable.py` (rendu n° 7 d'empreinte
   différente des deux côtés, n° 8 en plus) et `docs/CODEMAP.md` — hors de ce terrain, non résolu.
2. `2b7dff63b9` relit une affectation manuelle des chaînes après délai, contre le choix du travail retenu
   (aucune relecture).
3. `930854586f` admet « Régler : … » et « Versions de la pose » comme gestes de lecture sur un dossier archivé.

## Restes
- Paysage 667×375 sous l'objectif (Panneaux Guidé 30 %, brouillon proposé 2 %, Électrique 43 %).
- ACAL2146 et ACAL2177 : codées, à voir à l'écran. « version 2 » écrit en dur (`ToitureDesign.jsx`,
  `devis_retenu.py`).
- Message flottant de délai encore présent sur l'écriture d'une variante et la mise à jour du devis.
