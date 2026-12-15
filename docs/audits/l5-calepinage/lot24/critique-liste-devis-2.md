# Critique — f5929bc6b (origin/lot24/liste-devis-2) : la liste ne relit plus la pose à une option

Lecture seule. Code lu dans l'arbre du commit (`git archive f5929bc6b backend/django_core/apps` extrait dans le scratchpad),
diff par `git show f5929bc6b` (2 fichiers : `quote_engine/etude_chiffrage.py` +12/-3, `tests/test_yopsb13_devis_query_budget.py` +63).
Django absent de l'hôte : aucun test exécuté, le test ajouté n'est PAS vérifié vert (CI).

## Le changement
`etude_chiffrage.py::_productible_canonique` (l. 289-316) prend `avec_pose=True` ; faux ⇒ `base_pose = None` sans appeler
`productible_pose.base_de_production` (l. 313). Appel `chiffrer_etude` l. 483-485 :
`avec_pose=not (_totaux_seuls and not deux_options)`. `productible_for_city` reste lu dans les deux cas.

## a. Appelants qui posent `_totaux_seuls` et ce qu'ils lisent — ok
- `git grep -n "_totaux_seuls" f5929bc6b -- backend frontend apps/web ':!*/tests/*'` : seuls `builder.py`, `etude_chiffrage.py`,
  `conditions_commerciales.py`. Le seul poseur est `builder.py::display_totals` l. 2626 (`builder.py:526` le lit des options).
- Le drapeau ne peut pas venir d'un client : `quote_engine/options_pdf.py::clean_pdf_options` (l. 107 s.) est une liste
  blanche sans `_totaux_seuls`.
- `display_totals` rend `{total, nb_options}` seulement (l. 2634-2637) ; `donnees` reçoit le `data` complet.
- Lecteurs de `display_totals` (grep `display_totals|_display_data_cache`, hors tests) :
  `serializers.py::_display` → `get_total_affiche` / `get_nb_options` (total, nb_options) ; `get_comparaison_options`
  (l. 888-928) lit `_display_data_cache` (prod_kwh, eco_*, roi_*) **seulement si nb_options == 2** (l. 889) ;
  `selectors_listes.py::total_du_moteur` l. 273-277 (total) ; `domain/etudes.py::ranger_totaux_affiches` l. 817-822
  (total, et `donnees` lu seulement en vérité l. 819) ; `crm/public_views.py:189` (total) ;
  `public/payload_variantes.py:266/269` (`.get('total')`). Aucun autre lecteur de `_display_data_cache` (seule l. 894).
- nb_options == 2 ⇔ deux_options : `builder.py` l. 1327-1341 (nb_options = 2 seulement si `option_servie == 'sans'`, qui
  exige `deux_options` l. 1301, ou si `deux_options`) ; aucune réaffectation de `deux_options` après 1139 (grep : 885, 1119,
  1136, 1139). Donc la carte A/B (seul lecteur de chiffres de production) garde la pose. Affirmation (3) : confirmée.
- Totaux arrêtés avant `chiffrer_etude` (l. 1522-1535) : `display_total`/`nb_options` 1327-1341 et 1372-1377,
  `total_sans/avec` 1378-1379 ; grep des affectations dans `builder.py` : aucune après 1379 sauf `data["display_total_multi"]`
  l. 1977 (dérivé de `display_total`). Affirmation (1) : confirmée.

## b. Refus / drapeau perdu — ok (pas de perte)
- `horaire/productible_pose.py::diagnostic_base_de_production` (l. 161-199) : la lecture du servi est sous `try/except`
  (l. 181-199) → ne lève pas ; `base_de_production` (l. 202-204) JETTE le motif (`[0]`). Aucun refus, aucun « périmé »,
  aucun badge ne sortait de ce chemin vers la liste.
- `_base_pose` n'est pas rendu par `chiffrer_etude` (tuple l. 832-836) ; il ne nourrit que `roi_kwargs.productible`
  (l. 522), `_roi_principal` (l. 319-333 : `productible_pertes_incluses`, `productible_source`) et `_co_productible`
  → `restituer_etude` (hypothèses ; `etude_restitution.py:340`). Le drapeau `regles_pose_reelle` vient de
  `regles_au_moins(devis, REGLES_POSE_REELLE_2111)` (`builder.py:2325`), pas de la pose. Affirmation (2) : confirmée.
- `calepinage/selectors_devis.py::productible_pose_servi` (l. 118-138) et `selectors.py::resultat_servi` (l. 1590-1621) :
  lectures pures (docstring + code : aucune écriture, aucun lancement de tâche lu). Sauter la lecture ne supprime aucun
  effet.

## c. Mémo `_SERVI_MEMO` et branche `origin/lot24/liste-devis` — ok
- Avec `avec_pose=False`, `_servi_du_brouillon` (seul écrivain du mémo, `productible_pose.py:143-153`) n'est pas appelé :
  rien n'est posé, donc rien à empoisonner pour un rendu complet ultérieur.
