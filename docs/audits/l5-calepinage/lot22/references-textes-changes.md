# Lot 22 — fichiers de référence dont un TEXTE a changé (lane `lot22/refus-references`, 06/12/2026)

Autorisation : réponse n° 3 du fondateur (`reponses-fondateur-0612-d.md`) — un fichier de référence (golden,
`contract_samples`) n'est mis à jour que si SEUL un texte y change. Chaque chaîne a été éditée à la main ; la preuve
« texte seul » est un parcours JSON avant / après (même suite de clés, même structure, aucune valeur non textuelle
changée) ; la preuve « identique à ce que le code produit » est dite à chaque ligne.

Format : fichier, chemin JSON, phrase avant → phrase après, preuve.

## Travail 1 — motif de l'étape « thermique » (`services/thermique.py::perte_thermique`)

Fichier : `backend/django_core/apps/calepinage/tests/golden_simulation/cascade_pluriannuelle_casablanca.json`
(`/attendu/cascade/etapes[11]/motif_omission_non_compare`)

- Avant : « La fiche du panneau ne porte pas son coefficient de puissance (« temp_coeff_pmax_pct_c ») : la perte
  thermique ne peut pas être calculée. Champ manquant : « fiche_module.temp_coeff_pmax_pct_c ». »
- Après : « La fiche du panneau ne porte pas son coefficient de puissance (« Coefficient de température Pmax ») : la perte
  thermique ne peut pas être calculée. Champ manquant : « fiche_module.temp_coeff_pmax_pct_c ». »
- Le « Champ manquant : « chemin » » final est le contrat relu par `a_renseigner.py` : il ne change pas.
- Preuve code : la fonction pure `perte_thermique({}, [])` appelée hors Django, privée de la phrase du forfait
  (`PHRASE_FORFAIT`, retirée par `etapes/thermique.py`) puis suivie du suffixe du contrat, est égale caractère pour
  caractère à la chaîne du fichier.
- Le mot « Coefficient de température Pmax » est le `<label>` du champ dans le formulaire de la fiche produit
  (`frontend/src/pages/stock/ProduitForm.jsx`, champ `temp_coeff_pmax_pct_c`).

## Travail 2 — motifs des blocs omis (`services/etapes/{batterie,hors_reseau,autoconsommation}.py`)

Qui lit la phrase : l'écran (`MotifAbsence.jsx` rend `motif_absence` tel quel) et le document client (la section
« autoconsommation » du rapport imprime `motif_absence` telle quelle, `rapport/autoconsommation.py::_motif`). Aucun code
ne relit le motif d'un BLOC : le contrat « Champ manquant : « chemin » » relu par `a_renseigner.py` est celui de l'ÉTAPE de
cascade (`etapes.etape_omise`), il ne change pas. Le suffixe des blocs devient « À renseigner : <nom que l'écran donne au
champ>. » (`services/etapes/champs_nommes.py`) ; un champ sans nom d'écran n'est pas cité.

Fichier : `backend/django_core/apps/calepinage/contract_samples/calepinage_simulation.json`
(3 chemins : `/exemple/…`, `/exemple_borne_haute/…`, `/exemple_profil_publie/batterie/capacites_candidates/par_motivation/pointe/motif_absence`)

- Avant : « Classer des capacités par la pointe exige un seuil d’effacement SAISI (kW) : aucun seuil n’est deviné.
  Champ manquant : « batterie.seuil_effacement_kw ». »
- Après : « Classer des capacités par la pointe exige un seuil d’effacement SAISI (kW) : aucun seuil n’est deviné.
  À renseigner : Seuil d’effacement. »
- Preuve code : `avec_champ(<motif lu tel quel dans services/batterie.py l.1834-1835>, 'batterie.seuil_effacement_kw')`,
  appelée hors Django (fonction pure), est égale caractère pour caractère à la chaîne écrite. Le chemin passé est celui que
  construit `etapes/batterie.py` (`f'{CLE_CONTEXTE}.{refus.champ}'`).
