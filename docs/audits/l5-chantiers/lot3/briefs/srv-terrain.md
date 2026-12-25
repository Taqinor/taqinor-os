# Chantiers L5, lot 3 — brief du lot `srv-terrain` : Serveur : terrain (technicien), page publique, date confirmée, photos du client

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : serveur. Modèle attendu : opus (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-srv-terrain`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1515 à ACHT1520, ACHT1902, ACHT1903, ACHT1906.

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- `backend/django_core/apps/installations/journee_terrain.py`
- `backend/django_core/apps/installations/suivi_client.py`
- backend/django_core/apps/installations/public_views.py, public_urls.py
- backend/django_core/apps/installations/field_capture.py, field_services.py
- backend/django_core/apps/installations/views/tournee.py, views/intervention.py, views/intervention_liens.py
- backend/django_core/apps/installations/models_*.py et migrations/ (SEUL lot qui ajoute une migration à apps/installations)
- backend/django_core/apps/installations/date_de_pose.py (lecture)
- backend/django_core/apps/installations/contract_samples/ma_tournee_journee.json, chantier_suivi_client.json
- les modules de test existants de ces fichiers

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`.

## Ta mission
Contrat d'abord (premier commit : `contract_samples` et tests de forme), les lots `journee`, `toit-photos`,
`client`, `fiche`, `planning` les lisent. Tu es le SEUL lot qui ajoute des migrations à `apps/installations` : additives
seulement (champ nul ou table neuve), une par tâche qui en a besoin, numérotées à la suite de la dernière de
`origin/dev-l5-chantiers-lot3`.

- ACHT1902 (D-CHL5-3) : confirmation de la date de pose. Le client confirme sur son lien public (jeton existant, sans
  compte) ; s'il propose une autre date, une TÂCHE est créée pour le responsable (par le service de l'app qui possède
  les tâches) et rien ne change dans le planning ; le responsable peut aussi cocher une confirmation reçue par
  téléphone (droit : qui planifie). La confirmation porte : qui, quand, par quel canal, pour quelle date ; changer la
  date de pose efface la confirmation. Servie à la fiche (`pret_a_poser` gagne le point « Le client a confirmé »,
  `prochaine_action` dit « Confirmer la date avec le client » quand elle manque : ces deux fichiers sont du lot
  `srv-regles` / fiche, expose une fonction et dis-le), au planning (carte « à confirmer par le client ») et à la page
  publique. Route publique : limite de débit, aucun champ libre non borné, idempotente, 404 neutre pour tout jeton
  mauvais (D-CHL5-16).
- ACHT1903 (D-CHL5-4) : en fin de journée le technicien choisit au plus 3 photos du jour ; le bureau les relit
  (accepter ou retirer) ; seules les photos acceptées paraissent sur la page publique. AUCUN envoi automatique vers
  l'extérieur. Droits : le technicien de l'intervention choisit, qui lit la fiche au bureau relit.
- ACHT1906 (D-CHL5-15) : le technicien de l'intervention peut écrire une note (`noter`) ; `lien-rapport` lui reste
  refusé (403 en clair). Vérifie l'existant, corrige ce qui diffère, un test par droit.
- ACHT1515 heure de départ du dépôt de demain (`heure_depart_depot`, `null` aujourd'hui : d'où peut-elle venir ? si
  aucune donnée ne la porte, dis-le et laisse `null`) ; ACHT1516 contact du site pour « Appeler le client », derrière la
  règle de contact du CRM (`peut_contacter`) ; ACHT1517 `panneaux_poses` du bilan et la ligne « chantier nettoyé, photo
  prise » ; ACHT1518 « jour N sur M » servi à l'intervention (même valeur que Ma journée et le Planning : une source).
- ACHT1519 : `suivi_client.py:113` lit encore la fin prévue brute ; il lit la date de pose unique (`date_de_pose.py`).
  « Arrivée prévue lundi 21 » alors que nous sommes le 22 : jamais une arrivée prévue dans le passé ; « Matériel
  commandé · 21 déc. » daté après « Pose · 18 déc. » : la chronologie des étapes servies au client est croissante ou la
  date est omise. Le bloc « Technicien : <compte> » : le client ne lit jamais un identifiant ni un courriel de compte.
- ACHT1520 : ligne des garanties (réelles, sinon omise) et « Dernières nouvelles » (les passages d'étape et les photos
  relues, en mots du client).

Page publique : aucune donnée de prix, jamais ; `tests_suivi_client.py` garde le test qui le prouve.

## Fini
Premier commit = contrat poussé ; chaque tâche dans son commit avec son test (rouge avant, vert après, ou « non lancé ») ; flake8, py_compile, `lint-imports` et les gardes touchées verts, sorties citées ; le gel non modifié ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/srv-terrain.md`, poussé.
