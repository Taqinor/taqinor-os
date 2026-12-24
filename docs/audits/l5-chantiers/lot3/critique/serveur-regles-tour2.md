# Critique adverse, tour 2 : règles et droits du serveur (lot 3)

Base lue : `dev-l5-chantiers-lot3` à `66e0717f77`, diff contre `origin/main`. Chemins relatifs à `backend/django_core/`.

Méthode : lecture du code réuni, puis un script jetable hors dépôt (faux module `weasyprint`, données simulées, aucune
base). « Exécuté » = vraie fonction du produit appelée par ce script. « Lu » = non exécuté. Aucun test à base de données
lancé, aucun écran ouvert.

Aucun constat bloquant. Trois sérieux, trois mineurs.

## Constats de correction

### 1. SÉRIEUX : `avancer-etape` contourne la garde du bon de commande envoyé (ACHT1531)

- Où : `apps/installations/views/installation.py:1917` (`avancer_etape`), qui appelle `changer_statut_chantier` à la
  ligne 1973. La garde `garder_passage_manuel_sans_bon` n'est appelée que par `regles_etape.changer_ou_sauter`, donc par
  le PATCH.
- Scénario : société qui a des étapes configurées ; un Responsable, chantier « Signé », aucun bon envoyé, stock suffisant
  (ou étape « Approvisionnement » non bloquante) ; `POST chantiers/<id>/avancer-etape/ {"etape": "approvisionnement"}`
  → 200, chantier « Matériel commandé », tranche matériel exigible. Le même pas par PATCH → 409.
- Aucune garde voisine ne le rattrape : la porte matériel (`services.py::_gate_check_materiel`) ne regarde que la
  pénurie, jamais un bon envoyé.
