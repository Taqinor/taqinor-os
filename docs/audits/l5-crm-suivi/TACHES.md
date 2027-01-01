# CRM partie 2 (le suivi commercial) : les tâches, dans l'ordre

Écrit le 27/12/2026, remis à jour le même jour après le nouveau dessin, la fusion de la PR 1752 et les réponses du fondateur (section I). Seul cahier des charges des sessions qui codent. Sources : `STANDARDS-SUIVI.md` (règles S-xx, SS-xx, C-xx), `SYNTHESE.md` section 5 (exigences EX-xx) et `DECISIONS-FONDATEUR.md` (D-SUIVI-1 à 10), `maquette/maquette-suivi.html`, qui fait foi pour le dessin, `maquette/CHOIX-PRIS.md`, `maquette/VERDICT.md` et `maquette/VERDICT-BEAUTE.md`, `comprendre/*.md` (défauts), `FRONTIERE.md` (demandes D1 à D18). 67 lots, 215 tâches : file serveur 36 lots et 104 tâches, file écran 31 lots et 99 tâches, plus 12 tâches à part.

**Où sont les documents.** Ce dossier vit sur la branche `origin/claude/l5-crm-suivi-notes`, pas sur `main`. Règles S-xx : `git show origin/claude/loving-mclaren-fe7288:docs/audits/l5-crm-fiche/STANDARDS-CODE.md`. Règles SS-xx et C-xx : `STANDARDS-SUIVI.md`, à côté de ce fichier.

## Comment s'en servir

