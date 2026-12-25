# Chantiers L5, lot 3 — brief du lot `srv-syntheses` : Serveur : synthèses, planning, matériel, cartes

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : serveur. Modèle attendu : opus (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-srv-syntheses`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1511, ACHT1512, ACHT1513, ACHT1527, ACHT1900, ACHT1901, ACHT1904.

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- `backend/django_core/apps/installations/synthese_chantiers.py`
- `backend/django_core/apps/installations/planning_semaine.py`
- `backend/django_core/apps/installations/materiel_chantiers.py`
- `backend/django_core/apps/installations/carte_chantier.py`
- `backend/django_core/apps/installations/views/chantier_synthese.py`
- backend/django_core/apps/installations/models_indispo.py (lecture ; existe déjà, FG302)
- backend/django_core/apps/installations/weather.py, views_meteo.py
- backend/django_core/apps/installations/retard_chantier.py (lecture)
- backend/django_core/apps/installations/views/equipe.py (indisponibilités)
- backend/django_core/apps/installations/contract_samples/chantiers_synthese.json, chantiers_aujourdhui.json, chantiers_planning_semaine.json, chantiers_materiel*.json
- les modules de test existants de ces fichiers

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`.

## Ta mission
Contrat d'abord (premier commit : les `contract_samples` étendus et leurs tests de forme), les lots `aujourdhui`,
`planning`, `chantiers`, `materiel` les lisent.

- ACHT1900 (D-CHL5-1) : un modèle d'indisponibilité existe déjà (`models_indispo.py`, `tests_fg302_indispo.py`). Lis-le :
  s'il porte une indisponibilité par ÉQUIPE (équipe, du, au, motif), sers-la dans `planning-semaine` et `aujourdhui` et
  assure la route de saisie par le responsable (droits : qui planifie). S'il ne suffit pas (par personne seulement),
  n'ajoute pas de migration : dis ce qui manque, le lot `srv-terrain` la porte.
- ACHT1901 (D-CHL5-2) : une météo existe (`weather.py`, `views_meteo.py`, `tests_ntmob21_meteo.py`,
  `tests_xfsm21_meteo_planning.py`). Sers, par jour et par chantier daté dans les 7 jours, un risque quand de la pluie
  est annoncée ou que le vent dépasse 40 km/h, pour une pose ou un travail électrique. Seuils en constantes nommées,
  un seul endroit. Bureau seulement : rien de cela ne sort sur une route publique. Aucun appel réseau dans une requête
  de liste si la prévision n'est pas déjà en cache : dis comment c'est servi. Sans prévision : clé absente, jamais un
  risque inventé.
- ACHT1904 (D-CHL5-5) : « client sans nouvelle depuis 7 jours » dans « À régler » de `aujourdhui` (et un drapeau par
  carte dans la synthèse). Comptent comme nouvelle : un message au client, un appel noté, une visite, un passage
  d'étape. Cherche où chacun est enregistré (lecture du CRM par son `selectors.py`). N = 7 en constante nommée. En lot,
  sans requête par chantier.
- ACHT1511 : position du chantier (latitude, longitude du site, déjà stockée ?) servie pour la carte ; absente → `null`.
- ACHT1512 : la carte de « Par étape » dit une phrase utile (« Acompte reçu, matériel à commander », « Réception à
  faire », « installé depuis 9 jours, réception pas encore faite ») au lieu de « tout va bien : Signé ». Une seule
  source avec la « prochaine action » de la fiche et la ligne d'Aujourd'hui (cherche les trois lecteurs). Une carte de
  la colonne Réceptionné qui a un reste à encaisser ne dit pas « tout va bien ».
- ACHT1513 : Matériel dit « Aucun chargement prévu » pour demain alors que le Planning et Ma journée montrent Usine
  jour 4 sur 4 demain ; Villa Idrissi est datée « Lun. 21 · équipe à choisir » dans Matériel et absente du Planning. Une
  seule lecture de « qui pose quel jour » pour Matériel et Planning.
- ACHT1527 : `planning-semaine` sert la charge de la semaine avec son nombre de jours (l'écran écrit « jours · 7
  interventions » sans chiffre), nomme un conflit par une personne (`nom_personne`), sert la légende complète.

D-CHL5-6 (règle unique du retard), D-CHL5-11 (« à encaisser » = acompte et solde) et D-CHL5-14 (initiale d'équipe)
sont CONFIRMÉS : ne les change pas.

## Fini
Premier commit = contrat poussé ; chaque tâche dans son commit avec son test (rouge avant, vert après, ou « non lancé ») ; flake8, py_compile, `lint-imports` et les gardes touchées verts, sorties citées ; le gel non modifié ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/srv-syntheses.md`, poussé.