- Exécuté (choix des étapes et service d'écriture simulés) : `avancer-etape sans bon : 200 [('materiel_commande',
  'approvisionnement')] | bon consulte : False` ; `PATCH meme pas, sans bon : ConflitEtat « Passage à « Matériel
  commandé » refusé… »` ; `_raisons_transition signe->materiel_commande : []`.
- Décision visée : `lot3/DECISIONS-2312.md:48`, « Passage MANUEL … exige aussi un bon de commande envoyé ; refus en clair
  pour tous ». Le bouton existe à l'écran (`ChantierGateTimeline.jsx::avancer`).
- Portée : seulement une société dont les étapes sont configurées (sinon 409 « Aucune étape configurée »).
- Le rapport `srv-regles.md:25` dit que la règle est posée « sur le PATCH, pas dans le service », sans nommer ce chemin.

### 2. SÉRIEUX : le Technicien change encore des dates par l'agenda (ACHT1529)

- Où : `apps/reporting/calendar.py:356` (`calendar_reschedule`), l.389 (date de pose du chantier) et l.397 (`replanifier`).
  Fichier non touché par le lot.
- Scénario : un Technicien envoie `POST /api/django/reporting/calendar/reschedule/ {"type":"intervention","id":<la
  sienne>,"date":"2026-12-29"}` → 200, intervention redatée. Avec `"type":"pose"`, il écrit `date_pose_prevue` d'un
  chantier de sa portée, alors que le PATCH de cette fiche lui est refusé (ACHT1426). Le serveur lui sert pourtant
  `peut_redater: false`.
- Exécuté : la permission `PeutReplanifierCalendrier` rend `True` pour les permissions réelles du rôle Technicien ; le
  PATCH de `date_prevue` par ce rôle rend `PermissionDenied`. L'écriture elle-même est lue, non exécutée.
- À trancher : une décision plus ancienne (ASEC11, « rendre le calendrier seulement », tenue par
  `tests_asec11_revue_calendrier.py::test_commercial_et_technicien_replanifient`) lui laisse l'agenda. Les deux décisions
  se contredisent ; ACHT1529 est la plus récente et dit « bureau seul ». Ce test ne vise qu'un type non éditable : fermer
  `pose`, `mise_en_service` et `intervention` au Technicien ne le ferait pas tomber.

### 3. SÉRIEUX : le Technicien crée une pose datée, et peut lever la garde d'acompte

- Où : `apps/installations/views/intervention_liens.py:50` (`_geste_du_bureau`) : `create` n'y figure pas.
  `views/intervention.py:407` (`perform_create`), l.489 (`motif_override_acompte`).
- Scénario : un Technicien envoie `POST interventions/ {"installation":<un chantier de la société>,
  "type_intervention":"pose","date_prevue":"2026-12-28"}` sans `technicien` → la pose est créée et datée. Si l'acompte
  exigé n'est pas encaissé, il ajoute `motif_override_acompte: "ok"` et passe : le commentaire du code réserve ce motif au
  « responsable/admin (seul rôle admis en écriture ici) », ce qui est faux. L'assistant `planifier-pose` et le PATCH lui
  refusent le même résultat.
- Exécuté : `create datee : PASSE` (toutes les permissions de la vue) ; `PATCH date_prevue : PermissionDenied`.
  L'écriture en base est lue, non exécutée.
- Réserve : ACHT1529 nomme « valider, annuler et redater », pas « créer ». Si créer doit lui rester, il faut au moins lui
  fermer la date et le motif d'acompte.
- Vérifié sans défaut : créer directement en « Validée » échoue, pour tous, sur « Confirmez « Tout est chargé » »
  (`field_services.py::transition_block_reason`). Lu.

### 4. MINEUR : une équipe absente annule toute la replanification en masse

- Où : `apps/installations/services.py::appliquer_replanification_masse` (une seule transaction) appelle `replanifier`,
  qui lève désormais un 409 (`garde_absence.garder_report`).
- Cause : les propositions (`planification_lot.py`) écartent les techniciens absents, jamais l'équipe (`equipe_ref`) de la
  pose, qui reste inchangée.
- Scénario : 8 interventions à déplacer, une seule est une pose dont l'équipe est au garage le jour proposé → 409, aucune
  n'est déplacée ; attendu par la fonction elle-même : 7 déplacées, 1 dans `non_resolues`. Relancer redonne la même
  proposition, donc le même refus. Le 409 dit la date et l'équipe, pas l'intervention. Un Directeur peut passer outre.
- Exécuté (propositions et garde simulées) : `masse : ConflitEtat | transaction : ['ConflitEtat']`.

### 5. MINEUR : le saut du Directeur ne dit pas que le bon manque

- Où : `apps/installations/regles_etape.py::_sauter` et `EFFET_SAUT`.
- Scénario : chantier « Signé » sans bon envoyé, le Directeur saute à « Planifié ». « Matériel commandé » est traversé. Ni
  l'avertissement avant son oui, ni la ligne du journal ne disent qu'aucun bon n'est envoyé. Le même Directeur qui fait un
  seul pas est prévenu et la ligne le dit. Lu, non exécuté.

### 6. MINEUR : le recalage du gel n'est pas nommé au contrat de sortie

- `DECISIONS-2312.md:38` et `:48` demandent que chaque attente recalée du gel K10 soit nommée au contrat de sortie. Le
  contrat (`docs/audits/l5-chantiers/contrat-de-sortie.md`) ne parle ni d'ACHT1531 ni de ce recalage ; sa ligne 92 dit
  encore ACHT1908 « GATED, question ouverte ». Vérifié par recherche de texte.

## Chemins qui écrivent le statut d'un chantier

Écrivain unique : `services.changer_statut_chantier` (machine d'états, portes d'étape, clôture, acompte à « Planifié »).

| Chemin | Un pas à la fois | Acompte | Bon envoyé | Passe-outre du Directeur |
|---|---|---|---|---|
| `POST chantiers/` (création) | forcé à « Signé » | sans objet | sans objet | sans objet |
| `PATCH chantiers/<id>/` via `changer_ou_sauter` | oui | oui, levable par motif | **oui** | saut en avant et bon manquant |
| saut du Directeur (`_sauter`) | chaque étape traversée | oui | non dit (constat 5) | c'est lui |
| `POST avancer-etape/` | oui | oui, levable par motif | **NON (constat 1)** | 409 non marqué (ancien) |
| `POST mise-en-service/` | oui (« Réceptionné ») | sans objet | sans objet | 409 non marqué (ancien) |
| envoi d'un bon, `avancer_materiel_commande_si_couvert` | oui | sans objet | oui, par nature | sans objet |
| `seed_demo_company.py:492` | aucune | aucune | aucune | données de démonstration, hors produit |

Technicien : refusé sur PATCH, `avancer-etape` et `mise-en-service` (`FicheReserveeAuBureau`).

## Chemins qui écrivent la date de pose

| Chemin | Acompte | Équipe absente | Technicien refusé |
|---|---|---|---|
| `PATCH chantiers/<id>/` (`date_pose_prevue`) | non (ancien) | non | oui |
| entrée à « Planifié » (`_stamp_statut_dates`, date du jour si vide) | par le statut | non | oui |
| `POST planifier-pose/` | seulement si une pose est créée | si une pose existante a une équipe | oui |
| `POST interventions/` | oui, levable par motif | oui | **NON (constat 3)** |
| `PATCH interventions/<id>/` | oui, levable par motif | oui | oui |
| `confirmer-rdv` avec date | non (ancien) | oui | oui |
| `replanifier-en-masse` | non (ancien) | oui, mais bloque le lot (constat 4) | oui |
| agenda, `type=intervention` | non (ancien) | oui | **NON (constat 2)** |
| agenda, `type=pose` | non (ancien) | non | **NON (constat 2)** |
| `creer-interventions-standard`, suivi de réserve | sans date | sans date | sans objet |
| intervention née d'un ticket SAV | non | sans équipe | hors périmètre |
| réponse du client à sa date (page publique) | n'écrit pas la date de pose | sans objet | sans objet |

## Directeur et passe-outre

- `core/passe_outre.py` : accordé seulement avec l'en-tête ET le rôle Directeur ; aucun chemin ouvert à un autre rôle vu.
- Appelants lus : PATCH du chantier, saut, équipe absente, retrait de réserve après PV signé, recette, émission du PV avant
  « Installé ». Tous tracent.
- Le retrait de réserve après PV signé peut encore refuser le Directeur si le PV n'a pas pu être figé (panne de stockage) :
  c'est la vérité d'un document signé, pas un gel de statut.
- Restent non marqués pour le Directeur, déjà avant le lot : `mise-en-service`, `avancer-etape`, recul de plus d'un rang.
  ACHT1500 et le contrat d'étape ne parlent que du saut en avant : optionnel.

## Sociétés et suppressions

- Sociétés : aucune fuite vue. `indisponibilites`, `equipe`, `confirmation_pose`, `photos_client`, retrait et photo de
  réserve filtrent sur `request.user.company` ; la société n'est jamais lue du corps ; la page publique passe par un jeton.
- Réserve retirée : marquée (`retiree_le`, `retiree_par`, `motif_retrait`), notée au fil, jamais effacée. Bureau avant la
  signature du PV, Directeur seul après, Technicien refusé. Conforme à ACHT1528.
- Seule suppression ajoutée par le lot : `photos_client.py:80`, un choix de photo encore en attente que le technicien
  abandonne (la photo reste). Pas un défaut.

## Fichiers figés

- `test_regime.py` : aucun changement.
- `test_gel_l5_chantiers.py` : un commit, `c0b22e877c` (14 lignes ajoutées, 1 retirée). Aucune valeur attendue n'a changé ;
  seule la mise en place simule « un bon est envoyé » (`bon_envoye_existe` → vrai).

| Test touché | Un des quatre d'ACHT1531 ? |
|---|---|
| `RefusHttpTests.test_un_pas_en_avant_puis_recul_permis` (premier PATCH) | oui |
| `EffetsDesPasTests.test_dates_estampillees_au_fil_des_pas` | oui |
| `EffetsDesPasTests.test_installe_rejoue_ne_ressort_rien` | oui |
| `EffetsDesPasTests.test_reservation_a_la_creation_sortie_a_installe` | oui |

La simulation est posée dans le `setUp` de `EffetsDesPasTests`, qui ne contient que ces trois tests : rien d'autre n'est
couvert en douce.

## Optionnel

- Agenda : le 409 « équipe absente » devient « Replanification impossible. » (`CalendarPage.jsx`), sans la raison. Lu ;
  non vérifié si l'intercepteur commun l'affiche avant.
- `POST interventions/` avec un `statut` refusé répond 409 alors que l'intervention est déjà enregistrée
  (`perform_create` n'est pas dans une transaction, aucun `ATOMIC_REQUESTS`). Ancien ; lu, non exécuté.
- `planifier-pose` crée une pose sans équipe : la garde d'équipe absente ne peut pas jouer à cet instant.
- Passe-outre du Directeur à marquer aussi sur `avancer-etape` et `mise-en-service`.

## Non couvert

- Aucun test à base de données, aucun appel HTTP réel, aucun verrou ni concurrence éprouvés.
- `apps/sav/views.py`, `generer_interventions_recurrentes` et la commande de démonstration : repérés, non ouverts en entier.
- Champs modifiables par les automatisations (`apps/automation`) : liste autorisée non relue pour chantier et intervention.
- Montants, fiche et synthèses : hors de cette mission.
