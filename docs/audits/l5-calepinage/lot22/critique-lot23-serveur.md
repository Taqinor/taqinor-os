# Critique — lane `lot23/serveur` (06/12/2026)

Périmètre : `git log --oneline origin/dev-lot23..origin/lot23/serveur` = `2eda4ad75`, `b6dbc0b08`, `40069af77`.
Lecture seule (`git show`, `git grep`), aucun checkout, Django absent : aucun test exécuté, preuves par lecture.

## Constats bloquants
Aucun (ni JUSTESSE, ni RÈGLE).

## 1. `2eda4ad75` — pompage, ligne « Variateur insuffisant » retirée du PDF client
- Décision : `docs/audits/decisions.yml:7478` (D-ACAL-246, `reponse: ecran_seulement`), déjà présente sur `origin/dev-lot23:7478` (la lane ne l'ajoute pas, elle l'applique). Conforme.
- (a) Aucun autre lecteur des clés retirées : `git grep -n "pmp_oui\|pmp_non\b\|pmp_variateur_insuffisant\|f'pmp_\|'pmp_' *+" origin/lot23/serveur -- backend frontend apps` → aucune ligne. Pas de construction dynamique de clé `pmp_*` trouvée. Aucun risque de `LibelleInconnu` à la génération.
- (b) Parité des langues : `libelles_document.py:413-439` remplit `LIBELLES[_code] = {'fr': _fr, 'en': _en}` à partir de triplets ; retirer un triplet retire fr et en ensemble. `ar` se replie sur fr (`libelle()`, l.600-609). Aucun test n'énumère les clés `pmp_*` (`git grep -n "pmp_\|LIBELLES" … -- contract_samples tests` : seuls des `LIBELLES` d'autres modules, `chaine_pertes`).
- (c) Forme du tableau : `pompage.py::_bloc_materiel` (l.227-244) ajoute à `paires` une seule paire (`pmp_variateur`, nom) ; pas de ligne vide, pas d'en-tête orphelin ; `_table(paires)` inchangé.
- (d) Test `test_calx297_rapport_etude.py::PompageTest.test_le_pdf_du_client_ne_parle_jamais_des_variateurs_ni_des_pompes_du_catalogue` (l.536-556) : la liste des mots interdits est un SUR-ensemble de l'ancienne (ajout de « Variateur insuffisant », « Insufficient drive », rien retiré). L'assertion positive passe de « Variateur insuffisant » à « Variateur » / « Drive » : cohérent avec la décision, et le jeu `contract_samples/calepinage_pompage.json:54` porte bien un `variateur` (la ligne `pmp_variateur` est donc imprimée). Le test tombe si la ligne revient. Non exécuté ici.
- (e) Ancien libellé ailleurs : `git grep -n "Variateur insuffisant\|Insufficient drive\|Drive undersized\|variateur_insuffisant" origin/lot23/serveur` → seulement le test durci (l.554-555), un commentaire et un nom de test de `test_selection_pompe_variateur.py:153-154` (sélection, pas le PDF), et `lot22/REPRENDRE-ICI.md:114`. Aucun golden ni `contract_samples` ne porte la ligne.

## 2. `b6dbc0b08` — coffret AC, « (CALX210) » sorti du motif montré
- `coffrets.py::coffret_ac` l.394-399 : le code passe dans un commentaire, le motif dit « chaque départ porte son propre organe, il n'y a pas de protection de tête commune à calibrer ».
- Aucune comparaison par égalité de l'ancien texte : `git grep -n "CALX210" origin/lot23/serveur -- backend frontend` → seulement docstrings/commentaires et le nom du fichier de test `test_calx210_*` ; `git grep -n "protection de tête commune\|propre organe (" … -- backend frontend` (hors coffrets.py) → aucune ligne.
- `test_calx232_coffret_ac.py:129-130` : `assertNotIn("CALX", " | ".join(resultat.omissions))` porte bien sur `omissions`, le champ montré (même objet que l'`assertIn` l.126-128). Non exécuté ici.
- `coffrets.py:385` garde « (CALX210) » dans une docstring : non montré, sans effet.

## 3. `40069af77` — ACAL1625 et ACAL2018 « déjà corrigées »
- ACAL1625 : confirmé. `origin/dev-lot23:…/services/plages_usuelles.py::_refusee` (l.75-85, motif `refuse|http 4\d\d|http 5\d\d|injoignable`) et `::_motif_absence` (l.88-108 : « non lue (refus du site) » distinct de « pages lues »). `git merge-base --is-ancestor baa46be67 origin/dev-lot23` → vrai. Harnais pur de la note non rejoué ici.
- ACAL2018 : confirmé. `git grep -n "services.simulation\|services import simulation" origin/dev-lot23 -- backend/django_core/apps/ventes` (hors tests) → seulement `services.simulation_auto` (module distinct) et une docstring. `porte_calepinage.py:245` importe `services.refus_simulation`, l.122 `services.pose_pour_moteur`. Contrat `.importlinter:830-839` (`forbidden`, ignore limité à un test). `0cbd991ed` ancêtre de `origin/dev-lot23` → vrai. `lint-imports` non rejoué ici.

## FACULTATIF
- `test_calx297…:545` : l'assertion positive « Drive » (en) est large (pourrait correspondre à un autre texte) ; « Drive » suivi du nom du variateur serait plus serré.
- Le message de `2eda4ad75` dit « le serveur écrit insuffisant=False en dur » : non vérifié ici ; si vrai, la « réserve à l'écran du vendeur » n'existe pas vraiment (aucun `insuffisant` lié au variateur dans `frontend/src/features/calepinage`, `git grep -n -i insuffisant … | grep -i "variat\|pomp"` → vide). Hors périmètre de la décision (qui ne porte que sur le PDF).

A REPRENDRE: AUCUN
