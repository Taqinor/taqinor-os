# Critique adverse, tour 4 : règles et droits du serveur (lot 3)

Base lue : `dev-l5-chantiers-lot3` à `2b58a8b9dd`. La tête a avancé à `ac7dce6cdd` pendant la lecture : `git diff --stat`
montre, pour `apps/installations`, un seul fichier changé (`tests_critique_tour3.py`, deux tests ajoutés) ; le code produit
de ma surface est identique. Chemins relatifs à `backend/django_core/` sauf mention.

Méthode : lecture du code, puis deux scripts jetables hors dépôt, sans base. `sweep.py` passe toutes les routes d'écriture
du module par `check_permissions` avec les permissions réelles des rôles Technicien et Commercial. `m.py` appelle les
vraies fonctions avec des écritures simulées. « Exécuté » = vraie fonction du produit appelée. « Lu » = non exécuté.
Aucun test du dépôt n'a été lancé (ils demandent la base).

Aucun bloquant. Deux sérieux, cinq mineurs.

## Sort des points du tour 3

| Point | Sort | Preuve |
|---|---|---|
| Technicien, récurrence | FERMÉ | `apps/installations/views/recurrence_intervention.py:44-49`. Exécuté : create et desactiver refusés, `droit_manquant`. Test `test_1_recurrence…` lu |
| Technicien, chaîne standard | FERMÉ | `apps/installations/permissions.py:70` et `:182-193`. Exécuté : refus avec code |
| Technicien, ticket SAV | FERMÉ pour la pose | `apps/installations/garde_absence.py:193-206`, lu ; `test_1_pose_par_un_ticket…` lu. Une intervention datée d'un autre type (dépannage…) lui reste ouverte : voir « À arbitrer » |
| Installateur affecté après la garde d'absence | FERMÉ | `garde_absence.py:180-190` (affecté puis jugé), appelé par `views/intervention.py:455-459`. Lu |
| Pose née d'un ticket SAV | FERMÉ | absence et acompte : `garde_absence.py:203-211`. Lu |
| Pose née d'une récurrence | PARTIEL | absence fermée (`garde_absence.py:224-234`) ; l'acompte n'est jamais lu : mineur 3 |
| Membre ajouté à la main | FERMÉ | `personnes_de`, `garde_absence.py:110-117`, jugé même avec une équipe nommée. Lu |
| `mise-en-service` et le Directeur | FERMÉ | `views/installation.py:734`. Exécuté sur `avancer_par_etape` : « Signé » vers « Réceptionné » avec en-tête et motif traverse les cinq étapes, motif inscrit |
| Recul de plusieurs étapes du Directeur | FERMÉ | `regles_etape.py`, `trajet`, `etapes_du_recul`, `motif_ou_refus`. Exécuté : sans motif, 409 marqué avec `motif_requis` ; avec motif, En cours, Planifié, Matériel commandé, Signé |
| Motif du passe-outre jamais envoyé par l'écran | FERMÉ | `frontend/src/lib/passeOutre.js` et `frontend/src/api/axios.js` le demandent et l'envoient. Lu |
| Refus de rôle sans `droit_manquant` | PARTIEL | les routes nommées au tour 3 portent le code (exécuté) ; il en reste : mineur 5 |
| Menus vides du Technicien | OUVERT, côté écran | mineur 6. Le serveur est juste |
| Gel et contrat de sortie | FERMÉ | `contrat-de-sortie.md` nomme maintenant ACHT1531 et D-CHL5-17 |

Gel : `git diff origin/main --stat` donne `test_gel_l5_chantiers.py` 14 lignes ajoutées, 1 retirée, et rien sur
`test_regime.py`. Les 15 lignes sont un import de `mock` et un bon « envoyé » simulé dans un test et un `setUp` ; aucune
valeur attendue n'a changé. C'est la préparation que la règle décidée exige, pas un affaiblissement.

