# Brief des lanes de CORRECTION — L5 SAV (01/01/2027)

Contexte : `docs/audits/l5-sav/BRIEF-COMMUN.md`. Les constats à corriger, leur preuve, la correction la plus petite, le
fichier de test EXISTANT où mettre le test et les fichiers touchés sont dans
`docs/audits/l5-sav/inventaire/V1-constats-verifies.md` (lis seulement les lignes de TES numéros).

## Règle d'ancrage (mot pour mot)
« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

## Règles
- Tu travailles dans TON worktree, sur ta branche. Un commit par correction, message `fix(sav): <constat> (L5 SAV n° <n>)`.
  Tu ne pousses pas, tu n'ouvres pas de PR, tu ne coches aucune tâche, tu ne touches à AUCUN fichier hors de
  `backend/django_core/apps/sav/`, `frontend/src/pages/sav/`, `frontend/src/features/sav/`, `frontend/src/components/sav/`,
  `frontend/src/api/savApi*`. Un besoin ailleurs = sortie « impossible » avec la raison.
- Test d'abord : écris le test qui échoue sur le code intact, puis la correction. Un test par défaut, dans le fichier de
  test existant nommé par V1 (jamais un nouveau fichier de test si un fichier du même sujet existe ; un fichier de test de
  plus de 2 000 lignes ne grossit pas : prends-en un autre du même sujet).
- AUCUNE migration de base, AUCUN changement de `models.py` ni de `urls.py`. Si la correction en demande un : « impossible ».
- AUCUN changement de ce qu'un CLIENT reçoit ou lit (message, PDF, page publique, montant). Si la correction la plus
  petite en entraîne un : arrête-toi sur ce constat, sortie « impossible — à prouver à l'écran ».
- Entre apps métier (crm, ventes, stock, installations, sav) : jamais d'import de `models` ou `views` d'une autre app ;
  passer par son `selectors.py` / `services.py` existants (une fonction absente là-bas = « impossible »).
- Multi-société : toute requête reste filtrée par la société de l'utilisateur.
- Contrôles locaux, et seulement ceux-là : `python -m py_compile` et `flake8 --max-line-length=120` sur tes fichiers
  Python ; pour le front `npx eslint <fichiers>` et `npx vitest run <ton fichier de test>` (si `frontend/node_modules`
  manque : `npm ci` une fois dans `frontend/`, 10 minutes au plus, sinon dis-le). Pas de Docker. Il n'y a pas de base de
  données ici : les tests Django ne se lancent PAS localement, c'est la CI qui les jugera — relis donc ton test deux fois
  contre les fabriques et les aides du fichier où tu l'écris, et dis clairement « test non lancé ».
- Un fake posé par `mock.patch(...).start()` a toujours son `addCleanup`.
- Sorties possibles par constat : **corrigé** (SHA du commit + commande de contrôle lancée et son résultat) /
  **contesté** (le constat est faux : preuve) / **impossible** (pourquoi).
- Message final : 15 lignes au plus, un constat par ligne, avec la branche et les SHA.