- `089f10c65` (liste-devis, non pliée) : `views/devis.py::DevisViewSet.list` ouvre `servi_lu_une_fois` et
  `_poser_poses_absentes` pose `None` pour les brouillons SANS calepinage actif (= la valeur que le sélecteur rendrait).
  Aucune dépendance de f5929bc6b sur elle. `git merge-tree --write-tree --name-only 089f10c65 f5929bc6b` → arbre
  `a4e7ea99…`, rc=0 (fusion propre, même module de test). Effet combiné : le gain de 089f10c65 ne vaut plus que pour les
  lignes à deux options.

## d. Marchés — ok
- C&I : `mode_ci` mettait déjà `base_pose = None` (l. 313) → aucun changement.
- Agricole / tout non résidentiel : `diagnostic_base_de_production` rend `None` avant toute lecture (« marché non
  résidentiel », l. 177-178) → aucun changement.
- Multi-villas : `display_total_multi` (l. 1977) et `totaux_multi` (1978-1982) posés avant `prod_kwh_multi` (1983) dans un
  `try` ; un total ne dépend pas de `roi`.
- Deux options : pose lue (exception confirmée ci-dessus).

## e. Test `test_liste_mono_option_ne_relit_pas_la_pose` — ok sur le fond, NON exécuté
- Non trivial : le devis `pose` (100 × 710 W = 71 kWc, `LIGNES_MONO` l. 52 ; `SERVI_POSE.kwc_simule` 71 ; brouillon,
  règles par défaut 15, `models.py:226`) et `nu` ont les mêmes lignes ; la dernière assertion exige
  `documents[pose]['prod_kwh'] != documents[nu]['prod_kwh']` → le document lit bien la pose (le test se garde lui-même).
- Parité : `_comparer_au_document` (l. 395-416) compare `total_affiche`, `nb_options`, carte A/B et ROI de la liste
  (sans pose à une option) au `build_quote_data` complet (avec pose). Un total qui dépendrait de la production rendrait ce
  test rouge. Les constantes 144000 sont identiques pour `pose` et `nu` : elles ne discriminent rien, la parité si.
- Le test-du-test annoncé (remettre `avec_pose=True` ⇒ `assertNotIn(pose.pk, lus_en_liste)` rouge) tient à la lecture.
- Non couvert par le test : multi-villas mono avec pose (aucun total n'en dépend à la lecture, cf. d).

## f. Gain — RÉDUIT, PAS CORRIGÉ (ACAL866 reste ouvert)
Aucune mesure après le correctif (ni par la lane ni ici). Estimation depuis `profil-liste-devis.md` :
- page 1 sous cProfile 28,10 s dont `_productible_canonique` 23,31 s ⇒ reste au mieux 4,8 s (≈ 3,7 s à chaud, 21,46 ×
  4,79/28,10), soit ≈ 0,15 s par ligne, SI aucune des 14 lignes conçues n'est à deux options ;
- chaque ligne conçue À DEUX OPTIONS garde ≈ 1,4 s (`resultat_calepinage` 1,42 s/appel) ;
- la page 2 (presque sans conception) mesurait déjà 8,46 s / 25 lignes ≈ 0,34 s par ligne de moteur hors pose
  (point 3 du profil, non traité).
⇒ attendu 3,7 à 8,5 s par page + 1,4 s par ligne conçue à deux options, contre la cible « nettement sous 2 s ». La synthèse
d'en-tête (`selectors_listes._totaux_par_statut`, appelée en parallèle) en profite aussi mais n'est pas mesurée.

## Verdicts
a ok · b ok · c ok · d ok · e ok (non exécuté) · f réduit (non corrigé). Aucun constat bloquant sur la justesse du commit.

## Non couvert
Exécution du test (Django absent) ; mesure sur la pile après correctif ; `etat_simulation_automatique` lu au profil
seulement (non relu ici) ; le test de 089f10c65 combiné à f5929bc6b non joué.

## FACULTATIF
- Si une étape aval levait dans le chemin avec pose et pas sans pose, la liste passait au repli et passe désormais par le
  moteur : totaux « au centime » d'après la docstring de `totaux_affichage_repli`, non revérifié.
- Le commentaire l. 477-482 fixe un invariant (« aucun total ne lit la production ») qu'aucune garde ne protège hors ce
  test ; tout futur total dérivé de `roi` le casserait en silence côté liste — le test de parité le verrait seulement sur
  ses trois fixtures.

A REPRENDRE: 1. ACAL866 (docs/plans/PLAN_AUDIT_CALEPINAGE.md) : ne pas clore en « corrigé » — mesurer la page 1 sur la pile après f5929bc6b, puis traiter le reste (lignes conçues à deux options ≈ 1,4 s chacune via etude_chiffrage.py:483-485, et ≈ 0,15-0,34 s/ligne de moteur hors pose, builder.py:2613 display_totals, point 3 du profil).