## Constats

### 1. SÉRIEUX : le Technicien crée, modifie et supprime les équipes de pose

`apps/installations/views/equipe.py:111-117` : `get_permissions` rend `[IsResponsableOrAdmin()]` seul pour create, update,
partial_update et destroy. Cette garde accepte le rôle Technicien.

- Exécuté : `EquipeViewSet.create / update / partial_update / destroy` PASSE pour le Technicien. Sur la même vue,
  `indisponibilites` lui est refusé avec `droit_manquant` (`SaisieIndisponibilite`, `:65-77`).
- Effet : `authentication/equipes_structure.py:81-103` pose le chef de l'équipe comme `supervisor` de chaque membre, sans
  contrôle de rôle. La portée de visibilité en découle (docstring du module, l. 4-7).
- Scénario : un Technicien envoie `POST /installations/equipes/ {nom, chef: lui-même, membres: [des collègues sans
  équipe]}`. Il devient leur supérieur et voit leurs chantiers. Ou il change les membres d'une équipe déjà posée au
  planning : il redistribue les poses du bureau.
- Attendu : ACHT1529 (`lot3/DECISIONS-2312.md:46`), « Bureau seul … le technicien coche, relève, photographie et note »,
  et la même garde que les absences de la même équipe (`FicheReserveeAuBureau`).
- La ligne existe déjà sur `origin/main` : le lot ne l'a pas créée, il a fermé la route voisine. Écriture réelle non
  exécutée (pas de base).

### 2. SÉRIEUX : le Directeur ne peut pas supprimer une intervention signée

`apps/installations/views/intervention.py:585-613` : `destroy` rend un 409 nu, sans lire l'en-tête du passe-outre.

- Exécuté : Directeur avec `X-Taqinor-Passe-Outre: directeur` (`passe_outre.accorde` rend vrai), intervention signée :
  409 `{'detail': …}`, sans clé `passe_outre`.
- `core/passe_outre.py:8-13` cite « acte signé » parmi les gels qui ne sont « jamais une impasse » pour le Directeur. Une
  intervention validée se reprend en « Terminée » puis se supprime ; une intervention signée n'a aucune sortie.
- La fiche de recette du même module applique déjà la règle (`views/commissioning.py:118-134`).
- Même défaut, avec un détour : `annulation_intervention.py:32-36`, annuler une intervention terminée ou validée
  (exécuté : `ConflitEtat` sans marque). Le Directeur peut reculer le statut puis annuler.
- Déjà sur `origin/main` (AUD302), non introduit par le lot.

### 3. MINEUR : l'acompte exigé avant une pose se contourne par trois portes

Le réglage `exiger_acompte_avant_planification` est éteint par défaut ; allumé, ce constat devient sérieux. La garde ne
vit que dans la création et le PATCH (`views/intervention.py:476-489` et `:511`), le ticket SAV et l'assistant.

- `services.py:4818-4851`, `replanifier` ne la consulte pas. Exécuté, pose sans date et garde forcée à refuser : la date
  est écrite, garde appelée 0 fois. Portes : `POST interventions/<id>/confirmer-rdv/ {date_prevue}`
  (`views/intervention.py:2315`) et le glisser de l'agenda (`apps/reporting/calendar.py:402-405`).
- `garde_absence.py:217-234`, `creer_depuis_recurrence`. Exécuté : pose datée créée, garde appelée 0 fois.
- Scénario : « Créer la chaîne standard » fait naître une pose sans date ; le bureau la date par « confirmer le
  rendez-vous ». Le PATCH de la même date répond 409 et exige un motif inscrit. Ici, ni refus ni trace.
- Attendu : ACSV12, « une POSE DATÉE (création, ou PATCH qui la date…) » sans acompte est refusée ou motivée.

### 4. MINEUR : le refus d'acompte d'un ticket SAV n'a pas de sortie

