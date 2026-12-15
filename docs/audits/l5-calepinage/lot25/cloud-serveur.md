# Session cloud « serveur » — calepinage, lot 25 (15/12/2026)

Rôle : corrections serveur et preuves par de vrais tests Django. Cette session n'ouvre aucune PR, ne fusionne rien, ne déploie rien, ne coche aucune tâche.
Référence de départ : `origin/dev-lot24`. Le lot 24 a été fusionné pendant la session (`origin/main` = 19b2535bc). ATTENTION : la référence locale de cette session (`d194537e62`, la tête de `dev-lot24` au départ) a 14 commits de retard sur `main` (14 fichiers, aucune migration ; côté serveur : `resynchronisation.py`, `etude_chiffrage.py`, `pret_a_envoyer.py`, `simulation_auto.py` et deux tests). Les comparaisons « référence contre branche » de ce rapport sont faites sur cette base commune ; les branches de correction sont ensuite fusionnées avec `origin/main` et rejouées, c'est dit dans chaque section.

## 0. Essai de dix minutes — environnement de test

| Élément | État | Preuve |
|---|---|---|
| Postgres 16 + pgvector | installés sur la machine (paquet `postgresql-16-pgvector`), sans Docker (aucun démon Docker ici) | `vector.control` présent ; grappe démarrée |
| Redis | `redis-server` local | `redis-cli ping` → `PONG` |
| Dépendances Python | `requirements-dev.txt` installé dans un venv (Python 3.13) | installation sans erreur |
| Réglages | ceux du job CI `backend-tests` (aucune clé réelle ; `max_locks_per_transaction = 2048`) | fichier d'environnement de la session |
| Module sans base | `apps.calepinage.tests.test_acal_aire_du_pan` : 5 tests, OK | sortie : `Ran 5 tests … OK` |
| Base de test migrée (comme la CI) | EN COURS : 2 421 migrations à rejouer à froid, environ 20 par minute sur un cœur (988 faites à 16 h 12 UTC) | mise à jour en fin de rapport |
| Base de test RAPIDE | PRÊTE : tables créées depuis les modèles (`TEST.MIGRATE=False`), extensions `vector`, `btree_gist`, `pg_trgm`, `unaccent` posées à la main ; SANS les données semées par migration ni le SQL écrit dans une migration | `apps.calepinage.tests.test_calx390_budgets_requetes` sur `origin/dev-lot24` : `Ran 12 tests in 6.393s — OK` |
| MinIO | ABSENT (pas de binaire) : un test qui exige le stockage d'objets est classé « environnement » après rejeu sur la référence | — |
| PVGIS | hôte refusé par le réseau de la session : aucun test ne doit en dépendre | refus du proxy constaté |

