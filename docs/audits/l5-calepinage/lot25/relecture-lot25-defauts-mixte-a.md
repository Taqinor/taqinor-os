# Relecture adverse — lot25/defauts-mixte-a
Tête relue : 538fa17ced · base : origin/dev-lot25 bdcd40f2b9 · 2026-12-15
Commits retenus : la branche est déjà repliée (`rev-list --count origin/dev-lot25..` = 0). Fusion trouvée dans `git log --merges --first-parent origin/dev-lot25` : 0d200964a9 « Merge … origin/lot25/defauts-mixte-a into lot25/pli-1 » (une seule fusion). `git log --no-merges 0d200964a9^1..0d200964a9^2` donne 5 commits : a90e3f3d9d (ACAL1213/1214), f6bbf80d34 (ACAL1260), 8974a69af1 (ACAL1337), 18a95d3e37 (test ACAL1229/1263), 538fa17ced (test ACAL1265/2063).
Tâches visées : ACAL1213, 1214, 1260, 1337 (code) ; ACAL1229, 1263, 1265, 2063 (tests seuls). Défauts d'origine : verdicts-cloud-mixte-a.md (DÉFAUT 1213/1214/1260/1337) et verdicts-deja-faites.md (1229/1263/1265/2063).
## Exécuté
- vitest CarteEconomieCi.test.jsx + ventesApi.acceptation.test.js + PanneauAgricole.test.jsx : 3 fichiers, 69 tests verts.
- node --test entreesPompageLead.test.mjs sizingReducer.test.mjs : pass 67, fail 0.
- eslint (8 fichiers front changés) : 0 erreur. py_compile (4 fichiers) : ok. flake8 : aucune config dans le dépôt ; à 79 col. seulement des E501 anciens, à 120 col. propre.
- manage.py test (SimpleTestCase / unittest, sans base) UneCouleurParChaine + test_agr116 Alertes + M6GarantiesResidentiellesTests : Ran 25, OK.
- D-ACAL-242 : `git diff --name-only 0d200964a9^1 538fa17ced | grep golden|contract_samples|exception|__snapshots__` : rien.
- Mutants (remis propres ensuite) : M1 1213 condition commune remise : ROUGE. M2 1214 `p.poste` remis : ROUGE. M2b 1214 `{o.cle} : {o.motif}` remis : RESTE VERT. M3 1260 branche tension retirée : ROUGE (not ok 25). M4 1229 délai 60000 : ROUGE ; délai 300000 : reste vert. M5 1263 hook forcé à 'residentiel' : ROUGE. M6 1337 retour à 2 styles : ROUGE. M7/M7b 1265 « (D-AGR-4) » remis dans l'un puis l'autre message : ROUGE. M8 2063 `_lignes_option_rendue` rend l'option dès `avec_ok` : ROUGE.
- Sonde serveur `pompe_existante` (VARIATEURS de test_agr118) : plaque {cv 7,5, 380 V, tri} ⇒ source_kw=cv, kw_derive=5.5, alertes [kw_plaque_a_relever, production_omise] ; même plaque + kw '5.52' ⇒ source_kw=plaque, kw_derive=None, alertes [aucun_variateur, production_omise] (alerte « à relever » disparue).
- Sonde front `entreesPompageDuLead` (7,5 CV, 380 V, existante, 8 h) ⇒ `{"plaque.tension_v":"380","mode_pompe":"existante","besoin.heures_actuelles_jour":"8","plaque.kw":"5.52"}` : pas de `plaque.phases`.
## Bloquant
B1 — `frontend/src/features/ventes/quote/entreesPompageLead.js::entreesPompageDuLead` (f6bbf80d34, ACAL1260) : le kW tiré des CV est ÉCRIT dans `saisie['plaque.kw']` = '5.52'. Chemin réel : DevisGenerator.jsx::appliquerEntreesPompage l.1169-1198 → setPompageSaisie → etudePompagePreviewPur.js::construireCorpsPompage l.167 envoie `plaque.kw` au serveur. Conséquences (sonde ci-dessus) :
  a) le serveur prend 5,52 pour un kW RELEVÉ sur la plaque : l'alerte `kw_plaque_a_relever` disparaît et un variateur est cherché sur ce kW, alors que `core/pompage/conception.py::pompe_existante` (docstring + commentaire ACAL1260) et la note de contrat `etude_pompage_preview.json` l.1321 disent « JAMAIS écrit dans plaque.kw … l'alerte reste levée et aucun variateur n'est choisi dessus » ; PanneauAgricole.jsx l.509-515 le dit aussi (« le champ reste une saisie vide ») et sa note « à relever sur la plaque » s'efface dès que le champ est rempli ; après enregistrement, le devis garde 5,52 sans trace de son origine.
  b) chiffre visible faux : le champ montre 5.52, la tâche dit « vaut 5,5 » et le serveur sert 5,5 (`kw_normalise_depuis_cv`, moteur normalisé) ; seconde conversion `KW_PAR_CV = 0.7355` côté JS alors que le texte exige « la conversion du serveur … via la valeur servie » (et l'en-tête du fichier : « le JS ne calcule rien de neuf »). Le commentaire « même table que le serveur » est faux (le serveur normalise).
  c) partiel : le constat vise « l'alimentation de la PLAQUE quand seule la tension est connue » dans entreesPompageDuLead ; la correction ne pose que `pompeAlim` (sizingReducer.js) ; « Plaque : phases » (`plaque.phases`, celle que lit le serveur) reste vide (sonde).
  Le test ajouté (`entreesPompageLead.test.mjs` « ACAL1260 — CV seuls ») épingle 5.52 : il verrouille le défaut.
## Facultatif
- ACAL1214 : repli `p.libelle || '—'` au lieu de « repli sur la clé » du texte ; sans effet aujourd'hui (economie_ci.py l.104/130/133/183 servent toujours `libelle`). Les omissions ne sont pas testées (M2b reste vert : « van_mad » pourrait revenir à l'écran sans rougir).
- ACAL1229 : `toBeGreaterThanOrEqual(120000)` au lieu du `toBe(120000)` demandé par verdicts-deja-faites ; les deux mutants nommés (60000, option retirée) rougissent, un délai de 300 s passerait.
- ACAL1263 : le test rend le hook `useGabaritMarche` (appelé par DevisGenerator.jsx:828), pas DevisGenerator entier ; accepté par le verdict, mutant rouge.
- ACAL1337 : correct (légende et liaisons passent par le même `_trait_de_chaine`, aucun autre rendu des chaînes trouvé dans core/electrique ni apps/calepinage/services).
## Non vérifié
- Tests à base (test_acal_sld_conception_reelle, test_agr124) et rendu PDF/DXF du schéma : pas de Postgres. Aucun navigateur : rien regardé à l'écran.
- Choix réel d'un variateur sur 5,52 kW avec le vrai catalogue (la sonde utilise les VARIATEURS de test, qui rendent `aucun_variateur`).
A REPRENDRE:
- B1 ACAL1260 : ne pas écrire le kW dérivé dans `plaque.kw` (afficher `pompe.kw_derive` servi, 5,5, avec « tiré des CV du lead ») ; poser `plaque.phases` depuis la tension seule ; réécrire le test qui épingle 5.52.