- Source du nom : `PanneauBatterie.helpers.js::CHAMPS_BATTERIE` (« Seuil d’effacement (kW) », sans l'unité).

## Job 3 — `services/chaine_pertes.py` (météo) et `services/performance.py` (PR corrigé)

Lecteur de la phrase : le refus météo (`MeteoIndecise.motif`) est lu par l'ÉCRAN (corps de refus 400 de la simulation,
`manquants_simulation.py` pour le pré-contrôle) ; les motifs de `performance.py` sont lus par un CLIENT D'API
(`resultat['performance']`, `motif` et `motif_pr_corrige_temperature`) : aucun fichier de `frontend/src` ni `apps/web` ne lit
`motif_pr_corrige_temperature`.

Aucun fichier de référence (golden, `contract_samples`) ne porte ces phrases : les clés `fiche_module.temp_coeff_pmax_pct_c`,
`serie_horaire.t_cell_c` et les noms « gi_w_m2 », « mode_meteo » n'y figurent dans aucun motif
(`calepinage_simulation.json` ne porte que `motif_pr_corrige_temperature` vide ou « Aucune simulation lancée… », inchangés).
Seuls des tests portaient l'ancien texte ; ils sont mis à jour dans le même commit.

## Job 4 — `services/layout.py` : le jeton absent et la zone absente

Lecteur de la phrase : l'ÉCRAN (corps de refus 400 d'une écriture par section ou d'une cote de relevé, `services/releve.py`
relit la même constante) et le client d'API. La clé reste le `champ` du refus (`base_empreinte`, `zone_id`).

Fichier : `backend/django_core/apps/calepinage/contract_samples/calepinage_releve.json` (`/refus_jeton_manquant_400/base_empreinte`)

- Avant : « Jeton manquant : envoyez base_empreinte, l'empreinte du document ouvert. »
- Après : « Il manque l'empreinte du document ouvert : rechargez le calepinage, puis recommencez. »
- Preuve code : `MESSAGE_JETON_MANQUANT` lu par l'AST de `services/layout.py` (hors Django) est égal caractère pour caractère à
  la chaîne écrite ET à `views/calepinages.py::JETON_MANQUANT` (assertion de `edit_releve.py`). Diff : 1 ligne, texte seul.
- « Zone manquante : zone_id est obligatoire. » devient « Zone manquante : indiquez la zone à modifier. »
  (`MESSAGE_ZONE_MANQUANTE`) : aucun fichier de référence ne la porte.
- LIMITE : `views/calepinages.py` (interdit à cette voie) garde SA copie littérale de la phrase ; le test
  `test_lot22_jeton_manquant.py` impose l'égalité. Pour n'avoir qu'UNE constante, la vue doit faire
  `JETON_MANQUANT = MESSAGE_JETON_MANQUANT` (elle importe déjà `..services.layout`).

## Job 5 — les jumeaux « est omis / OMISE » affichés (critique D4)

Lecteur : l'ÉCRAN (`MotifAbsence.jsx`) et le PDF (section « autoconsommation », `rapport/autoconsommation.py::_motif`) pour les
motifs de blocs ; le verdict électrique (`services/electrique.py`) pour la norme non applicable. Vocabulaire du commit 3cd16be61 :
« n'est pas calculé ». Codes de tâche (CAL153) et clés de bloc (« batterie », « hors_reseau ») retirés des mêmes phrases.

Fichier : `backend/django_core/apps/calepinage/contract_samples/calepinage_evaluation_electrique.json`
(2 chemins : `/exemple_a_completer/publication/motifs[1]/libelle` et `/exemple_a_completer/publication/phrase`, qui reprend le libellé)

