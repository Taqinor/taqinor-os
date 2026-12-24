# Critique adverse, tour 3 : règles et droits du serveur (lot 3)

Base lue : `dev-l5-chantiers-lot3` à `c746f99da1` (la tête `b67c4b3f1c` n'ajoute que des captures et des verdicts, vérifié
par `git diff --stat`). Chemins relatifs à `backend/django_core/` sauf mention.

Méthode : lecture du code, puis scripts jetables hors dépôt (`p1.py` à `p4.py` ; vraies fonctions, comptes bâtis avec les
permissions du registre des rôles, écritures simulées, aucune base). « Exécuté » = vraie fonction du produit appelée.
« Lu » = non exécuté. Aucun test à base lancé, aucun écran ouvert.

Aucun constat bloquant. Trois sérieux, cinq mineurs.

## Constats de correction

### 1. SÉRIEUX : le Technicien crée encore des interventions, dont des poses datées, par trois routes sœurs (ACHT1529)

La création directe lui est fermée (tour 2, défaut 3), pas ces trois routes. Aucune n'est modifiée par le lot.

| Route | Où | Ce que le Technicien obtient |
|---|---|---|
| `POST recurrences-intervention/` | `apps/installations/views/recurrence_intervention.py:43-46` ; création par la tâche planifiée `services.py:7168-7173` | une ou plusieurs interventions DATÉES, `type_intervention: "pose"` admis (`CharField(max_length=20)`) ; tout chantier de sa société, même hors de sa portée |
| `POST sav/tickets/<id>/planifier-intervention/` | `apps/sav/views.py:2380` ; `services.py:5203-5209` | une intervention datée du jour de tournée ; `type_intervention: "pose"` admis ; la date se règle par `sav/tickets/<id>/replanifier/` (`apps/sav/views.py:1457`), ouvert au même rôle |
| `POST chantiers/<id>/creer-interventions-standard/` | `apps/installations/permissions.py:58-64` (absente de `ACTIONS_FICHE_DU_BUREAU`) ; `views/installation.py:1551`, création l.1585 | toute la chaîne standard du chantier, pose comprise, sans date |

- Exécuté (permissions réelles du rôle Technicien) : `recurrences.create PASSE | desactiver PASSE`,
  `sav.planifier_intervention PASSE | sav.replanifier PASSE`, `chantiers.creer_interventions_standard PASSE`. Témoin :
  `interventions.create {pose}` → `PermissionDenied code=droit_manquant`.
- Exécuté (création simulée) : les deux services créent `('pose', 2026-12-28)`.
- La fiche du chantier cache déjà au Technicien la chaîne standard et les récurrences (`InstallationDetail.jsx:381`, `:1802`,
  `:1926`, lu) : l'écran applique la règle, le serveur non. Bouton du ticket SAV pour ce rôle : non vérifié.
- Décision visée : `lot3/DECISIONS-2312.md:46`, « Bureau seul … le technicien coche, relève, photographie et note ».
- À trancher par l'orchestrateur : planifier un dépannage depuis un ticket SAV peut rester un geste du technicien ; une
  pose, une récurrence et la chaîne standard non.

### 2. SÉRIEUX : une pose créée sans personne reçoit l'installateur du chantier APRÈS la garde d'absence

- Où : `apps/installations/views/intervention.py:455-460` (« F3 — équipe par défaut »), dans `perform_create`. La garde a
  déjà jugé, dans la validation (`garde_absence.py`, `PoseEquipePresenteMixin.validate`), et n'a vu personne.
- Scénario : un Responsable envoie `POST interventions/ {installation, type_intervention: "pose", date_prevue}` sans
  technicien ni équipe ; l'installateur du chantier est déclaré absent ce jour-là → 201, la pose lui est affectée sans un
  mot. `planifier-pose` refuse ce même cas.
- Exécuté : validation → garde jamais consultée (`[]`) ; `perform_create` → `ajoutes a l equipe : ['x1'] | garde rappelee : []`.

### 3. SÉRIEUX (moitié écran, hors de mes fichiers) : à l'écran, le saut motivé du Directeur n'aboutit jamais