`garde_absence.py:207-211` lève le 409 sans lire `motif_override_acompte`, que l'écran du chantier accepte pour le même
geste (`views/intervention.py:484-489`). Un responsable qui planifie une pose depuis un ticket est bloqué, Directeur
compris. Il doit repartir de la fiche du chantier, ce que le message ne dit pas. Lu. Même réglage éteint par défaut.

### 5. MINEUR : des refus de rôle sans `droit_manquant`

- `views/intervention_liens.py:106-121` : noter hors de son équipe, phrase sans code. Lu.
- `views/intervention.py:300-303` : `commander-manques`, refus générique. Exécuté.
- `views/stage_config.py:37` : « Configuration réservée au Directeur », sans code. Exécuté.
- `permissions.py:162` : tous les refus du Commercial (vue d'état), sans code. Exécuté.

L'écran ne peut pas distinguer ces refus d'une panne de droits ordinaire.

### 6. MINEUR : sous chaque carte, le Technicien voit une boîte vide

Ce ne sont pas des menus de statut. `frontend/src/pages/interventions/InterventionsPage.jsx:141-144` affiche la
réaffectation du technicien. La liste des comptes n'est chargée que pour qui peut les lire (`:536`) : pour lui elle est
vide, donc la boîte l'est aussi. `onReassign` est passé sans condition (`:734`).

- La capture `lot3/preuve-4/Contre-3-technicien-interventions.png` montre une boîte vide sous chaque carte, le statut
  étant bien affiché en pastille.
- Le serveur sert `statut` et des drapeaux, aucune liste de statuts possibles. Il refuse au Technicien de réaffecter.
- Attendu : retirer ce menu pour lui (« boutons retirés pour lui », ACHT1529). Le test ajouté
  `test_cv_le_technicien_commence_et_termine…` porte sur les statuts, pas sur ce menu.

### 7. MINEUR : un test ne prouve pas ce que son nom annonce

`tests_critique_tour3.py:132`, `test_4_pose_d_un_ticket_avant_l_acompte_refusee` : quand la garde ne rend pas de raison,
le test ne vérifie jamais le refus de la route. Lu.

## À arbitrer (aucune décision écrite ne tranche)

Écritures que le Technicien garde. Exécuté (permission seulement), déjà ouvertes avant le lot :
- interventions datées autres que la pose, par ticket SAV ou création directe ;
- projets et leurs liens, budgets de programme et engagements (`views/program.py:126, 234, 265, 296, 366, 445, 484`) ;
  la lecture d'un engagement ne sert aucun montant (`serializers.py`, `BudgetEngagementSerializer`) ;
- transferts de stock (approuver, exécuter, refuser), livraisons (annuler comprise), colis, comptages, retours,
  assemblage, consignes ;
- suppression d'une fiche de recette non signée.

Commercial : quatre écritures seulement passent (ses deux gestes de position, son consentement GPS, créer un chantier
depuis un devis accepté, voulu par ASEC11). La société du devis est bien vérifiée (`views/installation.py:597`).

## Ce que je n'ai pas regardé

- Aucun test à base, aucun écran ouvert, aucune requête HTTP complète.
- Gardes d'objet (`check_object_permissions`) des 232 routes ouvertes au Technicien : non passées une à une.
- `planification_pose.py` : garde d'acompte lue, le reste non.
- Import de fichiers, tâches planifiées autres que la récurrence, montants et synthèses (autres critiques).

## OPTIONNEL

- `regles_etape.py`, `RAISON_MOTIF_SAUT` : la phrase dit « Saut d'étapes refusé » aussi pour un recul (exécuté).
- L'agenda écrit la date de pose ou de mise en service du chantier sans ligne à l'historique
  (`apps/reporting/calendar.py`), déjà noté au tour 3.
- Ajouter une réserve avec suivi crée une intervention de contrôle sans date, ouverte au Technicien
  (`views/intervention.py:1804`).
