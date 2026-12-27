# Standards de code du suivi commercial (campagne L5 « suivi »)

Écrit le 27/12/2026, avant tout code. Aucune de ces règles n'a encore été éprouvée par un lot : chaque lot dit
lesquelles il a réellement exercées.

## 1. Ce qui est repris tel quel

Les 55 règles S-01 à S-55 de la session « fiche » s'appliquent au suivi sans changement :
`docs/audits/l5-crm-fiche/STANDARDS-CODE.md` (branche `claude/loving-mclaren-fe7288`, puis `main` après sa fusion).
On ne les recopie pas ici : une seule source. Celles qui pèsent le plus sur le suivi :

| Règle | Ce qu'elle impose au suivi |
|---|---|
| S-08 | aucun déplacement dans `models.py`, `views.py`, le golden ou la fiche tant que la PR #1752 n'est ni fusionnée ni fermée |
| S-16 | deux temps, deux commits : déplacement pur, puis extraction |
| S-18 | un import paresseux reste paresseux (le graphe `cadence_plan` ↔ `cadence_filet` ↔ `cadence_reponses` ↔ `cadence_touche` ↔ `cadence_visite` tient par eux) |
| S-23, S-24 | `@receiver` reste dans `receivers.py`, le décorateur Celery reste dans `crm/tasks.py` ; seul le corps appelé bouge |
| S-28 | toute clé `chemin::symbole` des gardes suit le déplacement dans le même commit |
| S-30, S-47 | table `golden/services_split_ast.json` : seules les lignes des noms que JE déplace ; jamais de re-capture |
| S-46 | jamais rangement et comportement dans le même lot |
| S-52, S-53 | mur à 2 000 lignes ; cibles 800 lignes Python, 400 lignes JSX |

## 2. Règles propres au suivi (SS)

**Avant de déplacer**

- **SS-01** La garde du parcours (`tests_parcours_suivi.py`, 181 cas) et `tests_cad17_parite_promesse_effet.py` sont
  vertes avant et après chaque commit de rangement. Un lot de rangement ne touche ni `parcours_suivi.json` ni
  `controle_suivi.json`.
- **SS-02** Avant de découper `RelanceEtapeRow.jsx` (1 856 lignes, 36 états, 4 intégrations), des tests Testing
  Library figent, pour chacune des quatre intégrations (file du cockpit, bloc Suivi de la fiche, frise, carte du
  copilote) : ce qui s'affiche, et ce qui part à l'API pour Fait, Sauter, Reporter, Appeler. `appelerRelanceEtape`
  n'a aucun test aujourd'hui : il en reçoit un avant tout déplacement.
- **SS-03** Avant de toucher au tri « prochaine touche » (écrit 8 fois, dont une dans `views.py`), un test fige que
  les copies donnent le même ordre sur un même jeu de données. L'unification est un lot de comportement à part (S-38).
- **SS-04** Les réponses HTTP figées (`golden/scission_crm_http/` : `relance-etapes`, `suivi`, `controle`,
  `panneau-appel`, `mesure-cadence`) et les `contract_samples/*.json` du suivi ne changent pas d'un octet dans un lot
  de rangement.

**Où vit quoi**

- **SS-05** La règle du retard n'a qu'une source : `controle_suivi.py`. Aucun module neuf ne recalcule un retard ;
  `check_retard_unique.py` reste vert.
- **SS-06** Une vue du suivi ne porte pas de règle métier : le routage du « rappel » et l'issue obligatoire, qui
  vivent aujourd'hui dans `cadence_views.py::_marquer`, descendent dans un service en deux temps (S-16), sans changer
  l'ordre des effets ni les frontières `atomic` (S-22).
- **SS-07** Un sérialiseur du suivi ne fait ni requête ni règle dans un champ calculé neuf ; l'existant de
  `serializers_cadence.py` se déplace vers un selector en deux temps, budget de requêtes mesuré avant et après.
- **SS-08** Les outils de test (`parcours_suivi_outils.py`, `cockpit_oracle_outils.py`) restent des outils de test :
  aucun code de production ne les importe. L'oracle du cockpit ne partage aucun code avec `controle_suivi.py`.
- **SS-09** Toute création d'étape passe par la vérification « ne plus contacter » (`check_garde_contact.py`). Un
  lot de rangement ne retire aucune entrée de sa liste d'exceptions ; les sept créations sans vérification se
  corrigent dans un lot de comportement.
- **SS-10** Aucune étape du pipeline écrite en dur dans un fichier du suivi : `STAGES.py` côté serveur, la constante
  de construction côté écran. `check_stages.py` vert.
- **SS-11** Le texte n'est pas une donnée : un lot de rangement ne modifie aucun libellé ni préfixe de l'historique
  (certains servent de clé de lecture). Les remplacer par un champ est un lot de comportement, demandé à la session
  « fiche » s'il touche un modèle.

**Écran**

- **SS-12** Un rafraîchissement en échec ne vide jamais la file ; un geste sur une ligne ne relit jamais toute la
  liste (règle fondateur du 02/11). Tout lot d'écran le prouve par un test.
- **SS-13** Aucun raccourci clavier ne clôt, saute, archive ni arrête une cadence sans geste de confirmation ou
  d'annulation visible (règle fondateur du 02/10).
- **SS-14** Les accroches du suivi (ids, classes, `data-testid`) sont relevées dans un fichier `E2E_HOOKS` du suivi
  AVANT le premier lot d'écran (il n'existe pas aujourd'hui), puis tenues comme un contrat (S-34).

**Code mort**

