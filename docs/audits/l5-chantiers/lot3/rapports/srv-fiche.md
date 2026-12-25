# Rapport du lot `srv-fiche` (24/12/2026, branche `lane/l5ch3-srv-fiche`)

> **PC8-01 : CORRIGÉ pour la date de POSE (les deux trous de `jours_reels.py`), commits `5d11550dbc`, `6544c0f300` et `e5c55e48cd` ; tests par la route de la page du client, `tests_suivi_client.py` : `test_trou_1_pose_sans_date_prevue_terminee_en_retard_aucune_date`, `test_trou_2_faite_et_cliquee_le_lendemain_du_jour_prevu`, `test_pose_pointee_il_y_a_huit_jours_statuts_cliques_aujourd_hui`. Les AUTRES dates de la page peuvent encore venir d'un clic (points 1 à 3).**
>
> État de la CI, lu le 24/12 : à `f3ea402f85` le lot 3 des tests serveur était ROUGE (2 erreurs, dont le trou 1) et cinq autres annulés ; la correction `e5c55e48cd` n'y était pas encore. Elle est dans `caeb8a1a2d`, dont la CI était en cours à l'écriture de cette ligne : le trou 1 reste à confirmer vert.
>
> Reste, à inscrire au plan (rien n'est commencé) :
> 1. Page du client : « Mise en service », « Réception avec vous », « Matériel commandé » et « Dossier complet », avec leurs nouvelles, prennent le jour du clic quand aucune date n'est saisie (`services._stamp_statut_dates`, sinon le journal par `entete_chantier._date_atteinte`).
> 2. Page du client : la nouvelle « Votre pose est planifiée. » est datée du passage à « Planifié » au journal (`suivi_client.nouvelle_de_planification`).
> 3. Page du client : le compte rendu, dans les documents, est daté de `date_realisee`, remplie au clic « Terminée » (`suivi_client._documents`).
> 4. Écran `SuiviClient.jsx::avecLeJourDeLaPose` : date l'étape « Pose » avec `pose.date_debut` même quand le serveur sert `date` à `null` ; doit dire « prévue » et afficher `pose.periode`.
> 5. `date_pose_reelle` saisie le jour même du clic « Installé » : écartée comme une estampille, faute de marque qui les distingue.
> 6. Dates affichées des chantiers 74, 75 et 77 : à rejouer sur la pile.

> **En tête, 24/12/2026 : date fausse du début de pose sur la page du client (régression du tour 8), corrigée, tests NON LANCÉS.** La fonction `debuts_reels_de_pose` venait du commit `fbe24b2dbb` (« Début réel de pose : la carte, la fiche et la page du client lisent la même fonction en lot ») ; corrigée ici à la demande de l'orchestrateur, règle dans `installations/jours_reels.py`.
> - Cause, lue dans le code : sans journée faite, le début se repliait sur le jour du passage à « En cours » noté au journal. Repli supprimé de `selectors_lot` et de `entete_chantier._date_atteinte` ; le test qui le figeait est retiré.
> - Ordre, durci après la contre-vérification : (a) arrivée POINTÉE d'une intervention de pose, (b) date de pose réelle saisie, (c) date prévue, dite prévue. `date_realisee` et le statut d'une intervention ne sont plus jamais des sources.
> - Pose finie sans (a) ni (b) : `pose.periode` = « pose prévue le 10 déc. — terminée », étape « Pose » sans date, pas de « La pose a commencé. ». Sans aucune date : tout à `null` côté client, « à renseigner » sur la frise du bureau.
> - Précision ajoutée : le système remplit seul `date_pose_reelle` au clic « Installé ». Une valeur égale au jour de ce clic au journal n'est pas retenue. Limite : une vraie saisie datée de ce même jour est écartée aussi.
> - Effet à connaître : une équipe qui ne pointe pas son arrivée laisse la pose « prévue », même « En cours », jusqu'à la saisie de la date réelle.
> - Tests par la route de la page du client (`tests_suivi_client.py`) : `test_pose_pointee_il_y_a_huit_jours_statuts_cliques_aujourd_hui`, `test_trou_1_pose_sans_date_prevue_terminee_en_retard_aucune_date`, `test_trou_2_faite_et_cliquee_le_lendemain_du_jour_prevu`. Les tests carte, matériel et prochaine action qui dataient une pose par son statut pointent maintenant l'arrivée.
> - **Rouge de CI du trou 1 (`KeyError: 'suivi_client'`) : défaut du produit, corrigé, test non relancé ici.** La route rendait 404 : `Intervention.lien_client_expire` éteignait le lien dès « Terminée » quand l'intervention n'a pas de date prévue (règle APUB35, tâche cochée d'accès public). **APUB35 est donc restreinte** : une POSE sans date suit la règle des poses datées (servie jusqu'à la réception, plus un jour ; éteinte si le chantier est réceptionné sans aucune date) ; toute autre intervention sans date expire toujours à « Terminée ». `tests_xfsm7_lien_client.py::test_sans_date_prevue_expire_a_la_cloture` le dit pour les deux cas. Le trou 2 n'est pas concerné : sa pose est datée, le lien reste servi.
> - Les chantiers 74, 75 et 77 n'ont pas été relus : leurs données ne sont pas accessibles d'ici. À rejouer sur la pile.
> - Écran à faire : `SuiviClient.jsx::avecLeJourDeLaPose` date l'étape « Pose » avec `pose.date_debut` même quand le serveur sert `date` à `null` ; il doit alors écrire « prévue ». Aucun écran ne lit encore `pose.periode` : la phrase est servie, pas affichée.
> - Reste, non touché : pour le client, « mise en service », « réception » et « matériel commandé » sans date saisie prennent encore le jour du clic ; « Votre pose est planifiée. » est datée du passage au journal.

**Aucun test Django n'a été lancé** (ni Django ni base dans cette session) : chaque test est écrit, « non lancé ». Contrôles relancés sur la branche entière, sorties : flake8 (120) et py_compile sans erreur ; `lint-imports` « Contracts: 22 kept, 0 broken » ; `check_forme_code --base origin/main` « OK — forme du code conforme (C20) » ; `check_ownership` « OK — 20595 fichiers » ; `check_api_shapes` « OK : 369 endpoint(s) » ; `check_tenant_isolation`, `check_fk_scoping`, `check_api_contract`, `check_action_permission_override` OK. `check_openapi_schema` : non exécutable ici (« No module named 'django' »).

- **Contrats** : `6026f672` (premier commit), puis `093523d6` (retrait) et l'ajout photo / origine d'une réserve.
- **ACHT1501** `b0c23c68` civilité ; **ACHT1502** `d99fd9bb` téléphone du conseiller. Pour `srv-terrain` (`suivi_client.py`) : `entete_chantier.salutation_client(inst)` → {civilite, prenom, nom, appel} et `conseiller_du_chantier(inst)` → {prenom, nom, telephone} ou `None`.
- **ACHT1503** `9dac1bd5` : 15 champs `*_nom` de `serializers.py` servent un nom.
- **ACHT1503, suite** (autorisée par l'orchestrateur, après fusion de `dev-l5-chantiers-lot3`) `8ecde1df76`, `7bca75008e`, `4303aa3a11`, `43ef23b76a`, `d3576e2127`, `5b890c1b2a` : les douze fichiers listés passent par `nom_personne` (à l'écran : GPS, planning, charge, conflits, camionnettes, Gantt, tableau par technicien, photos, synthèse, assistant, export Excel, bon d'assemblage) ou `nom_personne_trace` (journaux enregistrés : ordre d'assemblage, suppression de preuve). Explorateur (`bi_datasets.py`) : même règle en SQL, `nom_client.nom_personne_sql` ; deux homonymes y forment un seul groupe, et un filtre enregistré sur un identifiant ne trouvera plus rien. Assertion alignée : `tests_ntdata4_bi_datasets.py` ; tests ajoutés : règle SQL, export, plus aucun `username` dans neuf modules. **Tests non lancés.** Contrôles : flake8, py_compile, lint-imports (22 kept, 0 broken), check_forme_code OK.
- **Vu, non corrigé** : la recherche des chantiers (`views/installation.py`, `search_fields`) cherche l'installateur par son identifiant, pas par son nom (rien n'est affiché).
- **ACHT1504** `346ddffb` : `last_name` et `nom` ajoutés, clés d'avant gardées. Une vingtaine de lecteurs dans `frontend/src` ; celui qui écrit « homonyme N sur M » est `PlanificationPage.jsx` (lot planning) : il doit lire `nom`.
- **ACHT1505** `7b3169a1` : une entrée par jour, par vente et par sens ; journal enregistré intact.
- **ACHT1506** `28bd1467` : cinq comptes nommés. Une base déjà semée garde deux « Youssef Technicien » (un nom déjà saisi n'est pas touché).
- **ACHT1507** `83157358`, **ACHT1508** `673e49e9`, **ACHT1509** `d9f34659` et `f4a388efde` : route `GET chantiers/<pk>/reception/`. Chaque réserve dit son `intervention` (`null` = posée sur le chantier ; un seul modèle `Reserve`, donc aucun identifiant en double). Photo : `POST chantiers/<pk>/reserves/<rid>/photo/`. Note dictée sur une réserve du chantier : limite du modèle (`VoiceMemo.intervention` obligatoire), non servie.
- **ACHT1510** `085909c0` : dépensé à ce jour (Directeur qui voit les achats seulement), pourcentage de l'échéance, puissance de l'onduleur, date de « Signé », conditions « avec le client » / « tout est payé ». La note d'accès du site était déjà servie (`client_site.acces`). Réceptionné ou Clôturé atteint sans aucune date en base reste `null`.
- **ACHT1528** `bb1ac2ee` : `POST chantiers/<pk>/reserves/<rid>/retirer/` {motif}, droits, passe-outre du Directeur et journal écrits. Champs et migration `0145_retrait_reserve` (lot `srv-terrain`) désormais réunis dans la branche.
- **ACHT1904** (`clients_sans_nouvelle`) : porté par `srv-syntheses` ; présent sur `origin/lane/l5ch3-srv-syntheses` (`synthese_chantiers.py`).
- **À faire à l'intégration** : régénérer `docs/openapi-schema.yml` (trois routes neuves) ; méthodes de `installationsApi.js` à écrire par le lot `reception`. Fichier partagé touché : `urls.py`. Assertions de nom alignées dans `tests_field_capture.py` (module de `srv-terrain`), `tests_xmfg14_gamme.py`, `tests_program_tache.py`. Gel et `test_regime.py` non modifiés, non lancés ; aucune migration.
- **À juger à l'écran** : textes du fil regroupé, « 2 onduleurs 12 kW au total », civilité devant le nom, en-tête et réserves de la Réception.

## Suite de la critique adverse (24/12/2026)

- **Bloquant, ACHT1528, corrigé** : une seule définition d'une réserve ouverte, `selectors_recette.filtre_reserves_ouvertes` (statut « ouverte » ET non retirée). Passent par elle : remise au client, réception définitive, « conforme avec réserves », PV industriel et portail (tous deux par `services.reserves_ouvertes`, aucun fichier de `documents` ni de `portail` à toucher), carte de la liste, compteur d'intervention (liste et fiche), ticket SAV résolu. Le compte rendu d'intervention, PDF et lien public, ne cite plus une réserve retirée. `GET chantiers/{id}/reserves/`, le bloc `reserves` de la recette et `GET interventions/{id}/reserves/` servent `retrait` ({le, par, motif} ou `null`) ; contrats `recette_ci.json` et `op_terrain_en_ligne.json` complétés, `docs/api-contracts.md` régénéré.
- **Sérieux, ACHT1528, corrigé** : lever, résoudre, rouvrir, modifier et générer un devis de réparation répondent 409 « Réserve retirée le JJ/MM/AAAA (saisie par erreur) : … impossible. ». Un ticket SAV résolu laisse la réserve retirée intacte et lève les autres.
- **Sérieux, ACHT1510, corrigé** : `depense` et `source` nuls dès qu'un article consommé est sans prix d'achat ou hors catalogue (sans repli sur le matériel sorti), et dès qu'un article sorti du stock est sans prix d'achat. Second défaut trouvé au passage et corrigé : un article sorti mais absent de la nomenclature était ignoré, donc le total était partiel. À savoir : une prestation du catalogue à prix d'achat 0, si elle est sortie ou consommée, donne aussi « à renseigner ».
- **Tests** : `tests_reserve_retiree.py` (neuf, dont « une réserve bloquante retirée n'empêche plus la remise ni la réception définitive » et un test par geste), six tests du « dépensé » dans `tests_argent_chantier.py`. **Aucun lancé** (Django absent).
- **À router, écrans** : `ChantierGateTimeline.jsx` (l. 218, 328-341) et `InterventionCapturePanels.jsx` (l. 682-686) ne lisent que `statut` : une réserve retirée y paraît encore « Ouverte », avec un bouton que le serveur refuse désormais. Ils doivent lire `retrait`.
- **À router, serveur** : le coût réel et la marge de `GET chantiers/{id}/cout/` comptent toujours 0 pour un article sans prix d'achat ou hors catalogue (`services.compute_chantier_cout`).
- **CI (24/12, garde `check_tests_source_regex`)** : les deux tests `test_acht1503_*` de `tests_fil_chantier.py` exécutent désormais les quinze champs et treize lecteurs au lieu de lire le code source ; un troisième test du même genre, retiré de `tests_reserve_retiree.py` (la règle y est déjà vérifiée lecteur par lecteur). Non lancés (Django absent).

## Verdict du tour 2 sur la Fiche (24/12/2026)

**Tests écrits, non lancés** (Django absent). Contrôles sur la branche entière : flake8 et py_compile des fichiers touchés sans erreur ; `lint-imports` « Contracts: 22 kept, 0 broken » ; `check_api_shapes` « OK : 395 endpoint(s) » ; `check_forme_code --base origin/main`, `check_tests_source_regex`, `check_api_contract`, `check_action_permission_override`, `check_platform`, `check_except_larges`, `check_ownership`, `check_tenant_isolation` OK.

- **F1, corrigé** `1755338e1a`. Aucun commit n'a retiré le geste : « Confirmer la pose » est né avec `geste: null` (`54de3e0023`, ACHT1902). Au tour 1, l'action servie était « Poser le 28 déc. », geste « Ouvrir le planning » (`verdicts-1/Fiche.md`, écart 1). Servi maintenant : `envoyer_rappel_whatsapp` au bureau, `null` au Technicien. Si le client a proposé une autre date, le geste est `replanifier_prevenir` : on ne lui rappelle pas la date qu'il refuse.
- **`lien-whatsapp`, 403 au Responsable, corrigé** (même commit). L'action n'était pas listée dans `get_permissions` et tombait sur le repli « administrateur seulement ». Fichier : `views/installation.py`, du lot `srv-regles`, comme `prochaine_action.py` et `tests_prochaine_action.py` ; une ligne modifiée. Bouton et route suivent les mêmes conditions (`permissions.peut_ecrire_au_client`) : palier Responsable, `installation_gerer`, pas le Technicien. « Technicien responsable » les remplit, il a donc le geste et la route : à trancher si le bureau doit l'exclure.
- **T1, corrigé** `ad0f1d1d85`. La cinquième condition n'était pas retirée exprès et n'est pas un montant : le serveur en servait quatre à tous, l'écran ajoutait « Le client a confirmé » pour le bureau seulement. Le serveur la sert à tous, mêmes mots, comptée (« 4 sur 5 ») ; non masquée, puisqu'elle ne porte ni montant ni coordonnée. Elle reste hors de `ok`, que lisent la synthèse, le planning et le matériel. Contrat : `exemple_client_a_confirmer` ajouté, exemples existants inchangés.
- **G3, corrigé** `a6a6c2b26c`. Une lecture, `entete_chantier.equipes_des_chantiers`, pour l'en-tête, le bloc, la carte et la Réception. Effet voulu : avant la pose, l'équipe d'une simple visite n'est plus annoncée comme équipe de pose. `carte_chantier.py` est du lot `srv-syntheses`.
- **Reste pour `srv-syntheses`** : `materiel_chantiers.py` (l. 325) lit encore `equipe_de_pose`. Un chantier à venir dont la pose a une équipe mais pas de date y dirait « équipe à choisir » quand la fiche nomme l'équipe. Remplacer par `equipes_des_chantiers(a_venir + en_pose, retenues)`. Fichier non touché.
- **G4, corrigé** `c4b6858569`. « Terminer la pose » : `geste: null`, l'écran dit « À faire par le responsable du chantier. ». Aucun geste de la liste fermée ne termine une pose ; un vrai bouton demanderait une clé neuve et l'écran.

**Clés nulles sur 69.** La base de la pile n'est pas lisible d'ici : ce qui suit vient du code, du semis du dépôt et des relevés d'écran. Les quatre clés sont servies dès que leur source existe ; aucun code à changer.

| Clé | Source lue | Donnée en base pour 69 |
|---|---|---|
| puissance onduleur | `ond_ac_kw` de la fiche technique du produit | `seed_demo` crée « Onduleur hybride 5kW » sans fiche technique : absente si la pile vient de ce semis, **non vérifié**. Le nom du produit n'est pas lu comme une puissance. |
| civilité | `Lead.civilite` du lead du chantier | **non vérifié** |
| suivi par, téléphone | `Lead.owner` et son `phone_number` | **non vérifié** ; `null` si le chantier n'a pas de lead ou le lead pas de commercial |
| accès | `acces_instructions`, `horaires_acces` du chantier | vide : champ « Consignes d'accès » vu vide au tour 1. « Portail : sonner deux fois » était une note libre du fil, pas ce champ. |

Pour juger le rendu rempli, semer sur 69 : un lead avec civilité et commercial (avec téléphone), une consigne d'accès, et la fiche technique de l'onduleur.

### Fusion avec la tête du lot 3 (24/12/2026) : ce qui est gardé de chaque côté

Trois fichiers en conflit ; les deux intentions sont gardées. **Aucun test Django lancé** (Django absent, et aucun test de ces modules ne tourne sans base). Relancés sur l'arbre fusionné : flake8 (`apps/installations`, migrations exclues) et compilation sans erreur, `lint-imports` « 22 kept, 0 broken », `check_api_shapes` « OK : 395 endpoint(s) ».

- `carte_chantier.py` : de `srv-syntheses`, la mise en service prévue, la tranche réellement due, les réserves et numéros de série, `etat_de_la_fiche`, `user` transmis ; de `srv-fiche`, l'équipe lue par `equipes_des_chantiers`.
- `prochaine_action.py` : de `srv-syntheses`, la clé `mettre_en_service` et la tranche due nommée ; de `srv-fiche`, le geste WhatsApp du bureau, la cinquième condition servie, « Terminer la pose » sans geste.
- `tests_prochaine_action.py` : tous les tests des deux côtés. Le cas « solde dû non facturé » du tableau reste retiré, comme l'a fait `srv-syntheses`, qui l'a remplacé par son propre test.
- **Deux contradictions que git ne signalait pas** : mon test attendait un chantier non confirmé dans « Prêts à poser » ; il suit maintenant la règle de `srv-syntheses` (exclu à 4 sur 5, compté à 5 sur 5). Et `test_pret_a_poser_compte_la_confirmation_du_client_comme_la_fiche` (`tests_synthese_chantiers.py`, lot `srv-syntheses`) ajoutait lui-même la cinquième condition : il aurait lu « 4 sur 6 » ; il lit maintenant `nombre_ok` et `total` servis.
- `pret_a_poser.ok` reste sur les quatre conditions qui dépendent de nous ; la synthèse exige en plus la confirmation.
- **Pour `srv-syntheses`** : `_poses_du_jour_sans_equipe` lit `equipe_de_pose`, comme `materiel_chantiers.py` (maintenant l. 397). Même cas étroit que ci-dessus (pose avec équipe mais sans date).
- **Non faits, demandés par le rapport de `srv-syntheses`** : servir l'état de la carte sur la fiche (`etat_fiche`), `reserves_ouvertes` et `series_onduleur` dans `serializers.py`, et ajouter `mettre_en_service` au contrat de la fiche.

### Critique « serveur-syntheses-tour2 » : S3, M1, S1 (24/12/2026)

**La tête critiquée (`66e0717f77`) ne contient pas la fin de cette branche.** `git merge-base --is-ancestor` : `ad0f1d1d85` (cinquième condition), `a6a6c2b26c` (équipe unique) et la fusion `333239dbf` en sont absents ; seul `1755338e1a` y est. **La branche est à replier.** Le fichier de critique n'était pas encore poussé : travail fait d'après le message reçu. **Aucun test Django lancé** (Django absent).

- **S3, deux règles d'équipe : déjà corrigé par `a6a6c2b26c`, rien changé.** En-tête, « Date et équipe », carte et Réception lisent `entete_chantier.equipes_des_chantiers` ; `equipe_de_pose` n'en est que la première étape. Test : `test_une_seule_equipe_en_tete_dans_le_bloc_sur_la_carte_et_a_la_reception`. Lisent encore `equipe_de_pose` seule, hors lot : `materiel_chantiers.py` et `synthese_chantiers._poses_du_jour_sans_equipe`.
- **M1, « 4 sur 4 » au Technicien : déjà corrigé par `ad0f1d1d85`, rien changé.** La fiche sert les cinq conditions, comptées pour tous les rôles ; l'écran ne rajoute pas la sienne quand elle est servie (`PretAPoser.jsx`, `dejaServi`). La synthèse et la fiche lisent la même `preparations_chantiers`, donc la même confirmation. Test par rôle, synthèse comprise : `test_la_reponse_du_client_est_la_cinquieme_condition_pour_tous_les_roles`. Restent sur quatre points : `pret_a_poser.ok` (ce qui dépend de nous), et la fiche quand il n'y a rien à confirmer (pas de date, date passée, pose commencée).
- **S1, l'état de la fiche : fait.** Nouvelle clé de détail **`etat_fiche`** = `{niveau, libelle}`, rendue par `carte_chantier.etat_de_la_fiche`, donc l'`etat_carte` de la liste ; `null` si annulé. Aucune clé ne m'avait été donnée et aucune branche n'en servait : le nom est celui proposé par le rapport de `srv-syntheses`. Contrat `chantier_pret_a_poser.json` complété (avec `mettre_en_service`). Tests : égalité carte / fiche vérifiée dans chaque cas de parité, plus `test_etat_servi_par_la_fiche_est_celui_de_la_carte`.
- **Reste à faire hors lot** : `BandeauChantier.jsx` ne lit que `retard` et doit afficher `etat_fiche`, sans quoi « À l'heure » reste à l'écran ; régénérer `docs/openapi-schema.yml` (clé ajoutée).
- **Coût** : la fiche relit les faits une seconde fois pour cette clé (nombre de requêtes fixe, non mesuré).

Contrôles sur l'arbre final : flake8 et compilation sans erreur ; `lint-imports` « 22 kept, 0 broken » ; `check_api_shapes` « OK : 395 endpoint(s) » ; `check_api_contract`, `check_tests_source_regex`, `check_tenant_isolation`, `check_except_larges`, `check_ownership` OK.

### Verdict du tour 3 sur la Fiche (24/12/2026)

**Aucun test Django lancé** (Django absent). La base de la pile n'est pas lisible d'ici ; `verdicts-3/Fiche.md` n'était pas encore poussé.

1. **T3-F6, pose commencée : fait.** `equipe_pose` gagne `commencee` (vrai à « En cours ») et `jour` = `{n, total}` ou `null`. `date_debut` devient le premier jour de la pose. Calcul de la carte, réutilisé tel quel (`carte_chantier.pose_commencee` → `_ajouter_jours_de_pose`). « Date et équipe » et la Réception disent la même date. Sans pose aujourd'hui, `jour` vaut `null` et le début reste. Après « Installé », la règle est inchangée : une pose de plusieurs jours y dit encore son dernier jour.
2. **Fil « pose prévue le 24 décembre » : défaut du code, corrigé.** Passer à « Planifié » un chantier sans date écrivait le jour du clic dans `date_pose_prevue` (`services._STATUT_DATE_FIELD`), et le journal le notait. Cela explique une même date sur 69, 72 et 75 ; non vérifié sur leurs lignes. « Planifié » n'écrit plus aucune date. **(Annulé le même jour : l'estampille est gelée, voir la section suivante.)** **Effet à connaître** : un chantier passé à « Planifié » sans date reste sans date, et la fiche demande de la fixer.
   Il manquait aussi une ligne après un changement de date : le fil disait « Intervention modifiée : Pose ». Il dit maintenant « Pose : rendez-vous déplacé du 24 déc. au 28 déc. », annulation du déplacement et déplacement en masse compris, et une intervention ajoutée porte sa date.
   **Non corrigé** : les dates et lignes fausses déjà en base restent (pile, et peut-être production) ; les réparer demande une liste montrée à Reda. Déplacer une pose de chantier par l'agenda (`apps/reporting/calendar.py`, type `pose`) n'écrit toujours aucune ligne au fil : hors lot.
3. **Jalons « Signé » : la date est servie, l'écran lit ailleurs.** `ChantierTimeline.jsx` lit le champ brut `date_signature`, vide sur ces chantiers ; `frise[signe].date` a une date. Ajout : à défaut de `date_signature`, l'acceptation du devis lié passe avant le journal et la date de création. **À faire par l'écran** : lire `frise` pour « Signé ».
4. **Technicien et « Émettre » : aucun 403 ajouté, décision contraire de Reda.** D-CHL5-22 (`docs/audits/decisions.yml`, réponse du 23/12/2026) : « le Technicien émet, version sans montant » pour la livraison et la réception. Le serveur accepte donc le technicien responsable (`test_d_chl5_18_emis_remis_et_signe_par_le_lien_sans_montant`). Il refuse déjà en 403 le contrat et le quitus, et tout acte d'un chantier hors de sa portée d'écriture ; `peut_emettre` suit les mêmes règles. Pour changer cela, il faut une nouvelle réponse de Reda.

Fichiers d'autres lots touchés : `services.py`, `activity.py`, `planification_pose.py`, `views/intervention.py`, `carte_chantier.py`, `prochaine_action.py`, `tests_acht_replanifier.py`. `docs/openapi-schema.yml` : non régénéré. Six copies mortes de `_STATUT_DATE_FIELD` restent dans `views/` (aucun appel trouvé).

Contrôles : flake8 et compilation sans erreur ; `lint-imports` « 22 kept, 0 broken » ; `check_api_shapes` « OK : 395 endpoint(s) » ; `check_api_contract`, `check_tests_source_regex`, `check_tenant_isolation`, `check_except_larges`, `check_ownership`, `check_platform`, `check_stages`, `check_forme_code` OK.

### Gel K10 : l'estampille de « Planifié » est remise (24/12/2026)

**Mon erreur** : en retirant l'estampille, j'ai changé un comportement gelé (`test_gel_l5_chantiers.py:507`) sans relire ce test en entier. La ligne est remise, le gel n'est pas touché. **Aucun test Django lancé** ici : la CI doit confirmer.

- **Estampille** : passer à « Planifié » pose de nouveau le jour du clic dans `date_pose_prevue` quand elle est vide. En plus, `custom_data['date_pose_estampillee']` retient cette date (clé interne, non modifiable par PATCH, comme `date_reception_defaite`). Aucune migration.
- **Lecture** : tant que le champ porte encore cette date, `date_de_pose.date_saisie` dit « aucune date ». La fiche, la carte, la frise, « Prêt à poser ? », le retard, le planning (« À placer »), le « jour N sur M » et la page client suivent, en Python comme en SQL. L'API du chantier sert `date_pose_prevue` à `null` dans ce cas. Une date saisie, même égale au jour du clic, redevient une vraie date.
- **Fil** : « Chantier passé à Planifié, date de pose à fixer », ou « …, pose prévue le 28 nov. » quand une intervention de pose est datée. Plus de ligne « Date de pose prévue : — → jour du clic ».
- **Effet à connaître** : un chantier « Planifié » sans pose fixée apparaît dans « À placer » et n'est plus « en retard » dès le lendemain du clic.
- **`KeyError: 'date'`** (`tests_prochaine_action.py`) : la fabrique du test était incomplète. `faits_des_chantiers` sert toujours `date` ; `'date': None` ajouté au test, code inchangé.

**À dire à Reda** : passer un chantier à « Planifié » sans date enregistre le jour du clic comme date de pose prévue. C'est faux métier. Le comportement est gelé : le changer demande sa décision.

**Lisent encore le champ brut, donc le jour du clic** (hors demande, non corrigés) : le contrat du chantier (`apps/documents/contrats/contenu.py:1416`, le plus gênant), le calendrier, son flux et la carte (`apps/reporting/calendar.py`, `geo.py`), les rappels (`apps/notifications/sweeps.py`, `installations/tasks.py`), l'export (`apps/dataimport/exports_view.py`), l'assistant (`selectors_assistant.py`), le Gantt et le « prêt » de `services.py:2213`. Les chantiers estampillés AVANT ce correctif n'ont pas la marque : leur date reste lue comme une vraie date.

### `date_pose` servie au détail comme à la liste (24/12/2026)

**CI rouge, ma faute** : mon test lisait `date_pose` sur le détail, qui ne servait cette clé qu'à la liste. `serializers.py` est au brief de `srv-fiche` : corrigé ici, test gardé tel quel. **Aucun test Django lancé** (Django absent) : la CI doit confirmer.

- Le détail (et les réponses de création et de modification) sert `date_pose`, égale à la carte de la liste et à `equipe_pose.date_debut` : règle unique `carte_chantier.date_de_pose_dite`. Aucune requête de plus : la valeur vient du calcul d'en-tête déjà fait.
- Contrat `chantier_pret_a_poser.json` : `date_pose` ajoutée aux cinq exemples. `check_api_shapes.py --write` lancé : **`docs/api-contracts.md` ne change pas**, il ne décrit pas la forme de cette route. `docs/openapi-schema.yml` non régénéré.
- Tests ajoutés : même valeur en liste et au détail, pose à venir (`tests_date_de_pose.py`) et pose commencée (`tests_prochaine_action.py`).
- **La fiche ne lit PAS encore cette clé** (fichiers de la lane écran `fiche`, non touchés). Elle recompose la date par `equipe_pose.date_debut || date_pose_prevue` : `FicheChantier.jsx` l. 145, 154, 185, 196 ; `ChantierTimeline.jsx` l. 50 ; `PosePrevueField.jsx` l. 7-8. À remplacer par `installation.date_pose` ; le test `FicheChantier.test.jsx` l. 161 (« fiche minimale… date_pose_prevue ») fige l'ancien repli et devra suivre. Le champ de SAISIE garde `date_pose_prevue`. En attendant l'affichage est juste : le serveur sert déjà `date_pose_prevue` à `null` pour l'estampille.

### Verdict du tour 5 sur la Fiche (24/12/2026)

**Aucun test Django lancé** (Django absent) : les tests ajoutés sont écrits, pas exécutés ; la CI doit confirmer.

1. **F-2, « Acompte reçu » : fait.** Deux valeurs distinctes, lues dans le plan de facturation que lit `solde_devis` :
   - `pret_a_poser`, point `acompte` : `valeur` = la première tranche de l'échéancier une fois reçue (24 300 et non 56 700) ; `null` tant qu'elle n'est pas reçue. La fiche actuelle devient juste sans changement d'écran.
   - `GET …/argent/` : nouvelles clés `acompte_ttc` (reçu ou non) et `acompte_recu`, à côté de `encaisse_ttc` (le total). `null` sans devis.
   - Le Technicien lit que l'acompte est reçu, sans montant ; `argent/` lui reste fermé (403).
   - Tests sur les chantiers 75 (24 300 puis 56 700) et 76 (21 000 puis 49 000). Fonction ajoutée côté ventes : `acomptes_des_ventes`.
2. **F-9, réception émise trop tôt : fait.** Le serveur refusait déjà l'émission avant « Installé », avec sa phrase ; c'est `peut_emettre` qui ne suivait pas. Il est maintenant faux avant « Installé » pour tous, sauf le Directeur, qui garde le bouton pour passer outre. Son passe-outre demande désormais un motif (409 `motif_requis: "motif_passe_outre"`, le mécanisme du saut d'étapes), inscrit au journal. Modifier ou régénérer un PV déjà émis : inchangé. Les PDF ne sont pas touchés.
3. **N-1, dossier réseau : fait.** Une seule règle, `carte_chantier.verdict_du_dossier`, pour la fiche, la carte et la vérification avant pose : le dossier réglementaire, à défaut le statut saisi ; sans l'un ni l'autre, « à renseigner », jamais un vert. « Non concerné » était la valeur par défaut du champ, et la loi 82-21 demande aussi une déclaration hors réseau.
   **Effets à connaître** :
   - tout chantier sans donnée perd son point vert et n'est plus « prêt à poser » (compteurs et « À placer » compris) ; après l'acompte et le matériel, sa prochaine action devient « Renseigner le dossier réseau » ;
   - on en sort en renseignant le statut du dossier : choisir « Non concerné » ne donne plus jamais un vert ;
   - aucun passage d'étape n'est bloqué en plus (`_gate_check_dossier` inchangé) ;
   - la vérification avant pose passe en avertissement sans donnée, mais en blocage si le régime est « Non concerné » et le statut « À déposer » ou « Déposé » (elle disait « ok »).
4. **N-2, compteur « Photos » : fait.** Il compte les photos jointes au chantier plus celles de la galerie (`photos-client/`). **À l'écran** : l'onglet ouvert par ce compteur (`ChantierPhotos`) ne liste que les photos jointes au chantier ; il peut donc en montrer moins que le compteur.

Contrats mis à jour : `chantier_argent.json` (dont `exemple_deux_paiements`), `chantier_pret_a_poser.json`, `chantier_fil.json`, `chantier_changer_statut.json`. `docs/openapi-schema.yml` non régénéré. Fabriques de test changées : `tests_prochaine_action._chantier` et `tests_fg77_readiness.make_chantier` portent un dossier approuvé.

Fichiers d'autres lots touchés : `ventes/vente_facturation.py`, `ventes/selectors.py`, `documents/contrats/selectors.py`, `documents/views_contrats.py`, `documents/tests/test_acht1428_pv_par_route.py`, `regles_etape.py`, `carte_chantier.py`, `prochaine_action.py`, `services.py`, `photos_client.py` et leurs tests.

Contrôles sur l'arbre final : flake8 et compilation sans erreur ; `lint-imports` « 22 kept, 0 broken » ; `check_api_shapes` « OK : 395 endpoint(s) » (`docs/api-contracts.md` régénéré par `--write`) ; `check_api_contract`, `check_ownership`, `check_tenant_isolation`, `check_forme_code --base origin/main`, `check_tests_source_regex`, `check_stages` OK.

### ACHT1520 : la création du chantier ne date plus « Signé » (24/12/2026)

**Aucun test Django lancé** (Django absent) : la CI doit confirmer.

`entete_chantier._date_atteinte` : date de signature, à défaut l'acceptation du devis, à défaut le passage au journal, sinon `None`. Le repli sur la création est supprimé.

Lecteurs vérifiés dans le code :
- `entete_chantier.frise` : fiche, et vue « état » des chantiers (`serializers_etat.py`) ; `None` y était déjà possible pour les autres étapes. L'écran (`FriseEtapes.jsx`) écrit alors « date non notée », et l'onglet Jalons « — » : ni l'un ni l'autre « à renseigner ». Écran non touché.
- `suivi_client._etapes` : page du client et son aperçu. Sans date, l'étape reste « fait », sans jour, et ne donne aucune nouvelle ; le bloc disparaît quand il n'y a rien d'autre.
- La carte (`carte_chantier.py`) et les actes (`apps/documents`) ne lisent pas cette fonction.
- « Sans nouvelle » (`synthese_chantiers.dernieres_nouvelles`) lit la création elle-même : inchangé.

Tests changés : `tests_suivi_client.py` (attente inversée, fichier du lot « serveur terrain et client », sur demande de l'orchestrateur) et deux tests de `tests_prochaine_action.py`, dont celui d'ACHT1510 qui figeait la création. Contrats `chantier_pret_a_poser.json` et `chantier_suivi_client.json` corrigés.

**Reste possible, non changé** : un chantier ramené en arrière à « Signé » note ce retour au journal. Sans date de signature ni d'acceptation, ce jour-là sert encore de date « Signé ».

**ACHT1908, `statut_raison`** : clé racine de la réponse 201 de `POST /api/django/installations/chantiers/{id}/commander-besoin/`, à côté de `statut_chantier` ; texte, ou `null`. Elle n'est servie qu'à ce moment, sur aucune lecture : l'écran doit l'afficher au retour du geste (`ChantierApprovisionnement.jsx`, `MaterielChantiers.jsx`).

Contrôles : flake8 et compilation sans erreur ; `lint-imports` « 22 kept, 0 broken » ; `check_api_shapes` « OK : 398 endpoint(s) » ; `check_api_contract`, `check_ownership`, `check_tenant_isolation`, `check_forme_code`, `check_tests_source_regex` OK.

## Rejeu des droits du tour 7 (24/12/2026)

Aucun test Django lancé ici (ni Docker ni base) : ceux qui suivent sont écrits, « non lancés ».

| Point | État | Détail |
|---|---|---|
| P47-03 recherche globale (MAJEUR) | CORRIGÉ, non lancé | Un résultat n'apparaît que si la route de détail l'ouvrirait à ce profil ; libellé et extrait de TOUS les groupes passent par `core.texte_libre.sans_montant`. L'extrait du ticket est masqué AVANT la coupe à 40 caractères (« 98765 DH » coupé en « 9876 » n'était plus reconnu). Tests : `reporting/tests_search_portee.py`. |
| P47-05 SAV vide (moyen) | CORRIGÉ AU SERVEUR, non lancé | Clé `tickets_sav` du détail : `{nombre, visibles, code, motif}`, tous profils de la fiche complète. Admin Ventes : `code` = `droit_manquant`, `motif` = « 1 ticket — réservé au SAV ». Technicien qui ne suit pas le ticket : `code` = `hors_portee`. Tests : `tests_rejeu_droits_tour7.py`. |
| P46-01 opposition au contact (MAJEUR) | CORRIGÉ AU SERVEUR, non lancé | `client_site.peut_appeler` (booléen) et `client_site.motif` (texte ou `null`), sans aucun droit du CRM, même sens que `contact_site` de « Ma journée ». Opposé : `peut_appeler` faux, `motif` rempli, même si le bureau lit encore `telephone`. |
| « Planifié » deux fois au fil | CORRIGÉ, non lancé | Une entrée `statut`, la date dans `detail`. Vaut aussi pour les chantiers déjà passés. Le journal garde ses deux lignes, donc `historique/` les sert toujours. |
| ACHT1520, date de création sous « Signé » | DÉJÀ FAIT (`b3bcbbe8a5`) | `_date_atteinte` rend `null` sans source ; `tests_suivi_client.py` corrigé. |
| ACHT1908, `statut_raison` | DÉJÀ FAIT (`b3bcbbe8a5`) | Racine de la réponse 201 de `POST chantiers/{id}/commander-besoin/`, à côté de `statut_chantier` ; texte ou `null` ; nulle part ailleurs. |

### Recherche globale, objet par objet

| Objet | Dans la recherche ? | Portée : avant → après | Masque : avant → après |
|---|---|---|---|
| Tickets SAV | oui | non → oui | non → oui |
| Chantiers et dossiers réglementaires | oui | non → oui | non → oui |
| Interventions | non, aucun fournisseur | sans objet | sans objet |
| Réserves | non, aucun fournisseur | sans objet | sans objet |
| Mémos | non, aucun fournisseur | sans objet | sans objet |
| Actes | non, aucun fournisseur | sans objet | sans objet |
| Équipements | oui | non → oui | non → oui |
| Clients (et suggestions de saisie) | oui | non → oui | non → oui (recherche seule) |
| Devis, factures, bons de commande | oui | non → oui | non → oui |
| Leads, visites, calepinages | oui | oui (déjà) | non → oui |
| Contrats de maintenance, produits, campagnes | oui | leur liste n'a pas de portée : société seule | non → oui |

`DeclarationDesPorteesTests` échoue si un groupe est ajouté sans dire sa portée.

### À faire par l'écran
- `InstallationDetail.jsx` (section « Tickets SAV », vers 1943) : écrire `tickets_sav.motif` quand il est rempli ; « Aucun ticket SAV sur ce chantier. » seulement si `tickets_sav.nombre` vaut 0. Aujourd'hui l'échec de lecture est avalé (vers 520).
- `useContactClient.js` : lire `client_site.peut_appeler` et `client_site.motif`, sans second appel.

### Restes et limites
- Le Commercial lit la forme « état » de la fiche : ni téléphone, ni `client_site`, ni `tickets_sav`, comme décidé le 19/12.
- Masque du ticket SAV : la liste et la fiche SAV elles-mêmes ne masquent pas les montants (retiré par `7b63ed519b`). Le Technicien lit donc encore le montant sur SON ticket ouvert dans le SAV, plus dans la recherche.
- Un profil sans le droit des montants peut encore trouver SON ticket en tapant le chiffre exact ; le chiffre ne lui est pas montré.
- `docs/openapi-schema.yml` à régénérer : `tickets_sav` s'ajoute au détail du chantier.

## Tour 8 (24/12/2026)

**Aucun test Django lancé ici** (Django absent) : les tests ci-dessous sont écrits, « non lancés ». La CI ou la pile doit les confirmer.

| Point | État | Commit |
|---|---|---|
| (1) P47-03 recherche globale | DÉJÀ FAIT au tour 7 | `7f4fe1fb96` |
| (2) P47-05 refus SAV servi en liste vide | DÉJÀ FAIT au serveur au tour 7 ; l'écran doit lire `tickets_sav.motif` | `76d84171d2` |
| (3) « Planifié » écrit deux fois | CORRIGÉ à la source, non lancé | `8cbee6f1ff` |
| (4) T7-4 et (a) dossier réseau | CORRIGÉ, non lancé | `4984836129` |
| (5) T7-5 matériel sans liste | CORRIGÉ, non lancé | `c4dd3823b9` |
| (b) période de pose | CORRIGÉ AU SERVEUR, non lancé | `dc9499a968` |
| (6) ACHT1520 | clause fermée d'après le texte de la tâche, non lancé | `7bab3f70ee` |

**(3)** Les deux émetteurs étaient dans `services.changer_statut_chantier` : `log_changes` (le changement), puis `log_passage_a_planifie` (une note). Le second complète maintenant la ligne du premier. Le journal, `historique/` et le fil en servent une. Les anciens couples de lignes restent fondus au fil ; `historique/` les montre encore pour ces chantiers.

**(4) et (a)** `non_concerne` est aussi la valeur de départ : la donnée ne distinguait pas une réponse d'un vide. Un PATCH qui ENVOIE `dossier_statut` ou `regime_8221` à `non_concerne` retient la réponse (`custom_data`, clé interne non écrivable, sans migration) ; une autre valeur la retire. `carte_chantier.verdict_du_dossier` dit alors « Non concerné », acquis ; sinon « à renseigner ». Fiche, carte, Matériel, Planning, synthèse et pièce de la Réception lisent ce verdict ; docstring corrigée. Conséquence : tous les chantiers existants restés à « non concerné » passent à « à renseigner » jusqu'à ce que quelqu'un réponde, même si la valeur avait été choisie exprès. Les verrous d'étape ne changent pas. Une création de chantier par POST ne vaut pas réponse.

**(5)** Sans article compté : `ok` faux, « Liste du matériel », « à renseigner » ; « Aucun matériel à livrer » coché si toute la liste est au catalogue (prestations). Ce manque avertit et baisse `nombre_ok`, sans rendre `pret_a_poser.ok` faux : la règle « Nomenclature vide ne bloque pas » est gardée. Aujourd'hui dit « Liste du matériel à renseigner, acompte reçu, … ».

**(b)** `periode_pose.periode_de_pose` : pose finie = premier et dernier jour réellement faits. Nouvelle clé `periode` (« pose du 10 au 12 déc. », `null` avant la fin) dans `equipe_pose` et dans `suivi_client.pose`. Même source pour l'en-tête, la frise (mention « jusqu'au 12 déc. »), la carte, la Réception, l'aperçu et la page publique. Sans aucun fait enregistré, un chantier installé garde sa date prévue. Non touché : le Gantt (dates prévues) et les actes, qui impriment encore la dernière date prévue pour un chantier installé (`date_de_pose_pour_acte`).

**(6)** Le texte du contre-jugement G n'est dans aucune branche lue (seuls les jugements A à E y sont, et B dit ACHT1520 TENUE). La clause fermée est donc déduite du texte de la tâche : l'étape passée « Pose planifiée » ne donnait aucune nouvelle. Elle donne « Votre pose est planifiée. », au jour noté au journal, si une date de pose existe. Le cas entier de la tâche (garantie, deux étapes, photo relue, puis rien) a son test par la page publique. À confronter au texte de G.

### À faire par l'écran
- `FicheChantier.jsx` (en-tête) : écrire `equipe_pose.periode` quand elle est remplie ; sinon il dira « pose le 10 ».
- `SuiviClient.jsx` / `ApercuClient.jsx` : même lecture de `pose.periode`.
- `PretAPoser.jsx::aTrancher` : à retirer. Il remet « à renseigner » un « Non concerné » que le serveur dit acquis, dès que `regime_suggere` diffère.
- `InstallationDetail.jsx` (vers 1537) : offrir « Non concerné » comme choix explicite, distinct de « À renseigner ». Sans lui, on ne peut répondre qu'après être passé par une autre valeur.
- `chantier_pret_a_poser.json`, `exemple_vide` : garde l'ancienne ligne « Matériel complet » sans valeur, car `PretAPoser.test.jsx` compte dessus ; à changer avec ce test.

### Contrôles
flake8 et compilation sans erreur ; `lint-imports` « 22 kept, 0 broken » ; `check_api_shapes`, `check_api_contract`, `check_ownership`, `check_tenant_isolation`, `check_stages`, `check_tests_source_regex`, `check_forme_code` (bases `main` et lot 3) OK. `docs/openapi-schema.yml` à régénérer par l'orchestrateur.