- Deux sessions en parallèle, une par file : **serveur** = `backend/django_core/apps/crm`, **écran** = `frontend`. UNE SEULE PR ouverte à la fois pour TOUTE la campagne (les deux files et l'orchestrateur ensemble, règle du fondateur) : avant d'ouvrir une PR, aucune PR dont la branche commence par `suivi/` ne doit être ouverte ; sinon le lot suivant se construit sur sa branche, sans PR. Les deux files ouvrent à tour de rôle ; deux lots de GEL consécutifs peuvent partager une PR. Au plus 5 tâches par agent. Lire `STANDARDS-SUIVI.md` avant le premier lot.
- **Fichiers interdits, dans les deux files.** Serveur : `models.py`, `models_cadence.py`, les migrations, `views.py`, `leads_views.py`, `serializers.py`, `urls.py`, `services.py`, `selectors.py`, `receivers.py`, `tasks.py`, `fiche_funnel.py`, `signaux.py`, `webhooks.py`, `dispatch*.py`, `horaires.py`, `apps/parametres`. Écran : `features/crm/workspace/`, `features/crm/stages.js`, `crmSlice.js`, `src/api/crmApi.js`, `features/queue`, `features/ia`. Un besoin là-bas est une demande Dn à la session « Fiche et liste leads CRM », jamais un geste de notre part. La tâche le dit sous « Dépend ».
- Un lot = un sujet = une PR. Jamais un rangement et un changement de comportement dans la même PR (S-07, S-46). Jamais un retrait de code mort avec autre chose (SS-15).
- **La PR 1752 est fusionnée (27/12/2026, 10:15 UTC) : elle ne bloque plus aucun lot.** Toujours partir de `origin/main` à jour. Elle a changé treize noms de la table figée : `_emit_stage_changed`, `sync_relance_activity`, `_ecrire_registre_contact`, `enregistrer_consentement_lead`, `journaliser_message_visite_ouvert`, `journaliser_whatsapp_ouvert`, `marquer_etape_relance`, `repondre_attente_accord`, `repondre_plus_tard`, `repondre_rappel_convenu`, `reporter_prochaine_touche`, `tracer_levee_opposition_registre`, `_lead_premier_argument`. Les relire sur `origin/main` avant de les déplacer ou de les changer (lots SS06, SS08, SS10, SS12, SS17, SS25). Les numéros de ligne écrits dans ce cahier datent d'avant elle.
- **Fichiers communs avec la session fiche** : `src/features/crm/module.config.jsx`, `src/components/layout/routes.meta.js`, `src/index.css`, `src/styles/lead/jetons-crm.css`, `src/features/crm/signes/`. Chacun ses lignes, un commit à part, prévenir l'autre avant de pousser.
- **Le fondateur a répondu à toutes les questions** (`DECISIONS-FONDATEUR.md`, 27/12/2026) : aucun lot n'attend sa réponse. Trois choix restent pris à sa place, voir D1.
- **Le dessin** : la maquette `maquette/maquette-suivi.html` fait foi, dans le style des Chantiers et du Calepinage (D-SUIVI-10). Les écrans portent les classes `chantiers-v2 crm-l5` : les couleurs, rayons et ombres viennent des variables `--ch-*` et `--crm-*` (SE30), jamais d'une valeur écrite sur place.
- La file serveur seule touche les gardes de `scripts/`, sauf `check_tests_source_regex.py` et `check_choices_declares.py` (file écran). Une clé de garde suit son symbole dans le même commit (S-28). `liste_page1_non_paginees.txt` et `palier_seul_dette.txt` servent aussi à d'autres sessions : relire `origin/main` avant de les éditer.
- **Table figée des noms** (`crm/golden/services_split_ast.json`) : chaque session ne change que les lignes de ses noms. Toute tâche qui change le corps ou la description d'un nom de cette table met à jour sa ligne dans le même commit, même si « Fichiers » ne le dit pas : l'empreinte couvre la fonction entière, description comprise. Un nom retiré change aussi le total. Prévenir la session fiche du nouveau total (665 aujourd'hui) ; la seconde à fusionner refait ses lignes sur `main` à jour.
- **Une règle de mesure neuve** (contrôle, cockpit, mesure) s'écrit d'abord dans le contrat (`contract_samples/controle_suivi.json`), puis dans le serveur ET dans l'oracle (`crm/cockpit_oracle_outils.py`). L'oracle recalcule sans importer la fonction testée (`docs/claude-memory/cockpit-controle-suivi.md`).
- **Une réponse, un geste ou une étape neuve** s'écrit d'abord dans la table unique du parcours, `relances/parcours_suivi.json`, jamais dans une liste à part d'un écran ou d'un test (décision du fondateur, `docs/claude-memory/suivi-commercial-table-parcours.md`). Refaire ensuite le guide par `python scripts/generer_guide_suivi.py`. Deux lots seulement y écrivent : SS25 (les réponses) et SE13 (les gestes) ; celui qui fusionne en second repart de `main`.
- **Se passer la main** : un lot d'écran part de l'exemple `contract_samples/` du lot serveur qu'il cite, et ses tests lisent cet exemple. L'exemple peut être fusionné avant le code serveur, avec le mot « à venir ».
- **Un lot DÉFAUT ou ÉCRAN** peut refaire les captures de ses seules surfaces (`UPDATE_GOLDEN=1 python manage.py test apps.crm.tests_scission_golden`) et le dit dans son commit. Un RANGEMENT, jamais.
- **Un fichier de test neuf** n'est accepté par `check_test_placement.py` que si la ligne cochée dans un plan (`docs/plans/*.md`) contient « Nouveau fichier car : » et le chemin entre accents graves. Ce fichier-ci n'est pas un plan : recopier la phrase dans le plan. Le nom ne porte pas de numéro de tâche.
- `check_forme_code.py` : une fonction neuve fait 60 lignes au plus, une fonction de plus de 100 lignes ne grossit pas, un fichier de 2 000 lignes ne grossit pas. Garder un ancien nom importable après un déplacement demande la ligne « Exception C20 : FACADE <chemin> car : » sur la tâche du plan.
- Un module de vues neuf finit par `_views.py` : la garde des droits ne lit que ces noms.
- Les identifiants L5S sont provisoires, mais ils ne bougent plus : une tâche neuve prend le numéro suivant (201 et plus), une tâche récrite garde le sien. L'ordre est celui du tableau, pas celui des numéros. En passant dans un plan, chaque tâche prend le numéro du plan propriétaire : colonne « Plan », LEAD = `docs/plans/PLAN_AUDIT_LEAD.md`, TRANSVERSE = `docs/plans/PLAN_AUDIT_TRANSVERSE.md`. Réserver par `python scripts/plan_claims.py claim`.
- Une PR par lot, corps relu, `gh pr merge --auto --merge`. Jamais de force-push, jamais `--amend`, jamais de squash. Cette campagne ne déploie rien.
- Chemins courts, valables partout ci-dessous : `crm/` = `backend/django_core/apps/crm/` ; `relances/` = `frontend/src/features/crm/relances/` ; `pages/` = `frontend/src/pages/crm/` ; `src/` = `frontend/src/`. « (neuf) » = le fichier n'existe pas encore sur `main` ; il peut avoir été créé par un lot d'avant. « Attention » = le piège connu, ce qu'il ne faut pas faire.

**Preuve commune à toutes les tâches.** La sortie de la commande est collée dans la PR. Serveur : `python manage.py test apps.crm.<module>` dans `backend/django_core` (sur le poste : `powershell -File scripts/test-backend.ps1 -Modules "apps.crm.<module>"`). Écran : `npx vitest run <fichier>` ou `node --test <fichier.test.mjs>` dans `frontend`. Avant de pousser : `flake8 --max-line-length=120`, `npx eslint` sur les fichiers touchés, `check_forme_code.py`, `check_test_placement.py`, `codemap_fingerprint.py --check`. La CI juge. Une tâche planifiée se prouve en appelant son corps à la main avec une date fixée, jamais en attendant l'heure.

**ERP d'essai.** Une copie privée de l'ERP, pour voir un lot avec des données. Adresse : http://127.0.0.1:5260, sur le poste du fondateur seulement, après `bash C:/dev/taqinor-pile-revue/serveur-essai/tunnel.sh`. Il sert UN code à la fois et d'autres campagnes s'en servent : c'est l'orchestrateur du poste qui y livre un lot (`livrer.sh <commit>`, même dossier) et qui le fait juger, jamais une session de code, jamais une session cloud. Une session cloud pousse, colle ses preuves de test, et écrit « contrôle E à faire » dans la PR. Les comptes d'essai ne se recopient nulle part. Aucun envoi réel.

**La file de 393 lignes.** Ce nombre a été lu sur l'ERP d'essai le 27/12/2026, compte Directeur (146 pour un Commercial). L'export anonymisé ne porte aucune étape (`authentication/anonymise.py`, `EXPORT_ORDER`) : ces étapes sont nées sur la copie, je n'ai pas établi comment, et le nombre changera. Aucune commande du dépôt ne les refait. La tâche L5S-005 fabrique donc un jeu stable de 0, 20 et 393 étapes, sans donnée réelle : les tests l'appellent, et l'orchestrateur l'appelle sur l'ERP d'essai (`manage.py shell`) pour trois personnes d'essai avant le premier contrôle E.

**Défaut** : le test est d'abord écrit, vu rouge sur le code actuel (sortie collée), puis vert.

**Contrôle R** (tout RANGEMENT). Tests existants verts sans changer une attente (S-43). `tests_parcours_suivi.py` et `tests_cad17_parite_promesse_effet.py` verts avant et après chaque commit ; ni `parcours_suivi.json` ni `controle_suivi.json` touchés (SS-01). Réponses figées et `contract_samples/` du suivi identiques à l'octet (SS-04). Dans `golden/`, seules changent les lignes de nos noms déplacés (S-30). Un déplacement par commit, relu avec `git diff --color-moved=zebra`. Schéma d'API entier identique avant et après (S-05), `makemigrations --check --dry-run` sans changement, `lint-imports` vert. `cadence_views.py` et `cadence_plan.py` ne gagnent pas une ligne. Aucun texte modifié (SS-11). Écran : accroches des tests et des e2e inchangées (S-34), `npm run build` vert.

**Contrôle E** (tout ÉCRAN de la file écran). Trois files d'essai : vide, 20 lignes, 393 lignes. Tailles 1440 × 900 et 390 × 844, en clair et en sombre ; une fois à 1279 × 800, pour la disposition étroite sur ordinateur. Chaque capture est posée à côté de DEUX images : la même vue de la maquette (`docs/audits/l5-crm-suivi/maquette/maquette-suivi.html`), et un écran des Chantiers déjà livré (« Aujourd'hui » ou « Matériel », même taille, même thème). Un relecteur neuf rend son verdict : FIDÈLE, PROCHE ou ÉLOIGNÉ, avec ce qui diffère. ÉLOIGNÉ ne se fusionne pas. Il colle aussi quatre mesures prises dans la page : ligne de 64 px au plus (140 au téléphone) ; première ligne sous 320 px (420 au téléphone) ; contraste de 4,5 pour 1 au moins ; cibles de 44 px au téléphone. Et un compte : un seul bouton doré. Aucun geste d'aujourd'hui ne disparaît sans être nommé dans la PR. Les défauts connus de la maquette (`VERDICT.md`, `VERDICT-BEAUTE.md` section 2) ne se recopient pas ; un texte trop long, un nom arabe et zéro donnée se jugent aussi.

**Toujours vrai.** Étapes de la fiche lues dans `STAGES.py` côté serveur, `stages.js` côté écran. Lecture entre applications par `selectors.py`, écriture par `services.py`. Tout filtré par société et par portée. Aucun prénom en dur. L'erreur désigne le champ fautif. Une liste ne se vide jamais sur un rafraîchissement en échec. Aucune touche seule ne ferme, n'archive ni n'arrête. AUCUN envoi réel de message pendant les essais. Dépôt public : aucun nom de client, aucun numéro, aucun secret. Jamais un prix d'achat ni une marge à l'écran du suivi. Cette campagne ne déploie rien.

## A. Ordre des lots

L'ordre de chaque file est celui du tableau. Un lot bloqué se saute ; il se reprend dès qu'il est libre. Les lots qui attendent une demande Dn sont à la fin de leur file.

| Lot | File | Sujet | Type | Dépend de | Plan | Tâches |
|---|---|---|---|---|---|---|
| SS01 | serveur | Figer le tri, les réponses et les effets d'un geste | GEL | aucun | LEAD | 5 |
| SS02 | serveur | Figer les tâches planifiées du CRM | GEL | aucun | TRANSVERSE | 3 |
| SS03 | serveur | Figer l'annulation, l'arrêt, le report et les poses | GEL | aucun | LEAD | 4 |
| SS04 | serveur | Sortir les modèles de message de `cadence_views.py` | RANGEMENT | SS01 | LEAD | 1 |
| SS05 | serveur | Sortir les actions de suivi d'une fiche de `cadence_views.py` | RANGEMENT | SS04 | LEAD | 3 |
| SS06 | serveur | Descendre les règles de « Fait » dans un service | RANGEMENT | SS01, SS03 | LEAD | 3 |
| SS07 | serveur | Un sérialiseur qui ne fait plus de requête | RANGEMENT | SS01 | LEAD | 2 |
| SS08 | serveur | Découper `cadence_plan.py` | RANGEMENT | SS03, SS05 | LEAD | 3 |
| SS09 | serveur | Une seule écriture de l'ordre « prochaine étape » | NETTOYAGE | SS01, SS08 | TRANSVERSE | 3 |
| SS10 | serveur | Un seul service pour reporter depuis la fiche | NETTOYAGE | SS03 | TRANSVERSE | 2 |
| SS11 | serveur | Retrait de code mort prouvé | NETTOYAGE | SS01 | LEAD | 2 |
| SS12 | serveur | Retrait de code mort à l'intérieur du code vivant | NETTOYAGE | SS11 | LEAD | 3 |
| SS36 | serveur | Retirer les constantes lues par des tests seulement | NETTOYAGE | SS12 | LEAD | 1 |
| SS13 | serveur | Réunir les doublons serveur | NETTOYAGE | SS03, SS12 | LEAD | 2 |
| SS35 | serveur | Le rôle « Commercial » n'est plus cherché par son nom | DÉFAUT | SS13 | LEAD | 1 |
| SS14 | serveur | Ne plus rien poser sur une fiche « ne plus contacter » | DÉFAUT | SS03, SS08 | TRANSVERSE | 3 |
| SS15 | serveur | Un seul nombre de retards | DÉFAUT | SS01, SS09 | LEAD | 2 |
| SS16 | serveur | Chaque route du suivi dit qui la lit | DÉFAUT | SS01 | LEAD | 2 |
| SS17 | serveur | « Reporter » ne pose plus une étape la nuit | DÉFAUT | SS03, SS10 | LEAD | 3 |
| SS18 | serveur | Une seule définition de « joint » | DÉFAUT | SS13 | LEAD | 2 |
| SS19 | serveur | Aucune fiche ouverte sans suite ni décision | DÉFAUT | SS03, SS05 | LEAD | 5 |
| SS20 | serveur | Toute mise au Froid écrit sa raison | DÉFAUT | SS19 | LEAD | 3 |
| SS21 | serveur | L'écran sait d'avance si « Annuler » marchera | ÉCRAN | SS03, SS07 | LEAD | 3 |
| SS22 | serveur | L'ordre et les groupes de la file | ÉCRAN | SS09, SS15, SS20 | LEAD | 5 |
| SS26 | serveur | « Sans suite » et le compte du jour | ÉCRAN | SS19, SS20 | LEAD | 4 |
| SS23 | serveur | La phrase et les faits de chaque ligne | ÉCRAN | SS22 | LEAD | 5 |
| SS24 | serveur | Une file servie par pages | ÉCRAN | SS22 | LEAD | 4 |
| SS25 | serveur | « Il a répondu », sur toute ligne | DÉFAUT | SS06, SS19 | LEAD | 2 |
| SS27 | serveur | Des repères dans le contrôle | ÉCRAN | SS26 | LEAD | 3 |
| SS28 | serveur | Une absence, et ce qui tombe pendant | ÉCRAN | SS17, SS22 | LEAD | 2 |
| SS29 | serveur | Voir la liste froide avant d'y prendre des fiches | ÉCRAN | aucun | LEAD | 2 |
| SS30 | serveur | Les heures des étapes calculées | DÉFAUT | SS08, SS17 | LEAD | 3 |
| SS31 | serveur | Message de passage d'étape : la partie serveur | ÉCRAN | SS06, SS21 | LEAD | 1 |
| SS32 | serveur | Annuler partout, et l'étape choisie à la main tient | DÉFAUT | SS20, SS21 | LEAD | 2 |
| SS33 | serveur | Remarques, décisions, numéros à corriger, compteur du script | ÉCRAN | SS06, SS22, SS23 | LEAD | 5 |
| SS34 | serveur | Confier des fiches choisies, et les derniers raccords | ÉCRAN | SS05, SS16, SS20 | LEAD | 5 |
| SE01 | écran | Figer la ligne du suivi dans ses quatre écrans | GEL | aucun | LEAD | 4 |
| SE02 | écran | Figer les écrans autour de la file et leurs accroches | GEL | SE01 | LEAD | 4 |
| SE30 | écran | Jetons et coque du suivi | ÉCRAN | SE02 | LEAD | 3 |
| SE31 | écran | Le bloc « Prochaine action » | ÉCRAN | SE30 | LEAD | 3 |
| SE03 | écran | Retirer les prénoms et les mots internes du dépôt public | NETTOYAGE | aucun | LEAD | 2 |
| SE04 | écran | Une seule écriture des dates et des libellés | NETTOYAGE | SE02 | LEAD | 3 |
| SE05 | écran | Découper `RelanceEtapeRow.jsx` et la page du suivi | RANGEMENT | SE01, SE04 | LEAD | 4 |
| SE06 | écran | Découper le panneau d'appel et le contrôle | RANGEMENT | SE02 | LEAD | 2 |
| SE07 | écran | Mettre la logique de la file dans un hook | RANGEMENT | SE02 | LEAD | 1 |
| SE08 | écran | Retirer le code mort de l'écran | NETTOYAGE | SE05 | LEAD | 3 |
| SE09 | écran | Un geste ne relit plus toute la file | DÉFAUT | SE07 | LEAD | 2 |
| SE10 | écran | Une panne se dit et se relance | DÉFAUT | SE02 | LEAD | 3 |
| SE11 | écran | Rien ne se perd, rien ne ment sur la date | DÉFAUT | SE05 | LEAD | 5 |
| SE12 | écran | La coque et la file en une seule pièce | ÉCRAN | SE07, SE09, SE10, SE30, SE31, SS01, SS22, SS26 | LEAD | 5 |
| SE13 | écran | La ligne neuve | ÉCRAN | SE12, SS23 | LEAD | 5 |
| SE14 | écran | Noter en un geste | ÉCRAN | SE05, SE13, SS21 | LEAD | 4 |
| SE15 | écran | Annuler, et ne rien perdre en route | ÉCRAN | SE14 | LEAD | 4 |
| SE16 | écran | Reporter en deux gestes | ÉCRAN | SE05, SE13, SE14, SS17 | LEAD | 3 |
| SE17 | écran | L'appel, sous la ligne | ÉCRAN | SE06, SE13, SE31 | LEAD | 5 |
| SE18 | écran | La fiche à côté | ÉCRAN | SE12 | LEAD | 2 |
| SE19 | écran | Le contrôle : une pièce à droite, puis par-dessus | ÉCRAN | SE06, SE12, SE13, SS26, SS27 | LEAD | 5 |
| SE20 | écran | Sans suite, Froid, liste froide | ÉCRAN | SE19, SS29 | LEAD | 3 |
| SE21 | écran | Une seule vue d'équipe | ÉCRAN | SE19, SS27 | LEAD | 5 |
| SE22 | écran | Les états de la file | ÉCRAN | SE15, SS26 | LEAD | 3 |
| SE23 | écran | Au téléphone | ÉCRAN | SE15, SE16, SE17 | LEAD | 3 |
| SE24 | écran | Au clavier et au lecteur d'écran | ÉCRAN | SE15 | LEAD | 2 |
| SE25 | écran | Les couleurs et le thème sombre | ÉCRAN | SE19, SE21, SE22, SE23 | LEAD | 3 |
| SE26 | écran | Les mots et les titres | ÉCRAN | SE03, SE21, SE22 | LEAD | 2 |
| SE27 | écran | Retirer l'ancienne file | NETTOYAGE | SE23, SE24, SE25, SE26 | LEAD | 2 |
| SE28 | écran | Passage d'étape annoncé | ÉCRAN | SE15, SS31 | LEAD | 1 |
| SE29 | écran | Remarques, décisions, numéros à corriger, questions réglables | ÉCRAN | SE14, SE17, SE19, SS33 | LEAD | 3 |

**À lancer tout de suite.** Serveur : SS01, puis SS02, SS03, SS04, SS05. Écran : SE01, SE02, puis SE30 et SE31 (la session fiche attend SE31), SE03, SE04, SE05, SE06.

**Ensuite, dans l'ordre du tableau.** Serveur : SS06 à SS30, avec SS36 après SS12, SS35 après SS13 et SS26 après SS22, car SE12 attend SS22 et SS26. SS09 passe tôt : quatre lots de la session fiche l'attendent. Écran : SE07 à SE11, puis SE12, le premier lot visible, et la suite jusqu'à SE27.

**À la fin, sur demande acceptée.** SS31 (D8), SS32 (D9, D16), SS33 (D10, D11, D17), SS34 (S09 et S22 de la session fiche, D12, D13, D15, D18), SE28, SE29. SS28 attend aussi une ligne de `crm/urls.py` (acceptée, L5F-266). La troisième tâche de SS30 attend D17.

**La session fiche attend de nous** : SS05 (module des routes, pour ses tâches L5F-031 et L5F-032), SS09 (`annoter_prochaine_touche` pour L5F-046, `ordre_prochaine_touche` pour L5F-264, `retard_max_par_lead` pour L5F-248), SS10 (`reporter_depuis_la_fiche`, pour L5F-047), SS11 (noms morts, pour L5F-072), SS18 (« joint », pour L5F-267), SS22 (`est_un_rappel_promis`, pour L5F-265), SS24 (`ordre_de_la_file`, pour L5F-269), SS28 et SS33 (vues des absences et des remarques, pour L5F-266), SE31 (« Prochaine action », pour son lot E53). La prévenir à l'ouverture de chacune de ces PR. Ne refaire chez nous aucune de ces tâches L5F. Son lot S05 change le délai du premier contact lu par notre contrôle : les nombres bougeront sans faute de notre part. Ses lots E27, E39, E41 et E46 lisent `relances/` : la prévenir avant de changer une propriété de `RelanceEtapeRow`, de `PanneauScriptAppel` ou du bandeau.


## B1. File serveur

### SS01. Figer le tri, les réponses et les effets d'un geste (GEL)

Aucune ligne de produit ne change. Ces tests doivent être verts sur le code actuel ; un test rouge est un constat à noter, pas à corriger ici.

- [x] **L5S-001** Figer que les copies du tri « prochaine étape » rendent le même ordre. (SS01 · GEL · SS-03 · S-39)
  Fichiers : `crm/tests_cockpit_file.py` (classe `OrdreTests`).
  À faire : Un seul jeu de fiches : étapes avec heure, sans heure, même jour, même heure, ordre différent. Comparer la première étape rendue par `_prochaine_touche_a_faire` (`crm/cadence_plan.py`), `_touche_en_cours` (`crm/panneau_appel.py`), `prochaine_touche_par_lead` et `chaine_commerciale` (`crm/cadence_selectors.py`), `_prochaine_touche_du_plan` (`crm/cadence_signaux.py`), `_touche_pendante_du_plan` (`crm/cadence_visite.py`), `_placement_touches_creees` (`crm/cadence_placement.py`), l'annotation `prochaine_touche_at` de la liste des leads, et `prochaines_touches` (`crm/views_assistant.py`).
  Fini quand : le test nomme les neuf copies ; changer une seule clé de tri dans une copie le rend rouge (essai collé dans la PR). Preuve : test serveur, `apps.crm.tests_cockpit_file`.
  Attention : les copies de `cadence_signaux.py` et `cadence_visite.py` excluent des étapes exprès : figer aussi ce qu'elles excluent.
- [x] **L5S-002** Figer la table « réponse, réponse HTTP, effets » de « Fait ». (SS01 · GEL · SS-04 · S-39 · EX-12 · EX-14)
  Fichiers : `crm/tests_suivi_e14_table_reponses.py`.
  À faire : Pour chaque branche de `RelanceEtapeViewSet._marquer` et `._repondre` (`crm/cadence_views.py`) : statut HTTP, clé du champ refusé, étapes fermées, étapes nées, activités écrites, dans l'ordre. Couvrir le refus « déjà traitée », le motif de refus, l'issue obligatoire d'un appel (409), le rappel passé, le frein principal, et les branches de rappel (planifier, créneau, dernier réveil, dernière étape, filet).
  Fini quand : une ligne de table par branche ; retirer l'appel `definir_frein_principal` ou inverser deux contrôles rend le test rouge. Preuve : test serveur, `apps.crm.tests_suivi_e14_table_reponses`.
  Attention : la PR 1752, fusionnée, a changé ces deux fonctions : écrire l'essai sur `origin/main`, jamais sur une branche plus ancienne.
- [x] **L5S-003** Figer ce que chaque route du suivi rend, par rôle et par société. (SS01 · GEL · SS-04 · EX-78 · EX-81)
  Fichiers : `crm/tests_cockpit_gardes.py`.
  À faire : Pour chaque route de `crm/relance-etapes/` et pour `leads/relances/`, `leads/kpi-cadences/`, `leads/mesure-cadence/`, `leads/<id>/panneau-appel/`, `leads/liste-froide/`, `leads/deleguer/`, `cockpit-equipe/` : le code rendu à un Directeur, un Commercial, un Technicien et une personne d'une autre société, avec le nombre de lignes reçues.
  Fini quand : la table « rôle × route » est écrite dans le test ; une route ajoutée sans ligne rend le test rouge ; 0 ligne de l'autre société partout. Preuve : test serveur, `apps.crm.tests_cockpit_gardes`.
  Attention : le Technicien est servi sur `controle/` aujourd'hui : figer cet état tel quel, le correctif est le lot SS16.
- [x] **L5S-004** Figer le nombre de requêtes de la file, du suivi et du contrôle. (SS01 · GEL · SS-07 · S-39 · EX-43)
  Fichiers : `crm/tests_cockpit_touche_servie.py`, `crm/tests_cockpit_controle.py`.
  À faire : Compter les requêtes de `GET crm/relance-etapes/?scope=all`, de `suivi/` et de `controle/` avec 2 puis 40 étapes de types mêlés (appel, message, visite, dernière étape). Suivre le patron de `test_budget_deux_tailles_sans_etude_params`.
  Fini quand : les deux tailles donnent le même nombre, écrit dans le test ; si elles diffèrent aujourd'hui, le nombre réel est figé et l'écart est noté dans la PR. Preuve : test serveur, `apps.crm.tests_cockpit_touche_servie` et `apps.crm.tests_cockpit_controle`.
- [x] **L5S-005** Fabriquer le jeu d'essai de la file : 0, 20 et 393 étapes. (SS01 · GEL · S-39 · EX-42 · EX-43)
  Fichiers : `backend/django_core/testkit/file_suivi.py` (neuf), `crm/tests_cockpit_touche_servie.py`.
  À faire : Une fonction `remplir_file(personne, nombre, maintenant)` crée des fiches « Essai suivi 001 » et suivantes, noms inventés, numéros 06 00 00 00 01 et suivants, avec une étape ouverte chacune : appel, message, tâche, visite, en retard, du jour, sans heure, rappel promis, dans des proportions écrites. La société vient de la personne. Même appel, même jeu. Nouveau fichier car : les fabriques de `testkit/factories.py` ne couvrent ni les fiches ni les étapes, et rien dans le dépôt ne refait la file de 393 lignes.
  Fini quand : `scope=all` rend 0, 20 puis 393 lignes pour trois personnes d'essai ; deux appels donnent les mêmes étapes ; aucun message, aucune notification, aucune tâche mise en file ; l'appel refuse les réglages de production (`erp_agentique.settings.prod`). Preuve : test serveur, `apps.crm.tests_cockpit_touche_servie`.
  Attention : aucune donnée réelle, même anonymisée. Ne pas passer par `initialiser_plan_relance` : les récepteurs poseraient d'autres étapes.

### SS02. Figer les tâches planifiées du CRM (GEL)

Un seul fichier de test, à nous, pour TOUS les noms `crm.*` (accord de la session fiche). `crm/tasks.py` n'est pas modifié.

- [x] **L5S-006** Vérifier que chaque tâche planifiée `crm.*` existe vraiment. (SS02 · GEL · C-01 · C-11)
  Fichiers : `crm/tests_decouverte_taches_planifiees.py` (neuf).
  À faire : Parcourir `app.conf.beat_schedule` (`backend/django_core/erp_agentique/celery.py`) et vérifier que chaque nom `crm.*` est dans `app.tasks` après découverte. Ajouter une liste écrite des noms hors calendrier : `crm.assembler_photos_toit`, `crm.chercher_emprise_toit`, `crm.sync_odoo_leads`. Nouveau fichier car : aucun test existant ne couvre la découverte des tâches du CRM.
  Fini quand : douze noms au calendrier et trois hors calendrier sont trouvés ; renommer une tâche dans l'essai rend le test rouge et la nomme. Preuve : test serveur, `apps.crm.tests_decouverte_taches_planifiees`.
  Attention : `crm.appointment_reminders` vit dans `backend/django_core/apps/ventes/scheduled.py` : ne pas la déplacer. Ne pas lancer de planificateur.
- [x] **L5S-007** Figer le calendrier des tâches `crm.*`. (SS02 · GEL · C-02 · C-09)
  Fichiers : `crm/tests_decouverte_taches_planifiees.py` (neuf).
  À faire : Écrire dans le test, pour chaque entrée `crm.*` : clé, nom de tâche, horaire, arguments. Comparer à `app.conf.beat_schedule`.
  Fini quand : changer une heure, un argument ou une clé rend le test rouge, avec l'entrée nommée. Preuve : test serveur, `apps.crm.tests_decouverte_taches_planifiees`.
- [x] **L5S-008** Figer le second passage des tâches qui écrivent dans le suivi. (SS02 · GEL · C-04 · C-06 · C-07 · C-10)
  Fichiers : `crm/tests_decouverte_taches_planifiees.py` (neuf).
  À faire : Appeler deux fois de suite le corps de `traiter_chaine_acceptation` (`crm/cadence_filet.py`), `poser_reveils_saisonniers` (`crm/cadence_reveil_saison.py`) et des commandes `notifier_relances_dues`, `escalader_premier_contact`, `escalader_rappels_demandes`, `recycler_leads_non_travailles`, avec une date fixée. Comparer étapes, activités et notifications après le premier et le second passage, et la forme de la valeur rendue.
  Fini quand : le second passage est écrit pour chacune ; s'il écrit en double, le test fige ce double et la PR le signale comme défaut à corriger ailleurs. Preuve : test serveur, `apps.crm.tests_decouverte_taches_planifiees`.
  Attention : aucun envoi réel ; aucune tâche ajoutée au calendrier.

### SS03. Figer l'annulation, l'arrêt, le report et les poses (GEL)

Sert de filet aux lots SS14, SS17, SS19, SS21 et SS22.

- [x] **L5S-009** Dresser la liste des cas où « Annuler » refuse aujourd'hui. (SS03 · GEL · EX-39 · SS-04)
  Fichiers : `crm/tests_rlc1_annuler_touche.py`.
  À faire : Un cas par refus de `annuler_touche_relance` (`crm/cadence_touche.py`) : jamais traitée, sans horodatage, plus de 24 h, fiche archivée, perdue, « ne plus contacter », signée, partie au Froid, étape née déjà traitée, devis envoyé, étape de la fiche changée depuis. Figer le champ et la phrase. Ajouter ceux qui manquent aux tests existants.
  Fini quand : onze refus, onze tests ; chaque test cite le champ rendu en 409. Preuve : test serveur, `apps.crm.tests_rlc1_annuler_touche`.
- [x] **L5S-010** Figer ce que « Reporter » fait aux étapes suivantes. (SS03 · GEL · EX-71 · SS-04)
  Fichiers : `crm/tests_mry10_journal_rappel.py`.
  À faire : Fixer l'heure. Un appel de 18 h reporté au lendemain 9 h, avec trois étapes suivantes (appel, message, appel du dimanche) : écrire la date et l'heure exactes de chacune après le report, plus `nb_reports`, `due_initial_at` et `cadence_depart`.
  Fini quand : les heures d'aujourd'hui, même mauvaises (la nuit, le week-end), sont écrites dans le test avec le mot « constat ». Preuve : test serveur, `apps.crm.tests_mry10_journal_rappel`.
- [x] **L5S-011** Figer quelles poses d'étape vérifient « ne plus contacter ». (SS03 · GEL · EX-79 · SS-09)
  Fichiers : `crm/tests_cad5_ne_plus_contacter.py`.
  À faire : Appeler chaque pose sur une fiche « ne plus contacter » : `_poser_etape_de_filet` et `_poser_etape_visite` (`crm/cadence_filet.py`), `initialiser_plan_relance` (`crm/cadence_plan.py`), `poser_touche_signal` et `_poser_touche_rappel_demande` (`crm/cadence_signaux.py`), `_poser_etape_passation` (`crm/cadence_reponses.py`), `assurer_prochaine_etape_apres_succes` (`crm/cadence_filet.py`). Écrire : pose, ou refuse.
  Fini quand : sept poses, sept résultats écrits ; le test dit lesquelles posent encore une étape. Preuve : test serveur, `apps.crm.tests_cad5_ne_plus_contacter`.
- [x] **L5S-012** Figer chaque chemin qui arrête un suivi ou envoie une fiche au Froid. (SS03 · GEL · EX-06 · EX-20 · EX-22)
  Fichiers : `crm/tests_mry11_fin_cadence.py`, `crm/tests_mry9_arrets.py`.
  À faire : Pour chaque chemin : arrêt à la main (`arreter_relance`), fin de plan (`cloturer_cadence`), réveils sans réponse (`cloturer_reveils_sans_reponse`), ancien dossier placé en dormant (`_placer_dormant`), devis refusé, fiche archivée puis restaurée, devis envoyé avec une panne simulée dans `_planifier_apres_devis_on_devis_sent`. Écrire : étape ouverte restante, étape de la fiche, raison écrite dans l'historique ou non. Figer aussi `nombre_reveils_permis` (`crm/cadence_plan.py`), qu'aucun test ne nomme et que SS08 déplace : fiche jamais jointe, jointe, chiffrée, grosse facture déclarée.
  Fini quand : un test par chemin, sept au moins, et un par cas de `nombre_reveils_permis` ; ceux qui ne laissent ni étape ni raison portent le mot « constat ». Preuve : test serveur, `apps.crm.tests_mry11_fin_cadence` et `apps.crm.tests_mry9_arrets`.

### SS04. Sortir les modèles de message de `cadence_views.py` (RANGEMENT)

Dépend de : SS01. `cadence_views.py` fait 2 010 lignes et ne doit plus grossir d'une ligne. Le nom du fichier neuf doit finir par `_views.py` : la garde des droits (`backend/django_core/core/action_permission_scan.py`) ne lit que ces fichiers.

- [x] **L5S-013** Déplacer `MessageTemplateViewSet` et `_rendre_modele_message` tels quels. (SS04 · RANGEMENT · S-16 · S-28 · S-52)
  Fichiers : `crm/modeles_message_views.py` (neuf), `crm/cadence_views.py`.
  À faire : Premier temps : couper-coller sans retoucher un caractère du corps. `crm/urls.py` importe la classe depuis `cadence_views` et ne nous appartient pas : garder dans `cadence_views.py` une ligne d'import qui la rend visible.
  Fini quand : contrôle R ; `cadence_views.py` perd au moins 80 lignes ; `golden/scission_crm/routes__MessageTemplateViewSet.json` et `permissions__MessageTemplateViewSet.json` inchangés. Preuve : test serveur, `apps.crm.tests_scission_golden`.
  Attention : le nom gardé visible est une façade neuve pour `check_forme_code.py` : écrire « Exception C20 : FACADE » avec sa raison sur la tâche du plan.

### SS05. Sortir les actions de suivi d'une fiche de `cadence_views.py` (RANGEMENT)

Dépend de : SS04. Donne à la session fiche le nom qu'elle attend : son lot S09 (tâche L5F-031) déplacera `liste-froide` et `deleguer` dans la classe ci-dessous.

- [x] **L5S-014** Déplacer `LeadCadenceActionsMixin` dans son propre fichier. (SS05 · RANGEMENT · S-16 · S-28 · SS-06)
  Fichiers : `crm/cadence_lead_views.py` (neuf), `crm/cadence_views.py`, `scripts/palier_seul_dette.txt`, `scripts/liste_page1_non_paginees.txt`.
  À faire : Premier temps, sans retoucher les neuf méthodes. Suivre les clés de gardes dans le même commit : les cinq lignes `LeadCadenceActionsMixin.*` de `palier_seul_dette.txt` et les lignes `leads/relances/` de `liste_page1_non_paginees.txt`. `crm/views.py` importe la classe depuis `cadence_views` : la garder visible.
  Fini quand : contrôle R ; `python scripts/check_palier_seul.py` et `python scripts/check_liste_page1.py` verts ; `cadence_views.py` sous 1 550 lignes. Preuve : test serveur, `apps.crm.tests_scission_golden`.
  Attention : ne pas y mettre `liste-froide` ni `deleguer` : c'est le travail du lot S09 de la session fiche.
- [x] **L5S-015** Alléger `initialiser_relance` et `placement_cadences`. (SS05 · RANGEMENT · S-16 (second temps) · SS-06 · S-53)
  Fichiers : `crm/cadence_lead_views.py` (neuf), `crm/cadence_initialisation.py` (neuf).
  À faire : Second temps, commit à part : la vue lit la requête et rend la réponse ; le choix du devis, la confirmation de remplacement et la composition du résultat descendent dans des fonctions de service de 60 lignes au plus.
  Fini quand : aucune méthode de la classe au-dessus de 60 lignes ; `golden/scission_crm_http/` inchangé ; les tests `tests_mry6_demarrage_auto` et `tests_cad55_devis_rattache` verts sans modification. Preuve : test serveur, `apps.crm.tests_mry6_demarrage_auto` et `apps.crm.tests_cad55_devis_rattache`.
- [x] **L5S-016** Donner aux autres le nom des modules du suivi. (SS05 · RANGEMENT · S-28 · demandes D3 et D5)
  Fichiers : `docs/audits/l5-crm-suivi/FRONTIERE.md`.
  À faire : Écrire et envoyer à la session fiche : routes liste froide et délégation dans `crm/cadence_lead_views.py`, classe `LeadCadenceActionsMixin` ; plafond des réveils saisonniers dans `crm/cadence_config.py`, nom `REVEILS_SAISONNIERS_LIMITE_PAR_PASSAGE`. Elle seule fait ces deux gestes. La prévenir que L5F-031 vise `crm/cadence_lead_views.py` et non `cadence_views.py`, et que L5F-032 vise `cadence_config.py` et passe avant ou après SS08, jamais pendant, car elle cite `cadence_plan.py`.
  Fini quand : la note porte les deux noms et la date d'envoi ; aucun fichier de code modifié. Preuve : relecture de la note.

### SS06. Descendre les règles de « Fait » dans un service (RANGEMENT)

Dépend de : SS01, SS03. Libre depuis la fusion de la PR 1752, qui a changé `_marquer`, `_repondre`, `marquer_etape_relance` et des réponses (`repondre_attente_accord`, `repondre_plus_tard`, `repondre_rappel_convenu`). Repartir de `origin/main` et relire ces noms avant de déplacer une ligne. Deux commits au moins : d'abord le déplacement, corps identiques ; ensuite l'extraction en fonctions (S-16).

- [x] **L5S-017** Extraire les contrôles de `_marquer`, sans changer leur ordre. (SS06 · RANGEMENT · SS-06 · S-16 · S-22)
  Fichiers : `crm/geste_touche.py` (neuf), `crm/cadence_views.py`.
  À faire : Une fonction par contrôle : déjà traitée, motif de refus, issue obligatoire, date de rappel, frein principal. Chacune rend « rien » ou le refus (statut, champ, phrase). La vue les appelle dans l'ordre d'aujourd'hui.
  Fini quand : la table figée en SS01 est verte sans modification ; aucune phrase changée. Preuve : test serveur, `apps.crm.tests_suivi_e14_table_reponses`.
  Attention : `crm/assistant_touches.py` importe `_parse_rappel`, `_refus_date_passee` et trois messages depuis `cadence_views` : ces noms y restent visibles.
- [x] **L5S-018** Extraire le choix de la branche « rappel ». (SS06 · RANGEMENT · SS-06 · S-16 · S-22)
  Fichiers : `crm/geste_touche.py` (neuf), `crm/cadence_views.py`.
  À faire : Une table « condition, fonction » remplace la suite de `if` : planifier sans réponse, créneau convenu, dernier réveil, dernière étape, filet ou visite, puis cas général. Les frontières de transaction (`_geste_atomique`) ne bougent pas.
  Fini quand : table SS01 verte ; `tests_suivi_e10_creneau_convenu`, `tests_suivi_e12_planifier_sans_reponse` et `tests_suivi_e17_dernier_reveil_rappel` verts sans modification. Preuve : test serveur, ces trois modules.
- [x] **L5S-019** Réduire `_marquer`, `_repondre` et `reporter` à lire, appeler, rendre. (SS06 · RANGEMENT · SS-06 · S-52 · S-53)
  Fichiers : `crm/geste_touche.py` (neuf), `crm/cadence_views.py`, `scripts/check_actions_atomiques.py`.
  À faire : Il ne reste dans la vue que la lecture du corps, l'appel et la réponse. La clé `RelanceEtapeViewSet.fait` de la garde atomique reste exacte.
  Fini quand : aucune de ces trois méthodes au-dessus de 60 lignes ; `golden/scission_crm_http/POST_relance-etapes_fait.json`, `_reporter.json` et `_sauter.json` inchangés ; `python scripts/check_actions_atomiques.py` vert. Preuve : test serveur, `apps.crm.tests_scission_golden`.

### SS07. Un sérialiseur qui ne fait plus de requête (RANGEMENT)

Dépend de : SS01. La PR 1752 a ajouté un champ à ce fichier : repartir de `origin/main`. Deux commits au moins : d'abord le déplacement, corps identiques ; ensuite le passage à la lecture par lot (S-16).

- [x] **L5S-020** Sortir les lectures par lot de `RelanceEtapeSerializer`. (SS07 · RANGEMENT · SS-07 · S-16)
  Fichiers : `crm/lecture_touches.py` (neuf), `crm/serializers_cadence.py`.
  À faire : Premier commit : déplacer tels quels les corps de `_visite_du_lead`, `get_message_ouvert_le`, `get_lead_devis_envoye` et `get_lead_est_junk`. Second commit : ces fonctions prennent la liste des étapes et rendent un dictionnaire. Le champ garde son nom et lit ce dictionnaire.
  Fini quand : les budgets figés en SS01 ne montent pas d'une requête ; `golden/scission_crm/serialiseur__RelanceEtapeSerializer.json` inchangé. Preuve : test serveur, `apps.crm.tests_cockpit_touche_servie`.
- [x] **L5S-021** Sortir les règles « suites » et « conditions » du sérialiseur. (SS07 · RANGEMENT · SS-07 · S-16)
  Fichiers : `crm/lecture_touches.py` (neuf), `crm/serializers_cadence.py`.
  À faire : `get_suites`, `get_conditions_suite`, `get_appel_decision` et `get_canal_adapte` appellent une fonction par lot ; les mémos du contexte (`_cad17_ordres`, `_param_cad_paliers`, `_cadv22_conditions`) y vivent.
  Fini quand : `tests_cad17_parite_promesse_effet` et `tests_parcours_suivi` verts sans modification ; budgets SS01 tenus. Preuve : test serveur, ces deux modules.

### SS08. Découper `cadence_plan.py` (RANGEMENT)

Dépend de : SS03, SS05. Le fichier fait 1 997 lignes : il ne peut plus recevoir une ligne. Repartir de `origin/main` : la PR 1752 a changé `sync_relance_activity` et `reporter_prochaine_touche` ; relire ces deux noms, et les laisser où ils sont. Seules les lignes « cible » de NOS noms changent dans `golden/services_split_ast.json`.

- [x] **L5S-022** Déplacer le calcul des échéances. (SS08 · RANGEMENT · S-16 · S-18 · S-30 · SS-01)
  Fichiers : `crm/cadence_echeances.py` (neuf), `crm/cadence_plan.py`, `crm/golden/services_split_ast.json`.
  À faire : Déplacer `calculer_echeances_cadence`, `_normaliser_depart`, `_creneau_dans` et `nombre_reveils_permis`. Les garder importables depuis `cadence_plan` (la façade `services.py` n'est pas à nous). Un import paresseux reste paresseux.
  Fini quand : contrôle R ; empreinte des quatre corps identique ; `cadence_plan.py` sous 1 750 lignes. Preuve : test serveur, `apps.crm.tests_services_split_golden` et `apps.crm.tests_parcours_suivi`.
- [x] **L5S-023** Déplacer la création du plan. (SS08 · RANGEMENT · S-16 · S-18 · S-30 · SS-01 · S-28)
  Fichiers : `crm/cadence_initialisation.py` (neuf), `crm/cadence_plan.py`, `crm/golden/services_split_ast.json`, `scripts/check_garde_contact.py`.
  À faire : Déplacer `initialiser_plan_relance`, `choix_devis_relance`, `devis_envoyes_pour_relance`, `apercu_remplacement_cadence`, `message_remplacement_cadence` et leurs deux exceptions. La clé `cadence_plan.py::initialiser_plan_relance::touche` de la garde suit dans le même commit.
  Fini quand : contrôle R ; `python scripts/check_garde_contact.py` et `lint-imports` verts ; `cadence_plan.py` sous 1 350 lignes. Preuve : test serveur, `apps.crm.tests_services_split_golden`.
  Attention : ne retirer aucune entrée de la liste d'exceptions ici (SS-09).
- [x] **L5S-024** Couper `calculer_echeances_cadence` et `initialiser_plan_relance` en étapes nommées. (SS08 · RANGEMENT · S-16 (second temps) · S-53)
  Fichiers : `crm/cadence_echeances.py` (neuf), `crm/cadence_initialisation.py` (neuf), `crm/golden/services_split_ast.json`.
  À faire : Commit à part. Une fonction par étape : gabarit, dates brutes, un geste par jour, recalage. Mettre à jour l'empreinte de ces deux seuls noms.
  Fini quand : aucune fonction au-dessus de 100 lignes ; `tests_cad20_un_appel_un_message`, `tests_cad23_dimanche_le_plus_proche` et `tests_cadence_revision` verts sans modification. Preuve : test serveur, ces trois modules.

### SS09. Une seule écriture de l'ordre « prochaine étape » (NETTOYAGE)

Dépend de : SS01, SS08. Lot à part, exigé par SS-03. Débloque le lot S14 de la session fiche (L5F-046).

- [x] **L5S-025** Écrire l'ordre une fois et le faire lire par nos sept copies. (SS09 · NETTOYAGE · SS-03 · S-38 · demande D1)
  Fichiers : `crm/cadence_reperes.py`, `crm/cadence_plan.py`, `crm/panneau_appel.py`, `crm/cadence_selectors.py`, `crm/cadence_signaux.py`, `crm/cadence_visite.py`, `crm/cadence_placement.py`, `crm/golden/services_split_ast.json`.
  À faire : Ajouter dans `cadence_reperes.py` la fonction `ordre_prochaine_touche()` (heure, vides en dernier, puis date, puis ordre). Remplacer les sept `order_by` écrits à la main. Ne pas toucher aux exclusions propres à chaque copie.
  Fini quand : le test de SS01 est vert sans modification ; `git grep -n "asc(nulls_last=True)" -- backend/django_core/apps/crm` est collé dans la PR et chaque ligne restante est nommée avec sa raison : `cadence_reperes.py` (la source), `views.py`, `views_assistant.py`, `parcours_suivi_outils.py` (l'essai garde sa propre écriture), et les trois tris de `cadence_selectors.py` qui ne sont pas « prochaine étape » (lignes 469, 840 et 1586 le 27/12/2026). Preuve : test serveur, `apps.crm.tests_cockpit_file`.
  Attention : `views_assistant.py` n'est pas dans nos fichiers : ne pas le modifier ; demande acceptée (L5F-264) : prévenir la session fiche à l'ouverture de la PR. Le total des noms ne change pas.
- [x] **L5S-026** Donner à la liste des leads son sélecteur. (SS09 · NETTOYAGE · demande D1 · S-09)
  Fichiers : `crm/cadence_selectors.py`, `crm/tests_cockpit_file.py`, `docs/audits/l5-crm-suivi/FRONTIERE.md`.
  À faire : Écrire `annoter_prochaine_touche(qs)` : mêmes annotations que `LeadViewSet._annoter_prochaine_touche` (`prochaine_touche_at`, `prochaine_touche_canal`, `plus_ancienne_touche_ouverte`). Envoyer ce nom à la session fiche.
  Fini quand : un test compare les deux annotations sur le même jeu de fiches : valeurs identiques, une seule requête. Preuve : test serveur, `apps.crm.tests_cockpit_file`.
  Attention : ne pas modifier `views.py` : la session fiche fait le remplacement (L5F-046).
- [x] **L5S-201** Donner le plus grand retard de chaque fiche. (SS09 · NETTOYAGE · EX-23 · demande de la session fiche)
  Fichiers : `crm/cadence_selectors.py`, `crm/tests_alea_retard_unique.py`, `docs/audits/l5-crm-suivi/FRONTIERE.md`.
  À faire : Écrire `retard_max_par_lead(lead_ids, company, today) -> dict[int, int]` : une seule requête groupée sur les étapes ouvertes et échues de ces fiches, filtrée par société, avec le responsable de la fiche ; puis `jours_de_retard_par_etape` de `crm/controle_suivi.py`, qui retire déjà les jours non ouvrés et les congés du responsable. Garder le plus grand nombre par fiche. Une fiche sans retard, ou à 0 jour ouvré, est ABSENTE du dictionnaire. Aucune seconde définition du retard. Envoyer le nom à la session fiche.
  Fini quand : dates fixées : étape du vendredi lue le lundi : 1 ; étape du samedi lue le dimanche : absente ; férié et congé du responsable non comptés ; deux étapes : la plus en retard ; fiche d'une autre société passée dans la liste : absente ; même nombre de requêtes pour 1 et 200 fiches, écrit dans le test ; 0 fiche : 0 requête. Preuve : test serveur, `apps.crm.tests_alea_retard_unique`.
  Attention : le lot S25 de la session fiche (L5F-248) l'attend, et lit `.get(id, 0)`. Les jours ouvrés et les congés se lisent en deux ou trois requêtes de plus, jamais une par fiche.

### SS10. Un seul service pour reporter depuis la fiche (NETTOYAGE)

Dépend de : SS03. Débloque L5F-047 (lot S14 de la session fiche). Type NETTOYAGE, car une fonction neuve naît (S-46) ; aucun comportement ne change. `reporter_prochaine_touche` n'est pas modifiée ici ; la relire sur `origin/main`, la PR 1752 l'a changée.

- [x] **L5S-027** Écrire `reporter_depuis_la_fiche`. (SS10 · NETTOYAGE · demande D2 · S-22)
  Fichiers : `crm/report_touche.py` (neuf), `crm/tests_mry10_journal_rappel.py`.
  À faire : La fonction prend la fiche, la personne et la date, appelle `reporter_prochaine_touche`, écrit l'avertissement au journal du serveur et relève `ReportToucheRefuse` en cas de panne. C'est ce que font aujourd'hui deux blocs de `crm/views.py` (modification d'une fiche, journal d'appel).
  Fini quand : test : une panne simulée relève l'erreur et la transaction de l'appelant n'écrit rien ; le succès rend l'étape déplacée. Preuve : test serveur, `apps.crm.tests_mry10_journal_rappel`.
- [x] **L5S-028** Annoncer le nom et le contrat du service. (SS10 · NETTOYAGE · demande D2)
  Fichiers : `docs/audits/l5-crm-suivi/FRONTIERE.md`.
  À faire : Écrire et envoyer à la session fiche : `crm/report_touche.py`, `reporter_depuis_la_fiche(lead, user, quand)`, l'erreur relevée, et le fait que la réponse 500 et son texte restent de son côté (`ReportToucheEchoue`).
  Fini quand : la note porte la signature exacte, relue contre le code fusionné. Preuve : relecture de la note.

### SS11. Retrait de code mort prouvé (NETTOYAGE)

Dépend de : SS01. Lot à part (SS-15). Avant chaque retrait : `git grep` du nom dans tout le dépôt, `backend/parked` compris, sortie collée dans la PR. La session qui fusionne en second recalcule le total depuis `main`.

- [x] **L5S-029** Retirer les six noms morts suivis par la table figée. (SS11 · NETTOYAGE · SS-15 · S-30)
  Fichiers : `crm/cadence_messages.py`, `crm/cadence_plan.py`, `crm/cadence_reperes.py`, `crm/cadence_reponses.py`, `crm/cadence_signaux.py`, `crm/golden/services_split_ast.json`, `crm/tests_services_split_golden.py`.
  À faire : Retirer `CAD124_PAS_D_AXE_SEGMENT`, `_OUTCOMES_SANS_MATERIALISATION`, `_LIBELLES_DEBRIEF`, `FILET_TEMPLATE_CLES`, `CONSENT_SOURCE_OPPOSITION_LEVEE_CLIENT` et `NOTE_OPPOSITION_LEVEE_CLIENT`, leur ligne dans la table, et ajuster dans le même commit le total de `test_la_table_couvre_553_noms` (665 aujourd'hui, donc 659).
  Fini quand : table et total verts ; si `crm/services.py` ré-exporte un de ces noms, ce nom reste et la demande D4 est envoyée. Preuve : test serveur, `apps.crm.tests_services_split_golden`.
  Attention : `creer_relance_lead` et `ajuster_score_lead` ne sont PAS morts : `backend/parked/compta` les appelle.
- [x] **L5S-030** Retirer les noms morts hors de la table. (SS11 · NETTOYAGE · SS-15)
  Fichiers : `crm/cadence_config.py`, `crm/panneau_appel.py`.
  À faire : Retirer `_palier_actif` et `PHASES_PRO`.
  Fini quand : `git grep` ne trouve plus ces noms ; `apps.crm.tests_cad152_panneau_saisie` vert. Preuve : test serveur, `apps.crm.tests_cad152_panneau_saisie`.

### SS12. Retrait de code mort à l'intérieur du code vivant (NETTOYAGE)

Dépend de : SS11.

- [x] **L5S-031** Retirer le repli de `_issues_par_touche`. (SS12 · NETTOYAGE · SS-15)
  Fichiers : `crm/mesure_cadence.py`.
  À faire : Retirer `_colonne_issue_disponible` et la branche de repli : la colonne `outcome` existe partout.
  Fini quand : `golden/scission_crm_http/GET_leads_mesure-cadence.json` inchangé ; `apps.crm.tests_cad87_kpi_touche_heure_jour` vert. Preuve : test serveur, `apps.crm.tests_cad87_kpi_touche_heure_jour`.
- [x] **L5S-032** Retirer le paramètre `visite` jamais utilisé. (SS12 · NETTOYAGE · SS-15)
  Fichiers : `crm/suite_touche.py`.
  À faire : Retirer le paramètre `visite` de `_codes_a_cote_du_plan` et de ses appels.
  Fini quand : `apps.crm.tests_cad17_parite_promesse_effet` vert sans modification. Preuve : test serveur, `apps.crm.tests_cad17_parite_promesse_effet`.
- [x] **L5S-033** Remettre à jour les descriptions périmées. (SS12 · NETTOYAGE · S-54 · dépôt public)
  Fichiers : `crm/cadence_reveil_saison.py`, `crm/cadence_visite.py`, `crm/cadence_reponses.py`, `crm/cadence_views.py`, `crm/cadence_messages.py`, `crm/cadence_placement.py`, `crm/cadence_plan.py`, `crm/cadence_reperes.py`, `crm/cadence_selectors.py`, `crm/cadence_signaux.py`, `crm/serializers_cadence.py`, `crm/delegation.py`, `crm/golden/services_split_ast.json`.
  À faire : « Le crochet planifié n'existe pas encore » : il existe. L'import de `.services` cité : il n'existe plus. Remplacer tout prénom d'employée dans les commentaires de nos fichiers par « la commerciale », et celui du fondateur par « le fondateur ».
  Fini quand : aucune ligne exécutable changée (`git diff` relu) ; la recherche des prénoms ne rend plus rien dans les fichiers cités, hors tests et `parcours_suivi_outils.py`, `cockpit_oracle_outils.py`, `suite_touche.py`, qui citent un ordre daté du fondateur. Preuve : relecture du diff, et `apps.crm.tests_services_split_golden`.
  Attention : une description fait partie de l'empreinte de la table figée : seules les lignes de ces noms changent. Relire sur `origin/main` les treize noms changés par la PR 1752 (en tête de ce fichier) avant d'en toucher la description.

### SS36. Retirer les constantes lues par des tests seulement (NETTOYAGE)

Dépend de : SS12. PR à part : 27 fichiers de test lisent les dix premiers noms. Aucun lecteur dans le produit pour ces noms (`git grep` du 27/12/2026), sauf des commentaires.

- [x] **L5S-034** Retirer douze noms et faire lire la vraie source aux tests. (SS36 · NETTOYAGE · SS-15 · S-30)
  Fichiers : `crm/cadence_reperes.py`, `crm/cadence_reponses.py`, `crm/cadence_visite.py`, `crm/panneau_appel.py`, `crm/suite_touche.py`, `crm/golden/services_split_ast.json`, `crm/tests_services_split_golden.py`, et les tests qui lisent ces noms (27 le 27/12/2026, plus ceux des deux derniers noms ; liste par `git grep -lE` collée dans la PR).
  À faire : Retirer `FILET_APPEL_LIBELLE`, `FILET_REFUS_LIBELLE`, `FILET_RAPPEL_LIBELLE`, `FILET_MESSAGE_CRENEAU_LIBELLE`, `FILET_DERNIER_APPEL_LIBELLE`, `VISITE_FILET_LIBELLE`, `VISITE_CONFIRMATION_LIBELLE`, `_palier_sans_reponse`, `MENTION_DEVIS_APRES_VISITE`, `CHAMPS_ORAUX_PRO`, `_FILET_JOINT_LIBELLE_ANCIEN` et `_LIBELLES_FILET`. Les tests lisent `libelles_par_defaut` (`crm/cadence_config.py`), `prochain_palier_sans_reponse`, `_mention_devis_apres_visite` et `ETAPES_PRO`. Total de la table ajusté dans le même commit.
  Fini quand : les douze noms sont absents de `git grep` dans `backend/` et `scripts/`, commentaires compris ; aucune valeur attendue changée dans un test, seulement l'endroit où il la lit. Preuve : test serveur, `apps.crm.tests_services_split_golden` et chaque test modifié.
  Attention : garder `JOURNAL_TYPES` et `promesses_journal` : ils sont le contrat avec l'écran. Un nom trouvé vivant au moment du lot reste, nommé dans la PR avec son lecteur.

### SS13. Réunir les doublons serveur (NETTOYAGE)

Dépend de : SS03, SS12. Chaque réunion a son test de parité écrit avant.

- [x] **L5S-035** Passer une fiche en « perdu » à un seul endroit. (SS13 · NETTOYAGE · S-38)
  Fichiers : `crm/cadence_reponses.py`, `crm/tests_cad164_locataire.py`, `crm/golden/services_split_ast.json`.
  À faire : `clore_locataire_sans_proprietaire` recopie `marquer_lead_perdu` : l'appeler. Figer d'abord les activités et les étapes annulées des deux chemins.
  Fini quand : `apps.crm.tests_cad164_locataire` et `apps.crm.tests_mry22_motif_obligatoire` verts ; une seule écriture de `perdu=True` dans le fichier. Preuve : test serveur, ces deux modules.
- [x] **L5S-036** Annuler une étape posée par le programme à un seul endroit. (SS13 · NETTOYAGE · S-38)
  Fichiers : `crm/cadence_visite.py`, `crm/cadence_reperes.py`, `crm/golden/services_split_ast.json`.
  À faire : Quatre mises à jour écrites à la main dans `cadence_visite.py` passent par `annuler_etapes_moteur_ouvertes`, avec leur motif.
  Fini quand : `apps.crm.tests_visite_cadence` et `apps.crm.tests_suivi_e21_arret_annule_le_rdv` verts sans modification. Preuve : test serveur, ces deux modules.

### SS35. Le rôle « Commercial » n'est plus cherché par son nom (DÉFAUT)

Dépend de : SS13. Défaut prouvé dans le code : `lot_reactivation` filtre `role__nom='Commercial'`. PR à part, car le résultat change (S-46).

- [x] **L5S-037** Compter les commerciaux par ce qu'ils peuvent faire. (SS35 · DÉFAUT · règle « aucun nom en dur » · SYNTHESE § 5.5)
  Fichiers : `crm/mesure_cadence.py`, `crm/tests_acrm_reveil_plafond.py`.
  À faire : Compter les personnes actives qui portent des fiches et ont le droit `crm_voir`.
  Fini quand : renommer le rôle dans l'essai ne change pas le résultat ; test vu rouge avant ; un Technicien actif n'est pas compté. Preuve : test serveur, `apps.crm.tests_acrm_reveil_plafond`.
  Attention : `lot_reactivation` et `releve_reactivation` ne sont lus aujourd'hui que par des tests, mais ils portent un contrat écrit (`contract_samples/reactivation_seaux.json`) : ne pas les retirer sans l'accord du fondateur.

### SS14. Ne plus rien poser sur une fiche « ne plus contacter » (DÉFAUT)

Dépend de : SS03, SS08. Défaut prouvé : deux poses ne vérifient pas l'opposition, les quatre autres n'appellent pas la garde reconnue par le dépôt, et une garde écrite n'est jamais branchée.

- [x] **L5S-038** Vérifier l'opposition avant chaque pose restante. (SS14 · DÉFAUT · EX-79 · SS-09)
  Fichiers : `crm/cadence_filet.py`, `crm/cadence_initialisation.py` (neuf), `crm/cadence_signaux.py`, `crm/cadence_reponses.py`, `crm/tests_cad5_ne_plus_contacter.py`, `crm/golden/services_split_ast.json`.
  À faire : Dans ces six fonctions, `_poser_etape_de_filet`, `_poser_etape_visite`, `assurer_prochaine_etape_apres_succes`, `initialiser_plan_relance`, `poser_touche_signal` et `_poser_etape_passation`, lire `peut_contacter(lead, canal)` de `crm/portee_selectors.py` avant de créer. Refus : rien n'est posé, la fonction rend ce qu'elle rend déjà quand elle ne pose rien (`None`, ou une liste vide).
  Fini quand : les cas « constat » de SS03 deviennent « refuse » ; le rappel que le client vient de demander reste posé (décision D-APUB-1). Preuve : test serveur, `apps.crm.tests_cad5_ne_plus_contacter`.
  Attention : la garde du dépôt cherche l'appel à `peut_contacter` DANS la fonction qui crée l'étape : une vérification faite par l'appelant ne compte pas.
- [x] **L5S-039** Vider la liste d'attente de la garde, côté suivi. (SS14 · DÉFAUT · EX-79 · SS-09)
  Fichiers : `scripts/check_garde_contact.py`.
  À faire : Retirer de `LISTE_BLANCHE` les entrées du suivi désormais gardées : filet, visite, suite après succès, plan initial, signal, passation. Écrire la raison D-APUB-1 sur `_poser_touche_rappel_demande`. Baisser `PLAFOND_A_CORRIGER_SANS_TACHE` d'autant.
  Fini quand : `python scripts/check_garde_contact.py` vert ; il ne reste qu'une entrée du suivi, motivée ; les entrées des autres applications ne bougent pas. Preuve : garde du dépôt.
- [x] **L5S-040** Brancher la garde « gabarit assignable ». (SS14 · DÉFAUT · SS-15)
  Fichiers : `crm/cadence_messages.py`, `crm/tests_cad71_avis_google.py`, `crm/golden/services_split_ast.json`.
  À faire : `_verifier_gabarit_assignable` n'est appelée que par ses tests. Choix : la brancher, ne pas la retirer. Le rattachement d'un modèle à une étape se fait dans `apps/parametres/views_referentiels.py`, qui n'est pas à nous : demande NEUVE pour qu'il l'appelle avant d'enregistrer. Chez nous, `message_pour_etape` l'appelle : sans le réglage, le message n'est pas proposé et la réponse nomme le réglage manquant.
  Fini quand : lien Google vide : aucun texte avec un lien vide n'est rendu, le motif nomme « lien de la fiche Google » ; lien rempli : texte inchangé ; les autres modèles : aucune requête de plus. Preuve : test serveur, `apps.crm.tests_cad71_avis_google`.

### SS15. Un seul nombre de retards (DÉFAUT)

Dépend de : SS01, SS09. Défaut prouvé : la pastille et le filtre tiennent compte des congés (`etape_en_retard`), quatre compteurs non (comparaison SQL à `seuil_retard`).

- [x] **L5S-041** Écrire le comptage commun. (SS15 · DÉFAUT · EX-23 · SS-03)
  Fichiers : `crm/controle_suivi.py`, `crm/tests_alea_retard_unique.py`.
  À faire : Ajouter `compter_en_retard(etapes, company)` : reprend `etape_en_retard` avec un seul chargement des jours ouvrés et des absences pour toute la liste. Ne pas ajouter de ligne à la fonction `controle_suivi()` (188 lignes).
  Fini quand : test avec une personne en congé : le compte égale le nombre de pastilles ; nombre de requêtes identique pour 2 et 40 étapes. Preuve : test serveur, `apps.crm.tests_alea_retard_unique`.
- [x] **L5S-042** Faire lire ce comptage par les quatre autres écrans. (SS15 · DÉFAUT · EX-23 · SS-03)
  Fichiers : `crm/cadence_selectors.py`, `crm/cockpit_equipe.py`, `crm/delegation.py`, `crm/tests_alea_retard_unique.py`.
  À faire : Remplacer la comparaison SQL dans `relance_etapes_periode` (`resume.en_retard`), `chaine_commerciale`, `_relances_en_retard` et `apercu_delegation`.
  Fini quand : un seul test, un jeu avec congé et jour férié : file, suivi, chaîne, équipe, délégation et contrôle rendent le même nombre. Preuve : test serveur, `apps.crm.tests_alea_retard_unique`.
  Attention : le nombre affiché va baisser pour une personne en congé : le dire dans la PR.

### SS16. Chaque route du suivi dit qui la lit (DÉFAUT)

Dépend de : SS01. Défaut prouvé : `controle/` est servi au Technicien (`IsAnyRole`).

- [x] **L5S-043** Rendre le contrôle vide pour un Technicien, et le dire. (SS16 · DÉFAUT · EX-78)
  Fichiers : `crm/controle_suivi.py`, `crm/cadence_views.py`, `crm/contract_samples/controle_suivi.json`, `crm/cockpit_oracle_outils.py`, `crm/tests_cockpit_gardes.py`.
  À faire : Écrire `controle_vide(raison)` dans `controle_suivi.py`, sur le patron `dict(VIDE)` de `crm/cockpit_equipe.py`. L'action `controle` la rend, code 200 et `raison: "hors_role"`, à qui n'a ni le droit `crm_voir` ni fiche à suivre.
  Fini quand : un Technicien reçoit 0 ligne, 0 nom d'un collègue et la raison ; les autres rôles reçoivent la même réponse qu'avant. Preuve : test serveur, `apps.crm.tests_cockpit_gardes`.
  Attention : ne pas rendre 403 : l'écran du cockpit l'appelle pour tous. `dispatch_views.py` attend la demande D15 (lot SS34).
- [x] **L5S-044** Essayer toutes les listes avec deux sociétés. (SS16 · DÉFAUT · EX-81)
  Fichiers : `crm/tests_cockpit_gardes.py`.
  À faire : Pour chaque liste et chaque compteur du suivi, un jeu dans deux sociétés avec les mêmes noms et les mêmes dates.
  Fini quand : 0 ligne et 0 unité de compteur venues de l'autre société, pour chaque route de la table de SS01. Preuve : test serveur, `apps.crm.tests_cockpit_gardes`.

### SS17. « Reporter » ne pose plus une étape la nuit (DÉFAUT)

Dépend de : SS03, SS10. Défaut prouvé : le même écart est ajouté à toutes les étapes suivantes, sans les recaler. La PR 1752, fusionnée, a changé `reporter_prochaine_touche` : repartir de `origin/main` et la relire avant d'écrire.

- [x] **L5S-045** Recaler chaque étape suivante dans les heures de travail. (SS17 · DÉFAUT · EX-71)
  Fichiers : `crm/cadence_plan.py`, `crm/cadence_temps.py`, `crm/tests_mry10_journal_rappel.py`, `crm/golden/services_split_ast.json`.
  À faire : Après le décalage, passer chaque échéance suivante par `prochain_creneau_appel(quand, company, canal=…)` de `crm/horaires.py`. Une étape prévue un dimanche par le protocole garde son jour. Garder l'ordre : une étape ne passe jamais avant la précédente. L'aide neuve va dans `cadence_temps.py`, car `cadence_plan.py` ne doit pas grossir.
  Fini quand : appel de 18 h reporté au lendemain 9 h : 0 étape suivante la nuit, le samedi ou le dimanche, sauf celles prévues ces jours-là ; l'étape reportée garde l'heure choisie à la main. Preuve : test serveur, `apps.crm.tests_mry10_journal_rappel`.
  Attention : ne pas modifier `crm/horaires.py`. Ne pas toucher aux étapes déjà traitées.
- [x] **L5S-046** Recaler aussi depuis « Mettre en veille ». (SS17 · DÉFAUT · EX-71)
  Fichiers : `crm/cadence_reponses.py`, `crm/tests_suivi_e20_veille_sans_reveil.py`, `crm/golden/services_split_ast.json`.
  À faire : `_veille_simple` et `_basculer_veille_en_reveil` passent par la même aide pour les étapes suivantes.
  Fini quand : même essai que la tâche précédente avec `mode: "veille"`. Preuve : test serveur, `apps.crm.tests_suivi_e20_veille_sans_reveil`.
- [x] **L5S-047** Garder la note écrite au moment du report. (SS17 · DÉFAUT · EX-03)
  Fichiers : `crm/cadence_plan.py`, `crm/cadence_views.py`, `crm/contract_samples/relance_etape_v2.json`, `crm/tests_mry10_journal_rappel.py`.
  À faire : `POST …/reporter/` accepte `note` (texte, 500 signes au plus) et l'écrit dans `note` de l'étape reportée. Le journal la garde.
  Fini quand : la note est rendue par la file à la date dite ; une note trop longue est refusée en nommant le champ `note`. Preuve : test serveur, `apps.crm.tests_mry10_journal_rappel`.

### SS18. Une seule définition de « joint » (DÉFAUT)

Dépend de : SS13. Décidé par le fondateur le 27/12/2026 (D-SUIVI-3) : « joint » compte la visite acceptée ; les signaux, le cockpit et le contrôle rendent un seul nombre. Les anciens chiffres sont recalculés avec la même règle. La définition unique vit ici ; la session fiche la fera lire à `crm/signaux.py` après la fusion de ce lot (demande acceptée, L5F-267).

- [x] **L5S-048** Faire lire une seule définition par nos comptes. (SS18 · DÉFAUT · EX-25)
  Fichiers : `crm/mesure_cadence.py`, `crm/cadence_selectors.py`, `crm/controle_suivi.py`, `crm/cockpit_oracle_outils.py`, `crm/tests_mry21_kpi_cadences.py`.
  À faire : Ne changer que les COMPTES : `ISSUES_JOINT` (`mesure_cadence.py`) et la liste écrite dans `kpi_cadences` lisent `ISSUES_CLIENT_JOINT` (`crm/cadence_plan.py`). Le premier contact garde sa règle déjà décidée.
  Fini quand : un seul jeu de fiches, dont une visite acceptée : cockpit, contrôle et mesure rendent le même nombre de « joints » ; le motif écrit pour une visite acceptée reste « visite acceptée », et `cadences_arretees_joint` la compte aussi. Preuve : test serveur, `apps.crm.tests_mry21_kpi_cadences`.
  Attention : les branches de `receivers_cadence.py`, `suite_touche.py` et `cadence_reperes.py` décident d'un comportement : ne pas les toucher. `kpi_cadences` compte aussi des arrêts en lisant le mot « joint » dans une note : y ajouter la note « visite acceptée », pas changer la note. `crm/signaux.py` porte sa propre liste et n'est pas à nous : demande acceptée, prévenir la session fiche à l'ouverture de la PR et lui donner le nom à importer.
- [x] **L5S-049** Écrire la définition à côté du nombre. (SS18 · DÉFAUT · EX-25 · EX-70)
  Fichiers : `crm/controle_suivi.py`, `crm/cadence_selectors.py`, `crm/contract_samples/controle_suivi.json`, `crm/contract_samples/kpi_cadences.json`.
  À faire : Les deux réponses portent `definition_joint`, une phrase unique posée à côté d'`ISSUES_CLIENT_JOINT`.
  Fini quand : les deux routes rendent la même phrase, lue de la même constante. Preuve : test serveur, `apps.crm.tests_mry21_kpi_cadences`.

### SS19. Aucune fiche ouverte sans suite ni décision (DÉFAUT)

Dépend de : SS03, SS05. Les cas marqués « constat » en SS03 disent où cela arrive aujourd'hui. Les deux dernières tâches attendent SS06 : elles peuvent faire une PR à part.

- [x] **L5S-050** Laisser une suite quand on arrête un suivi à la main. (SS19 · DÉFAUT · EX-06)
  Fichiers : `crm/cadence_lead_views.py` (neuf), `crm/cadence_filet.py`, `crm/tests_mry9_arrets.py`, `crm/golden/services_split_ast.json`.
  À faire : Tout arrêt à la main sur une fiche encore ouverte (ni signée, ni perdue, ni archivée, ni au Froid) pose « Décider la suite », par `assurer_prochaine_etape_apres_succes` avec `cle=CLE_DECIDER_SUITE` et `avec_plan_devis=False`. Le motif est toujours obligatoire aujourd'hui : il ne vaut donc pas décision. Si seule une partie des suivis est arrêtée (`cadences`), l'étape restée ouverte suffit.
  Fini quand : après l'arrêt, la fiche a au moins une étape ouverte, ou elle est signée, perdue avec motif, ou au Froid avec raison ; un devis envoyé ne relance pas le suivi qu'on vient d'arrêter ; arrêter deux fois ne pose pas deux étapes. Preuve : test serveur, `apps.crm.tests_mry9_arrets`.
  Attention : choix pris par défaut : aucun motif ne dispense de cette étape. Le signaler au fondateur avec les choix de fin de campagne.
- [x] **L5S-051** Rattraper un devis envoyé dont le suivi n'a pas pu naître. (SS19 · DÉFAUT · EX-06)
  Fichiers : `crm/receivers_cadence.py`, `crm/tests_mry7_apres_devis.py`.
  À faire : Dans `_planifier_apres_devis_on_devis_sent`, une panne pose « Décider la suite » dans une transaction neuve et s'écrit au journal du serveur. L'envoi du devis reste réussi.
  Fini quand : panne simulée : devis « envoyé », une étape ouverte, une seule ; un second envoi ne la double pas. Preuve : test serveur, `apps.crm.tests_mry7_apres_devis`.
- [x] **L5S-052** Rendre une suite à une fiche archivée puis restaurée. (SS19 · DÉFAUT · EX-06)
  Fichiers : `crm/cadence_filet.py`, `crm/tests_mry9_arrets.py`, `crm/golden/services_split_ast.json`.
  À faire : La restauration (`restaurer_lead` de `crm/fiche_ecritures.py`, seule ou en lot, pas à nous) appelle déjà `assurer_prochaine_etape_apres_succes`, qui est chez nous. Écrire d'abord le test des trois cas. S'il est vert, garder le test et ne rien changer ; s'il est rouge, corriger cette fonction.
  Fini quand : archiver puis restaurer laisse exactement une étape ouverte dans trois cas : prise de contact, suivi de devis, fiche sans plan. Une fiche au Froid, signée ou « ne plus contacter » ne reçoit rien. Preuve : test serveur, `apps.crm.tests_mry9_arrets`.
  Attention : je n'ai pas lancé ce test : le défaut n'est pas prouvé. Sans rouge, la tâche se ferme en GEL.
- [x] **L5S-053** Fermer tout appel avec une issue. (SS19 · DÉFAUT · EX-12)
  Fichiers : `crm/geste_touche.py` (neuf), `crm/tests_suivi_e14_table_reponses.py`.
  À faire : Pour chaque chemin qui ferme une étape d'appel (Fait, réponse, pièce reçue, visite planifiée, report suivi d'une autre réponse) : exiger une issue ou la déduire de la réponse. Un appel seulement composé (`appel-compose`) ne ferme rien.
  Fini quand : un test par chemin ; aucun ne laisse un appel « fait » avec une issue vide ; composer puis quitter laisse l'étape due. Preuve : test serveur, `apps.crm.tests_suivi_e14_table_reponses`.
  Dépend : lot SS06.
- [x] **L5S-054** Nommer l'étape fermée, et n'en fermer qu'une. (SS19 · DÉFAUT · EX-14)
  Fichiers : `crm/geste_touche.py` (neuf), `crm/contract_samples/relance_etape_v2.json`, `crm/tests_suivi_e8_touche_deja_traitee.py`.
  À faire : La réponse d'un « Fait » porte `etape_fermee: {id, libelle}`. Une fiche à deux étapes ouvertes garde l'autre, sauf si la réponse arrête le suivi, et la réponse le dit alors.
  Fini quand : une fiche à deux étapes : une seule fermée, nommée ; le cas « arrêt » liste les étapes retirées. Preuve : test serveur, `apps.crm.tests_suivi_e8_touche_deja_traitee`.
  Dépend : lot SS06.

### SS20. Toute mise au Froid écrit sa raison (DÉFAUT)

Dépend de : SS19. Les chemins hors de nos fichiers attendent D9 et D16 (lot SS32).

- [x] **L5S-055** Écrire la raison sur nos chemins vers le Froid. (SS20 · DÉFAUT · EX-20)
  Fichiers : `crm/cadence_reperes.py`, `crm/cadence_filet.py`, `crm/cadence_plan.py`, `crm/cadence_placement.py`, `crm/cadence_reponses.py`, `crm/tests_mry11_fin_cadence.py`, `crm/golden/services_split_ast.json`.
  À faire : `cloturer_cadence`, `cloturer_reveils_sans_reponse`, `_placer_dormant` et la mise au froid à la main écrivent au journal une ligne système avec une raison courte et stable. Une seule fonction d'écriture, dans `crm/cadence_reperes.py`.
  Fini quand : un test par chemin, tâche appelée à la main avec une date fixée : 0 raison vide. Preuve : test serveur, `apps.crm.tests_mry11_fin_cadence`.
- [x] **L5S-056** Lister les mises au Froid des sept derniers jours. (SS20 · DÉFAUT · EX-20 · EX-52)
  Fichiers : `crm/controle_listes.py` (neuf), `crm/controle_suivi.py`, `crm/contract_samples/controle_suivi.json`, `crm/cockpit_oracle_outils.py`, `crm/tests_cockpit_controle.py`.
  À faire : Le contrôle rend `exceptions.mises_au_froid` : fiche, personne, date, raison. Requête unique, dans la portée de la personne. La fonction `controle_suivi()` ne grossit pas : l'ajout passe par une aide du fichier neuf.
  Fini quand : une fiche mise au Froid par le dernier réveil est dans la liste ; une fiche d'il y a 8 jours n'y est pas ; une autre société : 0. Preuve : test serveur, `apps.crm.tests_cockpit_controle`.
- [x] **L5S-057** Reprendre une fiche mise au Froid à tort. (SS20 · DÉFAUT · EX-20)
  Fichiers : `crm/cadence_reponses.py`, `crm/cadence_lead_views.py` (neuf), `crm/contract_samples/lead_recontact.json`, `crm/tests_suivi_e19_parquer_au_froid.py`.
  À faire : La route `POST leads/<id>/recontact/` sort déjà une fiche du Froid et pose une étape, mais elle écrit « Le client a recontacté ». Lui ajouter le canal `reprise` : l'historique dit « Remise en suivi par <personne> », la note est gardée, l'étape posée est « Décider la suite » (`cle=CLE_DECIDER_SUITE`).
  Fini quand : la fiche passe de Froid à Contacté avec une seule étape ouverte ; l'historique ne dit pas que le client a appelé ; fiche hors Froid, signée, perdue, archivée ou « ne plus contacter » : 409, comme aujourd'hui ; les canaux `whatsapp` et `appel` sont inchangés. Preuve : test serveur, `apps.crm.tests_suivi_e19_parquer_au_froid`.
  Attention : ne pas passer par `relance/initialiser/` : elle pose un plan mais laisse la fiche au Froid.

### SS21. L'écran sait d'avance si « Annuler » marchera (ÉCRAN)

Dépend de : SS03, SS07. Partie serveur du lot d'écran SE15. Les cas à rendre annulables attendent D9 (lot SS32).

- [x] **L5S-058** Dire pour chaque étape traitée si elle s'annule, et sinon pourquoi. (SS21 · ÉCRAN · EX-39)
  Fichiers : `crm/cadence_touche.py`, `crm/lecture_touches.py` (neuf), `crm/serializers_cadence.py`, `crm/contract_samples/relance_etape_v2.json`, `crm/tests_rlc1_annuler_touche.py`, `crm/golden/services_split_ast.json`.
  À faire : Sortir les onze refus d'`annuler_touche_relance` dans une fonction `motif_non_annulable(etape)`, lue par le geste et par la ligne. Champ additif `annulation: {possible, motif, jusqu_a}`.
  Fini quand : pour chacun des onze cas de SS03, le champ et le refus disent la même phrase ; 0 requête de plus par ligne. Preuve : test serveur, `apps.crm.tests_rlc1_annuler_touche`.
- [x] **L5S-059** Défaire cinq gestes de suite. (SS21 · ÉCRAN · EX-39)
  Fichiers : `crm/cadence_touche.py`, `crm/tests_rlc1_annuler_touche.py`, `crm/golden/services_split_ast.json`.
  À faire : Cinq gestes sur cinq fiches, puis cinq « Annuler » dans l'ordre inverse ; puis deux gestes sur la même fiche. Corriger un refus qui n'est pas dans la liste de SS03.
  Fini quand : cinq annulations acceptées sur cinq ; les refus attendus sont ceux des onze cas de SS03, listés dans la PR ; chaque étape revient à faire à son échéance d'origine ; étapes nées retirées ; aucun effet d'une fiche ne touche une autre. Preuve : test serveur, `apps.crm.tests_rlc1_annuler_touche`.
- [x] **L5S-060** Laisser une étape rouverte ou retirée sans reste. (SS21 · ÉCRAN · EX-39 · EX-24)
  Fichiers : `crm/cadence_touche.py`, `crm/cadence_filet.py`, `crm/tests_rlc1_annuler_touche.py`, `crm/golden/services_split_ast.json`.
  À faire : Deux oublis lus dans le code : « Annuler » rouvre l'étape sans vider son issue (`outcome` manque dans les champs enregistrés) ; `retirer_chaine_apres_acceptation` retire des étapes sans écrire `traite_le`. Vider l'issue ; écrire la date.
  Fini quand : étape annulée puis relue : issue vide, et la mesure ne la compte plus ; étapes retirées après une acceptation annulée : datées, donc dans le compte « retirées » de la période. Preuve : test serveur, `apps.crm.tests_rlc1_annuler_touche`.
  Attention : vérifier qu'une étape datée ainsi n'est pas rouverte par l'annulation d'un autre geste fait dans la même minute.

### SS22. L'ordre et les groupes de la file (ÉCRAN)

Dépend de : SS09, SS15, SS20. Partie serveur du lot d'écran SE12. Ajouts seulement : l'ancien écran continue de marcher.

- [x] **L5S-061** Calculer le groupe de chaque étape. (SS22 · ÉCRAN · EX-01 · EX-18 · EX-60 · EX-76)
  Fichiers : `crm/file_suivi.py` (neuf), `crm/tests_cockpit_file.py`.
  À faire : Une fonction pure `groupe_de(etape, faits, maintenant)` : 1 « Le client nous attend » (rappel promis dont l'heure est passée, réponse notée sans suite, devis rouvert), 2 « Arrivées depuis vendredi soir » (lundi seulement), 3 « En retard », 4 « Aujourd'hui », 5 « Dès maintenant ». Les faits sont lus en lot, une fois.
  Fini quand : un test par groupe avec l'heure fixée ; une fiche signée, perdue ou « ne plus contacter » n'est jamais dans le groupe 1 ; une étape reportée avec une réponse notée passe en groupe 1. Preuve : test serveur, `apps.crm.tests_cockpit_file`.
  Attention : le devis rouvert se lit par `apps.ventes.selectors.share_link_lecture_map`, jamais par les modèles de ventes.
- [x] **L5S-062** Trier la file par groupe, avec un ordre stable. (SS22 · ÉCRAN · EX-04 · EX-76)
  Fichiers : `crm/file_suivi.py` (neuf), `crm/cadence_selectors.py`, `crm/tests_cad83_tri_file_du_jour.py`.
  À faire : Dans l'ordre des groupes, puis : le plus ancien d'abord (groupes 1 à 3), l'heure (groupe 4), enfin l'identifiant. `trier_file_du_jour` reste la source du tri à l'intérieur du groupe 4.
  Fini quand : deux lectures de suite rendent la même liste ; traiter une étape ne change l'ordre d'aucune autre. Preuve : test serveur, `apps.crm.tests_cad83_tri_file_du_jour`.
  Attention : les tests qui figent l'ancien ordre changent dans la même PR, et la PR les nomme.
- [x] **L5S-063** Servir les groupes, leurs comptes et la phrase de l'ordre. (SS22 · ÉCRAN · EX-01 · EX-04 · EX-60)
  Fichiers : `crm/cadence_views.py`, `crm/file_suivi.py` (neuf), `crm/contract_samples/relance_etape_v2.json`, `crm/tests_cockpit_file.py`.
  À faire : `GET crm/relance-etapes/?scope=all` ajoute à chaque ligne `groupe`, et au bloc `file` : `groupes` (clé, titre, compte), `canaux` (compte par appel, message, tâche et e-mail), `ordre_phrase` et `jours_ouvres` (les dix prochains jours ouvrés de la société et leur fenêtre d'appel et de message, lus par `horaires.fenetre_du_jour`). La vue ne fait qu'appeler ; elle ne grossit pas.
  Fini quand : la somme des groupes et la somme des canaux égalent chacune `count` ; les titres et la phrase viennent du serveur ; un férié et un congé de la société n'apparaissent pas dans `jours_ouvres` ; budget de requêtes de SS01 tenu à 3 près, écrit dans le test. Preuve : test serveur, `apps.crm.tests_cockpit_file` et `apps.crm.tests_cockpit_touche_servie`.
- [x] **L5S-064** Montrer le lundi les demandes du week-end. (SS22 · ÉCRAN · EX-08)
  Fichiers : `crm/file_suivi.py` (neuf), `crm/tests_cockpit_file.py`.
  À faire : Fiches créées entre la fermeture du vendredi et l'ouverture du lundi (`fenetre_du_jour` de `crm/horaires.py`), la plus ancienne d'abord. Rendre l'heure de rappel annoncée au client quand elle existe.
  Fini quand : date fixée un lundi : le groupe est là, compté ; un mardi : absent ; un lundi férié : il paraît le premier jour ouvré. Preuve : test serveur, `apps.crm.tests_cockpit_file`.
- [x] **L5S-065** Dire quand un rappel promis devient dû. (SS22 · ÉCRAN · EX-16 · EX-76)
  Fichiers : `crm/file_suivi.py` (neuf), `crm/cadence_views.py`, `crm/tests_cockpit_file.py`.
  À faire : Champs `promis_le` (rappel fixé avec le client) et `file.prochain_rappel_promis_a`, pour que l'écran sache quand montrer « 1 rappel promis est dû ». Une seule fonction `est_un_rappel_promis(etape)`, que SS28 lira.
  Fini quand : heure fixée une minute avant puis une minute après : le groupe change. Preuve : test serveur, `apps.crm.tests_cockpit_file`.
  Attention : le report en lot existant (`set_relance`, `crm/fiche_bulk.py`) est à la session fiche : demande acceptée (L5F-265), il écartera les rappels promis avec cette fonction. La prévenir à l'ouverture de la PR.

### SS26. « Sans suite » et le compte du jour (ÉCRAN)

Dépend de : SS19, SS20. Partie serveur des lots d'écran SE12, SE19 et SE20.

- [x] **L5S-066** Rendre la liste complète des fiches sans suite. (SS26 · ÉCRAN · EX-05)
  Fichiers : `crm/controle_listes.py` (neuf), `crm/controle_suivi.py`, `crm/contract_samples/controle_suivi.json`, `crm/cockpit_oracle_outils.py`, `crm/tests_cockpit_controle.py`.
  À faire : `_sans_prochaine_etape` ne voit que les fiches ayant déjà eu une étape. Ajouter celles qui n'en ont jamais eu. Écarter : fiche en retard, « ne plus contacter », restes d'import (`_q_restes_odoo` de `crm/liste_froide.py`), signé, perdu, froid avec raison. Dire `sans_responsable`.
  Fini quand : sur un jeu fixé, le nombre égale celui d'une requête SQL écrite dans le test ; une fiche en retard n'y est pas. Preuve : test serveur, `apps.crm.tests_cockpit_controle`.
- [x] **L5S-067** Compter à part : faites, tentées sans joindre, reportées, sautées, retirées. (SS26 · ÉCRAN · EX-24)
  Fichiers : `crm/controle_suivi.py`, `crm/controle_listes.py` (neuf), `crm/contract_samples/controle_suivi.json`, `crm/cockpit_oracle_outils.py`, `crm/tests_cockpit_mesure_barreaux.py`.
  À faire : Cinq comptes disjoints dans `verdict`. Le total dû est leur somme plus ce qui reste ouvert.
  Fini quand : la somme égale le total sur un jeu de 40 étapes ; l'outil indépendant `crm/cockpit_oracle_outils.py` donne les mêmes nombres. Preuve : test serveur, `apps.crm.tests_cockpit_mesure_barreaux`.
- [x] **L5S-068** Ouvrir la liste derrière chaque nombre. (SS26 · ÉCRAN · EX-24 · EX-52)
  Fichiers : `crm/controle_listes.py` (neuf), `crm/cadence_views.py`, `crm/contract_samples/controle_suivi.json`, `crm/tests_cockpit_controle.py`.
  À faire : `GET crm/relance-etapes/controle/?liste=<clé>` rend les lignes d'un nombre, 50 à la fois : même filtre, même portée. Clé inconnue : 400 qui nomme `liste`.
  Fini quand : pour chaque clé, le nombre de lignes égale le chiffre servi sans `?liste=`. Preuve : test serveur, `apps.crm.tests_cockpit_controle`.
- [x] **L5S-069** Servir « 7 faites, 5 restantes ». (SS26 · ÉCRAN · EX-65 · EX-42)
  Fichiers : `crm/cadence_selectors.py`, `crm/contract_samples/relance_etape_v2.json`, `crm/tests_cockpit_file.py`.
  À faire : Le bloc `file` porte `faites_aujourdhui`, `restantes` et `suite_demain` (compte de demain). Une note libre n'est pas une étape faite.
  Fini quand : sept étapes faites, une note libre, cinq dues : « 7 » et « 5 ». Preuve : test serveur, `apps.crm.tests_cockpit_file`.

### SS23. La phrase et les faits de chaque ligne (ÉCRAN)

Dépend de : SS22. Partie serveur du lot d'écran SE13. Les phrases vivent côté serveur, en un seul endroit.

- [x] **L5S-070** Rendre une phrase par ligne, choisie dans un ordre fixe. (SS23 · ÉCRAN · EX-03 · EX-56)
  Fichiers : `crm/file_suivi.py` (neuf), `crm/serializers_cadence.py`, `crm/contract_samples/relance_etape_v2.json`, `crm/tests_cockpit_file.py`.
  À faire : Première phrase qui existe : rappel promis, réponse notée, remarque du responsable, devis rouvert ou fin de validité, note du report, raison ordinaire. Champ `phrase: {code, texte}`.
  Fini quand : 100 % des lignes d'un jeu de 40 étapes de tous types ont une phrase de 90 signes au plus ; un test par rang de l'ordre ; note du report relue à la date dite. Preuve : test serveur, `apps.crm.tests_cockpit_file`.
  Attention : aucun prénom écrit en dur ; aucun mot « touche » ni « cadence » dans une phrase.
- [x] **L5S-071** Dire l'activité du client sur son devis. (SS23 · ÉCRAN · EX-15)
  Fichiers : `crm/file_suivi.py` (neuf), `crm/tests_cockpit_file.py`.
  À faire : « A rouvert son devis, 3 fois depuis hier », « devis jamais ouvert », « le devis expire dans 2 jours », « devis périmé, rouvert ». Lire `share_link_lecture_map` et `date_validite_effective` de `apps.ventes.selectors`.
  Fini quand : dates fixées à J-4 (rien), J-3 et le jour même ; trois ouvertures donnent une ligne ; « jamais ouvert » ne crée aucune étape. Preuve : test serveur, `apps.crm.tests_cockpit_file`.
- [ ] **L5S-072** Rendre le montant du devis à qui a le droit de le voir. (SS23 · ÉCRAN · EX-74)
  Fichiers : `crm/file_suivi.py` (neuf), `crm/serializers_cadence.py`, `crm/contract_samples/relance_etape_v2.json`, `crm/tests_cockpit_gardes.py`.
  À faire : Champ `devis_montant: {ttc, options}` lu en lot par `montants_devis` de `apps.ventes.selectors`, présent seulement avec le droit `ventes_voir`. S'il n'existe pas de sélecteur pour « deux options », en demander un à ventes et rendre `options: null`.
  Fini quand : le montant égale celui du devis envoyé ; rôle sans droit : champ absent ; `prix_achat` et marge introuvables dans la réponse. Preuve : test serveur, `apps.crm.tests_cockpit_gardes`.
- [x] **L5S-073** Dire ce qui manque en darija. (SS23 · ÉCRAN · EX-80)
  Fichiers : `crm/cadence_messages.py`, `crm/contract_samples/relance_etape_message.json`, `crm/tests_cad64_repli_langue.py`, `crm/golden/services_split_ast.json`.
  À faire : Quand le texte demandé en darija n'existe pas, la réponse du message porte `langue_manquante: "darija"` avec le texte français.
  Fini quand : un modèle sans darija rend le français et ce champ ; un modèle avec darija ne le porte pas. Preuve : test serveur, `apps.crm.tests_cad64_repli_langue`.
  Attention : ne jamais écrire ni traduire un texte en darija.
- [x] **L5S-202** Rendre les jours de retard de chaque ligne. (SS23 · ÉCRAN · EX-60 · EX-09 · EX-23)
  Fichiers : `crm/file_suivi.py` (neuf), `crm/serializers_cadence.py`, `crm/contract_samples/relance_etape_v2.json`, `crm/tests_alea_retard_unique.py`.
  À faire : Champ `jours_retard` : jours ouvrés, congés du responsable retirés, lus en lot par `jours_de_retard_par_etape` (`crm/controle_suivi.py`) ; 0 si l'étape n'est pas en retard.
  Fini quand : vrai pour la pastille et 0 jour n'arrivent jamais ensemble ; le plus grand nombre d'une fiche égale `retard_max_par_lead` ; pas une requête de plus par ligne. Preuve : test serveur, `apps.crm.tests_alea_retard_unique`.
  Attention : l'écran en fait la pastille « 7 j » et le vieux retard (5 jours ouvrés, D-SUIVI-8) : il ne compte jamais lui-même.

### SS24. Une file servie par pages (ÉCRAN)

Dépend de : SS22. Partie serveur du lot d'écran SE12. Trois écrans mobiles lisent la même route : rien ne change sans le paramètre. La deuxième tâche attend SS06.

- [x] **L5S-074** Servir 50 lignes à la fois, sur demande. (SS24 · ÉCRAN · EX-43)
  Fichiers : `crm/cadence_views.py`, `crm/file_suivi.py` (neuf), `scripts/liste_page1_non_paginees.txt`, `crm/contract_samples/relance_etape_v2.json`, `crm/tests_cockpit_file.py`.
  À faire : `?limite=50&curseur=<clé>` : les comptes restent ceux de la file entière. `&canal=` choisit appel, message, tâche ou e-mail avant la coupe. Sans `limite`, réponse d'aujourd'hui à l'octet près.
  Fini quand : 393 étapes : 50 rendues, huit pages, 0 doublon et 0 oubli même si une étape est traitée entre deux pages ; requêtes identiques pour 50 et 393. Preuve : test serveur, `apps.crm.tests_cockpit_file`.
- [x] **L5S-075** Rendre la fiche touchée après un geste. (SS24 · ÉCRAN · EX-43)
  Fichiers : `crm/geste_touche.py` (neuf), `crm/cadence_views.py`, `crm/contract_samples/relance_etape_v2.json`, `crm/tests_suivi_e9_prochaine_touche_nommee.py`.
  À faire : La réponse de `fait`, `sauter`, `reporter`, `annuler` et `piece-recue` porte `file: {lignes_retirees, lignes_ajoutees, comptes}` pour cette seule fiche.
  Fini quand : appliquer ce bloc à la liste d'avant donne exactement la liste relue ensuite, sur dix gestes différents. Preuve : test serveur, `apps.crm.tests_suivi_e9_prochaine_touche_nommee`.
  Dépend : lot SS06.
- [x] **L5S-076** Compter les demandes arrivées depuis la dernière lecture. (SS24 · ÉCRAN · EX-41)
  Fichiers : `crm/cadence_views.py`, `crm/file_suivi.py` (neuf), `crm/tests_cockpit_file.py`.
  À faire : `?scope=all&depuis=<instant>&compte=1` rend seulement `{nouvelles, promis_dus}`, sans aucune ligne.
  Fini quand : deux demandes créées après l'instant : 2 ; trois requêtes SQL au plus ; un instant illisible est refusé en nommant `depuis`. Preuve : test serveur, `apps.crm.tests_cockpit_file`.
- [x] **L5S-203** Donner l'ordre de la file à la fiche. (SS24 · ÉCRAN · EX-38 · accord du 27/12)
  Fichiers : `crm/file_suivi.py` (neuf), `crm/cadence_views.py`, `crm/contract_samples/relance_etape_v2.json`, `scripts/liste_page1_non_paginees.txt`, `crm/tests_cockpit_file.py`, `docs/audits/l5-crm-suivi/FRONTIERE.md`.
  À faire : `GET crm/relance-etapes/?scope=all&ordre=1` rend seulement `{count, ordre: [{lead, etape}]}` : la file entière, dans l'ordre servi à l'écran, sans nom ni numéro. Une fonction `ordre_de_la_file` dans `file_suivi.py` ; la vue ne grossit pas. Envoyer le nom à la session fiche, pour ses flèches précédent et suivant (L5F-269).
  Fini quand : l'ordre et le nombre égalent ceux de `?scope=all` ; même portée et même société ; 393 étapes : même nombre de requêtes que pour 2 ; sans `ordre`, réponse inchangée à l'octet près. Preuve : test serveur, `apps.crm.tests_cockpit_file`.

### SS25. « Il a répondu », sur toute ligne (DÉFAUT)

Dépend de : SS06, SS19. Repartir de `origin/main` : la PR 1752 a changé `repondre_attente_accord`, `repondre_plus_tard` et `repondre_rappel_convenu` ; les relire. Les réponses sont aujourd'hui limitées à certaines cadences (`REPONSES_TOUCHE`, `crm/cadence_reponses.py`) : une ligne hors plan n'a pas les quatre réponses.

- [ ] **L5S-077** Accepter les quatre réponses sur toute étape ouverte. (SS25 · DÉFAUT · EX-02)
  Fichiers : `relances/parcours_suivi.json`, `crm/parcours_suivi_outils.py`, `crm/cadence_reponses.py`, `crm/tests_suivi_e14_table_reponses.py`, `crm/tests_parcours_suivi.py`, `scripts/generer_guide_suivi.py`, `docs/meryem/Suivi_commercial_etapes_et_reponses.pdf`, `docs/meryem/source/suivi_commercial_etapes_et_reponses.html`, `docs/meryem/manifest.json`, `crm/golden/services_split_ast.json`.
  À faire : D'abord la table unique du parcours, puis le serveur, dans le même commit. Intéressé, veut être rappelé (date obligatoire), question de prix, ne veut plus : chacune est acceptée sur un appel, un message, une étape de filet, de visite et un réveil. Sur un cas sans plan, la suite est « Décider la suite » ou un rappel daté. Refaire ensuite le guide de la commerciale par `python scripts/generer_guide_suivi.py`.
  Fini quand : table « réponse × type d'étape » verte ; les relances automatiques s'arrêtent ; la réponse HTTP dit ce qui a été arrêté (`relances_arretees`) ; `apps.crm.tests_parcours_suivi` et `apps.ged.tests_guide_suivi_a_jour` verts. Preuve : test serveur, `apps.crm.tests_suivi_e14_table_reponses`.
  Attention : décision du fondateur : une seule table, jamais une liste de réponses écrite à part. C'est la seule tâche serveur qui écrit dans `relances/` : prévenir la session écran. Le guide s'imprime avec Edge, donc sur le poste.
- [ ] **L5S-078** Dire avant le clic ce que chaque réponse posera. (SS25 · DÉFAUT · EX-13)
  Fichiers : `crm/suite_touche.py`, `crm/tests_cad17_parite_promesse_effet.py`.
  À faire : Les réponses ouvertes par la tâche précédente ont leur ligne dans `suites`, calculée par la même fonction que l'effet réel.
  Fini quand : 100 % des réponses proposées ont une suite non vide ; le test de parité promesse / effet couvre ces cas neufs. Preuve : test serveur, `apps.crm.tests_cad17_parite_promesse_effet`.

### SS27. Des repères dans le contrôle (ÉCRAN)

Dépend de : SS26. Partie serveur des lots d'écran SE19 et SE21.

- [x] **L5S-079** Donner à chaque chiffre sa période d'avant ou sa cible. (SS27 · ÉCRAN · EX-64)
  Fichiers : `crm/controle_suivi.py`, `crm/controle_listes.py` (neuf), `crm/contract_samples/controle_suivi.json`, `crm/cockpit_oracle_outils.py`, `crm/tests_cockpit_controle.py`.
  À faire : Chaque pourcentage porte `cas`, `precedent` et `assez_de_cas` (faux sous 20). Étendre ce que `verdict.precedent_a_temps_pct` fait déjà.
  Fini quand : 19 cas : `assez_de_cas` faux ; 20 cas : vrai ; la période d'avant a la même longueur, jours ouvrés compris. Preuve : test serveur, `apps.crm.tests_cockpit_controle`.
- [x] **L5S-080** Signaler un compte fermé qui porte des dossiers. (SS27 · ÉCRAN · EX-73)
  Fichiers : `crm/cockpit_equipe.py`, `crm/contract_samples/cockpit_equipe.json`, `crm/tests_aprf22_cockpit_clients_en_lot.py`.
  À faire : `comptes_a_vider` : personne désactivée, ou sans connexion depuis 30 jours, avec fiches ouvertes ; nombre de fiches et d'étapes dues.
  Fini quand : désactiver un compte d'essai qui a 3 fiches montre « 3 » ; un compte sans fiche n'y est pas ; autre société : 0. Preuve : test serveur, `apps.crm.tests_aprf22_cockpit_clients_en_lot`.
  Attention : demander au propriétaire des comptes l'avertissement au moment de fermer un compte : ce n'est pas chez nous.
- [x] **L5S-081** Montrer la date d'origine et le nombre de reports dans le contrôle. (SS27 · ÉCRAN · EX-17)
  Fichiers : `crm/controle_suivi.py`, `crm/contract_samples/controle_suivi.json`, `crm/cockpit_oracle_outils.py`, `crm/tests_cockpit_controle.py`.
  À faire : `_ligne_etape` porte `nb_reports` et `prevu_au_depart` sur toutes les listes, pas seulement celle des reports.
  Fini quand : une étape reportée deux fois rend 2 et sa première date. Preuve : test serveur, `apps.crm.tests_cockpit_controle`.

### SS28. Une absence, et ce qui tombe pendant (ÉCRAN)

Dépend de : SS17, SS22. Partie serveur du lot d'écran SE21. La table des absences existe (`PeriodeAbsence`, `crm/models_cadence.py`, en lecture seule pour nous) ; aucun écran ne la remplit aujourd'hui.

- [x] **L5S-082** Montrer ce qui tombe pendant les dates. (SS28 · ÉCRAN · EX-10)
  Fichiers : `crm/cadence_absence.py`, `crm/absences_views.py` (neuf), `crm/tests_cad35_absence.py`.
  À faire : Un aperçu : rappels promis (avec leurs lignes et le remplaçant) et autres étapes, comptés à part, pour une personne et deux dates. Rien n'est écrit.
  Fini quand : dates fixées : 3 rappels promis et 12 étapes comptés à part ; un Commercial ne lit que ses propres dates. Preuve : test serveur, `apps.crm.tests_cad35_absence`.
  Dépend : la route : une ligne de `crm/urls.py`, demande acceptée (L5F-266), posée par la session fiche une fois `absences_views.py` fusionné ; la prévenir.
- [x] **L5S-083** Déclarer l'absence, avec « Reporter au retour ». (SS28 · ÉCRAN · EX-10 · EX-82)
  Fichiers : `crm/cadence_absence.py`, `crm/absences_views.py` (neuf), `crm/tests_cad35_absence.py`.
  À faire : Enregistrer la période et, si c'est demandé, reporter les étapes ordinaires au premier jour ouvré du retour, par `reporter_prochaine_touche` : un seul appel par fiche et par plan, sur la première étape touchée, avec `compter_report=False`, car cette fonction décale déjà les suivantes. Un plan qui contient un rappel promis (`est_un_rappel_promis`) n'est pas déplacé : il est rendu dans une liste à traiter à la main. Société et auteur posés par le serveur.
  Fini quand : trois essais, date fixée avant, pendant et après : 0 retard compté pendant l'absence ; sur un plan de trois étapes, l'écart entre elles est inchangé ; aucune étape ne reçoit `rappel_convenu_le`, aucun `nb_reports` ne monte ; responsable de la fiche inchangé ; date de fin avant le début : le champ `date_fin` est nommé. Preuve : test serveur, `apps.crm.tests_cad35_absence`.

### SS29. Voir la liste froide avant d'y prendre des fiches (ÉCRAN)

Partie serveur du lot d'écran SE20. La route existe et reste chez la session fiche jusqu'à S09.

- [x] **L5S-084** Rendre la liste derrière la carte. (SS29 · ÉCRAN · EX-72)
  Fichiers : `crm/liste_froide.py`, `crm/contract_samples/liste_froide.json`, `crm/tests_cockpit_file.py`.
  À faire : `etat_liste_froide` ajoute `dossiers` (30 au plus, dans l'ordre de prise) : nom, déjà appelé ou non, date du dernier signe du client. Lecture seule.
  Fini quand : la longueur totale égale les comptes de la carte ; lire deux fois ne prend rien ; prise de 1 à 30, 10 proposés, inchangée. Preuve : test serveur, `apps.crm.tests_cockpit_file`.
- [x] **L5S-085** Donner un rang juste à la prise. (SS29 · ÉCRAN · EX-72)
  Fichiers : `crm/liste_froide.py`, `crm/tests_cockpit_file.py`.
  À faire : Les fiches prises sont les premières de la liste montrée, même si une autre personne prend en même temps (verrou déjà en place dans `prendre_dossiers`).
  Fini quand : deux prises simulées : 0 fiche en double, ordre respecté. Preuve : test serveur, `apps.crm.tests_cockpit_file`.

### SS30. Les heures des étapes calculées (DÉFAUT)

Dépend de : SS08, SS17. Décidé par le fondateur le 27/12/2026 (D-SUIVI-1) : les heures du 01/11 (10 h à 14 h, 16 h à 18 h) valent aussi pour les appels d'après devis. Elles remplacent les 18 h du 21/09 (`CRENEAU_APPEL`, `backend/django_core/apps/parametres/models_relance.py`). Une heure promise au client est toujours gardée. Le réglage change donc, par la demande D17 : ce fichier n'est pas à nous.

- [x] **L5S-086** Essayer un plan complet pour chaque jour de la semaine. (SS30 · DÉFAUT · EX-07)
  Fichiers : `crm/tests_mry8_fenetres_appel.py`.
  À faire : Poser un plan de prise de contact et un suivi de devis, départ fixé chacun des sept jours, avec les heures décidées en réglage d'essai (10 h à 14 h et 16 h à 18 h).
  Fini quand : le test donne le nombre d'étapes calculées hors des heures : attendu 0 ; un rappel promis à 18 h 30 reste à 18 h 30. Preuve : test serveur, `apps.crm.tests_mry8_fenetres_appel`.
- [ ] **L5S-087** Ramener chaque étape calculée dans les heures. (SS30 · DÉFAUT · EX-07)
  Fichiers : `crm/cadence_echeances.py` (neuf), `crm/cadence_temps.py`, `crm/tests_mry8_fenetres_appel.py`.
  À faire : Corriger les chemins que le test précédent trouve hors des heures réglées, sans toucher `horaires.py` ni les réglages.
  Fini quand : 0 étape calculée hors des heures réglées sur les 14 plans. Preuve : test serveur, `apps.crm.tests_mry8_fenetres_appel`.
- [ ] **L5S-204** Faire changer l'heure des appels d'après devis. (SS30 · DÉFAUT · EX-07)
  Fichiers : `docs/audits/l5-crm-suivi/FRONTIERE.md`, `crm/tests_mry8_fenetres_appel.py`.
  À faire : Envoyer la demande D17 au propriétaire des réglages : remplacer `CRENEAU_APPEL` (18 h) et ses bornes (17 h 30 à 18 h 30) par une heure des plages du 01/11, 16 h proposé, dans le modèle de départ et dans les réglages déjà posés des sociétés restés à 18 h ; un réglage changé à la main n'est pas touché. Une fois sa PR fusionnée, l'essai de la première tâche passe des heures d'essai aux réglages livrés.
  Fini quand : avec les réglages livrés, sept départs : 0 appel d'après devis hors de 10 h à 14 h et 16 h à 18 h ; un rappel promis à 18 h 30 reste à 18 h 30. Preuve : test serveur, `apps.crm.tests_mry8_fenetres_appel`.
  Dépend : demande D17, décision D-SUIVI-1.

### SS31. Message de passage d'étape : la partie serveur (ÉCRAN)

Dépend de : SS06, SS21. Attend la demande D8 : `fiche_funnel.py` doit rendre l'étape avant et après.

- [ ] **L5S-088** Rendre le passage d'étape causé par un geste. (SS31 · ÉCRAN · EX-19)
  Fichiers : `crm/geste_touche.py` (neuf), `crm/contract_samples/relance_etape_v2.json`, `crm/tests_suivi_e14_table_reponses.py`.
  À faire : La réponse d'un geste porte `passage: {avant, apres, raison}` avec les clés de `STAGES.py` ; vide si l'étape n'a pas bougé.
  Fini quand : un test par geste qui avance la fiche ; un geste qui ne l'avance pas rend `null`. Preuve : test serveur, `apps.crm.tests_suivi_e14_table_reponses`.
  Dépend : demande D8 à la session fiche.

### SS32. Annuler partout, et l'étape choisie à la main tient (DÉFAUT)

Dépend de : SS20, SS21. Attend les demandes D9 (`fiche_funnel.py`) et D16 (devis expiré, côté ventes).

- [ ] **L5S-089** Rendre annulables les cas refusés à tort. (SS32 · DÉFAUT · EX-39 · EX-19)
  Fichiers : `crm/cadence_touche.py`, `crm/tests_rlc1_annuler_touche.py`, `crm/golden/services_split_ast.json`.
  À faire : Mise au Froid, suivi arrêté, étape de la fiche avancée : l'annulation les défait par la fonction rendue par la session fiche. Les cas qui restent refusés préviennent AVANT le geste (`annulation.motif`).
  Fini quand : mise au Froid, suivi arrêté et étape avancée s'annulent (trois tests) ; les huit autres cas rendent `possible: false` avec un motif non vide. Preuve : test serveur, `apps.crm.tests_rlc1_annuler_touche`.
  Dépend : demande D9.
- [ ] **L5S-090** Ne plus défaire l'étape choisie à la main. (SS32 · DÉFAUT · EX-22 · EX-20)
  Fichiers : `crm/cadence_plan.py`, `crm/cadence_filet.py`, `crm/tests_mry11_fin_cadence.py`, `crm/golden/services_split_ast.json`.
  À faire : Nos chemins automatiques lisent la marque posée par `fiche_funnel.py` et n'avancent ni ne reculent une fiche placée à la main, sauf signe neuf du client.
  Fini quand : recul à la main puis fin de plan, dernier réveil et devis expiré appelés à la main, date fixée : l'étape ne bouge pas ; un signe neuf la rouvre et le journal le dit. Preuve : test serveur, `apps.crm.tests_mry11_fin_cadence`.
  Dépend : demandes D9 et D16.

### SS33. Remarques, décisions, numéros à corriger, compteur du script (ÉCRAN)

Dépend de : SS06, SS22, SS23. Attend les demandes D10 et D11 : des champs et des tables que nous ne créons pas.

- [ ] **L5S-091** Laisser une remarque ou demander une décision sur une ligne. (SS33 · ÉCRAN · EX-26 · EX-77)
  Fichiers : `crm/remarques_views.py` (neuf), `crm/file_suivi.py` (neuf), `crm/tests_cockpit_gardes.py`.
  À faire : Écrire et lire remarque, réponse et demande de décision, avec « la relance attend » ou « la relance continue ». Rien ne part au client. Seule la personne concernée et son responsable les lisent.
  Fini quand : la remarque paraît dans `phrase` ; 0 message sortant créé ; autre société : 404. Preuve : test serveur, `apps.crm.tests_cockpit_gardes`.
  Dépend : demande D11, et une ligne de `crm/urls.py` (demande acceptée, L5F-266).
- [ ] **L5S-092** Montrer les demandes sans réponse après deux jours ouvrés. (SS33 · ÉCRAN · EX-77)
  Fichiers : `crm/controle_listes.py` (neuf), `crm/tests_cockpit_controle.py`.
  À faire : Liste `decisions_en_attente` du contrôle, en jours ouvrés, absences comprises.
  Fini quand : demande du vendredi : absente le lundi, présente le mercredi. Preuve : test serveur, `apps.crm.tests_cockpit_controle`.
  Dépend : demande D11.
- [ ] **L5S-093** Mettre un numéro « à corriger » sans perdre la fiche. (SS33 · ÉCRAN · EX-75)
  Fichiers : `crm/geste_touche.py` (neuf), `crm/cadence_temps.py`, `crm/tests_cad11_numero_invalide.py`.
  À faire : Marquer le numéro ; plus aucun appel n'y est posé ; la prochaine étape passe par un autre numéro, WhatsApp ou l'e-mail (`adapter_canal_au_lead`). Corriger le numéro relance la suite. « Pas sur WhatsApp » ne propose jamais Perdu.
  Fini quand : fiche ouverte, 0 nouvel appel sur ce numéro, une étape sur un autre canal ; numéro corrigé : l'appel revient. Preuve : test serveur, `apps.crm.tests_cad11_numero_invalide`.
  Dépend : demande D10.
- [ ] **L5S-094** Compter les appels notés avec le script ouvert. (SS33 · ÉCRAN · EX-30)
  Fichiers : `crm/mesure_cadence.py`, `crm/tests_cad148_questions_appel.py`.
  À faire : Un compteur par ouverture de script et par réponse venue du script, lu par période, sans nom de personne.
  Fini quand : ouvrir trois fois : 3 ; le compte par période est juste ; aucune clé ne porte un identifiant de personne (ce qui est gardé sur l'appareil, en SE17, est autre chose). Preuve : test serveur, `apps.crm.tests_cad148_questions_appel`.
  Dépend : demande D11.
- [ ] **L5S-095** Lire les questions du script dans les réglages. (SS33 · ÉCRAN · EX-29)
  Fichiers : `crm/panneau_appel.py`, `crm/tests_cad148_questions_appel.py`.
  À faire : `questions_a_poser` lit la liste réglée, cinq au plus, et garde la liste d'aujourd'hui sans réglage.
  Fini quand : changer un réglage d'essai change les questions servies ; six questions : refus avec son motif. Preuve : test serveur, `apps.crm.tests_cad148_questions_appel`.
  Dépend : demande D17 (`apps/parametres`) ; cinq questions au plus, D-SUIVI-6.

### SS34. Confier des fiches choisies, et les derniers raccords (ÉCRAN)

Dépend de : SS05, SS16, SS20. Attend S09 de la session fiche (déplacement de la route), D12, D13, D15 et D18. Décidé par le fondateur (D-SUIVI-2) : les fiches des comptes B, C et D sont confiées une fois au compte A. Ce lot construit l'outil ; il ne déplace aucune fiche réelle : le transfert est une tâche à part (section B3).

- [ ] **L5S-096** Confier seulement les fiches cochées. (SS34 · ÉCRAN · EX-11 · EX-82)
  Fichiers : `crm/delegation.py`, `crm/contract_samples/lead_deleguer.json`, `crm/tests_cad54_reattribution.py`.
  À faire : `resoudre_delegation` et `deleguer_dossiers` acceptent `lead_ids` (200 au plus). Chaque fiche change de main avec toutes ses étapes. Un identifiant hors portée est refusé en nommant le champ.
  Fini quand : 3 fiches cochées sur 10 : 3 changent, avec leurs étapes ; les 7 autres intactes ; aucun message au client sauf case cochée. Preuve : test serveur, `apps.crm.tests_cad54_reattribution`.
  Dépend : S09 de la session fiche (L5F-031) et demande D13.
- [ ] **L5S-097** Lister chaque retard ouvert par personne. (SS34 · ÉCRAN · EX-11 · EX-09)
  Fichiers : `crm/controle_listes.py` (neuf), `crm/tests_cockpit_controle.py`.
  À faire : La liste `en_retard` du contrôle porte la personne, les jours ouvrés de retard et `ancien` (5 jours ouvrés ou plus).
  Fini quand : filtre par personne : le nombre égale celui de la vue d'équipe ; 4 jours ouvrés : `ancien` faux ; 5 : vrai. Preuve : test serveur, `apps.crm.tests_cockpit_controle`.
- [ ] **L5S-098** Essayer le message du matin. (SS34 · ÉCRAN · EX-27)
  Fichiers : `crm/tests_mry17_notifications.py`.
  À faire : Appeler `notifier_relances_dues` à la main, date fixée. Le contenu « à faire, en retard, rappels promis » est demandé à la session fiche (D12) : la commande n'est pas dans notre liste.
  Fini quand : un message, ou aucun sans rien à faire ; deux appels le même jour : un seul ; jour non ouvré : aucun ; le lien ouvre la file. Preuve : test serveur, `apps.crm.tests_mry17_notifications`.
  Dépend : demande D12.
- [ ] **L5S-099** Prouver que « Ma file » et la file annoncent les mêmes retards. (SS34 · ÉCRAN · EX-28 · EX-78)
  Fichiers : `crm/tests_cockpit_gardes.py`.
  À faire : Même personne, mêmes données : comparer les relances en retard de `ma_file_commercial_items` (`crm/cadence_selectors.py`) et de la file. Essayer aussi la route de `dispatch_views.py` pour un Technicien.
  Fini quand : mêmes identifiants, même première ligne ; Technicien : vide. Preuve : test serveur, `apps.crm.tests_cockpit_gardes`.
  Dépend : demandes D15 et D18. Attention : ne rien écrire dans « Ma file ».
- [ ] **L5S-100** Retirer `_serie_jours_sans_retard`, après la session fiche. (SS34 · ÉCRAN · SS-15 · demande D4)
  Fichiers : `crm/cadence_selectors.py`, `scripts/check_retard_unique.py`.
  À faire : La façade `crm/selectors.py` cite encore ce nom. Une fois sa ligne retirée par la session fiche (L5F-072), retirer la fonction et son exception dans la garde.
  Fini quand : `python scripts/check_retard_unique.py` vert avec une exception de moins. Preuve : garde `check_retard_unique.py`.
  Dépend : après L5F-072 (demande D4, lot S22 de la session fiche). Attention : PR à part (SS-15).

## B2. File écran

### SE01. Figer la ligne du suivi dans ses quatre écrans (GEL)

Aucune ligne de produit ne change. La ligne `RelanceEtapeRow` sert dans la file du cockpit, le suivi, la frise de la fiche (`src/features/crm/workspace/sections/CadenceFrise.jsx`) et la carte de l'assistant (`src/features/ia/cartes/CarteTouche.jsx`). Ces deux derniers ne sont pas à nous : on fige la ligne avec leurs réglages, sans toucher leurs fichiers.

- [x] **L5S-101** Figer la ligne dans la file du cockpit. (SE01 · GEL · SS-02 · SS-14)
  Fichiers : `pages/RelancesDuJourWidget.file.test.jsx`.
  À faire : Avec Testing Library, une étape d'appel, une de message et une tâche : ce qui se lit, les gestes offerts, et ce qui part à l'API pour Fait, Sauter, Reporter, ouvrir WhatsApp, Annuler.
  Fini quand : chaque geste vérifie l'appel d'API et son corps exact ; retirer un bouton rend un test rouge. Preuve : test écran, `npx vitest run src/pages/crm/RelancesDuJourWidget.file.test.jsx`.
- [x] **L5S-102** Figer la ligne dans l'écran du suivi. (SE01 · GEL · SS-02 · SS-14)
  Fichiers : `pages/RelancesSuiviPage.test.jsx`.
  À faire : Mêmes trois étapes, plus une étape faite aujourd'hui (Annuler, Arrêter) et une étape future.
  Fini quand : les gestes et corps d'API sont vérifiés ; la réponse d'un geste remplace la ligne sans relire la période. Preuve : test écran, ce fichier.
- [x] **L5S-103** Figer la ligne avec les réglages de la frise et de l'assistant. (SE01 · GEL · SS-02 · SS-14)
  Fichiers : `relances/RelanceEtapeRow.test.jsx`, `relances/PanneauScriptAppel.test.jsx`.
  À faire : Lire les propriétés que `CadenceFrise.jsx` et `CarteTouche.jsx` passent, et rendre la ligne avec elles par le banc `src/test/relanceEtapeRowHarness.jsx`.
  Fini quand : deux tests nommés « frise » et « assistant » ; ils listent les propriétés lues ; en retirer une de la ligne rend le test rouge. Preuve : test écran, ce fichier.
  Attention : les propriétés de `PanneauScriptAppel` servent aussi à `workspace/IdentityRail.jsx` : les figer de la même façon dans `relances/PanneauScriptAppel.test.jsx`.
- [x] **L5S-104** Figer l'appel : composer, revenir, noter l'issue. (SE01 · GEL · SS-02 · EX-47)
  Fichiers : `relances/RelanceEtapeRow.cockpit_controle.test.jsx`.
  À faire : « Appeler » enregistre par `appelerRelanceEtape` et ouvre le panneau ; fermer sans issue n'écrit rien ; noter une issue envoie Fait.
  Fini quand : l'ordre des deux appels d'API est vérifié ; un échec du premier n'empêche pas de composer. Preuve : test écran, ce fichier.

### SE02. Figer les écrans autour de la file et leurs accroches (GEL)

Dépend de : SE01.

- [ ] **L5S-105** Écrire le relevé des accroches du suivi. (SE02 · GEL · SS-14)
  Fichiers : `relances/E2E_HOOKS.md` (neuf), `relances/e2eHooks.test.mjs` (neuf).
  À faire : Suivre le patron de `src/features/calepinage/E2E_HOOKS.md` et de son test : id, `data-testid`, clés de stockage (`taqinor.relance.brouillon.<id>`), adresses et événements lus par les tests et par `frontend/e2e/`. Nouveau fichier car : aucun relevé du suivi n'existe.
  Fini quand : le test lit le relevé et vérifie que chaque accroche existe encore dans le code ; en renommer une rend le test rouge et la nomme. Preuve : test écran, `node --test src/features/crm/relances/e2eHooks.test.mjs`.
- [x] **L5S-106** Figer combien de fois la file est relue. (SE02 · GEL · EX-43 · S-39)
  Fichiers : `pages/RelancesDuJourWidget.test.jsx`.
  À faire : Compter les appels de `getRelanceEtapesDues` après chaque geste : aujourd'hui la file entière est relue à chaque fois.
  Fini quand : le nombre actuel est écrit pour cinq gestes, avec le mot « constat ». Preuve : test écran, ce fichier.
- [x] **L5S-107** Figer le contrôle et le cockpit. (SE02 · GEL · S-39)
  Fichiers : `pages/ControleSuiviPanel.test.jsx`, `pages/CrmCockpit.test.jsx`.
  À faire : Listes, filtres, repli et dépli, phrase repliée, ordre des blocs du cockpit, et ce qui se voit quand un chargement échoue.
  Fini quand : un test par liste ; un test par panne ; les pannes muettes portent le mot « constat ». Preuve : test écran, ces deux fichiers.
- [x] **L5S-108** Figer la vue d'équipe. (SE02 · GEL · S-39)
  Fichiers : `pages/CockpitEquipePage.test.jsx`, `pages/RelancesSuiviPage.cad100.test.jsx`.
  À faire : Page `/crm/cockpit-equipe` et bloc d'équipe du suivi : ce qui se lit avec 0, 1 et 3 personnes, et les gestes « Confier ».
  Fini quand : trois tailles, deux écrans, gestes vérifiés jusqu'au corps d'API. Preuve : test écran, ces deux fichiers.
  Attention : ne pas corriger ici ce qui paraît faux.

### SE30. Jetons et coque du suivi (ÉCRAN)

Dépend de : SE02. Premier lot du nouveau dessin, à lancer dès que les deux gels sont fusionnés. Rien ne change encore à l'écran : SE12 monte la coque. À lire d'abord sur `origin/main`, comme modèles : `src/styles/chantiers/60-jetons-v2.css` (les jetons `--ch-*`, posés sous la seule classe `.chantiers-v2`, chargés par un `@import` de `src/index.css`), `src/features/installations/coque/CoqueChantiers.jsx`, `src/features/installations/coque/RailChantiers.jsx`, `src/features/installations/coque/EnteteModule.jsx`, et `enCoque` dans `src/features/installations/module.config.jsx`.

- [ ] **L5S-205** Poser les jetons du CRM sur ceux des Chantiers. (SE30 · ÉCRAN · EX-58 · EX-59 · EX-61)
  Fichiers : `src/styles/lead/jetons-crm.css` (neuf), `src/styles/lead/jetons-crm.test.mjs` (neuf), `src/index.css`.
  À faire : La racine du suivi porte deux classes : `chantiers-v2 crm-l5`. Les variables neuves `--crm-*` vivent sous `.crm-l5` seulement. Quand la valeur commune du CRM est celle des Chantiers, écrire `var(--ch-…)`, sans recopier : fond, surface, surface 2, trait à venir, textes 1 à 3, filet fort, or, vert, rouge, lien, rayons, cible, police de titre. Les autres se posent en `rgb()` depuis le fichier commun des deux sessions (`docs/audits/l5-crm-commun/jetons-maquette.css`, branche `origin/claude/loving-mclaren-fe7288`) : filet, surface 3, or de texte, haut du bouton doré, ombres, retard pâle et fort, à surveiller, WhatsApp, aujourd'hui, panneau bleu nuit. En sombre, sous `.dark .crm-l5`. Nouveau fichier car : aucune feuille de jetons du CRM n'existe.
  Fini quand : un essai compare chaque valeur claire à une copie datée du fichier commun ; 0 variable `--crm-` hors de `.crm-l5`, 0 sur `:root` ; chaque couple texte et fond de la liste à 4,5 pour 1 dans les deux thèmes ; le texte 3 sur la surface 2 est refusé ; aucun autre écran ne bouge. Preuve : `node --test src/styles/lead/jetons-crm.test.mjs src/styles/structure.test.mjs src/styles/chantiers/jetons-v2.test.mjs`.
  Attention : en sombre, `--ch-navy` devient clair et `--ch-actif` devient doré : le bleu nuit, l'actif et le panneau ont donc leur propre valeur. Pas de nom sans préfixe : `--surface` existe déjà dans `src/design/tokens.css`. Les panneaux et fenêtres posés hors de la page (`src/ui/Sheet.jsx`) portent aussi les deux classes. `src/styles/structure.test.mjs` refuse une feuille posée à la racine de `src/styles` : le nom prévu par la session fiche (L5F-162) ne passerait pas, lui proposer celui-ci ; la première des deux qui fusionne le crée, l'autre le lit.
- [x] **L5S-206** Écrire la coque : bandeau flottant, rail, pièces blanches. (SE30 · ÉCRAN · EX-31 · EX-65)
  Fichiers : `relances/coque/CoqueSuivi.jsx` (neuf), `relances/coque/BandeauSuivi.jsx` (neuf), `relances/coque/RailCrm.jsx` (neuf), `relances/coque/Piece.jsx` (neuf), `relances/coque/CoqueSuivi.test.jsx` (neuf), `src/styles/lead/suivi.css` (neuf), `src/index.css`.
  À faire : Fond papier. Bandeau de 56 px à 16 px des bords, rayon 16 : titre, date, avancement « 4 faites sur 21 », « à jour, 10 h 42 ». Rail de 76 px, rayon 20, tuiles de 64 px : Relances, Contrôle (compte en rouge), Équipe, Leads, puis « Plus » avec toutes les autres entrées du menu CRM et la sortie vers le reste de l'ERP. Les droits se lisent par `estAutoriseEntree` et par la route, comme le rail des Chantiers. Pièces blanches, rayon 22, écart 16, ombre douce, aucun cadre. Au téléphone : ni bandeau ni rail, la barre du bas de l'ERP reste. Nouveau fichier car : composants neufs.
  Fini quand : un essai par rôle : chaque entrée du menu CRM d'aujourd'hui se retrouve sur le rail ou sous « Plus », aucune de trop ; la vue courante porte `aria-current="page"` ; un seul repère `main` ; aucune couleur écrite dans `suivi.css`, seulement des variables. Preuve : test écran, `npx vitest run src/features/crm/relances/coque/CoqueSuivi.test.jsx`.
  Attention : ne pas importer la coque des Chantiers (autre module) : reprendre son patron. Un seul menu pour les deux sessions CRM : la maquette de la session fiche montre Ma file, Leads, Cockpit, Devis. La liste des tuiles vit dans une seule constante ; lui envoyer le nom du fichier et la liste, ne pas en laisser naître un second.
- [x] **L5S-207** Dessiner les signes : retard, état, personne, filtre. (SE30 · ÉCRAN · EX-58 · EX-60 · EX-61)
  Fichiers : `src/features/crm/signes/PastilleRetard.jsx` (neuf), `src/features/crm/signes/SigneEtat.jsx` (neuf), `src/features/crm/signes/RondPersonne.jsx` (neuf), `src/features/crm/signes/signes.test.jsx` (neuf), `relances/PastilleFiltre.jsx` (neuf), `src/styles/lead/suivi.css` (neuf).
  À faire : Retard : pastille « 7 j », pâle de 1 à 4, forte dès 5 jours OUVRÉS (D-SUIVI-8) ; le seuil s'écrit une fois (`SEUIL_RETARD_FORT`), et la règle des vieux retards de SE13 le lit. État : triangle rouge « à régler », anneau ambre « à surveiller », point vert « tout va bien », toujours avec le mot. Personne : rond à initiales. Filtre : 44 px, rayon 22, le compte à côté du mot, bleu nuit quand il est choisi.
  Fini quand : essais à 0 (rien), 1, 4, 5 et 12 jours ; nom lu : « 7 jours ouvrés de retard » ; le nombre vient du serveur, 0 calcul de date dans ces fichiers ; chaque signe se comprend en noir et blanc. Preuve : test écran, `npx vitest run src/features/crm/signes/signes.test.jsx`.
  Attention : la session fiche a prévu les mêmes composants au même endroit (L5F-249 à L5F-251) : mêmes noms, mêmes essais. Le premier lot fusionné les crée, l'autre les lit.

### SE31. Le bloc « Prochaine action » (ÉCRAN)

Dépend de : SE30. UN seul composant, à nous. SE12 le pose à droite de la file, SE17 y met l'issue d'un appel, et la session fiche le pose en haut de sa fiche (son lot E53) : ce lot passe tôt, elle l'attend. Il n'appelle aucune API et ne calcule rien. Ses propriétés, à ne pas changer sans la prévenir :

| Propriété | Forme | Règle |
|---|---|---|
| `titre` | texte ou élément, obligatoire | « Rappeler » et le nom, écrit par l'appelant ; le nom dans une balise `bdi` |
| `raison` | texte, facultatif | la phrase du serveur, telle quelle |
| `numero` | `{ affiche, tel, aCorriger }`, facultatif | lien d'appel au toucher, « Copier » sur ordinateur ; barré si `aCorriger` |
| `retard` | `{ jours, texte, signe }`, facultatif | jours ouvrés du serveur ; `texte` pour une heure promise ; `signe` : `regler`, `surveiller` ou rien |
| `gestePrincipal` | `{ code, libelle, icone, onClick, href, occupe, dore }`, facultatif | 52 px, doré ; `dore: false` quand un autre panneau ouvert porte le bouton doré |
| `gestesSecondaires` | liste de `{ code, libelle, onClick, href, inactif }`, six au plus | dans l'ordre reçu, sans contour, jamais dorés |
| `nePlusContacter` | oui ou non, non par défaut | oui : aucun geste d'appel ni de message |
| `surtitre`, `niveauTitre`, `refus`, `children` | facultatifs | « Prochaine action » et 2 par défaut ; `refus` : texte d'un enregistrement refusé ; `children` remplace les gestes (l'issue d'un appel) |

- [ ] **L5S-208** Écrire le composant et ses propriétés. (SE31 · ÉCRAN · EX-31 · EX-57 · EX-58 · EX-33)
  Fichiers : `relances/ProchaineAction.jsx` (neuf), `relances/ProchaineAction.test.jsx` (neuf), `src/styles/lead/suivi.css` (neuf).
  À faire : Fond bleu nuit et lumière dorée légère, dans les deux thèmes. Surtitre doré de 12 px, titre en Archivo gras, raison de 13 px, numéro en Archivo de 24 px, bouton doré de 52 px, puis les gestes secondaires sur une ou deux rangées. Il porte lui-même les deux classes de SE30 : il se pose dans n'importe quel écran. Nouveau fichier car : composant neuf.
  Fini quand : un essai par propriété absente : ni trou ni bouton mort ; un seul bouton doré, aucun si `dore` est faux ; un nom en arabe et six gestes tiennent dans 400 px et dans 358 px ; texte à 4,5 pour 1 dans les deux thèmes. Preuve : test écran, `npx vitest run src/features/crm/relances/ProchaineAction.test.jsx`.
  Attention : les Chantiers ont un composant du même nom (`src/features/installations/coque/ProchaineAction.jsx`) : lire son patron (« aucun faux bouton »), ne pas l'importer.
- [ ] **L5S-209** Lui donner ses états. (SE31 · ÉCRAN · EX-40 · EX-82 · EX-42)
  Fichiers : `relances/ProchaineAction.jsx` (neuf), `relances/ProchaineAction.test.jsx` (neuf).
  À faire : Rien de prévu, « ne plus contacter », enregistrement en cours, refus écrit avant le bouton, numéro à corriger, chargement.
  Fini quand : un essai par état ; `nePlusContacter` : 0 geste d'appel et 0 geste de message, même si l'appelant en envoie ; en chargement, la hauteur est celle du bloc plein. Preuve : test écran, ce fichier de test.
- [ ] **L5S-210** Annoncer le composant à la session fiche. (SE31 · ÉCRAN · accord du 27/12)
  Fichiers : `docs/audits/l5-crm-suivi/FRONTIERE.md`.
  À faire : Écrire et envoyer : le chemin, la table des propriétés relue contre le code fusionné, la hauteur mesurée à 1440 et à 390, et les classes à poser. Lui demander de poser ce composant au lieu du sien (`PanneauAction`, L5F-258 et L5F-259).
  Fini quand : la note porte la hauteur et chaque propriété du code ; elle est envoyée avant son lot E53. Preuve : relecture de la note.

### SE03. Retirer les prénoms et les mots internes du dépôt public (NETTOYAGE)

- [ ] **L5S-109** Remplacer les prénoms écrits dans les commentaires. (SE03 · NETTOYAGE · règle « aucun prénom en dur » · dépôt public)
  Fichiers : `pages/RelancesSuiviPage.jsx`, `relances/DelegationDialog.jsx`, `pages/PlacementAnciensLeadsCard.jsx`, `relances/appelGuidance.js`, `relances/visiteGuidance.js`.
  À faire : Écrire « la commerciale » ou « le responsable ». Aucune ligne exécutable ne change.
  Fini quand : aucun prénom d'employé dans `relances/` ni dans nos fichiers de `pages/` ; `git diff` ne montre que des commentaires. Preuve : relecture du diff.
- [ ] **L5S-110** Écrire le petit lexique du suivi. (SE03 · NETTOYAGE · EX-70)
  Fichiers : `relances/lexique.js` (neuf), `relances/parcours.test.jsx`.
  À faire : Une table « mot interne, mot affiché » : étape, en retard, fiche, sans suite, passer, sauter, reporter, confier, classer. Le choix est « fiche » partout (jamais « dossier » à l'écran).
  Fini quand : un test vérifie que `suite_phrases.json` et les libellés de `parcours.js` n'emploient aucun mot interdit (« touche », « cadence »). Preuve : test écran, `npx vitest run src/features/crm/relances/parcours.test.jsx`.
  Attention : ne pas modifier `parcours_suivi.json` dans ce lot : un mot qui y changerait refait aussi le guide et les tests serveur.

### SE04. Une seule écriture des dates et des libellés (NETTOYAGE)

Dépend de : SE02. Réunir des doublons est un lot à part, avec ses tests (S-38). La PR 1752, fusionnée, a changé quatre de ces fichiers : repartir de `origin/main`.

- [x] **L5S-111** Réunir les copies de « aujourd'hui à Casablanca ». (SE04 · NETTOYAGE · S-38 · S-16)
  Fichiers : `relances/datesSuivi.js` (neuf), `pages/RelancesDuJourWidget.jsx`, `pages/RelancesSuiviPage.jsx`, `relances/RelanceEtapeRow.jsx`, `relances/PlanifierVisiteModal.jsx`.
  À faire : `todayCasa` et `aujourdhuiCasablanca` deviennent un seul appel à `src/lib/dateLocale.js`. Figer d'abord les valeurs à 23 h 30 et 0 h 30.
  Fini quand : contrôle R ; les quatre copies ont disparu (`git grep`) ; mêmes valeurs aux deux heures. Preuve : test écran, `npx vitest run src/pages/crm src/features/crm/relances`.
- [x] **L5S-112** Réunir les copies d'affichage de l'heure et du jour. (SE04 · NETTOYAGE · S-38 · S-16)
  Fichiers : `relances/datesSuivi.js` (neuf), `pages/controleSuiviTexte.js`, `pages/PlacementAnciensLeadsCard.jsx`, `pages/RelancesSuiviPage.jsx`.
  À faire : Figer d'abord les valeurs de `heureCasa` et `jourTitre` à 23 h 30 et 0 h 30. Puis les deux copies de `heureCasa` et `jourTitre` passent par le même fichier. Le texte affiché ne change pas ici.
  Fini quand : contrôle R ; `pages/controleSuiviTexte.test.js` vert sans modification. Preuve : test écran, `npx vitest run src/pages/crm/controleSuiviTexte.test.js`.
- [x] **L5S-113** Réunir les copies des libellés de canal et de période. (SE04 · NETTOYAGE · S-38)
  Fichiers : `relances/libellesSuivi.js` (neuf), `relances/RelanceEtapeRow.jsx`, `pages/RelancesSuiviPage.jsx`, `pages/ControleSuiviPanel.jsx`, `pages/RelancesEquipePanel.jsx`.
  À faire : Une table des canaux remplace `CANAL_LABELS` de `RelanceEtapeRow.jsx` et `CANAL_LABELS_MESURE` de `RelancesSuiviPage.jsx`, qui sont identiques. Une liste 7, 14 et 30 jours remplace les deux `PERIODES` identiques du contrôle et de l'équipe.
  Fini quand : textes affichés inchangés ; `git grep` ne trouve plus ces copies dans nos fichiers. Preuve : test écran, `npx vitest run src/pages/crm src/features/crm/relances`.
  Attention : ne pas réunir les `PERIODES` de `KpiRelancesPanel.jsx` (90 jours) ni de `CockpitEquipePage.jsx` (mois, trimestre, année), qui sont d'autres listes. `CANAL_LABELS` de `stages.js` (d'où vient la demande, un autre sens) et la copie de `CadenceFrise.jsx` ne sont pas à nous. `ArreterCadenceControl` et `AnnulerArreterControl` partagent déjà `ArretCadenceChamps.jsx` ; le premier part avec l'ancienne file en SE27.

### SE05. Découper `RelanceEtapeRow.jsx` et la page du suivi (RANGEMENT)

Dépend de : SE01, SE04. Libre depuis la fusion de la PR 1752. Sur `origin/main` du 27/12/2026, le fichier fait 1 885 lignes et `RelancesSuiviPage.jsx` 1 060 : repartir de là, et relire ce que la PR y a ajouté (l'exemple de la « Prise en main »). La frise et l'assistant gardent la même ligne, avec les mêmes propriétés.

- [x] **L5S-114** Déplacer les sous-composants déjà séparés. (SE05 · RANGEMENT · S-16 · S-34 · S-53)
  Fichiers : `relances/RelanceEtapeRow.jsx`, `relances/TexteDeTouche.jsx` (neuf), `relances/brouillonTouche.js` (neuf).
  À faire : Premier temps : `TexteDeTouche`, `StatutBadge`, `lireBrouillon`, `ecrireBrouillon`, `effacerBrouillon`, `messageRefus`, `messageProchaineTouche`, sans retoucher un corps.
  Fini quand : contrôle R ; quatre intégrations de SE01 vertes ; le fichier perd au moins 250 lignes. Preuve : test écran, `npx vitest run src/features/crm/relances`.
- [x] **L5S-115** Sortir le panneau « Fait » avec sa logique d'envoi. (SE05 · RANGEMENT · S-16 · S-35 · S-36 · S-53)
  Fichiers : `relances/PanneauFait.jsx` (neuf), `relances/envoiFait.js` (neuf), `relances/RelanceEtapeRow.jsx`.
  À faire : Second temps : l'affichage dans un composant, `composerPayload` et `envoyerFait` dans un module sans affichage. L'état reste monté aussi longtemps qu'avant.
  Fini quand : corps d'API identiques (SE01) ; accroches de `E2E_HOOKS.md` toutes présentes ; aucun effet ajouté ni retiré. Preuve : test écran, mêmes fichiers.
- [x] **L5S-116** Sortir les panneaux « Reporter », « Sauter » et « Pièce reçue ». (SE05 · RANGEMENT · S-16 · S-35 · S-53)
  Fichiers : `relances/PanneauReporter.jsx` (neuf), `relances/PanneauPiece.jsx` (neuf), `relances/envoiFait.js` (neuf), `relances/RelanceEtapeRow.jsx`, `scripts/check_choices_declares.py`.
  À faire : Un composant par panneau ; `confirmerReporter`, `confirmerSauter` et `confirmerPiece` vont dans `envoiFait.js`.
  Fini quand : mêmes preuves ; `RelanceEtapeRow.jsx` sous 700 lignes ; `scripts/check_choices_declares.py` vert, ses clés suivies dans la même PR. Preuve : test écran, mêmes fichiers.
- [x] **L5S-117** Sortir la mesure et les gestes de la page du suivi. (SE05 · RANGEMENT · S-16 · S-35 · S-53)
  Fichiers : `pages/RelancesSuiviPage.jsx`, `relances/MesureCadence.jsx` (neuf), `relances/AnnulerArreter.jsx` (neuf).
  À faire : `MesureCadencePanel`, `MesureParSegment`, `estAnnulable` et `AnnulerArreterControl` sortent tels quels.
  Fini quand : contrôle R ; la page passe sous 700 lignes ; tests de SE01 verts. Preuve : test écran, `npx vitest run src/pages/crm/RelancesSuiviPage.test.jsx`.

### SE06. Découper le panneau d'appel et le contrôle (RANGEMENT)

Dépend de : SE02. La PR 1752 a changé quelques lignes de `ControleSuiviPanel.jsx` : repartir de `origin/main`.

- [x] **L5S-118** Séparer le panneau d'appel en trois composants. (SE06 · RANGEMENT · S-16 · S-35 · S-53)
  Fichiers : `relances/PanneauScriptAppel.jsx`, `relances/QuestionsAppel.jsx` (neuf), `relances/IssuesAppel.jsx` (neuf).
  À faire : La phrase et le script restent, les questions et les issues sortent. Les propriétés du panneau ne changent pas : la fiche l'utilise.
  Fini quand : contrôle R ; `PanneauScriptAppel.test.jsx` et `appelGuidance.test.mjs` verts sans modification. Preuve : test écran, `npx vitest run src/features/crm/relances/PanneauScriptAppel.test.jsx`.
- [x] **L5S-119** Séparer le contrôle en bandeau, listes et détail. (SE06 · RANGEMENT · S-16 · S-35 · S-53)
  Fichiers : `pages/ControleSuiviPanel.jsx`, `relances/controle/BandeauControle.jsx` (neuf), `relances/controle/ListesControle.jsx` (neuf), `relances/controle/DetailControle.jsx` (neuf).
  À faire : Déplacer d'abord les composants déjà séparés (`Bandeau`, `Exceptions`, `BlocException`, `LigneException`, `DetailParEtape`, `PremierContactEtResultats`), puis réduire la page à l'assemblage.
  Fini quand : contrôle R ; `ControleSuiviPanel.test.jsx` vert sans modification ; aucun fichier au-dessus de 400 lignes. Preuve : test écran, `npx vitest run src/pages/crm/ControleSuiviPanel.test.jsx`.

### SE07. Mettre la logique de la file dans un hook (RANGEMENT)

Dépend de : SE02. La PR 1752 a changé quatre endroits de `RelancesDuJourWidget.jsx` : repartir de `origin/main`.

- [x] **L5S-120** Sortir la logique de la file du cockpit. (SE07 · RANGEMENT · S-16 · S-35 · S-53)
  Fichiers : `relances/useFileSuivi.js` (neuf), `pages/RelancesDuJourWidget.jsx`.
  À faire : `charger`, `traiter`, `annulerTouche` et `arreterCadenceLead` deviennent `useFileSuivi()`. Aucun changement de comportement, le délai d'une seconde compris.
  Fini quand : contrôle R ; les cinq suites `RelancesDuJourWidget*.test.jsx` vertes sans modification. Preuve : test écran, `npx vitest run src/pages/crm`.

### SE08. Retirer le code mort de l'écran (NETTOYAGE)

Dépend de : SE05. Lot à part (SS-15). `git grep` du nom avant chaque retrait, sortie collée dans la PR.

- [x] **L5S-121** Retirer les propriétés et arguments jamais lus. (SE08 · NETTOYAGE · SS-15)
  Fichiers : `pages/CockpitEquipePage.jsx`, `relances/fusionSuivi.js`, `pages/RelancesSuiviPage.jsx`.
  À faire : La propriété `equipeId` de `NomMembre` et le second argument de `estEnRetard`.
  Fini quand : les suites de ces deux fichiers sont vertes sans modification ; rien ne change à l'écran. Preuve : test écran, `npx vitest run src/pages/crm/CockpitEquipePage.test.jsx src/pages/crm/RelancesSuiviPage.test.jsx`.
  Attention : ne pas retirer la liste « Type de visite » de `PlanifierVisiteModal.jsx` : elle règle la durée proposée (60, 90 ou 120 minutes), deux tests le prouvent.
- [x] **L5S-122** Trancher les exports lus par des tests seulement. (SE08 · NETTOYAGE · SS-15)
  Fichiers : `pages/controleSuiviTexte.js`, `pages/controleSuiviTexte.test.js`, `relances/appelGuidance.js`, `relances/appelGuidance.test.mjs`.
  À faire : Retirer `typeDeLaTable`, `familleType`, `typeEstTache` et `BUDGET_APPEL_1` : seuls les tests les lisent. Les tests lisent `PARCOURS` et `ORDRE_APPEL_1.length`.
  Fini quand : ces quatre noms sont absents de `git grep` ; suites vertes, aucune valeur attendue changée. Preuve : test écran, `npx vitest run src/features/crm/relances src/pages/crm`.
  Attention : garder quatre noms : `gestes` (`parcours.js`, SE13 le lit), `codesConnus` (`suite.js`, preuve que chaque code a sa phrase), `ISSUES_APPEL` et `texteAccroche` (lus dans `appelGuidance.js` lui-même).
- [x] **L5S-123** Retirer l'ancien chemin de la fenêtre de message. (SE08 · NETTOYAGE · SS-15 · S-28)
  Fichiers : `pages/ToucheMessageDialog.jsx`, `pages/ToucheMessageDialog.mry14.test.jsx`, `relances/ToucheMessageDialog.test.jsx`.
  À faire : Le fichier de `pages/` ne fait que ré-exporter celui de `relances/`. Déplacer ses tests dans la suite existante, corriger les imports, puis le retirer.
  Fini quand : aucun import de `pages/crm/ToucheMessageDialog` ne reste ; tous les cas de test déplacés passent. Preuve : test écran, `npx vitest run src/features/crm/relances/ToucheMessageDialog.test.jsx`.

### SE09. Un geste ne relit plus toute la file (DÉFAUT)

Dépend de : SE07. Défaut prouvé : après chaque geste, la file entière est redemandée au bout d'une seconde. L'écran du suivi sait déjà ne relire qu'une fiche (`relances/fusionSuivi.js`) : reprendre sa règle. Ce lot n'attend pas SS24.

- [ ] **L5S-124** Fusionner la réponse d'un geste dans la file du cockpit. (SE09 · DÉFAUT · EX-43 · SS-12)
  Fichiers : `pages/RelancesDuJourWidget.jsx`, `relances/fusionSuivi.js`, `pages/RelancesDuJourWidget.file.test.jsx`.
  À faire : Après Fait, Sauter, Reporter et Annuler : remplacer la ligne, relire la seule fiche (`?lead=`), recalculer les comptes. Garder l'état « traitée » de la ligne.
  Fini quand : 0 appel de `getRelanceEtapesDues` pour la file entière après chacun des quatre gestes ; la liste obtenue égale celle d'une relecture complète. Preuve : test écran, ce fichier de test.
- [ ] **L5S-125** Faire de même pour les effets sans issue. (SE09 · DÉFAUT · EX-43 · SS-12)
  Fichiers : `pages/RelancesDuJourWidget.jsx`, `pages/RelancesDuJourWidget.suivi_blocage.test.jsx`.
  À faire : Message ouvert, langue changée, fiche corrigée, visite changée : même fusion d'une seule fiche.
  Fini quand : 0 relecture entière sur ces quatre événements ; le curseur et le défilement ne bougent pas. Preuve : test écran, ce fichier de test.
  Attention : le bouton « Réessayer » et le changement de filtre relisent toujours tout.

### SE10. Une panne se dit et se relance (DÉFAUT)

Dépend de : SE02. Défaut prouvé : la file, la vue d'équipe et les chiffres disent « Indisponible » sans rien proposer ; la chaîne commerciale disparaît.

- [x] **L5S-126** Offrir « Réessayer » sur un premier chargement raté. (SE10 · DÉFAUT · EX-41 · SS-12)
  Fichiers : `pages/RelancesDuJourWidget.jsx`, `pages/RelancesSuiviPage.jsx`, `pages/CockpitEquipePage.jsx`, `pages/KpiRelancesPanel.jsx`, `pages/CrmCockpit.jsx`, `pages/ListeFroideCard.jsx`.
  À faire : Un même bloc : ce qui n'a pas chargé, et « Réessayer ». `ChaineCommercialePanel` ne rend plus `null` sur une erreur.
  Fini quand : un test par écran : panne, bloc visible, clic, contenu affiché. Preuve : test écran, `npx vitest run src/pages/crm`.
- [x] **L5S-127** Garder l'ancienne liste avec son heure. (SE10 · DÉFAUT · EX-41 · SS-12)
  Fichiers : `pages/RelancesDuJourWidget.jsx`, `pages/RelancesSuiviPage.jsx`, `pages/RelancesDuJourWidget.test.jsx`.
  À faire : Une relecture ratée garde les lignes et montre « à jour à 10 h 42 » avec « Réessayer ».
  Fini quand : après une panne simulée, le nombre de lignes est inchangé et l'heure affichée est celle de la dernière réussite. Preuve : test écran, ce fichier de test.
- [x] **L5S-128** Compter les attentes échues dans la phrase du contrôle. (SE10 · DÉFAUT · EX-53)
  Fichiers : `pages/controleSuiviTexte.js`, `pages/controleSuiviTexte.test.js`.
  À faire : `phraseExceptions` ignore `standby_echus` : l'ajouter, et écrire « contrôle indisponible » si la réponse manque.
  Fini quand : la somme de la phrase égale celle des sections sur un jeu où chaque section est non vide. Preuve : test écran, `npx vitest run src/pages/crm/controleSuiviTexte.test.js`.

### SE11. Rien ne se perd, rien ne ment sur la date (DÉFAUT)

Dépend de : SE05. Libre depuis la fusion de la PR 1752, qui a changé `RelanceEtapeRow.jsx` et `RelancesSuiviPage.jsx` : repartir de `origin/main`, après SE05.

- [x] **L5S-129** Garder la réponse et la date quand le panneau « Fait » se ferme. (SE11 · DÉFAUT · EX-51 · SYNTHESE § 5.5)
  Fichiers : `relances/RelanceEtapeRow.jsx`, `relances/brouillonTouche.js` (neuf), `relances/RelanceEtapeRow.test.jsx`.
  À faire : Le brouillon ne garde aujourd'hui que la note. Y ajouter réponse, motif et date de rappel, par `src/lib/safeStorage.js`.
  Fini quand : choisir une réponse et une date, fermer, rouvrir : tout est là ; après l'envoi accepté, le brouillon est vide. Preuve : test écran, ce fichier de test.
- [ ] **L5S-130** Faire suivre le jour à minuit et au retour sur l'onglet. (SE11 · DÉFAUT · SYNTHESE § 5.5)
  Fichiers : `pages/RelancesSuiviPage.jsx`, `relances/datesSuivi.js` (neuf), `pages/RelancesSuiviPage.test.jsx`.
  À faire : `today` est figé à l'ouverture. Le relire au retour sur l'onglet et après minuit, puis relire la liste.
  Fini quand : avec une horloge simulée, passer minuit change l'onglet « Aujourd'hui » sans recharger la page. Preuve : test écran, ce fichier de test.
- [x] **L5S-131** Écrire l'année quand elle n'est pas l'année en cours. (SE11 · DÉFAUT · SYNTHESE § 5.5)
  Fichiers : `relances/datesSuivi.js` (neuf), `pages/RelancesSuiviPage.jsx`, `pages/RelancesSuiviPage.test.jsx`.
  À faire : Titres de jour et dates d'origine : « lundi 28 décembre 2026 » si l'année diffère de celle du jour.
  Fini quand : début janvier simulé : une étape de décembre montre son année ; une étape de janvier non. Preuve : test écran, ce fichier de test.
- [x] **L5S-132** Recharger la ligne quand la langue du message change. (SE11 · DÉFAUT · SYNTHESE § 5.5)
  Fichiers : `pages/RelancesSuiviPage.jsx`, `pages/RelancesSuiviPage.test.jsx`.
  À faire : Brancher `onLangueEnregistree` sur `rafraichirLead`, comme la file du cockpit le fait déjà.
  Fini quand : changer la langue change la pastille de langue de la ligne, sans relire la période. Preuve : test écran, ce fichier de test.
- [x] **L5S-133** Écrire chaque refus sous son champ. (SE11 · DÉFAUT · EX-82)
  Fichiers : `relances/refusGeste.js`, `relances/DelegationDialog.jsx`, `relances/RelanceEtapeRow.refus_geste.test.jsx`.
  À faire : Un refus de « Fait », « Reporter » et « Confier » se place sous le champ nommé par le serveur, avec le nom du champ. La saisie reste.
  Fini quand : un test par refus : texte sous le champ, `aria-describedby` posé, saisie intacte, aucun message général seul. Preuve : test écran, ce fichier de test.

### SE12. La coque et la file en une seule pièce (ÉCRAN)

Dépend de : SE07, SE09, SE10, SE30, SE31, SS01, SS22, SS26. Premier lot visible. Un seul composant de file sert `/crm/cockpit` (premier bloc) et l'onglet « Aujourd'hui » de `/crm/relances` : la même file, le même ordre. Si SS24 n'est pas fusionné, l'écran découpe lui-même par 50. **Deux dispositions.** Large, dès 1280 px : la file à gauche, en une seule pièce blanche ; à droite, 400 px (430 dès 1600) avec « Prochaine action », puis la pièce Contrôle, puis la pièce Équipe. Étroite (sous 1280 px, au téléphone, ou fiche ouverte à côté) : contrôle et équipe en une ligne chacun au-dessus de la file, et la ligne marquée devient la carte bleu nuit.

- [ ] **L5S-211** Monter la coque sur les trois écrans du suivi. (SE12 · ÉCRAN · EX-31 · EX-65)
  Fichiers : `src/features/crm/module.config.jsx`, `src/features/crm/module.config.test.jsx`, `pages/CrmCockpit.jsx`, `pages/RelancesSuiviPage.jsx`, `pages/CockpitEquipePage.jsx`.
  À faire : `/crm/cockpit`, `/crm/relances` et `/crm/cockpit-equipe` passent dans `CoqueSuivi`, avec `plein: 'bureau'` sur ces trois routes : pleine fenêtre sur ordinateur, cadre de l'ERP au téléphone. Chemins, droits et entrées de menu inchangés. Les vieux blocs gardent leur contenu, posés en pièces blanches.
  Fini quand : un essai par route : la coque est là, une seule fois ; un rôle sans droit va toujours sur « Accès refusé » ; F5 et Retour rendent le même écran ; 0 défilement de côté de 1280 à 1920 px ; les routes des leads n'ont pas changé d'une ligne. Preuve : test écran, `npx vitest run src/features/crm/module.config.test.jsx src/pages/crm`, puis ERP d'essai (contrôle E).
  Attention : `module.config.jsx` est commun : nos trois lignes seulement, un commit à part, prévenir la session fiche. En pleine fenêtre, l'en-tête de l'ERP disparaît : dire dans la PR par où l'on atteint la cloche, la recherche et le compte.
- [ ] **L5S-134** Poser la file à gauche, et les trois blocs à droite. (SE12 · ÉCRAN · EX-31 · EX-65)
  Fichiers : `relances/FileSuivi.jsx` (neuf), `relances/ColonneSuivi.jsx` (neuf), `pages/CrmCockpit.jsx`, `pages/RelancesSuiviPage.jsx`, `src/styles/lead/suivi.css` (neuf).
  À faire : La file est une seule pièce qui défile dans son cadre, avec un pied et un fondu au bas. À droite, « Prochaine action » suit la ligne marquée ; les pièces Contrôle et Équipe ont leur place, SE19 et SE21 les remplissent ; la dernière descend jusqu'au bas de la file. Sous 1280 px : la disposition étroite. Les autres blocs du cockpit suivent plus bas, en pièces blanches.
  Fini quand : première ligne entière sous 320 px en 1440 × 900 et à 1279 px de large, sous 420 px en 390 × 844, contrôle en alerte compris ; passer de 1279 à 1280 px garde la ligne marquée et la saisie ; mesuré dans la page. Preuve : ERP d'essai (contrôle E), et `npx vitest run src/pages/crm/CrmCockpit.test.jsx`.
  Attention : ne retirer aucun bloc : chacun descend, et la PR dit où il est.
- [ ] **L5S-135** Montrer les groupes, la phrase de l'ordre et les pastilles de filtre. (SE12 · ÉCRAN · EX-01 · EX-04 · EX-08 · EX-60 · EX-76)
  Fichiers : `relances/FileSuivi.jsx` (neuf), `relances/GroupeSuivi.jsx` (neuf), `relances/PastilleFiltre.jsx` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : Titres et comptes viennent du serveur (`file.groupes`, `file.canaux`, `file.ordre_phrase`). « En retard · 4 » se replie. Un groupe vide ne paraît pas. Le premier groupe dit qu'il dépend de ce qu'on note. Filtres en haut de la file : Tout, Appels, Messages, Tâches, E-mails, chacun avec son compte. Nouveau fichier car : le composant est neuf.
  Fini quand : un jeu par groupe ; replier garde le compte ; la somme des pastilles égale « Tout » ; au téléphone, la pastille choisie est toujours visible ; ordre identique après une relecture. Preuve : test écran, `npx vitest run src/features/crm/relances/FileSuivi.test.jsx`.
  Attention : aucun tri écrit dans l'écran.
- [ ] **L5S-136** Ne dessiner que 50 lignes à l'ouverture. (SE12 · ÉCRAN · EX-43)
  Fichiers : `relances/useFileSuivi.js` (neuf), `relances/FileSuivi.jsx` (neuf), `relances/suiviApi.js` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : « Voir les 50 suivantes » en bas. Les comptes restent ceux de la file entière. Les appels neufs vivent dans `suiviApi.js`, car `src/api/crmApi.js` n'est pas à nous.
  Fini quand : 393 étapes : 50 lignes dans la page, puis 100 ; première ligne en moins de 1,5 s sur l'ERP d'essai, médiane de trois mesures collée dans la PR. Preuve : test écran, puis ERP d'essai.
- [ ] **L5S-137** Annoncer sans rien déplacer. (SE12 · ÉCRAN · EX-41 · EX-76)
  Fichiers : `relances/BandeauNouveautes.jsx` (neuf), `relances/useFileSuivi.js` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : Au retour sur l'onglet : « 2 nouvelles demandes ». À l'heure promise : « 1 rappel promis est dû ». Un clic fait entrer les lignes à leur place. Le message prend la place de la phrase d'ordre, à la même hauteur : rien ne descend.
  Fini quand : événement de retour déclenché dans l'essai : message présent, position des lignes identique au pixel ; clic : elles entrent. Preuve : test écran, ce fichier de test.
  Dépend : lot SS24 pour le compte des demandes ; sans lui, seul le rappel promis est annoncé.

### SE13. La ligne neuve (ÉCRAN)

Dépend de : SE12, SS23. La ligne neuve ne sert que la file. La frise de la fiche et l'assistant gardent `RelanceEtapeRow` : ne pas la modifier ici. Tant que SE14 n'est pas fusionné, un geste ouvre sous la ligne neuve les panneaux actuels de `RelanceEtapeRow` : aucun geste ne se perd entre deux lots.

- [ ] **L5S-138** Dessiner la ligne : nom, heure promise ou retard, une phrase, les gestes. (SE13 · ÉCRAN · EX-03 · EX-16 · EX-56 · EX-60 · EX-61 · EX-62)
  Fichiers : `relances/LigneSuivi.jsx` (neuf), `relances/FileSuivi.jsx` (neuf), `src/styles/lead/suivi.css` (neuf), `relances/LigneSuivi.test.jsx` (neuf).
  À faire : Nom en 14 px gras, phrase du serveur en 13 px. À droite du nom : l'heure promise, ou la pastille « 7 j » (`jours_retard`, SS23), jamais deux signaux rouges. Un trait fin entre les lignes, aucun cadre. 60 px ; une phrase longue passe sur deux lignes et se lit en entier. Le rond d'initiales paraît si la file fait 1000 px ou plus. Nouveau fichier car : composant neuf.
  Fini quand : 64 px au plus à 1280, 1366, 1440 et 1920 ; sept lignes entières à l'ouverture en 1440 × 900, huit une fois la file en haut ; nom de 40 lettres et heure promise jamais coupés ; 3 couleurs de texte et 2 fonds au plus, pastille de retard à part. Preuve : test écran, puis ERP d'essai (contrôle E).
- [ ] **L5S-139** Offrir quatre gestes, sans contour, selon le canal. (SE13 · ÉCRAN · EX-57 · EX-09 · EX-02 · EX-12)
  Fichiers : `relances/gestesLigne.js` (neuf), `relances/LigneSuivi.jsx` (neuf), `relances/MenuPlus.jsx` (neuf), `relances/LigneSuivi.test.jsx` (neuf), `relances/parcours_suivi.json`, `docs/meryem/Suivi_commercial_etapes_et_reponses.pdf`, `docs/meryem/source/suivi_commercial_etapes_et_reponses.html`, `docs/meryem/manifest.json`.
  À faire : Quatre gestes (D-SUIVI-7). Appel : Appeler, Pas joint, Il a répondu, Reporter. Message : WhatsApp (fond vert pâle), Envoyé sans réponse (écrit « Sans réponse »), Il a répondu, Reporter. Tâche : son propre premier geste. Sous « ⋯ » : Passer, Noter, Confier, puis un filet, Classer et Arrêter. Dessin : le premier geste sur un fond papier de 40 px, les autres en texte seul, chacun dans sa colonne. À 5 jours ouvrés de retard (`SEUIL_RETARD_FORT`), Confier et Classer passent sur la ligne ; Appeler ou WhatsApp et Reporter restent visibles ; les deux gestes remplacés passent en tête du menu, et après Appeler ou WhatsApp l'annonce dit « sous Plus ». Les codes et les libellés viennent de `parcours.js` ; `gestesLigne.js` choisit seulement lesquels montrer, et dans quel ordre.
  Fini quand : un test « canal × ancienneté » donne la liste exacte des gestes ; aucune étiquette écrite dans `gestesLigne.js` ; le libellé entier reste le nom lu quand un mot court est affiché ; aucun geste visible au survol seulement ; colonnes alignées d'une ligne à l'autre. Preuve : test écran, puis ERP d'essai.
  Attention : « Classer » demande toujours sa raison et « Confier » à qui. Confier, Classer, Noter et Arrêter manquent dans `gestes` de la table unique : les y ajouter avec leur effet, puis refaire le guide par `python scripts/generer_guide_suivi.py` sur le poste (Edge) ; `apps.crm.tests_parcours_suivi` et `apps.ged.tests_guide_suivi_a_jour` verts. Ne pas toucher aux `etapes` de la table : c'est SS25.
- [ ] **L5S-212** Marquer une ligne : fond papier, ou carte bleu nuit. (SE13 · ÉCRAN · EX-36 · EX-56 · EX-58)
  Fichiers : `relances/LigneSuivi.jsx` (neuf), `relances/FileSuivi.jsx` (neuf), `src/styles/lead/suivi.css` (neuf), `relances/LigneSuivi.test.jsx` (neuf).
  À faire : Disposition large : la ligne marquée a un fond papier, son premier geste est blanc, et le seul bouton doré est dans « Prochaine action ». Disposition étroite : la ligne marquée devient la carte bleu nuit, à sa place dans la file, et porte le bouton doré. Le doré s'éteint quand un panneau ouvert a le sien.
  Fini quand : essai aux deux dispositions, avec et sans panneau ouvert : jamais deux boutons dorés, aucun pendant un appel ; la ligne marquée ne change ni de place ni de hauteur ; `aria-current` posé. Preuve : test écran, puis ERP d'essai (contrôle E).
- [ ] **L5S-140** Déplier la ligne en cours. (SE13 · ÉCRAN · EX-03 · EX-17 · EX-33 · EX-74)
  Fichiers : `relances/LigneDepliee.jsx` (neuf), `relances/LigneSuivi.test.jsx` (neuf).
  À faire : Clic sur la phrase : le numéro en lien `tel:` (`telHref`) avec « Copier » sur ordinateur, le montant TTC du devis si servi, « Reporté 2 fois, prévu au départ le 12 », l'étape de la fiche, les autres raisons.
  Fini quand : numéro lisible groupé par deux ; copier met le bon numéro ; montant absent si le serveur ne l'envoie pas ; aucun texte lu au survol seulement. Preuve : test écran, puis ERP d'essai.
- [x] **L5S-141** Séparer les lignes et isoler l'arabe. (SE13 · ÉCRAN · EX-66 · EX-67)
  Fichiers : `src/styles/lead/suivi.css` (neuf), `relances/LigneSuivi.jsx` (neuf), `src/styles/lead/jetons-crm.test.mjs` (neuf).
  À faire : Trait entre les lignes au seuil Lc 15 dans les deux thèmes. Nom dans une balise `bdi`, numéro et date de gauche à droite.
  Fini quand : calcul du contraste du trait dans l'essai, clair et sombre ; un nom en arabe suivi d'un numéro et d'une date garde l'ordre (capture). Preuve : `node --test src/styles/lead/jetons-crm.test.mjs`, puis ERP d'essai.
  Attention : la maquette pâlit le trait en sombre dans ses dernières retouches : si 15 n'est plus atteint, le seuil l'emporte, et la PR le dit.

### SE14. Noter en un geste (ÉCRAN)

Dépend de : SE05, SE13, SS21. Décidé par le fondateur (D-SUIVI-4) : « Sans réponse » se note en un seul geste, actif seulement après l'ouverture du message depuis l'ERP, avec « Annuler » pendant 24 h. La règle « on ne coche pas un geste non fait » reste.

- [ ] **L5S-142** « Pas joint » depuis la ligne, puis WhatsApp prêt. (SE14 · ÉCRAN · EX-34 · EX-13)
  Fichiers : `relances/LigneSuivi.jsx` (neuf), `relances/envoiFait.js` (neuf), `relances/LigneSuivi.test.jsx` (neuf).
  À faire : Un clic note l'issue ; la ligne propose « Écrire sur WhatsApp ». Le texte de la suite est lisible sur le bouton ou juste dessous, avant le clic.
  Fini quand : deux gestes jusqu'au message ouvert ; rien ne part tout seul ; corps d'API identique à celui d'aujourd'hui. Preuve : test écran, puis ERP d'essai.
- [ ] **L5S-143** « Sans réponse » en un toucher. (SE14 · ÉCRAN · EX-32)
  Fichiers : `relances/LigneSuivi.jsx` (neuf), `relances/LigneSuivi.test.jsx` (neuf).
  À faire : Sans « Confirmer » si `message_ouvert_le` est rempli. Sinon, « Pas ouvert » (nom lu : « Pas encore ouvert ») ouvre la case « parti de mon téléphone ».
  Fini quand : un clic, un appel d'API ; sans ouverture, la case est exigée comme aujourd'hui. Preuve : test écran, ce fichier de test.
- [ ] **L5S-144** « Il a répondu » : quatre réponses. (SE14 · ÉCRAN · EX-02 · EX-13)
  Fichiers : `relances/PanneauReponse.jsx` (neuf), `relances/LigneSuivi.test.jsx` (neuf).
  À faire : Intéressé, veut être rappelé, question de prix, ne veut plus. Codes, libellés et avertissements viennent de `parcours.js` (`reponsesDeLEtape`) ; l'écran choisit seulement lesquels montrer. Chaque réponse dit ce qu'elle va poser (`suites`). « Ne veut plus » mène aussi à Perdu avec son motif. L'écran dit que les relances s'arrêtent.
  Fini quand : deux gestes ; l'avertissement et la confirmation de « Ne plus me contacter » restent affichés ; aucune réponse écrite dans l'écran ; 100 % des réponses ont leur suite écrite ; aucune réponse envoyée sans sa date quand elle est exigée. Preuve : test écran, puis ERP d'essai.
  Dépend : lot SS25 pour les lignes hors plan.
- [ ] **L5S-145** Marquer la ligne suivante, replier celle qui est faite. (SE14 · ÉCRAN · EX-36 · EX-68 · EX-14)
  Fichiers : `relances/FileSuivi.jsx` (neuf), `relances/FileSuivi.test.jsx` (neuf), `src/styles/lead/suivi.css` (neuf).
  À faire : La ligne part après l'accord du serveur, en 0,2 s, seulement après un clic ou un toucher. La suivante est marquée et reçoit le clavier ; « Prochaine action » montre aussitôt cette fiche. L'étape fermée est nommée dans l'annonce.
  Fini quand : avec « moins d'animations », rien ne bouge ; après un geste au clavier, aucun repli ; la frappe suivante n'attend pas. Preuve : test écran, puis ERP d'essai.

### SE15. Annuler, et ne rien perdre en route (ÉCRAN)

Dépend de : SE14.

- [ ] **L5S-146** Un bandeau « Annuler » qui reste. (SE15 · ÉCRAN · EX-39)
  Fichiers : `relances/BandeauAnnuler.jsx` (neuf), `relances/useFileSuivi.js` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : Message flottant bleu nuit, au bas de la file, au centre, 16 px au-dessus du pied. Il ne prend jamais le clavier et ne part pas seul. Après un « Annuler », il propose le geste d'avant. La fermeture est un bouton séparé, à 8 px au moins d'« Annuler ».
  Fini quand : cinq gestes puis cinq annulations dans l'ordre inverse ; la ligne annulée reprend sa place ; le bandeau ne couvre pas la ligne marquée. Preuve : test écran, puis ERP d'essai.
- [ ] **L5S-147** « Fait aujourd'hui », avec « Annuler » par ligne. (SE15 · ÉCRAN · EX-39)
  Fichiers : `relances/FaitAujourdhui.jsx` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : La liste survit à un rechargement : elle vient du serveur (étapes traitées du jour). Le champ `annulation` dit si le geste se défait, sinon pourquoi.
  Fini quand : recharger la page puis annuler marche ; un geste non annulable montre sa raison, sans bouton. Preuve : test écran, puis ERP d'essai.
- [ ] **L5S-148** Écrire l'échec sur la ligne. (SE15 · ÉCRAN · EX-40)
  Fichiers : `relances/useFileSuivi.js` (neuf), `relances/LigneSuivi.jsx` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : Réseau coupé : « non enregistré » et « Réessayer ». Après 20 s sans réponse : « peut-être enregistré », puis relire la fiche avant de renvoyer. Pas de « Réessayer » pendant cette vérification.
  Fini quand : trois lignes en échec disent chacune leur état ; un geste reçu par le serveur mais sans réponse n'est pas renvoyé. Preuve : test écran, ce fichier de test.
- [ ] **L5S-149** « Passer » et « Noter » sans rien fermer. (SE15 · ÉCRAN · EX-37 · EX-12)
  Fichiers : `relances/MenuPlus.jsx` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : « Passer » va à la ligne suivante sans appel d'API ; un appel déjà composé reste dû. « Noter » écrit une note libre par la route existante du journal, et ne compte pas comme une étape faite.
  Fini quand : « Passer » : 0 appel d'API ; « Noter » : la ligne reste, le compte « faites » ne bouge pas. Preuve : test écran, ce fichier de test.

### SE16. Reporter en deux gestes (ÉCRAN)

Dépend de : SE05, SE13, SE14, SS17.

- [ ] **L5S-150** Des boutons datés. (SE16 · ÉCRAN · EX-35)
  Fichiers : `relances/ReporterRapide.jsx` (neuf), `relances/datesSuivi.js` (neuf), `relances/ReporterRapide.test.jsx` (neuf).
  À faire : Dans l'ordre : le jour, l'heure, la note, la suite ; une seule phrase d'aide, au pied. Jours : « demain », « lundi 4 », « dans une semaine », « date précise ». Jamais un jour non travaillé : lire `file.jours_ouvres` (SS22), jamais `src/lib/feriesMaroc.js`, qui ne connaît ni les heures réglées ni les congés de la société, jamais deux boutons pour la même date. Heure prise dans les heures d'appel. Nouveau fichier car : composant neuf.
  Fini quand : deux gestes ; un vendredi, une veille de férié et un lundi donnent les bonnes dates, une seule fois chacune. Preuve : test écran, `npx vitest run src/features/crm/relances/ReporterRapide.test.jsx`.
- [ ] **L5S-151** Le même choix par les deux chemins. (SE16 · ÉCRAN · EX-35)
  Fichiers : `relances/PanneauReporter.jsx` (neuf), `relances/PanneauReponse.jsx` (neuf), `relances/ReporterRapide.test.jsx` (neuf).
  À faire : « Reporter » et « veut être rappelé » montrent le même composant. « Mettre en veille » reste offert, avec sa différence dite en clair.
  Fini quand : les deux chemins envoient la même date et la même heure ; le geste « veille » existe toujours. Preuve : test écran, ce fichier de test.
- [ ] **L5S-152** Une note et un refus au bon endroit. (SE16 · ÉCRAN · EX-03 · EX-82 · EX-16)
  Fichiers : `relances/ReporterRapide.jsx` (neuf), `relances/suiviApi.js` (neuf), `relances/ReporterRapide.test.jsx` (neuf).
  À faire : Une note facultative part avec le report. Un jour férié ou une heure fermée s'écrit sous le champ. Reporter un rappel promis dit « prévenez-le avant », sans bloquer.
  Fini quand : note relue sur la ligne à la date dite ; refus sous le champ avec la saisie intacte. Preuve : test écran, puis ERP d'essai.
  Attention : `reporterRelanceEtape` de `crmApi.js` ne transmet que trois champs : passer par `suiviApi.js`.

### SE17. L'appel, sous la ligne (ÉCRAN)

Dépend de : SE06, SE13, SE31. Décidé par le fondateur (D-SUIVI-6) : deux formes. L'habituée voit la raison et trois questions sous la ligne ; une recrue voit le script entier ouvert ; cinq questions au plus ; on mesure quatre semaines. Qui compte comme recrue n'est pas confirmé : par défaut, qui n'a jamais choisi sa forme.

- [ ] **L5S-153** La forme courte : raison et trois questions. (SE17 · ÉCRAN · EX-50 · EX-63)
  Fichiers : `relances/AppelSousLigne.jsx` (neuf), `relances/QuestionsAppel.jsx` (neuf), `relances/PanneauScriptAppel.test.jsx`.
  À faire : Sous la ligne en cours : la phrase à dire en 16 px au moins, puis trois questions au plus. Les consignes sont hors du bloc à dire.
  Fini quand : trois questions au plus ; une réponse en un toucher ; aucun mot de consigne dans la phrase. Preuve : test écran, puis ERP d'essai.
- [ ] **L5S-154** Le script entier, et le choix gardé. (SE17 · ÉCRAN · EX-50)
  Fichiers : `relances/PanneauScriptAppel.jsx`, `relances/AppelSousLigne.jsx` (neuf), `relances/PanneauScriptAppel.test.jsx`.
  À faire : Un clic passe d'une forme à l'autre. Le choix est gardé par personne et par appareil (`safeStorage`). Ouvert par défaut pour qui n'a jamais choisi.
  Fini quand : changer de forme garde réponses et note ; recharger garde le choix ; la fiche (`workspace/IdentityRail.jsx`) montre toujours son panneau. Preuve : test écran, ce fichier de test.
- [ ] **L5S-155** Numéro et issues toujours visibles. (SE17 · ÉCRAN · EX-48)
  Fichiers : `relances/IssuesAppel.jsx` (neuf), `relances/ProchaineAction.jsx` (neuf), `src/styles/lead/suivi.css` (neuf).
  À faire : Disposition large : « Prochaine action » devient « L'appel », avec le numéro et les issues à la place des gestes ; aucune issue n'est dorée. Disposition étroite et téléphone : le numéro en haut, les issues en bas, le script défile entre les deux.
  Fini quand : 0 bouton doré pendant l'appel ; 0 défilement pour composer ou noter, script entier ouvert, aux deux tailles. Preuve : ERP d'essai (contrôle E).
- [ ] **L5S-156** Des coches sans bruit, rien de perdu. (SE17 · ÉCRAN · EX-51)
  Fichiers : `relances/QuestionsAppel.jsx` (neuf), `relances/brouillonTouche.js` (neuf), `relances/PanneauScriptAppel.test.jsx`.
  À faire : Chaque réponse enregistrée montre une coche à sa place, sans message empilé. Elle se corrige. Fermer puis rouvrir rend texte, réponses, note et date.
  Fini quand : cinq réponses : cinq coches, 0 message ; une réponse en échec montre son état et sa saisie. Preuve : test écran, ce fichier de test.
  Dépend : lot SE05 pour `brouillonTouche.js`.
- [ ] **L5S-157** Une étape ouverte tant qu'elle n'a pas d'issue. (SE17 · ÉCRAN · EX-12 · EX-47)
  Fichiers : `relances/RetourAppel.jsx` (neuf), `relances/useFileSuivi.js` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : Après « Appeler », la question « Alors, cet appel ? » paraît au retour, et encore après un rechargement, tant que l'étape n'a pas d'issue. « Pas de réponse » en premier. Fermer n'écrit rien.
  Fini quand : événement de retour déclenché : question ouverte ; page rechargée : elle est là ; fermer : 0 appel d'API, étape toujours due. Preuve : test écran, ce fichier de test.

### SE18. La fiche à côté (ÉCRAN)

Dépend de : SE12. Le contenu de la fiche attend la demande D14, acceptée par la session fiche (ses tâches L5F-268 et L5F-269). Le cadre se construit avant, avec la vraie page en attendant. Fiche ouverte : la colonne de droite s'efface, la file passe en disposition étroite.

- [ ] **L5S-158** Ouvrir à côté, garder la file. (SE18 · ÉCRAN · EX-38)
  Fichiers : `relances/FicheACote.jsx` (neuf), `relances/FileSuivi.jsx` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : Clic sur le nom : une pièce blanche à droite de la file, à la place des trois blocs. Au téléphone : plein écran avec retour. L'adresse porte `?lead=<id>&file=suivi&etape=<id>` pour que Retour ferme d'abord le panneau.
  Fini quand : fermer rend la même ligne, le même défilement au pixel et les mêmes filtres ; Retour ferme le panneau. Preuve : test écran, puis ERP d'essai.
- [ ] **L5S-159** Relier la file et la fiche. (SE18 · ÉCRAN · EX-38 · EX-43)
  Fichiers : `relances/FicheACote.jsx` (neuf), `relances/useFileSuivi.js` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : Un geste fait dans la fiche met à jour la seule ligne concernée.
  Fini quand : modifier l'étape de la fiche change la ligne sans relire la file. Preuve : test écran, ce fichier de test.
  Dépend : demande D14 : contenu du panneau ; l'adresse est acceptée telle quelle, et l'ordre des flèches vient de SS24. Attention : aucun fichier de `workspace/` n'est modifié par nous.

### SE19. Le contrôle : une pièce à droite, puis par-dessus (ÉCRAN)

Dépend de : SE06, SE12, SE13, SS26, SS27. Titres et grands chiffres en Archivo. Un seul bouton doré quand le contrôle est ouvert : « Répondre » à la décision attendue ; s'il n'y en a pas, aucun.

- [ ] **L5S-160** La pièce Contrôle, ou sa ligne. (SE19 · ÉCRAN · EX-53 · EX-65)
  Fichiers : `relances/controle/PieceControle.jsx` (neuf), `relances/controle/BandeauControle.jsx` (neuf), `pages/controleSuiviTexte.js`, `pages/ControleSuiviPanel.test.jsx`.
  À faire : Disposition large : une pièce à droite, avec le signe et « 3 points à voir », trois nombres (étapes en retard, fiches sans suite, décisions attendues) et « Ouvrir ». Disposition étroite et téléphone : une seule ligne, « Contrôle : 3 points à voir », « rien à signaler » ou « indisponible, réessayer ». Le rail porte le même compte en rouge.
  Fini quand : les trois nombres font la somme annoncée, égale à celle des sections et au compte du rail ; une panne est écrite, jamais « rien à signaler » ; une ligne de haut en disposition étroite. Preuve : test écran, puis ERP d'essai (contrôle E).
- [ ] **L5S-161** Le détail par-dessus la file. (SE19 · ÉCRAN · EX-65)
  Fichiers : `relances/controle/PanneauControle.jsx` (neuf), `pages/ControleSuiviPanel.jsx`, `pages/ControleSuiviPanel.test.jsx`, `src/styles/lead/suivi.css` (neuf).
  À faire : Panneau à droite sur ordinateur, plein écran au téléphone ; aussi en page entière par une adresse, que le rail ouvre. Page entière : un bloc bleu nuit avec le nombre de retards et une barre par personne, trois cartes de chiffres, puis les listes, en pièces blanches sur une grille de 12. La file ne bouge pas dessous.
  Fini quand : ouvrir et fermer garde la ligne marquée et le défilement ; l'adresse ouvre le même contenu ; la longueur d'une barre est le nombre divisé par le plus grand (9 retards : neuf fois 1 ; 0 : piste vide), vérifié dans l'essai ; une valeur identique à la même hauteur dans les quatre cartes. Preuve : test écran, puis ERP d'essai (contrôle E).
- [ ] **L5S-162** Six nombres qui font le total, chacun ouvre sa liste. (SE19 · ÉCRAN · EX-24 · EX-62)
  Fichiers : `relances/controle/DetailControle.jsx` (neuf), `relances/suiviApi.js` (neuf), `pages/ControleSuiviPanel.test.jsx`.
  À faire : Faites, tentées sans joindre, reportées, sautées, retirées, encore ouvertes. Un clic ouvre la liste (`?liste=`).
  Fini quand : somme égale au total ; chaque liste a autant de lignes que son nombre ; aucun nombre sans son nom. Preuve : test écran, ce fichier de test.
- [ ] **L5S-163** Un geste sur chaque ligne de chaque liste. (SE19 · ÉCRAN · EX-52 · EX-09 · EX-17)
  Fichiers : `relances/controle/ListesControle.jsx` (neuf), `relances/gestesLigne.js` (neuf), `pages/ControleSuiviPanel.test.jsx`.
  À faire : Chaque liste réutilise les gestes de la file (Appeler, Confier, Classer, Reporter, Poser une suite). « Tout voir » remplace les listes coupées.
  Fini quand : pour chaque liste, au moins un geste, vérifié jusqu'à l'API ; aucun nombre qui ne s'ouvre pas. Preuve : test écran, puis ERP d'essai.
- [ ] **L5S-164** Un repère à côté de chaque chiffre. (SE19 · ÉCRAN · EX-64 · EX-62 · EX-25)
  Fichiers : `relances/controle/DetailControle.jsx` (neuf), `pages/KpiRelancesPanel.jsx`, `pages/ControleSuiviPanel.test.jsx`.
  À faire : Période d'avant ou cible à côté. Sous 20 cas : « 4 sur 7 », sans pourcentage. La définition de « joint » servie par le serveur est écrite à côté. Chiffres à chasse fixe.
  Fini quand : 19 cas : compte ; 20 cas : pourcentage et repère ; colonnes alignées (capture). Preuve : test écran, puis ERP d'essai.
  Dépend : lot SS18 pour la définition de « joint ».

### SE20. Sans suite, Froid, liste froide (ÉCRAN)

Dépend de : SE19, SS29.

- [ ] **L5S-165** La liste « Sans suite » et ses trois gestes. (SE20 · ÉCRAN · EX-05 · EX-06)
  Fichiers : `relances/controle/SansSuite.jsx` (neuf), `pages/ControleSuiviPanel.test.jsx`.
  À faire : « Poser une suite » (type et date), « Classer » (raison obligatoire), « Attribuer » (à qui, obligatoire). Rien ne quitte la liste.
  Fini quand : une fiche traitée sort de la liste sans relecture ; une raison ou une personne manquante s'écrit sous son champ. Preuve : test écran, puis ERP d'essai.
- [ ] **L5S-166** Les mises au Froid des sept derniers jours. (SE20 · ÉCRAN · EX-20 · EX-52)
  Fichiers : `relances/controle/ListesControle.jsx` (neuf), `pages/ControleSuiviPanel.test.jsx`.
  À faire : Fiche, raison, date, et « Reprendre » : `crmApi.recontacterLead` avec le canal `reprise` (SS20). Si le client a rappelé, « Le client a répondu » garde les canaux d'aujourd'hui.
  Fini quand : « Reprendre » sort la fiche du Froid, laisse une étape ouverte et retire la ligne ; 0 raison vide affichée. Preuve : test écran, ce fichier de test.
  Dépend : les raisons des chemins hors de nos fichiers attendent D9 et D16.
- [ ] **L5S-167** Voir la liste froide avant de prendre. (SE20 · ÉCRAN · EX-72)
  Fichiers : `pages/ListeFroideCard.jsx`, `pages/CrmCockpit.test.jsx`.
  À faire : « Voir la liste » : nom, déjà appelé ou non, dernier signe du client. Prendre de 1 à 30, 10 proposés.
  Fini quand : lire n'envoie aucun POST ; le nombre de lignes égale celui de la carte ; la raison d'une prise impossible reste écrite ; si la liste a changé entre lire et prendre, l'écran montre les fiches vraiment prises. Preuve : test écran, ce fichier de test.

### SE21. Une seule vue d'équipe (ÉCRAN)

Dépend de : SE19, SS27. Décidé par le fondateur (D-SUIVI-5) : une seule vue d'équipe, sur `/crm/cockpit-equipe` ; la file y conduit. D-SUIVI-2 : l'outil « Confier » se construit ici, aucune fiche réelle n'est déplacée par ce lot. Le seul bouton doré de la page : « Confier ses fiches » du compte arrêté.

- [ ] **L5S-168** Réunir les deux vues d'équipe. (SE21 · ÉCRAN · EX-54 · EX-65)
  Fichiers : `relances/PieceEquipe.jsx` (neuf), `pages/CockpitEquipePage.jsx`, `pages/RelancesEquipePanel.jsx`, `pages/RelancesSuiviPage.jsx`, `pages/CockpitEquipePage.test.jsx`, `src/features/crm/module.config.jsx`.
  À faire : Le bloc du suivi devient la pièce Équipe à droite (une rangée par personne : rond, nom, « 9 retards » ou « à l'heure », et « Ouvrir »), et une seule ligne en disposition étroite. La page est en pièces blanches : le tableau à gauche, compte arrêté, permanence et absence à droite. La page garde tout ce que le bloc savait faire. Aucun classement de personnes.
  Fini quand : chaque geste et chaque nombre de l'ancien bloc est retrouvé sur la page (liste dans la PR) ; un vieux lien y conduit. Preuve : test écran, puis ERP d'essai.
  Attention : l'entrée du menu et son droit se règlent dans `src/features/crm/module.config.jsx`, fichier commun : nos lignes seulement, un commit à part. La session fiche avait prévu de les poser (L5F-270) : la prévenir, une seule des deux le fait.
- [ ] **L5S-169** Dire quoi faire quand elle est vide. (SE21 · ÉCRAN · EX-54 · EX-42)
  Fichiers : `pages/CockpitEquipePage.jsx`, `pages/CockpitEquipePage.test.jsx`.
  À faire : « Aucune équipe réglée » avec un bouton vers le réglage pour qui en a le droit ; une phrase seule pour les autres.
  Fini quand : un test par rôle ; le bouton absent sans le droit. Preuve : test écran, ce fichier de test.
- [ ] **L5S-170** Confier des fiches choisies. (SE21 · ÉCRAN · EX-11 · EX-82)
  Fichiers : `relances/DelegationDialog.jsx`, `pages/CockpitEquipePage.jsx`, `pages/CockpitEquipePage.test.jsx`.
  À faire : La liste d'une personne s'ouvre en un geste ; cocher puis « Confier à » en deux. « Prévenir le client » reste décoché par défaut et ne part jamais pendant un essai.
  Fini quand : 3 cochées sur 10 : le corps d'API porte ces 3 numéros ; un refus s'écrit sous « Confier à ». Preuve : test écran, puis ERP d'essai.
  Dépend : lot SS34 (S09 de la session fiche, demande D13).
- [ ] **L5S-171** Signaler un compte fermé qui porte des fiches. (SE21 · ÉCRAN · EX-73)
  Fichiers : `pages/CockpitEquipePage.jsx`, `pages/CockpitEquipePage.test.jsx`.
  À faire : « Compte fermé : 12 fiches », avec « Confier » qui ouvre la même boîte.
  Fini quand : la boîte s'ouvre avec la bonne personne déjà choisie. Preuve : test écran, ce fichier de test.
- [ ] **L5S-172** Déclarer une absence. (SE21 · ÉCRAN · EX-10 · EX-82)
  Fichiers : `relances/AbsenceDialog.jsx` (neuf), `relances/suiviApi.js` (neuf), `pages/CockpitEquipePage.test.jsx`.
  À faire : Dates, puis « 3 rappels promis et 12 étapes tombent pendant ces dates ». Les rappels promis sont listés à part avec le remplaçant. « Reporter au retour » pour les autres.
  Fini quand : quatre gestes au plus ; aucun rappel promis dans le report ; dates fausses : le champ est nommé. Preuve : test écran, puis ERP d'essai.
  Dépend : lot SS28.

### SE22. Les états de la file (ÉCRAN)

Dépend de : SE15, SS26.

- [ ] **L5S-173** Trois écrans vides différents. (SE22 · ÉCRAN · EX-42)
  Fichiers : `relances/EtatsFile.jsx` (neuf), `relances/FileSuivi.jsx` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : Au centre de la pièce de la file, un signe de 56 px, un texte, un geste. « C'est fait pour aujourd'hui » avec la suite de demain ; « Aucun résultat pour ce filtre » avec « Enlever le filtre » ; « Pas chargé » avec « Réessayer ». Ton calme.
  Fini quand : trois textes, trois gestes ; jamais « c'est fait » pendant un chargement ou après une panne ; tant que la file n'est pas arrivée, aucun nombre nulle part (titre, pastilles, avancement) et « pas à jour » dans le bandeau. Preuve : test écran, puis ERP d'essai.
- [ ] **L5S-174** Un chargement qui ne fait rien sauter. (SE22 · ÉCRAN · EX-43 · EX-42)
  Fichiers : `relances/EtatsFile.jsx` (neuf), `src/styles/lead/suivi.css` (neuf).
  À faire : Lignes grises de la hauteur exacte des vraies (`src/ui/Skeleton.jsx`), dans la même pièce blanche ; la colonne de droite garde sa largeur.
  Fini quand : décalage de la première ligne entre chargement et contenu : 0 px, mesuré aux deux tailles. Preuve : ERP d'essai (contrôle E).
- [ ] **L5S-175** « Version darija à écrire ». (SE22 · ÉCRAN · EX-80)
  Fichiers : `relances/ToucheMessageDialog.jsx`, `relances/ToucheMessageDialog.test.jsx`.
  À faire : Quand le serveur dit que la version manque, l'écrire à côté du texte français.
  Fini quand : le texte paraît seulement avec ce champ ; aucun texte darija fabriqué. Preuve : test écran, ce fichier de test.

### SE23. Au téléphone (ÉCRAN)

Dépend de : SE15, SE16, SE17. Jugé en mode tactile du navigateur, 390 × 844. Le vrai téléphone est une tâche à part.

- [ ] **L5S-176** Une ligne pensée pour le pouce. (SE23 · ÉCRAN · EX-46 · EX-45 · EX-56)
  Fichiers : `relances/LigneSuivi.jsx` (neuf), `src/styles/lead/suivi.css` (neuf).
  À faire : Contrôle et équipe en une ligne chacun, puis la file en pièces blanches. La ligne marquée est la carte bleu nuit, jusqu'aux bords de la pièce, avec le bouton doré. 140 px au plus. Tout le texte déplie la ligne ; les gestes sont en dessous, dans des colonnes fixes ; mots courts : « Répondu ».
  Fini quand : première ligne entière sous 420 px ; quatre lignes visibles une fois la file en haut ; un seul bouton doré ; largeur 390 sans défilement de côté ; nom et heure promise entiers. Preuve : ERP d'essai (contrôle E).
- [ ] **L5S-177** Des cibles de 44 pixels, à 8 pixels l'une de l'autre. (SE23 · ÉCRAN · EX-45)
  Fichiers : `src/styles/lead/suivi.css` (neuf), `relances/MenuPlus.jsx` (neuf), `frontend/e2e/mobile.spec.js`.
  À faire : Tout le parcours : ligne, menu « Plus » (une feuille qui monte du bas), pastilles de filtre, réponses, report, bandeau « Annuler », contrôle, équipe.
  Fini quand : un essai automatique mesure chaque cible : 0 sous 44 px, 0 écart sous 8 px. Preuve : ERP d'essai et `npx playwright test e2e/mobile.spec.js`.
- [ ] **L5S-178** Appeler et revenir en deux touchers. (SE23 · ÉCRAN · EX-47 · EX-33)
  Fichiers : `relances/RetourAppel.jsx` (neuf), `relances/LigneSuivi.test.jsx` (neuf).
  À faire : « Appeler » est un lien `tel:` au toucher. Au retour, une feuille d'un seul écran. La note accepte la dictée du clavier.
  Fini quand : deux touchers du retour à l'issue notée ; la feuille tient sans défiler à 390 × 844. Preuve : test écran, puis ERP d'essai.

### SE24. Au clavier et au lecteur d'écran (ÉCRAN)

Dépend de : SE15.

- [ ] **L5S-179** Parcourir la file sans souris. (SE24 · ÉCRAN · EX-44 · EX-36 · SS-13)
  Fichiers : `relances/clavierFile.js` (neuf), `relances/FileSuivi.jsx` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : Flèches ou J et K, Entrée ouvre, P passe, Échap ferme, « ? » aide. Partir de `src/features/taches/lib/clavierListe.js`. Désactivable dans l'aide, choix gardé. Le cadre du clavier fait 2 px, visible sur le papier, sur le bleu nuit et sur le doré.
  Fini quand : la file entière se parcourt ; dans un champ de saisie, aucune lettre n'agit ; aucune touche seule ne ferme, n'archive ni n'arrête. Preuve : test écran, ce fichier de test.
- [ ] **L5S-180** Un nom sur chaque champ, une annonce par geste. (SE24 · ÉCRAN · EX-55)
  Fichiers : `relances/FileSuivi.jsx` (neuf), `relances/LigneSuivi.jsx` (neuf), `src/test/a11y.test.jsx`.
  À faire : Une zone d'annonce unique : « noté pas joint, étape suivante jeudi ». Le bandeau « Annuler » est annoncé et atteignable au clavier.
  Fini quand : 0 erreur axe sur file, ligne dépliée, report, appel et contrôle ; un geste donne une annonce, une seule. Preuve : test écran, `npx vitest run src/test/a11y.test.jsx`.

### SE25. Les couleurs et le thème sombre (ÉCRAN)

Dépend de : SE19, SE21, SE22, SE23. Les jetons et leur essai viennent de SE30 ; ce lot juge les écrans finis, dans les deux thèmes.

- [ ] **L5S-181** Un seul bouton doré par écran, et l'alerte à part. (SE25 · ÉCRAN · EX-58 · EX-60)
  Fichiers : `src/styles/lead/suivi.css` (neuf), `src/styles/lead/jetons-crm.test.mjs` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : L'or va à l'action suivante, à rien d'autre. L'alerte est rouge, un seul signal par ligne, toujours en mots. « Choisi » se montre d'une seule façon : bleu nuit.
  Fini quand : un essai compte les boutons dorés sur chaque écran et chaque panneau ouvert : 0 ou 1 ; lisible en noir et blanc (capture) ; or et rouge distincts dans les deux thèmes, calculés ; le cadre du clavier se voit sur l'or. Preuve : `node --test src/styles/lead/jetons-crm.test.mjs`, le test écran, puis ERP d'essai.
  Attention : la « Prise en main » (PR 1752) compte aussi un seul bouton doré par écran (`useCarteDoree`) : lire sa règle avant.
- [ ] **L5S-182** Tout se lit, en clair comme en sombre. (SE25 · ÉCRAN · EX-59 · EX-61)
  Fichiers : `src/styles/lead/suivi.css` (neuf), `src/styles/lead/jetons-crm.test.mjs` (neuf).
  À faire : Chaque couple texte et fond employé dans `suivi.css` est écrit dans l'essai. Un couple neuf sans sa ligne rend l'essai rouge.
  Fini quand : 4,5 pour 1 partout, dans les deux thèmes ; le texte 3 sur la surface 2 rend l'essai rouge ; 0 couleur écrite sur place dans nos feuilles et nos composants. Preuve : `node --test src/styles/lead/jetons-crm.test.mjs`.
- [ ] **L5S-213** Finir le thème sombre. (SE25 · ÉCRAN · EX-59 · EX-58 · EX-66)
  Fichiers : `src/styles/lead/jetons-crm.css` (neuf), `src/styles/lead/suivi.css` (neuf).
  À faire : Les surfaces montent par marches : papier, pièce, ligne marquée. Le panneau bleu nuit et le message d'annulation restent bleu nuit, bordés d'un filet clair : jamais l'inversion claire des Chantiers. Le bouton doré ne change pas.
  Fini quand : chaque vue capturée en sombre, à côté de la maquette en sombre et de l'écran « Aujourd'hui » des Chantiers en sombre ; les trois marches se distinguent ; aucun bloc blanc ; un seul doré. Preuve : ERP d'essai (contrôle E).

### SE26. Les mots et les titres (ÉCRAN)

Dépend de : SE03, SE21, SE22.

- [ ] **L5S-183** Le même mot partout. (SE26 · ÉCRAN · EX-70)
  Fichiers : `relances/lexique.js` (neuf), `relances/parcours.js`, `pages/controleSuiviTexte.js`, `relances/parcours.test.jsx`.
  À faire : Appliquer le lexique de SE03 aux écrans du suivi, du contrôle et de l'équipe.
  Fini quand : un test lit les textes rendus de chaque écran : 0 mot interdit ; un seul mot pour « en retard ». Preuve : test écran, ce fichier de test.
- [ ] **L5S-184** Le bon titre et le nom des personnes. (SE26 · ÉCRAN · EX-70)
  Fichiers : `pages/RelancesSuiviPage.jsx`, `pages/CockpitEquipePage.jsx`, `src/components/layout/routes.meta.js`, `pages/RelancesSuiviPage.test.jsx`.
  À faire : Titre de l'onglet par `useDocumentTitle`. Afficher `formatPersonName` au lieu de l'identifiant de connexion dans les listes de responsables.
  Fini quand : trois écrans, trois titres justes (le suivi dit « Clients » aujourd'hui) ; aucun identifiant affiché. Preuve : test écran, ce fichier de test.
  Attention : le titre par défaut vit dans `src/components/layout/routes.meta.js`, fichier commun : nos lignes seulement, un commit à part, prévenir la session fiche.

### SE27. Retirer l'ancienne file (NETTOYAGE)

Dépend de : SE23, SE24, SE25, SE26. Seulement quand chaque lot d'écran a son verdict FIDÈLE ou PROCHE. Quatre gestes par ligne : décidé (D-SUIVI-7), la version à deux gestes de la maquette n'est pas construite.

- [ ] **L5S-185** Prouver que rien n'a disparu. (SE27 · NETTOYAGE · S-34 · SS-14)
  Fichiers : `relances/E2E_HOOKS.md` (neuf).
  À faire : Refaire la liste des gestes, filtres et liens de l'ancienne file ; dire pour chacun où il est maintenant.
  Fini quand : 0 ligne sans réponse ; tout geste retiré exprès est nommé avec l'exigence qui le demande. Preuve : relecture par un agent neuf.
- [ ] **L5S-186** Retirer l'ancienne file du cockpit. (SE27 · NETTOYAGE · SS-15)
  Fichiers : `pages/RelancesDuJourWidget.jsx`, `pages/RelancesDuJourWidget.test.jsx`, `pages/RelancesDuJourWidget.cad50.test.jsx`, `pages/RelancesDuJourWidget.cad99.test.jsx`, `pages/RelancesDuJourWidget.file.test.jsx`, `pages/RelancesDuJourWidget.suivi_blocage.test.jsx`, `pages/CrmCockpit.jsx`, `relances/e2eHooks.test.mjs` (neuf).
  À faire : Retirer le composant et ses cinq suites, une fois chaque cas encore vrai repris par `FileSuivi.test.jsx`.
  Fini quand : table « ancien cas, nouveau cas » dans la PR ; `npm run build` vert ; `frontend/e2e/suivi-commercial.spec.js` vert. Preuve : test écran et parcours complet.
  Attention : `RelanceEtapeRow.jsx` reste : la frise et l'assistant l'emploient.

### SE28. Passage d'étape annoncé (ÉCRAN)

Dépend de : SE15, SS31. Attend la demande D8, par le lot SS31.

- [ ] **L5S-187** « Passée de Nouveau à Contacté », avec « Annuler ». (SE28 · ÉCRAN · EX-19)
  Fichiers : `relances/BandeauAnnuler.jsx` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : Le bandeau du geste dit aussi le passage et sa raison. Libellés par `src/features/crm/stages.js`, en lecture seule. Un seul « Annuler » défait les deux.
  Fini quand : un message à chaque passage causé par un geste ; aucun sans passage ; annuler ramène l'étape d'avant. Preuve : test écran, puis ERP d'essai.
  Dépend : demandes D8 et D9.

### SE29. Remarques, décisions, numéros à corriger, questions réglables (ÉCRAN)

Dépend de : SE14, SE17, SE19, SS33. Attend les demandes D10, D11 et D17, par le lot SS33.

- [ ] **L5S-188** Une remarque et une décision sur la ligne. (SE29 · ÉCRAN · EX-26 · EX-77)
  Fichiers : `relances/RemarqueLigne.jsx` (neuf), `relances/FileSuivi.test.jsx` (neuf).
  À faire : Le responsable écrit ; la commerciale répond ou demande une décision, sur la même ligne, et dit si la relance attend. L'écran dit « rien ne part au client ».
  Fini quand : la remarque paraît dans la phrase de la ligne ; la demande sans réponse paraît dans le contrôle. Preuve : test écran, puis ERP d'essai.
- [ ] **L5S-189** « Numéro à corriger » et « Pas sur WhatsApp ». (SE29 · ÉCRAN · EX-75)
  Fichiers : `relances/PanneauReponse.jsx` (neuf), `relances/LigneSuivi.test.jsx` (neuf).
  À faire : Sous « Pas joint » et sur un message. La ligne ne propose plus « Appeler » sur ce numéro, mais un autre numéro, WhatsApp ou l'e-mail, et « Corriger le numéro ».
  Fini quand : « Pas sur WhatsApp » ne propose jamais Perdu ; numéro corrigé : « Appeler » revient. Preuve : test écran, puis ERP d'essai.
- [ ] **L5S-190** Les questions réglées, et le compteur. (SE29 · ÉCRAN · EX-29 · EX-30)
  Fichiers : `relances/QuestionsAppel.jsx` (neuf), `relances/PanneauScriptAppel.test.jsx`.
  À faire : Afficher les questions servies, cinq au plus. Envoyer une ouverture par appel, sans nom de personne affiché.
  Fini quand : changer la liste servie change l'écran ; une ouverture : un envoi. Preuve : test écran, ce fichier de test.

## B3. À part : ce qu'un essai ne peut pas prouver

Aucune de ces tâches ne bloque un lot de code, et aucune n'est cochée par une session de code. En production : lecture seule, aucun nom de client dans la note.

- [ ] **L5S-191** Essayer la ligne, l'appel et le retour sur un vrai téléphone. (à part · EX-45 · EX-47 · EX-33)
  À faire : Une personne, une fois, sur l'ERP d'essai : appeler un numéro à elle, raccrocher, noter, dicter une note.
  Fini quand : cinq points notés oui ou non, avec une capture ; chaque « non » devient un défaut. Preuve : vrai téléphone.
  Dépend : lot SE23. Attention : ne jamais appeler ni écrire à un client.
- [ ] **L5S-192** Lire d'où viennent les appels fermés sans issue. (à part · EX-12)
  À faire : Lecture seule en production, par l'ORM : pour les appels « faits » sans issue des 90 derniers jours, quel chemin les a fermés. Aucun nom dans la note.
  Fini quand : une note d'une page donne le compte par chemin. Preuve : production, lecture seule.
- [ ] **L5S-193** Expliquer l'écart entre les deux comptes de fiches sans suite. (à part · EX-05)
  À faire : Lecture seule : comparer la règle de SS26 au compte du contrôle actuel.
  Fini quand : l'écart est expliqué cas par cas, en nombres seulement. Preuve : production, lecture seule.
  Dépend : lot SS26, avant sa fusion si possible.
- [ ] **L5S-194** Compter les étapes tombées la nuit après un report. (à part · EX-71)
  À faire : Lecture seule : nombre d'étapes ouvertes hors des heures de travail avec un report. Réparer les anciennes est un geste à part, après une liste à blanc relue.
  Fini quand : le nombre est écrit avant et après le déploiement de SS17. Preuve : production, lecture seule.
  Dépend : lot SS17 déployé par le fondateur.
- [ ] **L5S-195** Compter les numéros faux. (à part · EX-75)
  À faire : Lecture seule : l'issue ne permet pas de les compter aujourd'hui ; chercher dans les notes, sans copier aucun numéro.
  Fini quand : un ordre de grandeur, avec la méthode écrite. Preuve : production, lecture seule.
- [ ] **L5S-196** Vérifier en production les heures des appels d'après devis. (à part · EX-07)
  À faire : Après la demande D17 et son déploiement par le fondateur : lire si le réglage posé en production est bien passé aux heures du 01/11 ; sinon, le fondateur ou une personne désignée le change dans l'écran des réglages. Puis vérifier, en lecture seule, que les nouvelles étapes tombent dedans.
  Fini quand : 0 nouvelle étape calculée hors des heures sur une semaine. Preuve : production.
  Dépend : demande D17, lot SS30 ; décision D-SUIVI-1.
- [ ] **L5S-197** Mesurer le script quatre semaines. (à part · EX-30 · EX-50)
  À faire : Lire le compteur après quatre semaines, puis proposer de garder, réduire ou retirer le script.
  Fini quand : une note avec les deux nombres, sans nom de personne. Preuve : production, après quatre semaines.
  Dépend : lots SS33 et SE29.
- [ ] **L5S-198** Refaire la revue avec chaque rôle. (à part · EX-78 · EX-54)
  À faire : Le fondateur ouvre une session d'essai par rôle, ou donne l'accès : Directeur, Commercial responsable, Commercial, Technicien. Les écrans n'ont été vus qu'avec le compte Directeur.
  Fini quand : une capture par rôle et par écran ; aucun nombre d'un collègue pour un Technicien. Preuve : ERP d'essai.
  Dépend : lot SE21.
- [ ] **L5S-199** Écouter la file avec un lecteur d'écran. (à part · EX-55)
  À faire : Faire cinq gestes sans regarder.
  Fini quand : chaque geste est annoncé une fois, dans l'ordre. Preuve : poste réel avec lecteur d'écran.
  Dépend : lot SE24.
- [ ] **L5S-200** Voir partir le message du matin. (à part · EX-27)
  À faire : Vérifier un matin ouvré que le message arrive une fois et ouvre la file.
  Fini quand : un message, un seul, le bon lien. Preuve : production, après la tâche planifiée.
  Dépend : demande D12, déploiement par le fondateur.
- [ ] **L5S-214** Confier une fois au compte A les fiches des comptes B, C et D. (à part · EX-11 · EX-73)
  À faire : Geste sur des données réelles, fait par le fondateur, ou sur sa demande expresse. D'abord une liste à blanc : combien de fiches et d'étapes par compte, combien de rappels promis, aucune fiche signée, aucun nom dans la note. Après son accord : l'outil « Confier », « Prévenir le client » décoché. La liste d'avant est gardée, pour pouvoir revenir.
  Fini quand : le nombre de fiches passées égale celui de la liste à blanc ; 0 message parti ; 0 fiche ouverte chez B, C et D ; l'historique de chaque fiche dit le changement. Preuve : production, avant et après, en nombres seulement.
  Dépend : décision D-SUIVI-2 ; l'outil d'aujourd'hui (`crm/delegation.py`) passe tout un compte d'un coup, SS34 permet de choisir.
- [ ] **L5S-215** Mettre le compte A de permanence le week-end. (à part · EX-08)
  À faire : Réglage en production, dans l'écran des permanences de l'équipe, par le fondateur ou sur sa demande : samedi et dimanche au compte A.
  Fini quand : une demande d'essai du samedi arrive chez le compte A sur l'ERP d'essai ; en production, lecture seule : les deux demi-journées de chaque jour portent ce compte. Preuve : production, lecture seule après le geste.
  Dépend : décision D-SUIVI-9.

## Contrôle de sortie de la campagne

- [ ] Chaque lot du tableau est fusionné, ou nommé avec ce qu'il attend.
- [ ] `tests_parcours_suivi.py`, `tests_cad17_parite_promesse_effet.py`, les deux tables figées et `check_garde_contact.py` verts sur `main`.
- [ ] Les trois files d'essai rejouées de bout en bout, aux deux tailles, dans les deux thèmes, à côté de la maquette et d'une capture des Chantiers : aucun ÉLOIGNÉ.
- [ ] Mesures de la page collées : première ligne sous 320 px et 420 px, ligne de 64 px au plus (140 au téléphone), contraste de 4,5, un seul bouton doré, moins de 1,5 s avec 393 lignes, 0 relecture entière après un geste, 0 cible sous 44 px.
- [ ] Aucun message réel envoyé pendant la campagne.
- [ ] Les choix non confirmés (raisons de « Froid », motifs de « Perdue », qui compte comme recrue) sont relus par le fondateur.


## C. Le compte

| Type | Lots serveur | Tâches serveur | Lots écran | Tâches écran |
|---|---|---|---|---|
| GEL | 3 | 12 | 2 | 8 |
| RANGEMENT | 5 | 12 | 3 | 7 |
| NETTOYAGE | 6 | 13 | 4 | 10 |
| DÉFAUT | 11 | 28 | 3 | 10 |
| ÉCRAN | 11 | 39 | 19 | 64 |
| Total | 36 | 104 | 31 | 99 |

Plus 12 tâches à part. En tout : 215 tâches.

Dans la file serveur, le type ÉCRAN veut dire « ce que le serveur doit rendre pour un lot d'écran ».

## D. Ce qui attend quelqu'un

### D1. Le fondateur

**Plus aucune question n'arrête ni ne conditionne un lot.** Les réponses du 27/12/2026 (`DECISIONS-FONDATEUR.md`), et où elles vivent :

| Décision | Réponse | Lots et tâches |
|---|---|---|
| D-SUIVI-1 | les heures du 01/11 valent aussi pour l'après-devis ; heure promise gardée | SS30, avec la demande D17 ; vérification à part (L5S-196) |
| D-SUIVI-2 | les fiches de B, C et D confiées une fois au compte A | l'outil : SS34, SE21 ; le transfert réel : à part (L5S-214) |
| D-SUIVI-3 | « joint » compte la visite acceptée | SS18 |
| D-SUIVI-4 | « Sans réponse » en un geste, après ouverture | SE14 |
| D-SUIVI-5 | une seule vue d'équipe | SE21 |
| D-SUIVI-6 | deux formes de script, cinq questions au plus, quatre semaines de mesure | SE17, SS33 |
| D-SUIVI-7 | quatre gestes par ligne | SE13 ; SE27 ne garde que le retrait de l'ancienne file |
| D-SUIVI-8 | vieux retard à 5 jours ouvrés, congés déduits | SE30 (le seuil), SE13, SS09, SS23 |
| D-SUIVI-9 | permanence du week-end au compte A | à part (L5S-215) |
| D-SUIVI-10 | style maison, la maquette fait foi | tous les lots d'écran à partir de SE30 |

**Encore pris à sa place, non confirmés** (`maquette/CHOIX-PRIS.md`) : on construit le choix par défaut, une autre réponse se corrige dans un lot neuf.

| Choix | Par défaut | Où |
|---|---|---|
| Les raisons de « Froid » | les quatre raisons de la maquette, dans une seule liste | SE13 (« Classer »), SS20, SE20 |
| Les motifs de « Perdue » | les motifs que l'ERP a déjà (table `MotifPerte`) | SE13 (« Classer »), SE14 |
| Qui compte comme recrue | qui n'a jamais choisi sa forme de script voit le script entier | SE17 |

**Gestes réels en production.** Confier les fiches et poser la permanence ne sont pas des tâches de code. Le fondateur les fait, ou les demande expressément, après une liste à blanc.

### D2. Une autre session

| Attente | Chez qui | Tâches |
|---|---|---|
| D1 | session fiche (remplacement dans `views.py`) | rien chez nous après SS09 |
| D2 | session fiche (remplacement dans `views.py`) | rien chez nous après SS10 |
| D3 | session fiche (lot S09, L5F-031) | SS34 attend ce lot |
| D4 | session fiche (lot S22, L5F-072) | L5S-100 |
| D5 | session fiche (lot S09, L5F-032) | rien chez nous après SS05 |
| D8 | session fiche, `fiche_funnel.py` : **acceptée**, dans un lot à elle après ses gels | L5S-088, L5S-187 |
| D9 | session fiche, `fiche_funnel.py` : pas de tâche chez elle à ce jour | L5S-089, L5S-090, L5S-166, L5S-187 |
| D10 | session fiche, champ sur la fiche : pas de tâche chez elle à ce jour | L5S-093 |
| D11 | session fiche, tables neuves : pas de tâche chez elle à ce jour | L5S-091, L5S-092, L5S-094 |
| D12 | session fiche, message du matin : pas de tâche chez elle à ce jour | L5S-098, L5S-200 |
| D13 | session fiche, choisir des fiches : **acceptée**, dans un lot à elle après ses gels | L5S-096, L5S-170 |
| D14 | session fiche, contenu du panneau : **acceptée** (L5F-268, L5F-269), avec notre adresse | L5S-159 |
| D15 | propriétaire de l'entrée des leads, `dispatch_views.py` | L5S-099 |
| D16 | ventes, devis expiré | L5S-090, L5S-166 |
| D17 | réglages, `apps/parametres` : heures décidées (D-SUIVI-1), à envoyer | L5S-204, L5S-095, L5S-196 |
| D18 | propriétaire de « Ma file », `frontend/src/features/queue` | L5S-099 |
| Neuve 1 | session fiche, **acceptée** (L5F-264) : `crm/views_assistant.py` lit `ordre_prochaine_touche()` | déclenchée par la fusion de SS09 |
| Neuve 2 | session fiche, **acceptée** (L5F-265) : `crm/fiche_bulk.py` écarte les rappels promis | déclenchée par la fusion de SS22 |
| Neuve 3 | session fiche, **acceptée** (L5F-266) : les lignes de `crm/urls.py` pour les absences et les remarques | déclenchée par SS28, puis SS33 |
| Neuve 4 | session fiche, **acceptée** (L5F-267) : `crm/signaux.py` lit notre définition de « joint » | déclenchée par la fusion de SS18 |
| Garde du gabarit | propriétaire des réglages, `apps/parametres/views_referentiels.py` : à envoyer | SS14 |
| Compte fermé | propriétaire des comptes, avertir à la fermeture : à envoyer | SS27 |
| Un seul rail CRM | session fiche : à envoyer, elle n'a pas répondu | SE30 |

**Ce que nous devons à la session fiche**

| Elle attend | Chez nous | Ses tâches |
|---|---|---|
| `retard_max_par_lead`, pour la pastille de retard de sa liste | L5S-201 | L5F-248 (son lot S25) |
| l'ordre de notre file, pour ses flèches précédent et suivant | L5S-203 | L5F-269 |
| le bloc « Prochaine action », à poser en haut de sa fiche | L5S-208 à L5S-210 | son lot E53 (L5F-258, L5F-259) |

**Fichiers communs.** `src/features/crm/module.config.jsx` et `src/components/layout/routes.meta.js` : chaque session écrit ses propres lignes, dans un commit à part, et prévient l'autre. Son lot E57 (L5F-270) avait prévu de poser les nôtres : il n'a plus lieu d'être. Les demandes acceptées partent à l'ouverture de notre PR, pas après.

## E. Couverture des 79 exigences

| Exigence | Tâches | Partie hors de nos fichiers |
|---|---|---|
| EX-01 | 061, 063, 135 |  |
| EX-02 | 077, 139, 144 |  |
| EX-03 | 047, 070, 138, 140, 152 |  |
| EX-04 | 062, 063, 135 |  |
| EX-05 | 066, 165, 193 |  |
| EX-06 | 012, 050, 051, 052, 165 |  |
| EX-07 | 086, 087, 204, 196 | D17 (réglages) |
| EX-08 | 064, 135, 215 |  |
| EX-09 | 202, 097, 139, 163 |  |
| EX-10 | 082, 083, 172 |  |
| EX-11 | 096, 097, 170, 214 | D13 |
| EX-12 | 002, 053, 139, 149, 157, 192 |  |
| EX-13 | 078, 142, 144 |  |
| EX-14 | 002, 054, 145 |  |
| EX-15 | 071 |  |
| EX-16 | 065, 138, 152 |  |
| EX-17 | 081, 140, 163 |  |
| EX-18 | 061 |  |
| EX-19 | 088, 089, 187 | D8 |
| EX-20 | 012, 055, 056, 057, 090, 166 | D9, D16 |
| EX-22 | 012, 090 | D9, D16 |
| EX-23 | 201, 041, 042, 202 |  |
| EX-24 | 060, 067, 068, 162 |  |
| EX-25 | 048, 049, 164 | liste de `crm/signaux.py` (acceptée) |
| EX-26 | 091, 188 | D11 |
| EX-27 | 098, 200 | D12 |
| EX-28 | 099 | D18 |
| EX-29 | 095, 190 | D17 |
| EX-30 | 094, 190, 197 | D11 |
| EX-31 | 206, 208, 211, 134 |  |
| EX-32 | 143 |  |
| EX-33 | 208, 140, 178, 191 |  |
| EX-34 | 142 |  |
| EX-35 | 150, 151 |  |
| EX-36 | 212, 145, 179 |  |
| EX-37 | 149 |  |
| EX-38 | 203, 158, 159 | D14 |
| EX-39 | 009, 058, 059, 060, 089, 146, 147 | D9 |
| EX-40 | 209, 148 |  |
| EX-41 | 076, 126, 127, 137 |  |
| EX-42 | 005, 069, 209, 169, 173, 174 |  |
| EX-43 | 004, 005, 074, 075, 106, 124, 125, 136, 159, 174 |  |
| EX-44 | 179 |  |
| EX-45 | 176, 177, 191 |  |
| EX-46 | 176 |  |
| EX-47 | 104, 157, 178, 191 |  |
| EX-48 | 155 |  |
| EX-50 | 153, 154, 197 |  |
| EX-51 | 129, 156 |  |
| EX-52 | 056, 068, 163, 166 |  |
| EX-53 | 128, 160 |  |
| EX-54 | 168, 169, 198 |  |
| EX-55 | 180, 199 |  |
| EX-56 | 070, 138, 212, 176 |  |
| EX-57 | 208, 139 |  |
| EX-58 | 205, 207, 208, 212, 181, 213 |  |
| EX-59 | 205, 182, 213 |  |
| EX-60 | 061, 063, 202, 207, 135, 138, 181 |  |
| EX-61 | 205, 207, 138, 182 |  |
| EX-62 | 138, 162, 164 |  |
| EX-63 | 153 |  |
| EX-64 | 079, 164 |  |
| EX-65 | 069, 206, 211, 134, 160, 161, 168 |  |
| EX-66 | 141, 213 |  |
| EX-67 | 141 |  |
| EX-68 | 145 |  |
| EX-70 | 049, 110, 183, 184 |  |
| EX-71 | 010, 045, 046, 194 |  |
| EX-72 | 084, 085, 167 |  |
| EX-73 | 080, 171, 214 | fermeture de compte, demande à envoyer |
| EX-74 | 072, 140 |  |
| EX-75 | 093, 189, 195 | D10 |
| EX-76 | 061, 062, 065, 135, 137 |  |
| EX-77 | 091, 092, 188 | D11 |
| EX-78 | 003, 043, 099, 198 | D15 |
| EX-79 | 011, 038, 039 |  |
| EX-80 | 073, 175 |  |
| EX-81 | 003, 044 |  |
| EX-82 | 083, 096, 209, 133, 152, 170, 172 |  |

Les nombres sont ceux des tâches L5S-nnn. Aucune exigence n'est sans tâche.

## F. Hors du tableau de la synthèse (section 5.5)

- Réponse et date perdues à la fermeture du panneau : SE11. Jour figé : SE11. Dates sans année : SE11. Langue qui ne recharge pas la ligne : SE11.
- Deux écrans, même file, filtres différents : SE12, un seul composant.
- Rôle « Commercial » écrit en dur : SS35.
- « Huit relances posées dès la création », renvoyé par la session fiche : refusé, parce que ce n'est plus vrai. Depuis le 10/09/2026, `initialiser_plan_relance` ne crée que les étapes déjà échues et la première à venir (`crm/cadence_plan.py:831-848`) ; seuls les deux réveils d'une fiche au Froid sont posés ensemble. La session fiche doit corriger son cahier.
- Issue gardée après « Annuler », étapes retirées sans date (`comprendre/01`, section 11, points 5 et 6) : SS21.
- Liste « Type de visite » de la fenêtre de visite : gardée, elle règle la durée proposée.

## G. Ce que je n'ai pas vérifié dans le code

- Aucun test n'a été lancé, aucune garde exécutée. Les nombres « constat » (requêtes, heures après un report, ordre des copies) sont à lire au premier lancement.
- Les seuils de taille après découpe (« sous 1 750 lignes », « sous 700 lignes ») sont estimés d'après la longueur actuelle des fonctions.
- « Deux options » d'un devis (EX-74) : je n'ai pas trouvé de sélecteur côté ventes. La tâche dit quoi rendre en attendant.
- Les noms et numéros des lots de la session fiche viennent de son cahier du 27/12 ; ils peuvent changer quand il entre dans un plan.
- La PR 1752 est fusionnée ; ses fichiers ont été lus par leurs différences, pas exécutés. Les numéros de ligne de ce cahier datent d'avant elle, sauf mention.
- Le nouveau dessin n'a été vu que dans la maquette, encore en retouche le 27/12. Ni la pleine fenêtre des trois routes, ni la place de la cloche, de la recherche et du compte sans l'en-tête de l'ERP n'ont été essayées.
- La session fiche n'a pas encore répondu sur trois points : un seul rail pour tout le CRM, le nom `src/styles/lead/jetons-crm.css`, et notre bloc « Prochaine action » à la place du sien.
- Comment les 393 étapes de l'ERP d'essai y sont nées. La restauration d'une fiche archivée n'a pas été essayée : la tâche L5S-052 commence par ce test.
- La vitesse avec 393 lignes, la fenêtre à côté sans le contenu de D14, et la hauteur de ligne avec la vraie police n'ont pas été essayées.
- Le compte des anciennes étapes posées la nuit, des appels sans issue et des numéros faux vit en production : tâches à part.

## H. Contre-lecture appliquée

Source : `CONTRE-LECTURE-TACHES.md`, 27/12/2026. Chaque preuve a été relue dans le code avant d'être suivie ; aucun test n'a été lancé. Les numéros L5S ont changé : ceux ci-dessous sont les nouveaux.

| CT | Décision | Preuve et endroit |
|---|---|---|
| CT-01 | appliqué | `prochaines_touches` trie bien à la main (`crm/views_assistant.py:182-185`) : L5S-001, L5S-025 et une demande neuve |
| CT-02 | appliqué | bloc de `cadence_views.py:1445` à `1531`, 87 lignes : seuil à 80 dans L5S-013 |
| CT-03 | appliqué, complété | `receivers_cadence.py:278-283` écrit deux motifs : L5S-048 ne change que les comptes ; `kpi_cadences` lit aussi le mot « joint » dans une note, ajouté |
| CT-04 | appliqué, complété | `reporter_prochaine_touche` décale déjà les suivantes : L5S-083, un appel par plan ; un plan qui contient un rappel promis n'est pas déplacé |
| CT-05 | appliqué | `restaurer_lead` appelle `assurer_prochaine_etape_apres_succes` (`fiche_ecritures.py:332-359`) : L5S-052 commence par le test |
| CT-06 | appliqué | la garde veut l'appel dans la fonction qui crée (`check_garde_contact.py`) : six fonctions dans L5S-038 |
| CT-07 | appliqué, complété | motif toujours exigé (`arreter_relance`) : L5S-050 pose l'étape, avec une clé dite, sinon la fonction poserait « Préparer le devis » |
| CT-08 | appliqué autrement | une route existe : l'action `recontact` (`cadence_views.py:1820`), sans `url_path`, donc invisible à la recherche. `relance/initialiser/` laisserait la fiche au Froid. Tâche neuve L5S-057, lue par L5S-166 |
| CT-09 | appliqué | treize lignes trouvées par `git grep`, raisons écrites dans L5S-025 |
| CT-10 | appliqué | 27 fichiers de test comptés : lot à part SS36, liste fermée |
| CT-11 | appliqué | prénoms retrouvés dans les huit autres fichiers : L5S-033 |
| CT-12 | appliqué | empreinte de la fonction entière (`tests_services_split_golden.py:114`) : règle en tête, table ajoutée aux tâches citées |
| CT-13 | appliqué | `cockpit-controle-suivi.md` l'exige : règle en tête, oracle ajouté à sept tâches |
| CT-14 | appliqué, complété | `suivi-commercial-table-parcours.md` : L5S-077, L5S-139, L5S-144. Confier, Classer, Noter et Arrêter manquent dans la table : ajoutés par SE13 |
| CT-15 | appliqué en partie | SS35 (DÉFAUT) sort de SS13, SS10 devient NETTOYAGE. Refusé pour « Type de visite » : la liste règle la durée envoyée (`PlanifierVisiteModal.test.jsx:97-117`), donc on ne la retire plus |
| CT-16 | appliqué | deux commits écrits dans SS06, SS07 et L5S-020 |
| CT-17 | appliqué | SE04 est un NETTOYAGE, valeurs figées d'abord dans L5S-112 |
| CT-18 | appliqué | toutes les dépendances du tableau ajoutées, aucun cycle ; SS26 remonte juste après SS22 |
| CT-19 | appliqué | seul `panneau_appel.py:991` sert la fenêtre : `file.jours_ouvres` dans L5S-063, lu par L5S-150 |
| CT-20 | appliqué | L5F-031 et L5F-032 relus dans le cahier voisin : L5S-016 |
| CT-21 | appliqué | L5S-059, L5S-089, L5S-040 (brancher, la pose étant dans `apps/parametres`), L5S-122 (quatre noms retirés, quatre gardés) |
| CT-22 | appliqué | paragraphes « ERP d'essai » et « La file de 393 lignes », tâche L5S-005, dont SE12 dépend |
| CT-23 | appliqué, sauf un point | fichiers ajoutés. Pas pour « report en lot » : c'est `set_relance` de `fiche_bulk.py`, à la session fiche, donc demande neuve dans L5S-065 |
| CT-24 | appliqué | `VERDICT.md`, D4 : L5S-139 dit où vont les gestes et ce que l'annonce écrit |
| CT-25 | appliqué | la façade `selectors.py:19` cite encore ce nom : L5S-100, après L5F-072 |
| CT-26 | refusé, écrit | la prémisse n'est plus vraie (`cadence_plan.py:831-848`) : raison en section F |
| CT-27 | appliqué | les deux branches existent, `TACHES.md` absent de `main` : en-tête |
| CT-28 | appliqué | `git diff --numstat` relu : liste complète en tête |
| CT-29 | appliqué | `FRONTIERE.md:243` et `246` : tableau D2 |
| CT-30 | appliqué | paragraphe « À la fin » |
| CT-31 | appliqué | deux noms joints à L5S-034 ; `releve_reactivation` gardé, il porte un contrat écrit : L5S-037 |
| CT-32 | appliqué | lu dans `annuler_touche_relance` et `cadence_filet.py:1013` : tâche neuve L5S-060 |
| CT-33 | appliqué en partie | canaux et périodes : L5S-113. Refusé pour `BasculeReplie` (un seul composant, deux lecteurs) et `ArreterCadenceControl` (partage déjà ses champs, part en SE27) |
| CT-34 | appliqué ailleurs | aucun test ne la nomme : cas ajouté à L5S-012, qui parle du Froid et des réveils, plutôt qu'à l'annulation |

Facultatif, section 10 : les trois remarques sont reprises (L5S-167, L5S-094, et la règle « Se passer la main »).

## I. Mise à jour du 27/12/2026

Quatre causes : le nouveau dessin, la fusion de la PR 1752, les réponses du fondateur, les accords avec la session fiche. Les numéros L5S-001 à L5S-200 n'ont pas bougé ; les tâches neuves vont de L5S-201 à L5S-215.

**Pour les sessions déjà lancées.** SS01 à SS05, SE01 à SE04 et SE06 : mêmes tâches, mêmes fichiers, même « fini quand ». Seul change ce qui parlait de la PR 1752 (SS01, SE04, SE06) : repartir de `origin/main`.

| Lot | Ce qui a changé |
|---|---|
| SS01, SS07, SE04, SE06, SE07 | mention de la PR 1752 mise à jour, rien d'autre |
| SS06, SS17, SE05 | n'attendent plus la PR 1752 ; repartir de `origin/main` et relire les noms qu'elle a changés |
| SS08, SS10, SS12, SS25, SE11 | libres ; mêmes noms à relire avant de les déplacer ou d'en changer la description |
| SS09 | tâche neuve L5S-201 : `retard_max_par_lead` ; demande `views_assistant.py` acceptée |
| SS18 | n'est plus une question : « joint » compte la visite acceptée ; la session fiche lira notre définition |
| SS19 | n'attend plus la PR 1752, seulement SS06 pour deux tâches |
| SS22 | sert aussi le compte par canal, pour les pastilles de filtre ; demande `fiche_bulk.py` acceptée |
| SS23 | tâche neuve L5S-202 : `jours_retard` sur chaque ligne |
| SS24 | filtre par canal ; tâche neuve L5S-203 : l'ordre de la file, pour les flèches de la fiche |
| SS28, SS33 | leurs lignes de `crm/urls.py` sont acceptées |
| SS30 | le réglage change vraiment : tâche neuve L5S-204, par la demande D17 |
| SS34 | plus de question ; l'outil seulement, aucun transfert réel |
| SE30 | **lot neuf** : jetons, coque, signes d'état |
| SE31 | **lot neuf** : le bloc « Prochaine action », un seul composant pour les deux sessions |
| SE12 | récrit : coque montée (L5S-211, neuve), file en une seule pièce, colonne de droite dès 1280 px, une ligne chacun en dessous, pastilles de filtre avec compte |
| SE13 | récrit : ligne de 60 px, quatre gestes sans contour, pastille « 7 j » ; tâche neuve L5S-212 : ligne marquée, papier ou carte bleu nuit |
| SE14 | décidé : « Sans réponse » en un geste ; le bloc de droite suit la ligne marquée |
| SE15 | l'annulation devient un message flottant bleu nuit |
| SE16 | ordre fixe : jour, heure, note, suite ; une seule phrase d'aide |
| SE17 | décidé : deux formes ; en disposition large, l'appel se conclut dans « Prochaine action » ; aucun bouton doré pendant l'appel |
| SE18 | la fiche à côté remplace la colonne de droite ; D14 acceptée |
| SE19 | le contrôle devient une pièce à trois nombres, ou une ligne ; barres vraies ; page sur une grille de 12 |
| SE21 | décidé : une seule vue ; pièce Équipe, ou une ligne ; nous écrivons nos lignes du menu |
| SE22 | aucun nombre tant que la file n'est pas arrivée |
| SE23 | la ligne marquée est la carte bleu nuit ; « Plus » est une feuille qui monte |
| SE24 | cadre du clavier visible sur le bleu nuit et sur le doré |
| SE25 | récrit : un seul doré par écran, essai des contrastes ; tâche neuve L5S-213 : thème sombre |
| SE26 | nous écrivons nos titres dans `routes.meta.js` |
| SE27 | la question « deux ou quatre gestes » disparaît ; seul reste le retrait de l'ancienne file |
| Contrôle E | deux images à côté de chaque capture (maquette et Chantiers), quatre mesures collées, un passage à 1279 px |
| À part | trois tâches précisées ou neuves : heures en production (L5S-196), transfert réel au compte A (L5S-214), permanence (L5S-215) |

Sans changement : SS02 à SS05, SS11, SS13 à SS16, SS20, SS21, SS26, SS27, SS29, SS31, SS32, SS35, SS36, SE01 à SE03, SE08 à SE10, SE20, SE28, SE29.

Retiré du cahier : la colonne « Bloqué par 1752 » et la colonne « Reda » du tableau A. La feuille `src/styles/suivi/` prévue devient `src/styles/lead/suivi.css` : le registre des propriétaires range déjà `styles/lead` chez le lead.

## J. Journal des fusions

### 27/12 : lot SE01 fusionné (PR 1774, commit de fusion 982ed43023), non déployé, rien de visible

L5S-101 à L5S-104 cochées après relecture par un vérificateur neuf (opus) sur `origin/main` : les quatre « fini quand »
tenus, CI verte (312 tests, tranches vitest 1 et 2), 38 casses rejouées sur une copie, toutes rouges. Non rejoué : la
propriété `etape` et le bouton « Arrêter la cadence » (tests lus seulement).

Le test fige le CODE ; là où le « À faire » de ces tâches dit autre chose, c'est le code qui fait foi :

1. L5S-104 : « Appeler » ouvre seulement le panneau ; c'est « Composer le numéro » qui enregistre l'appel.
2. L5S-104 : « fermer sans issue n'écrit rien » n'est vrai que si l'on n'a pas composé ; après « Composer le numéro »,
   l'appel est déjà compté.
3. L5S-104 : noter une issue rend `onFait` au parent, la ligne n'appelle pas l'API ; l'ordre des deux appels est donc
   vérifié avec un `onFait` branché par le test, pas dans un écran réel.
4. L5S-102 : une étape faite aujourd'hui offre « Annuler », pas « Arrêter » (réservé aux étapes à faire).
5. L5S-103 : le test rend la ligne directement, sans le banc `relanceEtapeRowHarness.jsx`.
6. L5S-101 : une tâche n'a pas de « Sauter », et la file n'a aucun « Annuler » avant un geste.

À couvrir avant de ranger ou de redessiner (SE05, SE17) :

- le second bouton « Appeler (note gardée) » du panneau « Fait » enregistre et compose directement ; aucun test ne fige
  son appel à `appelerRelanceEtape` ;
- aucun test ne simule le retour du téléphone (sujet de L5S-157).

### 27/12 : PR groupées (décision du fondateur, relayée : « Oui, regroupe », « et même plus que 5 ou 6 »)

Le frein mesuré est le nombre de passages en CI (une à deux heures par PR), pas la production. Remplace « une PR par
lot » partout dans ce cahier :

- toujours UNE seule PR du suivi ouverte à la fois, mais elle prend tous les lots prêts et relus d'une file (dix ou
  plus si prêts) ; les deux files ouvrent en alternance ;
- les commits d'un lot restent groupés, dans l'ordre des lots, nommés par leur lot ; un rangement et un changement de
  comportement ne partagent jamais un même commit ; un rouge se corrige dans la même PR ;
- le corps de la PR donne, lot par lot, les tâches, la preuve de chaque « fini quand », et une ligne « ce qui change
  pour la commerciale » ;
- un lot qui change un écran est toujours jugé sur l'ERP d'essai avant la fusion de la PR qui le porte.


### 27/12, 16 h 49 UTC : lot SS01 fusionné (PR 1776), relecture en cours

- Fusion : commit `0e4202d928`, six fichiers, tous de test (`apps/crm/tests_cockpit_*.py`, `tests_suivi_e14_table_reponses.py`, `testkit/file_suivi.py`). Rien de visible pour la commerciale. Pas déployé.
- Les tâches de SS01 ne sont PAS encore cochées : un relecteur neuf compare les tests fusionnés à chaque « fini quand ».
- PR suivante, seule ouverte : 1791 (écran, SE02 à SE06, gels et rangement, rien de visible).

### PR groupées : trois précisions (relayées de Reda, 27/12)

1. Viser 12 à 20 lots par PR, pas plus.
2. Une PR est figée à son ouverture : rien n'y est ajouté ensuite.
3. Les corrections d'un rouge partent en UNE poussée groupée, après le verdict de TOUS les contrôles (chaque poussée annule la CI en cours).

### Demande reçue de la session « fiche » (27/12)

- Son lot S03 sort les sérialiseurs du lead de `crm/serializers.py`. Après sa fusion dans main (elle prévient), réorienter dans un lot serveur de rangement les imports de `cadence_messages.py` (`message_pour_etape`, `pii_masquee_pour`) et de `cadence_selectors.py` (l. 397) vers le nouveau module ; régénérer seulement mes lignes de `golden/services_split_ast.json` ; la prévenir à l'ouverture de la PR, elle retire alors son exception C20.
- `webhooks.py` l. 900 : ni à moi ni à elle. L'exception C20 reste pour ce seul import ; reste à signaler à Reda en fin de campagne.

### 27/12 : relecture du lot SS01 (PR 1776) par un relecteur neuf

- Cochées : L5S-001, L5S-002, L5S-004, L5S-005. CI verte (run 52129808965, 157 tests dans les cinq modules du lot). Aucun code produit touché. Tests Django non rejoués par le relecteur ; dix mutations du tri simulées hors base, toutes rouges.
- **L5S-003 reste ouverte (EN PARTIE)** : « 0 ligne de l'autre société partout » n'est pas prouvé pour `chaine-commerciale/` et GET `liste-froide/` (le jeu d'essai y donne 0 ligne même à sa propre société ; retirer le filtre société laisserait le test vert). Même faiblesse, par lecture, pour `kpi-cadences/`. À finir : un jeu qui produit des lignes sur ces trois routes (peut se faire avec L5S-044).
- Réserves sur L5S-002 : inverser les deux contrôles internes de `perdu_junk` ou de `motif_refus` passerait inaperçu ; le repli où `reporter_prochaine_touche` rend `None` n'a pas de ligne.
- Déjà couverts : `controle/` lu par un Technicien (L5S-043) ; `cockpit-equipe/` sans `?equipe` (voulu, EX-78 ; essai Technicien L5S-099).

Tâches neuves, sans lot attribué pour l'instant (à ranger dans un lot serveur DÉFAUT) :

- [ ] **L5S-216** `kpi-cadences/` et `mesure-cadence/` respectent la portée du rôle. Aujourd'hui un Commercial y lit les agrégats de toute la société. Fini quand : un Commercial ne voit que ses fiches, un responsable son équipe, la direction tout ; deux sociétés, 0 chiffre de l'autre. Preuve : test serveur.
- [ ] **L5S-217** La dixième copie du tri « prochaine étape » (`cadence_selectors.py::journal_relance`, en Python) suit la même règle que les neuf autres ; elle ignore aujourd'hui `due_date` et peut annoncer une autre prochaine étape que la file. À joindre à L5S-025 (son grep `asc(nulls_last=True)` ne la trouve pas). Fini quand : sur le jeu `JEU_TRI`, même ordre que la file. Preuve : test serveur.
- [ ] **L5S-218** `placement-cadences/` : le code accepte un Commercial (borné à sa portée), sa description dit « Réservé responsable/admin ». Trancher lequel fait foi, aligner l'autre. Preuve : test serveur par rôle.
- [ ] **L5S-219** « Issue inconnue » et « rappel illisible » sont refusés sous une clé nue (`outcome`, `rappel_le`) : les rendre sous la forme d'erreur du suivi (`erreurs.*`), pour que l'écran désigne le champ. Prévenir la session écran. Preuve : test serveur.
- [ ] **L5S-220** Même nombre de requêtes à 2 et 393 étapes pour la file et le suivi (aujourd'hui +1 : 20/21 et 22/23 ; cause supposée : la visite lue à partir de la 3e étape, non mesurée). Preuve : test serveur.
- [ ] **L5S-221** Après un report, deux étapes recalées peuvent tomber le même jour : appliquer « un geste par jour » aux étapes recalées (constat figé dans SS17). Preuve : test serveur.

À corriger dans le texte du cahier : L5S-042 décrit `_relances_en_retard` comme comparé en SQL, `origin/main` appelle déjà `etape_en_retard`.

### Règle du 27/12 au soir (Reda, relayée) : une seule PR en contrôle à la fois, toutes sessions du dépôt ensemble

- Remplace « une seule PR du suivi ouverte ». Compte GitHub gratuit : 20 tâches en parallèle, un passage de CI en lance 33.
- Avant toute poussée sur une branche de PR, ouverture de PR ou mise en file : regarder les passages de CI en cours et la file de fusion ; s'il y en a un qui n'est pas le nôtre, attendre et préparer en local.
- Tour de rôle : la PR ouverte la plus ancienne d'abord ; une PR dans la file de fusion a priorité sur tout.
- Une seule poussée groupée, aucune correction pendant que la CI tourne.
- Les sessions cloud ne poussent plus de branche de PR sans feu vert de l'orchestrateur.
- Blocages du 27/12 (lot de tests serveur 0) : pannes des machines de CI, pas le code (téléchargement calé 62 min ; machine lente). Correctif du téléchargement : PR 1793 de la session calepinage.

### Demande de la file écran à la file serveur (27/12, pour SE09)

- [x] **L5S-222** `GET crm/relance-etapes/?lead=<id>&scope=all` rend aussi le bloc `file` (compteurs de toute la file de l'appelant) ; `?lead=<id>` sans `scope` ne change pas. Pourquoi : après un geste l'écran ne relit que la fiche touchée (SE09) et ne peut pas recalculer « Demain (n) ». Fini quand : bloc égal champ par champ à celui de `?scope=all` après un « Sauter » dont la suivante naît demain ; pas de clé `file` sans `scope` ; même nombre de requêtes pour 1 et 200 fiches ; fiche hors portée : liste vide. Preuve : test serveur ; contrat et schéma à jour. SE09 en dépend.

### Relecture en direct du 28/12 (ERP d'essai, compte Directeur, 1440 px, données anonymisées)

Mesures prises au navigateur sur `/crm/cockpit`, `/crm/relances`, `/crm/cockpit-equipe`. Aucun geste enregistré, aucun message envoyé. Le code servi par l'ERP d'essai n'a pas été identifié (ni la PR 1791 ni les lots serveur n'y sont) : ces constats portent sur l'existant. Non rejoué : les autres rôles, le téléphone, moins de 1280 px.

- [ ] **L5S-223** Le cockpit télécharge TOUS les leads et TOUS les clients pour afficher deux compteurs (`leads/?page=1..13+&page_size=50`, environ 340 ko par page ; `clients/?page=1..3&page_size=200`), première page en 12 à 13 s.
  À faire : `CrmCockpit.jsx` lit deux nombres servis par le serveur, plus aucune liste paginée. Si la route de comptage manque côté leads ou clients : demande à la session « fiche ».
  Fini quand : à l'ouverture du cockpit, aucune requête `leads/?page=` ni `clients/?page=` ; les deux compteurs affichés en moins de 2 s sur l'ERP d'essai (médiane de trois mesures). Preuve : test écran, puis ERP d'essai.
- [x] **L5S-224** Pendant ce chargement les compteurs affichent des nombres faux : « CLIENTS 0 / LEADS ACTIFS 0 » pendant une dizaine de secondes, puis un nombre partiel (« 500 » lu à mi-chargement).
  Fini quand : tant que le nombre n'est pas connu, la tuile montre un état d'attente, jamais 0 ni un total partiel ; en échec, un message qui le dit. Preuve : test écran (réponse retardée, réponse en échec).
- [ ] **L5S-225** `leads/sla-breach/` rend 6,4 Mo en 10,4 s (948 fiches entières) pour une carte qui montre un nombre et quelques noms ; la carte reste sur « Chargement… » pendant ce temps.
  Fichiers : `leads_views.py`, `leads_selectors.py` = session « fiche » → DEMANDE à lui écrire (un total + les N premières lignes réduites au nom, à la date et à l'identifiant). Côté suivi : la carte du cockpit lit la forme réduite.
  Fini quand : réponse sous 100 ko et sous 1 s sur l'ERP d'essai avec 948 fiches en dépassement ; le total affiché reste 948. Preuve : test serveur (session « fiche »), puis ERP d'essai.
- [ ] **L5S-226** Deux chiffres pour la même idée sur la même page : le bloc « Contrôle du suivi » dit « 848 premiers contacts hors délai », la carte « SLA premier contact » dit « 948 ».
  À faire : établir par lecture du code si ce sont deux règles (délai société contre 24 h, périmètre) ; un seul chiffre par valeur, ou deux libellés qui disent la différence.
  Fini quand : sur le même jeu de données les deux blocs donnent le même nombre, ou chacun nomme sa règle dans son libellé ; test qui compare les deux. Preuve : test serveur + lecture de l'écran.
- [ ] **L5S-227** `relance-etapes/controle/?jours=14` répond en 6,1 s et `relance-etapes/?scope=all` en 3,3 s pour 678 ko (441 étapes) sur l'ERP d'essai. À joindre à L5S-220 (nombre de requêtes) et à la pagination de la file (50 lignes).
  Fini quand : `controle/` sous 1,5 s et la première page de la file sous 1,5 s et sous 150 ko, médiane de trois mesures sur l'ERP d'essai. Preuve : ERP d'essai.
- [ ] **L5S-228** `/crm/relances` : l'en-tête de jour s'écrit « Jeudi 26 Novembre » (majuscules fautives, année absente alors que la date a plus d'un mois) ; chaque ligne en retard porte deux fois la même mention (« En retard · maintenant » et « En retard »).
  Fini quand : « jeudi 26 novembre 2026 » (année montrée dès que ce n'est pas l'année en cours ou que la date a plus de 30 jours) ; une seule mention de retard par ligne, qui dit depuis combien de jours ouvrés. Preuve : test écran.

Vu et déjà couvert, rien d'ajouté : le Directeur lit « Vous ne dirigez aucune équipe commerciale » sur `/crm/cockpit-equipe` (L5S-099, EX-78) ; deux étapes du même lead sur deux lignes (refonte de la file, maquette) ; pas de note dans « Reporter » (L5S-047).

### Demande de la session « fiche » (28/12) : rendre les relances après un « Annuler » du passage en Froid

- [x] **L5S-229** Fonction de la cadence `rouvrir_touches_arretees(lead, user, *, motif, depuis)` (nom et forme à la main de la file serveur), appelée par la session « fiche » pour sa tâche L5F-274 (décision de Reda du 27/12 : « Annuler » après un passage en Froid rend l'étape, le motif ET les relances prévues).
  À faire : remet « à faire » les étapes annulées pour ce motif depuis l'instant donné, sauf celles traitées à la main entre-temps ; vide leur note et leur date de traitement ; recale la file ; écrit une note système ; respecte l'unicité par barreau ; rend aussi `relance_date` ; renvoie ce qu'elle a rouvert. Exposée par `services.py` de la cadence, filtrée par société.
  Fini quand : test serveur : passage en Froid puis annulation → mêmes étapes, mêmes dates et même `relance_date` qu'avant ; une étape traitée à la main entre-temps reste traitée ; deux appels de suite ne créent aucun doublon ; une autre société ne rouvre rien. Preuve : test serveur. PR : la PR serveur qui suit celle des dix-sept lots (avec SS17 et L5S-222). Prévenir « fiche » à la fusion.
- À venir de « fiche » (L5F-282) : une écriture directe en base dans un fichier de la cadence ne fait pas monter `lock_version` et contourne le refus d'enregistrer sur une version dépassée (décision de Reda du 28/12, L5F-279). Ligne exacte attendue ; tâche à créer à sa réception.

### 28/12 : PR 1791 fusionnée (écran, lots SE02 à SE06) et relue

- Fusion : 28/12/2026 03:01 UTC, commit `07e45c57f4`, 46 fichiers. CI verte (28 contrôles). Non déployée.
- Relecture par un vérificateur neuf (lecture du code fusionné, aucun test relancé par lui, rendu visuel non contrôlé) : 12 tâches TENUES et cochées (L5S-106, 107, 108, 111 à 119) ; 3 EN PARTIE, laissées ouvertes (L5S-105, 109, 110). Aucun comportement changé trouvé ; code déplacé identique ; aucun commit ne mélange rangement et comportement.
- Ce qui change pour la commerciale : rien (rangement et tests figeants).

- [x] **L5S-230** (finit L5S-105) Le relevé `frontend/src/features/crm/relances/E2E_HOOKS.md` et `ALL_HOOKS` oublient cinq accroches lues par les tests : `cad50-arreter-motif`, `delegation-dialog`, `equipe-barres`, `controle-erreur-autre`, `liste-froide-card`.
  Fini quand : les cinq sont au relevé et dans `ALL_HOOKS` ; renommer l'une d'elles fait rougir `e2eHooks.test.mjs` (essai rouge collé dans la PR). Preuve : test écran.
- [ ] **L5S-231** (finit L5S-109) Prénoms restants dans les tests du suivi : quatre commentaires (`RelanceEtapeRow.rlc3.test.jsx:5`, `PlacementAnciensLeadsCard.test.jsx:124` et `:171`, `RelancesSuiviPage.test.jsx:477`) et les jeux de test.
  Fini quand : la recherche de prénoms sur le dossier du suivi (tests compris) ne rend rien ; les jeux de test portent des noms neutres. Preuve : garde ou test écran.
- [ ] **L5S-232** (finit L5S-110) Le test du lexique prouve « aucun mot interdit de plus », pas « aucun » : il fige dix textes fautifs (deux précisions servies depuis `parcours_suivi.json`, huit phrases de `suite_phrases.json`).
  À faire : corriger les dix textes ; les deux de `parcours_suivi.json` dans un lot de COMPORTEMENT à part (la garde des 181 cas reste verte), jamais dans un lot de rangement.
  Fini quand : la liste des textes tolérés est vide et le test échoue au premier mot interdit. Preuve : test écran + garde du parcours.

## 28/12 : PR 1799 fusionnée (3e663f02b6) et relue

Deux relecteurs neufs (opus, lecture seule, code fusionné ; aucun test Django rejoué par eux, la CI de la PR fait foi) :
35 tâches TENUES et cochées (L5S-003, 006 à 014, 017 à 022, 024 à 027, 029, 030, 032, 034 à 044, 201) ; L5S-016 et
L5S-028 tenues par moi le 28/12 (`FRONTIERE.md`, section du 28/12, envoyée à la session fiche). Restent ouvertes
L5S-015, 023, 031, 033, finies par les tâches ci-dessous. Code déplacé identique, frontière respectée, aucun commit
ne mêle rangement et comportement. Rapports : `relecture-1799-a.md` et `relecture-1799-b.md` (dossier de travail).

- [x] **L5S-233** (finit L5S-015) Deux méthodes de `cadence_lead_views.py` dépassent 60 lignes : `initialiser_relance` (102 lignes, 74 sans description) et `placement_cadences` (61).
  Fini quand : aucune méthode du fichier au-dessus de 60 lignes physiques, sans changement de comportement. Preuve : garde de forme + tests figeants verts.
- [x] **L5S-234** (finit L5S-023) `devis_envoyes_pour_relance` est revenue dans `cadence_plan.py:145` (commit `511226b755`) alors que la tâche demandait de la déplacer.
  Note du 01/01/2027 : le code écrit qu'il n'existe aucun cycle d'imports (la raison est une garde) ; le découpage est prouvé avec L5S-023, la tâche est close sur ce constat.
  Fini quand : la fonction vit dans le module prévu par L5S-023, ou la tâche dit par écrit pourquoi elle reste (cycle d'imports nommé). Preuve : test d'import + garde verte.
- [x] **L5S-235** (finit L5S-031) Retirer le reste de « appariement_2min » : `_colonne_issue_disponible` (`mesure_cadence.py:64`), le `else 'appariement_2min'` (l. 770-771), la description de la fonction qui le lit, la valeur dans `contract_samples/mesure_cadence.json` (l. 318 et 476) ; adapter `tests_agr_mesure_segment.py:71`, `tests_cad118_outcome_touche.py:57`, `tests_cad87_kpi_touche_heure_jour.py:116`, `tests_ciq_mesure_segment.py:90`.
  Fini quand : la recherche de `appariement_2min` dans `apps/crm` ne rend rien. Preuve : recherche + tests verts.
- [x] **L5S-236** (finit L5S-033) Un prénom reste dans `cadence_initialisation.py:171` (commentaire venu de `cadence_plan.py`).
  Fini quand : la recherche de prénoms dans les fichiers cadence_* ne rend rien. Preuve : garde.
- [ ] **L5S-237** (COMPORTEMENT, fiche d'exemple seulement, vu à la relecture de L5S-038) `peut_contacter` est faux pour la fiche d'exemple : « Rappel convenu » (`cadence_reponses.py:1406`) et « question de prix » (l. 1036) y ferment la relance sans poser l'étape suivante ni la note, ce qu'ils faisaient avant. Aucun client réel touché ; lu dans le code, pas essayé à l'écran.
  À faire : rétablir sur la fiche d'exemple la pose de l'étape suivante et de la note (même exception que le commit `a35dd49bf2`), le bac à sable doit montrer le vrai parcours.
  Fini quand : sur la fiche d'exemple, les deux gestes posent l'étape suivante et la note comme sur une vraie fiche, sans aucun envoi. Preuve : deux tests serveur + essai sur l'ERP d'essai.
- [x] **L5S-238** Figer en entier les onze phrases de refus de L5S-009 (aujourd'hui figées par fragment). OPTIONNEL.
  Fini quand : un test compare les onze phrases complètes. Preuve : test serveur.

## 28/12 : PR 1800 (écran, groupe 2) jugée sur l'ERP d'essai avant fusion

Code servi `c3e8de203`, compte Directeur, 1024 px de large, aucun geste enregistré, aucun message envoyé.
- VU, conforme : le brouillon de « Fait » (réponse, précision, note) revient après un rechargement de la page ; « Annuler » le vide (L5S-129).
- VU, conforme : panne simulée au changement de période, bloc « Les touches de la période n'ont pas pu être chargées. » + « Réessayer », le clic recharge la liste (L5S-126).
- VU, conforme : phrases neuves « Le suivi continue : son étape suivante… », « L'étape suivante du suivi est programmée à la date choisie. » (L5S-232).
- PAS VU à l'écran (preuve = tests de la PR seulement) : liste gardée après une relecture en place ratée avec « à jour à … » (L5S-127, il faut un geste enregistré pour la déclencher), phrase du contrôle (L5S-128), minuit (L5S-130), année (L5S-131), langue (L5S-132), refus sous le champ (L5S-133), pannes des autres écrans, autres rôles, téléphone.

- [ ] **L5S-239** Le mot « touche » et « cadence » restent à l'écran hors des huit phrases corrigées : « pour cette touche » (case et message du panneau « Fait »), « Touches dues sur la période », « Les touches de la période… », « Les touches affichées… », « Aucune touche sur cette période. », « Taux de joint par touche », « Signatures par nombre de touches consommées », bouton « Arrêter la cadence ». COMPORTEMENT (textes), lot à part.
  Fini quand : la recherche de « touche » et « cadence » dans les textes affichés de `/crm/relances` ne rend rien, et le test du lexique couvre les fichiers d'écran, pas seulement les fichiers de phrases. Preuve : test écran + vue sur l'ERP d'essai.

## 28/12 : test instable du suivi sur main (a fait tomber la PR 1798)

Relecteur neuf (opus, lecture du journal du run 52236799649 et du code de main) : PAS de fuite entre sociétés (filtre société posé sur toutes les requêtes de la route), c'est un ordre de liste non fixé. Défaut ancien (21/09/2026), révélé par le test `DeuxSocietesTests` arrivé avec la PR 1799. Test non rejoué par le relecteur.

- [x] **L5S-240** (COMPORTEMENT, URGENT, en tête du prochain groupe serveur) Deux relances à égalité (même échéance, même rang, même score, même ordre) changent de place d'un chargement à l'autre : le tri de la file finit sur `ordre`, sans départage unique.
  À faire : ajouter `pk` en dernier critère dans `cadence_selectors.py:1653` (`trier_file_du_jour`) et `:854` (`relance_etapes_periode`, route `suivi/`). Regarder les trois autres tris sans départage : `cadence_reperes.py:33` (`ordre_prochaine_touche`, choisit LA prochaine étape d'un lead), `cadence_selectors.py:1550`, `exemple_views.py:95`. Ne pas trier les réponses dans le test.
  Fini quand : un test neuf pose deux étapes à égalité totale et lit l'ordre par identifiant sur `relance-etapes/?scope=all` et sur `suivi/` ; `tests_cockpit_gardes` vert dix fois de suite. Preuve : tests serveur + rejeu répété.

## 28/12 : PR 1800 fusionnée (7364782d45) et relue

Relecteur neuf (opus, lecture du code fusionné ; tests de la PR non rejoués par lui, CI verte ; rendu réel non vu par lui) :
12 tâches TENUES et cochées (L5S-120 à 123, 126 à 129, 131 à 133, 230) ; L5S-130, 231 et 232 restent ouvertes.
Aucun fichier serveur, aucun écran de la fiche ou de la liste touché. Rapport : `relecture-1800.md` (dossier de travail).

- [x] **L5S-241** (RÉGRESSION de L5S-130, URGENT, en tête du prochain groupe écran) Onglet « Aujourd'hui + retard » : quand le jour change (page restée ouverte après minuit), les étapes de la veille non faites disparaissent de l'écran avant la relecture (`pages/crm/RelancesSuiviPage.jsx:125-128`, `visiblesPourOnglet`). Si la relecture échoue, l'écran dit « à jour à … » avec zéro ligne ; un « Reporter » ouvert perd sa date. Avant la PR 1800 les lignes restaient.
  À faire : filtrer avec le jour des données servies jusqu'à la lecture réussie du nouveau jour.
  Fini quand : deux tests sur l'onglet PAR DÉFAUT (minuit passé + relecture réussie ; minuit passé + relecture en échec) montrent que les lignes en retard restent et qu'un panneau ouvert garde sa saisie. Preuve : tests écran qui échouent sans le correctif.
- [x] **L5S-242** (finit L5S-231) Prénoms restants dans les tests : `relances/PlanifierVisiteModal.test.jsx` (8 lignes, dès la l. 19), `pages/crm/ControleSuiviPanel.test.jsx:583,602,647`, `pages/crm/CrmCockpit.test.jsx:132`, `pages/crm/CockpitEquipePage.test.jsx:33,38`. Ajouter la garde qui manque.
  Fini quand : une garde cherche les prénoms connus dans les deux dossiers du suivi, tests compris, et ne rend rien. Preuve : garde.
- [x] **L5S-243** (DÉFAUT ancien, hors PR 1800) `pages/crm/RelancesDuJourWidget.jsx:188` (`CadencesEchues`) vide la liste « à clore » sur une lecture ratée, sans rien dire.
  Fini quand : sur une lecture ratée la liste reste et le bloc de panne s'affiche avec « Réessayer ». Preuve : test écran « panne ».
- [x] **L5S-244** (écart au texte de L5S-129) Le brouillon de « Fait » est écrit par `sessionStorage` en direct, pas par `src/lib/safeStorage.js` comme demandé.
  Fini quand : le brouillon passe par `safeStorage.js` (ou la tâche dit pourquoi non), un test couvre le stockage refusé par le navigateur. Preuve : test écran.
- [x] **L5S-245** (trouvé en corrigeant le test instable de minuit, 28/12) Pendant les tests de `pages/crm/RelancesSuiviPage.test.jsx`, un composant enfant de la page appelle le réseau pour de bon au lieu d'une réponse simulée (d'où une minuterie de 20 s de l'outillage).
  Fini quand : le composant est nommé, sa réponse est simulée dans le montage commun du test, et un test échoue si une requête non simulée part. Preuve : test écran.


## 28/12 : demande de la session fiche (L5F-282)

- [x] **L5S-246** (COMPORTEMENT, demandé par la session fiche, L5F-282 / L5F-279). `apps/crm/cadence_visite.py:547`
  (`.update(visite_prevue_le=jour)`) et `:556` (`.update(visite_effectuee=True)`) écrivent la fiche par mise à jour
  directe sans faire monter `lock_version`. Effet : après l'une de ces écritures, un enregistrement de la fiche fait
  sur une version périmée passe au lieu d'être refusé. À faire : faire monter `lock_version` dans la même requête
  (`F('lock_version') + 1`), par une fonction de la session fiche si elle en expose une. **Fini quand** : un test
  enregistre la fiche avec la version lue AVANT la planification de visite et reçoit le refus de version périmée ; le
  même test pour « visite faite » ; rouge avant le correctif.

## 28/12 : relecture de la PR serveur 2 avant ouverture

- [ ] **L5S-247** (COMPORTEMENT, DEMANDE à la session fiche) Après « joint » puis « Annuler », la cohorte du contrôle
  garde `premier_contact_median_h` (0,0) : `apps/crm/leads_premier_contact.py:28` pose `Lead.first_contacted_at`, et
  `cadence_touche.annuler_touche_relance` ne le remet jamais à vide ; rien ne dit non plus quel geste l'a posé.
  Fichier de la session fiche. **Fini quand** : annuler le geste qui a posé la date, sans autre contact sur la fiche,
  la remet à vide et la cohorte ne compte plus ce délai ; un autre contact existant la garde. Preuve : test serveur.
- [x] **L5S-248** (COMPORTEMENT, PR serveur 3) Une étape close « joint » puis annulée est classée « le client nous
  attend », en tête de file (relecture de SS22). **Fini quand** : après « Annuler » l'étape retrouve le rang qu'elle
  avait avant le geste. Preuve : test serveur rouge d'abord.
- [x] **L5S-249** (PR serveur 3) `?liste=…&page=` avec un numéro de page énorme rend une erreur 500. **Fini quand** :
  la route rend la réponse que le reste de l'API rend pour une page hors bornes (404 propre ou page vide), jamais 500.
  Preuve : test serveur.
- [ ] **L5S-250** (PREUVE, vue sur l'ERP d'essai le 28/12) Charger `/crm/cockpit` a fait tuer le gunicorn de l'ERP
  d'essai pour mémoire (12:12 et 12:13 UTC) ; `leads/sla-breach/` y rend 6,4 Mo en 13 s. Même cause que L5S-225
  (L5F-278 chez la fiche). **Fini quand** : L5S-225 livrée, le cockpit se charge sur l'ERP d'essai sans tuer de
  processus (journal du noyau lu après le chargement).

## 28/12 : relecture en direct des autres rôles (ERP d'essai, code 96e3a136d, PR 1802)

Relecteur neuf (opus), cinq comptes d'essai (Commercial, Commercial responsable, Administrateur, Technicien,
Technicien responsable), à 1440 px et 390 px, aucun geste validé, aucun message envoyé. Bon : le Commercial ne voit que
ses dossiers, le responsable et l'Administrateur voient l'équipe, les deux techniciens sont refusés proprement
(/403 clair) sur les relances et le cockpit ; totaux de la « Vue d'équipe » justes ; aucun prix d'achat ni marge vu par
un technicien sur les pages ouvertes. Non vu : l'effet réel des gestes et de la délégation, le cockpit d'équipe avec
une vraie équipe, les gestes du responsable à 390 px.

- [ ] **L5S-251** `/crm/relances` à 390 px : la page fait 511 px de large, l'onglet « 7 derniers jours » est hors
  écran, toute la page glisse et les noms des clients sont coupés. **Fini quand** : à 390 px aucune barre horizontale
  sur la page (`scrollWidth` = largeur de la fenêtre), les quatre onglets atteignables. Preuve : test e2e téléphone +
  capture sur l'ERP d'essai. (À reprendre dans le groupe écran 3b, la nouvelle ligne.)
- [ ] **L5S-252** (DEMANDE à la session fiche : `features/crm/module.config.jsx`) Les entrées « Cockpit d'équipe » et
  « Attribution des leads » du menu CRM sont visibles du Commercial simple et des deux techniciens, et ne mènent qu'à
  « Vous ne dirigez aucune équipe commerciale ». **Fini quand** : une entrée n'est montrée qu'aux rôles pour qui la
  page a un contenu ; test du menu par rôle.
- [ ] **L5S-253** (reste de L5S-239) « touche » encore affiché : script d'appel (« L'issue se saisit avec les
  réponses de la touche (« Fait ») »), panneau Fait > Pas joint > « Numéro invalide » et « A bloqué / signalé »
  (« La touche est close « non joint » »). **Fini quand** : ces trois phrases disent « étape », et le test du lexique
  les aurait attrapées (il lit aussi les textes venus du serveur ou des fichiers de script, à vérifier : d'où viennent
  ces phrases).
- [ ] **L5S-254** `/crm/cockpit` affiche « Mêmes chiffres pour tous les rôles. » alors que le Commercial lit 146
  étapes en retard et le responsable 393 (chacun sa portée). **Fini quand** : la phrase dit la portée réelle (« vos
  dossiers » / « toute l'équipe ») selon ce que le serveur a servi. Preuve : test écran par rôle.
- [ ] **L5S-255** `/crm/relances`, onglet « Aujourd'hui + retard » : le compteur « Annulées (moteur) » ne suit pas la
  liste (9 annoncées pour 3 lignes chez le Commercial, 38 pour 17 chez l'Administrateur). **Fini quand** : le nombre
  du filtre égale le nombre de lignes qu'il montre, dans chaque onglet ; test écran + test serveur sur le même jeu.
- [ ] **L5S-256** (À CONFIRMER) « Leads actifs » du cockpit a mis environ 62 s à s'afficher pour le responsable, peu
  après un redémarrage de l'ERP d'essai. **Fini quand** : mesuré trois fois à froid et à chaud sur l'ERP d'essai ;
  au-delà de 5 s à chaud, une tâche de correction est écrite (liée à L5S-225).

## 28/12 : PR 1802 fusionnée (49721e5151) et relue

Relecteur neuf (opus), code de main lu, correctifs retirés un par un dans un arbre temporaire pour voir les tests
rougir (224, 228 mention unique, 241, 244, 245 : rouges sans le correctif). Tests écran rejoués sur ce poste : 1578
passés, 3 échoués sur 1581, aucun des trois dans le périmètre de la PR (deux écarts d'heure liés à la base de fuseaux
de Node du poste, un dépassement de délai sous charge). Tests serveur non rejoués. Jugée aussi sur l'ERP d'essai en
Directeur avant fusion (239, 228, 224 vus). Cochées : L5S-224, 242, 244 (la raison du « pourquoi non » est dans
`brouillonTouche.js:94`), 245, 240 (code lu, tests verts en CI par la PR 1798), 241. Restent ouvertes : L5S-239
(→ L5S-253), L5S-228 (le nombre de jours ouvrés manque, `EnteteEtape.jsx:90`, attend le champ du serveur), L5S-243.

- [x] **L5S-257** (preuve aveugle de L5S-243) `RelancesDuJourWidget.cad99.test.jsx:90` relit un nœud saisi AVANT la
  panne : le défaut d'origine remis, le test reste vert. **Fini quand** : le test relit le bloc après la panne
  (`screen.getByTestId('cad99-cadences-echues')`) et rougit quand on retire le correctif ; alors L5S-243 se coche.
- [x] **L5S-258** (jumeau de L5S-240 à l'écran) `fusionSuivi.js::comparerLignes` s'arrête à `ordre`, sans
  l'identifiant : après un geste sur la première de deux étapes à égalité, l'écran rend [2, 1]. **Fini quand** : le
  départage par identifiant est le même qu'au serveur ; test écran sur deux étapes à égalité, rouge avant.
- [ ] **L5S-259** (complète L5S-253) « touche » encore affiché à deux endroits de plus : `appelGuidance.js:698`
  (« Touche à venir… », via `IssuesAppel.jsx:29`) et `cadence_temps.py:462` (« Numéro fixe : touche envoyée par
  e-mail », via `EnteteEtape.jsx:51`) ; `parcours_suivi.json:38,42` et `appelGuidance.js:691` sont ceux de L5S-253.
  `lexique.ecrans.test.jsx` ne lit ni le panneau d'appel ni les réponses de « Fait ». **Fini quand** : ces phrases
  disent « étape », le test du lexique lit le panneau d'appel, les réponses de « Fait » et la table du parcours, et
  un test serveur garde les phrases servies par `cadence_temps.py`.
- [ ] **L5S-260** (DEMANDE à la session fiche si le fichier est le sien, à vérifier dans ownership.yml)
  `PlanifierVisiteModal.jsx:144` vide la liste des techniciens sans rien dire quand la lecture échoue. **Fini
  quand** : la liste reste, un message dit la panne, « Réessayer » relit ; test écran « panne ».
- [x] **L5S-261** (test fragile, ancien) `RelancesSuiviPage.test.jsx:554` attend 10 h 42 et reçoit 09 h 42 sur un
  poste dont Node porte la base de fuseaux 2025b (Maroc en GMT) : le test dépend de la base du poste. **Fini quand** :
  le test fixe son fuseau ou compare à l'heure calculée par la même fonction, et passe sur les deux bases.

## 28/12 : retard en jours ouvrés, un seul nom et une seule règle pour les deux sessions CRM

- [ ] **L5S-262** (lot SS23, PR serveur 3 ; convenu avec la session fiche) Servir `jours_ouvres_retard` : (a) sur
  chaque étape (`RelanceEtapeSerializer` : relance-etapes, suivi, file du cockpit) ; (b) par un sélecteur
  `jours_ouvres_retard_par_lead(leads)` que le sérialiseur de liste de la fiche appellera (voie A : la fiche branche
  l'appelant dans son lot, après notre PR). Règle (choix de la session suivi, non tranché par le fondateur) : jours
  ouvrés de la société, congés du responsable déduits (`_jours_comptes`), depuis la plus ancienne échéance dépassée de
  la fiche, étape ouverte OU date de relance manuelle passée ; 0 si rien n'est dépassé. Les mesures du contrôle
  restent sur les seules étapes. **Fini quand** : tests serveur (étape échue, rappel manuel seul, les deux, congé,
  week-end, autre société) ; budget : deux requêtes pour une page de 50 leads, zéro par ligne ; la pastille « N j » de
  la ligne du suivi lit ce champ (L5S-228 se coche alors).

## 28/12 : PR 1804 fusionnée (84be1b1c91) et relue

Relecteur neuf (opus) : code et tests de main lus, tests Django NON exécutés (la CI les a passés verts : 36 contrôles),
tests écran du suivi exécutés (627 + 62 réussis). 16 tâches tenues, 3 en partie, aucun défaut bloquant. Frontière
respectée, aucun `company` lu du corps, aucun envoi nouveau, aucune étape en dur. Cochées : L5S-045, 046, 047 (côté
serveur ; l'écran manque, L5S-265), 222, 048, 049, 051, 052, 053, 056, 057, 058, 059, 060 (avec réserve, L5S-247), 233,
235. Restent ouvertes : L5S-055 (→ L5S-263), L5S-236 (→ L5S-267), L5S-237 (essai sur l'ERP d'essai non fait).
Écart de méthode noté : le commit cb352af78c (L5S-051) mêle rangement et comportement.

- [ ] **L5S-263** (COMPORTEMENT, reste de L5S-055 ; plusieurs fichiers sont à la session fiche → DEMANDE) Une mise au
  Froid faite à la main n'écrit pas la ligne que lit le contrôle (`controle_listes.py:15-39`) : `serializers_lead.py:1249`,
  `fiche_bulk.py:533`, `fiche_api_publique.py:166`, `liste_froide.py:373`, `apps/ventes/domain/recouvrement.py:1127`.
  Scénario : un commercial met 3 fiches au Froid depuis la liste, « Fiches passées au Froid » n'en montre aucune.
  **Fini quand** : toute mise au Froid, quel que soit le chemin, paraît dans la liste du contrôle avec sa raison ; un
  test par chemin ; un seul endroit écrit la ligne (service du suivi appelé par les autres).
- [x] **L5S-264** (élargit L5S-247, DEMANDE à la session fiche) Après « joint » puis « Annuler », `first_contacted_at`
  reste posé (`cadence_touche.py:712-775`) : restent faux `premier_contact.mediane_minutes`, `dans_le_delai`,
  `plus_longue_attente_heures` et `exceptions.premier_contact_hors_delai` (`leads_selectors.py:178-185`). Scénario : une
  fiche jamais appelée, cliquée « joint » par erreur puis annulée, sort de la liste « hors délai ». **Fini quand** : ces
  quatre mesures reviennent à l'état d'avant le geste ; test serveur.
- [ ] **L5S-265** (écran, reste de L5S-047) `relances/envoiFait.js::confirmerReporter` n'envoie que la date, l'heure
  et le mode : la note du report, que le serveur sait recevoir et rendre, n'a pas de champ à l'écran. **Fini quand** :
  le panneau « Reporter » a un champ de note, envoyé et relu sur la ligne ; test écran.
- [ ] **L5S-266** (mineur) « Annuler » d'un geste vide aussi la note du report sur l'étape (`cadence_touche.py:743, 746`),
  qui ne reste que dans l'historique. **Fini quand** : la note d'un report antérieur au geste annulé est gardée ; test.
- [x] **L5S-267** (reste de L5S-236) Prénoms : aucune garde n'a été ajoutée avec le retrait (982fd44228) ; restent le
  nom de fichier `messages_meryem.md` cité en `cadence_temps.py:331` et `cadence_visite.py:192`, et un prénom en
  `suite_touche.py:154, 1026`. **Fini quand** : une garde serveur refuse un prénom de l'équipe dans `apps/crm/cadence_*`,
  `suite_touche.py` et leurs textes servis ; les trois occurrences corrigées (le fichier renommé si rien d'autre ne le lit).
- [x] **L5S-268** (figer un choix) Un collègue de la même société, avec la portée et le rôle, peut annuler le geste
  d'un autre : c'est tracé mais aucun test ne le fige. **Fini quand** : un test dit le comportement voulu (autorisé et
  tracé au nom de celui qui annule), ou le fondateur tranche autrement.

- [x] **L5S-269** (COMPORTEMENT de texte, PR serveur 3b ; constat du relecteur de la 3a) Le mot « touche » reste dans
  des phrases SERVIES par le suivi hors des constantes déjà corrigées : refus de « Fait » et d'« Annuler »
  (`cadence_touche.py`, `cadence_reponses.py`), dont quatre vus dans de vraies réponses 409. **Fini quand** : une garde
  parcourt les réponses réelles des routes du suivi (refus 400/409 de « Fait », « Annuler », « Reporter », causes,
  motifs) et n'y trouve ni « touche » ni « cadence » ; les phrases sont réécrites (« étape », « relance », « suivi ») ;
  aucun nom interne (fichier, fonction, clé d'API) ne change.

- [x] **L5S-270** (COMPORTEMENT, PR serveur après la fusion du lot L5F-296 de la session fiche ; suite de L5S-263)
  La liste « Fiches passées au Froid » recevra les mises au Froid faites à la main, dont la raison est un CODE de
  `Lead.ParcRaison` (injoignable, pas_maintenant_sans_date, budget, trop_cher, concurrent, achete_ailleurs,
  non_proprietaire, pas_de_toit, technique, faux_numero, doublon, test, archive_odoo, liste_froide_sans_reponse).
  **Fini quand** : `controle_listes.mises_au_froid` sert toujours une phrase française (libellé du code, phrase du
  moteur inchangée, « autre raison » pour un code inconnu, jamais la clé brute) ; un test par code et un du repli.
  Forme convenue avec la fiche : `parquer_lead(..., ligne_controle=False)` par défaut, `True` pour les gestes d'une
  personne ; nos quatre appels du moteur ne changent pas ; fiche créée directement au Froid = aucune ligne.
  Limite convenue (28/12) : la mise au Froid automatique du recouvrement des devis expirés
  (`apps/ventes/domain/recouvrement.py:1127`, tâche planifiée, non bornée) n'écrit AUCUNE ligne ; elle ne paraît donc
  pas dans la liste. Libellés lus chez la fiche (`Lead.ParcRaison.label`) par une lecture publique, jamais par import
  de ses modèles.

## 28/12 : PR 1807 fusionnée (54c3bb6782) et relue

Relecteur neuf (opus) : correctifs retirés un à un pour voir les tests rougir, suites du suivi exécutées (1 691 verts
sur 1 693, deux rouges hors de la PR : un test de la fiche dépendant du fuseau du poste, un instable sous charge).
Cochées : L5S-257, 258, 261, et L5S-243 (son test n'est plus aveugle). Restent ouvertes : L5S-254 (→ L5S-271),
L5S-253 et L5S-259 (→ L5S-272, 273). Jugée par l'orchestrateur sur l'ERP d'essai en Directeur avant la file.

- [ ] **L5S-271** (COMPORTEMENT, reste de L5S-254 ; serveur puis écran) Le contrôle du suivi ne dit pas quelle portée
  il couvre : l'écran affiche à tous « Les chiffres portent sur les dossiers que votre compte peut voir. ».
  **Fini quand** : `GET relance-etapes/controle/` sert une clé de portée (mes dossiers / mon équipe / toute la
  société), décrite dans `controle_suivi.json` ; l'écran écrit la phrase correspondante ; un test par rôle
  (Commercial, Commercial responsable, Directeur) côté serveur et côté écran.
- [ ] **L5S-272** (COMPORTEMENT de texte, reste de L5S-253/259 ; touche des textes validés) Cinq phrases affichées
  disent encore « touche » : `relances/appelGuidance.js:691-692` et `:698` (épinglées à
  `docs/crm/messages_meryem.md:664-665`), `parcours_suivi.json:38` et `:42` (épinglées par l'empreinte du guide PDF
  de la commerciale, `apps/ged/tests_guide_suivi_a_jour.py`), `cadence_temps.py:463`. **Fini quand** : les cinq
  phrases sont réécrites sans « touche » ni « cadence », le texte validé et le guide (HTML et PDF, régénéré sur le
  poste avec Edge) mis à jour dans le même lot, et le test du lexique n'a plus de liste d'exceptions.
- [ ] **L5S-273** (test, reste de L5S-259) Le test du lexique des écrans ne monte que l'exemple `exemple` du contrat,
  pas `exemple_fixe_email` que la ligne affiche (`EnteteEtape.jsx:51-53`) ; le test serveur demandé par L5S-259
  n'existe pas. **Fini quand** : le lexique lit tous les exemples du contrat, et un test serveur parcourt les
  phrases servies (constantes et fonctions).

## 28/12 : PR 1808 fusionnée (6a781f1fb5) et relue

Relecteur neuf (opus) : code et tests de main lus, tests Django NON exécutés (CI verte), 701 tests écran sur 702
(l'échec est un test de la fiche qui dépend du fuseau du poste). Aucun défaut bloquant, aucun fichier interdit touché,
le golden de la fiche n'a que son commit 2df4965c10. Cochées : L5S-061, 063, 064 (son « fini quand » est prouvé ; le
reste de son texte → L5S-276), 065, 066, 067, 068, 069, 246, 249. Restent ouvertes : L5S-062 (→ 274), L5S-248 (→ 275),
L5S-259 (→ 272, 273). Écart de méthode : le commit 876b850e8d mêle déplacement et changement de règle ; le corps de la
PR inverse 066 et 067 et annonce « 26/27 requêtes » alors que les tests disent 20/21 (plafond 24).

- [x] **L5S-274** (COMPORTEMENT, reste de L5S-062) Fiche à deux étapes ouvertes avec une réponse du client notée :
  traiter l'une fait sortir l'autre de « Le client nous attend » (`file_suivi.py::annoter_reponses`). Le test actuel
  est aveugle (une étape par fiche, `.update()` en base). **Fini quand** : un test par les routes, avec deux étapes
  ouvertes sur la même fiche, prouve que la seconde reste classée tant que la réponse n'est pas traitée pour elle
  (ou la règle voulue est écrite et tenue) ; correction si le test est rouge.
- [x] **L5S-275** (test, reste de L5S-248) Le test de l'étape « joint » puis annulée ne vérifie que le GROUPE, avec
  une seule étape ; le RANG exigé par la tâche n'est pas prouvé. **Fini quand** : le test compare le rang de la ligne
  avant le geste et après l'annulation, parmi au moins trois étapes.
- [ ] **L5S-276** (COMPORTEMENT, reste de L5S-064) « Rendre l'heure de rappel annoncée au client » n'a aucun code.
  **Fini quand** : l'étape d'une arrivée du week-end sert l'heure de rappel annoncée, lue par l'écran, ou la phrase
  est retirée du cahier par décision écrite.
- [x] **L5S-277** (COMPORTEMENT mineur) `cadence_views.py::controle` : pour un compte hors rôle,
  `?liste=inventee&page=0` répond 200 en renvoyant la clé et la page, alors que le contrat dit « clé inconnue : 400 »
  (aucune fuite de données). **Fini quand** : même réponse 400 désignant le champ quel que soit le rôle, ou le contrat
  dit le cas ; test.
- [x] **L5S-278** (tests) Listes paginées du contrôle (`?liste=`) : la portée société et utilisateur est correcte à la
  lecture mais sans test d'isolation ni de budget de requêtes ; le test du schéma ne compare vraiment à la vue que
  `page` (`jours`, `owner` contre des valeurs écrites, `liste` presque tautologique, `segment` absent).
  **Fini quand** : un test d'isolation à deux sociétés et deux portées par liste, un budget de requêtes par page, et
  le test du schéma tire ses bornes de la vue pour les cinq paramètres.

## 28/12 : relecteur neuf de la refonte de la file (PR 1810, tête 5a77256ce6)

Aucun défaut bloquant. Défauts non bloquants, pour la PR écran suivante (groupe 5) :

- [ ] **L5S-279** (COMPORTEMENT, écran) `/crm/cockpit-equipe` ouvert par un compte que le serveur refuse (403) affiche
  « Vous ne dirigez aucune équipe commerciale. » au lieu du refus. Le serveur (`crm/dispatch_views.py:261-268`,
  `IsAnyRole`, décision dans `crm/cockpit_equipe.py::cockpit`) sert un responsable d'équipe même sans droit de lecture
  du CRM : on NE pose donc PAS la garde de route (la fiche a retiré sa L5F-303). **Fini quand** : l'écran distingue
  « refusé » (403, phrase qui dit qui peut voir la page) de « aucune équipe dirigée » (`equipe: null`), test pour
  chacun ; essayé sur l'ERP d'essai avec un compte sans droit.
- [ ] **L5S-280** (écran) Ligne d'une relance faite : « Annuler » flotte sous un grand vide, la rangée des gestes
  restant réservée (vu à 390 px). **Fini quand** : la ligne faite n'a plus de rangée vide, capture à 390 et 1440.
- [ ] **L5S-281** (écran) Bande vide d'environ 477 px sous le contenu de `/crm/relances` à 1440 et 1920.
  **Fini quand** : mesure au navigateur, plus de vide sous la dernière section, captures.
- [ ] **L5S-282** (accessibilité) Après « Reporter » puis « Annuler » du panneau, le focus est perdu.
  **Fini quand** : le focus revient au bouton « Reporter », test.
- [ ] **L5S-283** (contraste) Trois textes sous 4,5 : « Voir le suivi » (1,89), pourcentages du cockpit d'équipe
  (3,03), « Segment non renseigné… » du script d'appel (2,75). **Fini quand** : au moins 4,5 mesuré, et le test de
  contraste de la coque les couvre. (Les deux premiers partent dans la poussée de correction de la PR 1810.)
- [ ] **L5S-284** (libellé) Le même geste s'appelle « Passer » dans le menu et « Sauter » dans la ligne.
  **Fini quand** : un seul mot, celui de la maquette, partout ; test du lexique.
- [ ] **L5S-285** (écran, téléphone) Bande de filtres : « Tâches » tranché, « E-mails » hors écran, aucun indice de
  défilement. **Fini quand** : un indice visible de défilement ou une bande qui tient, capture à 390.
- [ ] **L5S-286** (MAQUETTE, restes de la refonte) Section « Fait aujourd'hui » ; Contrôle et Équipe au-dessus de la
  file en disposition étroite ; les trois gestes de « Prochaine action » ; ligne ouverte en bleu nuit ; rail à quatre
  entrées (Relances, Contrôle, Équipe, Leads) avec l'écran « Contrôle », aujourd'hui absent (notre entrée « Suivi
  des relances » mène à une seconde file) ; cockpit d'équipe non refait (titres collés au bord, tableaux coupés à
  390, titre en double). **Fini quand** : chaque point jugé FIDÈLE contre la maquette à 1440, 1279 et 390 par un
  relecteur neuf, captures côte à côte.
- [ ] **L5S-287** (processus) Contrôles d'avant ouverture d'une PR écran : `node --test "src/**/*.test.mjs"` complet
  (4 540 tests), que ni vitest ni les gardes du dépôt ne jouent ; la PR 1810 a ouvert rouge faute de l'avoir joué.
  **Fini quand** : la commande est dans la liste des contrôles de la session écran et citée dans chaque corps de PR.

## 31/12 : thème sombre des écrans du suivi (réponse de Reda relayée par la session « fiche »)

- [ ] **L5S-288** (COMPORTEMENT, écran) Reda, le 31/12, dans la session de la fiche, sur l'écart « `/crm/relances` reste
  clair quand l'ERP est en sombre, la liste des leads est sombre » : « i have 2 themes in my ERP sombre and clair....
  they both should exist ». Lu ainsi par la fiche : chaque écran suit le thème choisi. Cela REVIENT sur le choix du
  28/12 (coque du suivi toujours claire, commit 12390dede1 de la PR 1810). À faire confirmer par Reda dans la session
  du suivi avant de construire (réponse relayée, pas donnée ici). **Fini quand** : la file, le cockpit et le cockpit
  d'équipe ont un rendu sombre construit sur les jetons communs (`docs/audits/l5-crm-commun/jetons-maquette.css`),
  aucun texte sous 4,5 de contraste mesuré dans les deux thèmes à 1440, 1279 et 390, le test de contraste de la coque
  couvre les deux thèmes, la garde « aucune couleur écrite » retrouve sa rigueur (plus de bloc de valeurs claires en
  `rgb()`), captures des deux thèmes jugées sur l'ERP d'essai. Capture de l'écart, hors dépôt :
  `C:/dev/taqinor-pile-revue/preuves-crm-fiche/essai-liste/100-sombre-relances.png`.
  CONFIRMÉ par Reda dans la session du suivi le 31/12 (outil de question) : D-SUIVI-20.

## Tâches nées des réponses du fondateur du 31/12/2026

- [x] **L5S-289** (COMPORTEMENT, serveur, D-SUIVI-19) « Annuler » un geste de suivi : seuls son auteur et son responsable le
  peuvent ; un collègue de la même équipe reçoit un refus qui dit pourquoi. Remplace l'état figé par L5S-268.
  Fini quand : un test nommé joue auteur (accepté), responsable (accepté), collègue de l'équipe (refusé), autre société (introuvable).
- [x] **L5S-290** (COMPORTEMENT, serveur, D-SUIVI-21) Un rappel manuel en retard compte dans le retard par fiche, comme une
  étape en retard. Fini quand : un test nommé du contrôle du suivi rougit si le rappel manuel est ignoré.

## 31/12 : défauts trouvés par la relecture après fusion de la PR 1810 (relecteur neuf, opus)

- [ ] **L5S-291** (COMPORTEMENT, écran, L5S-139) `LigneSuivi.jsx::catalogue` : un appel ou un WhatsApp à 7 jours ouvrés de
  retard affiche la même ligne qu'à l'heure ; « Noter » et « Confier » ne sont offerts nulle part ;
  `gestesLigne.test.jsx:133` fige le contraire du cahier. Fini quand : le test nommé joue la ligne à l'heure et en vieux
  retard (5 jours ouvrés, D-SUIVI-8) et rougit si les gestes du cahier manquent.
- [ ] **L5S-292** (écran) « Prochaine action » (`ColonneSuivi.jsx::actionDeLigne`) : « En retard » écrit en dur, le nombre
  de jours jamais passé. Dépend du serveur (`jours_ouvres_retard` n'est pas servi). Fini quand : la ligne et le bloc
  disent le même retard, prouvé par un test sur une réponse du contrat.
- [ ] **L5S-293** (écran, L5S-140) `LigneDepliee.jsx` : le montant du devis et l'étape de la fiche ne sont jamais lus,
  même servis. Fini quand : un test rougit si l'un des deux n'est pas affiché quand il est servi (montant : attend L5S-072).
- [ ] **L5S-294** (écran, téléphone, L5S-134) Première ligne à 442 px pour 420 permis à 390 px : corriger, ou écrire
  l'exception dans L5S-134 avec l'accord de Reda. Fini quand : mesuré sur l'ERP d'essai à 390.
- L5S-283 s'étend : 7 autres textes à 1,89 ou 3,03 de contraste, dont `CrmCockpit.jsx:64` et
  `RelancesDuJourWidget.jsx:202` (liste dans le rapport de relecture).
- Preuves manquantes relevées (tâches laissées NON cochées) : L5S-208, 209, 211, 134, 136 (retirer la coupe à 50 lignes
  du cockpit ne fait rougir aucun test), 138, 139, 212, 140 EN PARTIE ; L5S-251 NON PROUVÉ
  (`frontend/e2e/suivi-telephone.spec.js` jamais joué, cité par aucun flux CI).