- Le serveur exige `motif_passe_outre` (`regles_etape.py:140`, `motif_ou_refus`). Rien dans `frontend/src` ne l'envoie :
  `frontend/src/lib/passeOutre.js:54` (dialogue sans champ) et `frontend/src/api/axios.js:178-181` (la MÊME requête repart
  avec l'en-tête seul, une fois). Le Directeur confirme, puis reçoit le second 409 qui demande un motif, sans pouvoir l'écrire.
- Touche le glisser du kanban et le champ Statut : même PATCH (`frontend/src/pages/installations/InstallationsPage.jsx:415`).
  Le recul de plusieurs étapes n'est même pas proposé (`frontend/src/features/installations/fiche/ChampStatut.jsx:10`).
- Lu, non joué. Le constructeur le dit lui-même (`lot3/rapports/srv-regles.md`, « POUR LA SESSION D'ÉCRAN — bloquant »).
  ACHT1500 n'est donc pas tenue de bout en bout.

### 4. MINEUR : les poses nées d'une récurrence ou d'un ticket ne passent ni la garde d'absence ni celle de l'acompte

- Où : `services.py:7168` et `services.py:5203`, quel que soit le compte.
- Exécuté pour les deux : `absence consultee False | acompte consulte False`. L'écran SAV n'envoie pas de type : le cas
  demande un appel direct, ou une récurrence de type pose, que l'écran propose (lu).

### 5. MINEUR : membre choisi à la main non jugé quand une équipe est nommée et que la pose est déplacée

- Où : `garde_absence.py:110-118` (`personnes_de`) et la branche `elif tout … equipe_ref is None` du mixin. La création,
  elle, juge ces membres. Choix écrit dans le code, mais il s'écarte de « chaque personne affectée ».
- Exécuté : PATCH de la date, équipe nommée et un membre à la main → personnes jugées `[]`.

### 6. MINEUR : `mise-en-service` refuse le Directeur sans marque et ignore l'en-tête

- Où : `views/installation.py:731-740`. Exécuté, Directeur avec l'en-tête, chantier « Planifié » (service d'écriture simulé,
  qui lève la vraie raison) : `409 {'detail': 'Étape bloquée par un gate.', 'raisons': ['Passage de Planifié à Réceptionné
  refusé : un pas à la fois.']}`.
- C'est le seul refus de rang non marqué trouvé. Pas une impasse au serveur : le PATCH et `avancer-etape` y mènent.

### 7. MINEUR : des refus de droit du Technicien sans `droit_manquant`

- Exécuté, `code=None` : `lien_rapport` et `couper_lien_rapport` (`views/intervention_liens.py:33-37`, message en texte
  simple) ; aussi `DELETE chantiers/<id>/` et `commander-besoin` (refus générique « Vous n'avez pas la permission… »).

### 8. MINEUR : tour 2, défaut 6 toujours ouvert (contrat de sortie)

- `docs/audits/l5-chantiers/contrat-de-sortie.md:92` dit encore « Mis en GATED : ACHT1908 … question ouverte au
  fondateur ». Ni ACHT1531 ni le recalage du gel (`_bon_envoye`) n'y sont nommés ; `DECISIONS-2312.md:38` et `:48` l'exigent.

## Défauts du tour 2

| N° | Verdict | Preuve |
|---|---|---|
| 1 `avancer-etape` sans bon envoyé | ok | exécuté : 409, marqué pour le Directeur, passe avec l'en-tête et s'inscrit au journal |
| 2 dates par l'agenda | ok | lu : `apps/reporting/calendar.py:376-384`, 403 `droit_manquant` pour les trois types |
| 3 création d'une pose par le Technicien | partiel | `POST interventions/` fermé (exécuté) ; trois routes sœurs ouvertes (constat 1) |
| 4 replanification en lot annulée par une équipe absente | ok | lu, non exécuté |
| 5 saut du Directeur muet sur le bon manquant | ok | exécuté : la note et le journal disent « aucun bon de commande fournisseur envoyé » |
| 6 contrat de sortie | non-fait | constat 8 |

## Réponses aux huit questions

1. **Chemins d'écriture.** Statut : PATCH et `avancer-etape` rendent le même résultat (exécuté) ; le kanban passe par le
   PATCH (lu) ; `mise-en-service` reste à part (constat 6). Date : PATCH, agenda, `confirmer-rdv`, lot et `planifier-pose`
   passent par la garde (lu). Chemins oubliés : constats 1, 2 et 4.
2. **Garde d'absence.** Elle juge l'équipe d'arrivée et chaque personne ; quitter une équipe absente n'est pas refusé (lu,
   couvert par `tests_garde_absence.py`, non lancé). Deux trous : constats 2 et 5. L'agenda ne transmet pas la requête,
   mais `core/passe_outre.py` retombe sur celle du fil : la marque et l'en-tête y valent (lu).
3. **Directeur.** Exécuté sur toutes les paires de statuts, trois ordres d'étapes (75, 69 et 51 refus) : chaque refus de
   rang, avant ou arrière, est marqué et passe avec en-tête et motif. Sans marque : constat 6 ; le chantier annulé (tout
   changement de statut, remède « réactiver ») ; les conditions métier des étapes (hors ACHT1500). L'annulé n'est PAS dans
   la liste de `core/passe_outre.py` : la liste des cas fermés n'est donc pas exacte. À trancher, le constructeur le demande.
4. **Responsable.** Jamais. Exécuté : en-tête forgé sur les 15 rôles système, accordé au seul Directeur ; Responsable avec
   en-tête et motif → 409 sans marque, rien d'écrit.
5. **Technicien.** Fiche, étapes, `planifier-pose`, dates et validation : refusés avec le code (exécuté). Exceptions :
   constats 1 et 7.
6. **Sociétés.** Aucune fuite vue (lu). Identifiant d'une autre société : 404 dans l'adresse ; dans le corps, 400 comme un
   identifiant absent (409 pour le technicien de `planifier-pose`).
7. **Motif du saut.** Conforme (exécuté) : vide ou blanc → 409 qui le demande, rien d'écrit ; sinon une ligne au journal
   avec auteur, étapes dans l'ordre et motif, au saut comme au recul.
8. **Fichiers figés.** `git diff origin/main` : `test_gel_l5_chantiers.py` 14 insertions, 1 suppression : l'import
   `mock`, l'aide `_bon_envoye()`, le `with` autour du premier PATCH de `RefusHttpTests.test_un_pas_en_avant_puis_recul_permis`,
   le démarrage et l'arrêt dans `EffetsDesPasTests.setUp`. Aucune valeur attendue changée. `test_regime.py` : aucun diff.

## FACULTATIF

- Replanification en lot : une pose laissée dans `non_resolues` pour absence ne dit pas au Directeur qu'il peut passer outre.
- Agenda, `type=pose` : `date_pose_prevue` est écrite sans ligne à l'historique du chantier (`calendar.py:395`).
- Le Technicien peut créer une équipe (`equipes.create PASSE`) ; antérieur au lot.

## Non couvert

- Aucun test à base lancé : les « 200 » par route, les verrous et les 404 entre sociétés sont lus, pas joués.
- Aucun écran ouvert .
- Routes du SAV autres que celles citées, et application mobile hors ligne au-delà de `field_sync.py`.
