# Relecture adverse — lot25/reste-a-payer
Tête relue : 465bea5096 · base : origin/dev-lot25 2909ce1b8b · 2026-12-15
Tâches visées : ACAL1241 (décision D-ADEV-7 = reste_a_payer). Diff : 2 fichiers (DevisRow.jsx, DevisList.test.jsx), une seule base de fusion.

## Exécuté
- `npx vitest run src/pages/ventes/DevisList.test.jsx src/pages/ventes/devisList/ src/pages/ventes/DevisList.flux.golden.test.jsx` (arbre de la branche) : ROUGE, 1 échec sur 149 (8 fichiers, 7 verts).
  Échec : `devisList/DevisRowVersionRemplacee.test.jsx:94` « acompte en brouillon : nommé à part, Facturé + En brouillon + Reste à facturer = prix ».
  Attendu `/Facturé 0,00 MAD · En brouillon 15 000,00 MAD · Payé 0,00 MAD · Reste à facturer 34 000,00 MAD/`, reçu `"Reste à payer 49 000,00 MAD · Payé 0,00 MAD · Facturé 0,00 MAD · Prévu (brouillon) 15 000,00 MAD"`.
- Même fichier sur origin/dev-lot25 : 7/7 verts → la branche casse ce test.
- `npx vitest run DevisList.flux.golden.test.jsx DevisList.golden.test.jsx src/features/ventes/vente/` : 4 fichiers, 44/44 verts (golden non touché).
- `npx eslint DevisRow.jsx DevisList.test.jsx` : 0 erreur.
- Mutant : afficher `reste_a_facturer_ttc` sous le libellé « Reste à payer » → le nouveau test ACAL1241 ROUGIT (1 échec) ; arbre remis propre puis supprimé.
- Calcul réel `vente_facturation._montants_vente` (venv, plan factice) : cas du devis 72 de la tâche (prix P, acompte brouillon A, rien payé) → reste_a_payer = P, brouillons = A : conforme au critère « fini quand ».

## Bloquant
- B1 — `frontend/src/pages/ventes/devisList/DevisRowVersionRemplacee.test.jsx` (test « acompte en brouillon … Reste à facturer = prix ») : test jumeau qui fige l'ancien libellé de la même puce, non réaligné → la CI de l'écran est rouge.
  Preuve : sortie vitest ci-dessus (rouge sur la branche, vert sur la base). La tâche demandait de réaligner les assertions existantes de la puce.
  À faire : réécrire ce cas (le même scénario 49 000 / 15 000) sur le nouveau texte « Reste à payer … · Prévu (brouillon) … », sans le supprimer.

## Question 1 — le reste de la liste est-il celui de la fiche ?
Oui, c'est le même nombre, venu d'un seul calcul. Liste, fiche (`retrieve`), panneau de vente (`BilanVente`) et onglet devis du CRM lisent tous `d.vente.reste_a_payer_ttc`,
servi par `DevisSerializer.get_vente` → `_lot_vente` → `vente_facturation.etat_vente_map` → `_etat_vente` → `_montants_vente`.
Il n'existe pas de second calcul ; le queryset est le même pour la liste et le détail (`DevisViewSet.queryset`, factures, avoirs, paiements, notes de débit et retenues préchargés).
Aucun cas de divergence liste/fiche n'est donc possible par construction. Le test existant `test_yopsb13_devis_query_budget::test_vente_liste_egale_detail_et_lecture_unitaire` le vérifie, mais sans avoir ni paiement (non exécuté : il faut une base).

## Facultatif
- F1 (serveur, hors de cette branche) : le reste servi n'est pas toujours « prix − payé » (le texte de D-ADEV-7).
  Avoir de CORRECTION total sur un acompte payé (prix 1 000, acompte 300 payé, avoir 300) : `_montants_vente` rend reste 1 000 et payé 300 (exécuté, plan factice supposé par lecture de `_montants_nets`), alors que prix − payé = 700.
  La fiche affiche le même 1 000. Un geste commercial, une retenue ou une facture au-delà du prix donnent aussi un écart. Le commentaire « (prix − payé) » de DevisRow est donc une approximation. À trancher côté facturation si l'écart est jugé faux.
- F2 : la ligne place « Payé » et « Facturé » entre le reste et « Prévu (brouillon) » ; le critère de la tâche disait « Reste à payer <prix> · prévu (brouillon) <acompte> ». C'est acceptable, le contenu est le même.

## Non vérifié
- Tests Python (pas de base). Rejeu en direct R1-24 (devis 72).
- Clé absente : `formatMAD(undefined)` rend « — » (lu dans `lib/format.js::toNumber`). La clé est déjà servie sur origin/main (`vente_facturation.py:628`) et présente dans toutes les variantes de `vente_etat.json`.
A REPRENDRE:
- B1 réaligner `DevisRowVersionRemplacee.test.jsx:91-98` sur le nouveau texte de la puce.