- **SS-15** Supprimer un symbole mort est un lot à part, ni rangement ni comportement. Il retire la ligne du symbole
  dans la table golden et ajuste le total figé par `test_la_table_couvre_553_noms` (665 aujourd'hui) : ce point
  dépasse S-30 et attend l'accord de la session « fiche ». `creer_relance_lead` et `ajuster_score_lead` ne sont PAS
  morts (appelés par `backend/parked/compta`).

## 3. Proposition pour les tâches planifiées (C) — demandée par la section « Non couvert »

Tâches du suivi concernées (corps dans `crm/tasks.py`, calendrier dans `erp_agentique/celery.py`) :
`crm.notifier_relances_dues`, `crm.traiter_chaine_acceptation`, `crm.poser_reveils_saisonniers`,
`crm.bilan_hebdo_relances`, `crm.escalader_premier_contact`, `crm.escalader_rappels_demandes`,
`crm.recycler_leads_non_travailles`.

- **C-01 Test de découverte, avant tout déplacement.** Un test parcourt le calendrier (`app.conf.beat_schedule`) et
  vérifie que chaque nom `crm.*` est enregistré dans `app.tasks` après découverte. Il couvre d'office les trois tâches
  nommées sans test (`crm.assembler_photos_toit`, `crm.chercher_emprise_toit`, `crm.sync_odoo_leads`) si elles sont
  au calendrier ; sinon une liste explicite des noms attendus les ajoute. Fichier dans `apps/crm/`, écrit par la
  session « fiche » (elle possède `tasks.py`) ou par moi avec son accord.
- **C-02 Calendrier figé.** Le même test fige, pour chaque entrée `crm.*` : clé, nom de tâche, horaire, arguments.
  Un lot de rangement ne change aucune de ces quatre valeurs.
- **C-03 Tâche mince.** Le décorateur, `name=`, la signature et les options (`bind`, reprises, limites de temps,
  file) restent dans `tasks.py` (S-24). Le corps appelle UNE fonction du module propriétaire, importée à l'intérieur
  de la tâche (S-18).
- **C-04 Valeur de retour inchangée.** Des tests lisent ce que la tâche renvoie (par exemple `escalated`,
  `deassigned`) : même forme, mêmes clés.
- **C-05 Arguments simples.** Identifiants et dates en texte, jamais une instance ni une classe du CRM (rejoint
  S-27). Un lot de rangement n'ajoute ni ne retire d'argument.
- **C-06 Rejouable.** Avant de déplacer le corps d'une tâche qui écrit, un test la lance deux fois de suite sur les
  mêmes données et fige le résultat du second passage. Si le second passage écrit en double aujourd'hui, c'est un
  constat à corriger dans un lot de comportement, pas dans le rangement.
- **C-07 Société par société.** La boucle par société, son ordre et son isolement (une société en erreur n'arrête pas
  les autres, si c'est le cas aujourd'hui) ne changent pas.
- **C-08 Commande jumelle.** Quand la tâche appelle une commande `manage.py` (cas de `crm.notifier_relances_dues`,
  qui saute les jours non ouvrés), le nom de la commande et ses options ne changent pas.
- **C-09 Rien de neuf au calendrier dans un rangement.** Ajouter une tâche, changer un horaire ou faire clore une
  étape en retard par une tâche est un changement de comportement (aujourd'hui aucune tâche ne clôt une étape en
  retard, et aucune n'envoie un message au client).
- **C-10 Preuve.** L'ERP d'essai n'a pas de planificateur : une tâche planifiée se prouve par un test qui appelle son
  corps, jamais par l'écran. La tâche dit dans son « fini quand » ce qui n'a pas pu être vu en vrai.
- **C-11 Piège de lecture.** `crm.appointment_reminders` vit dans `apps/ventes/scheduled.py` : elle n'est pas
  déplacée.

## 4. Points tranchés avec la session « fiche » (27/12/2026)

La proposition C-01 à C-11 est acceptée telle quelle ; son fichier y renvoie sans la recopier.

1. **Code mort (S-30, SS-15)** : celle qui supprime un symbole retire SA ligne de la table golden et ajuste le total
   dans le MÊME commit, dans un lot à part nommé « retrait de code mort ». Première arrivée en file de fusion ; la
   seconde refait son retrait par-dessus `main` et recalcule le total depuis `main`. Chacune annonce le nouveau total
   à l'autre à la fusion.
2. **S-52** : pour `cadence_views.py` (2 010) et `cadence_plan.py` (1 997), le mur se lit « ne grossit pas ». Un lot
   de rangement qui les fait grossir d'une ligne est refusé.
3. **S-08** : mes lignes du suivi ne sont pas gelées. La PR #1752 appartient à la campagne « Prise en main » ; elle
   re-capture 13 entrées de `services_split_ast.json`. À vérifier avant mon premier déplacement :
   `docs/audits/l5-crm-fiche/comprendre/recouvrement-pr1752.md` (branche de la session « fiche »).
4. **C-01** : j'écris le test de découverte, dans un fichier de test à moi. Il ne modifie pas `tasks.py` et couvre
   TOUS les noms `crm.*`, pour qu'il n'y ait qu'un test de découverte dans l'app.

## 5. Non couvert

Aucune de ces règles n'a été essayée : aucun test Django, aucun `lint-imports`, aucun test d'écran lancé pour les
écrire. Les options réelles des décorateurs de `tasks.py` n'ont pas été relues une à une ; C-03 à C-07 décrivent ce
qu'il faut préserver, pas ce qui s'y trouve.
