# L5 CRM fiche et liste — passation vers une session neuve (écrite le 31/12/2026)

À lire EN ENTIER avant toute action, puis `ETAT.md` (section « REPRENDRE ICI ») et `TACHES.md` du même dossier.

## 1. Où est quoi

- **Les notes de la campagne ne sont PAS sur `main`.** Elles vivent sur la branche `claude/loving-mclaren-fe7288`
  (64 commits de docs, 30 fichiers, tout dans `docs/audits/l5-crm-fiche/`) : `TACHES.md` (312 tâches), `ETAT.md`,
  `recherche/`, `maquette/` (+ `CHOIX.md`), `docs/audits/l5-crm-commun/jetons-maquette.css`. La session neuve
  travaille dans ce worktree (`C:/dev/taqinor-os/.claude/worktrees/loving-mclaren-fe7288`) ou repart de cette branche ;
  elle commit ses notes dessus (docs seulement, jamais de code produit sur cette branche).
- **Preuves** (hors dépôt) : `C:/dev/taqinor-pile-revue/preuves-crm-fiche/` — verdicts de relecture, `essai-liste.md`,
  `essai-liste-b1.md`, `taches-prouvees-pr1809.md`, `taches-prouvees-pr1813.md` (le tableau tâche par tâche de ce
  qui manque à chaque tâche partielle : c'est la liste de travail la plus utile pour reprendre).
- **Brief des relecteurs** : il était dans un dossier temporaire de session (peut avoir disparu) ; le réécrire en
  dix lignes si besoin (pas de production, pas de mot de passe affiché, comptes `anon_*` lus sans les imprimer,
  aucun fichier du dépôt modifié, verdict + captures dans le dossier de preuves).

## 2. État au 29/12/2026, 00:30 UTC (rien fait depuis)

- **Dix PR fusionnées** : 1771, 1772, 1773, 1777, 1789, 1803, 1805, 1806, 1809, 1813. Les neuf premières sont en
  ligne (déploiement du 29/12 à 00:00 UTC). **La 1813 (nouvelle liste des leads, commit 47fd109476) était fusionnée
  mais NON déployée** au moment de l'arrêt : vérifier (`git log -1` sur le serveur = lecture seule, ou demander à
  la session calepinage) avant de dire à Reda ce que Meryem voit.
- **Tâches : 105 cochées sur 312, 207 ouvertes.** La LISTE est livrée ; le gros du reste est la FICHE du lead
  (aucun écran de fiche reconstruit) et les clauses manquantes des 36 tâches « partielles » de la liste.
- **Branches sauvées sans PR** (toutes `origin/l5-crm-fiche/…`) : `s48-dernier-contact-et-409` (touche
  `apps/visites/selectors_delais.py` : accord des visites nécessaire), `s49-compteurs-et-libelles` (trois gardes
  rouges), `e-291-menu` (non relue, à refaire sur `main`), `s30b-nom-facture`, `s15b-extractions`, `reprise-notes`
  (`docs/audits/l5-crm-fiche/reprise/` : essai à blanc des goldens du suivi + tableau des branches serveur).
  Toutes datent d'avant la 1813 : les rebaser sur `main` avant de les juger.
- **Sessions cloud** de la campagne (serveur `session_011QAenaM68xrdZ3kE9gV3FE`, écran
  `session_011QAenaPB9UddxKKorwrtXM`) : arrêtées, tout poussé. Les réutiliser si elles répondent encore (elles ont
  le contexte), sinon en ouvrir deux neuves, jamais plus de deux.

## 3. Questions à poser à Reda dès le début (outil de question, recommandation d'abord)

1. Thème sombre : la liste suit le thème sombre, l'écran du suivi (`/crm/relances`) reste clair. Captures :
   `preuves-crm-fiche/essai-liste/100-sombre-relances.png` et les captures sombres de la liste.
2. Une mise au Froid à la main « Trop cher » / « Budget » compte désormais comme objection de prix dans l'analyse
   des pubs (`apps/crm/attribution_selectors.py`, `apps/adsengine/comment_mining.py`) : garder ou exclure.
3. L5F-300 : raison de score « Lead récent » (+7 sur un lead de 9 jours ; `apps/crm/scoring.py`).
4. L5F-307 : vue d'ouverture au téléphone (aujourd'hui « Par étape » partout, `DEFAULT_VIEW` dans `urlFilters.js` ;
   la maquette du téléphone montre la liste).
5. Par quoi reprendre : finir les restes de la liste (L5F-305 à 312 + clauses partielles) ou attaquer la fiche.

## 4. Décisions de Reda déjà prises (ne pas reposer)

Tri par défaut « la plus urgente d'abord » ; « Déplacer vers… » avec « Annuler » (pas encore tenu en masse :
L5F-306) ; touches 1-4 retirées ; territoires supprimés si table vide ; prévision visible si demandé ; filtre de
score chaud ET froid ; « Annuler » pour Froid seulement ; opposés gardés ; fiche modifiée à deux = le serveur
refuse ; menu actuel gardé ; téléphone sur une ligne ; colonne du tableau masquée pour l'instant ; carte comme la
maquette ; saisie express gardée ; délai de premier contact = ses leads à elle ; « joint » compte ; message préparé =
modèles déjà dans l'ERP ; approbation des écrans « tout d'un coup à la fin » ; pas d'essai avec Meryem ; démonstration
sur l'ERP d'essai directement ; site public : attendre.
Décisions prises par l'orchestrateur, dites à Reda sans objection : seuils de densité APX8 alignés sur la maquette ;
la liste suit le thème sombre.

## 5. Règles de la campagne (loi en vigueur à l'arrêt)

