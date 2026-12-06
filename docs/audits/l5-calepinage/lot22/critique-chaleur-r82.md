# Critique lot 22 — plis `reprise-chaleur` et `defauts-r82` (lecture seule)

Lu par `git show <sha>` sur `dev-lot22` (HEAD cd400521b, les 5 commits sont ancêtres). Aucun fichier produit modifié.
Exécuté : `npx vitest run ReleveVisite.test.jsx EtapePanneaux.test.jsx VueClient.test.jsx -t "R82"` → 3 fichiers, 4 tests verts.
NON exécuté : les tests serveur (`test_calx163_etape_thermique`, `test_acal_ombrage_servi`) — aucun Django installé sur ce poste
(`python -c "import django"` → ModuleNotFoundError). La CI 1635 (`ci-1635-serveur.md`) ne les cite pas en échec, mais le shard 0 a crashé : non prouvé vert.

## f17ff4b46 — résultat rangé avant R69 périmé — à reprendre
1. Quatrième lecteur oublié. `services/comparaison.py:108::simulation_perimee_de_la_variante` juge la fraîcheur d'une variante
   sur la seule empreinte, sans `motif_resultat_a_relancer` ; il alimente `selectors.py:584::_production_comparee`, donc
   `selectors.py:485::comparer_variantes` (route `comparer/`, `calepinageApi.js:156`). Une variante avec champ au sol ou ombrière
   calculée avant R69 garde la même empreinte : le comparatif la montre « simulée » avec son ancien P50, plus haut, alors que
   la lecture servie de la même variante (`electrique.py:1788` porteur_servi → `_simulation_servie`) la dit périmée. Deux vérités
   pour la même variante. Le trou existait déjà pour R62 (grep `motif_range_comme_annuel` : aucun appel dans comparaison.py).
   Correctif attendu : `... or motif_resultat_a_relancer(variante.resultat, variante.roof_layout)` dans ce lecteur.
2. Les trois appelants cités passent bien par la porte : `simulation.py:1194` (empreinte_deja_calculee, lu par
   `simulation.py:1518`, `views/simulation.py:313`, `simulation_auto.py:197`), `electrique.py:1619`, `assistant.py:775`.
   `comparaison_projets`, `tasks.py:512`, rapport, documents, export CSV, `ombrage_servi` lisent `resultat_servi` → couverts.
   `selectors_devis.py:183` ne lit que l'empreinte (pas un chiffre).
3. Pas de boucle : la chaîne par pan reçoit `plans = [ce plan]` (`simulation.py:1939`), le pan recalculé trouve sa surface et
   écrit `champ_type_pose = poseSurfaces[].kind` ; le test d'intégration le vérifie (relance → « déjà calculé »).
4. Test : `ResultatRangeAvantR69Test` exécute le vrai `simuler_calepinage` (client rejoué) ; seul `_surface_du_plan` est
   simulé pour reproduire l'ancien code. Aucun test affaibli. Le motif est en mots, sans clé.
5. Chiffre client : pour un projet sol/ombrière rangé avant R69, la production servie (écran, rapport, page client,
   productible du devis) devient « périmée » jusqu'à la relance, puis plus basse (chaleur omise) ou différente (fiche → table).
   Effet sur un devis déjà ENVOYÉ : non vérifié.

## d959d7e18 — la chaleur dite en mots — à reprendre
1. Corrigé seulement pour les calculs NEUFS. La mention est rangée dans le résultat et l'écran l'affiche telle quelle
   (`CascadePertesLignes.jsx:50-57::MentionEntree`, « jamais reformulée ») ; l'empreinte ne bouge pas avec ce commit et aucune
   porte ne périme ces résultats. Tout projet déjà simulé avec une pose prise par correspondance (cas courant d'un toit
   châssis / intégré depuis ACAL1671) continue d'afficher « ligne « pose_libre » de la table société (D-ACAL-84) » (clé + numéro
   de décision), de même pour « aucune ligne « facade » » et la phrase « À compléter dans les réglages… ». Il faut une
   traduction à la lecture (ou accepter explicitement ce reste).
2. À la source pour le neuf : `thermique.py:104-124` (MENTION_CORRESPONDANCE l.104, MOTS_POSE, `_dite` l.119), `chaine_pertes.py:844` (OU_COMPLETER retiré,
   grep : plus aucun lecteur). La couverture passe par `motif_lisible` (`chaine_pertes.py:823`).
3. Tests renforcés (assertIn de clé → assertEqual de phrase), aucun supprimé. Aucun chiffre ne change.

## af2972a51 — Retour hors ligne — à reprendre
1. Phrase fausse. `ReleveVisite.jsx:115` « le relevé est gardé sur cet appareil et partira au retour du réseau » est dite à
   chaque Retour hors ligne, même quand rien n'est en file : un relevé n'entre dans `fileReleve` que par « Terminer »
   (`ReleveVisite.jsx:371`, dans `garderSurLeTelephone`). Sinon seules les mesures sont au brouillon, et le même écran dit le contraire :
   `releveTelephone.js:168-171` « elles s'enregistrent avec « Terminer le relevé » » / « Terminer le relevé garde le relevé… ».
   Le technicien peut partir en croyant le relevé envoyé. Le test R82 O4 vérifie précisément ce cas (aucun Terminer) et
   valide la phrase fausse.
2. Contournement à l'entrée, pas à la source : le rechargement est dans `useAtelierBoot.js:211` (`__taqinorRoofBooted` →
   `location.reload()`). Le retour par l'historique (bouton retour du navigateur / geste Android) hors ligne n'est pas couvert
   (déduit du code, non exécuté). « Terminer » ne navigue pas hors ligne (`ReleveVisite.jsx:382`, return avant `navigate`) : ok.

## 6b6a2624a — carte « Le plus de panneaux » jamais vide — sans réserve
1. `EtapePanneaux.jsx:350-353` : trois phrases en clair, aucun chiffre inventé, aucune clé. Tests R82 O7 verts (exécutés).

## fbe9075ca — pied d'actions en bas au téléphone — sans réserve
1. `58-telephone.css:552` ne touche que `.cal-tel > .cal-client-corps` (repli 2D, `VueClient.jsx:50`, scène `flex: none` 464 px) ;
   la vue 3D garde `.cal-coque-corps { flex: 1 1 0 }` (`58-telephone.css:432`) ; au bureau le corps est `display: contents`.
   Le test lit les vraies feuilles CSS dans jsdom (style calculé, pas de mise en page réelle).

## Facultatif
- `EtapePanneaux.jsx:353` : en lecture seule (bouton désactivé, `:424`) la carte dit « …dès que cette carte est choisie » ;
  `max && !(figures.panneaux > 0)` peut dire « Aucun panneau ne tient » pendant un passage transitoire.
- `thermique.py::motif_chaleur_non_comptee` cherche la surface par le seul `par_pan[].pan` ; une surface sans libellé ni id égal
  au nom servi ne serait pas reconnue (non vérifié). `poste_qui_prime` (poste thermique saisi) ignoré par la porte.
- `DiagrammePertes.test.jsx:302` garde l'ancienne mention (`pose_libre`, `D-ACAL-84`) comme exemple.
- `views/calepinages.py:1906` compte les variantes « non simulées » sans aucun verdict de péremption (préexistant).

A REPRENDRE: f17ff4b46 d959d7e18 af2972a51