## 1. ACAL2070 — liste des calepinages (`cloud/serveur-liste`)
**Verdict : FAIT**, tête `9a39e8a493`, poussée (correctif `a0a8c2e860`, fusion de `main` `cd2b68ccde`, reprise `c9a79eb62a`, reprise 2 `9a39e8a493`). Aucune migration. Pas déjà construit (`git log --all -S` : aucune garde d'empreinte de pose dans `lecture_liste`).
- Appelant de production : `apps/calepinage/serializers.py:554-556` (`get_production_kwh_an` → `lecture_liste.production_annuelle`), queryset annoté dans `views/calepinages.py:633`.
- `simulation_perimee_du_calepinage` ne suffit PAS pour la liste : elle refait la conception électrique complète de chaque ligne. La lane a donc rangé une clé additive : la simulation écrit `empreinte_pose_simulee` (le `layout_hash` du porteur) au niveau haut du résultat, hors de l'en-tête « simulation » dont les clés sont figées par le contrat ; la liste la lit en SQL (aucune requête par ligne) et ne sert plus la production quand elle diffère du `layout_hash` courant.
- À l'écran : la valeur devient `null`, le morceau « kWh/an » est omis (`CalepinageList.helpers.js`). Le `contract_samples/calepinage_liste.json` documente déjà ce `null` : aucun contrat modifié, aucune route ne sert la nouvelle clé.
- Tests (base RAPIDE), dans le module existant `test_acal_liste_forme` : rouge avant correctif (`FAILED (failures=2)`), vert après (`Ran 7 tests — OK`), mutant « garde retirée » → les 2 mêmes échecs, mutant retiré.
- 12 modules voisins : `Ran 390 tests — FAILED (failures=1)`. Le seul échec, `TriParTitreAfficheTest`, échoue à l'identique sur la référence `origin/dev-lot24` avec la même base : il vient de la base rapide (ordre de tri), pas de la branche. À confirmer sur la base migrée.
- flake8 et py_compile propres.

Écarts et décisions laissées à l'orchestrateur :
1. `services/simulation.py` est modifié (+4 lignes) alors que la tâche ne liste que `lecture_liste.py` et `comparaison.py` : c'est l'écrivain de la clé, sans lui rien n'est rangé.
2. (Comportement gardé, choix de l'orchestrateur à confirmer par le fondateur.) Un résultat rangé AVANT ce correctif n'a pas la clé : il garde les seules gardes d'avant (nombre de modules, kWc) et peut encore afficher une production périmée jusqu'à sa prochaine simulation. Le fermer demanderait soit de ne plus rien afficher sans la clé (toutes les lignes existantes perdraient leur production jusqu'à re-simulation), soit une réécriture de données : décision non prise ici.
3. CORRIGÉ à la demande de la critique de l'orchestrateur (`c9a79eb62a`) — un calepinage à jour perdait son chiffre quand la pose changeait sans effet sur l'entrée de la simulation, et « Simuler » ne le rendait pas. Désormais les trois chemins « déjà calculé » réécrivent la seule clé d'empreinte (ni autre bloc, ni date de calcul, aucune requête si la clé est déjà juste) : la vue `POST simuler/` (`views/simulation.py:313`), `simuler_calepinage` et la simulation automatique (`simulation_auto._lancer`). La vue et `simulation_auto.py` sont donc touchés en plus. Tests dans `PoseModifieeApresSimulationTest` : rouge d'abord (`FAILED (failures=4)`, `None != 93`), vert (`Ran 6 tests — OK` : bouton, miroir « pose changée avec effet → recalcul », tâche, simulation automatique, variante), mutant sans rafraîchissement → 4 échecs, retiré. Voisins : `Ran 404 tests — FAILED (failures=1)`, le même échec de tri dû à la base rapide. Reprise 2 (`9a39e8a493`, contre-vérification de l'orchestrateur) : la clé est désormais écrite seule, sous le même verrou de ligne, SANS avancer la date de modification (calepinage et variante) : la date, le tri et le filtre de la liste ne bougent plus quand « Simuler » répond « déjà calculé ». Rouge d'abord (`FAILED (failures=2)` : ordre de tri inversé et date avancée), vert (`Ran 7 tests — OK`), mutant → 2 échecs, retiré. Aucun signal n'est contourné : il n'y en a pas sur le calepinage, et celui de la variante ne regarde que la variante retenue. Remarque de la lane : D-ACAL-75 telle qu'écrite dans `decisions.yml` parle du rejeu de la pose, pas des dates ; la consigne a été appliquée telle que demandée. Non vérifié : le chemin par la file du moteur (son écrivain est hors de ces fichiers).
4. Le texte de la tâche dit « contrat d'abord » ; aucun `contract_samples` n'a été touché (interdit par le brief) et aucune clé servie ne change.
5. Le commit de la lane porte la ligne de co-auteur du modèle qui l'a réellement écrit (Opus 5.5), pas celle demandée par le brief.

Mise à jour : `origin/main` fusionnée dans la branche (`cd2b68ccde`, sans conflit, poussée) ; rejeu de `test_acal_liste_forme`, `test_calx390_budgets_requetes`, `test_acal_empreinte_simulation` → `Ran 60 tests — FAILED (failures=1)`, le même unique échec de tri (`TriParTitreAfficheTest`), déjà rouge sur la référence avec la base rapide.

Non vérifié : base migrée ; preuve en direct sur la pile ; écran non lancé.

## 2. ACAL2085 — liste des devis (`cloud/serveur-liste-devis`)
**Verdict : FAITE côté requêtes et égalité sur données valides ; UN ÉCART CONNU reste (cas de panne) ; seconde critique adverse rendue : A REPRENDRE AUCUN.** Tête `2f1b5f3e0f`, poussée. Aucune migration. (Le texte de la tâche est dans `PLAN_AUDIT_TRANSVERSE.md`.) Critique adverse indépendante : `cloud-serveur-critique-liste-devis.md`.

Verdict de la critique (base RAPIDE) :
- **« Aucun chiffre servi ne change » : PROUVÉ sur les données valides, RÉFUTÉ sur un cas de bord.** Sur une page de 25 lignes dont 13 brouillons à pose fraîche servie et 10 lignes à deux options qui en dépendent : 25 lignes, 3 730 champs, 0 écart entre la référence et la branche. MAIS quand une étape du résultat complet lève une exception (réglage de société invalide écrit hors validation, panne dans la conception), le détail dit « calepinage illisible » et sert la ville, alors que la liste sert encore la pose : sept champs `comparaison_options.roi.*` diffèrent entre la liste et le détail du même devis. Atteignable seulement par une donnée ancienne ou écrite hors API ; non vérifié en production.
- **Un test rouge causé par la branche** : `test_aucune_hausse` (26 imports croisés, plafond 25 ; 25 sur `main`). L'import en trop est `ventes/views/devis.py:378`, apporté par un commit de `lot25/liste-devis-3`. Le rapport de la lane, qui le disait « déjà rouge sur la référence », était faux.
- Un second test rouge, ajouté par `liste-devis-3` (`test_l_empreinte_de_la_conception_ne_relit_plus_la_ligne`), cause non trouvée.
- Le bloc léger n'est ouvert que par la liste (espion : liste 13 lectures légères, détail 1 lecture complète, `/proposal` 1 lecture complète) ; aucun état ne survit à l'appel. Les nouveaux tests sont de vrais tests ; aucune assertion ni budget existant n'a été affaibli.
- Requêtes : 8 par ligne conçue (réglages du calepinage ×2, société, profil, barème, pièce jointe météo, calepinage, devis) ; cinq sont identiques pour toute la société et la ligne de devis est relue alors qu'elle est préchargée. Le compte reste linéaire.
- Temps : médiane de la page de 25 lignes 0,58 s sur la branche contre 0,76 s sur la référence (10 passes alternées, matériel simulé, machine partagée). La cible « sous 2 s » était déjà tenue par la référence sur ces données : ce n'est pas une mesure de la production.

Reprise après les deux critiques (celle de cette session et celle de l'orchestrateur), tête `e680565571`, `origin/main` fusionnée sans conflit (`8bb8b24705`) :
- FAIT `04f777085b` — l'import en trop passe par une porte déjà comptée (`productible_pose.lignes_de_la_page`) ; le plafond et les listes d'exceptions ne bougent pas. `test_imports_croises_ventes` : `Ran 5 tests — OK`.
- FAIT `e680565571` — le chemin léger est désormais la projection du résultat complet, toutes ses étapes tournant à l'identique sauf cinq lectures croisées ; le détail est inchangé, aucune exception n'est avalée. Nouveau test à cas semés (`test_p`) rouge d'abord puis vert ; mutant → rouge. Script des cas de bord de la critique : 0 écart sur 11 cas, dont celui qui en avait 7.
- **RESTE NON GARANTI** : une panne dans une des cinq lectures croisées sautées fait encore différer sept champs `comparaison_options.roi.*` entre la liste et le détail.
- Arrêtée faute de contexte ; une lane neuve a fini (« Reprise 2 » ci-dessous).

Reprise 2 (lane neuve, base RAPIDE), tête `2f1b5f3e0f` :
- `ac6bb1a4da` — le test rouge `test_l_empreinte_de_la_conception_ne_relit_plus_la_ligne` était FAUX dans sa préparation, pas le code : la conception lue est gardée sur l'instance du devis, donc la seconde mesure du test ne relisait rien. Seule la préparation change (une instance fraîche par mesure, `test_calx390_budgets_requetes.py:636-644`) ; aucune assertion touchée. `Ran 2 tests in 0.220s — OK`. **Un test existant de `lot25/liste-devis-3` est donc modifié : à relire par l'orchestrateur.**
- `2f1b5f3e0f` — **budget de requêtes CONSTANT** : même nombre de requêtes pour 5 et pour 25 lignes conçues, la page de 25 lignes passant de 231 à 21 requêtes. Lectures communes à la société faites une fois par page et bornées à la requête (société dans chaque clé) ; calepinages et pièces météo de la page lus en une requête chacun ; devis et lignes préchargés non relus. Nouveau test `test_q` rouge d'abord (`231 != 59`), puis `Ran 1 test in 6.057s — OK` ; mutant (une lecture par ligne) → rouge.
- **Écart connu, NON supprimé (contesté par la lane)** : les cinq lectures croisées restent sautées en liste, car les exécuter coûte environ cinq requêtes par ligne (47 à 5 lignes, 151 à 25) et les grouper obligerait à modifier des fonctions qui servent aussi le détail. Une panne dans l'une d'elles fait donc encore différer sept champs `comparaison_options.roi.*` entre la liste et le détail (10 lignes à deux options dans l'essai). Quand cela peut arriver : document malformé, donnée ancienne, panne de base ou régression future ; aucune voie par l'API trouvée (non prouvé exhaustivement). Aucun test faux n'a été écrit pour le masquer. **Décision à prendre par l'orchestrateur : accepter cet écart en cas de panne, ou payer les requêtes.**
- Comparaison champ par champ, référence contre branche : **25 lignes, 3 730 champs, 0 écart.** Cas de bord de la critique : `Ran 12 tests in 16.243s — OK`, 0 écart sur 11 cas sur 12 (le 12e est l'écart connu ci-dessus).
- Suite : huit modules → `Ran 367 tests in 259.404s — OK`. flake8, py_compile propres. Aucune migration ; moteur du PDF et calcul du détail non touchés.
- Fichiers touchés hors tests : `apps/calepinage/selectors.py`, `selectors_devis.py`, `services/simulation.py`, `services/site.py`, `services/batterie.py` ; `apps/ventes/horaire/productible_pose.py`, `domain/scenario.py`, `serializers.py`. C'est plus large que la liste de la tâche : une seconde critique adverse vérifie que la mémorisation ne fuit ni entre requêtes ni entre sociétés et que ces services se comportent comme avant hors de la liste (verdict à venir ci-dessous).
- Non vérifié : base migrée ; temps en production.

Seconde critique adverse (incrément `e680565571..2f1b5f3e0f`, base RAPIDE, copies `git archive`) — **A REPRENDRE : AUCUN**. Détail : `cloud-serveur-critique2-liste-devis.md`.
- Mémorisation par page : SÛRE. Variable de contexte remise à zéro dans un `finally`, société dans chaque clé ; la production tourne en fils (`docker-compose.prod.yml:130-136`), mode pour lequel ce mécanisme est sûr. `Ran 5 tests in 30.958s — OK` : page A puis page B sans fuite, modification entre deux pages servie à la suivante, exception à la 4e ligne puis page suivante identique, détail / `/proposal` / tâche de simulation après une liste sans lecture depuis le bloc, deux fils et deux requêtes entrelacées isolés.
- Chiffres : 0 écart contre la référence et contre `e680565571` — page de 25 lignes 3 730 champs (218 → 37 requêtes sur ce jeu), page mélangée de 18 lignes 2 719 champs (225 → 47), pages 2 et 3, tris, forme complète, détail (4 517 champs), résultat (22 880 champs), simulation.
- `test_q` : rouge sans l'incrément (`AssertionError: 231 != 59`), vert sur la tête. `test_l` : seule la préparation change, aucune assertion touchée.
- Voisins, 25 modules : tête `Ran 562 tests — FAILED (failures=14)`, `e680565571` `Ran 561 tests — FAILED (failures=15)` ; les 14 communs viennent de l'absence de stockage d'objets dans cette session, le 15e est `test_l`, corrigé par l'incrément.
- **Limite à connaître (classée facultative par la critique)** : le budget n'est constant que pour les devis à calepinage direct. Variantes et chaîne de révision sont encore relues ligne à ligne : sur une page mélangée, 21 / 43 / 26 requêtes pour 6 lignes par page.
- Non couvert : base migrée, PDF `/proposal` (stockage d'objets absent), dépôt réel d'une pièce météo.

Rapport initial de la lane :
- Départ : `origin/lot25/liste-devis-3` fusionnée avec `origin/dev-lot24` sans conflit (`6a23adc0`).
- Changement : sur le chemin de liste seulement, la ligne lit la production servie au lieu de construire le résultat entier du calepinage. Le bloc léger est ouvert par `apps/ventes/serializers.py:646` (`_display`), appelé depuis `apps/ventes/views/devis.py:370` ; il est borné à l'appel et ne garde rien. Le détail d'un devis garde le calcul complet ; le moteur du PDF, `etude_chiffrage.py` et `builder.py` ne sont pas touchés.
- Comparaison champ par champ, page de 25 devis de démonstration, référence contre branche : 25 lignes, 3 674 champs, 0 écart. Sur ce jeu aucun total n'était nourri par une pose servie ; la critique a rejoué ce cas (ci-dessus).
- Requêtes : la page de démonstration passe de 142 à 94 ; dans le nouveau test `test_o`, de 82 à 56 pour 5 lignes et de 346 à 216 pour 25 lignes, soit de 13,2 à 8 par ligne conçue. **Le nombre n'est pas constant** : la tâche demande « borné ».
- Mutant (recalculer le résultat entier par ligne) : `test_o` rouge (`AssertionError: 5 != 0`), mutant retiré.
- Temps, données de démonstration, machine partagée — PAS la production : mesure globale non concluante (médianes 0,97 s → 0,79 s sur 5 passes, puis 0,83 s → 0,93 s sur 10) ; au profil, l'étape « production servie » passe de 0,98 s à 0,40 s. « Sous 2 s en production » n'est donc PAS prouvé ici.
- Tests (base RAPIDE) : 365 tests sur huit modules (budgets de requêtes, source unique de composition, étude une chaîne, imports croisés, etc.) → `FAILED (failures=2)`. Les deux échecs existent sans le changement de la lane, sur l'arbre fusionné : un test qui a besoin de PVGIS (refusé par le réseau de la session) et `test_aucune_hausse` (26 imports croisés pour un plafond de 25). (Faux pour le second : voir la critique ci-dessus.) flake8 et py_compile propres.
- Fichiers touchés hors de la liste de la tâche : `apps/calepinage/selectors_devis.py`, `apps/ventes/horaire/productible_pose.py` (pour ne pas ajouter un import croisé de plus).
- Risque signalé par la lane, non observé : sur une erreur de publication, le chemin complet dirait « calepinage illisible » alors que le chemin léger servirait encore la pose. Confirmé par la critique.

Décisions laissées à l'orchestrateur : un budget réellement constant demande une mémorisation des réglages de société bornée à la requête et un préchargement au niveau de la page (hors des fichiers de la tâche) ; lire les totaux stockés d'un devis figé reste une décision du fondateur (règle 4), non touchée.

## 3. ACAL2084 — couples panneau-onduleur
**Verdict : DÉJÀ FAITE** par `origin/lot25/presentation-mesure` (commits `030d490a8` + libellés `63b12f5d1`). Aucune branche `cloud/serveur-couples` n'est créée : elle doublerait ces commits.
Preuves jouées dans cette session (base RAPIDE, fusion locale de la branche avec `origin/dev-lot24`, non poussée) :
- La commande `mesurer_verdicts_demarrage` appelle le vrai `compatibilites.py::verdict_panneau_onduleur` ; sa variante redonne le verdict d'avant `5b0b705c4`, sans réimplémentation.
- Elle n'écrit rien : compteurs d'écriture de `pg_stat_user_tables` identiques avant et après deux exécutions (insertions, mises à jour, suppressions inchangées ; les lectures augmentent, donc les statistiques étaient bien relevées).
- Filtrée par société (essai à deux sociétés : aucune ne voit les produits de l'autre) ; société inconnue refusée en clair ; aucun prix dans la sortie.
- Sur le catalogue de démonstration (`seed_catalogue`) plus un onduleur fictif : 30 couples listés, 2 changent de verdict (compatible → incompatible).
- Trois mutants appliqués puis retirés (dont « ignorer la borne basse ») : chacun fait rougir `test_comptes_sur_un_petit_jeu`.
- `test_pvcompat_verdicts` entier vert, classes avec base comprises.
Restes facultatifs (pas des défauts) : la ligne de la variante se lit « nouveau -> ancien », à l'inverse de l'ordre du texte de la tâche ; aucun test du produit ne couvre le choix de la société dans `handle` ; le test « aucun prix » est faible.
Non vérifié : rejeu sur la base migrée ; sortie sur le catalogue réel (jamais la production ici).

## 4. ACAL1003 — étude puis correction (`cloud/serveur-pans`)
**Étude : faite.** Texte complet : `cloud-serveur-etude-ACAL1003.md` (même dossier). En bref :
- Deux lecteurs : tout ce qui COMPTE lit la lecture du devis (`pans_du_document`), tout ce qui DESSINE lit les centres des modules. Un pan qui porte un nombre sans positions donne donc « N » d'un côté et un toit vide de l'autre.
- Cinq formes de document en cause (A à E) ; chemins de production qui les écrivent aujourd'hui : les deux modèles « Exemple » semés, le devis automatique depuis un contour (recopié dans un calepinage « rapide »), les imports, et l'éditeur qui ré-émet tel quel un pan non repavé.
- Incohérence visible par un client : présentation compacte, dossier réglementaire, page planche du PDF du devis (un chiffre à côté d'un toit dessiné vide).
- Règle que l'étude recommandait : refuser les livrables qui dessinent. **Remplacée par la décision du fondateur du 15/12/2026**, transmise par l'orchestrateur : la planche imprime le vrai nombre et dit que les positions ne sont pas enregistrées (« rouvrir l'atelier et enregistrer »).
- Non vérifié par l'étude : la liste nominative des « 15 exemples » (tracée nulle part), le repavage automatique par l'éditeur, les volumes de production.

**Correction : FAITE** sur `cloud/serveur-pans` (depuis `origin/main`), tête `602d8ad1e8`, poussée. Aucune migration. Fusion d'essai avec `cloud/correctif-pans-poses` : sans conflit.
Décision appliquée (fondateur, 15/12/2026, transmise par l'orchestrateur) : pour un pan qui a le nombre de panneaux mais pas leurs positions, la planche imprime le vrai nombre, lu par la lecture unique du devis, et dit que les positions ne sont pas enregistrées. Aucune position n'est inventée ; la lecture du compte et les fichiers de `apps/ventes` ne sont pas touchés, donc aucun chiffre de devis ne change.

- `ac1b991ee1` — livraison initiale : compte réel et mention sur la planche.
- `2e8b62df63` — reprise 1 (bloquant de la critique) : `planche.py` n'importe plus `apps.ventes` ; il lit les pans par `modules_pans.pans_de_toit_du_devis`, module qui importait déjà ce service. Plafond non touché. `test_imports_croises_ventes` : avant `Ran 5 tests in 5.586s — FAILED (failures=1)` (45 fichiers pour 44), après `Ran 5 tests in 3.858s — OK`. `lint-imports` : `Contracts: 22 kept, 0 broken.`
- `56944cfb21` — reprise 2 : deux textes. La consigne interne n'est imprimée que sur demande explicite des routes de l'atelier (`views/sorties.py:269/295/314/317`).
  - Pièce que le client peut voir (page planche du PDF du devis, présentation compacte, dossier réglementaire, pack technique, plan de pose de chantier, as-built) : « Pan « … » : 12 modules. La position des panneaux de ce pan n'est pas encore enregistrée. » ; cas partiel : « … n'est pas encore entièrement enregistrée : 2 seulement sont dessinés. »
  - Pièce interne (planche et plans de l'atelier, DXF, fixation) : « Pan « … » : 12 modules. Les positions des panneaux de ce pan ne sont pas enregistrées : aucun n'est dessiné. Rouvrir l'atelier et enregistrer. »
  - Tests : avant `Ran 7 tests — FAILED (failures=11, errors=1)`, après `Ran 7 tests in 9.455s — OK` ; mutants (consigne imprimée par défaut ; vue sans la demande interne) → rouges.
- `602d8ad1e8` — reprise 3, cas mixte (un pan posé, un pan qui n'a que son nombre) : la pièce de fixation garde ses quantités et dit dans sa colonne « Manquant » qu'elles ne couvrent que les panneaux positionnés et combien de panneaux de quel pan ne sont pas comptés ; le DXF porte la mention interne sur un calque à part, créé seulement dans ce cas (un dessin complet garde ses calques à l'identique). Tests : avant `Ran 2 tests — FAILED (failures=1, errors=7)`, après `Ran 2 tests in 0.484s — OK` ; mutants → rouges.
- Appelant de production : les routes de sortie de l'atelier, `apps/calepinage/views/sorties.py` (lignes ci-dessus), et `quote_engine/artefacts_rendu.py:323/336` pour la page planche du PDF du devis.
- Tests existants adaptés : aucun test antérieur à la branche (seulement les propres tests du premier commit de la lane, la consigne n'étant plus le texte par défaut). Aucun golden, aucun exemple, aucun `contract_samples` modifié.
- Rejeu final de la lane : 7 modules dont la garde des imports → `Ran 203 tests in 24.271s — OK` ; voisins DXF et fixation → 26 échecs de stockage d'objets, les mêmes sur la référence (environnement).

Restes dits par la lane (non faits) : le plan de câblage, les feuilles A4 par pan, le KML et le lestage ne portent pas encore la mention. Non vérifié : base migrée ; rendu WeasyPrint réel (le rendu PDF est simulé dans ces tests) ; aspect visuel du bandeau et du texte du DXF.

## 4 bis. Niveau 15 — devis envoyés et expirés (`cloud/serveur-niveau15`)
Demande de l'orchestrateur (décision du fondateur du 15/12/2026) : monter au niveau 15 les devis envoyés et expirés, jamais les acceptés ni les refusés.
**Verdict : FAIT**, tête `b1bfba0fba`, poussée (contre-vérification : `83963723a7`, `fa24ecfe9f`, `b1bfba0fba` ; montée : `7cc2047c34` ; correctif de 5.2 fusionné : `90b030c438` ; garde-fou : `d8d67c7c6e` ; reprise après critique : `a890ec6c23`, `a955c097ef`, `26fda96141`). Décision inscrite : D-ACAL-263. Branche partie de `origin/lot25/pvgis-hors-ligne` (qui contient `lot25/listes-a-blanc-2`), fusionnée avec `origin/main` sans conflit (`5221ef70a0`). **Aucune migration.** Rien n'a été exécuté contre la production ni contre des données réelles.

Ce qui existait déjà : la commande à blanc `acal_dryrun_niveau_15_seul` (elle prenait tout devis sous 15, sans filtre de statut, et n'écrivait jamais) ; le garde-fou `--confirmer-production` ; la ligne d'historique du devis à chaque changement de niveau. Les brouillons jamais envoyés montent déjà au niveau 15 à leur resynchronisation : la commande ne les monte pas.

Ce qui a été ajouté, dans la même commande (pas de doublon) :
- `--statuts` vaut `envoye,expire` par défaut ; demander `accepte`, `refuse`, `brouillon` ou un statut inconnu est refusé en clair.
- Sans option : à blanc, rien n'est écrit.
- `--appliquer` exige `--company` et `--sauvegarde`, plus `--confirmer-production` en production. Par devis : l'ancien niveau est rangé dans la sauvegarde AVANT l'écriture, puis une transaction relit le devis sous verrou, écrit le seul niveau et ajoute une ligne à l'historique du devis. Aucun rendu, aucun PDF, aucun envoi, aucun changement de statut.
- `--retour-arriere --sauvegarde <fichier>` ne ramène un devis que s'il est toujours au niveau 15, au même statut et non signé.
- Rejouable : un second passage n'écrit rien ; un passage interrompu se reprend.
- `--dry-run` combiné à `--appliquer` ou à `--retour-arriere` est refusé en clair et n'écrit rien (`d8d67c7c6e`, test rouge d'abord, mutant → rouge).
- État final : `Ran 83 tests — OK` sur les trois modules à blanc + `tests_pvgis_profils` (base RAPIDE, reclonée).

Lignes de commande :
- à blanc : `python manage.py acal_dryrun_niveau_15_seul --company <ID>`
- écriture : `python manage.py acal_dryrun_niveau_15_seul --company <ID> --appliquer --sauvegarde <CHEMIN>.json [--confirmer-production]`
- retour arrière : `python manage.py acal_dryrun_niveau_15_seul --company <ID> --retour-arriere --sauvegarde <CHEMIN>.json [--confirmer-production]`

Sauvegarde : un fichier JSON écrit de façon atomique, par devis l'ancien niveau, le statut et les dates de montée et de retour ; ni référence ni montant.

Ce que la montée modifie : sur le devis, la seule colonne du niveau de règles (ni le verrou de version ni la date de modification ne bougent), plus une ligne d'historique par montée et par retour. **Chiffres servis au client qui peuvent changer au prochain rendu d'un devis monté** (noms de champs, d'après la mesure à blanc déjà faite, `listes-a-blanc.md`) : `savings_method`, `cashflow_avec`, `cashflow_sans`, `roi_a`, `eco_s_monthly`, `eco_a_monthly`, `eco_a_ann`, `avec_bullets`, `sans_bullets`, `prod_kwh`, et le drapeau `regles_pose_reelle`. Un devis de niveau 1 à 12 saute directement à 15 et reçoit donc aussi les règles intermédiaires. C'est l'effet voulu par la décision ; l'à blanc les montre avant.

Tests (base RAPIDE), module existant `test_acal_dryrun_niveau_15_seul` :
- rouge d'abord : `FAILED (failures=2, errors=8)` sur 15 tests ; puis `Ran 15 tests — OK` (rien écrit par défaut ; seuls envoyé et expiré montent ; accepté, refusé, brouillon inchangés ; refus clair ; autre société jamais touchée ; sauvegarde puis retour = état d'origine ; second passage = 0 écriture ; aucun statut changé ; reprise après interruption ; retour refusé sur un devis changé depuis).
- mutants joués puis retirés : filtre de statut retiré → 4 échecs dont `test_seuls_envoye_et_expire_montent` ; écrire sans `--appliquer` → `test_defaut_n_ecrit_rien` rouge.
- avant le correctif de 5.2 : `Ran 78 tests — FAILED (failures=1)`. L'échec, `test_acal_dryrun_inclinaison_20.test_ecriture_avalee_comptee_rendu_incomplet`, est rouge AVANT le commit de la lane (rejoué sur `5221ef70a0`) : il venait de la branche de départ ; corrigé en 5.2, vert depuis.
- flake8 et py_compile propres.

Reprise demandée par la critique de l'orchestrateur (base RAPIDE, `Ran 86 tests — OK` sur les trois modules à blanc + `tests_pvgis_profils`, flake8 et py_compile propres) :
- a) `a890ec6c23` — chaque devis est isolé, à la montée comme au retour arrière : en cas d'échec, sa transaction est annulée, la sauvegarde ne le marque pas « monté », son identifiant interne est nommé au bilan, le lot continue, et la commande sort avec un code non nul ; une relance reprend le devis resté. Rouge d'abord ; mutant (isolement retiré) → erreur sur les deux voies.
- b) `a955c097ef` — l'à blanc du niveau 15 n'imprime plus que l'identifiant interne, le statut, l'ancien niveau et le NOM des grandeurs qui changent : aucune valeur, aucun écart, ni référence ni société. Les deux autres commandes à blanc ne sont pas touchées. **Assertions existantes adaptées** dans `test_acal_dryrun_niveau_15_seul.py` (elles affirmaient l'ancien format et des valeurs imprimées, contraires à D-ACAL-243) : six lignes passent du format avec référence et société au format « (statut, niveau n) », et deux lignes qui affirmaient des valeurs imprimées affirment désormais leur ABSENCE. Rouge d'abord ; mutant → 4 échecs.
- c) `26fda96141` — test par le VRAI rendu, sans simulacre : `build_quote_data` (`quote_engine/builder.py:493`) avec les options de la page client (`public_views.py:158`, appelée en `:1215`). Devis résidentiel envoyé au niveau 12, étude sur 12 factures, temps figé, zéro appel réseau exigé. Rendu → `--appliquer` (rendu réussi, niveau lu 15) → `--retour-arriere` → mêmes clés et mêmes valeurs qu'à l'origine, aucune clé exclue. Ce test est passé vert du premier coup (pas de rouge d'abord) ; mutant « retour arrière sans écriture » → rouge. Il ne dit RIEN de la justesse des chiffres au niveau 15 : il prouve que montée puis retour rendent l'identique sur ce devis.
- Non vérifié : le PDF binaire, les devis C&I et agricoles, la base migrée, la copie anonymisée.

Restes de la contre-vérification de l'orchestrateur (base RAPIDE, un commit par point, rouge d'abord, mutants rouges) :
- R1 `83963723a7` — le retour arrière accepte un devis passé d'envoyé à expiré (ou l'inverse) depuis la montée ; accepté, refusé, brouillon et signé restent refusés en clair.
- R3 `fa24ecfe9f` — un fichier de sauvegarde déjà présent est annoncé d'entrée : chemin, nombre de devis déjà montés, déjà revenus, date de la première montée, société. Le refus pour une autre société, un autre format ou un fichier illisible est désormais testé.
- R2 `b1bfba0fba` — **le niveau de règles entre dans l'empreinte visible** (`apps/ventes/domain/modifiabilite.py`, fichier hors de la liste d'origine). Recensement fait avant d'écrire : l'empreinte n'est STOCKÉE nulle part ; elle est servie à la lecture (`signature_views.py:46`, `public_views.py:1866`, `selectors_portail.py:106`) et comparée à l'acceptation (`signature_views.py:94`, `cycle_vie.py:170`). La preuve de signature (`DevisSignature.content_hash`) est calculée à part et n'est pas touchée. Tests : page lue au niveau 12, montée, acceptation avec l'ancienne empreinte → le refus existant, mot pour mot, rien d'écrit ; après rechargement → acceptée, preuve vérifiable ; même chose dans le sens du retour arrière. Mutant → 3 échecs.
  - **Conséquence à connaître** : l'empreinte de TOUS les devis change une fois au déploiement ; un client dont la page est ouverte à cet instant reçoit une fois « rechargez la page ». Le fondateur a confirmé le principe (relire avant d'accepter), d'après le message de l'orchestrateur ; cette conséquence au déploiement, elle, est signalée ici pour la première fois.
  - Effet de bord relevé par la lane : `pipeline.py:953` tracera « corrigé après envoi » si le niveau change pendant ce geste (seul cas vu : un devis C&I de niveau 2 ou moins passé à 3).
- Voisins de l'empreinte et de l'acceptation publique : 30 modules, `Ran 417 tests in 92.534s — FAILED (failures=9)`. Les 9 échecs sont tous `test_split_devis_public.test_regions_deplacees_fideles` ; rejoués par l'orchestrateur de cette session : rouges à l'identique sur la référence du lot 24 et sur `origin/dev-lot25` dans cet environnement, donc pas dus à la branche (cause non cherchée).

Choix pris par défaut, à confirmer par l'orchestrateur :
1. La commande garde son nom `acal_dryrun_…` alors qu'elle sait désormais écrire.
2. À blanc sans `--company`, toutes les sociétés sont lues ; l'écriture exige `--company`.
3. Le retour arrière est refusé si le devis est devenu accepté, refusé, brouillon ou signé (envoyé ↔ expiré accepté depuis R1).
4. La lane a tenu D-ACAL-243 et D-ACAL-210 pour levées par la décision du 15/12.
5. Le mode écriture ne ré-affiche pas les grandeurs qui changent : lancer l'à blanc juste avant.
6. Trace : l'historique du devis seulement (comme les autres écritures de niveau), pas de ligne au journal d'audit général.
7. Ligne de co-auteur du commit : celle du modèle qui l'a écrit (Opus 5.5).

Non vérifié : base migrée ; aucune exécution sur des données réelles.

### Reprise après la relecture du poste (B1, B2, F1, F3, F6) — tête `3e83a6a3c1`, relue par un vérificateur neuf : A REPRENDRE AUCUN
Détail : `cloud-serveur-niveau15-reprise.md` ; relecture : `cloud-serveur-verif-niveau15-reprise.md`. Aucune migration, aucun golden ni `contract_samples` modifié. Ce bloc REMPLACE, là où ils diffèrent, les passages plus haut de cette section (sauvegarde, liste à blanc, options).
- `96f5f66c0a` (B1) — la liste à blanc compare les valeurs RENDUES au client sur trois sorties (document complet, une page, page publique) et les compte ; un devis où seule une règle d'affichage bouge est compté « change ». Le test au libellé faux est corrigé. Vérificateur : devis envoyé aux niveaux 3, 5, 10, 12 et 14, chaque fois compté dans les trois sorties ; les trois rendus sont ceux de la production (espion).
- `dedfdc0111` (B2) — l'ancien niveau est écrit dans l'historique du devis, dans la même transaction que la montée ; le retour arrière le relit en base, sans le fichier, et n'écrit que sur option explicite. Le fichier JSON est une copie en plus. Vérificateur : échec forcé de l'un annule l'autre ; monté, ramené, passé à un autre niveau puis remonté : le retour ramène au bon niveau ; une ligne manuelle au même texte et une ligne d'une autre société sont ignorées ; après montée puis retour, toutes les colonnes de tous les devis sont égales à l'état d'avant.
- `63a7883f4b` (F1) — `--appliquer` exige `--ids` ; si un devis de la liste a changé (statut, niveau, signature, autre société, inexistant), TOUT est refusé, chaque devis est nommé avec sa raison, rien n'est écrit. Une relance après un échec partiel fonctionne.
- `20ad860719` (F3) — plus de code interne dans l'historique lu par le commercial. `7e67464722` (F6) — la référence revient dans la liste imprimée, sans montant, société ni nom ; le test correspondant est renommé en conséquence (demande du poste). `3e83a6a3c1` — test du devis accepté entre le tri et le verrou (mutant rouge).
- Effets de l'écriture (vérificateur) : seule la colonne du niveau change, plus la ligne d'historique ; aucun rendu, aucune connexion réseau (104 tests rejoués sous une garde réseau globale).

**Suite exacte des commandes de production** (chaque ligne essayée par le vérificateur sur une base de test, options comprises ; JAMAIS lancée sur des données réelles par cette session) :
1. À blanc : `python manage.py acal_dryrun_niveau_15_seul --company <N>` (options acceptées : `--detail`, `--limit K`, `--statuts envoye,expire`, `--ids <ids>` ; `--reseau` AUTORISE l'appel à PVGIS en ligne, à ne pas mettre sans le vouloir). La sortie imprime les identifiants prêts à copier.
2. Relecture de la liste par le fondateur.
3. Écriture : `python manage.py acal_dryrun_niveau_15_seul --company <N> --appliquer --ids <ids> --sauvegarde <fichier.json> --confirmer-production`.
4. Vérification : relancer l'étape 1 avec `--ids <ids>` (attendu : tous « déjà au niveau 15 ou plus », liste vide) ; relancer l'étape 3 n'écrit rien.
5. Retour arrière à blanc : `python manage.py acal_dryrun_niveau_15_seul --company <N> --retour-arriere --ids <ids> --sauvegarde <fichier.json>` (rien d'écrit).
6. Retour arrière réel : la même avec `--appliquer --confirmer-production`.
`--dry-run --appliquer` ensemble est refusé. Le fichier de sauvegarde doit être écrit dans un dossier qui survit au redéploiement ; s'il est perdu, les étapes 5 et 6 fonctionnent sans `--sauvegarde`.

Limites relevées par le vérificateur, non corrigées (facultatives) :
- si un retour a été fait SANS le fichier puis une remontée AVEC, le fichier ne note pas le nouvel ancien niveau ; le retour avec ce fichier refuse alors sans rien écrire, le retour sans fichier fonctionne ;
- aucun test de la branche ne couvre une signature qui arrive entre le tri et le verrou (le code la traite, prouvé par un test jetable du vérificateur, non commité) ;
- le PDF déjà envoyé n'est pas comparé avec ses options rangées (variante, annexe) ; la page publique comparée est celle du dernier lien créé ;
- R2 reste vrai : l'empreinte de tous les devis change une fois au déploiement (une page ouverte à cet instant doit être rechargée une fois).
- Non vérifié : base migrée, données réelles, concurrence réelle à deux connexions, origine d'une tentative isolée vers PVGIS vue une fois par la lane pendant un test rouge (non reproduite).

## 5. Branches serveur jamais testées avec une base
Chaque branche est testée sur une fusion LOCALE avec `origin/dev-lot24` (non poussée), parce qu'elles ont une centaine de commits de retard.

### 5.1 `lot25/presentation-mesure` — A REPRENDRE : AUCUN
- 105 tests verts sur la base RAPIDE : `test_pvcompat_verdicts`, `test_calx315_presentation_compacte`, `test_acal_figure_production_provenance`, `test_acal_verdict_unique` (classes avec base comprises).
- Présentation compacte (ACAL2066) conforme : les deux défauts bloquants de `critique-lot25-b` sont corrigés ; retirer chaque correctif fait rougir les tests (4 puis 1 échec).
- Preuve sur un devis automatique de démonstration à deux options : la présentation imprime désormais la production de l'option retenue, celle du PDF ; une fois le devis accepté sur l'autre option, elle imprime la production de l'option achetée, là où la référence imprimait encore le nombre de modules de l'option non achetée. Aucune production déjà imprimée ne change.
- `lint-imports` : 22 contrats respectés. flake8 et py_compile propres. Aucune migration.
- Non vérifié : base migrée ; le PDF compact lui-même n'a pas été généré (preuve arrêtée au bloc et à son HTML).

### 5.2 `lot25/pvgis-hors-ligne` et `lot25/listes-a-blanc-2` — À REPRENDRE, CORRIGÉ sur `cloud/correctif-pvgis-hors-ligne`
Détail : `cloud-serveur-verif-listes-a-blanc.md` (même dossier). Base RAPIDE, fusion locale avec `origin/dev-lot24`.
- `pvgis-hors-ligne` CONTIENT `listes-a-blanc-2` (un commit de plus) : n'intégrer que `pvgis-hors-ligne`. `listes-a-blanc-2` seule appelle PVGIS par le réseau, écrit un drapeau de panne dans Redis et compte le devis « identique » sans le dire ; `pvgis-hors-ligne` corrige ce point (aucun appel réseau, « impossible sans PVGIS » affiché).
- Prouvé : les trois commandes à blanc n'écrivent RIEN (somme de contrôle de 730 tables et compteurs d'écriture identiques avant et après ; aucune tâche, aucun stockage, aucun envoi, aucun fichier) ; filtre par société ; `tests_pvgis_profils.py` bien découvert (52 tests OK) ; flake8, py_compile, `manage.py help`.
- **Un test ROUGE causé par la branche** : `test_acal_dryrun_inclinaison_20.py:124` attend une ligne « rendu incomplet » dans la liste, que le moteur n'imprime pas (le fichier n'existe pas sur la référence).
- Défauts de justesse :
  1. « LISTE VIDE » est imprimé alors que tous les candidats sont non évalués (rendu incomplet, impossible sans PVGIS). Or D-ACAL-243 dit d'appliquer si la liste est vide : on appliquerait sur des devis jamais évalués.
  2. Au niveau 15, cinq candidats sur cinq « changent » parce que seuls des drapeaux internes `regles_*` bougent : la liste est gonflée de faux changements.
  3. `--dry-run` est refusé par une erreur en anglais (les commandes jumelles l'acceptent) ; `--ids a,b` donne une trace brute ; une `--company` inexistante répond « LISTE VIDE ».
- La liste imprimait chaque figure numérique « avant -> après », montants compris. Tranché par l'orchestrateur pour le niveau 15 (D-ACAL-243 : sans montant) et construit en 4 bis ; les commandes « inclinaison 20 » et « pdf lot 10 » gardent leur sortie (ACAL2061 demande l'avant / après), non changées.
- **Correctif poussé** : `cloud/correctif-pvgis-hors-ligne` (partie de `lot25/pvgis-hors-ligne`, fusionnée avec `origin/main`), tête `4d1cf990b9`. Un commit par point, test rouge d'abord dans les modules existants, seul `acal_dryrun_commun.py` change côté code :
  - `cdc891d216` — les devis au rendu incomplet sont listés ; l'assertion du test rouge n'a PAS été touchée, elle est verte ;
  - `f2cecfc646` — plus jamais « LISTE VIDE » avec des devis non évalués : « LISTE NON CONCLUANTE : aucun devis listé, mais N devis non évalué(s) » (mutant → rouge) ;
  - `42aad4f472` — les drapeaux `regles_*` ne comptent plus comme un changement ; un devis où eux seuls bougent est compté à part : « aucun chiffre servi ne change » (mutant → rouge) ;
  - `328f98b963` — `--dry-run` accepté ;
  - `4d1cf990b9` — `--ids` non numérique et `--company` inconnue refusés en français clair, champ nommé. Conséquence : `--company 0` est refusé au lieu de vouloir dire « toutes les sociétés ».
  - Sortie : les trois modules à blanc + `apps.parametres.tests_pvgis_profils` → `Ran 72 tests — OK` (base RAPIDE). flake8, py_compile propres. Aucune migration.
- Ce correctif est fusionné dans `cloud/serveur-niveau15` (`90b030c438`, un conflit court dans le fichier de test, résolu en gardant les deux ajouts) : **intégrer `cloud/serveur-niveau15` suffit, il contient `pvgis-hors-ligne` et son correctif.**
- Figures monétaires encore imprimées avant → après (point non tranché ci-dessus), jugées sur leur nom : `cashflow_avec`, `cashflow_sans`, `eco_s_monthly`, `eco_a_monthly`, `eco_a_ann`, et toute clé `totaux_all.*` qui bouge. `acal_dryrun_pdf_lot10` n'imprime que des noms de documents.

### 5.3 `lot25/economie-plan-restes` — A REPRENDRE : AUCUN
Détail : `cloud-serveur-verif-economie-rapport.md`. Base RAPIDE, fusion locale sans conflit.
- `etude_schema.py` ne change que des commentaires : arbre syntaxique identique avant et après (vérifié par programme). Aucune clé, valeur par défaut ni arrondi lu par un devis ne bouge.
- `selectors_publicite.py::faits_temoignage_devis` ne sert plus l'économie d'un devis marqué calepinage et ne lit plus l'ancienne clé : même condition que le PDF, conforme à D-ACAL-256 ; filtre par société inchangé.
- 34 modules (tous ceux qui importent ces fichiers + `test_quote_engine_amot15_etude_une_chaine`) : `Ran 872 tests — OK`.
- Les tests ajoutés sont de vrais tests : ancienne ligne remise → 2 tests sur 3 rouges.

### 5.4 `lot25/rapport-formats` — A REPRENDRE : AUCUN
- La suppression de 34 lignes de `conception/moteur.py` et de 44 lignes de `test_classification_parite.py` (commit `da8a44ee4`) n'est PAS un test affaibli : c'est un retour arrière déjà présent dans `dev-lot24` (`48262eb9c`, même empreinte de patch). Le code retiré n'était pas mort ; il avait été écarté par `critique-simulation-resynchro-2.md` parce qu'il changeait sans décision la production de brouillons. Le test retiré ne testait que ce comportement (remis, il échoue). Les gardes de parité de classification antérieures restent toutes et passent.
- Écriture des nombres du rapport (`74918b2f4`) : deux tests ajoutés verts, trois mutants les font rougir. Rapport rendu pour de vrai (WeasyPrint) en HTML paginé et en PDF, français et anglais : 4 rendus sans erreur, mêmes nombres partout ; seule l'écriture change (séparateur de milliers, décimales inutiles retirées), aucune valeur.
- 51 modules : `Ran 1468 tests`, 6 échecs — des dépôts d'image qui exigent le stockage d'objets (MinIO absent ici) ; les 6 mêmes échouent sur la référence avec la même base : environnement, pas la branche.
- `lint-imports` : 22 contrats tenus. flake8, py_compile propres. Aucune migration.
- Non vérifié : base migrée ; la capture de la page 15 demandée par la tâche des formats ; aucun test ne donne un nombre à point à `motif_quantiles`.
- Remarques hors branche (déjà là avant) : pour un devis C&I, le brief « témoignage » sert encore une économie rangée que le PDF retire ; ACAL1666 reste ouverte quand aucun onduleur n'est désigné.

### 5.5 `lot25/pans-poses` — À REPRENDRE (2 points), CORRIGÉ sur `cloud/correctif-pans-poses`
Détail : `cloud-serveur-verif-pans-poses.md`. Base RAPIDE, fusion locale avec la référence.
- Aucun rouge dû à la branche : ses tests → 27 OK ; 186 modules lecteurs de la géométrie, de la planche, du DXF, du plan de câblage → 4 118 tests, 20 rouges, les 20 mêmes sur la référence avec la même base (18 par absence de stockage d'objets, 2 déjà rouges sur la référence locale et corrigés depuis dans `main`).
- Avant / après du déplacement vers `core/calepinage/pans_poses.py` : 269 documents (goldens, fixtures, exemples), 5 366 comparaisons, **0 écart**. Aucun chiffre de devis ne change. `lint-imports` : 22 contrats tenus, `core` reste une couche de base.
- À reprendre 1 : `pans_poses(document)` appelé sans son argument de face tourne de 90° l'azimut d'une surface posée au sol par rapport à la lecture du devis, contre sa propre promesse. Aucun appelant en production aujourd'hui, mais ACAL1003 fera lire cette fonction à la planche.
- À reprendre 2 : la garde « une seule lecture de layout » (`test_qjr165_lecteur_layout.py:322-336`) ne surveille plus les fonctions déplacées : elle doit aussi lire le nouveau fichier.
- **Correctif poussé** : `cloud/correctif-pans-poses` (partie de `lot25/pans-poses`, fusionnée avec `origin/main` sans conflit), tête `fd898f9de1`, aucune migration.
  - `c7794ef564` — l'argument de face devient OBLIGATOIRE dans `pans_poses` et `lire_pans` (le noyau `core` ne peut pas importer une app pour résoudre le niveau lui-même) ; le seul appelant de production, `geometrie.py:574`, le passait déjà. Test rouge d'abord, test de parité avec la lecture du devis aux deux niveaux de lecture sur trois documents dont une surface au sol ; mutant (défaut remis) → rouge. La lecture du devis n'est pas touchée.
  - `fd898f9de1` — la garde lit aussi `core/calepinage/pans_poses.py` et y attend exactement les deux fonctions déplacées ; mutant (une seconde lecture ajoutée) → rouge, retiré.
  - Rejeu large par la lane : 2 110 tests, `FAILED (errors=8)` — huit erreurs de stockage d'objets ; rejouées par l'orchestrateur de cette session sur la référence : les 8 mêmes erreurs, « Could not connect to the endpoint URL … :9000 » (environnement).
  - Non vérifié : la comparaison sur les 5 366 cas n'a pas été rejouée après le correctif (seule la signature du noyau change).

## 5 bis. Quatre sujets ajoutés par l'orchestrateur (décisions du fondateur du 15/12/2026), depuis `origin/dev-lot25`
`origin/dev-lot25` n'ajoute aucune migration par rapport à `main` (vérifié), la base rapide reste donc valable.
- `cloud/ci-ete` — ACAL1230 (D-CIQ-28) : **FAIT, REPRIS après la relecture du poste, relu par un vérificateur neuf : A REPRENDRE AUCUN**, tête `36a627e0c0`, poussée (premier jet `f79ea712c0`, décrit ci-dessous ; la reprise le remplace sur la règle des brouillons). Aucune migration, aucun golden ni `contract_samples` modifié. Détail : `cloud-serveur-ci-ete.md`.
  - L'étude commerciale / industrielle lit la facture d'été de la fiche par la table du résidentiel (`horaire.conso.serie_mad_mensuelle`, aucune copie de la table). « Été différent » coché sans montant : été supposé égal à l'hiver, dit dans les suppositions avec le champ « Facture été ».
  - Nouveaux devis seulement, par le mécanisme existant « l'étude rangée décide » : une étude déjà rangée sans trace de la nouvelle règle garde l'ancienne lecture. Preuve de la lane sur deux arbres (4 devis rangés par `dev-lot25`, relus par la branche, 128 clés, aucun écart) : non rejouée par moi.
  - Un test existant a été REMPLACÉ, à relire par l'orchestrateur : `test_acal1227_ete_different_alerte_nommant_facture_ete_sans_changer_un_chiffre` affirmait qu'un été déclaré ne change aucun chiffre d'un nouvel aperçu, ce que D-CIQ-28 inverse. Il devient deux cas (brouillon rangé avant la règle, devis envoyé) qui gardent le message exact et les chiffres inchangés.
  - Décision manquante : un brouillon rangé sous la nouvelle règle avec l'hiver seul, dont la fiche reçoit ensuite un été, garde l'hiver jusqu'à un recalcul sur un nouveau brouillon. Le changer demande une marque sur chaque étude rangée (des goldens `golden/conception/ci_*.json` bougeraient) ou un nouveau niveau de règles : rien de tel n'a été créé.
  - Non vérifié : le PDF lui-même, le vrai PVGIS, la suite complète.
  - **Reprise (relecture du poste, B1 et B2)** — détail : `cloud-serveur-ci-ete-reprise.md`, relecture : `cloud-serveur-verif-ci-ete-reprise.md`.
    - `4f189d929e` — c'est le STATUT du devis qui décide : sans devis ou en brouillon, la facture d'été est lue, même si l'étude était déjà rangée ; un devis envoyé, accepté, refusé ou expiré garde la lecture d'avant et ses chiffres. La révision d'un envoyé (nouveau brouillon) lit l'été, la version d'origine ne bouge pas. Le test qui figeait le défaut est réécrit (`test_brouillon_range_avant_l_ete_prend_l_ete_au_recalcul`), les assertions sur l'envoyé sont intactes. L'alerte « Facture d'été non prise en compte » affichée à tort quand l'été égale l'hiver est corrigée. La « décision manquante » du premier jet tombe.
    - `32f92f5474` — commande à blanc `python manage.py acal_dryrun_ete_ci [--company ID]` : lecture seule (toute requête autre qu'une lecture lève une erreur), identifiants rangés par statut, aucun montant ni nom. Jamais lancée sur des données réelles.
    - `36a627e0c0` — une assertion d'absence toujours vraie (texte accentué échappé) compare enfin le vrai texte ; relevée par le vérificateur.
    - Vérificateur neuf (copie de `32f92f5474`, base RAPIDE) : 9 devis rangés par le code de `dev-lot25` puis rendus et recalculés par la branche — envoyé, accepté, refusé, expiré : 128 clés, aucun écart ; aperçu et devis créé : même consommation mensuelle ; commande à blanc : 730 tables identiques avant / après ; deux mutants rouges ; `lint-imports` 22 tenus ; aucun golden dans le diff. Goldens de conception (lane) : `Ran 214 tests — OK`.
    - Limites relevées, non corrigées (facultatives) : si l'été de la fiche change APRÈS l'envoi d'un devis déjà calculé avec l'été, un recalcul forcé fait suivre les mois d'été (l'hiver se comporte déjà ainsi) ; la commande liste aussi les devis inactifs.
    - Non vérifié : PDF réel, écran, base migrée, données réelles.
- `cloud/ci-compteur` — ACAL1231 (D-CIQ-29) : **premier jet poussé ; reprise B1 du poste ARRÊTÉE par la règle des goldens (voir « Reprise » ci-dessous)**, tête `6dae082b22`, poussée (premier jet `43e777578c`). Aucune migration, aucun golden ni `contract_samples` modifié. Détail : `cloud-serveur-ci-compteur.md`.
  - Fait : le compteur Huawei n'est plus composé dans l'option « avec batterie » d'un devis à DEUX options dont les onduleurs ne sont pas tous Huawei — le seul cas où le devis l'ôtait déjà du total (règle QJR200). L'aperçu y égale maintenant le devis. Fonction pure `sans_smart_meter_huawei_orphelin` (`moteur_ci/composition.py`), branchée dans `etude_ci_batterie._dimensionner`. Les devis existants ne sont pas réécrits.
  - **NON fait, à trancher** : un devis à une seule option « avec batterie » sans onduleur Huawei garde son compteur Huawei. Le retirer ferait baisser le total d'un nouveau devis, ce que « total inchangé » interdit sans décision. Autres cas laissés : compteur sans marque (retiré au devis mais encore composé à l'aperçu, le changer ferait bouger des goldens), option « sans batterie » à onduleurs réseau non Huawei, dongle Huawei, quel compteur composer pour une autre marque.
  - Totaux (lane, non rejoué par moi) : avant / après sur le même jeu, total et totaux par option identiques dans les trois cas, nombre de batteries inchangé. Six mutants rouges. Quatorze modules voisins verts selon la lane.
  - Non vérifié : rendu PDF réel, base migrée ; l'alerte interne de l'option « avec » n'est pas remontée par l'aperçu, elle n'est testée qu'au niveau de la fonction.
  - **Reprise (relecture du poste, B1) — ARRÊT VOULU, DÉCISION ATTENDUE DE L'ORCHESTRATEUR.** Détail : `cloud-serveur-ci-compteur-reprise.md`.
    - FAIT `6dae082b22` — le code « (D-CIQ-29) » sort de l'alerte lue par le commercial. Rejeu de la lane sur l'état commité (goldens de conception + module de la branche + module QJR200) : `Ran 257 tests in 563.535s — OK`.
    - **B1 (une seule définition du compteur intelligent, celle du devis) : écrit, testé, NON COMMITÉ**, parce qu'un golden bouge : `apps/ventes/tests/golden/conception/ci_commercial_deux_options.json`, clé `$.lignes[14].variante` qui passe de vide à « sans » — `test_conception_lead` : `Ran 214 tests in 526.394s — FAILED (failures=3)`, les trois sur ce seul fichier. Cause : dans ce jeu, un compteur sans marque est partagé par une option « sans batterie » à onduleur Huawei et une option « avec batterie » sans onduleur Huawei ; avec la règle du devis appliquée à l'aperçu, la ligne du compteur n'appartient plus qu'à l'option « sans ». C'est exactement l'effet demandé (aperçu = devis), mais il change un golden.
    - Le correctif prêt est joint : `cloud-serveur-ci-compteur-B1-non-commite.patch` (à appliquer sur `6dae082b22` ; trois fichiers : `moteur_ci/composition.py`, `domain/etude_ci_batterie.py`, `tests/test_ciq302_option_servie_ci.py`). Il supprime la seconde définition et reçoit les prédicats du noyau de QJR200 depuis `etude_ci_batterie`, sans nouvel import dans `composition.py` ; le test `test_compteur_sans_marque_huawei_reste_compose` y est retourné comme demandé. Sorties de la lane avec ce correctif : module de la branche 36 OK, QJR200 8 OK, deux modules voisins 44 et 15 OK, quatre mutants rouges, `lint-imports` 22 tenus ; totaux et totaux par option identiques avant / après sur 9 cas.
    - **Pour débloquer : accord de l'orchestrateur pour recapturer cette seule clé de ce seul golden**, ou décision d'exempter ce cas de la règle. Sans cet accord, la branche reste à `6dae082b22` et l'aperçu diverge encore du devis pour un compteur sans marque ou d'une autre marque.
    - Rejoué par moi : le module de la branche sur l'état commité (tableau §6). Non rejoué par moi : le correctif non commité ; aucun vérificateur neuf n'a relu cette reprise (rien de neuf à relire tant que B1 n'est pas commité).
- `cloud/une-page-economie` — ACAL1220 et ACAL1216 (D-AGNR-6), tête `7b19eac7bf`, poussée. Aucune migration, aucun code du moteur modifié.
  - **ACAL1220 (format une page) : BLOQUÉE par la règle des goldens — arrêt voulu, rien d'écrit.** Une sonde (retirée) montre que 12 des 13 jeux de `test_moteur_golden_build_quote_data.py` sont justement des brouillons sans facture ni consommation : retirer l'économie estimée change donc les goldens `apps/ventes/tests/golden/moteur/build_quote_data/*__onepage.json` (résidentiel deux options, mono sans, mono avec, variantes divergentes, panneaux divergents, multi-villas, accepté signé, sections et notes, remise globale, TVA mixte ; plus commercial et agricole si la règle n'est pas limitée au résidentiel). Les goldens HTML de l'ancien format ne bougeraient pas. **Pour débloquer, il faut l'accord de l'orchestrateur pour recapturer ces seuls goldens `__onepage.json`** et réaligner `OnepageSansAncrageTests.test_niveau_14_rendu_comme_aujourd_hui`. Deux points de décision relevés : D-AGNR-6 figure encore « ouverte » dans le `decisions.yml` lu (branche `lot25/documents-2`) ; et « nouveaux rendus seulement » contredit D-ACAL-181 / D-ACAL-194 (plus de date de coupure). La conception prête est dans la sortie de la lane. Le « tient sur une page » n'est pas prouvé, faute d'implémentation.
  - **ACAL1216 (aperçu) : le serveur est DÉJÀ conforme** ; une garde est ajoutée (`7b19eac7bf`, `MoteurUniqueTests.test_acal1216_apercu_sans_facture_ni_conso_aucune_economie`) : `Ran 1 test — OK`, mutant (économie d'exemple) → `FAILED (failures=1)`. Sans facture ni consommation, le serveur refuse sur le champ de la facture d'hiver : « Données insuffisantes pour dimensionner le devis : renseignez la facture d'électricité d'hiver (ou la taille souhaitée en kWc) du lead. » ; avec une composition imposée, économies, retour et consommation valent `None`.
  - **Reste côté écran, non fait (hors serveur)** : `ApercuSimulation.jsx:500` et `:546` affichent « 0 » pour ces valeurs absentes ; il faut y afficher le message qui renvoie à la facture hiver / été de la fiche du lead (lien de la ligne 623), de même pour la carte du retour sur investissement, et mettre à jour `DevisGeneratorEstimationExemple.test.mjs`.
  - `test_conception_lead` + `test_imports_croises_ventes` : `Ran 220 tests — FAILED (failures=1)` : voir l'alerte ci-dessous.

**ALERTE pour l'orchestrateur — `origin/dev-lot25` (`2909ce1b8b`) est ROUGE sur la garde des imports croisés** : `apps.calepinage.tests.test_imports_croises_ventes.test_aucune_hausse` compte 26 fichiers de ventes pour un plafond de 25, sur `dev-lot25` intact (`Ran 5 tests — FAILED`). C'est l'import de `ventes/views/devis.py` venu de `lot25/liste-devis-3`. Le commit `04f777085b` de `cloud/serveur-liste-devis` le corrige sans toucher au plafond.
- `cloud/toit-plat` — ACAL1250 (D-ACAL-62) : **ÉTAPE 1 FAITE (commande à blanc), ÉTAPE 2 ARRÊTÉE**, tête `55d2813024`, poussée. Aucune migration. Détail : `cloud-serveur-toit-plat.md`.
  - Déjà fait avant cette session : la pose (plat à pente non nulle ⇒ pose plate) est déjà corrigée pour tous les calepinages par D-ACAL-149 (`geo.pente_effective_du_pan`). Lisent encore la pente saisie : la production, les chaînes et une partie des lecteurs de ventes.
  - Fait : `python manage.py acal_dryrun_toit_plat --dry-run [--company <id|slug>]` range chaque calepinage concerné en libre / lié à un devis envoyé (deviendrait à resynchroniser) / lié à un devis accepté ou signé (exclu). Lecture seule (toute requête autre qu'un SELECT est refusée), aucun réseau, aucun montant ni référence en sortie. La production est comptée « non évaluée hors ligne ». Jamais lancée sur des données réelles.
  - Arrêt de l'étape 2, rien d'écrit : (1) le lieu unique de lecture de l'orientation ne connaît ni calepinage ni devis, il faudrait faire descendre un drapeau depuis environ 25 lecteurs ; (2) une exclusion lue au statut du moment n'est pas stable (un devis accepté après coup changerait de lecture) : il faut une date de coupure ou un marqueur (migration) ; (3) le « à resynchroniser » existant ne réagit pas à un changement de lecture.
  - Décisions manquantes : date de coupure ou marqueur ; un devis refusé ou expiré compte-t-il comme envoyé ; « signé » = toute signature ou la règle D-ACAL-194 ; pan plat affleurant sans inclinaison saisie : 0° ou 20°.
  - Voisins (lane) : `Ran 125 tests — FAILED (failures=3)`, les 3 dans `test_calx390_budgets_requetes`, identiques sur `dev-lot25` intact (`Ran 18 tests — FAILED (failures=3)`) ; ce module est vert sur `cloud/serveur-liste-devis` (ligne du tableau §6).

## 5 ter. Relectures de l'orchestrateur du poste (`origin/cloud/relectures`)
- `cloud/serveur-liste` (`9a39e8a493`), `cloud/serveur-liste-devis` (`2f1b5f3e0f`), `cloud/serveur-pans` (`602d8ad1e8`), `cloud/une-page-economie`, `cloud/toit-plat` : relues PRÊTES, aucun point bloquant.
- `cloud/ci-ete` : reprise bloquante FAITE (tête `36a627e0c0`, §5 bis). `cloud/ci-compteur` : reprise bloquante ARRÊTÉE sur un golden qui bouge, correctif joint non commité, accord attendu (§5 bis).
- `cloud/serveur-niveau15` : reprises bloquantes FAITES (tête `3e83a6a3c1`, voir la fin du §4 bis) — comparaison à blanc sur les valeurs rendues (document complet, une page, page publique), trace de retour en base dans la transaction de la montée, retour arrière à blanc par défaut, `--ids` obligatoire à l'écriture, plus de code interne dans le journal du devis, référence dans la liste imprimée, test du statut qui change entre le tri et le verrou. Le point sur ACAL2063 est levé par l'orchestrateur (déjà construite sur `main`).

## 6. Sorties de test rejouées par l'orchestrateur de cette session
Toutes sur la base RAPIDE (tables créées depuis les modèles, sans rejeu des migrations), une base clonée par branche, depuis `backend/django_core`. Lignes collées telles quelles.

| Branche (tête) | Commande | Sortie |
|---|---|---|
| `cloud/serveur-liste` (`9a39e8a493`) | `python manage.py test apps.calepinage.tests.test_acal_liste_forme apps.calepinage.tests.test_calx390_budgets_requetes apps.calepinage.tests.test_acal_empreinte_simulation --keepdb --noinput` | `Ran 66 tests in 30.221s` — `FAILED (failures=1)` : `FAIL: test_tri_titre_suit_le_nom_affiche_sans_casse_ni_accents (…TriParTitreAfficheTest…)`, test non touché par la branche, rouge à l'identique sur la référence avec cette base (ordre de tri de la base rapide) |
| `cloud/serveur-niveau15` (`3e83a6a3c1`) | `python manage.py test apps.ventes.tests.test_acal_dryrun_niveau_15_seul apps.ventes.tests.test_acal_dryrun_inclinaison_20 apps.ventes.tests.test_acal_dryrun_pdf_lot10 apps.parametres.tests_pvgis_profils --keepdb --noinput` | `Ran 104 tests in 9.418s` — `OK` |
| `cloud/correctif-pvgis-hors-ligne` (`4d1cf990b9`) | même commande | `Ran 72 tests in 1.502s` — `OK` |
| `cloud/serveur-pans` (`602d8ad1e8`) | `python manage.py test apps.calepinage.tests.test_acal_parite_compte_modules apps.calepinage.tests.test_cal171_planche apps.calepinage.tests.test_imports_croises_ventes apps.calepinage.tests.test_acal_generer_devis_portes --keepdb --noinput` | `Ran 101 tests in 27.755s` — `OK` |
| `cloud/serveur-liste-devis` (`2f1b5f3e0f`) | `python manage.py test apps.ventes.tests.test_yopsb13_devis_query_budget apps.calepinage.tests.test_calx390_budgets_requetes apps.ventes.tests.test_composition_source_unique apps.ventes.tests.test_quote_engine_amot15_etude_une_chaine apps.calepinage.tests.test_imports_croises_ventes --keepdb --noinput` | `Ran 98 tests in 65.722s` — `OK` |
| `cloud/correctif-pans-poses` (`fd898f9de1`) | `python manage.py test apps.calepinage.tests.test_acal_parite_compte_modules apps.ventes.tests.test_qjr165_lecteur_layout apps.calepinage.tests.test_imports_croises_ventes --keepdb --noinput` | `Ran 27 tests in 4.102s` — `OK` |
| `cloud/ci-ete` (`36a627e0c0`) | `python manage.py test apps.ventes.tests.test_ciq118_etude_ci_preview --keepdb --noinput` | `Ran 67 tests in 14.111s` — `OK` (la garde des imports croisés reste rouge à 26 pour 25 comme sur `dev-lot25`, la branche n'ajoute aucun import) |
| `cloud/toit-plat` (`55d2813024`) | `python manage.py test apps.calepinage.tests.test_traduction_layout --keepdb --noinput` | `Ran 39 tests in 0.489s` — `OK` |
| `cloud/ci-compteur` (`6dae082b22`, état commité) | `python manage.py test apps.ventes.tests.test_ciq302_option_servie_ci --keepdb --noinput` | `Ran 35 tests in 6.667s` — `OK` |
| `cloud/ci-compteur` (`43e777578c`) | `python manage.py test apps.ventes.tests.test_conception_lead --keepdb --noinput` (porte les goldens de conception) | `Ran 214 tests in 557.719s` — `OK` |

Sorties rapportées par les vérificateurs (non rejouées par l'orchestrateur de cette session), sur fusion locale non poussée : `lot25/presentation-mesure` 105 tests OK ; `lot25/economie-plan-restes` `Ran 872 tests — OK` ; `lot25/rapport-formats` `Ran 1468 tests`, 6 échecs de stockage d'objets identiques sur la référence ; `lot25/pans-poses` 4 118 tests, 20 rouges identiques sur la référence.

## 7. Ce qui n'est PAS vérifié, pour toute la session
- **Base migrée comme la CI** : jamais prête. Le rejeu à froid des 2 421 migrations avançait à quelques migrations par minute sur cette machine (un seul cœur, calcul côté Python) ; il a été arrêté par sa limite de temps à 1 518 migrations. Incident de cette session : le script d'attente a alors marqué cette base incomplète comme prête pendant quelques minutes ; le marqueur et le modèle ont été retirés, et la seule base clonée dans l'intervalle était une base de l'orchestrateur de cette session, dont les deux commandes ont été rejouées sur une base rapide propre (ce sont les sorties citées ici). Aucune sortie de ce rapport ne vient d'une base migrée : la CI reste le juge pour tout ce qui dépend d'une donnée semée par migration ou d'un SQL écrit dans une migration.
- Stockage d'objets (MinIO) absent : les tests de dépôt de fichiers ne prouvent rien ici.
- PVGIS refusé par le réseau de la session.
- Aucun écran lancé, aucune preuve en direct sur une pile, rien contre la production ni contre une copie de la production.
