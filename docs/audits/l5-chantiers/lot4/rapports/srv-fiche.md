# Lot 4, chantier « srv-fiche » : champs de la fiche et écran Réception (25/12/2026)

Base : `origin/dev-l5-chantiers-lot3` (e6b4595e47) + fusion de `origin/lane/l5ch4-reserve-conflit` (`dc81825ad7`).
Branche de travail `lane/l5ch4-srv-fiche`, poussée sous le nom `claude/focused-ritchie-d22ac9` (seule branche du lot 4
que cette session a le droit de pousser). Points faits en ligne, sans sous-agent : ils touchent les mêmes fichiers.

**Rien n'a été vu à l'écran** : ni pile, ni navigateur. Les tests du serveur sont écrits mais **non lancés** (ni Django
ni base ici). Les tests d'écran, eux, ont été lancés.

## Ce qui est fait

| Point | Commit | Ce que la route ou l'écran dit maintenant | Test |
|---|---|---|---|
| 1 | `76f4d2e955` | Le détail sert `reserves_ouvertes` et `sans_nouvelle_jours`, lus de la carte du tableau (calculée une fois) | `tests_fiche_lot4.py` |
| 2 | `97f4e738bf` | `equipements_parc {nombre, visibles, code, motif}` au détail | `tests_fiche_lot4.py`, `tests_rejeu_droits_tour7.py` |
| 3 | `fc8306aa45` | « Tout est prêt de notre côté. Pose du … : le client n'a pas encore confirmé. », seulement si acompte, matériel, dossier et date avec équipe sont acquis | `tests_prochaine_action.py` |
| 4 | `5e255b9a51` | `compteurs.photos` = images du chantier + images de ses interventions ; ni son, ni PDF, ni double compte | `tests_fil_chantier.py` |
| 5 | `c61e2029ed` | « Date à fixer » ; « Réserve ajoutée : … » / « Réserve bloquante ajoutée : … » ; dossier « à déposer », « déposé, pas encore approuvé », « refusé » | cinq fichiers de tests |
| 8 | `fff0bb8587` | Mémo hors portée : `audio_hors_portee`, l'écran dit « Enregistrement réservé à l'équipe du chantier » | `tests_argent_chantier.py`, `ReceptionChantier.test.jsx` |
| 7 | `9b24ccaf66` | Cases « Remis au client », notice, numéros de série, texte entier à 360 px | `tests_fiche_lot4.py`, `ReceptionChantier.test.jsx` |

Contrats mis à jour avec chaque champ ; un contrat neuf : `chantier_remise_client.json`. Requêtes constantes sur la
liste : test du point 1 (écrit, non lancé). Le point 2 n'ajoute rien à la liste.

## Réception, point par point

Référence commune : `docs/audits/l5-chantiers/maquettes/captures/Reception.png` et `maquettes/Reception.dc.html`.

- **6. « Modifier »** : comparé au code de la maquette. À droite de la carte, 48 px de haut, 18 px de marge, coins de
  12 px, fond clair : conforme, rien à corriger. La maquette ne dessine aucun dialogue : celui qui existe reste.
  « Lever » et « Retirer » le précèdent (écart gardé, E4).
- **Cases « Remis au client »** (carte de droite de la maquette) : une pièce au dossier se coche ; une pièce qui manque
  garde « manque », sans case. Route `POST chantiers/<id>/remise-client/`. **Aucune migration** : la coche est une ligne
  du journal du chantier, avec qui et quand ; la décocher écrit une seconde ligne. « N sur M » compte désormais ce qui
  est remis, plus ce qui est au dossier : **un chantier existant repart donc à « 0 sur N »**. Mêmes droits que joindre
  une photo à une réserve ; chantier annulé : le Directeur seul, par le passe-outre commun.
