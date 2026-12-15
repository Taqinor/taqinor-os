# Relecture adverse — cloud/ci-ete
Tête relue : 36a627e0c0 (relues avant : 32f92f5474, f79ea712c0) · base : origin/dev-lot25, une seule base de fusion 2909ce1b8b · 2026-12-15
Suite relue : 4f189d929e (« le statut du devis décide si la facture d'été est lue »), 32f92f5474 (« commande à blanc… »), 36a627e0c0 (assertion « été absente ») ; aucun autre commit.
Tâches visées : ACAL1230 (D-CIQ-28 = prendre_ete) ; touche ACAL1227. Diff branche : 4 fichiers (`etude_ci.py`, `suppositions_ci.py`,
test `test_ciq118_etude_ci_preview.py`, nouvelle commande `management/commands/acal_dryrun_ete_ci.py`). Aucun golden, contract_samples ni liste d'exceptions.

## Exécuté
- Script pur `scratchpad/scripts/ci_ete_check2.py` (django.setup sans base, arbre jetable à 32f92f5474) :
  brouillon sans étude / étude rangée SANS trace / AVEC trace → True, True, True ; brouillon avec date d'envoi → True ;
  envoye, accepte, refuse, expire (et « signe », statut inexistant) : sans étude False, rangée sans trace False, rangée avec trace True.
  `_consommation` : été lu et été = hiver → trace posée ; été lu, 7000/5000 → hiver ×4, été ×6, hiver ×2 + trace ; été non lu → hiver ×12, pas de trace.
  `nature()` de la commande : mois d'été / trace seule / alerte seule, comme attendu.
- `manage.py test` FactureEteNonLueAcal1227 + EstimationPuissanceMaxTests + ModuleRetenuPanneauParDefautTests (sans base) : Ran 9, OK.
- Mutant `etude_ci.py::ete_de_la_fiche_lu` (« brouillon » retiré du tuple) : script → brouillon rangé False (la règle casse) ;
  les 9 tests sans base restent VERTS (les gardes sont dans `EteDeLaFicheDciq28`, TestCase avec base, non exécutable ici). Arbre remis propre.
- flake8 (max 120) sur les 3 fichiers Python touchés : exit 0.

## Suite relue : 36a627e0c0 (une ligne de test)
- `test_ciq118_etude_ci_preview.py::EteDeLaFicheDciq28::test_etude_rangee_garde_son_rendu_champ_par_champ` l.1135 :
  `assertNotIn(SOURCE_ETE_LUE, json.dumps(hypotheses))` devient `json.dumps(..., ensure_ascii=False)`.
- La chaîne comparée est celle de la production : `etude_ci.py::SOURCE_ETE_LUE` (l.496), ajoutée telle quelle à la source de
  l'hypothèse `consommation` (`_consommation`, l.592) quand `res.ete_lu`. Elle est aussi lue par `_trace_ete` (l.504).
- Avant, l'assertion était trivialement vraie : SOURCE_ETE_LUE contient « é », que json.dumps écrit `\u00e9`. Preuve (venv, -I, chaîne
  lue dans etude_ci.py à 36a627e0c0) : source avec la trace → « ancien (ascii) : False | nouveau (ensure_ascii=False) : True ».
  L'apostrophe n'est pas échappée par json : la nouvelle comparaison est exacte.
- Jumeaux dans le fichier : l.1161 (assertIn, même chaîne) et l.283 utilisaient déjà `ensure_ascii=False`. Aucun autre `json.dumps` comparé à un texte accentué.
- Test NON exécuté (TestCase avec base Postgres) : je n'ai vu ni le passage au vert ni un mutant rouge.