- Avant : « aucune norme électrique n'est applicable : sections, chutes de tension et check-list de terre sont OMISES »
- Après : « aucune norme électrique n'est applicable : sections, chutes de tension et check-list de terre ne sont pas calculées »
- Preuve code : la constante de repli de `services/electrique.py::_motifs_de_la_norme` (lue par l'AST, hors Django) est égale caractère
  pour caractère à la chaîne écrite. `statut: "omis"` (clé de statut) et `code` ne changent pas. Diff : 2 chaînes, 0 clé, 0 nombre
  (`textseul.py`).

Non touché, faute d'émetteur : `contract_samples/calepinage_pertes_cascade.json` ll.110 et 191 (« Aucun taux d'indisponibilité
saisi pour cette société : l'étape est OMISE… ») — aucune chaîne du code (`services/`) ne produit ce texte (l'étape
`indisponibilite.py` dit « Aucune fenêtre d'arrêt saisie… ») : la condition (c) ne peut pas être prouvée, le fichier reste tel quel.

## Ajout du 06/12 (vérification finale des fichiers de référence) — phrase du couple panneau / onduleur

Fichier : `backend/django_core/apps/ventes/contract_samples/etude_horaire.json` (6 chaînes : ll. 364, 377, 489, 502, 667, 680), commit 05c03214d.

- Avant : « … entrée MPPT 1 : 1 chaînes en parallèle → Imp cumulé 17,6 A > courant d'entrée admissible 13,5 A (Isc cumulé 18,6 A) — ÉCRÊTAGE permanent, répartir une chaîne par entrée MPPT ou prendre un onduleur à entrées plus larges. »
- Après : « … configuration supposée, aucune pose relue (16 panneaux en 1 chaîne de 16 panneaux, -5,0 °C par grand froid, 70,0 °C par forte chaleur) — entrée MPPT 1 : Imp 17,6 A > courant d'entrée admissible 13,5 A : ce panneau ne convient pas à cet onduleur — ÉCRÊTAGE permanent, prendre un onduleur à entrées plus larges. »
- Nature : phrase d'avertissement INTERNE (jamais dans le PDF ni la page client, vérifié dans `critique-compat-materiel.md`). Aucun champ numérique du fichier ne change ; les deux valeurs comparées (17,6 A et 13,5 A) sont inchangées.
- Ce qui bouge DANS la phrase : le rappel « Isc cumulé 18,6 A » disparaît ; l'hypothèse du calcul (nombre de panneaux, chaînes, deux températures) est désormais dite (règle du 17/11 : tout ce qui est supposé est dit).
- Preuve : la phrase « après » est celle calculée sur la branche par le critique (`critique-compat-materiel.md`, section Q2) ; non recalculée par le vérificateur final (`verification-references-lot22.md`).
- Statut : hors de la lettre de D-ACAL-242 (des nombres apparaissent et disparaissent dans une phrase). Gardé dans le lot parce que l'exemple doit dire ce que le serveur sert ; À MONTRER au fondateur (liste des questions du matin).

## Lane `lot22/restes-e` — motif du bloc « batterie » de l'exemple vide (`calepinage_simulation.json`)

Fichier : `backend/django_core/apps/calepinage/contract_samples/calepinage_simulation.json` (`/exemple_vide/batterie/motif_absence`, ligne 1482). Édité à la main, texte seul.

- Avant : « Aucune batterie n'est déclarée sur ce calepinage : le bloc « batterie » est OMIS. »
- Après : « Aucune batterie n'est déclarée sur ce calepinage : la batterie n'est pas calculée. Une batterie supposée changerait le taux d’autonomie, donc la proposition faite au client. Pour la calculer, ajoutez le produit batterie au devis lié, puis relancez la simulation. »
- (a) Constante : `services/etapes/batterie.py::MOTIF_SANS_DECLARATION` (l. 111-116), servie par `_omission(MOTIF_SANS_DECLARATION, ...)` (l. 527). `champs_nommes.avec_champ(motif, 'batterie.groupes')` ne lui ajoute rien : la chaîne servie est égale caractère pour caractère à la valeur du fichier après correction (vérifié par un script Python hors Django, qui lit la constante dans la source).
- (b) Même suite de clés, même structure, une seule valeur différente (celle-ci, une chaîne) : parcours JSON avant / après, écarts = `[('/exemple_vide/batterie/motif_absence', 'valeur', 'str')]` ; `git diff` : 1 ligne.
- (c) `PYTHONIOENCODING=utf-8 python scripts/check_api_shapes.py` : OK (361 endpoints agrégés + 447 ressources, aucun mock de test ne contredit le serveur).

## Travail 2 — ordre de fin du journal du builder, mode devis (`lot22/golden-ordre`)

- Fichier : `frontend/src/features/calepinage/__golden__/toitureDesign.devis.boot.json`, tableau `api_builder_appels`.
- Avant : `serializeLayout`, `serializeLayout`, `setReferenceContourVisible [true]`, `serializeLayout`. Après : `serializeLayout`, `serializeLayout`, `serializeLayout`, `setReferenceContourVisible [true]`.
- Cause (bissection d'une lane précédente) : `RailGuide.jsx`, commit ac26a43bc — `useLecturePretInitiale` ajoute un rendu, donc `setReferenceContourVisible(true)` arrive après le troisième `serializeLayout`. Changement voulu.
- Preuve : déplacement pur de l'entrée `setReferenceContourVisible` (même ensemble d'entrées avant / après, reste du JSON identique, aucun chiffre) ; le journal du boot passe 5 fois sur 5 dans les trois modes (lead, devis, calepinage ; calepinage inchangé).

## Lane `lot22/reprise-ci2` — le motif « batterie » de l'exemple vide redevient le constat (reprise de ecdfc3b60)

Fichier : `backend/django_core/apps/calepinage/contract_samples/calepinage_simulation.json` (`/exemple_vide/batterie/motif_absence`, ligne 1482). Édité à la main, texte seul.

- Avant : « … donc la proposition faite au client. Pour la calculer, ajoutez le produit batterie au devis lié, puis relancez la simulation. »
- Après : « Aucune batterie n'est déclarée sur ce calepinage : la batterie n'est pas calculée. Une batterie supposée changerait le taux d’autonomie, donc la proposition faite au client. » (le texte d'avant ecdfc3b60)
- Pourquoi : l'exemple décrit le document RANGÉ, que le rapport d'étude imprime tel quel (`rapport/autoconsommation.py::html_de_section`) ; une consigne d'installateur n'y a pas sa place. La consigne (batterie choisie sur le calepinage, sinon produit batterie du devis lié) est ajoutée à l'écran seul, par `rapport/champs_lisibles.py::_avec_consigne_batterie`.
- (a) Constante : `services/etapes/batterie.py::MOTIF_SANS_DECLARATION`, lue par l'AST hors Django : égale caractère pour caractère à la valeur du fichier.
- (b) Parcours JSON avant / après : écarts = `[('/exemple_vide/batterie/motif_absence', 'valeur', 'str')]`.
- (c) `PYTHONIOENCODING=utf-8 python scripts/check_api_shapes.py` : vert (« OK : 361 endpoint(s) agrege(s) + 447 ressource(s) a serialiseur sous contrat »).

## Lane `lot22/reprise-chaleur3` (point D) — motif « chaleur » d'une ligne à renseigner (`calepinage_simulation.json`)

Fichier : `backend/django_core/apps/calepinage/contract_samples/calepinage_simulation.json` (`/exemple_ligne_a_renseigner_avec_motif/motif`, ligne 3961). Édité à la main, texte seul.

- Avant : « aucune ligne « south » dans la table société des coefficients par type de pose. »
- Après : « aucune ligne « Plein sud » dans la table société des coefficients par type de pose. »
- Cause : une clé technique (`south`) n'est plus jamais dite ; le mot est celui du constructeur de toit (`BuilderToit.jsx`, `data-family="south"` → « Plein sud »), porté par `services/etapes/thermique.py::MOTS_POSE`.
- Preuve code : `test_acal_completude_simulation.ARenseignerTest.test_reglage_rempli_mais_table_sans_ligne_sert_le_motif` (plan `kind: south`, `thermique.appliquer` puis `a_renseigner.construire`) attend désormais cette phrase caractère pour caractère et passe (harnais pur hors Django).
- Texte seul : parcours JSON avant / après, écarts = `[('/exemple_ligne_a_renseigner_avec_motif/motif', 'valeur', 'str')]` ; `git diff` : 1 ligne.
