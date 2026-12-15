# Relecture adverse — cloud/ci-ete
Tête relue : f79ea712c0 · base : origin/dev-lot25 2909ce1b8b (une seule base de fusion) · 2026-12-15
Tâches visées : ACAL1230 (D-CIQ-28 = prendre_ete) ; touche ACAL1227 (alerte « été non lu »).
Fichiers : `ventes/domain/etude_ci.py`, `ventes/domain/suppositions_ci.py`, `ventes/tests/test_ciq118_etude_ci_preview.py`. Aucun golden ni contract_samples touché (diff --stat : 3 fichiers).

## Exécuté
- `manage.py test …test_ciq118_etude_ci_preview.FactureEteNonLueAcal1227 …EstimationPuissanceMaxTests` (sans base) : 6 tests OK.
- Script pur (`scripts/ci_ete_check.py`, django.setup sans base) : `ete_de_la_fiche_lu(None)` → True ; brouillon sans étude rangée → True ;
  brouillon AVEC étude rangée calculée sans été → **False** ; envoyé sans étude → False ; série été lue = hiver ×4, été ×6 (mai→oct), hiver ×2 ; série non lue = hiver ×12.
- Mutant : `_serie_hiver_ete` forcée à « hiver ×12 » → les 6 tests sans base restent VERTS (les tests qui gardent la règle, classe `EteDeLaFicheDciq28`, sont tous avec base : non exécutés).
- flake8 (max 120) sur les 3 fichiers : propre.

## Bloquant
- B1 `etude_ci.py::ete_de_la_fiche_lu` / `::_trace_ete` — un devis BROUILLON dont l'étude est déjà rangée ne prend JAMAIS la facture d'été,
  même s'il est créé après la règle. La « trace » ne distingue pas « rangée sous l'ancienne règle » de « rangée sous la nouvelle règle
  alors que le lead n'avait pas encore d'été » : dans les deux cas pas de trace ⇒ `ete_lu = False` pour toujours.
  Contraire au texte d'ACAL1230 (« Given … un devis BROUILLON C&I When l'étude est calculée Then les mois d'été prennent la facture d'été ;
  un envoyé garde ses chiffres ») et à D-CIQ-28 (nouveaux devis). Preuve : script ci-dessus (brouillon + étude rangée sans été → False) ;
  le test de la branche `test_brouillon_range_avant_l_ete_garde_ses_chiffres` crée le devis APRÈS la règle, saisit l'été, recalcule
  avec `force=True` et affirme que rien ne bouge (alerte ACAL1227 « non prise en compte ») : il fige le défaut.
  Effets : le rejeu R4-03 sur le brouillon existant de l'hôtel 117 (étude rangée le 22/11) restera à l'hiver ; une révision V+1
  d'un envoyé (`revision_visite_ci`, copie de `etude_params`) reste à l'hiver. Ce que le texte demande : brouillon ⇒ règle neuve,
  envoyé/accepté ⇒ règle d'avant (drapeau de rendu posé par migration, patron C4A, ou statut lu), pas l'étude rangée.
- B2 (conformité) — ACAL1230 demande « dry-run des écarts, aucune réparation » : aucune commande à blanc livrée (diff : 3 fichiers, aucune commande).

## Facultatif
- Trace absente aussi quand l'été déclaré égale l'hiver (`len(set(serie)) > 1` faux) : au recalcul suivant, l'alerte ACAL1227
  « Facture d'été non prise en compte » s'affiche alors que l'été a été lu (chiffres identiques). Disparaît si B1 est corrigé par le statut.
- L'hiver peut venir de la saisie de l'écran (`facture_hiver_mad` du corps) et l'été de la fiche du lead : mélange possible de deux sources.
- Source d'hypothèse « … (règle résidentielle) » : formulation interne montrée à la commerciale.
- Test ACAL1227 retiré (`test_acal1227_ete_different_…`) : remplacé légitimement (l'aperçu lit désormais l'été) ; l'ancien comportement reste testé sur envoyé/rangée.

## Non vérifié
- Tous les tests de `EteDeLaFicheDciq28` (TestCase, Postgres requis) : non exécutés ; le mutant « répéter l'hiver » n'a donc pas été vu rouge.
- PDF C&I réel (WeasyPrint) et écran : seulement lus par le code (`etude_ci_view.py`, `conception/etudes_lignes.py` passent `devis` ⇒ même règle que le PDF).
- Goldens C&I `tests/golden/conception/ci_*.json` : lus, aucun lead avec été (`ete_differente: false`) ⇒ inchangés attendus, non rejoués.

A REPRENDRE:
- B1 décider « été lu » par le statut/drapeau de rendu du devis (brouillon ⇒ oui), pas par la trace de l'étude rangée ; réaligner `test_brouillon_range_avant_l_ete_garde_ses_chiffres`.
- B2 livrer la commande à blanc des devis C&I dont l'étude changerait (lecture seule).