## Bloquant
aucun.
- B1 (relecture f79ea712c0) — CORRIGÉ. `etude_ci.py::ete_de_la_fiche_lu` : statut None/''/brouillon ⇒ lue, même étude rangée ;
  sinon seule la trace D-CIQ-28 de l'étude rangée ouvre l'été (envoyé rangé avant la règle ⇒ hiver ×12, chiffres inchangés). Preuve : script ci-dessus.
  Statut monotone : aucun chemin ne remet un devis en brouillon (grep `statut=…BROUILLON` dans apps/ventes : seulement créations,
  révision, clone, et un dry-run en mémoire annulé). Test réécrit dans le bon sens : `test_brouillon_range_avant_l_ete_prend_l_ete_au_recalcul`
  (mois d'été = `MOIS_ETE_FACTURE` changent, à la hausse, trace présente, plus d'alerte) ; ajoutés : `…puis_envoye_ne_bouge_plus`
  (7000 et été = hiver : étude identique après envoi), `test_envoye_revise_la_v_plus_1_brouillon_prend_l_ete` (V1 inchangée). Non exécutés (base).
- B2 (relecture f79ea712c0) — CORRIGÉ. `acal_dryrun_ete_ci.py::Command.handle` : tout sous `connection.execute_wrapper(_lecture_seule)`
  (toute requête non SELECT ⇒ CommandError) ; aucun `save`/`update` ⇒ aucun signal ; sortie = identifiant interne, société, statut, nature,
  aucun montant ni référence ni nom ; sortie console seulement, aucun fichier du dépôt écrit ; `--company` filtre (défaut : toutes, commande d'admin).
  Même code pour la trace (`etude_ci._trace_ete`) ; le statut est réécrit (« brouillon ») mais équivaut à `ete_de_la_fiche_lu` pour les 5 statuts du modèle.
- Révision V+1 d'un envoyé : `revision_visite_ci.py` appelle `etudier_ci(devis=cible)` sur la V+1 brouillon puis rafraîchit en forcé ⇒ été lu ;
  la V1 envoyée garde sa règle. Conforme à D-CIQ-28 (« nouveaux devis seulement » : une V+1 est un nouveau devis) et au Given d'ACAL1230 (BROUILLON).

## Facultatif
- Fidélité de la liste (cas limite) : `_consommation` lit l'été aussi quand quelques `factures_mad` (moins de 12) côtoient la facture d'hiver,
  mais rend la feuille `factures_mad` (script : « partiel+hiver → factures_mad, série été ») ; la commande filtre `== 'facture_hiver_mad'` :
  un tel brouillon changerait sans être listé. Même angle mort dans l'alerte ACAL1227 (`alerte_facture_ete_non_lue`). Fréquence en base non mesurée.
- « changerait au prochain recalcul » : seulement au recalcul FORCÉ (PATCH complet, révision, réappliquer) ; l'empreinte (`_empreinte`)
  ne contient pas l'été de la fiche, un recalcul simple rend l'étude rangée telle quelle.
- ACAL1230 nomme « drapeau de rendu par migration, patron C4A » ; le statut le remplace (garantie équivalente vu la monotonie). À noter au plan.
- Envoyé rangé AVEC trace, été de la fiche modifié après envoi, puis « Réappliquer le lead » (forcé, QJR5 « corrigé sur place ») :
  l'hiver reste la copie du devis, l'été vient de la fiche actuelle (jamais copié dans `etude_params`) ⇒ asymétrie. Geste explicite, hypothétique.
- Corrigé depuis f79ea712c0 : trace absente quand été = hiver (script : trace posée). Toujours vrais : hiver possible depuis l'écran et été depuis
  la fiche (deux sources) ; source « … (règle résidentielle) » est un libellé interne montré à la commerciale.

## Non vérifié
- Toute la classe `EteDeLaFicheDciq28` (Postgres) dont les 2 tests de la commande à blanc ; donc aucun mutant vu rouge sur un test du dépôt.
- Exécution réelle de `manage.py acal_dryrun_ete_ci` sur une base ; rejeu R4-03 (lead 117) ; PDF C&I et écran.

PRÊTE
