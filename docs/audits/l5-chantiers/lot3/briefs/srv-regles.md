# Chantiers L5, lot 3 — brief du lot `srv-regles` : Serveur : règles d'étape et d'argent

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : serveur. Modèle attendu : opus (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-srv-regles`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1428, ACHT1500, ACHT1908, ACHT1514.

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- `backend/django_core/apps/installations/services.py`
- `backend/django_core/apps/installations/views/installation.py`
- `backend/django_core/apps/installations/jalon_reception.py`
- backend/django_core/apps/installations/regime.py (lecture)
- `backend/django_core/apps/installations/prochaine_action.py`
- backend/django_core/apps/installations/tests_acht_machine_etats.py, tests_synthese_chantiers.py, tests_prochaine_action.py et les modules de test existants de ces fichiers
- backend/django_core/core/passe_outre.py (lecture ; n'y ajoute qu'une entrée si le registre l'exige)

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`.

## Ta mission
Quatre décisions de Reda du 23/12 changent des règles. Deux touchent des comportements que le gel K10
(`test_gel_l5_chantiers.py`, `docs/audits/l5-chantiers/lot1/GEL-K10.md`) décrit : tu ne modifies PAS le gel. Lis-le
d'abord et dis, pour chaque tâche, quel test du gel regarde le comportement et s'il tient après ton changement. S'il ne
peut pas tenir, ARRÊTE cette tâche, pousse le reste, et écris exactement quel test et pourquoi : l'orchestrateur porte
la question.

- ACHT1428 : `POST` d'émission du PV de réception avant l'étape « Installé » → refus en mots clairs (ce qui ne va pas,
  quelle étape manque), jamais un code nu ; le Directeur passe outre par le mécanisme commun. Cherche TOUS les chemins
  d'émission (vue, service, lien public, tablette).
- ACHT1500 (D-CHL5-21) : aujourd'hui `services.raison_machine_etats` refuse tout saut (409, texte figé par
  `test_saut_en_avant_409_texte_exact`). Nouveau : le refus d'un saut en avant est marqué « passable outre » pour le
  SEUL Directeur ; s'il passe outre (mécanisme commun de `core/passe_outre.py`, avec son motif), le chantier traverse
  CHAQUE étape intermédiaire dans l'ordre, avec les effets de chacune (stock sorti à « Installé », garantie à
  « Réceptionné », jalons, événements), dans une transaction, et une ligne au journal dit le saut et son auteur. Sans
  passer outre, le Directeur reçoit le même 409 au même texte ; tout autre profil aussi. Les conditions qui ne sont pas
  des gels de statut (acompte encaissé pour planifier…) : dis dans ton rapport comment chacune se comporte pendant un
  saut, n'en lève aucune en silence.
- ACHT1908 (D-CHL5-17) : `_avancer_materiel_commande` appelle avec `exiger_couverture=False` et avance dès qu'un bon de
  commande fournisseur existe en BROUILLON. Nouveau : il faut un bon ENVOYÉ. Cherche tous les appelants.
- ACHT1514 (D-CHL5-23) : atteindre « Matériel commandé » marque atteint le jalon de la tranche matériel, « Installé »
  celui de la tranche pose (aujourd'hui seule la réception marque le sien, `jalon_reception.py`). Une seule écriture du
  jalon (pas de doublon, garde AUD321), revenir en arrière ne laisse pas un jalon faux. D-CHL5-11 tient : « à encaisser »
  = acompte et solde ; dis dans ton rapport ce que la colonne affiche alors pour une tranche intermédiaire, sans changer
  D-CHL5-11.

Contrat d'abord : `contract_samples` du détail du chantier (clé qui dit qu'un refus est passable outre, pour le lot
`chantiers`) poussé en premier commit.

## Fini
Premier commit = contrat poussé ; chaque tâche dans son commit avec son test (rouge avant, vert après, ou « non lancé ») ; flake8, py_compile, `lint-imports` et les gardes touchées verts, sorties citées ; le gel non modifié ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/srv-regles.md`, poussé.
