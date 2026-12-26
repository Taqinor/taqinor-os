# Prise en main — brief commun des lanes de construction

À lire EN ENTIER par chaque lane avant d'écrire une ligne. Le texte de ta tâche (dans le plan nommé par ta consigne)
fait foi ; ce brief donne le cadre.

## Ce qu'on construit
Une « Prise en main » : un parcours d'accueil que le Directeur accorde ou non à un nouvel employé. Un **geste** est
déclaré par l'app qui possède la fonction (fichier `prise_en_main.py`), montré seulement à qui en a le droit, et coché
par un fait réel (événement du bus ou fait en base), jamais par un clic de l'employé sur une case.
Documents : `docs/audits/l5-onboarding/contrat-de-sortie.md` (critères K1-K21, décisions de Reda),
`conception.md`, `inventaire.md`, `inventaire-gestes.md`, `maquettes/` (le dessin fait foi : un fichier `.dc.html` par
écran, à ouvrir dans un navigateur ; `maquettes/BRIEF-MAQUETTES.md` pour les données d'exemple).
Écart connu : `conception.md` fait encore valider « Prêt » par le Directeur ; le contrat dit **le référent** — le
contrat gagne.

## Règles de la maison (non négociables)
- **Multi-société** : tout nouveau modèle porte une FK `company` ; toute vue filtre par `request.user.company` et
  force `company` à la création, jamais depuis le corps de la requête.
- **Frontière entre apps** : entre `crm`, `ventes`, `stock`, `installations`, `sav`, on passe par le `selectors.py`
  (lectures) ou `services.py` (écritures) de l'app cible, ou par une FK en chaîne ; jamais d'import de ses `models` ou
  `views`. `core` ne dépend de rien. `lint-imports` (dans `backend/django_core`) doit rester vert.
- **Invisible tant que l'interrupteur est éteint** : rien de ce que tu construis ne s'affiche ni ne répond tant que
  l'interrupteur `prise_en_main` est éteint ; éteint par défaut.
- **Étapes du pipeline** : jamais de liste d'étapes en dur, tout vient de `STAGES.py`.
- **Devis** : ne touche à aucun rendu PDF ; `/proposal` reste le seul chemin ; `prix_achat` n'apparaît dans aucune
  sortie vue par un client ou un employé non autorisé.
- **Numérotation** : jamais `count()+1` ; `apps/ventes/utils/references.py`.
- **Migrations** : additives seulement (table neuve, colonne avec valeur par défaut) ; relis le dernier numéro de
  migration de l'app sur `origin/main` au moment d'écrire ; une migration par tâche au plus ; `makemigrations --check`
  doit rester propre.
- **Mots visibles** : jamais « onboarding », « checklist », « tutoriel », « tour » dans un texte que l'utilisateur lit ;
  vouvoiement ; français simple.
- **Périmètre** : seulement les fichiers que ta tâche nomme (plus leurs tests). Ce que tu vois d'autre : une note dans
  ton rapport, pas une correction.
- **Tests** : chaque tâche livre ses tests (le « fini quand » de la tâche est un test). Jamais de test sauté,
  désactivé ou affaibli pour passer au vert.

## Vérifier avant de dire « fait »
- Backend : `cd backend/django_core && ruff check . && lint-imports` ; puis les tests de tes modules. Une base
  Postgres locale peut manquer dans ce conteneur : essaie (`python manage.py test <module> --keepdb`), et si la base
  n'est pas joignable, dis-le tel quel — la CI jugera. Ne dis jamais « tests verts » sans la sortie.
- Frontend : `cd frontend && npx eslint <tes fichiers> && npx vitest run <tes tests>`.
- Gardes : `python scripts/check_stages.py`, `python scripts/check_ownership.py --base origin/main`,
  `python scripts/check_ecrans_atteignables.py` si tu touches une route ou un écran.
- Un écran : capture Playwright à la taille de sa maquette (Chromium préinstallé, `require('playwright')`, ne rien
  installer), posée à côté de la capture de la maquette, et regarde les deux toi-même avant d'écrire ton verdict.

## Git
Tu travailles dans TON worktree, sur TA branche. Commits petits, un par tâche, message
`feat(prise-en-main): PEM<n> — <ce qui est fait>`, terminés par ces deux lignes :
```
Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01XrNECCdDxHUCvqPcdEd6nu
```
Ne pousse RIEN, ne coche RIEN dans un plan, ne touche ni à `docs/plans/` ni à `docs/CODEMAP.md` : l'orchestrateur
assemble, vérifie, coche et pousse.

## Rapport de fin (court)
Par tâche : fait / partiel / bloqué ; le SHA du commit ; la commande de vérification lancée et ses dernières lignes ;
ce qui n'a PAS pu être vérifié ici ; les faits du code qui contredisent le texte de la tâche ; les notes hors périmètre.

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

## Formes posées par le socle (PEM1-PEM3, à utiliser telles quelles)
Tout est sous `backend/django_core/apps/onboarding/`.
1. Échantillons du contrat : `contract_samples/prise_en_main_{moi,suivi,registre}.json`, pour
   `GET /api/django/onboarding/prise-en-main/{moi,suivi,registre}/`. Ils font foi pour toute réponse d'API et tout écran.
2. `moi` : accorde, profil (debute|metier), referent{id,nom,role,telephone}, mot{texte,le,auteur}, plus_tard_le,
   reponse_referent{reponse: vu_faire|pas_encore, le}, pret{le,par,valide_soi_meme}, geste_suivant,
   paliers[{cle: aujourd_hui|cette_semaine|ensuite, titre, faits, total, termine_le, gestes[{cle,titre,pourquoi,
   se_coche_quand,module,chemin,ancre,etat: a_faire|fait|sait_deja|nouveau,fait_le,preuve}]}]. `faits`/`total` ne
   comptent jamais `sait_deja`.
3. `registre` : les 24 clés de gestes sont dans cet échantillon ; `ancre` = `geste-<cle-en-tirets>` = la valeur de
   l'attribut `data-aide` à poser sur l'élément d'écran.
4. Déclarer un geste, dans `apps/<app>/prise_en_main.py` :
   `from apps.onboarding.registre_gestes import GestePriseEnMain, declarer` puis
   `GESTES = declarer(GestePriseEnMain(cle=…, …), …)` (arguments nommés seulement).
5. `preuve` : `'ouverture'` (sans `lire`) | `'fait'` → `lire(user, depuis)` | `'evenement:nom[,nom2]'` →
   `lire(**kwargs_du_signal)`. `lire` rend `(auteur, le, texte)` ou None.
6. `collecter_gestes()` → dict clé→geste trié ; `gestes_pour(user)` ; `RegistreGestesError` ; `PALIERS`.
7. Modèles (tous `TenantModel`) : `PriseEnMainAccord` (user OneToOne, related `prise_en_main` ; accorde, accorde_par,
   accorde_le, profil, referent, mot, mot_par, mot_le, plus_tard_le, reponse_referent, reponse_referent_le, pret_le,
   pret_par, valide_soi_meme) ; `PriseEnMainAvancement` (user, cle, version, etat, fait_le, preuve, sait_deja_par ;
   unique user+cle) ; `PriseEnMainOuverture` (user, cle, nombre, premiere_le, derniere_le) ; `PriseEnMainReglages`
   (gestes_masques, proposer_nouveaux_comptes ; un par société).
8. À corriger en PEM4/PEM5 : `gestes_pour` compare le NOM exact du rôle ; les rôles semés « Commercial terrain » et
   « Technicien responsable » ne recevraient aucun geste. Un geste se donne à qui a le droit (`has_erp_permission`)
   ET dont le rôle appartient à la famille visée (Commercial*, Technicien*) — décider par le droit d'abord.
9. Base de test locale : Postgres 16 tourne dans le conteneur (paquet pgvector installé). Crée TA base
   (`createdb pem_<lettre>`), ne réutilise pas celles d'une autre lane. Un `migrate` complet prend plus de 25 minutes :
   lance les tests de tes modules avec `--keepdb`, pas un migrate à vide.

## Gardes de CI apprises au premier passage (26/12)
- Un fichier de test NEUF fait échouer `check_test_placement` sauf s'il est cité sur la tâche cochée : ajoute tes tests
  à un module de test existant quand il y en a un ; sinon écris dans ton rapport la ligne exacte
  « Nouveau fichier car : `<chemin>` (<raison>) » pour que l'orchestrateur la porte sur la tâche.
- Un composant d'écran neuf non monté fait échouer `check_ecrans_atteignables.py` : dis-le dans ton rapport.
- Toute structure neuve (modèle, route, écran) change l'empreinte de `docs/CODEMAP.md` : ne touche pas à CODEMAP,
  mais liste dans ton rapport ce que tu as ajouté (une ligne), l'orchestrateur met la carte à jour.
- Les réponses d'API simulées dans un test front doivent égaler les échantillons du contrat (`check_api_shapes`).
- Un champ ajouté à un modèle qui porte un montant décale `docs/currency-audit.md` : rejoue `python scripts/check_money_monodevise.py --write` et commite-le. De même `docs/openapi-schema.yml` (`python scripts/check_openapi_schema.py --write`, 0 avertissement) pour toute route neuve.
