# Vérification des preuves R10 (lot 18-a) — 2026-12-05

Vérificateur indépendant, lecture seule. Sources relues : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R10.md`,
`C:/dev/taqinor-pile-revue/tmp/preuves/R10/` (`.out`, `.png`, scripts `.mjs`), texte complet des tâches dans
`docs/plans/PLAN_AUDIT_CALEPINAGE.md` (l. 1011, 1012, 1013, 1161, 1190, 1195, 1355, 1358), code de la branche courante.
Aucun test lancé : `python manage.py test …` échoue avant tout test (`ImportError: Couldn't import Django`, pas d'environnement virtuel dans ce poste).

## Synthèse

| id | Preuve en direct demandée | verdict |
|---|---|---|
| ACAL858 | ÉCRAN (PA2.5 : « matériel non désigné » orange, plus de « Publiable » seul) | COCHABLE AVEC ÉCART |
| ACAL687 | pile locale : saisir 1 phase dans « Saisies électriques », le verdict ne la redemande plus (saisie + lecture du verdict) | COCHABLE AVEC ÉCART |
| ACAL860 | DONNÉE servie (PA2.5 : ouvrir la route sur un calepinage réel, rouge en tête, vert en queue) | COCHABLE |
| ACAL627 | DONNÉE servie (pile locale : appeler la route avec deux produits du catalogue et une température) | COCHABLE AVEC ÉCART (R10 la disait partielle) |
| ACAL964 | ÉCRAN (PA2.3 : plus de mot à tiret bas dans les listes, « rejoué par l'orchestrateur ») | COCHABLE AVEC ÉCART (R10 la disait partielle) |
| ACAL859 | ÉCRAN/DONNÉE : régler la tolérance puis simuler, la ligne d'écart change d'état | NON COCHABLE |
| ACAL961 | ÉCRAN : « Ajouter un préréglage », liste des champs avec unités | NON COCHABLE |
| ACAL675 | DONNÉE + document : arret_rapide « oui », l'organe figure au schéma unifilaire et à la nomenclature | NON COCHABLE |

Observation « sans pan et prêt » : CONFIRMÉE, mais SEULEMENT pour un calepinage de pompage (détail plus bas).

## ACAL858 — COCHABLE AVEC ÉCART

Prouvé :
- Écran `ACAL858_05_359_onduleur_non_designe.png` (relu) : panneau « Prêt à envoyer ? 4 points à régler », ligne « Matériel électrique désigné / Non désigné » avec un triangle orange et « Régler », ligne « Dossier électrique / À compléter ». Aucun « Publiable » dans le panneau.
- Donnée : `ACAL858_859_rows.out`, ligne `[359,"materiel_designe","a_regler","Non désigné","onduleur non désigné — désignez-le dans l'onglet Matériel électrique",null]` ; `[359,"verdict_electrique","a_regler","À compléter",…]`. La clause « fini quand » (« sans onduleur désigné ⇒ à régler : matériel non désigné ») est bien vue sur 359 et 327.
- `ACAL858_b.out` (391) : module absent, onduleur désigné (`provenance: explicite`). C'est le cas « sans module », pas « sans onduleur ».

Écarts :
1. Le texte de la tâche dit `a_regler` « à compléter : N points ». Le code sert « À compléter » sans N, et `info` « Détaillé ci-dessous » quand les lignes de détail portent tous les points (`services/pret_a_envoyer.py::_verdict_electrique`, docstring N4 lot 11 et ACAL1539). Ce changement vient d'une tâche postérieure (ACAL1539) ; il n'est couvert par AUCUNE décision de `docs/audits/decisions.yml` (grep `ACAL1539|Détaillé ci-dessous` : 0 ligne).
2. L'onglet Verdict de 359, seul endroit où « Publiable » peut encore s'écrire (`frontend/src/features/calepinage/electrique/VerdictElectrique.jsx` l. 403-405 : repli `publiable ? 'Publiable' : …` quand `etatServi` manque), n'a pas été capturé sur 359. Il a été lu sur 421/422 (`ACAL687_03_*.out` : « Dossier électrique : À compléter : 3 points »).
3. Captures mal nommées : `ACAL858_01_materiel_non_designe_ecran.png` montre 422 SANS ligne « Matériel électrique désigné » (le moteur a désigné le matériel), et `_04_391_sans_materiel.png` montre un module absent avec un onduleur désigné. `ACAL858_a.out` : les trois gestes (« rien », « module sans onduleur », « les deux ») rendent tous `ok « Désigné »`. Le cas dur n'a donc PAS été monté sur la copie : il a été trouvé sur des calepinages existants (359, 327).
4. L'infobulle « ? » n'a pas été ouverte (`ACAL858_c359.out` : `"q": "no ?"`, `"pop": []`). La Preuve en direct ne la demande pas.

Pour lever l'écart 2 : ouvrir 359, puis Électrique > Réglages avancés > Verdict électrique, et capturer `[data-testid="calx249-publiable"]` (attendu : « À compléter : N points »).

## ACAL687 — COCHABLE AVEC ÉCART

Prouvé :
- Rien saisi : `ACAL687_b.out` (421, `### 0 rien saisi`) contient le motif « Le nombre de phases du branchement n'est pas saisi… ». Même chose dans `ACAL687_a.out` (420 et 412).
- Phases = 1 seulement dans l'entrée électrique (422) : écran `ACAL687_03_verdict_phases1seule.png` (relu : « le branchement est saisi à 1 phase(s)… », source « saisie — phases (Saisies électriques) »), texte dans `ACAL687_03_phases1seule.out`.
- Raccordement = 3 en plus (421) : écran `ACAL687_03_verdict_raccord3.png` (relu : « saisi à 3 phase(s) », source « saisie — phases (Raccordement, prioritaire sur Saisies électriques) »).
- Aucune réécriture : `ACAL687_b.out` (« GET raccordement saisie.phases=null » après l'entrée à 1) et `ACAL687_c.out` (« entree stockee phases=1 » après le raccordement à 3).

Écarts :
1. Les SAISIES ont été faites par l'API, pas tapées dans les formulaires : `m2.mjs` l. 7 (`POST …/entree-electrique/ {phases:1}` sur 422), `a687b.mjs` (421), `a687c.mjs` (`POST …/raccordement/ {phases:3}`). Seule la lecture du verdict a été faite à l'écran. La trace dit « joué à l'écran » : c'est vrai pour la lecture seulement. Cela reste équivalent, puisque le formulaire passe par la même route (`SaisiesElectriques.jsx` l. 17 : « postés par `POST entree-electrique/` »). Aucune décision ne couvre ce remplacement.
2. Le cas « jugé » (fiche onduleur qui publie son régime) n'a pas été monté : la fiche du matériel des copies ne porte pas `phases`, donc le motif reste « non vérifiable ». Ce cas est couvert par `backend/django_core/apps/calepinage/tests/test_acal_raccordement_unique.py::PhasesDeSaisiesElectriquesTest::test_une_phase_saisie_ailleurs_est_jugee_et_sa_source_citee` (statut `bloquant`) et `::test_la_saisie_de_raccordement_l_emporte_et_le_dit` (statut `ok`). Ces tests n'ont pas été lancés ici.

## ACAL860 — COCHABLE

Comptes refaits sur `ACAL860_all.out` (awk) :
- 420 lignes ; HTTP 200 sur les 420.
- `pret` : 414 `false` et 6 `true` (250, 64, 61, 46, 25, 20), tous avec 0 bloquant et 0 à régler.
- Colonnes `trié` et `cohérent` (calculées par `a860b.mjs` : ordre bloquant ≤ à régler ≤ info ≤ ok ; `pret` ⇔ 0 et 0 ; comptes = nombre de lignes de chaque état) : `true true` sur les 420.
- Clés racine = celles de l'exemple du contrat sur les 420.

`ACAL860_scan.out` ne couvre que 100 calepinages, pas 420. Script de contrôle (scratchpad `tri.py`) : 100 lignes, 0 non triée, 0 écart de compte.

Pour « rouge en tête, vert en queue », `ACAL860_first.out` (420) ouvre sur `terre_protections` `bloquant` et finit sur `compatibilite_equipements` `ok`.

`ACAL860_forme.out` :
- 0 contrôle hors forme ; 25 codes ; aucun hors `codes_produits` ; aucun réservé.
- `modifie_le` et `statut` identiques avant et après (un seul calepinage).
- id absent ⇒ 404 ; `?etape=electrique` ⇒ 200.

Notes, sans effet sur le verdict :
- « 404 autre société » n'a pas été joué ; ce n'est pas demandé par la Preuve. Il est couvert par `backend/django_core/apps/calepinage/tests/test_pret_a_envoyer.py::PretAEnvoyerRouteTest::test_autre_societe_404_et_lecture_sans_ecriture`.
- « ?etape=bidon 400 » n'apparaît dans aucun `.out` (seulement un `console.log` de `a860c.mjs`).
- « Écran vu sur 250 » : `ACAL860_06_250_pret_ecran.png` montre le message pompage, SANS panneau « Prêt à envoyer ? » (la route est sans écran, ce que dit la tâche).
- Les 6 calepinages `pret=true` : seuls 20 et 250 ont leurs codes servis (10 codes, jeu pompage). Pour 64, 61, 46 et 25, aucun `.out` ne permet de dire s'ils sont solaires.

## ACAL627 — COCHABLE AVEC ÉCART

La Preuve en direct (« appeler la route avec deux produits du catalogue et une température ») est remplie par `ACAL627_a.out` `### rouge22` : HTTP 200, `verdict` `bloquant`, `voc_froid` avec `conforme: false`, `bloquant: true`, `borne` « tension maximale absolue de l'onduleur (600 V) ».

Autres cas du même fichier :
- `sans_tmin` : 400 qui nomme `temperature_min_c`.
- `absent` et `absent_ond` : 404 « Produit introuvable dans le catalogue de la société. »
- `incomplet` et `rouge22b` : `indetermine`, `controles` vides, `manquantes` nommées.

Clause « autre société » :
- Elle est couverte par `backend/django_core/apps/calepinage/tests/test_acal_oracle_inter_societes.py::OracleInterSocietesTest::test_controle_chaine_produit_etranger_comme_absent`. Ce test utilise `_paire(…, statut=404)` (réponse identique à un id absent) et vérifie que `_instantane()` est inchangé (rien d'écrit).
- La tâche n'exige PAS sa preuve en direct. Elle est citée dans « Test rouge d'abord », pas dans « Preuve en direct ».

Écarts :
1. La trace affirme un cas « onduleur 1 000 V, borne (1 000 V) ». Aucun `.out` ne le porte : `ACAL627_a.out` ne contient que l'onduleur 1066 (600 V), et la recherche d'un onduleur 1 000 V (`e3.mjs`) n'a pas été sauvegardée. Le chiffre de la tâche (22 × 49,5 V à −5 °C ≈ 1 177 V sur 1 000 V) est couvert par `test_elec_bloquants_onduleur.py::ControleChaineSansDessinTest`, non lancé ici.
2. La valeur servie, 1 142,3 V (soit 51,92 V par module), ne peut pas être recalculée : la fiche du module 1070 (Voc, β) n'est dans aucun `.out`.
3. « Rien n'est écrit » n'a pas été vérifié en direct (couvert par le test ci-dessus).

Aucune décision de `decisions.yml` ne porte sur ces écarts. Il n'en faut pas : aucun d'eux n'est demandé par la Preuve.

## ACAL964 — COCHABLE AVEC ÉCART

La Preuve en direct demande « plus de mot à tiret bas dans les listes ». `ACAL964_b.out` est la lecture DOM de l'écran `/calepinage/reglages` (script `s964.mjs`). Contrôle Python sur les 6 listes `enum` : 0 option dont le texte contient « _ » ; les valeurs techniques (`martin_ruiz`, `quart_pvsyst`, …) ne sont qu'en `value`. Capture `ACAL964_01_modele_iam.png` relue (« Plusieurs années réelles », « Fresnel »). La clause 1 (« un libellé par valeur ») est dans `ACAL964_a.out` : `manquants: []` sur les 6 lignes.

Écart : l'aller-retour PUT (« envoie la valeur technique inchangée ») n'a pas été joué en direct. Il est couvert par `frontend/src/features/calepinage/reglages/ReglagesSimulation.test.jsx`, cas « l'aller-retour envoie la clé technique, jamais le libellé » (bloc `ACAL964`), non lancé ici. Aucune décision ne le couvre.

Montage si l'orchestrateur veut le PUT en direct (écriture d'un réglage société) :
1. GET `parametres/` et sauvegarder la section `simulation`.
2. À l'écran, choisir « Hay-Davies » sur `modele_transposition` puis enregistrer. Capturer le corps PUT (réseau) et vérifier `"valeur":"haydavies"`.
3. GET `parametres/` : la valeur doit être `haydavies`.
4. Re-PUT la section sauvegardée et vérifier que le GET est identique, octet pour octet, à celui de l'étape 1.

## Observation « sans pan et prêt » — CONFIRMÉE, limitée au pompage

Le calepinage 20 (`ACAL860_20.out`) sert exactement 10 contrôles, sans `simulation_fraiche`, ni aucun contrôle électrique, ni `ecart_pvgis` ou `un_seul_chiffre`. C'est le jeu du pompage (même jeu que 250, `ACAL860_f.out`).

Raison dans le code :
- `backend/django_core/apps/calepinage/services/pret_a_envoyer.py::controles_de_porte` (l. 265) émet TOUJOURS `simulation_fraiche` hors pompage.
- `::controles_electriques` (l. 646), `::controles_du_resultat` (l. 794), `::controle_un_seul_chiffre` et `::controle_compatibilite` rendent `[]` ou presque pour `_pompage(calepinage)` (`services/rapport/__init__.py::est_pompage` : marché `agricole`).
- `::controle_pans_vides` (l. 919-921) rend `info` « Aucun pan dessiné ».
- `::controle_kwc_coherent` rend `info` « Non vérifiable ».
- `::agreger` (l. 1152) : `pret = not (bloquants or a_regler)` ⇒ `true`.

Un calepinage SOLAIRE sans pan n'est PAS prêt. La copie 422 (aucun pan) affiche « 3 points à régler » (`ACAL858_01_materiel_non_designe_ecran.png`) : `chutes_tension` est `a_regler` (« aucun cheminement… »), et `simulation_fraiche` passe `a_regler` sans simulation.

Ce comportement suit la lettre des tâches (ACAL864 : « document sans pan ⇒ `info` » ; ACAL860 : `pret` si ni bloquant ni à régler). Mais rien ne refuse un pompage SANS AUCUN MODULE : il se déclare « prêt à envoyer ». Aucune décision de `decisions.yml` ne le couvre (grep `aucun pan|sans pan` : 0 ligne). Seul lecteur de `pret` : `frontend/src/features/calepinage/commun/PretAEnvoyer.jsx`. Aucune porte de devis ne le lit (grep `['pret']` dans `apps/` hors tests : seulement `agreger`). L'effet est donc un affichage faux, pas un envoi débloqué.

Correction minimale proposée (à décider, car elle amende la règle « sans pan ⇒ info » d'ACAL864) :
- dans `::controle_pans_vides`, quand `not pans`, lire `mesures_du_document(layout)['modules']` ;
- s'il vaut `None` ou `0`, rendre `a_regler` « Aucun panneau posé », geste « Dessiner un pan », `CIBLE_PANNEAUX` ;
- sinon garder `info` (ancien document sans pans mais compté à la racine, `services/mesures.py::mesures_du_document` → `_compte_racine`) ;
- ajouter un cas à `tests/test_pret_a_envoyer.py` : « pompage sans pan ni module ⇒ `pret` faux ».

## Montage pour le prochain rejeu

**ACAL859** (NON COCHABLE : aucune des deux clauses « fini quand » n'a été jouée ; seul « info sans tolérance » a été vu dans `ACAL858_859_rows.out`, ex. 420 « -1,52 % … aucune tolérance saisie »). Écritures requises :
1. Réglage société `simulation.tolerance_validation_pct`, avec source (PUT `parametres/`). Il faut l'accord de l'orchestrateur ou une seconde société jetable. Sauvegarder la section, puis la restaurer.
2. Copie : `POST calepinages/420/dupliquer/` (pas une copie par `roof_layout` : la trace note qu'elle sort vide), puis `POST …/simuler/`.
3. Tolérance inférieure à |écart|, puis `GET …/pret-a-envoyer/` : `ecart_pvgis` doit être `a_regler`, cause = écart et tolérance. Tolérance supérieure : `ok`.
4. Dossier incomplet : il faut un pays de projet (`selectors.imagerie_site(company)['pays']`, réglage société) et un `GabaritDossierReglementaire` de ce pays. Ensuite `POST …/generer-dossier/` ou `champs-dossier/` sur la copie, sans tout remplir : `dossier_pieces` doit être `a_regler` « n pièce(s) à fournir ».

**ACAL961** (NON COCHABLE : écran non joué ; `champs_preset` vu seulement par l'API dans `ACAL964_raw.out`).
1. Ouvrir `/calepinage/bibliotheque` en mode Expert, cliquer « Ajouter un préréglage » puis « Ajouter un champ… » (`Bibliotheque.jsx` l. 766-802). Capturer la liste : unité « m » sur `allee_m`, « ° » sur `pitchDeg`, aucun texte libre « champ = valeur ». Aucune écriture si on n'enregistre pas.
2. Clause « champ non reconnu » : il faut un préréglage stocké avec un champ hors `REGLAGES` (écriture de la section société `presets` par PUT `parametres/`, `source` obligatoire). Sauvegarder la section, poser un préréglage jetable avec un champ inconnu (ex. `panneau_w`), recharger, capturer « Champ non reconnu » et « Retirer », puis restaurer la section à l'identique.

**ACAL675** (NON COCHABLE : non commencée). Écritures sur une COPIE seulement (même régime que les copies 421/422) :
1. `POST calepinages/<src>/dupliquer/` sur un calepinage à chaînes calculées et norme applicable (420 convient : sa terre est jugée, `ACAL860_first.out`).
2. `POST …/entree-electrique/ {"protections": {"exigences": {"arret_rapide": "oui"}}}`, ou à l'écran Électrique > Décisions électriques (`DecisionsElectriques.jsx` l. 82 pose la question).
3. Lire `POST …/evaluer-electrique/`. Attendu : l'organe « Coupure d'urgence DC (arrêt rapide) » d'origine `societe`, avec le motif « exigé par le dossier ».
4. Lire `GET …/schema-unifilaire/` (ou `.pdf`) et `export.csv` (nomenclature) : l'organe doit y figurer.
5. Rejouer avec « non » (question « — non exigé », aucun organe), puis sans clé (« — non renseigné »).

**ACAL964** : montage du PUT ci-dessus (seul geste restant, facultatif au regard de la Preuve).
