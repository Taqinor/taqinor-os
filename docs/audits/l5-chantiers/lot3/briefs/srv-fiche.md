# Chantiers L5, lot 3 — brief du lot `srv-fiche` : Serveur : fiche, fil, noms, Réception

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : serveur. Modèle attendu : opus (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-srv-fiche`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1501 à ACHT1510.

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- `backend/django_core/apps/installations/entete_chantier.py`
- `backend/django_core/apps/installations/fil_chantier.py`
- `backend/django_core/apps/installations/argent_chantier.py`
- `backend/django_core/apps/installations/nom_client.py`
- `backend/django_core/apps/installations/views/chantier_fiche.py`
- backend/django_core/apps/installations/serializers.py, serializers_blocs.py, serializers_etat.py
- backend/django_core/apps/installations/selectors_recette.py, views/commissioning.py (Réception)
- backend/django_core/apps/crm/selectors.py, services.py, views.py (assignable_users seulement)
- backend/django_core/authentication/management/commands/seed_demo.py (noms des comptes seulement)
- backend/django_core/apps/installations/contract_samples/ des blocs de la fiche et de la Réception
- les modules de test existants de ces fichiers

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`.

## Ta mission
Une tâche par clé, contrat d'abord (premier commit : tous les `contract_samples` et leurs tests de forme).

- ACHT1501 civilité du client ; ACHT1502 téléphone du conseiller (le commercial du lead, lu par un sélecteur du CRM, comme
  `suivi_par` l'a été par ACHT1410) : servis à la fiche ET à la page publique (`suivi_client.py` appartient au lot
  `srv-terrain` : expose une fonction dans `entete_chantier.py` et dis-le dans ton rapport, `srv-terrain` l'appelle).
- ACHT1503 : une dizaine de champs `*_nom` du module servent encore l'identifiant de connexion. Trouve-les TOUS
  (`grep -n "_nom" serializers*.py`, vues, PDF, exports) et sers `nom_client.py::nom_personne` (écran) ou
  `nom_personne_trace` (journal enregistré), selon D-CHL5-25. Liste-les dans ton rapport.
- ACHT1504 : `crm/views.py::assignable_users` ne sert pas le nom ; le choix du technicien dit « homonyme 1 sur 2 ».
  Sers le nom par le sélecteur ou le service de crm (frontière d'apps), sans casser les autres lecteurs de cette route
  (cherche-les dans `frontend/src`).
- ACHT1505 : le fil sert 6 lignes « Réservation INST-STD soldée par DEV-L5-01 (1 déjà sorti(s) par la vente). ». Une
  ligne lisible par un non-magasinier, regroupée (un événement par jour et par cause), sans rien effacer du journal
  enregistré.
- ACHT1506 : `seed_demo` donne un prénom et un nom à chaque compte de démonstration (11 lignes « par
  demo_admin@taqinor.local » à l'écran). Idempotent, ne touche que les comptes de démo sans nom.
- ACHT1507 date de pose (la date unique de `date_de_pose.py`) et équipe servies à la Réception ; ACHT1508 image de la
  signature servie après signature (à qui a le droit de lire la fiche ; jamais sur une route publique) ; ACHT1509 photo
  et mémo d'une réserve servis. Si une réserve n'a AUCUN champ pour porter une photo ou un mémo, n'ajoute pas de
  migration : dis-le, le lot `srv-terrain` la porte.
- ACHT1510 : « dépensé à ce jour » (seulement à qui a le droit de voir les achats ; jamais un prix d'achat à un autre
  profil), pourcentage de la prochaine échéance, date de chaque étape atteinte (Signé, Réceptionné, Clôturé), note
  d'accès du site, puissance de l'onduleur. Chaque valeur absente reste `null` (l'écran dira « à renseigner »).

- ACHT1528 (Reda, nuit du 23 au 24/12) : une route pour RETIRER une réserve saisie par erreur. Le bureau (qui peut écrire sur la Réception) la retire avant la signature du PV ; après signature, seul le Directeur (mécanisme commun de passe-outre). Le retrait est MARQUÉ (qui, quand, motif court), jamais un effacement en base ; une ligne au journal du chantier ; une réserve retirée ne compte plus dans les réserves ouvertes ni dans le PV à émettre, mais reste lisible dans l'historique. Si le modèle n'a aucun champ pour marquer le retrait, n'ajoute pas de migration : dis-le, le lot `srv-terrain` la porte. Contrat d'abord (le lot `reception` le lit). Le Technicien ne retire pas (D-CHL5-19).

## Fini
Premier commit = contrat poussé ; chaque tâche dans son commit avec son test (rouge avant, vert après, ou « non lancé ») ; flake8, py_compile, `lint-imports` et les gardes touchées verts, sorties citées ; le gel non modifié ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/srv-fiche.md`, poussé.
