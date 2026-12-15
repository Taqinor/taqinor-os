# Relecture adverse — cloud/une-page-economie
Tête relue : 7b19eac7bf · base : origin/dev-lot25 2909ce1b8b (une seule base de fusion) · 2026-12-15
Tâches visées par le commit : ACAL1216 (aperçu du générateur, D-AGNR-6). Tâche du format une page : ACAL1220 (D-AGNR-6, D-ACAL-45) — non citée.
Fichier : `ventes/tests/test_conception_lead.py` seul (+31). TEST SEUL, aucun code produit.

## Exécuté
- `git diff --stat` : 1 fichier de test. flake8 (max 120) : propre.
- Lecture des symboles utilisés : `domain/taille.py::MOTIF_FACTURE_ABSENTE` / `_REFUS_DIMENSIONNEMENT` existent ; `MoteurUniqueTests._calculer` appelle `conception/moteur.py::calculer_conception` (même moteur que `conception/service.py` l.128 et l.306).
- Test NON exécuté : `MoteurUniqueTests` hérite de `TestCase` (Postgres requis). Mutant « économie d'exemple » annoncé rouge par le commit : NON rejoué ici.
- Vérification du format une page sur la tête : `quote_engine/generate_devis_premium.py::_economies_sans_ancrage` = `regles_pose_reelle and ancrage_reel_absent` ;
  `quote_engine/builder.py` l.2325 pose `regles_pose_reelle` seulement si `regles_au_moins(devis, 15)` ; `legacy_onepage.py` l.258 n'omet la vignette que sous ce drapeau.

## Bloquant
- B1 (conformité, D-ACAL-45 / D-AGNR-6 « maintenant », tâche ACAL1220) — le format une page n'est pas touché : un devis de niveau 14
  (brouillon compris) sans facture ni consommation imprime toujours « Économies estimées / an » au format une page, alors que le premium
  du même devis l'omet (`residential/renderer.py::ancrage_reel_absent`, sans niveau). Preuve : `legacy_onepage.py` l.258 +
  `generate_devis_premium.py` l.3513-3516 + `builder.py` l.2325 (lus sur la tête). La branche porte le nom « une page économie » mais
  livre un test de l'aperçu (ACAL1216). Si la lane n'avait QUE ACAL1216, B1 sort du périmètre : la branche devient un test de
  caractérisation inoffensif (voir Facultatif) et ACAL1220 reste à faire ailleurs.

## Facultatif
- ACAL1216 vise l'écran (`ApercuSimulation.jsx`, `features/ventes/calc/roi.js::computeROI`, test `DevisGeneratorEstimationExemple.test.mjs`) ;
  le commit teste le moteur serveur. Constat lu : l'écran ne calcule plus d'économie localement (`computeROI` n'est plus importé par
  `ApercuSimulation.jsx` ni `useApercuEtude.js`) et `useConceptionEcran.js::corpsApercuConception` n'envoie que les valeurs TAPÉES
  (jamais les mois d'exemple). La « fin » d'ACAL1216 reste une preuve à l'écran (statut BLOCKED « à regarder à l'écran »), non apportée.
- Le test appelle `calculer_conception` avec `imposes` brut, sans passer par la vue `conception/apercu/` ni `imposition_du_corps` (service.py l.306).
- Ce test ne rougirait sur aucune régression du format une page ni de l'écran : il ne couvre que le moteur de conception.

## Non vérifié
- Le test ajouté passe-t-il (base requise) ; mutant non rejoué.
- Rendu PDF une page réel (WeasyPrint) d'un brouillon niveau 14 sans facture : déduit du code, non rendu.

Arbitrage de l'orchestrateur : le commit ne porte que ACAL1216 (test seul, « aucun code produit modifié »). B1 décrit donc une tâche NON FAITE ailleurs (ACAL1220 / D-ACAL-45 au format une page), pas un défaut de cette branche : il reste à planifier, il ne bloque pas ce pli.
PRÊTE