- Session locale = orchestrateur seulement, **aucun agent local n'implémente** ; deux sessions cloud (Opus) écrivent
  le code. Au plus 5 agents de lecture sur le poste, modèle toujours nommé, relecteurs et vérificateurs en opus
  (`verificateur-leger`, `relecteur-leger`), bloc de preuve mot pour mot.
- **UNE seule PR `l5-crm-fiche/*` ouverte à la fois.** Une seule PR en CI à la fois pour calepinage + fiche + suivi :
  l'aiguilleur (`local_2dca6334-86a0-4075-a802-7d0b3d833ac4`) donne le « FEU VERT » ; les sessions cloud ne poussent
  rien sans mon accord écrit. Vérifier si cette règle et ces sessions existent encore ; sinon le demander à Reda.
- La consigne du 28/12 (« plus aucune nouvelle tâche, une dernière PR ») venait du quota de la semaine à 99 % ;
  elle est levée seulement si Reda relance la campagne (ce prompt le fait).
- Ce L5 est seul propriétaire de `apps/crm/models.py` et des migrations du CRM ; `webhooks.py` et les blocs
  `cadence_*` se lisent, ne se réorganisent pas ; le suivi (part 2) n'écrit pas dans les fichiers de la fiche et
  inversement ; ne rien casser aux visites.
- Restructuration : tests qui figent le comportement d'abord, puis déplacement, un sujet par lot ; jamais rangement
  et comportement dans le même lot.
- Je ne déploie pas : seule la session calepinage déploie. À chaque fusion : lui dire le lot (migrations ou non),
  et une ligne pour Meryem. Production en lecture seule, aucun mot de passe tapé, `comptes.txt` jamais recopié ni
  affiché. Dépôt public : aucun nom de client.
- `gh pr merge --auto --merge` ; jamais force-push, --amend, squash. Une tâche n'est cochée que si TOUT son
  « fini quand » est prouvé par un vérificateur neuf.

## 6. Leçons de cette session (elles changent la façon de faire)

1. **L'essai sur l'ERP d'essai AVANT la fusion automatique.** La 1813 était verte partout et portait un défaut
   bloquant (colonnes pleines dites vides pendant un chargement de plus d'une minute) que seul l'essai réel sur
   1 579 leads a montré. Ordre : CI verte → `livrer.sh` → un `relecteur-leger` sur les parcours → fusion automatique.
2. **Les tests de parcours Playwright ne tournent pas sur les PR** : `leads`, `leads-board`, `leads-density`,
   `visual` sont nocturnes ou manuels (`release-verify.yml`). Les lancer à la main sur la branche, sinon la clause
   « spec joué » manque à toutes les tâches (cause de 36 partielles).
3. **Les tests de feuilles de style** (`node --test "src/**/*.test.mjs"` dans `frontend/`) ne sont lancés ni par
   vitest ni par stage-names : les faire tourner avant chaque poussée (pas de `:hover` hors `@media (hover: hover)`,
   pas de z-index ni de couleur en dur).
4. **Écrire le « fini quand » en clauses que la PR peut prouver seule**, et faire écrire à la session cloud, dans la
   description, la preuve de chaque clause. Le vérificateur est strict et c'est voulu.
5. **Une PR par lot gros et cohérent**, pas de petites PR : avec une seule PR en CI pour trois campagnes, chaque PR
   coûte une attente d'aiguillage. La 1813 (141 fichiers) est passée en une fois.
6. **Ne jamais annuler (`git revert`) la fusion d'une autre branche dans la sienne** (l'ancienne 1812 aurait effacé
   un lot du calepinage de `main`). Si une tête étrangère doit être reprise, la fusionner et la laisser.
7. **Pendant un déploiement** : rien dans `main`, rien sur l'ERP d'essai ; sortir sa PR de la file
   (`dequeuePullRequest`) et la remettre au « déployé », en prévenant l'aiguilleur AVANT (il a cru à un défaut).
8. **Lire l'heure (`date -u`) avant d'en écrire une** ; mes heures devinées étaient fausses de 15 à 20 minutes.
9. **Vérifier avant d'annoncer** : j'ai annoncé à tort « la liste reste claire en thème sombre », et écrit une tâche
   de garde de route (L5F-303 première version) qu'il a fallu annuler parce qu'elle aurait retiré une page à un chef
   d'équipe. Lire le code ou la capture d'abord.
10. **Effets de bord entre écrans** : les styles de la liste (`30-board-lb.css`) touchent la liste des Clients
    (étoile de la vue par défaut). Toute PR de style : capture des écrans voisins (Clients, suivi, cockpit).
11. **Coût** : 342 $ pour l'orchestrateur local et ses 64 agents, dont 159 $ d'orchestrateur à 266 k de contexte
    moyen. Un lot = une session neuve ; réveils à 15-20 minutes sans message quand rien ne change ; un seul
    vérificateur par fusion.
12. `gh` est lent (timeout 240 s) ; `git fetch origin` nu peut échouer sur une ref : utiliser un refspec explicite.

## 7. Prochaine étape proposée

1. Vérifier l'état réel (`main`, déploiement de la 1813, sessions vivantes, règle de l'aiguilleur).
2. Poser les cinq questions de la section 3.
3. Premier lot conseillé, petit et visible : L5F-305 à 312 + l'étoile de la liste des Clients (L5F-162) + « Dernier
   contact » dans le tri (L5F-164) + jouer `leads.spec.js` et `leads-density` sur le code fusionné pour fermer les
   clauses manquantes. Puis la fiche du lead, maquette d'abord montrée à Reda (elle existe : `maquette/`, `CHOIX.md`).
