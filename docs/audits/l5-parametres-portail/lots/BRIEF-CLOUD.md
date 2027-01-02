# Brief commun des sessions cloud — construction (campagne L5 six modules)

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

Tu construis UN lot de ton module. Tout ce qu'il te faut est sur la branche `origin/l5-pp/notes`, dossier
`docs/audits/l5-parametres-portail/` (lis-le avec `git show origin/l5-pp/notes:<chemin>` ou un worktree à part ; ne
construis PAS sur cette branche).

## À lire d'abord (dans cet ordre, rien d'autre en entier)
1. `DECISIONS.md` — les huit décisions du fondateur (D-PP-1 à 8). Elles priment sur le tri.
2. `tri/<ton module>.md` — la ligne ENTIÈRE de chaque tâche de ton lot (« fini quand », fichiers, classe).
3. `tri/CHEVAUCHEMENTS.md` — si une de tes tâches y figure comme appartenant à un autre module, ne la fais pas, dis-le.
4. `maquettes/<ton module>-NOTES.md` et les captures `maquettes/captures/<Module>-*.png` des écrans que ton lot touche :
   la maquette fait foi pour l'écran (un seul bouton doré par écran, textes en français simple).
5. `etape0/<ton module>/constats.md` pour les constats cités par tes tâches.

## Ce que tu fais, ce que tu ne fais pas
- Seulement les tâches de classe **B, C ou D** de ton lot. Une tâche dont la ligne dit « dépend de la décision N » ou
  de classe H, I, F, G, A, E : tu ne la fais pas et tu le dis dans le rapport. Tu n'inventes aucune décision.
- Un test par tâche, écrit avant le correctif et vu rouge quand c'est possible, dans le fichier de tests voisin existant.
- Ne touche qu'aux fichiers de ton module (ceux de la colonne « fichiers »). Entre applications métier
  (crm, ventes, stock, installations, sav) : jamais d'import de `models` d'une autre, passer par ses `selectors.py` /
  `services.py`. Tout modèle neuf porte `company` ; toute vue filtre par `request.user.company`.
- **Fichiers « murs » (2 000 lignes et plus) : ils ne doivent PAS grossir** (`authentication/views.py`,
  `apps/stock/services.py`…). Mets le code neuf dans un fichier voisin. Contrôle avant de pousser, sur tes commits :
  `python scripts/check_forme_code.py --base origin/main` (il juge HEAD, pas l'arbre de travail).
- Le bouton maison ignore un second clic pendant 400 ms (`ui/Button`) : un essai qui reclique attend 450 ms.
- Aucune migration destructive. Une migration additive est permise si la tâche l'exige : dis-la dans le rapport.
- Rien sur aucun serveur, aucun déploiement, aucune donnée de production.
- Ventes, SAV, Reporting, page d'accueil et approbations appartiennent à d'autres sessions : n'y touche pas.

## Branche et livraison
- Pars de la base nommée dans ton message (par défaut `origin/main`). Branche : celle nommée dans ton message.
- Un commit par tâche, message court en français commençant par l'identifiant de la tâche.
- Avant de pousser : tests du module (`python manage.py test <app>` ou la commande du dépôt ; `npx vitest run <fichier>`
  et `npx eslint <fichiers>` pour l'écran), `flake8`, le contrôle de forme ci-dessus.
- **Pousse la branche. N'ouvre AUCUNE pull request** (règle du fondateur : une seule PR à la fois pour toute la
  campagne ; le poste plie ta branche dans la sienne). Ne pousse jamais sur `main` ni sur la branche d'un autre.
- Si tu lances des sous-agents : modèle explicite à chaque appel (sonnet par défaut, opus pour l'authentification, les
  droits et la sécurité, haiku pour chercher), ce bloc « Before reporting progress… » recopié mot pour mot, 5 tâches au
  plus par agent.

## Rapport
Dernier commit de ta branche : `docs/audits/l5-parametres-portail/lots/rapports/<branche>.md`, 40 lignes au plus.
Par tâche : faite / non faite (pourquoi), SHA, nom du test, sortie réelle de la commande. Puis : ce qui n'a pas été
lancé, ce que tu as vu hors de ton lot (sans y toucher), les questions pour le fondateur. Ton dernier message redit
ce rapport en 12 lignes.