- **Numéros de série** : « 15 sur 15 relevés », le compte déjà servi à l'intervention.
- **Notice simple d'utilisation** : lue dans les documents du chantier (type « Manuel d'exploitation et maintenance ») ;
  sinon « à joindre ». Aucune notice type n'existe dans le dépôt : c'est un document à écrire, pas du code.
  Notice et séries restent hors du compte, car le dossier de remise ne les exige pas ; la maquette, elle, les compte.
- **Civilité** : déjà servie (`entete_chantier._avec_civilite`, « M. Youssef Bennani » si elle est saisie sur le lead).
- **RC12-1** : sous 480 px, l'état d'un temps passe à la ligne au lieu d'être coupé. À revoir à 360 px.
- **RC7-6, RC7-7** : déjà corrigés au lot 3 (`039a8fa649`).

## Bloqué : des textes manquent

- **RC10-1 à RC10-4** : `lot3/verdicts-12/Reception.md` n'est sur aucune branche distante (les verdicts s'arrêtent à 8,
  ceux de Réception à 7). Rien n'est corrigé pour ces quatre écarts.
- **T10-2 (`_point_du_materiel`)** : `verdicts-12/Fiche.md` et `verdicts-10/Fiche.md` sont absents aussi. Fonction non
  touchée. Les points 3 et 5 suivent la maquette, faute de ces verdicts.
- **« Il n'a pas encore répondu au message du 16 »** (maquette de la fiche) : la date du message n'est pas servie ; le
  texte ne l'invente pas.

Une action règle les deux premiers : pousser les dossiers `verdicts-9` à `verdicts-12`.

## Questions pour Reda (rien n'est construit)

1. **RC7-10, « Dicter » une réserve depuis Réception ?** a) Oui, avec le son (demande une migration). b) Oui, texte
   seul, par la dictée du clavier. c) Non.
2. **RC7-11, prévenir le client quand une réserve est levée ?** a) Oui, un message WhatsApp prêt, envoyé d'un toucher.
   b) Non, et la phrase de la maquette reste absente.
3. **RC7-12, la promesse sous la signature (« le client reçoit son dossier par WhatsApp ») ?** a) Oui, un message prêt
   après la signature. b) Non, on garde la phrase actuelle.
4. **RC7-13, qui fournit la notice ?** a) Une notice TAQINOR unique, jointe à chaque chantier. b) Une notice par
   marque d'onduleur. c) Chacun la joint à la main, comme aujourd'hui.
5. **RC7-14, « Créer maintenant » les identifiants de l'application ?** a) Un champ pour noter l'accès créé chez le
   fabricant. b) Un lien vers le site du fabricant. c) Pas de bouton.

## Contrôles lancés

- `npx vitest run src/features/installations src/pages/installations` : 82 fichiers, 1 709 tests passés.
- `eslint` (Réception, API, test Matériel) et `flake8` (120) : aucun message.
- `lint-imports` : 22 gardés, 0 rompu.
- `check_api_contract`, `check_openapi_shapes`, `check_ownership`, `check_tenant_isolation`,
  `check_tests_source_regex`, `check_stages` : OK. `check_api_shapes` : en retard, régénéré par `--write`.
- `check_forme_code --base origin/main` : **ÉCHEC**, un constat, `apps/documents/tests/test_contrats_api.py`
  (2 001 lignes), fichier que cette branche ne touche pas.
- `check_openapi_schema` : **ÉCHEC**, Django absent. `docs/openapi-schema.yml` n'est pas modifié et doit être régénéré
  (`equipements_parc`, `reserves_ouvertes`, `sans_nouvelle_jours`, `remise-client/`).

## Pour le pli

Fusion simulée (`git merge-tree`) : aucun conflit dans un fichier de cette branche. Deux conflits existent dans des
fichiers qu'elle ne touche pas : `docs/CODEMAP.md` avec `dev-l5-chantiers-lot4`, et `tests_montants_reserves.py` avec
`l5ch4-reponses-2412` (ce dernier déjà présent entre le lot 3 et cette lane).
