# CRM partie 1 (fiche du lead, liste des leads) : les tâches, dans l'ordre

Écrit le 27/12/2026, remis à jour le 27/12/2026 au soir sur la maquette version 5. Seul cahier des charges des sessions cloud qui codent. Sources : `STANDARDS-CODE.md` (règles S-xx), `recherche/SYNTHESE.md` § 3 (exigences EX-xx), `maquette/maquette.html` version 5 (source `maquette/maquette-source.html`), `maquette/CHOIX.md`, `maquette/VERDICT.md` et `maquette/VERDICT-V4.md`, `recherche/beaute-2.md` (gestes 1 à 22), `docs/audits/l5-crm-commun/jetons-maquette.css` (valeurs de style), `comprendre/*.md` (défauts), `docs/PLAN2.md` (CRXB), la note de frontière de la session « suivi » (D1 à D5). 86 lots, 270 tâches : file serveur 29 lots et 81 tâches, file écran 57 lots et 189 tâches (comptés par script).

## Comment s'en servir

- Deux sessions en parallèle, une par file : **serveur** = `backend/django_core/apps/crm`, **écran** = `frontend`. UNE SEULE PR ouverte EN TOUT pour la campagne, session locale et deux sessions cloud réunies (règle du fondateur, précisée le 27/12/2026). Les sessions PRÉPARENT plusieurs lots en parallèle ; avant d'ouvrir une PR, la liste des PR `l5-crm-fiche/*` ouvertes doit être vide ; les deux files passent à tour de rôle (si la dernière PR fusionnée était de sa file, une session attend 20 minutes sans PR ouverte avant de reprendre la main). Depuis le 27/12/2026 au soir (fondateur : « Oui, regroupe », « et même plus que 5 ou 6 ») : les PR sont GROUPÉES, 12 à 20 lots prêts et relus par PR, branche `l5-crm-fiche/<file>-groupe-NN` faite de fusions des branches de lots (un commit par lot, jamais de squash) ; la PR est gelée à son ouverture ; les corrections d'un rouge partent en une seule poussée ; un lot fautif se retire par `git revert` ; la description liste, par lot, ce qui change pour la commerciale. Les lots d'écran visibles restent hors de ces groupes jusqu'à l'accord du fondateur. Au plus 5 tâches par agent. Lire `STANDARDS-CODE.md` avant le premier lot.
- Fichiers hors de ces deux dossiers : la file serveur seule touche les gardes de `scripts/`, sauf `check_tests_source_regex.py` (file écran). `liste_page1_non_paginees.txt` est lue par les deux files : relire `origin/main` avant de l'éditer.
- Un lot = un sujet = une PR. Jamais un rangement et un changement de comportement dans la même PR (S-07, S-46).
- **La PR 1752 est fusionnée dans `main` depuis le 27/12/2026 (10:15 UTC).** Elle ne bloque plus aucun lot. La colonne « Bloqué par 1752 » dit « levé » pour les lots qui l'attendaient : ils gardent leurs autres dépendances. S11 (serveur) et E35 (écran) passent avant eux, car ils refont les captures et le gel sur le code d'après la fusion. Les numéros de ligne et les tailles écrits ici datent d'avant : les relire sur `main`.
- **Maquette : accord donné par Reda le 27/12/2026 sur la version 5** (« Oui, passe aux tâches »). Aucun lot n'attend plus ce mot. Pas d'essai préalable avec la commerciale (sa réponse du même jour).
- **« Écran visible » : deux accords seulement, à la fin** (réponse de Reda du 27/12/2026, « tout d'un coup à la fin »). Ces lots s'empilent sur une branche d'assemblage par écran, sans fusion dans `main` : `l5-crm-fiche/ecran-liste` (E29 à E34, E51, E52), puis `l5-crm-fiche/ecran-fiche` (E42 à E49, E53, E54, E56). Chaque lot reste une PR dirigée vers cette branche, jugée par la CI et sur l'ERP d'essai. Reda voit la liste entière, puis la fiche entière ; après chaque accord, une seule PR porte l'écran dans `main`.
- Branche d'assemblage : y reporter `main` au moins avant chaque nouveau lot, et une dernière fois avant de montrer l'écran. `ecran-fiche` part de `main` une fois la liste fusionnée ; si l'accord sur la liste tarde, elle part de `ecran-liste`.
- Les lots de gel, de défaut, de rangement et de nettoyage fusionnent dans `main` un par un. Un lot DÉFAUT qui change ce que la commerciale voit le dit dans sa PR, avec une ligne écrite pour elle.
- Les identifiants L5F sont provisoires. En passant dans un plan, chaque tâche prend le numéro du plan propriétaire.
- Ce chantier ne déploie rien. Seul lui modifie `models.py` et les migrations du CRM. `webhooks.py` et les fichiers `cadence_*` ne sont pas réorganisés.
- Chemins courts, valables partout ci-dessous : `crm/` = `backend/django_core/apps/crm/` ; `leads/` = `frontend/src/pages/crm/leads/` ; `views/` = `leads/views/` ; `workspace/` = `frontend/src/features/crm/workspace/` ; `src/` = `frontend/src/` ; `styles/` = `frontend/src/styles/lead/`. « (neuf) » = le fichier n'existe pas encore.

**Preuve commune à toutes les tâches.** La sortie de la commande est collée dans la PR. Serveur : `python manage.py test apps.crm.<module>` dans `backend/django_core` (sur le poste : `powershell -File scripts/test-backend.ps1 -Modules "apps.crm.<module>"`). Écran : `npx vitest run <fichier>` ou `node --test <fichier.test.mjs>` dans `frontend`. Avant de pousser : `flake8 --max-line-length=120`, `npx eslint` sur les fichiers touchés, `check_forme_code.py`, `check_test_placement.py`, `codemap_fingerprint.py --check`. La CI juge.

**Défaut** : le test est d'abord écrit, vu rouge sur le code actuel (sortie collée), puis vert.

**Contrôle R** (tout RANGEMENT). Tests existants verts sans changer une attente (S-43). Aucun fichier `golden/` modifié (S-47). Un déplacement par commit, relu avec `git diff --color-moved=zebra`. Serveur : schéma d'API entier identique avant et après (S-05), `makemigrations --check --dry-run` sans changement, `lint-imports` vert, budgets 15 et 16 tenus. Écran : accroches des tests et des e2e inchangées (S-34), `npm run build` et `leads.spec.js` verts.

**Contrôle E** (tout ÉCRAN). Trois leads d'essai (creux, moyen, professionnel), à 1440 × 900, 1366 × 768 et 390 × 844, capture posée à côté de la maquette version 5 (menu de l'ERP réduit à 76 px, comme elle) ; puis à 1440 avec le menu ouvert (240 px) : rien de coupé. Un relecteur neuf rend son verdict. Les gestes protégés (SYNTHESE § 3.4) sont tous rejoués, sauf les touches 1 à 4, retirées par décision (E55). Couleurs, ombres, rayons et tailles viennent des variables du fichier de jetons, jamais d'une valeur écrite sur place. Aucun geste d'aujourd'hui ne disparaît sans être nommé dans la PR (VERDICT, D2).

**Toujours vrai.** Étapes lues dans `STAGES.py` ou `stages.js`. Lecture entre applications par `selectors.py`, écriture par `services.py`. Tout filtré par société et par portée. Aucun prénom en dur, aucun nom de client. L'erreur désigne son champ. Une liste ne se vide jamais sur une relecture en échec. Aucune touche seule ne détruit ni ne masque.

## A. Ordre des lots

« Reda » = le lot, ou une de ses tâches, attend sa réponse. « à la fin » = son accord se donne une fois, sur l'écran entier. L'ordre de chaque file est celui du tableau, sauf E50, qui se place dès que S19 est fusionné. Pendant qu'une branche d'assemblage avance, les lots de `main` de la même file peuvent continuer.

| Lot | File | Sujet | Type | Dépend de | Bloqué par 1752 | Plan | Tâches | Reda |
|---|---|---|---|---|---|---|---|---|
| S01 | serveur | Figer les écritures d'un lead (POST, PATCH, actions) | GEL | aucun | non | LEAD | 7 | non |
| S02 | serveur | Figer la forme des vues et les budgets de requêtes | GEL | S01 | non | LEAD | 4 | non |
| S03 | serveur | Découper `serializers.py`, premier temps : déplacer sans retoucher | RANGEMENT | S01, S02 | non | TRANSVERSE | 5 | non |
| S04 | serveur | Découper `serializers_lead.py`, second temps : extraire | RANGEMENT | S03 | non | LEAD | 2 | non |
| S25 | serveur | Servir le nombre de jours ouvrés de retard | ÉCRAN, partie serveur | S04 | non | LEAD | 1 | non |
| S05 | serveur | Le délai de premier contact ignore les perdus et les opposés | DÉFAUT | S01 | non | LEAD | 3 | non |
| S06 | serveur | Des compteurs exacts servis en une requête | DÉFAUT | S01, S02 | non | LEAD | 3 | non |
| S07 | serveur | Le rapprochement avec un client ne lit plus tous les clients | DÉFAUT | S01 | non | LEAD | 2 | non |
| S08 | serveur | Nettoyer le code mort et triple côté serveur | NETTOYAGE | S05, S07 | non | LEAD | 3 | non |
| S09 | serveur | Rendre au suivi ce qui est à lui (hors `views.py`) | RANGEMENT | S05 ; SS05 du suivi pour les 2 dernières | non | TRANSVERSE | 3 | non |
| S10 | serveur | Convertir les quatre validateurs de portée écrits à la main | NETTOYAGE | S03 | non | TRANSVERSE | 2 | non |
| S11 | serveur | Refaire les captures après la PR 1752 | GEL | S01, S02, PR 1752 (faite) | levé | LEAD | 2 | non |
| S12 | serveur | Sortir de `views.py` les vues qui ne sont pas le lead | RANGEMENT | S11 | levé | TRANSVERSE | 4 | non |
| S13 | serveur | Ranger `LeadViewSet` par thème, sans changer la classe | RANGEMENT | S12 | levé | TRANSVERSE | 5 | non |
| S14 | serveur | Une seule règle pour la prochaine touche | RANGEMENT | S13, SS09 et SS10 du suivi | levé | TRANSVERSE | 2 | non |
| S15 | serveur | Alléger les méthodes trop longues de la fiche | RANGEMENT | S13, S14 | levé | TRANSVERSE | 3 | non |
| S16 | serveur | Découper `models.py`, premier lot : validateurs et référentiels | RANGEMENT | S11 | levé | TRANSVERSE | 4 | non |
| S17 | serveur | Découper `models.py`, second lot : journal, liens publics, satellites | RANGEMENT | S16 | levé | LEAD | 3 | non |
| S18 | serveur | Fermer la frontière du CRM vers les ventes | RANGEMENT | S13 | levé | TRANSVERSE | 3 | non |
| S19 | serveur | La recherche du serveur trouve le client | DÉFAUT | S13 | levé | LEAD | 4 | non |
| S20 | serveur | Une liste explicite des champs servis et écrits | DÉFAUT | S13, S17 | levé | LEAD | 3 | non |
| S21 | serveur | Côté serveur du journal d'appel et des messages préparés | ÉCRAN | S15 | levé | LEAD | 2 | non |
| S22 | serveur | Nettoyer les doublons serveur restants | NETTOYAGE | S15, S20 ; SS11 du suivi pour L5F-072 | levé | LEAD | 4 | non |
| S23 | serveur | Élargir la garde de la carte du code aux modules neufs | NETTOYAGE | S17 | levé | TRANSVERSE | 1 | non |
| S24 | serveur | Territoires commerciaux et indicateur du premier contact | DÉFAUT | S17 | levé | LEAD | 2 | oui, pour la 2e tâche |
| S26 | serveur | L'assistant lit le même ordre que la file (accord suivi) | NETTOYAGE | S11, SS09 du suivi | levé | TRANSVERSE | 1 | non |
| S27 | serveur | Le report en lot écarte les rappels promis (accord suivi) | DÉFAUT | S11, SS22 du suivi | levé | TRANSVERSE | 1 | non |
| S28 | serveur | Les routes demandées par le suivi (accord suivi) | ÉCRAN, partie serveur | S11, SS28 et SS33 du suivi | levé | TRANSVERSE | 1 | non |
| S29 | serveur | Une seule définition de « joint » (accord suivi) | DÉFAUT | S11, SS18 du suivi | levé | TRANSVERSE | 1 | oui, question Q3 du suivi |
| E01 | écran | Retirer un vrai nom de lead du dépôt public | NETTOYAGE | aucun | non | TRANSVERSE | 2 | non |
| E02 | écran | Figer le brouillon et l'enregistrement automatique de la fiche | GEL | aucun | non | LEAD | 6 | non |
| E03 | écran | Figer la liste : filtre, recherche, tranches, gestes | GEL | aucun | non | LEAD | 6 | non |
| E04 | écran | Remplacer les tests qui lisent la source de `LeadsPage` | GEL | E03 | non | TRANSVERSE | 4 | non |
| E05 | écran | Remplacer les tests qui lisent la source de la barre et des fenêtres | GEL | E04 | non | TRANSVERSE | 4 | non |
| E06 | écran | Remplacer les tests qui lisent la source du kanban, des cartes et de la prévision | GEL | E04 | non | TRANSVERSE | 4 | non |
| E07 | écran | Remplacer les tests qui lisent la source du tableau | GEL | E04 | non | TRANSVERSE | 2 | non |
| E08 | écran | La liste ne se réduit plus à la première page | DÉFAUT | E03 | non | LEAD | 2 | non |
| E09 | écran | Une panne de la liste se dit en clair et ne vide rien | DÉFAUT | E08 | non | LEAD | 4 | non |
| E10 | écran | Un geste ne relit plus toute la liste | DÉFAUT | E08 | non | LEAD | 2 | non |
| E11 | écran | Les chiffres des vues graphique et prévision sont justes | DÉFAUT | E03 | non | LEAD | 3 | non |
| E12 | écran | La recherche de la liste trouve toutes les écritures | DÉFAUT | E03 | non | LEAD | 3 | non |
| E13 | écran | Le clavier marche dans le kanban, la prévision et le plein écran | DÉFAUT | E06 | non | LEAD | 3 | non |
| E14 | écran | Aucune action sur un lead qu'on ne voit pas | DÉFAUT | E07 | non | LEAD | 2 | non |
| E15 | écran | La liste garde sa place | DÉFAUT | E07, E10 | non | LEAD | 2 | non |
| E16 | écran | Un total est exact ou n'est pas affiché | DÉFAUT | E08, S06 | non | LEAD | 3 | non |
| E17 | écran | Le bouton Retour du téléphone ferme d'abord ce qui est ouvert | DÉFAUT | E09 | non | LEAD | 3 | non |
| E18 | écran | Les canaux viennent des Paramètres partout | DÉFAUT | E07 | non | LEAD | 2 | non |
| E19 | écran | Tout ce qui est saisi à la création est enregistré | DÉFAUT | E02 | non | LEAD | 2 | non |
| E20 | écran | Un champ faux n'empêche plus d'enregistrer les autres | DÉFAUT | E02 | non | LEAD | 2 | non |
| E21 | écran | Le message d'erreur dit juste | DÉFAUT | E02 | non | LEAD | 2 | non |
| E22 | écran | Une panne ne lance plus une rafale de requêtes | DÉFAUT | E20 | non | LEAD | 2 | non |
| E23 | écran | La fiche n'est demandée qu'une fois | DÉFAUT | E02 | non | LEAD | 2 | non |
| E24 | écran | Ranger `LeadsPage` en hooks par usage | RANGEMENT | E04, E05, E08 à E10, E15 à E17 | non | LEAD | 4 | non |
| E25 | écran | Ranger le tableau autour d'un registre de colonnes | RANGEMENT | E07, E14, E15, E18 | non | LEAD | 3 | non |
| E26 | écran | Ranger la carte et le kanban | RANGEMENT | E06, E13, E16, E18 | non | LEAD | 3 | non |
| E27 | écran | Nettoyer les doublons et le code mort de la liste | NETTOYAGE | E24, E25, E26 | non | LEAD | 4 | non |
| E28 | écran | Les premiers leads arrivent vite | DÉFAUT | E16, E24 | non | TRANSVERSE | 4 | non |
| E29 | écran | Barre de vues et bandeau des fiches masquées | ÉCRAN visible | E24, E16 | non | LEAD | 7 | à la fin |
| E51 | écran | Les signes communs de la maquette | ÉCRAN visible | E29, S25, E25, E26 | non | LEAD | 5 | à la fin ; seuil de 5 jours |
| E30 | écran | Le tableau tient dans l'écran | ÉCRAN visible | E25, E51 | non | LEAD | 6 | à la fin |
| E31 | écran | Le kanban sans rien de coupé | ÉCRAN visible | E26, E13, E51 | non | LEAD | 5 | à la fin |
| E32 | écran | La liste au téléphone | ÉCRAN visible | E17, E30 | non | LEAD | 3 | à la fin |
| E52 | écran | Les groupes de la liste, au tableau et au téléphone | ÉCRAN visible | E30, E32, E51 | non | LEAD | 2 | à la fin |
| E33 | écran | Créer un lead en quelques secondes | ÉCRAN visible | E10, E19 | non | LEAD | 4 | à la fin |
| E34 | écran | Finitions de la liste | ÉCRAN visible | E29 à E33, E51, E52 | non | LEAD | 4 | à la fin |
| E35 | écran | Figer la fiche après la PR 1752 | GEL | E02, PR 1752 (faite) | levé | TRANSVERSE | 4 | non |
| E55 | écran | Les touches 1 à 4 ne changent plus l'étape | DÉFAUT | E02, E35 | levé | LEAD | 1 | non, décidé le 27/12 |
| E36 | écran | La zone de note ne bouge plus | DÉFAUT | E35 | levé | LEAD | 1 | non |
| E37 | écran | Un échec ne ressemble plus à du vide, un repère dit vrai | DÉFAUT | E35 | levé | LEAD | 5 | non |
| E38 | écran | Ranger la coque et le rail de gauche | RANGEMENT | E35, E36, E37 | levé | LEAD | 3 | non |
| E39 | écran | Ranger les sections, le moteur et les composants mal placés | RANGEMENT | E38, E19 à E22 | levé | LEAD | 4 | non |
| E40 | écran | Retirer le code mort de la fiche | NETTOYAGE | E39 | levé | LEAD | 3 | non |
| E41 | écran | Une seule source pour les listes en double de la fiche | NETTOYAGE | E40 | levé | LEAD | 5 | non |
| E42 | écran | Haut de fiche | ÉCRAN visible | E41, E55, et la liste (E34) pour les jetons et les signes | levé | LEAD | 5 | à la fin |
| E53 | écran | Panneau de la prochaine action et chiffres du dossier | ÉCRAN visible | E42 | levé | LEAD | 4 | à la fin |
| E43 | écran | Note et journal | ÉCRAN visible | E42 | levé | LEAD | 5 | à la fin |
| E44 | écran | Énergie et groupes repliés | ÉCRAN visible | E43 | levé | LEAD | 5 | à la fin |
| E54 | écran | Le fil et la table des matières | ÉCRAN visible | E43, E44, E53 | levé | LEAD | 2 | à la fin |
| E45 | écran | Bande d'étapes | ÉCRAN visible | E42 | levé | TRANSVERSE | 3 | à la fin |
| E46 | écran | Journal d'appel et messages préparés | ÉCRAN visible | E43, E53, S21 | levé | LEAD | 3 | à la fin ; textes des messages |
| E47 | écran | L'état de l'enregistrement et les modifications à deux | ÉCRAN visible | E42, E20 à E22 | levé | LEAD | 4 | à la fin |
| E48 | écran | La fiche au téléphone | ÉCRAN visible | E43, E44, E45, E53, E54 | levé | LEAD | 3 | à la fin |
| E49 | écran | Finitions de la fiche | ÉCRAN visible | E42 à E48, E53, E54 | levé | LEAD | 4 | à la fin |
| E50 | écran | La recherche porte sur tous les leads, même pendant le chargement | DÉFAUT | E28, S19 | levé | LEAD | 1 | non |
| E56 | écran | La fiche ouverte depuis le suivi (accord suivi) | ÉCRAN visible | E35, E42, SE18 et SS22 du suivi | levé | TRANSVERSE | 2 | à la fin |
| E57 | écran | Menu et titres de page partagés (accord suivi) | ÉCRAN | E35, SE21 du suivi | levé | TRANSVERSE | 1 | non |

**À lancer tout de suite** (aucune dépendance) : S01, E01, E02, E03. Le 27/12/2026 au soir, E01 est en PR 1771, fusion automatique demandée ; S01 à E03 sont confiés à deux sessions cloud.
**Ensuite, dans `main`, sans rien attendre d'autre que la colonne « Dépend de »** : S02, S03, S04, S25, S05, S06, S07, S08, S09, S10, E04, E05, E06, E07, E08, E09, E10, E11, E12, E13, E14, E15, E16, E17, E18, E19, E20, E21, E22, E23, E24, E25, E26, E27, E28. S09 : sa première tâche seulement.
**Dans `main`, ouverts par la fusion de la PR 1752** : S11 d'abord, puis S12, S13, S14, S15, S16, S17, S18, S19, S20, S21, S22, S23, S24 ; E35 d'abord, puis E55, E36, E37, E38, E39, E40, E41, E50. S14 et une tâche de S22 attendent en plus un nom du suivi.
**Sur la branche `l5-crm-fiche/ecran-liste`, dans cet ordre** : E29, E51, E30, E31, E32, E52, E33, E34, puis l'accord de Reda sur la liste entière.
**Sur la branche `l5-crm-fiche/ecran-fiche`, dans cet ordre** : E42, E53, E43, E44, E54, E45, E46, E47, E48, E49, puis l'accord de Reda sur la fiche entière. E56 s'y ajoute s'il est prêt.
**Attend le suivi** (chapitre B3, après les lots de gel S11 et E35) : S26, S27, S28, S29, E56, E57.
**Attend Reda** : le seuil de 5 jours ouvrés (E51, valeur 5 posée en attendant, ne bloque pas). Trois questions plus anciennes n'ont pas de réponse écrite à cette date : L5F-076 (S24), les textes des messages de L5F-235 (E46), et Q3 du suivi (S29).

## B1. File serveur

### S01. Figer les écritures d'un lead (POST, PATCH, actions) (GEL)
Capturer une surface neuve par `UPDATE_GOLDEN=1` est permis une seule fois, ici. La PR 1752 modifie 3 lignes de ce fichier et ajoute le champ `exemple` : S11 refait ces captures après elle.
- [x] **L5F-001** Capturer la création d'un lead : corps minimal, corps complet, sans nom (400), société envoyée dans le corps (ignorée). (S-01, S-02)
  Fichiers : `crm/tests_scission_golden.py`, `crm/golden/scission_crm_http/`. Fini quand : `apps.crm.tests_scission_golden` vert ; quatre captures neuves dans le dossier golden ; en renommant à la main une clé de la réponse, le test devient rouge (sortie collée dans la PR).
- [ ] **L5F-002** Capturer la modification d'un lead : champ simple, étape qui avance, étape qui recule sans confirmation, « perdu » sans motif (409) puis avec motif, « ne plus contacter ». (S-02)
  Fichiers : `crm/tests_scission_golden.py`, `crm/golden/scission_crm_http/`. Fini quand : six captures neuves ; le code HTTP et la liste exacte des clés du corps sont comparés ; sabotage de la règle « perdu exige un motif » : rouge.
- [x] **L5F-003** Capturer la sortie de l'étape SIGNED, acceptée et refusée (409), et le journal écrit par chacune. (S-02, S-22)
  Fichiers : `crm/tests_scission_golden.py`, `crm/golden/scission_crm_http/`. Fini quand : deux captures ; le nombre et le type des lignes de journal sont dans la capture ; sabotage de l'ordre des effets : rouge.
- [x] **L5F-004** Capturer le conflit de version : `lock_version` périmée renvoie 409 avec `code`, `lock_version` et `actuel`. (S-02, EX-F-12)
  Fichiers : `crm/tests_scission_golden.py`, `crm/golden/scission_crm_http/`. Fini quand : une capture 409 ; envoyer la bonne version rend 200 dans le même test.
- [x] **L5F-005** Rejouer les captures d'écriture avec trois rôles (Directeur, Commercial responsable, Commercial) et sans `client_pii_voir`. (S-02)
  Fichiers : `crm/tests_scission_golden.py`, `crm/golden/scission_crm_http/`. Fini quand : les réponses sans ce droit portent `•••` à la place du téléphone, du WhatsApp et de l'e-mail ; un refus de droit est capturé avec son code.
- [x] **L5F-006** Capturer la liste avec `?search`, `?ordering`, `?archived`, `?page_size` et une page hors bornes. (S-02)
  Fichiers : `crm/tests_scission_golden.py`, `crm/golden/scission_crm_http/`. Fini quand : cinq captures GET ; retirer un champ de `search_fields` rend le test rouge.
- [x] **L5F-007** Capturer les actions qui écrivent : noter, journal d'appel, archiver, restaurer, épingler, action de masse. (S-02, S-04)
  Fichiers : `crm/tests_scission_golden.py`, `crm/golden/scission_crm_http/`. Fini quand : six captures ; une seconde exécution de la suite ne change aucun fichier golden (`git status` propre).

### S02. Figer la forme des vues et les budgets de requêtes (GEL)
- [x] **L5F-008** Ajouter un test qui compare les attributs de classe de `LeadViewSet` : `queryset`, `serializer_class`, `read_permission`, `filter_backends`, `search_fields`, `ordering_fields`, `ordering`, `parser_classes`, `entite_inconnue_404`. (S-03)
  Fichiers : `crm/tests_scission_golden.py`. Fini quand : test vert ; changer `ordering` à la main le rend rouge.
- [x] **L5F-009** Ajouter un test qui fige l'ordre des classes parentes de `LeadViewSet` et la liste NON triée des URL du CRM. (S-03, S-14, S-21)
  Fichiers : `crm/tests_scission_golden.py`. Fini quand : échanger deux lignes `router.register` dans `urls.py` rend le test rouge.
- [x] **L5F-010** Écrire dans l'en-tête du fichier la procédure de comparaison du schéma d'API entier (avant et après chaque lot de rangement). (S-05)
  Fichiers : `crm/tests_scission_golden.py`. Fini quand : les deux commandes `manage.py spectacular --file` et le `diff` sont écrits ; joués deux fois sur le même commit : différence vide.
- [x] **L5F-011** Ajouter un budget de requêtes pour un PATCH d'un champ et pour un PATCH d'étape ; garder 15 (liste) et 16 (fiche). (S-06)
  Fichiers : `crm/tests_yopsb13_lead_query_budget.py`, `crm/test_lead_detail_chatter.py`. Fini quand : les deux nombres mesurés sont écrits dans le test ; une requête ajoutée à la main dans `perform_update` rend le test rouge ; `python scripts/check_query_budgets.py` vert.

### S03. Découper `serializers.py`, premier temps : déplacer sans retoucher (RANGEMENT)
Un déplacement par commit, chacun annulable seul (S-50). Ce fichier n'est pas touché par la PR 1752.
- [x] **L5F-012** Déplacer les fonctions de masquage, les mixins de portée, le validateur d'unicité et les champs maison vers `serializers_communs.py` (neuf). (S-16, S-17, S-18, S-21)
  Fichiers : `crm/serializers.py`, `crm/serializers_communs.py` (neuf). Fini quand : contrôle R ; `from apps.crm.serializers import pii_masquee_pour, masquer_pii_dict, _CompanyScopedRelationsMixin` marche encore ; aucun des appelants n'est modifié.
- [x] **L5F-013** Déplacer `LeadActivitySerializer` et `masquer_valeurs_chatter` vers `serializers_journal.py` (neuf). (S-16, S-26)
  Fichiers : `crm/serializers.py`, `crm/serializers_journal.py` (neuf). Fini quand : contrôle R ; `test_serialiseurs` vert sans golden modifié.
- [x] **L5F-014** Déplacer les référentiels (`LeadTagSerializer`, `MotifPerteSerializer`, `CanalSerializer`, `_tag_en_usage`, `_motif_en_usage`) et `WebsiteLeadPayloadSerializer` vers `serializers_referentiels.py` (neuf). (S-16, S-18)
  Fichiers : `crm/serializers.py`, `crm/serializers_referentiels.py` (neuf). Fini quand : contrôle R ; les imports paresseux des `Meta` restent paresseux.
- [x] **L5F-015** Déplacer `LeadSerializer` et les deux fonctions d'incohérence de segment vers `serializers_lead.py` (neuf), sans changer `exclude`. (S-16, S-26, S-49)
  Fichiers : `crm/serializers.py`, `crm/serializers_lead.py` (neuf). Fini quand : contrôle R ; `serializers.py` sous 500 lignes ; budgets 15 et 16 inchangés.
- [x] **L5F-016** Laisser dans `serializers.py` les quatre classes tenues par une clé de portée (`AppointmentSerializer`, `PointContactSerializer`, `SavedViewSerializer`, `SiteProfileSerializer`) et corriger les cibles de `patch()` et les chemins écrits en texte. (S-25, S-28, S-29, S-44)
  Fichiers : `crm/serializers.py`, `scripts/fk_scoping_allow.txt`, `scripts/palier_seul_dette.txt`. Fini quand : `git diff` ne montre aucune ligne changée dans `fk_scoping_allow.txt` ; `python scripts/check_fk_scoping.py` vert.

### S04. Découper `serializers_lead.py`, second temps : extraire (RANGEMENT)
- [x] **L5F-017** Extraire les champs calculés propres à la fiche (servis par `retrieve` seul) dans un mixin de `serializers_lead_fiche.py` (neuf). (S-15, S-16, S-53)
  Fichiers : `crm/serializers_lead.py` (créé par S03), `crm/serializers_lead_fiche.py` (neuf). Fini quand : contrôle R ; l'ordre des clés JSON de la fiche est identique (golden HTTP) ; la classe `LeadSerializer` garde son nom.
- [x] **L5F-018** Extraire les règles de `LeadSerializer.validate` en fonctions nommées (`lead_valider_etape`, `lead_valider_perdu`, `lead_valider_gps`) dans `fiche_ecritures.py`. (S-09, S-10, S-15, S-52)
  Fichiers : `crm/serializers_lead.py` (créé par S03), `crm/fiche_ecritures.py`. Fini quand : contrôle R ; aucune fonction neuve au-dessus de 60 lignes ; les 400 et 409 des captures S01 sont identiques au caractère près.

### S25. Servir le nombre de jours ouvrés de retard (ÉCRAN, partie serveur)
Accord suivi du 27/12 : ne PAS écrire un second calcul. Appeler le sélecteur que le suivi ajoute dans `crm/cadence_selectors.py` (plus grand retard des étapes ouvertes d'une fiche, en jours ouvrés, congés du responsable retirés) ; il s'appuie sur `crm/controle_suivi.py` : `jours_de_retard_par_etape(etapes, company, today)`, `etape_en_retard(...)`, `seuil_retard(company, aujourd_hui)`. Tant que le sélecteur n'est pas fusionné, ce lot attend le suivi.
Nom fixé par le suivi : `retard_max_par_lead(lead_ids, company, today) -> dict[int, int]` (naît avec son lot SS09) ; une fiche sans retard est ABSENTE du dictionnaire, lire `.get(id, 0)` ; une seule requête, budget testé chez le suivi.
La maquette écrit « 7 j ». Le serveur ne dit aujourd'hui que vrai ou faux (`touche_en_retard`) ; l'écran ne connaît ni les fériés ni les congés, il ne doit pas compter lui-même. Champ ajouté, rien de visible : fusionne dans `main`.
- [ ] **L5F-248** Ajouter à la fiche et à la liste le champ `jours_ouvres_retard` : 0 si `touche_en_retard` est faux, sinon le nombre de jours ouvrés de la société, hors ses fermetures, entre l'échéance et aujourd'hui : le calendrier de `seuil_retard` (`controle_suivi.py`), qui décide déjà de `touche_en_retard`. (EX-F-18, `beaute-2` geste 1, accord « jours ouvrés » du suivi)
  Fichiers : `crm/serializers_lead.py` (créé par S03), `crm/controle_suivi.py` (au suivi : lui demander un nom public, ne pas recopier le calcul), `crm/contract_samples/lead_workspace.json`, `crm/tests_alea_retard_unique.py`. Fini quand : test rouge avant, vert après, date fixée : étape prévue le vendredi, lue le lundi = 1 ; un férié entre les deux n'est pas compté ; vrai et 0 n'arrivent jamais ensemble ; le même nombre que le suivi sur la même étape (à régler avec lui : pour une étape seule, `etape_en_retard` retire aussi les congés du responsable, `seuil_retard` non) ; même nombre de requêtes avec 5 et 60 leads.

### S05. Le délai de premier contact ignore les perdus et les opposés (DÉFAUT)
Change des nombres vus par la session « suivi » (contrôle du suivi) : la prévenir.
- [x] **L5F-019** Écarter `perdu` et `ne_plus_contacter` dans `leads_sla_depasse`, comme le fait déjà `escalader_premier_contact`. (api 0.1)
  Fichiers : `crm/leads_selectors.py`, `crm/tests_ylead14_sla_recycling.py`. Fini quand : test rouge avant (un lead perdu et un lead opposé sont comptés), vert après ; les cas existants du fichier restent verts.
- [x] **L5F-020** Faire lire `leads_sla_depasse` par `LeadIntakeActionsMixin.sla_breach` au lieu de réécrire le filtre, en gardant la portée du rôle. (api 0.1, S-09)
  Fichiers : `crm/leads_views.py`, `crm/tests_fg_features.py`. Fini quand : test : `GET leads/sla-breach/` rend `count` = 1 avec un lead vivant, un perdu et un opposé ; un Commercial ne voit que ses leads.
- [x] **L5F-021** Vérifier les autres lecteurs (contrôle du suivi, alertes de publicité, recyclage) et prévenir la session « suivi » avant de pousser. (FRONTIERE)
  Fichiers : `crm/controle_suivi.py`, `crm/management/commands/recycler_leads_non_travailles.py`, `backend/django_core/apps/adsengine/alerts.py`. Fini quand : leurs tests sont verts sans modification, ou l'écart est écrit dans la PR avec le chiffre avant et après ; aucun de ces trois fichiers n'est modifié ici.

### S06. Des compteurs exacts servis en une requête (DÉFAUT)
Route ajoutée, rien de retiré : `test_routes` gagne une ligne, écrite dans ce lot. Les règles « en retard » et « aujourd'hui » viennent du sélecteur de la session « suivi », jamais d'une copie.
- [ ] **L5F-022** Ajouter `GET crm/leads/compteurs/` : total, nombre par étape, nombre d'archivés, de perdus, d'opposés, de sans responsable, d'en retard et d'aujourd'hui, dans la portée du rôle. (EX-F-20, EX-F-16, S-09, S-10)
  Fichiers : `crm/leads_views.py`, `crm/leads_selectors.py`. Fini quand : test : sur 60 leads mélangés, chaque nombre est égal au compte fait en Python sur les mêmes leads ; un Commercial n'a que les siens ; étapes lues dans `STAGES.py`.
- [ ] **L5F-023** Ranger un exemple de réponse dans les contrats et un budget de requêtes pour cette route. (S-06)
  Fichiers : `crm/contract_samples/lead_compteurs.json` (neuf), `crm/tests_yopsb13_lead_query_budget.py`. Fini quand : `python scripts/check_openapi_shapes.py` vert ; le nombre de requêtes est le même avec 5 et 60 leads.
- [ ] **L5F-024** Faire accepter à cette route les mêmes filtres que la liste qui ont un sens côté serveur (responsable, canal, type, ville, archivés). (EX-F-16, EX-F-17)
  Fichiers : `crm/leads_views.py`, `crm/leads_selectors.py`. Fini quand : test : avec `?ville=` et `?owner=`, la somme des étapes est égale au total rendu.

### S07. Le rapprochement avec un client ne lit plus tous les clients (DÉFAUT)
- [x] **L5F-025** Figer les résultats actuels de `client_match` : même e-mail, même téléphone écrit de quatre façons, même nom, aucun. (S-02)
  Fichiers : `crm/tests_fg_features.py`, `crm/tests_acrm_pii_vues.py`. Fini quand : les cas passent sur le code actuel, avant toute correction.
- [x] **L5F-026** Chercher par requête (e-mail, 9 derniers chiffres, nom) au lieu de parcourir tous les clients en Python, et compter devis et chantiers en une fois. (api N+1, S-09)
  Fichiers : `crm/clients_views.py`, `crm/clients_selectors.py`. Fini quand : test de budget rouge avant, vert après : même nombre de requêtes avec 3 et 300 clients ; les cas de la tâche précédente restent verts ; `clients_views.py` ne dépasse pas ses 2 007 lignes.

### S08. Nettoyer le code mort et triple côté serveur (NETTOYAGE)
- [x] **L5F-027** Retirer la condition vide jamais relue de `client_match`. (api §6)
  Fichiers : `crm/clients_views.py`. Fini quand : `grep -n "placeholder" clients_views.py` ne rend rien ; tests du lot S07 verts.
- [x] **L5F-028** Construire une seule fois le résumé d'un doublon, aujourd'hui écrit trois fois. (api §6, S-15)
  Fichiers : `crm/leads_views.py`, `crm/leads_doublons.py`. Fini quand : golden HTTP inchangé pour `doublons/`, `duplicates/` et `check-duplicates/` ; une seule fonction construit ce dictionnaire.
- [x] **L5F-029** Mettre à jour l'en-tête périmé de `services.py`. (api §6)
  Fichiers : `crm/services.py`. Fini quand : l'en-tête ne cite que des modules qui existent ; aucun changement de code (`git diff` ne montre que du texte).

### S09. Rendre au suivi ce qui est à lui (hors `views.py`) (RANGEMENT)
La première tâche peut partir seule. Les deux autres attendent le lot SS05 de la session « suivi », propriétaire des fichiers `cadence_*`. Avant de toucher `cadence_plan.py`, lui demander où en est SS08, qui découpe ce fichier : passer avant ou après, jamais pendant.
Ce que fait vraiment le code (`crm/cadence_plan.py`, règle CKP2 du 10/09/2026, relue le 27/12/2026 sur `main`) : créer un plan ne pose PAS toutes ses relances (la vieille note parlait de huit). Il pose les étapes déjà échues et la première à venir, elle seule ; la suivante naît du résultat noté (`materialiser_touche_suivante`). Seule la cadence `reveil` pose ses deux étapes ensemble. Aucune des deux tâches ne change cette règle.
- [ ] **L5F-030** Lire l'étape NEW depuis `STAGES.py` dans `leads_views.py` et retirer l'exception de la garde. (D3, règle 2)
  Fichiers : `crm/leads_views.py`, `scripts/check_stages.py`. Fini quand : `python scripts/check_stages.py` vert sans entrée pour `leads_views.py` ; golden HTTP inchangé.
- [ ] **L5F-031** Déplacer les routes `liste-froide` et `deleguer` de `leads_views.py` vers `LeadCadenceActionsMixin`, dans le module que le suivi crée. Attend SS05 du suivi. Ni la liste froide ni la délégation ne posent de plan ici : seul l'endroit du code change. (D3, S-14, S-21)
  Fichiers : `crm/leads_views.py`, `crm/cadence_lead_views.py` (créé par SS05 du suivi), `crm/urls.py`. Fini quand : contrôle R ; URL, noms de route et droits identiques ; `test_routes` vert sans golden modifié ; le nombre d'étapes posées par `deleguer` est le même avant et après (test).
- [ ] **L5F-032** Déclarer `REVEILS_SAISONNIERS_LIMITE_PAR_PASSAGE` (25 aujourd'hui) côté suivi et l'importer dans `tasks.py`. Cette limite compte les fiches réveillées par passage, pas des relances posées d'avance. Attend SS05 du suivi. (D5, S-24)
  Fichiers : `crm/tasks.py`, `crm/cadence_config.py` (existe, au suivi), `crm/cadence_plan.py`, `crm/cadence_reveil_saison.py`. Fini quand : aucun module `cadence_*` n'importe `tasks` ; valeur inchangée ; `name=` et signature des tâches Celery inchangés ; les tests du plan (`materialiser_touche_suivante`) verts sans modification.

### S10. Convertir les quatre validateurs de portée écrits à la main (NETTOYAGE)
- [ ] **L5F-033** Remplacer le contrôle de société écrit à la main des quatre classes restées dans `serializers.py` par le mixin commun, et retirer leurs quatre lignes de la liste d'exceptions. (S-29)
  Fichiers : `crm/serializers.py`, `scripts/fk_scoping_allow.txt`. Fini quand : test par classe : une relation d'une autre société est refusée avec le même code et le même champ qu'avant ; `python scripts/check_fk_scoping.py` vert avec quatre lignes de moins.
- [ ] **L5F-034** Déplacer ensuite ces quatre classes vers `serializers_referentiels.py` et `serializers_journal.py`, dans un second commit. (S-16, S-21, S-29)
  Fichiers : `crm/serializers.py`, `crm/serializers_referentiels.py` (créé par S03), `crm/serializers_journal.py` (créé par S03). Fini quand : contrôle R ; `serializers.py` ne contient plus que des ré-exports.

### S11. Refaire les captures après la PR 1752 (GEL)
La PR 1752 est fusionnée depuis le 27/12/2026 : ce lot passe avant S12 à S24. Si S01 et S02 sont écrits sur un `main` d'après la fusion, la première tâche se réduit à le prouver.
- [ ] **L5F-035** Comparer les captures avant et après la fusion et n'accepter que le champ `exemple` et l'effet du nouveau gestionnaire par défaut. (S-08, S-47)
  Fichiers : `crm/tests_scission_golden.py`, `crm/golden/scission_crm_http/`. Fini quand : la PR montre la différence des golden ligne à ligne ; toute autre différence arrête le lot et devient un défaut écrit.
- [ ] **L5F-036** Relever à nouveau les tailles, les budgets et le numéro de migration, puis corriger les lignes de ce fichier qui ont bougé. (S-08)
  Fichiers : `docs/audits/l5-crm-fiche/TACHES.md`. Fini quand : prochaine migration du CRM = 0168, vérifiée par `ls migrations` ; budgets 15 et 16 verts.

### S12. Sortir de `views.py` les vues qui ne sont pas le lead (RANGEMENT)
- [x] **L5F-037** Déplacer `LeadTagViewSet`, `MotifPerteViewSet`, `CanalViewSet`, leurs valeurs de départ et leurs fonctions de renommage vers `referentiels_views.py` (neuf). (CRXB8, S-14, S-16, S-26)
  Fichiers : `crm/views.py`, `crm/referentiels_views.py` (neuf). Fini quand : contrôle R ; `views.py` passe sous 1 800 lignes.
- [x] **L5F-038** Déplacer `WebsiteLeadPayloadViewSet` et `SiteProfileViewSet` vers `site_views.py` (neuf). (CRXB8, S-28)
  Fichiers : `crm/views.py`, `crm/site_views.py` (neuf), `scripts/palier_seul_dette.txt`. Fini quand : contrôle R ; les cinq clés de `palier_seul_dette.txt` suivent dans le même commit, ni plus ni moins de lignes.
- [x] **L5F-039** Déplacer `SavedViewViewSet` vers `vues_views.py` (neuf). (CRXB8, S-14)
  Fichiers : `crm/views.py`, `crm/vues_views.py` (neuf). Fini quand : contrôle R ; `apps/crm/tests_lb48_saved_views.py` vert sans modification.
- [x] **L5F-040** Déplacer `assignable_users` vers `referentiels_views.py` et sa clé de pagination avec lui. (CRXB8, S-28)
  Fichiers : `crm/views.py`, `crm/referentiels_views.py` (neuf), `scripts/liste_page1_non_paginees.txt`. Fini quand : contrôle R ; `python scripts/check_liste_page1.py` vert.

### S13. Ranger `LeadViewSet` par thème, sans changer la classe (RANGEMENT)
`LeadViewSet` reste UNE classe avec ses attributs et ses URL (S-14, S-21).
- [x] **L5F-041** Sortir archiver, restaurer et supprimer dans un mixin de `archivage_views.py` (neuf). (CRXB8, S-14, S-22, S-28)
  Fichiers : `crm/views.py`, `crm/archivage_views.py` (neuf), `scripts/palier_seul_dette.txt`. Fini quand : contrôle R ; ordre des classes parentes figé par S02 mis à jour dans ce seul commit, avec la raison.
- [x] **L5F-042** Sortir historique, noter, journal d'appel, épingler et désépingler dans un mixin de `chatter_views.py` (neuf). (CRXB8, S-14, S-28)
  Fichiers : `crm/views.py`, `crm/chatter_views.py` (neuf), `scripts/palier_seul_dette.txt`. Fini quand : contrôle R ; `test_chatter_pin.py` et `test_lead_detail_chatter.py` verts.
- [x] **L5F-043** Sortir l'action de masse et l'export dans un mixin de `masse_export_views.py` (neuf). (CRXB8, S-14, S-28)
  Fichiers : `crm/views.py`, `crm/masse_export_views.py` (neuf), `scripts/palier_seul_dette.txt`. Fini quand : contrôle R ; `tests_bulk.py` vert sans modification.
- [ ] **L5F-044** Sortir GPS, ville, locataire et références proches dans un mixin de `geo_views.py` (neuf). (CRXB8, S-14, S-28)
  Fichiers : `crm/views.py`, `crm/geo_views.py` (neuf), `scripts/check_actions_atomiques.py`. Fini quand : contrôle R ; `python scripts/check_actions_atomiques.py` vert.
- [x] **L5F-045** Sortir la liste et ses lectures en lot dans un mixin de `liste_views.py` (neuf). (CRXB8, S-06, S-14)
  Fichiers : `crm/views.py`, `crm/liste_views.py` (neuf). Fini quand : contrôle R ; budget liste 15 inchangé ; `views.py` sous 900 lignes.

### S14. Une seule règle pour la prochaine touche (RANGEMENT)
Même lot pour D1 et D2, demandé par la session « suivi ». Elle édite `cadence_selectors.py`, pas nous.
- [ ] **L5F-046** Remplacer `_annoter_prochaine_touche` par le sélecteur du suivi. Attend son nom exact. (D1, S-09)
  Fichiers : `crm/liste_views.py` (créé par S13), `crm/cadence_selectors.py`. Fini quand : contrôle R ; la règle n'existe plus dans nos fichiers (`grep _annoter_prochaine_touche`) ; ordre de la liste identique sur la capture S01.
- [ ] **L5F-047** Remplacer les deux reports de touche (modification d'un lead, journal d'appel) par un seul appel au service du suivi. Attend son nom exact. (D2, S-22)
  Fichiers : `crm/views.py`, `crm/chatter_views.py` (créé par S13). Fini quand : contrôle R ; une panne simulée du report rend toujours 500 et annule tout, dans les deux chemins.

### S15. Alléger les méthodes trop longues de la fiche (RANGEMENT)
- [x] **L5F-048** Extraire de `perform_update` (208 lignes) les étapes nommées vers `fiche_ecritures.py`, dans le même ordre et la même transaction. (S-09, S-16, S-22, S-52)
  Fichiers : `crm/views.py`, `crm/fiche_ecritures.py`. Fini quand : contrôle R ; aucune fonction neuve au-dessus de 60 lignes ; captures de modification et de sortie de SIGNED inchangées ; budget PATCH inchangé.
- [x] **L5F-049** Remplacer les `if` de `get_permissions` (75 lignes) par une table action vers droits. (S-16, S-52)
  Fichiers : `crm/views.py`. Fini quand : contrôle R ; `test_permissions` vert sans golden modifié, action par action.
- [ ] **L5F-050** Extraire le journal d'appel, le résumé d'un lead associé et le contrôle de ville vers leurs modules. (S-09, S-10, S-52)
  Fichiers : `crm/chatter_views.py` (créé par S13), `crm/geo_views.py` (créé par S13), `crm/fiche_selectors.py`, `crm/geolocalisation.py`. Fini quand : contrôle R ; les bornes géographiques n'existent qu'à un endroit ; captures inchangées.

### S16. Découper `models.py`, premier lot : validateurs et référentiels (RANGEMENT)
Vague exclusive : aucun autre lot ouvert sur `apps/crm` pendant celui-ci.
- [ ] **L5F-051** Rendre symboliques les clés de la garde des dates qui citent `models.py`, avant tout déplacement. (CRXB2, S-28)
  Fichiers : `scripts/check_naive_datetime.py`. Fini quand : `python scripts/check_naive_datetime.py` vert ; aucune clé du CRM ne porte un numéro de ligne.
- [ ] **L5F-052** Déplacer les validateurs vers `models_validateurs.py` (neuf) en les gardant importables depuis `models.py`. (CRXB2, S-13, S-19)
  Fichiers : `crm/models.py`, `crm/models_validateurs.py` (neuf). Fini quand : `manage.py makemigrations --check --dry-run` : aucun changement ; `manage.py migrate` depuis zéro vert.
- [ ] **L5F-053** Déplacer `LeadTag`, `Canal`, `MotifPerte` et `MotifPerteStandardPropose` vers `models_referentiels.py` (neuf). (CRXB2, S-12, S-20, S-48)
  Fichiers : `crm/models.py`, `crm/models_referentiels.py` (neuf). Fini quand : contrôle R ; aucune migration créée ; `test_modeles` vert ; `Lead.Canal` reste en place.
- [ ] **L5F-054** Ajouter le contrat d'import des modules `models_*` du CRM, sur le patron de celui des chantiers. (CRXB2, S-20)
  Fichiers : `backend/django_core/.importlinter`. Fini quand : `lint-imports` vert sans `ignore_imports` ajouté ; un import croisé écrit exprès le rend rouge.

### S17. Découper `models.py`, second lot : journal, liens publics, satellites (RANGEMENT)
- [ ] **L5F-055** Déplacer `LeadActivity` et `LeadActivityArchive` vers `models_activite.py` (neuf). (CRXB2, S-12, S-20)
  Fichiers : `crm/models.py`, `crm/models_activite.py` (neuf). Fini quand : contrôle R ; `makemigrations --check` : aucun changement.
- [ ] **L5F-056** Déplacer `BookingLink`, `QuestionnaireLien`, `ChatSessionPublique` et `WebsiteLeadPayload` vers `models_liens_publics.py` (neuf). (CRXB2, S-12, S-20)
  Fichiers : `crm/models.py`, `crm/models_liens_publics.py` (neuf). Fini quand : contrôle R ; `makemigrations --check` : aucun changement.
- [ ] **L5F-057** Déplacer `Appointment`, `PointContact`, `SiteProfile`, `SavedView` et `EmpreinteOpposition` vers `models_satellites.py` (neuf) et suivre les chemins écrits en texte. `TerritoireCommercial` ne bouge pas ici : L5F-075 le retire ; s'il est gardé, il suit dans ce module. (CRXB2, S-12, S-25)
  Fichiers : `crm/models.py`, `crm/models_satellites.py` (neuf), `crm/tests_cad72_parrainage_catalogue_unique.py`, `crm/parcours/PA1.json`. Fini quand : contrôle R ; `Lead` reste dans `models.py` avec ses champs dans le même ordre ; `models.py` sous 2 000 lignes.

### S18. Fermer la frontière du CRM vers les ventes (RANGEMENT)
- [ ] **L5F-058** Remplacer les deux lectures directes de `Devis` (carte des chantiers, export) par des sélecteurs des ventes. (CRXB6, S-11, api 0.5)
  Fichiers : `crm/liste_views.py` (créé par S13), `crm/masse_export_views.py` (créé par S13), `backend/django_core/apps/ventes/selectors.py`. Fini quand : contrôle R ; `grep -n "ventes.models"` ne rend plus d'import dans les vues du lead ; budgets inchangés.
- [ ] **L5F-059** Remplacer les deux lectures directes de `Facture` de `clients_selectors.py`. (CRXB6, S-11)
  Fichiers : `crm/clients_selectors.py`, `backend/django_core/apps/facturation/selectors.py`. Fini quand : contrôle R ; mêmes nombres sur les tests existants des clients.
- [ ] **L5F-060** Exposer le rang d'étape à `recouvrement.py` par un nom public et poser le contrat d'import `crm` vers `ventes.models`. (CRXB6, S-20)
  Fichiers : `backend/django_core/apps/ventes/domain/recouvrement.py`, `crm/selectors.py`, `backend/django_core/.importlinter`. Fini quand : `lint-imports` vert ; un import interdit écrit exprès le rend rouge ; les deux raccourcis vers la comptabilité sont déclarés.

### S19. La recherche du serveur trouve le client (DÉFAUT)
Ce changement profite aussi aux sélecteurs de lead des devis et du calepinage.
- [x] **L5F-061** Chercher sans tenir compte des accents ni des majuscules, dans tous les ordres « Prénom Nom » et « Nom Prénom ». (EX-F-13, EX-U-18, api 0.2)
  Fichiers : `crm/leads_selectors.py`, `crm/liste_views.py` (créé par S13), `crm/tests_acrm_recherche_leads_portee.py`. Fini quand : test rouge avant, vert après : « kenitra » trouve « Kénitra », les deux ordres du nom trouvent le lead ; la normalisation réutilise `core/recherche_fts.py`, sans nouvelle extension de base.
- [x] **L5F-062** Chercher un numéro par ses 9 derniers chiffres, dans le téléphone ET le WhatsApp, quelle que soit l'écriture. (EX-F-13)
  Fichiers : `crm/leads_selectors.py`, `crm/tests_acrm_recherche_leads_portee.py`. Fini quand : test rouge avant, vert après : « 06 12 34 56 78 », « +212612345678 », « 612345678 » et le numéro WhatsApp seul rendent le même lead.
- [x] **L5F-063** Garder le masquage : sans `client_pii_voir`, ni téléphone, ni WhatsApp, ni e-mail ne se cherchent. (EX-F-13, ALEC32)
  Fichiers : `crm/clients_views.py`, `crm/tests_acrm_recherche_leads_portee.py`. Fini quand : test : la même recherche par numéro WhatsApp rend 0 lead pour ce rôle ; `_RechercheSansPii` couvre `whatsapp`.
- [ ] **L5F-064** Mesurer la recherche sur 1 500 leads d'essai et poser un index seulement si la mesure le demande. (EX-U-18)
  Fichiers : `crm/leads_selectors.py`. Fini quand : temps du serveur écrit dans la PR, 300 ms au plus sur l'ERP d'essai (notre choix) ; s'il faut un index, il part dans une migration 0168 ou suivante.

### S20. Une liste explicite des champs servis et écrits (DÉFAUT)
Accord déjà donné : `decisions.yml::D-CRXB`. Change le contrat interne, donc jamais mêlé à un rangement.
- [x] **L5F-065** Remplacer `exclude` par la liste explicite des champs de `LeadSerializer`, identique à celle servie aujourd'hui. (CRXB3, S-49)
  Fichiers : `crm/serializers_lead.py` (créé par S03), `crm/contract_samples/lead_workspace.json`. Fini quand : golden inchangé ; un champ ajouté au modèle n'apparaît plus dans l'API tant qu'il n'est pas dans la liste (test).
- [x] **L5F-066** Faire de même pour le sérialiseur du client. (CRXB3, S-49)
  Fichiers : `crm/serializers_clients.py`. Fini quand : golden inchangé ; même test sur le client.
- [ ] **L5F-067** Faire passer étape, responsable, priorité, canal, tags, motif de perte et relance par un service unique. (CRXB3, D-CRXB, S-09)
  Fichiers : `crm/fiche_ecritures.py`, `crm/serializers_lead.py` (créé par S03). Fini quand : golden inchangé ; un test prouve que l'écran, l'action de masse et l'assistant passent par la même fonction.

### S21. Côté serveur du journal d'appel et des messages préparés (ÉCRAN)
La session « suivi » utilise aussi le journal d'appel : lui montrer le corps avant de coder.
- [ ] **L5F-068** Faire accepter au journal d'appel, en un seul envoi, le résultat, la note, l'étape et la prochaine relance. (EX-F-08, S-22)
  Fichiers : `crm/chatter_views.py` (créé par S13), `crm/fiche_ecritures.py`. Fini quand : test : un envoi crée 1 entrée de journal, change l'étape et pose la relance ; une étape refusée n'écrit rien du tout ; le corps actuel, sans étape, marche comme avant.
- [ ] **L5F-069** Enregistrer « Discussion ouverte » quand un message préparé ouvre WhatsApp, avec le nom du modèle. (EX-F-09)
  Fichiers : `crm/chatter_views.py` (créé par S13), `crm/activity.py`. Fini quand : test : 1 entrée « Discussion ouverte », jamais « Envoyé » ; refusé pour un lead « ne plus contacter ».

### S22. Nettoyer les doublons serveur restants (NETTOYAGE)
- [ ] **L5F-070** Fusionner le code commun d'épingler et de désépingler, et le traitement du premier contact écrit à trois endroits. (api §6, S-22)
  Fichiers : `crm/chatter_views.py` (créé par S13), `crm/leads_premier_contact.py`, `crm/fiche_ecritures.py`. Fini quand : captures S01 inchangées ; une seule fonction pose `first_contacted_at` depuis la fiche.
- [ ] **L5F-071** Donner une seule source à « perdu » et « rouvert », aujourd'hui écrits dans la fiche et dans l'action de masse. (api §6)
  Fichiers : `crm/fiche_bulk.py`, `crm/fiche_ecritures.py`. Fini quand : `tests_bulk.py` vert ; un test compare champ par champ le lead après les deux chemins.
- [ ] **L5F-072** Retirer des façades les noms morts du suivi, une fois supprimés chez la session « suivi ». (D4, S-30)
  Fichiers : `crm/services.py`, `crm/selectors.py`, `crm/tests_services_split_golden.py`. Fini quand : `test_facades` vert ; seules nos lignes du golden des services changent.
- [ ] **L5F-073** Corriger la description périmée de l'action de masse et figer l'ordre des sources de consommation par un test. (api §6, modele e)
  Fichiers : `crm/masse_export_views.py` (créé par S13), `crm/devis_auto.py`, `crm/devis_selectors.py`. Fini quand : la description cite le vrai service ; un test écrit noir sur blanc les deux ordres de repli ; s'ils diffèrent sur un vrai cas, l'écart devient une tâche, pas une correction ici.

### S23. Élargir la garde de la carte du code aux modules neufs (NETTOYAGE)
- [ ] **L5F-074** Faire compter les modules `models_*` et `*_views.py` du CRM dans l'empreinte de la carte du code, puis mettre la carte à jour. (S-28, S-55)
  Fichiers : `scripts/codemap_fingerprint.py`, `docs/CODEMAP.md`. Fini quand : `python scripts/codemap_fingerprint.py --check` vert ; ajouter un modèle dans un module frère le rend rouge.

### S24. Territoires commerciaux et indicateur du premier contact (DÉFAUT)
Deux sujets : une PR par tâche. La première est décidée ; la seconde attend une réponse, et ne retient pas la première.
- [x] **L5F-075** Territoires commerciaux : retirer `TerritoireCommercial` si sa table est vide en production. Décidé par Reda le 27/12/2026. (modele e)
  Fichiers : `crm/models.py`, `crm/clients_selectors.py` (commentaire), `crm/urls.py` (commentaire), `crm/migrations/` (0168 ou suivante), `backend/django_core/apps/records/platform_baselines/handrolled_models.txt`. Fini quand : la session locale a compté les lignes en production, en lecture seule, AVANT le lot, et le nombre est dans la PR ; s'il vaut 0, le modèle est retiré et la migration se rejoue dans les deux sens ; sinon rien n'est touché et le contenu est montré à Reda.
- [ ] **L5F-076** Indicateur du premier contact : chiffre de la portée de chacun, mention « vos leads » ; le Directeur et l'Administrateur voient toute l'équipe. Décidé par Reda le 27/12/2026. (api 0.3)
  Fichiers : `crm/leads_views.py`, `crm/kpis.py`. Fini quand : un test écrit la règle choisie avec deux commerciaux ; le texte de l'écran dit « toute l'équipe » ou « vos leads ».

## B2. File écran

### E01. Retirer un vrai nom de lead du dépôt public (NETTOYAGE)
`LeadWorkspace.jsx` est aussi modifié par la PR 1752 : un seul commentaire change, le conflit éventuel se règle en une minute. L'historique git garde le nom : c'est à dire à Reda.
- [x] **L5F-077** Remplacer le nom réel par « un lead réel » dans les deux commentaires de code (incident du 02/10/2026). Ne pas recopier ce nom dans la PR. (règle dépôt public)
  Fichiers : `src/providers/focusedRecordShortcuts.jsx`, `workspace/LeadWorkspace.jsx`. Fini quand : `git grep -i` du nom ne rend plus ces deux fichiers ; `git diff` ne montre que des commentaires.
- [x] **L5F-078** Le remplacer aussi par un nom inventé dans les deux tests qui le portent. (règle dépôt public)
  Fichiers : `workspace/LeadWorkspace.nestedShortcuts.test.jsx`, `leads/ArchivedAccess.test.jsx`. Fini quand : `git grep -i` du nom ne rend plus aucun fichier ; les deux tests sont verts.

### E02. Figer le brouillon et l'enregistrement automatique de la fiche (GEL)
Aucun fichier produit modifié.
- [x] **L5F-079** Figer ce qui part : un seul PATCH, avec les seuls champs changés, 1,5 s après la dernière frappe ; rien en mode création. (S-39, S-40)
  Fichiers : `workspace/useLeadDraft.enregistrement.test.jsx` (neuf). Fini quand : test vert avec horloge simulée ; passer le délai à 0 le rend rouge.
- [x] **L5F-080** Figer le refus 400 ou 409 : un seul envoi, un seul message, la saisie reste, « Réessayer » renvoie. (S-39)
  Fichiers : `workspace/useLeadDraft.erreur400.test.jsx`. Fini quand : les cas manquants sont ajoutés au fichier existant et verts sur le code actuel.
- [x] **L5F-081** Figer le départ : changer de lead ou fermer envoie le brouillon ; un brouillon retrouvé ne part qu'après un geste. (S-39, geste protégé)
  Fichiers : `workspace/useLeadDraft.enregistrement.test.jsx` (neuf). Fini quand : test vert ; retirer l'envoi au démontage le rend rouge.
- [x] **L5F-082** Figer la question avant de quitter quand l'enregistrement a échoué, et l'avertissement si la fiche a changé ailleurs. (S-39, geste protégé)
  Fichiers : `workspace/useLeadDraft.enregistrement.test.jsx` (neuf). Fini quand : test vert sur `leaveGuard` et `checkStale`.
- [x] **L5F-083** Figer la charge de création pour tous les champs suivis, et noter en clair les trois champs qui manquent aujourd'hui. (S-39, EX-F-22)
  Fichiers : `workspace/draftCore.test.mjs`. Fini quand : test vert sur le code actuel ; le lot E19 changera cette attente, et elle seule.
- [x] **L5F-084** Figer le changement d'étape : enregistrer d'abord le brouillon, puis l'étape, puis « Annuler ». (S-39, EX-U-08)
  Fichiers : `workspace/useLeadDraft.changeStage.test.jsx`. Fini quand : les cas manquants sont ajoutés et verts ; la touche 1 à 4 a son cas, tel quel.

### E03. Figer la liste : filtre, recherche, tranches, gestes (GEL)
Chaque fichier neuf dit « Nouveau fichier car : » avec les fichiers cités ici.
- [ ] **L5F-085** Figer `filterLeads` et les tris, filtre par filtre, avec les valeurs de départ. (S-39)
  Fichiers : `src/features/crm/stages.test.mjs`. Fini quand : un cas par clé de `EMPTY_FILTERS` ; retirer une condition rend un seul cas rouge.
- [ ] **L5F-086** Figer l'arrivée des pages : ordre, fiche modifiée pendant le chargement, fiche créée pendant le chargement, échec d'une page. (S-39, EX-F-19)
  Fichiers : `src/features/crm/store/crmSliceEditionPendantFetch.test.js`. Fini quand : le comportement actuel en cas d'échec est écrit tel quel et sera changé par le lot E08 seul.
- [ ] **L5F-087** Figer l'adresse et la session : les filtres et la vue reviennent au retour, « Mes leads » actif d'office pour un Commercial. (S-39, S-40, geste protégé)
  Fichiers : `leads/LeadsPage.parcours.test.jsx` (neuf). Fini quand : test rendu de `LeadsPage` ; un filtre posé se lit dans l'adresse et revient après démontage.
- [ ] **L5F-088** Figer les gestes : ouvrir, archiver avec « Annuler », action de masse avec son bilan, vue enregistrée, recherche des archivés proposée. (S-39, geste protégé)
  Fichiers : `leads/LeadsPage.parcours.test.jsx` (neuf). Fini quand : chaque geste vérifie l'appel à l'API et le texte affiché.
- [ ] **L5F-089** Figer le tableau : colonnes, tri par en-tête, colonnes cachées, « Par étape », « Charger plus ». (S-39, S-40)
  Fichiers : `views/ListView.rendu.test.jsx` (neuf). Fini quand : test rendu ; inverser deux colonnes le rend rouge.
- [ ] **L5F-090** Figer le kanban et la carte : colonnes venues de `stages.js`, compteurs, glisser à la souris, menu, téléphone. (S-39, S-40, règle 2)
  Fichiers : `views/KanbanView.test.jsx`, `views/LeadCard.rendu.test.jsx` (neuf). Fini quand : test rendu ; un déplacement en arrière demande une confirmation.

### E04. Remplacer les tests qui lisent la source de `LeadsPage` (GEL)
13 fichiers. Lot à part, comme le demande S-41.
- [x] **L5F-091** Barre d'actions de masse, élagage de la sélection, marquer perdu, relance planifiée depuis une carte. (S-41, CRXB7)
  Fichiers : `leads/LeadsPageBulkFloat.test.mjs`, `leads/LeadsPageBulkFloatScrollbar.test.mjs`, `leads/LeadsPageSelectionPruning.test.mjs`, `leads/LeadsPageMarkPerdu.test.mjs`, `leads/LeadsPagePlanifierRelance.test.mjs`, `leads/LeadsPage.parcours.test.jsx` (créé par E03), `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.
- [x] **L5F-092** États vides et squelette. (S-41, CRXB7)
  Fichiers : `leads/LeadsPageKanbanEmptyStateWire.test.mjs`, `leads/LeadsPageVX147EmptyState.test.mjs`, `leads/LeadsPageSkeletonShell.test.mjs`, `leads/LeadsPage.etats.test.jsx` (neuf), `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.
- [x] **L5F-093** Cartes stables pendant la frappe, aucune lecture en trop. (S-41, CRXB7)
  Fichiers : `leads/LeadsPageMemoStability.test.mjs`, `leads/LeadsPageNoOverfetch.test.mjs`, `leads/LeadsPage.etats.test.jsx` (neuf), `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.
- [ ] **L5F-094** Filtres dans l'adresse, saisie express au téléphone, textes sans emoji. (S-41, CRXB7)
  Fichiers : `leads/LeadsPageUrlFilters.test.mjs`, `leads/LeadsPageExpressMobile.test.mjs`, `leads/LeadsPageVX45Emojis.test.mjs`, `leads/LeadsPage.parcours.test.jsx` (créé par E03), `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.

### E05. Remplacer les tests qui lisent la source de la barre et des fenêtres (GEL)
13 fichiers, dont un hors de `CRM_ALLOWLIST` (`LeadDevisPanelEdition.test.jsx`). `LeadDevisPanel.jsx` est touché par la PR 1752 : garder la 4e tâche pour la fin.
- [ ] **L5F-095** Habillage du board, colonnes, WhatsApp en masse, archivage annulable. (S-41, CRXB7)
  Fichiers : `leads/LeadsBoardChrome.apx3.test.mjs`, `leads/LeadsBoardColumns.apx4.test.mjs`, `leads/WIR229_bulk_whatsapp.test.mjs`, `leads/VX95ForgivenessKanbanArchive.test.mjs`, `leads/LeadsPage.parcours.test.jsx` (créé par E03), `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.
- [x] **L5F-096** Barre de filtres et sélecteur de vue. (S-41, CRXB7)
  Fichiers : `leads/FilterBar.test.mjs`, `leads/ViewSwitcherSegmented.test.mjs`, `leads/FilterBar.rendu.test.jsx` (neuf), `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.
- [x] **L5F-097** Rendez-vous, motif de perte, conversion en client, plan d'activité. (S-41, CRXB7)
  Fichiers : `leads/AppointmentBooker.test.mjs`, `leads/PerduPopover.test.mjs`, `leads/ConvertirClientDialog.test.mjs`, `leads/PlanActiviteDialog.test.mjs`, `leads/AppointmentBooker.test.jsx`, `leads/PerduPopover.test.jsx`, `leads/DialoguesLead.rendu.test.jsx` (neuf), `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.
- [x] **L5F-098** Fenêtre « Signé », panneau de devis, et la lecture de source restée dans son test d'édition. (S-41, CRXB7)
  Fichiers : `leads/SigneDialog.test.mjs`, `leads/LeadDevisPanel.wiring.test.mjs`, `leads/LeadDevisPanelEdition.test.jsx`, `leads/SigneDialogEntreprise.test.jsx`, `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.

### E06. Remplacer les tests qui lisent la source du kanban, des cartes et de la prévision (GEL)
13 fichiers. Les ordres de Reda gardés par ces tests (carte sans sélecteur d'étape, pas de barre d'activité, tout affiché au doigt) restent gardés par les remplaçants.
- [x] **L5F-099** Kanban : colonnes, repli, absence de barre d'activité, repère qui revient sur la carte après un déplacement. (S-41, CRXB7)
  Fichiers : `views/KanbanActivityBar.apx6.test.mjs`, `views/KanbanViewCollapse.test.mjs`, `views/KanbanViewColumns.test.mjs`, `views/KanbanViewFocusRestore.test.mjs`, `views/KanbanView.test.jsx`, `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.
- [x] **L5F-100** Prévision : colonnes de mois et choix du mois au clavier. (S-41, CRXB7)
  Fichiers : `views/ForecastView.test.mjs`, `views/ForecastView.test.jsx`, `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.
- [x] **L5F-101** Carte à la souris : densité, contenu, puces, menu, sélection, touche. (S-41, CRXB7)
  Fichiers : `views/LeadCardDensity.apx2.test.mjs`, `views/LeadCardReadinessChips.test.mjs`, `views/LeadCardVX24.test.mjs`, `views/LeadCardMenu.test.mjs`, `views/LeadCardSelectionActive.test.mjs`, `views/LeadCard.mry16.test.mjs`, `views/LeadCard.rendu.test.jsx` (créé par E03), `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.
- [x] **L5F-102** Carte au doigt : glisser latéral et tailles. (S-41, CRXB7)
  Fichiers : `views/LeadCardSwipeAction.test.mjs`, `views/LeadCardTouchAnatomy.apx7.test.mjs`, `views/LeadCard.rendu.test.jsx` (créé par E03), `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.

### E07. Remplacer les tests qui lisent la source du tableau (GEL)
8 fichiers. Les 4 derniers de la liste (3 dans `workspace/`, 1 dans `pages/crm/`) partent avec E35.
- [x] **L5F-103** Choix des colonnes, groupes par étape, densité, en-tête figé, plafond d'affichage. (S-41, CRXB7)
  Fichiers : `views/ListViewColumnChooser.test.mjs`, `views/ListViewGroupByStage.test.mjs`, `views/ListViewDensity.apx5.test.mjs`, `views/ListViewSticky.test.mjs`, `views/RenderCap.apx9.test.mjs`, `views/ListView.rendu.test.jsx` (créé par E03), `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.
- [x] **L5F-104** Ligne au clavier, garde d'étape, aide après un appel. (S-41, CRXB7)
  Fichiers : `views/ListViewKeyboardRow.test.mjs`, `views/ListViewStageGuard.test.mjs`, `views/ListViewCallReady.test.mjs`, `views/ListView.rendu.test.jsx` (créé par E03), `scripts/check_tests_source_regex.py`. Fini quand : remplaçant vu rouge sous sabotage du composant, puis vert ; ces fichiers quittent `CRM_ALLOWLIST` dans le même commit ; `check_tests_source_regex.py` vert.

### E08. La liste ne se réduit plus à la première page (DÉFAUT)
- [x] **L5F-105** Pendant une relecture, fusionner la première page dans la liste au lieu de la remplacer ; ne retirer un lead qu'à la fin d'une lecture complète. (EX-F-19, liste C2)
  Fichiers : `src/features/crm/store/crmSlice.js`, `src/features/crm/store/crmSliceEditionPendantFetch.test.js`. Fini quand : test rouge avant (120 leads deviennent 50 à l'arrivée de la page 1), vert après (120 puis 120).
- [x] **L5F-106** Garder toute la liste quand une page échoue en route. (EX-F-19, EX-U-14)
  Fichiers : `src/features/crm/store/crmSlice.js`, `src/features/crm/store/crmSliceEditionPendantFetch.test.js`. Fini quand : test : page 3 en erreur 502, la liste garde ses 120 leads et l'erreur est notée ; un changement du filtre « archivés » repart bien d'une liste neuve.

### E09. Une panne de la liste se dit en clair et ne vide rien (DÉFAUT)
- [x] **L5F-107** Ne plus afficher le code HTML du serveur : garder le code d'erreur dans l'état et écrire une phrase. (EX-U-14, écrans 1.1)
  Fichiers : `src/features/crm/store/crmSlice.js`, `leads/LeadsPage.jsx`, `leads/LeadsPage.etats.test.jsx` (créé par E04). Fini quand : test rouge avant avec un corps `<html>…502…`, vert après : aucun « < » à l'écran, « Réessayer » présent.
- [x] **L5F-108** Garder la recherche, le sélecteur de vue et « Nouveau lead » quand la première lecture échoue. (EX-U-14, écrans 1.8)
  Fichiers : `leads/LeadsPage.jsx`, `leads/LeadsPage.etats.test.jsx` (créé par E04). Fini quand : test : erreur sans aucun lead, la barre du haut est là ; un refus de droit (403) garde son message propre.
- [x] **L5F-109** Dire qu'un lien `?lead=` ne mène à rien (supprimé, sans droit, panne) au lieu de se taire. (EX-U-14, liste lien muet)
  Fichiers : `leads/useDeepLinkedLead.js`, `leads/LeadsPage.jsx`. Fini quand : test : 404, 403 et 502 donnent trois phrases différentes ; la liste reste.
- [x] **L5F-110** Dire quand une vue enregistrée n'a pas pu être lue ou écrite. (EX-U-14, EX-F-15)
  Fichiers : `leads/LeadsPage.jsx`, `leads/LeadViewPicker.jsx`. Fini quand : test : l'écriture en échec affiche un message et la vue n'apparaît pas comme enregistrée. Le hook `useAccountViews.js` (propriétaire deploy) n'est pas modifié : il rend déjà `false`.

### E10. Un geste ne relit plus toute la liste (DÉFAUT)
- [ ] **L5F-111** Après une action de masse, son annulation ou une relance, remplacer seulement les leads touchés. (EX-U-13, liste C6)
  Fichiers : `leads/LeadsPage.jsx`, `src/features/crm/store/crmSlice.js`. Fini quand : test rouge avant, vert après : 0 appel à `GET /crm/leads/` après chacun de ces gestes ; sélection gardée quand le geste échoue ; ERP d'essai : 0 page de liste demandée après un changement d'étape, position de défilement identique.
- [x] **L5F-112** Après « Signé », la saisie express, une fusion et la relecture de la fiche, relire le seul lead concerné. (EX-U-13)
  Fichiers : `leads/LeadsPage.jsx`, `leads/LeadsPage.parcours.test.jsx` (créé par E03). Fini quand : même test sur les quatre gestes ; une fusion retire la fiche absorbée sans relecture.

### E11. Les chiffres des vues graphique et prévision sont justes (DÉFAUT)
- [x] **L5F-113** Compter la conversion sur les leads réellement passés par chaque étape ; Froid n'est pas la suite de Signé. (EX-F-21, liste C3, règle 2)
  Fichiers : `views/ChartsView.jsx`, `views/ChartsView.test.jsx`. Fini quand : test rouge avant (50 %), vert après : 5 NEW, 3 SIGNED, 2 COLD donnent 30 %.
- [x] **L5F-114** Garder le jour quand on glisse un lead vers un autre mois de la prévision. (liste prévision)
  Fichiers : `views/ForecastView.jsx`, `views/ForecastView.test.jsx`. Fini quand : test rouge avant (le 17 devient le 1er), vert après : le 17 mars déplacé en avril devient le 17 avril ; le 31 devient le 30.
- [ ] **L5F-115** Lire le même montant de devis partout : le total montré au client, jamais celui d'un devis refusé ou remplacé. (EX-F-05, liste montant)
  Fichiers : `src/features/crm/stages.js`, `src/features/crm/stages.test.mjs`. Fini quand : vérifier d'abord sur un devis à deux options de l'ERP d'essai ; si l'écart existe, test rouge puis vert ; sinon, le cas est écrit dans le test et la tâche se ferme sans code.

### E12. La recherche de la liste trouve toutes les écritures (DÉFAUT)
Partie écran seulement. La recherche pendant le chargement attend S19 et se branche dans E50.
- [x] **L5F-116** Ignorer accents et majuscules, et trouver « Prénom Nom » comme « Nom Prénom ». (EX-F-13, liste C5)
  Fichiers : `src/features/crm/stages.js`, `src/features/crm/stages.test.mjs`. Fini quand : test rouge avant, vert après sur « kenitra », les deux ordres du nom et un nom composé.
- [x] **L5F-117** Trouver un numéro tapé en partie, avec espaces, 0, +212 ou 00212, dans le téléphone et le WhatsApp. (EX-F-13, liste C5)
  Fichiers : `src/features/crm/stages.js`, `src/features/crm/stages.test.mjs`. Fini quand : test rouge avant, vert après sur « 06000 », 9 chiffres, « +212 6… » et un numéro WhatsApp seul.
- [x] **L5F-118** Préparer une fois par lead le texte cherché au lieu de le refaire à chaque frappe. (EX-U-18)
  Fichiers : `src/features/crm/stages.js`, `leads/LeadsPage.jsx`. Fini quand : filtrer 1 530 leads d'essai prend 50 ms au plus dans le test de mesure (notre choix) ; les cas de E03 restent verts.

### E13. Le clavier marche dans le kanban, la prévision et le plein écran (DÉFAUT)
Reda a fait supprimer le sélecteur d'étape posé sur chaque carte (ordre du 02/08/2026, gardé par `KanbanView.test.jsx`). Le 27/12/2026 il a accepté « Déplacer vers… » dans le menu « ⋯ », avec « Annuler » : ce n'est pas le retour du sélecteur, et le test qui l'interdit reste vert. La PR porte une ligne pour la commerciale.
- [x] **L5F-119** Limiter le glisser au clavier à la carte elle-même : Entrée ouvre la fiche, l'espace s'écrit dans le motif de perte. (EX-U-16, liste C1)
  Fichiers : `views/KanbanView.jsx`, `views/ForecastView.jsx`, `views/KanbanView.test.jsx`, `views/ForecastView.test.jsx`. Fini quand : test rouge avant (Entrée sur le nom et espace dans le motif sont avalés), vert après dans les deux vues.
- [x] **L5F-120** Échap ferme d'abord la fenêtre ouverte, puis seulement le plein écran. (liste C7)
  Fichiers : `leads/LeadsPage.jsx`, `leads/LeadsPage.parcours.test.jsx` (créé par E03). Fini quand : test : fiche ouverte en plein écran, Échap ferme la fiche et le plein écran reste ; un second Échap le quitte.
- [ ] **L5F-121** Ajouter « Déplacer vers… » au menu « ⋯ » de la carte, avec les étapes de `stages.js`, celle d'aujourd'hui marquée « en cours ». Décidé par Reda le 27/12/2026. (EX-U-16, règle 2, CHOIX « Où vit chaque geste »)
  Fichiers : `views/LeadCard.jsx`, `views/KanbanView.jsx`, `views/KanbanView.test.jsx`. Fini quand : au clavier et au doigt : menu, étape, puis « Annuler » qui ramène la carte, après CHAQUE déplacement ; reculer d'étape demande confirmation ; « Signé… » et « Froid… » ouvrent leur fenêtre, jamais un changement direct.

### E14. Aucune action sur un lead qu'on ne voit pas (DÉFAUT)
- [x] **L5F-122** « Tout sélectionner » ne coche plus les lignes des groupes repliés. (EX-U-24, liste C4)
  Fichiers : `views/ListView.jsx`, `views/ListView.rendu.test.jsx` (créé par E03). Fini quand : test rouge avant (10 lignes cochées dont 6 repliées), vert après (4).
- [x] **L5F-123** Dire combien de leads sélectionnés ne sont pas affichés. (EX-U-24)
  Fichiers : `leads/BulkActionBar.jsx`, `leads/LeadsPage.jsx`. Fini quand : test : « 312 sélectionnés, dont 262 non affichés » quand la sélection vient de plusieurs pages ; rien de plus quand tout est visible.

### E15. La liste garde sa place (DÉFAUT)
- [x] **L5F-124** Ne plus revenir à 200 lignes quand un lead change : seuls le tri, le filtre et le groupe remettent le plafond. (EX-U-15, liste C8)
  Fichiers : `views/ListView.jsx`, `views/ListView.rendu.test.jsx` (créé par E03). Fini quand : test rouge avant (400 lignes redeviennent 200 après un changement d'étape), vert après.
- [ ] **L5F-125** Au retour d'une fiche en pleine page, retrouver la ligne de départ, visible et repérée, avec le même tri de colonne. (EX-U-15)
  Fichiers : `leads/LeadsPage.jsx`, `views/ListView.jsx`. Fini quand : sur l'ERP d'essai : ouvrir le 40e lead, revenir ; la ligne est à l'écran avec un repère de 2 s ; recherche, vue et tri identiques.

### E16. Un total est exact ou n'est pas affiché (DÉFAUT)
- [ ] **L5F-126** Lire les totaux de la barre et des colonnes dans `leads/compteurs/`, pas dans les leads déjà arrivés. (EX-F-20, écrans 1.1)
  Fichiers : `src/api/crmApi.js`, `leads/PipelineTotal.jsx`, `views/KanbanView.jsx`, `leads/LeadsPage.jsx`. Fini quand : test : 50 leads arrivés sur 1 530, l'écran dit 1 530 ; si les compteurs manquent, aucun nombre n'est montré.
- [ ] **L5F-127** Ne pas montrer les sommes en MAD ni « 0 » ni « Déposer un lead ici » avant la fin de la lecture. (EX-F-20)
  Fichiers : `views/KanbanView.jsx`, `leads/PipelineTotal.jsx`. Fini quand : test : pendant le chargement, aucune somme et aucune colonne « 0 » ; ils apparaissent une fois et ne bougent plus.
- [ ] **L5F-128** Ne jamais dire « Aucun lead ne correspond » avant la fin de la lecture. (EX-F-20, EX-U-18, liste états vides)
  Fichiers : `leads/ArchivedSearchHint.jsx`, `views/EtatVideVueLeads.jsx`, `leads/LeadsPage.jsx`. Fini quand : test : « Recherche… » tant que la lecture n'est pas finie ; sur l'ERP d'essai, 20 captures en 10 s ne montrent aucun nombre qui change ; une société sans aucun lead voit « Aucun lead encore », pas « aucun lead ne correspond ».

### E17. Le bouton Retour du téléphone ferme d'abord ce qui est ouvert (DÉFAUT)
`?onglet=` et `?new=1` sont retirés de l'adresse par le routeur : ne pas les remettre.
- [ ] **L5F-129** Ouvrir une fiche depuis la liste ajoute une étape à l'historique ; Retour la ferme et rend la liste à la même place. (EX-U-21)
  Fichiers : `leads/LeadsPage.jsx`, `leads/LeadsPage.parcours.test.jsx` (créé par E03). Fini quand : test rouge avant (Retour quitte la liste), vert après ; à 390 × 844 : même ligne à l'écran au retour.
- [ ] **L5F-130** Même règle pour les filtres, le menu « … », la saisie express et le panneau de doublons. (EX-U-21)
  Fichiers : `leads/LeadsPage.jsx`, `leads/FilterBar.jsx`. Fini quand : à 390 × 844 : chacun se ferme par Retour sans quitter la page ; fermer par la croix ne laisse pas d'étape fantôme.
- [x] **L5F-131** Retour garde la question « Abandonner les modifications ? ». (EX-U-21, geste protégé)
  Fichiers : `leads/LeadsPage.jsx`. Fini quand : test : un champ en erreur, Retour pose la question ; « Rester » laisse la fiche et l'historique intacts.

### E18. Les canaux viennent des Paramètres partout (DÉFAUT)
- [x] **L5F-132** Proposer dans l'action de masse les canaux réels de la société au lieu de la liste écrite en dur. (liste C9)
  Fichiers : `leads/BulkActionBar.jsx`, `src/features/crm/useCanaux.js`. Fini quand : test rouge avant (un canal ajouté aux Paramètres manque), vert après ; un canal archivé n'est plus proposé.
- [x] **L5F-133** Afficher et trier le nom réel du canal dans le tableau et sur la carte. (liste C9)
  Fichiers : `views/ListView.jsx`, `views/LeadCard.jsx`. Fini quand : test : un canal créé par la société s'affiche avec son nom, plus un tiret.

### E19. Tout ce qui est saisi à la création est enregistré (DÉFAUT)
Correction du moteur, pas un déplacement. `draftCore.js` et `useLeadDraft.js` ne sont pas dans la PR 1752.
- [x] **L5F-134** Envoyer « Ne plus contacter », le lien Maps et la ville de rattachement avec la création. (EX-F-22, fiche C1)
  Fichiers : `workspace/draftCore.js`, `workspace/useLeadDraft.js`, `workspace/draftCore.test.mjs`. Fini quand : test rouge avant (les trois manquent), vert après ; sur l'ERP d'essai : créer, recharger, relire les trois à l'identique.
- [x] **L5F-135** Ajouter un test qui compare les champs saisis par les sections à la charge de création. (EX-F-22)
  Fichiers : `workspace/LeadWorkspaceCreate.test.jsx`. Fini quand : ajouter un champ à une section sans l'envoyer rend le test rouge et le nomme.

### E20. Un champ faux n'empêche plus d'enregistrer les autres (DÉFAUT)
Correction du moteur, pas un déplacement. Ne pas mêler à E21 ni à E22.
- [ ] **L5F-136** Écrire la liste des champs qui partent ensemble (perdu et motif, « été différent » et facture d'été, position et son effacement, heures d'ouverture). (EX-U-04)
  Fichiers : `workspace/draftCore.js`, `workspace/draftCore.test.mjs`. Fini quand : la liste est une constante commentée ; chaque groupe a son test ; elle est relue contre les règles de `LeadSerializer.validate`.
- [ ] **L5F-137** Après un refus, mettre de côté les champs nommés par le serveur et renvoyer aussitôt les autres. (EX-U-04)
  Fichiers : `workspace/useLeadDraft.js`, `workspace/draftCore.js`, `workspace/useLeadDraft.erreur400.test.jsx`. Fini quand : test rouge avant (e-mail faux, facture et note : rien n'est gardé), vert après : 1 refus, puis 1 envoi réussi avec facture et note ; seul l'e-mail reste en erreur ; ERP d'essai, lead n° 2312 : après rechargement, facture 1234 et note sont là, l'e-mail faux non.

### E21. Le message d'erreur dit juste (DÉFAUT)
Cause trouvée en lisant : `messageChampErreur` écarte `detail` et `non_field_errors`, mais pas `error` ajouté par `core/exceptions.py`.
- [ ] **L5F-138** Ne plus compter l'enveloppe technique `error` du serveur comme un champ : « (+ 1 autre) » disparaît quand un seul champ est faux. (EX-U-05, écrans 3.3)
  Fichiers : `workspace/useLeadDraft.js`, `workspace/useLeadDraft.erreur400.test.jsx`. Fini quand : test rouge avant avec la vraie forme de réponse `{email: […], error: {…}}`, vert après ; deux champs faux donnent « (+ 1 autre) ».
- [ ] **L5F-139** Dire « Nom requis » sur une fiche existante, comme à la création. (EX-U-05)
  Fichiers : `workspace/useLeadDraft.js`, `workspace/useLeadDraft.erreur400.test.jsx`. Fini quand : test : nom vidé, le message est « Nom requis » sous le champ ; « Ce champ ne peut être nul » n'apparaît plus.

### E22. Une panne ne lance plus une rafale de requêtes (DÉFAUT)
- [ ] **L5F-140** Espacer les nouveaux essais après une panne (2, 5, 15, 30 puis 60 s) au lieu d'un essai toutes les 1,5 s. (EX-U-07, fiche C2)
  Fichiers : `workspace/useLeadDraft.js`, `workspace/draftCore.js`, `workspace/useLeadDraft.enregistrement.test.jsx` (créé par E02). Fini quand : test rouge avant (plus de 30 requêtes en 60 s simulées), vert après (5 au plus) ; un seul message affiché ; au navigateur, réseau coupé puis rendu : le texte est présent, « ✓ Enregistré » revient seul, fermer pendant la panne pose toujours la question.
- [ ] **L5F-141** Repartir tout de suite quand le réseau revient, et ne pas réessayer un refus de droit (403). (EX-U-07)
  Fichiers : `workspace/useLeadDraft.js`, `workspace/useLeadDraft.enregistrement.test.jsx` (créé par E02). Fini quand : test : l'événement `online` envoie une fois ; un 403 donne 1 requête et un message qui parle du droit.

### E23. La fiche n'est demandée qu'une fois (DÉFAUT)
La PR 1752 ne touche ni `LeadDetailPage.jsx` ni `useLeadDraft.js`. Le reste du temps d'ouverture dépend de la coque de l'ERP (propriétaire deploy).
- [ ] **L5F-142** Passer la fiche lue par la page au moteur au lieu de la redemander à l'ouverture par adresse. (EX-U-11, écrans 2.1)
  Fichiers : `leads/LeadDetailPage.jsx`, `workspace/useLeadDraft.js`, `leads/LeadDetailPage.test.jsx`. Fini quand : test rouge avant (2 lectures de `/crm/leads/<id>/`), vert après (1) ; depuis la liste, la relecture complète reste.
- [ ] **L5F-143** Mesurer l'ouverture par adresse avant et après, trois fois chacune, sur les trois leads. (EX-U-11)
  Fichiers : `leads/LeadDetailPage.jsx`. Fini quand : tableau dans la PR ; objectif 3 s au plus pour le haut de fiche et la note ; s'il n'est pas atteint, la requête la plus lente est nommée et devient une tâche.

### E24. Ranger `LeadsPage` en hooks par usage (RANGEMENT)
- [ ] **L5F-144** Sortir filtres, adresse, session et vues enregistrées dans `useFiltresLeads.js` (neuf). (CRXB7, S-31, S-33, S-36)
  Fichiers : `leads/LeadsPage.jsx`, `leads/useFiltresLeads.js` (neuf). Fini quand : contrôle R ; tests E03 et E04 verts sans modification.
- [ ] **L5F-145** Sortir la sélection et les actions de masse dans `useActionsMasse.js` (neuf). (CRXB7, S-31, S-35)
  Fichiers : `leads/LeadsPage.jsx`, `leads/useActionsMasse.js` (neuf). Fini quand : contrôle R ; `bulk.test.mjs` et `ux-bulk-edit-undo.spec.js` verts.
- [ ] **L5F-146** Sortir les gestes sur un lead (étape, perdu, responsable, relance) dans `useGestesLead.js` (neuf). (CRXB7, S-31)
  Fichiers : `leads/LeadsPage.jsx`, `leads/useGestesLead.js` (neuf). Fini quand : contrôle R ; les cartes ne se redessinent pas plus qu'avant (`KanbanViewMemoStability.test.jsx`).
- [ ] **L5F-147** Sortir la barre du haut et les bandeaux d'état dans deux composants. (CRXB7, S-32, S-34, S-53)
  Fichiers : `leads/LeadsPage.jsx`, `leads/BarreLeads.jsx` (neuf), `leads/BandeauxEtatLeads.jsx` (neuf). Fini quand : contrôle R ; `LeadsPage.jsx` sous 600 lignes ; chemin et export par défaut inchangés.

### E25. Ranger le tableau autour d'un registre de colonnes (RANGEMENT)
- [ ] **L5F-148** Décrire chaque colonne une fois (nom, largeur, tri, cellule) dans `colonnesLeads.js` (neuf). (CRXB7, S-32)
  Fichiers : `views/ListView.jsx`, `views/colonnesLeads.js` (neuf). Fini quand : contrôle R ; ajouter une colonne ne touche qu'un fichier ; `useColumnPrefs('leads.columns')` relit les anciens choix.
- [ ] **L5F-149** Sortir la ligne et ses cellules dans `LigneLead.jsx` (neuf). (CRXB7, S-34, S-35)
  Fichiers : `views/ListView.jsx`, `views/LigneLead.jsx` (neuf). Fini quand : contrôle R ; `tr.lv-row`, `.ie-cell` et `[data-lead-id]` inchangés ; `leads.spec.js` et `leads-density.spec.js` verts.
- [ ] **L5F-150** Sortir les gestes annulables du tableau dans `useGestesTableau.js` (neuf). (CRXB7, S-31, S-53)
  Fichiers : `views/ListView.jsx`, `views/useGestesTableau.js` (neuf). Fini quand : contrôle R ; `ListView.confirmMaison.test.jsx` vert ; `ListView.jsx` sous 450 lignes.

### E26. Ranger la carte et le kanban (RANGEMENT)
- [x] **L5F-151** Sortir les règles de la carte (signal, prochaine action, retard, ancienneté) dans `carteLead.js` (neuf). (S-31, S-32)
  Fichiers : `views/LeadCard.jsx`, `views/carteLead.js` (neuf). Fini quand : contrôle R ; un test pur par règle ; aucun texte de carte changé.
- [ ] **L5F-152** Séparer la carte à la souris et la carte au doigt en deux composants. (S-31, S-34, S-53)
  Fichiers : `views/LeadCard.jsx`, `views/LeadCardSouris.jsx` (neuf), `views/LeadCardDoigt.jsx` (neuf). Fini quand : contrôle R ; `article.kb-card` et `.kb-card-name` inchangés ; `leads-board.spec.js` et `mobile.spec.js` verts.
- [ ] **L5F-153** Sortir le déplacement du kanban dans `useDeplacementKanban.js` (neuf). (S-31, S-36)
  Fichiers : `views/KanbanView.jsx`, `views/useDeplacementKanban.js` (neuf). Fini quand : contrôle R ; mêmes confirmations (recul, sortie de Signé, raison de Froid).

### E27. Nettoyer les doublons et le code mort de la liste (NETTOYAGE)
Chaque unification change peut-être un cas rare : c'est pour cela qu'elle n'est pas dans un rangement.
- [ ] **L5F-154** Écrire une seule fois « relance en retard » (quatre versions) et « aujourd'hui » (deux versions). (S-38, liste f)
  Fichiers : `src/features/crm/stages.js`, `views/ListView.jsx`, `views/LeadCard.jsx`, `views/CalendarView.jsx`, `leads/SigneDialog.jsx`. Fini quand : un test écrit les cas où les quatre versions différaient (perdu, fuseau) et la règle gardée ; `grep` ne trouve plus qu'une fonction.
- [ ] **L5F-155** Écrire une seule fois le nom d'un lead (cinq versions, deux ordres). (S-38, liste f)
  Fichiers : `leads/nomLeadModale.js`, `views/ListView.jsx`, `views/LeadCard.jsx`, `views/CalendarView.jsx`, `views/CarteView.jsx`. Fini quand : un seul ordre partout, écrit dans la PR ; test sur nom seul, prénom seul, société seule.
- [ ] **L5F-156** Retirer la propriété `onArchive` de la carte, jamais donnée, et les commentaires qui parlent de `StageMover`. (liste f)
  Fichiers : `views/LeadCard.jsx`, `views/KanbanView.jsx`, `views/ForecastView.jsx`, `leads/signeIntercept.js`, `src/features/crm/stages.js`, `leads/LeadsPage.jsx`. Fini quand : `grep -rn "StageMover"` ne rend, dans le CRM, que le test qui garde son absence.
- [ ] **L5F-157** Retirer `checkDevisAuto` de l'API de l'écran, sans toucher à la route du serveur. (api §6)
  Fichiers : `src/api/crmApi.js`. Fini quand : `grep -rn "checkDevisAuto" frontend/src` ne rend rien ; `npm run build` vert.

### E28. Les premiers leads arrivent vite (DÉFAUT)
La PR 1752 ne touche aucun de ces fichiers.
- [ ] **L5F-158** Relever les requêtes faites avant la première ligne (240 aujourd'hui) et classer : liste, coque de l'ERP, doublées. (EX-U-12, écrans 1.1)
  Fichiers : `leads/LeadsPage.jsx`. Fini quand : tableau dans la PR, trois passages par rôle, même instrument que `ecrans-reels.md`.
- [ ] **L5F-159** Afficher la première page seule, puis lire le reste après, sans bloquer. (EX-U-12)
  Fichiers : `src/features/crm/store/crmSlice.js`, `leads/LeadsPage.jsx`. Fini quand : ERP d'essai : première ligne en 3 s au plus et 20 requêtes au plus avant elle (notre choix) ; sinon l'écart et sa cause sont écrits.
- [ ] **L5F-160** Repousser après la première ligne les doublons, le délai de contact, les modèles de message et les responsables. (EX-U-12)
  Fichiers : `leads/LeadsPage.jsx`, `leads/CrmInsightsPanel.jsx`. Fini quand : test : aucun de ces quatre appels ne part avant la première page.
- [ ] **L5F-161** Supprimer les lectures de la coque faites deux fois à l'ouverture (résumé d'attention, identité). (EX-U-12)
  Fichiers : `src/api/axios.js`, `src/router/prefetchMap.js`. Fini quand : relevé réseau : une seule fois chacune ; si la cause est hors du CRM, la tâche part chez le propriétaire deploy avec la preuve.

### E58. Le fichier de jetons du CRM, seul (RANGEMENT, sans effet visible ; à lancer tout de suite, demandé par le suivi le 27/12)
Sorti de L5F-162 pour que la coque du suivi (SE30) ne l'attende pas. Fusionne dans `main` : aucune règle ne s'applique tant qu'aucun écran ne porte la classe.
- [x] **L5F-271** Créer `src/styles/lead/NN-jetons-crm.css` à partir de `docs/audits/l5-crm-commun/jetons-maquette.css` : toutes les variables posées sur la classe `.crm-jetons`, rien sur `:root`, aucune autre règle ; l'importer dans `src/index.css` à sa place (NN libre, avant `20-leadspage.css`, ordre strictement croissant). (EX-B-01, accord suivi)
  Fichiers : `src/styles/lead/NN-jetons-crm.css` (neuf), `src/index.css`, `src/styles/lead/jetons-crm.test.mjs` (neuf). Nouveau fichier car : aucun test ne compare des jetons de code à un fichier de docs. Fini quand : le test lit les deux fichiers et compare chaque variable, nom et valeur (rouge si une valeur diverge : sortie collée) ; `node --test src/styles/structure.test.mjs` vert ; `grep -c ':root' ` du fichier neuf : 0 ; `npm run build` vert ; aucune capture d'écran ne change (aucun élément ne porte encore `.crm-jetons`) ; la session « suivi » reçoit le nom de la classe et le numéro de PR.

### E29. Barre de vues et bandeau des fiches masquées (ÉCRAN, écran visible)
Premier lot de la branche `l5-crm-fiche/ecran-liste`. Deux agents au moins : 7 tâches.
- [x] **L5F-162** Brancher les styles de la liste sur le fichier de jetons du CRM créé par L5F-271 (lot E58) : poser la classe `.crm-jetons` sur la racine de la liste. Maquette approuvée le 27/12/2026. (EX-B-01, EX-B-02, EX-B-10, `beaute-2` gestes 6 et 11) Relecture du 29/12 après la PR 1813 (`taches-prouvees-pr1813.md`) : un AUTRE écran bouge, l'étoile de la vue par défaut change de couleur dans la liste des Clients (`30-board-lb.css:1082`, `ClientList.jsx:455`), et quatre ombres restent écrites sur place.
  Fichiers : `src/styles/lead/NN-jetons-crm.css` (neuf ; NN libre et placé avant `20-leadspage.css` dans l'ordre des imports, exigé par `src/styles/structure.test.mjs` ; UN seul fichier de jetons CRM dans le code, écrit ici, importé aussi par les écrans du suivi), `src/index.css`, `styles/20-leadspage.css`, `styles/23-kanban.css`, `styles/24-liste.css`, `styles/30-board-lb.css`. Fini quand : un test compare chaque valeur au fichier commun ; variables posées sur une classe du CRM, rien sur `:root`, aucun autre écran ne bouge ; tailles 12, 13, 14, 16, 18, 20 et 24 px, graisses 400 et 600 (700 dans les ronds seulement) ; aucune couleur ni ombre écrite sur place dans ces quatre feuilles (`grep '#'`) ; la session « suivi » est prévenue du nom du fichier, qu'elle lit aussi.
- [ ] **L5F-163** Remplacer les deux systèmes de vues par une seule rangée : À traiter, En retard, Aujourd'hui, Rien de prévu, Plus tard, Mes leads, puis « Autres listes » (Sans responsable, Tous les leads, Signés, Froid, Archivés, Mes vues enregistrées). (EX-F-15, EX-U-19, CHOIX 14) PARTIELLE après la PR 1817 : contrôle E, quatre places à dire.
  Fichiers : `leads/BarreLeads.jsx` (créé par E24), `leads/LeadViewPicker.jsx`, `leads/QuickFilterChips.jsx`. Fini quand : chaque vue porte son nombre exact et le garde quand une autre est active ; En retard + Aujourd'hui + Rien de prévu + Plus tard = À traiter (test) ; les vues enregistrées d'avant sont toutes là ; « Rappels », « Chauds », « Touche due » et « ≥ 7 tentatives » ont une place dite dans la PR ; contrôle E.
- [ ] **L5F-164** Ouvrir la liste sur « À traiter » (sans Froid, sans archivés, sans Signé), triée « La plus urgente d'abord » : retards, aujourd'hui, rien de prévu, plus tard. Décidé par Reda le 27/12/2026 ; remplace sa demande du 01/09 (« le dernier lead en haut »), qui reste un tri à un clic. (EX-F-14, EX-F-18) PARTIELLE après la PR 1817 : places des tris et deux tests changés à dire dans une PR.
  Fichiers : `leads/useFiltresLeads.js` (créé par E24), `leads/urlFilters.js`, `leads/FilterBar.jsx`, `views/ListView.jsx`, `src/features/crm/stages.js`, `src/features/crm/stages.test.mjs`. Fini quand : première ouverture d'un compte neuf : « À traiter », la plus urgente d'abord ; le menu « Tri », au pied de la liste, propose La plus urgente d'abord, Le plus récent d'abord (absent de la maquette, à ajouter), Dernier contact, Facture d'hiver, Nom ; les tris d'aujourd'hui (ancien, priorité, score) gardent une place dite dans la PR ; un tri déjà enregistré n'est pas écrasé ; les deux tests qui figent l'ancien défaut changent dans cette PR, nommés.
- [ ] **L5F-165** Dire au pied de la liste « N fiches masquées : Froid, Archivées, Signé », avec « Tout montrer ». Au téléphone : à côté du titre « En retard ». (EX-F-16, CHOIX « Où vit chaque geste ») PARTIELLE après la PR 1817 : contrôle E, et nombre absent 20 à 24 s par `?view=`.
  Fichiers : `leads/BarreLeads.jsx` (créé par E24), `views/ListView.jsx`, `views/KanbanView.jsx`, `leads/ArchivedSearchHint.jsx`. Fini quand : N = total de S06 moins les leads de la vue, en tableau, par étape et à 390 px ; il ne cite que ce qui est vraiment masqué ; 1 clic montre tout, 1 clic revient ; contrôle E.
- [x] **L5F-166** Ranger cinq filtres sous un seul bouton « Filtres » au bout des vues : étape, responsable (dont « Sans responsable »), canal, type, ville. Au téléphone, le même bouton porte aussi Rien de prévu, Plus tard, Mes leads et Autres listes. (EX-F-17, CHOIX « Où vit chaque geste »)
  Fichiers : `leads/FilterBar.jsx`, `leads/leadFacets.js`, `src/features/crm/stages.js`. Fini quand : le bouton dit combien de filtres sont actifs et chacun se retire en 1 clic ; les autres filtres d'aujourd'hui restent sous « Plus de filtres » dans le même panneau ; la ville se cherche sans accent ; Échap ferme.
- [ ] **L5F-167** Tenir sur une seule barre au-dessus de la liste : recherche de 420 px dans le bandeau, vues « Liste » et « Par étape », et « Autres vues » (Calendrier, Carte, Graphiques, Prévision). Tri et Colonnes descendent au pied. (EX-B-09, EX-U-19, CHOIX version 4) RESTE OUVERTE après la PR 1817 (267 px mesurés pour 225) : la maquette n'a pas l'en-tête de l'ERP de 53 px ; « Fini quand » amendé proposé dans `preuves-crm-fiche/taches-prouvees-pr1817-final.md`, à faire accepter par Reda.
  Fichiers : `leads/BarreLeads.jsx` (créé par E24), `leads/ViewSwitcher.jsx`, `styles/20-leadspage.css`. Fini quand : première ligne ou carte à 225 px au plus à 1440 × 900 (222 dans la maquette) et à 1366 × 768 (214) ; texte d'aide non coupé ; vue active marquée ; « Colonnes » absent en vue par étape ; bascule en 0,75 s au plus.
- [ ] **L5F-168** Mettre Saisie express, Importer, Exporter et Chercher les doublons dans le « ⋯ » du bandeau, et garder « Plein écran » à une place qui ne recouvre rien (non dessiné : proposer « Autres vues »). (EX-U-19, écrans 1.3)
  Fichiers : `leads/BarreLeads.jsx` (créé par E24), `leads/LeadsPage.jsx`. Fini quand : les cinq gestes marchent à la souris, au clavier et au doigt ; le nombre de doublons a son mot ; « Plein écran » ne couvre plus « Colonnes » ni « Aujourd'hui ».

### E51. Les signes communs de la maquette (ÉCRAN, écran visible)
Petits composants purs, chacun avec son test, posés d'abord ici puis relus par la fiche (E53) : `src/features/crm/signes/` (neuf). La session « suivi » dessine les mêmes : lui donner les noms.
- [ ] **L5F-249** Dessiner la pastille de retard en jours ouvrés, « 7 j » : pâle de 1 à 4, soutenue dès 5. Dans le tableau, de 1 à 4, le chiffre seul, sans fond. Seuil de 5 jours posé par la session « suivi » : ATTEND REDA, valeur 5 en attendant. (EX-F-18, EX-B-10, `beaute-2` geste 1)
  Fichiers : `src/features/crm/signes/PastilleRetard.jsx` (neuf), `src/features/crm/signes/signes.test.jsx` (neuf), `styles/24-liste.css`. Fini quand : tests à 0 (rien), 1, 4, 5 et 12 ; le nombre est celui du serveur (L5F-248), jamais calculé à l'écran ; le seuil est écrit à un seul endroit ; au survol et au lecteur d'écran : « En retard de 7 jours ouvrés » ; contrôle E, pastille posée à côté de la maquette.
- [x] **L5F-250** Dessiner le rond de la maquette : fond pâle, initiales, couleur stable par personne, qui ne veut rien dire. L'ERP a déjà deux `Avatar` partagés avec d'autres écrans : reprendre leur fonction `initials`, ne pas changer leurs couleurs. (EX-B-10, `beaute-2` geste 4)
  Fichiers : `src/features/crm/signes/RondPersonne.jsx` (neuf), `src/features/crm/signes/signes.test.jsx`, `src/ui/Avatar.jsx` (lu, inchangé). Fini quand : test : le même nom rend la même paire de couleurs, six paires au plus, aucune n'est le rouge du retard ni le vert de « gagné » ; initiales lisibles à 4,5 pour 1 ; le nom est toujours écrit à côté ou au survol ; `src/components/Avatar.jsx` et `src/ui/Avatar.jsx` inchangés.
- [ ] **L5F-251** Montrer le responsable : « moi » en bleu nuit et lettres or, les autres en pâle. En 1366 de large, le rond seul. (EX-F-02, `beaute-2` geste 12)
  Fichiers : `src/features/crm/signes/RondPersonne.jsx`, `views/colonnesLeads.js` (créé par E25), `views/carteLead.js` (créé par E26). Fini quand : test avec deux comptes : le même lead est « moi » pour l'un, pâle pour l'autre ; « moi » vient de l'identité connectée, aucun prénom en dur ; un lead sans responsable le dit en toutes lettres ; contrôle E aux trois formats.
- [ ] **L5F-252** Dessiner l'étape dans la liste : cinq petits traits remplis jusqu'à l'étape, puis son nom. Froid à part, en pointillé. (EX-B-05, règle 2, `beaute-2` geste 8)
  Fichiers : `src/features/crm/signes/TraitsEtape.jsx` (neuf), `src/features/crm/signes/signes.test.jsx`, `views/colonnesLeads.js` (créé par E25). Fini quand : un test par étape de `stages.js`, aucune clé écrite en dur ; le nom de l'étape est toujours écrit ; les traits sont muets pour le lecteur d'écran ; contrôle E.
- [ ] **L5F-253** Montrer « Annuler » dans un message flottant bleu nuit : « Passée de Nouveau à Contacté » et le bouton, au bas de l'écran ; au téléphone, au-dessus de la barre du pouce. (EX-U-08, CHOIX « Annuler un changement d'étape »)
  Fichiers : `src/lib/toast.js` (fonction `toastWithUndo`, gardée), `src/styles/crm-jetons.css`, `leads/useGestesLead.js` (créé par E24). Fini quand : liste, vue par étape et fiche utilisent la même fonction ; le délai d'aujourd'hui (10 s sur la fiche) ne baisse pas ; annoncé au lecteur d'écran, atteint au clavier ; à 390 × 844 il ne cache ni la barre ni un champ ; les autres écrans gardent leur message ; contrôle E.

### E30. Le tableau tient dans l'écran (ÉCRAN, écran visible)
- [ ] **L5F-169** Montrer neuf colonnes : case, Nom, Ville, Étape, Prochaine action, Téléphone, Suivi par, « Hiver, MAD » (facture d'hiver, nom complet au survol) et Dernier contact ; les autres restent au choix. (EX-U-17, écrans 1.5, CHOIX 15)
  Fichiers : `views/colonnesLeads.js` (créé par E25), `views/ListView.jsx`, `styles/24-liste.css`. Fini quand : à 1440 × 900 (menu ouvert ou réduit) et à 1366 × 768 : 0 défilement latéral ; en-tête et nom figés ; les colonnes choisies avant sont gardées ; un lead jamais appelé dit « Jamais » ; le numéro s'appelle en 1 clic ; premier clic sur Score : les meilleurs d'abord ; contrôle E.
- [ ] **L5F-170** Écrire la prochaine action avec sa pastille et ses mots (« 7 j · Rappeler »), ou « Aujourd'hui 10:30 », « Rien de prévu », une date en clair ; la trier en 1 clic. (EX-F-18, EX-B-10)
  Fichiers : `views/colonnesLeads.js` (créé par E25), `views/LigneLead.jsx` (créé par E25), `src/features/crm/signes/PastilleRetard.jsx` (créé par E51). Fini quand : les 4 états se lisent sans survol ; le tri est gardé au retour ; le retard vient du serveur (`touche_en_retard`, `jours_ouvres_retard`), en jours ouvrés, comme le suivi ; contrôle E.
- [ ] **L5F-171** Passer les lignes à 38 px à la souris et 44 px au doigt, titre de groupe 30 px, filets légers qui s'arrêtent avant la case, fond de survol de la maquette. (EX-B-07, EX-U-20, `beaute-2` geste 21) RESTE OUVERTE après la PR 1817 (15 et 11 lignes pour 16 et 13) : la maquette n'a pas l'en-tête de l'ERP de 53 px ; « Fini quand » amendé proposé dans `preuves-crm-fiche/taches-prouvees-pr1817-final.md`, à faire accepter par Reda.
  Fichiers : `styles/24-liste.css`. Fini quand : 16 lignes entières à 1440 × 900 et 13 à 1366 × 768, comme la maquette ; ni bande alternée ni ombre par ligne ; survol en 120 ms, rien ne bouge ; case, nom et boutons ont 24 × 24 px cliquables au moins ; contrôle E.
- [x] **L5F-172** Faire du nom un vrai lien vers la fiche, en gardant l'ouverture rapide au clic simple. (EX-U-25)
  Fichiers : `views/LigneLead.jsx` (créé par E25). Fini quand : Ctrl + clic et clic du milieu ouvrent un onglet ; clic simple : la fenêtre actuelle ; test sur les deux.
- [x] **L5F-173** Remplacer la barre des filtres par celle de la sélection quand des lignes sont cochées. (EX-U-24)
  Fichiers : `leads/BulkActionBar.jsx`, `leads/BarreLeads.jsx` (créé par E24), `styles/17-leadform-bulk.css`. Fini quand : elle ne recouvre aucune ligne ; toutes les actions actuelles y sont ; Échap désélectionne.
- [x] **L5F-174** Montrer le bandeau « Ne plus contacter » sur la ligne et y retirer WhatsApp ; Appeler reste. (EX-F-11)
  Fichiers : `views/LigneLead.jsx` (créé par E25), `views/LeadCard.jsx`. Fini quand : un lead opposé d'essai porte ces mots en ligne et en carte ; aucun bouton WhatsApp ; Appeler présent.

### E31. Le kanban sans rien de coupé (ÉCRAN, écran visible)
Tranché par la maquette version 5 : la carte montre les kWc, pas de montant ; « Signé » et « Froid » sont des bandes « hors de cette liste ». La partie clavier et « Déplacer vers… » existe depuis E13 (L5F-121).
- [ ] **L5F-175** Montrer quatre colonnes (Nouveau, Contacté, Devis envoyé, Relance) et deux bandes étroites, « Signé » et « Froid », avec leur nombre et « hors de cette liste ». (EX-B-08, CHOIX 17)
  Fichiers : `views/KanbanView.jsx`, `styles/23-kanban.css`, `styles/30-board-lb.css`. Fini quand : à 1440 × 900 et 1366 × 768 : aucune colonne coupée, menu de l'ERP ouvert compris ; chaque tête dit le nom, le nombre et « N en retard » ; la somme des quatre colonnes = À traiter et celle des retards = la vue En retard (test) ; une bande s'ouvre en 1 clic et accepte un lead glissé ; contrôle E.
- [ ] **L5F-176** Écrire la carte en trois lignes : rond, nom et « ⋯ » ; ville, type et kWc ; prochaine action avec sa pastille, pictogramme de devis et rond du responsable. (EX-B-08, EX-F-18, `beaute-2` geste 13)
  Fichiers : `views/LeadCardSouris.jsx` (créé par E26), `views/carteLead.js` (créé par E26), `styles/38-carte-lead-apx.css`. Fini quand : trois lignes jamais dépassées ; 0 texte coupé jusqu'à 28 caractères ; kWc absents si le lead n'en a pas, jamais inventés ; ce que la carte d'aujourd'hui montrait en plus (montant, score, ancienneté) a une place dite dans la PR ; survol = 0 px de déplacement ; contrôle E.
- [ ] **L5F-177** Faire du nom un lien et garder le bouton « ⋯ » toujours visible ; il ouvre « Déplacer vers… » et les gestes d'aujourd'hui. (EX-U-25, EX-U-16)
  Fichiers : `views/LeadCardSouris.jsx` (créé par E26). Fini quand : Ctrl + clic ouvre un onglet ; Tab atteint le nom puis « ⋯ » ; depuis « ⋯ », déplacer puis « Annuler » (message de E51) ramène la carte ; cibles de 24 × 24 px au moins ; contrôle E.
- [ ] **L5F-178** Garder tous les leads affichés au doigt, et écrire « Voir les N suivantes » à la souris, retards d'abord dans chaque colonne. (geste protégé, EX-F-18) RESTE OUVERTE après la PR 1817 (4 cartes à 1440, 3 à 1366, pour 5) : la maquette n'a pas l'en-tête de l'ERP de 53 px ; « Fini quand » amendé proposé dans `preuves-crm-fiche/taches-prouvees-pr1817-final.md`, à faire accepter par Reda.
  Fichiers : `views/KanbanView.jsx`. Fini quand : ordre de Reda du 01/08/2026 tenu : aucun bouton de suite au doigt ; N = nombre de la colonne moins les cartes montrées (test) ; le nombre en tête de colonne reste le vrai total ; cinq cartes entières par colonne à 1440 × 900.
- [ ] **L5F-254** Montrer sur la carte où en est le devis par un pictogramme : feuille « Devis en brouillon » ou avion « Devis envoyé » ; rien s'il n'y en a pas. (EX-B-08, EX-B-10, `beaute-2` geste 13)
  Fichiers : `views/carteLead.js` (créé par E26), `views/LeadCardSouris.jsx` (créé par E26). Fini quand : test sur les statuts servis dans `lead.devis` : aucun, brouillon, envoyé, et ce qui est montré pour accepté, refusé ou expiré est écrit dans la PR ; c'est le devis le plus récent, celui de la fiche ; mots au survol et au lecteur d'écran ; contrôle E.

### E32. La liste au téléphone (ÉCRAN, écran visible)
- [ ] **L5F-179** Dessiner la ligne du téléphone : rond, nom, prochaine action avec sa pastille, « ville · étape », WhatsApp et Appeler. (EX-B-12, EX-F-18, `beaute-2` geste 20) RESTE OUVERTE après la PR 1817 (5 leads pour 8) : la maquette n'a pas l'en-tête de l'ERP de 53 px ; « Fini quand » amendé proposé dans `preuves-crm-fiche/taches-prouvees-pr1817-final.md`, à faire accepter par Reda.
  Fichiers : `views/LigneLead.jsx` (créé par E25), `views/LeadCardDoigt.jsx` (créé par E26), `styles/24-liste.css`. Fini quand : à 390 × 844 : 8 leads entiers, comme la maquette ; lignes d'environ 75 px ; les deux boutons font 44 × 44 px ; toucher la ligne ouvre la fiche ; contrôle E.
- [ ] **L5F-180** Montrer le champ de recherche en permanence au téléphone, sans loupe à ouvrir. (EX-B-12, écrans 5.1)
  Fichiers : `leads/LeadsPage.jsx`, `styles/20-leadspage.css`. Fini quand : à 390 px : toucher le champ puis trois lettres tapées aussitôt, les trois y sont ; texte de 16 px (l'iPhone ne grossit pas la page) ; 0 défilement latéral ; contrôle E.
- [x] **L5F-181** Porter les cibles à 44 px sur tout écran tactile, tablette comprise. (EX-U-20)
  Fichiers : `styles/24-liste.css`, `styles/20-leadspage.css`, `styles/23-kanban.css`. Fini quand : à 390 et 1024 px en tactile : 0 cible quotidienne sous 44 px, comptée par script dans la page.

### E52. Les groupes de la liste, au tableau et au téléphone (ÉCRAN, écran visible)
- [ ] **L5F-255** Ranger « À traiter » sous quatre titres : « En retard · 41 », « Aujourd'hui · 12 », « Rien de prévu · 27 », « Plus tard · 83 ». Les titres disparaissent dès qu'on trie autrement. (EX-F-18, EX-F-20, `beaute-2` geste 2)
  Fichiers : `views/groupesUrgence.js` (neuf), `views/groupesUrgence.test.mjs` (neuf), `views/ListView.jsx`, `styles/24-liste.css`. Fini quand : test : un lead est dans un groupe et un seul, et la somme des quatre égale le total affiché ; une étape échue pendant un jour non ouvré, que le serveur ne dit pas en retard, va sous « Aujourd'hui » ; les vues de E29, les colonnes de E31 et les titres lisent cette seule fonction ; « Voir les N autres » porte le bon N ; un titre vide n'est pas écrit ; contrôle E.
- [ ] **L5F-256** Au téléphone, mettre chaque groupe dans une seule carte, avec des filets entre les leads, au lieu d'une carte par lead. (EX-B-12, `beaute-2` geste 20) PARTIELLE après la PR 1817 : contrôle E.
  Fichiers : `views/ListView.jsx`, `views/LeadCardDoigt.jsx` (créé par E26), `styles/24-liste.css`. Fini quand : à 390 × 844 : une seule carte par groupe, une seule ombre ; le titre « En retard · N » porte à côté les fiches masquées et « Tout montrer » ; tous les leads restent atteints en faisant défiler ; contrôle E.

### E33. Créer un lead en quelques secondes (ÉCRAN, écran visible)
La maquette ne dessine pas la création : seulement le bouton « Nouveau lead », plein bleu nuit (« + Nouveau » au téléphone). Les fenêtres suivent les jetons ; une capture est montrée avec la liste.
- [ ] **L5F-182** Faire de la création courte le premier geste de « Nouveau lead » : nom et un moyen de contact ; le formulaire complet reste à un clic. (EX-F-23)
  Fichiers : `leads/LeadExpressModal.jsx`, `leads/LeadsPage.jsx`, `leads/LeadExpressModal.test.jsx`. Fini quand : test : nom et téléphone suffisent ; un nom seul demande un moyen de contact sous le champ ; l'erreur désigne son champ.
- [ ] **L5F-183** Laisser le canal vide ou au dernier choisi, jamais « Visite » d'office, dans les deux formulaires. (EX-F-23, écrans 3.1)
  Fichiers : `leads/LeadExpressModal.jsx`, `workspace/draftCore.js`, `workspace/draftCore.test.mjs`. Fini quand : test rouge avant (`walk_in` envoyé sans choix), vert après ; le serveur reçoit `null` ou le choix.
- [ ] **L5F-184** Ouvrir la fiche du lead créé. (EX-F-23)
  Fichiers : `leads/LeadsPage.jsx`, `leads/LeadsPage.parcours.test.jsx` (créé par E03). Fini quand : test : après la création, la fiche de ce lead est ouverte, sans relire la liste ; « Créer un autre » reste possible.
- [ ] **L5F-185** Signaler un doublon dès 8 chiffres, avec le nom et « Ouvrir », sans bloquer, avec la même règle dans les deux formulaires. (EX-F-24)
  Fichiers : `leads/LeadExpressModal.jsx`, `workspace/sections/SectionContact.jsx`. Fini quand : test sur les deux formulaires ; « Ouvrir » ouvre la fiche trouvée ; on peut créer quand même.

### E34. Finitions de la liste (ÉCRAN, écran visible)
- [ ] **L5F-186** Vérifier que tout texte se lit : 4,5 pour 1 sur son fond réel, ligne survolée et en-tête compris. Le gris 3 ne se pose jamais sur la surface 2. (EX-B-03, jetons communs)
  Fichiers : `styles/20-leadspage.css`, `styles/24-liste.css`, `styles/23-kanban.css`. Fini quand : mesure par script dans la page sur les trois écrans : 0 texte sous 4,5 ; repère de focus à 3 au moins ; contour de la recherche à 3 au moins (la maquette est en dessous : prendre `--contour-champ`, et le montrer à Reda avec l'écran).
- [ ] **L5F-187** Un seul bouton plein sur la liste, « Nouveau lead », en bleu nuit ; aucun bouton or ; la couleur garde un sens. (EX-B-04, EX-B-10, écrans 1.2, `beaute-2` geste 6)
  Fichiers : `styles/20-leadspage.css`, `leads/BarreLeads.jsx` (créé par E24), `views/CarteView.jsx`. Fini quand : comptage sur capture : 1 bouton plein, couleurs vives sous 5 % et pas au-dessus de la maquette (2,44 % mesurés) ; chaque couleur de sens porte un mot ou un signe ; la légende de la carte a ses espaces et ses couleurs.
- [ ] **L5F-188** Donner au squelette la forme finale, rien sous 1 s, mouvements de 100 à 300 ms, aucun si l'appareil le demande. (EX-B-13)
  Fichiers : `leads/LeadsPage.jsx`, `styles/30-board-lb.css`. Fini quand : film à 1440 px : aucun saut entre squelette et liste ; avec « moins de mouvement », 0 animation.
- [ ] **L5F-189** Écrire les numéros « +212 6 12 34 56 78 » et tenir un nom de 40 caractères ou une note en arabe. (EX-B-14)
  Fichiers : `views/LigneLead.jsx` (créé par E25), `views/carteLead.js` (créé par E26). Fini quand : `formatPhoneMA` de `lib/format.js` utilisé partout ; nom complet au survol ; un numéro dans un texte arabe n'est pas inversé.

### E35. Figer la fiche après la PR 1752 (GEL)
- [x] **L5F-190** Rejouer et compléter les tests de rendu de la coque, du rail de gauche et du rail de droite. (S-08, S-39)
  Fichiers : `workspace/LeadWorkspace.test.jsx`, `workspace/IdentityRail.test.jsx`, `workspace/ContextRail.test.jsx`. Fini quand : chaque geste protégé a son test ; `npx vitest run src/features/crm/workspace` vert, sortie dans la PR.
- [ ] **L5F-191** Remplacer les trois tests de `workspace/` et celui de `pages/crm/` qui lisent la source. (S-41)
  Fichiers : `workspace/DevisTabKwcPalier.test.mjs`, `workspace/NoteComposerSize.test.mjs`, `workspace/devisAutoKwc.ez5.test.mjs`, `src/pages/crm/CrmIdentity.apx10.test.mjs`, `workspace/DevisTab.test.jsx`, `workspace/TimelineTab.test.jsx`, `scripts/check_tests_source_regex.py`. Fini quand : remplaçants vus rouges sous sabotage ; `CRM_ALLOWLIST` est vide.
- [x] **L5F-192** Remplacer les lectures de source des tests de libellés et de collage par des tests de rendu. (S-41)
  Fichiers : `workspace/fieldLabels.test.jsx`, `workspace/useCardPaste.test.jsx`. Fini quand : un champ sans libellé rend le test rouge et le nomme.
- [x] **L5F-193** Figer la liste des groupes et des champs montrés selon le type d'installation. (S-39, EX-F-04)
  Fichiers : `workspace/sections/SectionsRender.test.jsx`. Fini quand : la liste « champ, groupe » des trois types est écrite dans le test : elle servira à prouver qu'aucun champ ne disparaît.

### E55. Les touches 1 à 4 ne changent plus l'étape (DÉFAUT)
Décidé par Reda le 27/12/2026 ; remplace D-AERR-2. Changement de comportement, donc lot à part, jamais dans un rangement ; il fusionne dans `main`. L5F-084 fige ces touches « telles quelles » et ne change pas : c'est CE lot, et lui seul, qui changera cette attente, et elle seule.
- [x] **L5F-257** Retirer le changement d'étape par les touches 1 à 4 de la fiche ; l'étape se change par « Changer l'étape ». (EX-U-09)
  Fichiers : `src/providers/focusedRecordShortcuts.jsx`, `workspace/StageControl.jsx`, `src/providers/focusedRecordShortcuts.test.jsx`, `workspace/LeadWorkspace.shortcuts.test.jsx`, `workspace/useLeadDraft.changeStage.test.jsx`. Fini quand : test rouge avant, vert après : touches 1 à 4 hors d'un champ, 0 requête et étape inchangée ; `d` et `n` marchent comme avant ; l'aide des touches ne les annonce plus ; les seules attentes changées sont celles des touches 1 à 4, nommées dans la PR ; la PR porte une ligne pour la commerciale.

### E36. La zone de note ne bouge plus (DÉFAUT)
- [ ] **L5F-194** Placer la carte Conception sous la note et le journal, ou lui réserver sa hauteur, pour que rien ne s'insère au-dessus. (EX-U-01, écrans 2.6)
  Fichiers : `workspace/ContextRail.jsx`, `workspace/ContextRail.test.jsx`, `styles/29-workspace-lw.css`. Fini quand : test : la note est avant la carte dans la page ; ERP d'essai, trois leads : la note se déplace de 0 px entre son apparition et la fin du chargement (1 083 px aujourd'hui).

### E37. Un échec ne ressemble plus à du vide, un repère dit vrai (DÉFAUT)
Le quatrième point touche une ligne du serveur (`activity.py`, même propriétaire) : prévenir la file serveur.
- [x] **L5F-195** Écrire « Non chargé » avec « Réessayer » quand le journal ou les échanges n'ont pas pu être lus. (EX-U-14, EX-B-06, écrans 2.7)
  Fichiers : `workspace/TimelineTab.jsx`, `workspace/useHistoriqueLead.js`, `workspace/sections/ArbreHistorique.jsx`. Fini quand : test rouge avant (« Aucun échange enregistré » sur une erreur), vert après ; un vrai vide garde son texte.
- [x] **L5F-196** Faire de même pour les compteurs d'onglets, tags, motifs et responsables. (EX-U-14, fiche d, écrans 2.4)
  Fichiers : `workspace/ContextRail.jsx`, `workspace/LeadWorkspace.jsx`. Fini quand : test : une erreur de lecture ne montre ni « 0 » ni liste vide sans le dire ; un délai dépassé dit ce qui n'a pas été lu.
- [ ] **L5F-197** Surligner la section réellement affichée, y compris la dernière et les sections courtes. (EX-B-11, écrans 2.3)
  Fichiers : `workspace/SectionsPane.jsx`, `workspace/SectionsPane.leadChange.test.jsx`. Fini quand : ERP d'essai : un clic sur chaque repère le surligne lui, pas son voisin, sur les trois leads.
- [ ] **L5F-198** Donner au champ de facture le même nom partout : fiche, journal et messages du serveur. (écrans 2.4, S-38)
  Fichiers : `workspace/fieldLabels.js`, `crm/activity.py`. Fini quand : le message « à corriger » cite le nom exact du champ de l'écran ; `python scripts/check_choices_declares.py` vert.
- [ ] **L5F-199** Retirer le voile gris dès que la fiche est lisible. (EX-B-13, écrans 2.9)
  Fichiers : `workspace/LeadWorkspace.jsx`, `workspace/LeadWorkspace.skeleton.test.jsx`. Fini quand : ERP d'essai : 0,3 s au plus entre l'étape affichée et la fin du voile, sur ordinateur et téléphone.

### E38. Ranger la coque et le rail de gauche (RANGEMENT)
- [ ] **L5F-200** Sortir les actions de la fiche (devis, conception, cadence, archivage) dans `useActionsFiche.js` (neuf). (S-31, S-36)
  Fichiers : `workspace/LeadWorkspace.jsx`, `workspace/useActionsFiche.js` (neuf). Fini quand : contrôle R ; `LeadWorkspace.onAction.test.jsx` vert sans modification.
- [ ] **L5F-201** Sortir la règle de changement d'étape et la vérification de création dans deux fichiers purs. (S-31, S-32, règle 2)
  Fichiers : `workspace/LeadWorkspace.jsx`, `workspace/regleEtape.js` (neuf), `workspace/validationCreation.js` (neuf). Fini quand : contrôle R ; tests purs neufs ; `LeadWorkspaceCreate.test.jsx` vert.
- [ ] **L5F-202** Couper le rail de gauche : bandeaux, identité, suivi, puces, appel. (S-31, S-34, S-53)
  Fichiers : `workspace/IdentityRail.jsx`, `workspace/BandeauxIdentite.jsx` (neuf), `workspace/SuiviIdentite.jsx` (neuf), `workspace/useAppelLead.js` (neuf). Fini quand : contrôle R ; `IdentityRail.test.jsx` vert ; chaque fichier sous 400 lignes ; événement `lw:open-appel` inchangé.

### E39. Ranger les sections, le moteur et les composants mal placés (RANGEMENT)
- [ ] **L5F-203** Couper `SectionEnergie.jsx` en trois : énergie, équipements, pompage. (S-31, S-34, S-37)
  Fichiers : `workspace/sections/SectionEnergie.jsx`, `workspace/sections/SectionEquipements.jsx` (neuf), `workspace/sections/SectionPompage.jsx` (neuf). Fini quand : contrôle R ; ids des champs inchangés ; commentaires `source-choix:` partis avec leurs listes.
- [ ] **L5F-204** Sortir de `draftCore.js` les règles par section, en gardant le réducteur seul. (S-31, S-32)
  Fichiers : `workspace/draftCore.js`, `workspace/reglesSections.js` (neuf). Fini quand : contrôle R ; imports avec extension ; `node --test "src/**/*.test.mjs"` vert.
- [ ] **L5F-205** Déplacer vers `workspace/` les composants de la fiche rangés avec la liste (rendez-vous, plan, conversion, playbook, salle de vente). (S-31, S-42, S-50)
  Fichiers : `leads/AppointmentBooker.jsx`, `leads/PlanActiviteDialog.jsx`, `leads/ConvertirClientDialog.jsx`, `leads/PlaybookChecklistPanel.jsx`, `leads/SalleVenteAnalyticsBadge.jsx`. Fini quand : contrôle R ; un commit par composant ; `npm run build` vert ; aucun import cassé hors du CRM.
- [ ] **L5F-206** Sortir de `SectionPipeline.jsx` ses listes de choix et son bloc de cadence, sans changer les propriétés de `RelanceEtapeRow`. (S-31, S-37, FRONTIERE)
  Fichiers : `workspace/sections/SectionPipeline.jsx`, `workspace/sections/choixPipeline.js` (neuf). Fini quand : contrôle R ; `CadenceFrise.jsx` non modifié, ou accord écrit de la session « suivi ».

### E40. Retirer le code mort de la fiche (NETTOYAGE)
- [ ] **L5F-207** Retirer l'action `toiture-3d`, son dialogue sans déclencheur et son test simulé. (fiche f)
  Fichiers : `workspace/LeadWorkspace.jsx`, `workspace/LeadWorkspace.toiture3d.test.jsx`. Fini quand : `git grep toiture-3d` ne rend que le test qui garde son absence.
- [ ] **L5F-208** Retirer du réducteur les actions jamais envoyées (`BILL_*`, `SET_SAVE_STATE`) et `sectionCoeurKeys`. (fiche f)
  Fichiers : `workspace/draftCore.js`, `workspace/draftCore.test.mjs`. Fini quand : `git grep` de chaque nom : 0 ; suite de la fiche verte.
- [ ] **L5F-209** Retirer `patchServer`, les copies locales du rail de droite et les commentaires qui parlent de `LeadForm`. (fiche f)
  Fichiers : `workspace/useLeadDraft.js`, `workspace/ContextRail.jsx`, `leads/LeadDetailPage.jsx`. Fini quand : `git grep` de `patchServer`, `localComposer`, `localWa` : 0 ; changer de lead vide toujours la note en cours (test).

### E41. Une seule source pour les listes en double de la fiche (NETTOYAGE)
- [ ] **L5F-210** Lire les canaux des points de contact dans `useCanaux` au lieu de la seconde liste du journal. (S-38, fiche e)
  Fichiers : `workspace/TimelineTab.jsx`, `src/features/crm/useCanaux.js`. Fini quand : test : un canal ajouté aux Paramètres apparaît dans le journal.
- [ ] **L5F-211** Déclarer une seule fois les segments professionnels, les repères de section et leurs libellés. (S-38, fiche f)
  Fichiers : `workspace/IdentityRail.jsx`, `workspace/LeadWorkspace.jsx`, `workspace/SectionsPane.jsx`, `workspace/draftCore.js`, `workspace/fieldLabels.js`. Fini quand : `grep` : une définition de chaque ; les listes différentes sont comparées dans la PR.
- [ ] **L5F-212** Chercher les doublons une fois et calculer le lien WhatsApp une fois pour toute la fiche. (S-38, fiche f)
  Fichiers : `workspace/IdentityRail.jsx`, `workspace/LeadWorkspace.jsx`, `workspace/sections/SectionContact.jsx`. Fini quand : relevé réseau : un seul appel à `check-duplicates` à l'ouverture ; même numéro dans les deux boutons.
- [ ] **L5F-213** Donner à « Relancer la cadence » la même confirmation aux deux endroits, avec l'accord de la session « suivi ». (S-38, fiche f, FRONTIERE)
  Fichiers : `workspace/LeadWorkspace.jsx`, `workspace/sections/SectionPipeline.jsx`. Fini quand : test : un 409 du serveur pose la même question depuis le menu et depuis la section.
- [ ] **L5F-214** Faire passer par le moteur les écritures faites à côté (segment, relance), ou écrire pourquoi non, une par une. (fiche C4)
  Fichiers : `workspace/IdentityRail.jsx`, `workspace/useEnvoiDevis.js`, `workspace/CinClientLie.jsx`, `workspace/RecontactFroid.jsx`. Fini quand : test : une saisie en cours survit à chacune de ces écritures ; après chacune, la fiche montre la valeur du serveur.

### E42. Haut de fiche (ÉCRAN, écran visible)
Premier lot de la branche `l5-crm-fiche/ecran-fiche`.
- [ ] **L5F-215** Poser le bandeau de la fiche : rond, nom et ville ; dessous type, téléphone, « WhatsApp au même numéro », « suivie par … » ; à droite l'enregistrement, « 12 sur 163 » et « ⋯ ». Dessous, le panneau « Prochaine action ». (EX-F-01, EX-B-14, EX-U-20, CHOIX version 4)
  Fichiers : `workspace/IdentityRail.jsx`, `workspace/LeadWorkspace.jsx`, `styles/29-workspace-lw.css`. Fini quand : trois leads à 1440 × 900 et 1366 × 768 : nom, téléphone, WhatsApp, ville, étape, responsable et prochaine action sans défiler ; Appeler et WhatsApp en 1 clic ; numéro « +212 6 … » ; un WhatsApp différent du téléphone est écrit ; cibles de 24 px au moins ; contrôle E.
- [ ] **L5F-216** N'avoir qu'un endroit pour changer le responsable (le nom « suivie par … » du bandeau ; non dessiné, place à dire dans la PR) et un pour la relance, « Reporter » ; date écrite en clair. (EX-F-02)
  Fichiers : `workspace/IdentityRail.jsx`, `workspace/sections/SectionPipeline.jsx`. Fini quand : comptage dans la page : 1 champ responsable, 1 champ relance ; « lundi 28 décembre à 18:30 », plus « 2026-12-28 » ; la touche `d` mène au bon champ ; contrôle E.
- [ ] **L5F-217** Montrer « Ne plus contacter » en bandeau et retirer WhatsApp ; Appeler reste. (EX-F-11)
  Fichiers : `workspace/BandeauxIdentite.jsx` (créé par E38), `workspace/LeadWorkspace.jsx`. Fini quand : lead opposé d'essai, ordinateur et téléphone : les mots se lisent sans défiler ; aucun bouton WhatsApp dans la page.
- [ ] **L5F-218** Donner ◀ ▶ et « 12 sur 163 » aussi par adresse directe, ou ne rien montrer s'il n'y a pas de liste. (EX-U-10, geste protégé)
  Fichiers : `workspace/LeadWorkspace.jsx`, `leads/LeadDetailPage.jsx`. Fini quand : ouvrir depuis la liste en pleine page : flèches actives et bon rang ; lien collé dans un onglet neuf : flèches absentes ; une saisie en cours est enregistrée avant de changer.
- [ ] **L5F-219** Garder « Appeler » seul bouton or, et donner à chaque geste d'aujourd'hui une place écrite ; « ⋯ » porte Questionnaire client, Arrêter la cadence, Ne plus contacter et Archiver. (EX-B-04, VERDICT, CHOIX « Où vit chaque geste »)
  Fichiers : `workspace/IdentityRail.jsx`, `workspace/LeadWorkspace.jsx`. Fini quand : tableau « geste, place » dans la PR : devis auto, calepinage, questionnaire, cadence, archiver, score (Origine et suivi), doublons et client lié (non dessinés) ; « Noter » est en bleu nuit, pas en or ; aucun geste retiré sans un mot de Reda ; contrôle E.

### E53. Panneau de la prochaine action et chiffres du dossier (ÉCRAN, écran visible)
Accord suivi du 27/12 : UN seul composant « Prochaine action », celui du suivi (son lot SE31 ; props : titre, raison, numéro, retard, geste principal, gestes secondaires). Ce lot le POSE dans la fiche au lieu de créer `PanneauAction` ; il attend SE31. « Script d'appel » ouvre le composant du suivi (deux formes). La coque et le rail du CRM (Relances, Leads, Contrôle, Équipe, Devis ; « Ma file » de la maquette = la file des relances) sont écrits par le suivi (SE30) et réutilisés ici ; tant que SE30 n'est pas fusionné, la liste garde la coque actuelle de l'ERP.
Le dessin du parcours de relance (Fait, Reporter, Sauter, Script d'appel) appartient à la session « suivi » : on le pose, on ne le réécrit pas. `RelanceEtapeRow` et `PanneauScriptAppel` gardent leurs propriétés.
- [ ] **L5F-258** Dessiner le panneau « Prochaine action » : fond bleu nuit, lumière or légère, bouton or « Appeler » de 52 px, par les variables du fichier de jetons, comme les ombres de toute la fiche. (EX-B-01, EX-B-04, `beaute-2` gestes 6, 9, 10 et 11)
  Fichiers : `workspace/PanneauAction.jsx` (neuf), `styles/29-workspace-lw.css`, `styles/14-chatter.css`, `src/styles/crm-jetons.css` (créé par E29). Fini quand : aucune couleur ni ombre écrite sur place dans les feuilles de la fiche (`grep '#'`) ; un seul élément or plein par écran ; texte du panneau à 4,5 pour 1 ; « Rappeler … », puis « En retard de 2 jours ouvrés · prévu lundi 28 décembre à 18:30 », nombre du serveur ; rien de prévu et « ne plus contacter » ont leur dessin ; contrôle E.
- [ ] **L5F-259** Placer « WhatsApp » et « Message préparé » à côté de « Appeler », puis Fait, Reporter, Sauter et Script d'appel sur la seconde rangée. (EX-F-09, EX-F-01, CHOIX « Où vit chaque geste », `beaute-2` geste 15)
  Fichiers : `workspace/PanneauAction.jsx`, `workspace/IdentityRail.jsx`. Fini quand : les sept gestes marchent en 1 clic, au clavier et au doigt, comme aujourd'hui ; « Message préparé » ouvre la liste existante des modèles (son contenu : L5F-235) ; un lead « ne plus contacter » n'a ni WhatsApp ni Message préparé ; WhatsApp ne porte pas un vert plein ; contrôle E.
- [ ] **L5F-260** Poser sous les étapes le bandeau des trois chiffres du dossier : facture d'hiver (MAD par mois), puissance (kWc et nombre de panneaux), devis (« 1 en brouillon »), suivis de « Devis auto » et « Calepinage ». (EX-F-01, EX-F-05, `beaute-2` geste 3)
  Fichiers : `workspace/ChiffresDossier.jsx` (neuf), `workspace/LeadWorkspace.jsx`, `styles/29-workspace-lw.css`. Fini quand : test : chaque chiffre a la même source que son bloc (énergie, conception, onglet Devis), aucun calcul à l'écran, aucun prix d'achat ni marge ; valeur absente : « Ajouter » ou « Aucun », jamais 0 ; facture bimestrielle dite comme telle ; « Devis auto » et « Calepinage » gardent leurs refus d'aujourd'hui ; contrôle E, trois leads.
- [ ] **L5F-261** Poser sur la fiche les signes de E51 : rond du lead de 40 px, responsable « moi » en bleu nuit et or, message flottant « Annuler ». (EX-B-10, EX-U-08, `beaute-2` gestes 4 et 12)
  Fichiers : `workspace/IdentityRail.jsx`, `workspace/LeadWorkspace.jsx`. Fini quand : aucun second composant de rond ni de message ; la couleur du rond est la même dans la liste et sur la fiche ; « Annuler » n'est plus dans la ligne du titre ; contrôle E.

### E43. Note et journal (ÉCRAN, écran visible)
- [ ] **L5F-220** Ouvrir la zone de note dès l'arrivée, hors onglet, à place fixe. (EX-U-02, EX-U-01)
  Fichiers : `workspace/ContextRail.jsx`, `workspace/TimelineTab.jsx`, `styles/14-chatter.css`. Fini quand : trois leads : 0 défilement, 1 clic puis écrire ; Ctrl + Entrée envoie ; dictée et pièce jointe présentes ; déplacement 0 px.
- [ ] **L5F-221** Voir ensemble la note et les dix champs d'énergie. (EX-U-03, EX-B-11, écrans 2.8)
  Fichiers : `workspace/SectionsPane.jsx`, `workspace/ContextRail.jsx`, `styles/29-workspace-lw.css`. Fini quand : à 1440 × 900, menu de l'ERP ouvert : la note reste visible pendant la saisie des 10 champs ; 2 zones de défilement au plus ; un clic sur un repère ne fait plus glisser la page.
- [ ] **L5F-222** Montrer d'abord notes, appels et messages (« Échanges », « Notes », « Appels », « Tout le détail ») ; grouper les événements automatiques sur une ligne ouvrable. (EX-F-06, `beaute-2` geste 5)
  Fichiers : `workspace/TimelineTab.jsx`, `workspace/timelineFiltres.js`. Fini quand : 5 entrées humaines visibles s'il y en a ; « N événements automatiques » avec le bon N ; dates dans la même colonne, à gauche, « Ven. 25 » puis « 16:50 » (la maquette approuvée remplace « à droite » d'EX-F-06) ; contrôle E.
- [ ] **L5F-223** Garder la note épinglée, sinon la dernière note, visible à l'arrivée ; elle reste aussi à sa date dans le fil, avec le signe de l'épingle. (EX-F-07)
  Fichiers : `workspace/TimelineTab.jsx`. Fini quand : trois leads : visible sans défiler ni cliquer ; un appel ne passe jamais pour une note ; la note épinglée n'est pas comptée deux fois ; contrôle E.
- [ ] **L5F-224** Écrire une note en arabe dans le bon sens. (EX-B-14)
  Fichiers : `workspace/TimelineTab.jsx`, `styles/14-chatter.css`. Fini quand : note d'une ligne, puis de trois lignes : sens de droite à gauche, alignée à droite à partir de trois lignes ; numéros non inversés.

### E44. Énergie et groupes repliés (ÉCRAN, écran visible)
« Un seul chiffre par valeur » est aussi la règle du calepinage : la carte Conception lit le moteur, elle ne calcule pas.
- [ ] **L5F-225** Réunir les dix champs d'énergie dans un bloc toujours ouvert, avec « 7 sur 10 ». (EX-F-03)
  Fichiers : `workspace/sections/SectionEnergie.jsx`, `workspace/sections/SectionEquipements.jsx` (créé par E39), `workspace/reglesSections.js` (créé par E39). Fini quand : factures hiver et été, raccordement, batterie, surface du toit, climatisation, chauffe-eau électrique, pompe ou piscine, voiture électrique, présence en journée : 10 sur 10 affichés, vides compris, jamais repliés par « ✓ » ; le compte dit le vrai nombre ; ids des champs inchangés ; contrôle E.
- [ ] **L5F-226** Replier les champs rares en groupes selon le type, un seul niveau, avec « N remplis » et « Tout ouvrir ». (EX-F-04)
  Fichiers : `workspace/SectionsPane.jsx`, `workspace/reglesSections.js` (créé par E39). Fini quand : la liste « champ, groupe » figée par E35 est complète : 0 champ perdu sur les trois types ; changer le type ne déplace rien au-dessus.
- [ ] **L5F-227** Garder « Il manque pour finir le devis : … » juste au-dessus de l'énergie, avec un point or et des liens, et la même liste que l'onglet Devis. (EX-F-25)
  Fichiers : `workspace/SectionsPane.jsx`, `workspace/missingFields.js`. Fini quand : test : même liste que l'onglet Devis ; 1 clic met le curseur dans le champ ; la ligne disparaît quand tout y est ; contrôle E.
- [ ] **L5F-228** Donner à un champ vide un seul aspect, « + Ajouter » en gris, et à un échec « Non chargé ». (EX-B-06, EX-B-03, écrans 3.1)
  Fichiers : `workspace/sections/SectionSite.jsx`, `workspace/sections/SectionContact.jsx`, `workspace/sections/SectionPro.jsx`, `styles/29-workspace-lw.css`. Fini quand : comptage dans la page : un seul aspect du vide, jamais en or ; contraste 4,5 au moins ; libellé à gauche sur ordinateur, au-dessus au téléphone ; aucun libellé ne touche le champ du dessus ; contrôle E.
- [ ] **L5F-229** N'avoir qu'une valeur pour la facture, la puissance, l'économie et le retour, ou deux libellés qui disent pourquoi. (EX-F-05, écrans 2.4)
  Fichiers : `workspace/CarteConception.jsx`, `workspace/ChiffresDossier.jsx` (créé par E53), `workspace/IdentityRail.jsx`, `workspace/DevisTab.jsx`. Fini quand : les trois leads : relevé de chaque chiffre de l'écran ; 0 paire différente sans explication ; aucun calcul nouveau à l'écran.

### E54. Le fil et la table des matières (ÉCRAN, écran visible)
- [ ] **L5F-262** Dessiner le fil : date à gauche, rond de 28 px par canal (appel répondu, appel sans réponse, WhatsApp, note, note épinglée, automatique) sur une ligne de temps fine. (EX-F-06, EX-B-10, `beaute-2` geste 5)
  Fichiers : `workspace/TimelineTab.jsx`, `workspace/RondCanal.jsx` (neuf), `styles/14-chatter.css`. Fini quand : un test par type d'entrée servi par l'API, un type inconnu compris ; chaque rond a son mot écrit ou lu ; un appel sans réponse ne ressemble pas à un appel répondu ; une note en arabe garde son sens ; contrôle E.
- [ ] **L5F-263** Dessiner « Le reste de la fiche » en table des matières : une ligne de 44 px par groupe (signe, nom, « 4 / 9 »), en deux colonnes, sans jauge ; « Tout ouvrir » dans le titre. (EX-F-04, `beaute-2` geste 14)
  Fichiers : `workspace/TableFiche.jsx` (neuf), `workspace/SectionsPane.jsx`, `styles/29-workspace-lw.css`. Fini quand : Contact et adresse, Toit et site, Origine et suivi, Documents, Détails résidentiels (selon le type) et Visite sont là ; « N / M » compte les champs réels de la liste figée par E35 (test) ; ouvrir un groupe ne déplace rien au-dessus ; un champ faux ouvre son groupe tout seul ; contrôle E.

### E45. Bande d'étapes (ÉCRAN, écran visible)
- [ ] **L5F-230** Dessiner cinq barres venues de `STAGES.py`, avec leur nom : passées en vert avec leur date, en cours en bleu nuit avec « Vous êtes ici », à venir en gris ; titre « Contacté · étape 2 sur 5 · depuis … » ; Froid à part, en pointillé. (EX-B-05, règle 2)
  Fichiers : `workspace/StageControl.jsx`, `workspace/StageControl.test.jsx`, `styles/29-workspace-lw.css`. Fini quand : étape, rang et ancienneté se lisent sans survol ; une étape jamais franchie n'a pas de date inventée ; un lead Froid ne montre pas Signé comme passé ; « Changer l'étape » ou un clic sur une barre ouvre le menu et ne change rien ; Échap le ferme ; contrôle E.
- [ ] **L5F-231** Garder le changement en 2 clics, « Annuler » en message flottant (E51), le motif de perte et la confirmation vers « Signé » ; au téléphone, le menu est une feuille qui monte du bas. (EX-U-08, geste protégé, CHOIX « Changer l'étape »)
  Fichiers : `workspace/StageControl.jsx`, `workspace/useLeadDraft.changeStage.test.jsx`. Fini quand : ERP d'essai, ordinateur et téléphone : 2 gestes, réponse en 1 s ; « Annuler » rétablit l'étape ; « Signé… » et « Froid… » ouvrent leur fenêtre ; contrôle E.
- [ ] **L5F-232** Ajouter un réglage « Raccourcis clavier » qui éteint les touches seules de la fiche. Le retrait des touches 1 à 4 n'est pas ici : c'est E55. (EX-U-09)
  Fichiers : `src/providers/focusedRecordShortcuts.jsx`, `workspace/LeadWorkspace.shortcuts.test.jsx`. Fini quand : test : réglage éteint, `j`, `k`, `d` et `n` ne font rien ; allumé, comme aujourd'hui ; choix gardé d'une session à l'autre ; place du réglage (non dessinée) dite dans la PR.

### E46. Journal d'appel et messages préparés (ÉCRAN, écran visible)
`relances/` appartient à la session « suivi » : lecture seule pour nous, sauf accord.
- [ ] **L5F-233** Vérifier d'abord ce que fait le panneau d'appel guidé, puis écrire en une page ce qui reste à ajouter. (EX-F-08, FRONTIERE)
  Fichiers : `src/features/crm/relances/PanneauScriptAppel.jsx`, `src/features/crm/CallLogPopover.jsx`. Fini quand : la page est dans la PR et la session « suivi » a répondu ; aucun second panneau n'est créé.
- [ ] **L5F-234** Ouvrir le journal dès l'appel lancé, ou à la main : note pendant l'appel, puis résultat, étape et relance en un envoi. (EX-F-08)
  Fichiers : `src/features/crm/CallLogPopover.jsx`, `workspace/IdentityRail.jsx`, `src/features/crm/CallLogPopover.test.jsx`. Fini quand : seul le résultat est obligatoire ; 1 requête, 1 entrée au journal ; fermer sans rien écrire n'écrit rien ; marche à 390 px ; « appeler, noter, changer l'étape » chronométré trois fois avant et après ; sans gain, on le retire.
- [ ] **L5F-235** Choisir un texte dans « Message préparé, relu avant l'ouverture » (Premier contact, Demande de facture, Devis envoyé, Relance), le relire, ouvrir WhatsApp ; journal « Discussion ouverte ». Textes : les modèles déjà dans les Paramètres, tels quels (décidé par Reda le 27/12/2026 ; aucun texte neuf à attendre). (EX-F-09)
  Fichiers : `workspace/PanneauAction.jsx` (créé par E53), `workspace/LeadWorkspace.jsx`, `src/api/crmApi.js`. Fini quand : 2 clics jusqu'à WhatsApp ; texte modifiable ; absent pour un lead « ne plus contacter » ; les modèles et leurs noms viennent de `getMessageTemplates` (les quatre noms de la maquette sont des exemples), aucun prénom en dur ; contrôle E.

### E47. L'état de l'enregistrement et les modifications à deux (ÉCRAN, écran visible)
- [ ] **L5F-236** Dire « Modifié » dès la frappe, puis « Enregistrement… », puis « ✓ Enregistré », dans le bandeau. Le vert discret de la maquette approuvée remplace « sans vert ». (EX-U-06, EX-B-10)
  Fichiers : `workspace/LeadWorkspace.jsx`, `workspace/draftCore.js`, `workspace/LeadWorkspaceFieldErrorChip.test.jsx`. Fini quand : test : « Modifié » en 0,1 s au plus après la frappe ; « ✓ Enregistré » seulement après la réponse du serveur ; les mots sont aussi au téléphone ; couleur `--ok` des jetons ; contrôle E.
- [ ] **L5F-237** Envoyer tout de suite quand on quitte un champ. (EX-U-06)
  Fichiers : `workspace/useLeadDraft.js`, `workspace/useLeadDraft.enregistrement.test.jsx` (créé par E02). Fini quand : test : quitter le champ envoie sans attendre 1,5 s, une seule requête.
- [ ] **L5F-238** Nommer les champs faux dans un bandeau, avec un clic qui mène au champ. (EX-U-05)
  Fichiers : `workspace/LeadWorkspace.jsx`, `workspace/jumpToField.js`. Fini quand : deux champs faux : deux noms, nombre exact, texte non coupé ; 1 clic met le curseur dans le champ, même à 2 400 px de là.
- [ ] **L5F-239** Envoyer la version lue avec chaque champ, et prévenir seulement si le même champ a changé ailleurs. (EX-F-12)
  Fichiers : `workspace/useLeadDraft.js`, `workspace/draftCore.js`, `workspace/useLeadDraft.enregistrement.test.jsx` (créé par E02). Fini quand : test : un 409 `conflit_version` sur un autre champ relit puis renvoie sans rien demander ; sur le même champ : « Modifié par … » avec les deux valeurs ; à deux comptes sur l'ERP d'essai : champs différents, les deux restent après rechargement.

### E48. La fiche au téléphone (ÉCRAN, écran visible)
- [ ] **L5F-240** Montrer à l'arrivée nom, étape avec ses cinq traits, panneau « Prochaine action » et note épinglée ou dernière note ; le reste dans une carte « La fiche », en lignes de 48 px, avec « Tout ouvrir ». (EX-U-22, CHOIX « Où vit chaque geste »)
  Fichiers : `workspace/LeadWorkspace.jsx`, `workspace/SectionsPane.jsx`, `workspace/TableFiche.jsx` (créé par E54), `styles/29-workspace-lw.css`. Fini quand : à 390 × 844, trois leads : les 4 sans défiler ; « Devis et conception » porte Devis auto et Calepinage ; « Détails résidentiels » est la dernière ligne ; 4 écrans au plus (11 à 19 aujourd'hui) ; contrôle E.
- [ ] **L5F-241** Garder la barre du pouce : Note, WhatsApp, puis Appeler en or, de 52 px ; elle ne cache aucun champ pendant la saisie. (EX-U-23, geste protégé)
  Fichiers : `workspace/LeadWorkspace.jsx`, `styles/29-workspace-lw.css`. Fini quand : 1 toucher pour chacun ; clavier ouvert, le champ en cours reste visible ; un seul « Appeler » or à l'écran ; le message « Annuler » se pose au-dessus ; contrôle E.
- [ ] **L5F-242** Porter à 44 px les cibles de la fiche sur tout écran tactile. (EX-U-20)
  Fichiers : `styles/29-workspace-lw.css`, `styles/14-chatter.css`. Fini quand : comptage par script à 390 et 1024 px tactile : 0 cible quotidienne sous 44 px (42 sur 116 aujourd'hui).

### E49. Finitions de la fiche (ÉCRAN, écran visible)
- [ ] **L5F-243** Tenir les tailles et graisses de la maquette approuvée : 12, 13, 14, 16, 18, 20 et 24 px ; 400 et 600, 700 dans les ronds seulement. Remplace « trois tailles ». (EX-B-02)
  Fichiers : `styles/29-workspace-lw.css`, `styles/14-chatter.css`. Fini quand : relevé par script des tailles et graisses de la page : rien hors de cette liste, tout par les variables des jetons.
- [ ] **L5F-244** Vérifier que tout texte se lit et que la couleur garde un sens. (EX-B-03, EX-B-10)
  Fichiers : `styles/29-workspace-lw.css`. Fini quand : 0 texte sous 4,5 pour 1 ; pas plus de couleurs vives que la maquette approuvée (2,23 % mesurés, au-dessus des 2 % de l'exigence : écart écrit dans la PR) ; contour de la zone de note à 3 pour 1 au moins.
- [ ] **L5F-245** Squelette de la forme finale, mouvements de 100 à 300 ms. (EX-B-13)
  Fichiers : `workspace/LeadWorkspace.jsx`, `styles/29-workspace-lw.css`. Fini quand : film sur les trois leads : aucun saut ; avec « moins de mouvement », 0 animation.
- [ ] **L5F-246** Reprendre la mesure d'ouverture de E23 sur la fiche finie. (EX-U-11)
  Fichiers : `leads/LeadDetailPage.jsx`. Fini quand : haut de fiche et note utilisables en 3 s au plus par adresse ; depuis la liste, pas plus lent qu'avant.

### E50. La recherche porte sur tous les leads, même pendant le chargement (DÉFAUT)
Attend la recherche côté serveur (S19). Correction, donc dans `main`, pas sur la branche d'assemblage de la liste.
- [ ] **L5F-247** Chercher sur le serveur tant que toute la liste n'est pas arrivée, et fusionner le résultat. (EX-U-18, EX-F-13)
  Fichiers : `leads/LeadsPage.jsx`, `src/features/crm/store/crmSlice.js`, `src/api/crmApi.js`. Fini quand : ERP d'essai, 1 530 leads : réponse 1 s au plus après la dernière frappe ; « Recherche… » au-delà ; un lead de la page 20 est trouvé pendant le chargement.

## B3. Accords avec la session « suivi »

Elle tient son cahier dans `docs/audits/l5-crm-suivi/TACHES.md` (branche `claude/l5-crm-suivi-notes`) : lots SSxx (serveur) et SExx (écran). Tous les lots de ce chapitre sont marqués « attend le suivi », viennent après les lots de gel (S11, E35) et restent seuls dans leur PR.

**Noms dus par le suivi : à appeler, jamais à réécrire.** Aucun n'existait sur `main` le 27/12/2026, sauf `cadence_config.py`. Les tâches qui les appellent existent déjà : pas de doublon ici.

| Nom | Vient après | Appelé par |
|---|---|---|
| `crm/cadence_lead_views.py::LeadCadenceActionsMixin` | SS05 | L5F-031 |
| `REVEILS_SAISONNIERS_LIMITE_PAR_PASSAGE` dans `crm/cadence_config.py` | SS05 | L5F-032 |
| `crm/cadence_selectors.py::annoter_prochaine_touche` | SS09 | L5F-046 |
| `crm/cadence_reperes.py::ordre_prochaine_touche` | SS09 | L5F-264 |
| `crm/report_touche.py::reporter_depuis_la_fiche(lead, user, quand)` | SS10 | L5F-047 |
| noms morts retirés | SS11 | L5F-072 |
| `crm/file_suivi.py::est_un_rappel_promis` | SS22 | L5F-265 |

**Fichiers communs** : `crm/urls.py`, `src/features/crm/module.config.jsx`, `src/components/layout/routes.meta.js`, `src/index.css`, `src/styles/crm-jetons.css`. Chacun ses lignes, un commit séparé, l'autre session prévenue avant de pousser.
**Déjà accordés** : jetons de style communs ; retard compté en jours ouvrés, seuil fort à 5 (ce seuil attend Reda) ; adresse `?lead=<id>&file=suivi&etape=<id>`.

### S26. L'assistant lit le même ordre que la file (NETTOYAGE, attend le suivi : SS09)
- [ ] **L5F-264** Remplacer l'ordre écrit à la main dans `prochaines_touches` (`views_assistant.py`, vers la ligne 182) par `ordre_prochaine_touche()`. (accord suivi, S-38)
  Fichiers : `crm/views_assistant.py`. Fini quand : le bloc « prochaine touche » de l'assistant est identique avant et après sur le jeu de SS01 (heure, sans heure, même jour) ; toujours une seule requête ; `git grep -n "asc(nulls_last=True)"` ne rend plus ce fichier.

### S27. Le report en lot écarte les rappels promis (DÉFAUT, attend le suivi : SS22)
- [ ] **L5F-265** Refuser « Reporter » en lot sur un lead qui a un rappel promis au client, avec sa raison, en lisant `est_un_rappel_promis`. Aujourd'hui le lot n'écarte que les cadences actives. (accord suivi, S-22)
  Fichiers : `crm/fiche_bulk.py`, `crm/tests_bulk.py`. Fini quand : test rouge avant, vert après : trois leads dont un rappel promis : deux reportés, un écarté avec un motif lisible à l'écran ; la date promise n'a pas bougé ; aucune requête par lead ; « effacer la relance » suit la même règle ; ligne pour la commerciale dans la PR.

### S28. Les routes demandées par le suivi (ÉCRAN, partie serveur ; attend le suivi : SS28 et SS33)
- [ ] **L5F-266** Déclarer dans `crm/urls.py` les routes des absences (`absences_views.py`, SS28) et des remarques (`remarques_views.py`, SS33). Une ligne et un commit par demande ; si l'une est prête avant l'autre, deux PR. (accord suivi)
  Fichiers : `crm/urls.py`. Fini quand : les deux vues existent déjà sur la branche fusionnée du suivi ; `test_routes` montre exactement les routes ajoutées ; sans connexion 401, sans droit 403, autre société 404 ; aucune route existante ne change.

### S29. Une seule définition de « joint » (DÉFAUT, attend le suivi : SS18 et la réponse de Reda à sa question Q3)
`ISSUES_JOINT = ('joint', 'interesse')` est écrit deux fois (`mesure_cadence.py`, `signaux.py`), et `ISSUES_CLIENT_JOINT` (`cadence_plan.py`) ajoute la visite acceptée. Q3 : une visite acceptée compte-t-elle comme « joint » ? Réponse de Reda le 27/12/2026 : OUI, elle compte, et les trois compteurs rendent le même nombre.
- [ ] **L5F-267** Faire lire à `signaux.py` la définition retenue par SS18, au lieu de sa copie. (accord suivi, S-38)
  Fichiers : `crm/signaux.py`, `crm/mesure_cadence.py` (au suivi, lu seulement), et le test qui couvre `signaux.py` (à nommer dans la PR). Fini quand : une seule définition pour les comptes (`git grep -n "ISSUES_JOINT ="` : 0 dans `signaux.py`) ; test avec une visite acceptée : signaux, cockpit et contrôle rendent le même nombre ; les nombres avant et après sont dans la PR ; aucune décision automatique ne change.

### E56. La fiche ouverte depuis le suivi (ÉCRAN, écran visible, attend le suivi : SE18 et SS22)
Ne retient pas l'accord sur la fiche : s'il n'est pas prêt à temps, ce lot part après, montré avec l'écran du suivi.
- [ ] **L5F-268** Lire `?lead=<id>&file=suivi&etape=<id>` : ouvrir ce lead, montrer cette étape dans le panneau « Prochaine action », et revenir au suivi en fermant. (accord suivi, EX-U-10)
  Fichiers : `leads/useDeepLinkedLead.js`, `leads/LeadDetailPage.jsx`, `workspace/LeadWorkspace.jsx`. Fini quand : test : adresse complète, étape déjà traitée, étape d'un autre lead (ignorée, la fiche s'ouvre quand même), lead d'une autre société (« introuvable ») ; sans ces paramètres, rien ne change ; Retour ferme d'abord la fiche ; tant que l'ordre du suivi n'est pas servi : pas de flèches.
- [ ] **L5F-269** Faire suivre aux flèches précédent et suivant l'ordre de la file du suivi, une fois donné le nom de la réponse qui le porte. Sans ce nom : pas de flèches. (accord suivi, EX-U-10, geste protégé)
  Fichiers : `workspace/LeadWorkspace.jsx`, `leads/LeadDetailPage.jsx`. Fini quand : test : trois étapes dans la file, les flèches vont dans l'ordre servi et « 2 sur 3 » est juste ; l'ordre n'est jamais recalculé à l'écran ; une saisie en cours est enregistrée avant de changer ; réponse absente ou en échec : flèches retirées.

### E57. Menu et titres de page partagés (ÉCRAN, attend le suivi : SE21)
- [ ] **L5F-270** Poser dans le menu et les titres de page les lignes que le suivi demande (vue d'équipe unique, SE21), et seulement elles. (accord suivi)
  Fichiers : `src/features/crm/module.config.jsx`, `src/features/crm/module.config.test.jsx`, `src/components/layout/routes.meta.js`. Fini quand : le texte exact des lignes vient du suivi, collé dans la PR ; commit séparé ; un rôle sans droit ne voit pas l'entrée ; un vieux lien conduit encore au bon écran ; les entrées des leads ne bougent pas.

## Contrôle de sortie, après le dernier lot
Relire toute la partie CRM d'un coup (S-55) : plafonds, docstrings, imports, double déclaration. Refaire les captures et les mesures de `ecrans-reels.md`
avec le même instrument. Chronométrer trois fois chaque geste, avant et après : créer un lead, appeler puis noter et changer l'étape, remplir l'énergie.
Rejouer les gestes protégés (touches 1 à 4 exceptées) et les cases de `VERDICT.md` et `VERDICT-V4.md` marquées NON ou EN PARTIE. Un relecteur neuf rend le verdict. Reda a déjà dit ses deux accords, sur la liste puis sur la fiche : le relevé final lui est montré, il n'en demande pas un troisième.

## C. Couverture

Les numéros sont ceux des tâches, sans « L5F ».

### C1. Exigences

| Exigence | Décision | Tâches | Exigence | Décision | Tâches |
|---|---|---|---|---|---|
| EX-F-01 | RETENUE | 215, 259, 260 | EX-U-09 | RETENUE, décidée le 27/12 | 232, 257 |
| EX-F-02 | RETENUE | 216, 251 | EX-U-10 | RETENUE | 218, 268, 269 |
| EX-F-03 | RETENUE | 225 | EX-U-11 | RETENUE | 142, 143, 246 |
| EX-F-04 | RETENUE | 193, 226, 263 | EX-U-12 | RETENUE | 158, 159, 160, 161 |
| EX-F-05 | RETENUE | 115, 229, 260 | EX-U-13 | RETENUE | 111, 112 |
| EX-F-06 | RETENUE | 222, 262 | EX-U-14 | RETENUE | 106, 107, 108, 109, 110, 195, 196 |
| EX-F-07 | RETENUE | 223 | EX-U-15 | RETENUE | 124, 125 |
| EX-F-08 | DIFFÉRENCIATEUR | 068, 233, 234 | EX-U-16 | RETENUE | 119, 121, 177 |
| EX-F-09 | RETENUE | 069, 235, 259 | EX-U-17 | RETENUE | 169 |
| EX-F-11 | RETENUE | 174, 217 | EX-U-18 | RETENUE | 061, 064, 118, 128, 247 |
| EX-F-12 | DIFFÉRENCIATEUR | 004, 239 | EX-U-19 | RETENUE | 163, 167, 168 |
| EX-F-13 | RETENUE | 061, 062, 063, 116, 117, 247 | EX-U-20 | RETENUE | 171, 181, 215, 242 |
| EX-F-14 | RETENUE, décidée le 27/12 | 164 | EX-U-21 | RETENUE | 129, 130, 131 |
| EX-F-15 | RETENUE | 110, 163 | EX-U-22 | RETENUE | 240 |
| EX-F-16 | DIFFÉRENCIATEUR | 022, 024, 165 | EX-U-23 | RETENUE | 241 |
| EX-F-17 | RETENUE | 024, 166 | EX-U-24 | RETENUE | 122, 123, 173 |
| EX-F-18 | RETENUE | 164, 170, 176, 178, 179, 248, 249, 255 | EX-U-25 | RETENUE | 172, 177 |
| EX-F-19 | RETENUE | 086, 105, 106 | EX-B-01 | RETENUE, décidée le 27/12 | 162, 258 |
| EX-F-20 | RETENUE | 022, 126, 127, 128, 255 | EX-B-02 | RETENUE | 162, 243 |
| EX-F-21 | RETENUE | 113 | EX-B-03 | RETENUE | 186, 228, 244 |
| EX-F-22 | RETENUE | 083, 134, 135 | EX-B-04 | RETENUE | 187, 219, 258 |
| EX-F-23 | RETENUE | 182, 183, 184 | EX-B-05 | RETENUE | 230, 252 |
| EX-F-24 | RETENUE | 185 | EX-B-06 | RETENUE | 195, 228 |
| EX-F-25 | RETENUE | 227 | EX-B-07 | RETENUE | 171 |
| EX-U-01 | RETENUE | 194, 220 | EX-B-08 | RETENUE | 175, 176, 254 |
| EX-U-02 | RETENUE | 220 | EX-B-09 | RETENUE | 167 |
| EX-U-03 | RETENUE | 221 | EX-B-10 | RETENUE | 162, 170, 187, 236, 244, 249, 250, 254, 261, 262 |
| EX-U-04 | RETENUE | 136, 137 | EX-B-11 | RETENUE | 197, 221 |
| EX-U-05 | RETENUE | 138, 139, 238 | EX-B-12 | RETENUE | 179, 180, 256 |
| EX-U-06 | RETENUE | 236, 237 | EX-B-13 | RETENUE | 188, 199, 245 |
| EX-U-07 | RETENUE | 140, 141 | EX-B-14 | RETENUE | 189, 215, 224 |
| EX-U-08 | RETENUE | 084, 231, 253, 261 |  | |  |

Sans tâche parce que rejetées par la synthèse (7) : EX-F-10, EX-F-26, EX-F-27, EX-F-28, EX-U-26, EX-U-27, EX-B-15. Leurs raisons sont dans `SYNTHESE.md` § 3.
Exigences retenues sans tâche : aucune.

### C1 bis. Ce que montre la maquette version 5

| Ce que l'on voit | Tâches | Ce que l'on voit | Tâches |
|---|---|---|---|
| Pastille de retard en jours ouvrés | 248, 249, 170 | Panneau bleu nuit et bouton or | 258 |
| Titres de groupe dont la somme égale le total | 255 | Trois chiffres, « Devis auto », « Calepinage » | 260 |
| Étape en cinq traits dans la liste | 252 | « Message préparé » à côté de WhatsApp | 259, 235 |
| Ronds à initiales | 250, 261 | Fil à ronds et ligne de temps | 262, 222 |
| Responsable « moi » et les autres | 251, 261 | « Annuler » en message flottant | 253, 231 |
| Rangée de vues, « Filtres », « Autres vues » | 163, 166, 167 | « Le reste de la fiche », table des matières | 263, 226 |
| Pied de liste : masquées, Tri, Colonnes | 164, 165, 167 | Bande des étapes de la fiche | 230 |
| Téléphone : une seule carte par groupe | 256, 179 | Téléphone : carte « La fiche », barre du pouce | 240, 241 |
| Carte de trois lignes, pictogramme de devis | 176, 254 | « ⋯ » et « Déplacer vers… » | 121, 177 |
| Couleurs, ombres et tailles par variables | 162, 258 | Tri « la plus urgente d'abord » | 164 |

### C2. Défauts de `comprendre/`, demandes D1 à D5, tâches CRXB

| Constat | Tâches | Constat | Tâches |
|---|---|---|---|
| Fiche C1 : la création perd trois informations | 134 | Écran 2.1 : fiche demandée deux fois | 142 |
| Fiche C2 : rafale d'essais après une panne | 140 | Écran 2.3 : repère surligné faux | 197 |
| Fiche C3 : vrai nom dans le code | 077, 078 | Écran 2.4 : textes et chiffres contraires | 196, 198, 229 |
| Fiche C4 : écritures à côté du moteur | 214 | Écran 2.6 : la note chassée | 194 |
| Fiche : échecs de lecture muets | 196 | Écran 2.7 : échec montré comme vide | 195 |
| Fiche : code mort et listes en double | 207, 208, 209, 211, 212, 213 | Écran 2.8 : la page glisse au clic | 221 |
| Fiche : seconde liste de canaux | 210 | Écran 2.9 : voile gris | 199 |
| Fiche : conflit vu seulement à la sortie | 004, 239 | Écran 3.1 : canal d'office, libellés collés | 183, 228 |
| Liste C1 : clavier du kanban et de la prévision | 119 | Écran 3.3 : « (+ 1 autre) » faux | 138 |
| Liste C2 : liste réduite à la page 1 | 105 | Écran 5.1 : recherche au téléphone | 180 |
| Liste C3 : conversion fausse | 113 | API 0.1 : délai de premier contact | 019, 020 |
| Liste C4 : sélection de lignes repliées | 122 | API 0.2 : deux recherches différentes | 061 |
| Liste C5 : recherche | 116, 117 | API 0.3 : portée de l'indicateur | 076 |
| Liste C6 : relecture complète après un geste | 111 | API 0.5 : import direct des ventes | 058 |
| Liste C7 : Échap en plein écran | 120 | API : rapprochement client lent | 026 |
| Liste C8 : retour à 200 lignes | 124 | API § 6 : mort et double | 027, 028, 029, 070, 071, 073, 157 |
| Liste C9 : canaux écrits en dur | 132, 133 | Modèle : territoires, deux ordres de repli | 073, 075 |
| Liste : lien `?lead=` muet | 109 | Demande D1 | 046, 264 |
| Liste : la prévision perd le jour | 114 | Demande D2 | 047 |
| Liste : montant du devis lu de deux façons | 115 | Demande D3 | 030, 031 |
| Liste : filtres sans nom, pas de ville | 166 | Demande D4 | 072 |
| Liste : vide et sans résultat confondus | 128 | Demande D5 | 032 |
| Liste : règles en double, code mort | 154, 155, 156 | CRXB2 : découpe des modèles | 051, 052, 053, 054, 055, 056, 057 |
| Écran 1.1 : totaux faux, code HTML affiché, 240 requêtes | 107, 126, 158 | CRXB3 : champs explicites | 065, 066, 067 |
| Écran 1.2 : légende de la carte collée | 187 | CRXB6 : frontière | 058, 059, 060 |
| Écran 1.3 : boutons sans mot ou recouverts | 168 | CRXB7 : registres et tests de la liste | 091, 092, 093, 094, 095, 096, 097, 098, 099, 100, 101, 102, 103, 104, 144, 145, 146, 147, 148, 149, 150 |
| Écran 1.5 : tri du score à l'envers | 169 | CRXB8 : découpe des vues | 037, 038, 039, 040, 041, 042, 043, 044, 045 |
| Écran 1.8 : page remplacée par une erreur | 108 | Demandes neuves du suivi (`fiche_bulk`, `urls`, `signaux`, adresse, menu) | 265, 266, 267, 268, 269, 270 |

Constats sans tâche, et pourquoi :

- `views.py` au-dessus de 2 000 lignes : réglé par S12 et S13, pas par une tâche propre.
- Trois mécanismes de vues enregistrées : la liste des clients et le module `uxviews` sont hors de ce chantier.
- Énergie écrite sur le lead et sur la fiche de site : assumé (DC12). Données parallèles (factures, équipements, pompe, visite) : aucune suppression sans l'accord de Reda, question 5 de la synthèse.
- `Lead.roof_type`, jamais écrit : à retirer un jour avec sa migration ; aucun effet à l'écran, donc pas de tâche ici.
- Le changement de responsable s'annule en kanban, pas en tableau : petit écart, à proposer à Reda avec E30.
- Calculs logés dans les sections (facture bimestrielle, conversion du véhicule électrique) : à reprendre avec le moteur, chez le propriétaire du devis.
- Première relance de la vie du lead : à la session « suivi ». L'ancienne note « huit relances posées à la création » n'est plus vraie depuis le 10/09/2026 (CKP2, `cadence_plan.py`) : la création ne pose que les étapes échues et la première à venir ; les suivantes naissent du résultat noté.
- CRXB1, 4 et 5 sont cochées. ALEA71 est construite. ADNV41 (édition d'un devis accepté par le Directeur) et CADV50 restent ouvertes dans `PLAN_AUDIT_LEAD.md` : non reprises ici.

## D. Ce qui n'a pas pu être vérifié

- Aucun test Django, vitest ou e2e n'a été lancé pour écrire ce fichier. Les défauts viennent de `comprendre/` et d'une lecture ciblée du code ; deux restent déduits du code seul : la rafale après une panne (E22) et l'enveloppe `error` (E21).
- Les noms du sélecteur et des services du suivi (D1, D2, D3, D5) n'existent pas encore : la session « suivi » les donnera.
- La PR 1752 est fusionnée (27/12/2026, `main` à `094de81818`). Les tâches des lots « levé » ont été écrites avant elle et n'ont pas toutes été relues sur le nouveau code : S11 et E35 le font, et corrigent ici ce qui a bougé.
- Avant sa fusion (tête `fabf906bb2`), la PR 1752 touchait aussi des fichiers de lots qui n'attendent pas : `cadence_plan.py` (S09) ; `cadence_views.py` (S09) ; `leads_doublons.py` (S08) ; `services.py` (S08) ; `tests_scission_golden.py` (S01, S02) ; `urls.py` (S09) ; `crmApi.js` (E16, E27) ; `stages.js` (E11, E12, E27, E29) ; `stages.test.mjs` (E03, E11, E12) ; `LeadWorkspace.jsx` (E01). Partir du `main` d'après la fusion.
- La cause des 240 requêtes à l'ouverture, et ce qui revient à la coque de l'ERP : mesuré, pas expliqué. E28 commence par ce relevé.
- Si « Nouveau lead », Express et Importer sont bien refusés par le serveur à un rôle sans droit : écrit « non vérifié » dans `ecran-liste.md`. S01 le montrera pour la création.
- L'envoi de 14 rapports `problemes-client` à l'ouverture d'une fiche, vu une fois : contenu non examiné.
- Le lien exact entre le panneau d'appel guidé et le journal d'appel : E46 commence par là.
- L'écart réel entre `total_ttc` et le total montré au client sur un devis à deux options : E11 le vérifie avant de corriger.
- La maquette version 5 a été corrigée après `VERDICT-V4.md` et n'a pas reçu de troisième verdict complet. En cas de désaccord, la maquette approuvée l'emporte sur les nombres écrits ici.
- Non dessinés dans la maquette, donc à montrer à Reda avec l'écran entier : la création d'un lead, la fenêtre du responsable, « Plein écran », les doublons, le client lié, le réglage des raccourcis, la vue par étape au téléphone.
- `TerritoireCommercial` en production : 0 ligne (compté en lecture seule le 27/12/2026, requête directe). L5F-075 peut donc retirer le modèle ; recompter juste avant la fusion du lot S24.
- Les objectifs « notre choix » (300 ms, 50 ms, 3 s, 20 requêtes, délais de E22) n'ont été confrontés à aucune mesure de production.
- Un vrai iPhone et le doigt sur une journée de travail : aucune session cloud ne peut le prouver. À faire par Reda ou une commerciale.

## E. Trouvé par les gels et leur relecture (27/12/2026), à planifier
Fusionnés : E01 (PR 1771), E02 (PR 1772), S01 (PR 1773, 14:13 UTC ; L5F-002 et L5F-005 restent ouvertes jusqu'à la PR de suite `s01b`). Verdict du relecteur : `C:/dev/taqinor-pile-revue/preuves-crm-fiche/verdict-pr-1772-1773.md` (hors dépôt).
Corrections de gel demandées aux sessions : comparaison des ensembles de clés dans `_ecarts` (PR 1773) ; captures par rôle étendues (L5F-005) ; liste des champs suivis écrite en clair (L5F-083, reste ouverte jusque-là).
Comportements actuels surprenants, figés tels quels, chacun à transformer en tâche DÉFAUT après accord sur la règle voulue :
- Après une sortie de « Signé », le journal dit le chantier défait mais la réponse le montre encore signé (`installations/selectors.py::installation_summaries_for_devis` ignore l'état annulé : sélecteur d'une autre application).
- Une opposition cochée à la création n'est pas inscrite au registre de consentement (`leads_creation.py::creer_lead_saisi`), alors que la modification l'inscrit (`fiche_ecritures.py`, l. 270-280). Trouvé par le relecteur des branches S05, S07, E19, E58.
- Carte de la vue par étape, « Marquer perdu » : la touche Espace est avalée par le glisser au clavier (« Trop cher » devient « Tropcher »).
- `?score=froid` ne filtre rien (seul « chaud » agit).
- Un lead perdu sort de la prévision même avec `?perdus=avec`.
- La boîte « Express » n'a pas de nom accessible et son titre garde un emoji.
- Corriger le délai de premier contact (lot S05) change par ricochet l'alerte Meta (`adsengine/alerts.py`, l. 418-456) : perdus et opposés n'y sont plus signalés. À dire dans la PR du lot.
- Règle de rangement précisée le 27/12 (relecteur du lot S03) : la garde `check_forme_code.py` interdit les façades de ré-export ; un lot de RANGEMENT réoriente donc les appelants vers le nouveau module au lieu de garder l'ancien chemin importable, et garde l'ancien nom de logger. Toute phrase « reste importable depuis l'ancien chemin » des lots S03 et suivants se lit ainsi.
- L5F-005 : la réponse masquée rend `null` et `pii_masked`, pas « ••• » ; le texte de la tâche se lit ainsi.
- L5F-111 et L5F-112, précision du 27/12 : une fusion de doublons, ou une action de masse sur plus de 25 leads, peut relire la liste UNE fois (moins coûteux que 25 relectures unitaires), à condition que la liste ne se vide jamais si cette relecture échoue. Tous les autres gestes ne relisent que le lead touché.
- Canaux (lot E18), restes à planifier : un canal d'origine supprimé reste proposé puis refusé par le serveur ; la fiche montre la clé brute d'un canal créé par la société au lieu de son libellé.
- Menu « ⋯ » partagé : entrées d'environ 32 px de haut, sous les 44 px voulus au téléphone ; à traiter dans les lots d'écran.
- Lot S03, restes hors périmètre : `webhooks.py` l. 900 importe encore par l'ancien chemin `crm/serializers.py` (exception C20 gardée ; fichier de l'entrée des leads, ni à cette campagne ni au suivi : à signaler à Reda en fin de campagne). `cadence_messages.py` et `cadence_selectors.py` : réorientés par la campagne suivi après la fusion de S03, l'exception se retire alors.
- Décisions de Reda du 27/12/2026 au soir (outil de question) : (1) L5F-075, supprimer la table `TerritoireCommercial` : confirmé, exception signée dans `scripts/exceptions_permanentes.yml`, table à recompter juste avant la fusion ; (2) L5F-198, nom du champ de facture : « selon la case », c'est-à-dire « Facture mensuelle (MAD/mois) » si l'été n'est pas différent, « Facture Hiver (MAD/mois) » s'il l'est ; les messages du serveur citent le libellé de l'écran.
- Décisions de Reda du 27/12/2026, 20 h (outil de question), devenues tâches DÉFAUT :
  - [x] **L5F-272** Prévision : avec « voir les perdus », les leads perdus apparaissent, grisés, et ne comptent dans aucun total. (file écran) Fini quand : test rouge avant, vert après ; sans l'option, aucun perdu ; les totaux sont identiques avec et sans l'option.
  - [x] **L5F-273** Filtre « score froid » : il montre les leads au score froid, comme « chaud » montre les chauds. (file écran, et serveur si le filtre y est lu) Fini quand : test rouge avant (aucun filtrage), vert après.
  - [x] **L5F-274** « Annuler » après un passage en Froid, comme pour les autres changements d'étape ; la sortie de « Signé » garde sa confirmation avant, sans annulation après. (file écran) Fini quand : test rouge avant, vert après ; l'annulation remet l'étape et le motif d'avant, sans relire la liste.
  - [x] **L5F-276** Filtre par score dans le panneau des filtres de la liste : deux choix, « chaud » et « froid » (décision de Reda du 28/12/2026, écart voulu à la maquette, qui n'a aucun filtre par score). (file écran, après L5F-273) Fini quand : test rouge avant, vert après ; le choix s'écrit dans l'adresse et se retrouve dans une vue enregistrée ; la liste ne se vide pas si le rafraîchissement échoue.
  - Décision de Reda du 28/12/2026 : en prévision, les leads opposés au démarchage restent grisés et hors des totaux, comme les perdus (livré avec L5F-272).
  - [ ] **L5F-277** DÉFAUT de test : `tests_scission_golden` → `ScissionGoldenEcrituresTests.test_roles`, scènes « ECR role … historique » : `.corps[0].field` et `.corps[1].field` s'échangent au hasard (`telephone` / `whatsapp`). Vu deux fois par la campagne suivi le 27/12, non reproduit à la relance. Cause supposée, à prouver : deux lignes d'historique de même horodatage sans ordre de départage. (file serveur) Fini quand : la cause est prouvée par un test qui la force ; l'ordre de l'historique est départagé (par l'identifiant) OU la capture ne dépend plus de cet ordre ; 20 passages de suite verts ; si l'ordre rendu par la route change, c'est dit comme changement de comportement et la capture est refaite.
  - [x] **L5F-278** `leads/sla-breach/` rend 6,4 Mo en 10,4 s sur l'ERP d'essai (948 fiches entières) pour une carte du cockpit qui montre un nombre et quelques noms (mesure de la campagne suivi, sa tâche L5S-225). (file serveur) Fini quand : la route rend un total et les N premières lignes réduites (identifiant, nom, date de création), filtrées par société et par portée du rôle ; test de budget de requêtes ET de taille de réponse ; la campagne suivi est prévenue à la fusion pour adapter sa carte ; aucun autre lecteur de la route n'est cassé (les lister d'abord).
  - [x] **L5F-279** Le serveur refuse l'enregistrement d'une fiche de lead fait sur une version dépassée (décision de Reda du 28/12/2026 : « le serveur refuse »). Le PATCH du lead porte la version lue (en-tête `If-Match` ou champ de version) ; si la fiche a changé entre-temps, réponse 409 qui nomme les champs changés et rend leur valeur actuelle ; rien n'est écrit. (file serveur) Fini quand : test rouge avant (la seconde écriture écrase la première), vert après ; une écriture sans version reste acceptée tant que l'écran n'envoie pas la version (aucun appelant cassé : les lister d'abord, dont le webhook, l'assistant, les actions en masse) ; filtre société et portée du rôle inchangés ; budget de requêtes tenu.
  - [ ] **L5F-280** L'écran de la fiche envoie la version lue et traite le refus : « Cette fiche a été modifiée par quelqu'un d'autre », le champ fautif est désigné, la nouvelle valeur est montrée et ce que la commerciale a tapé est gardé pour qu'elle le remette. Remplace les corrections du moteur d'enregistrement (E20 à E23, `draftCore.js`, `useLeadDraft.js`), à simplifier en conséquence. (file écran, après L5F-279) Fini quand : test rouge avant, vert après ; aucune perte silencieuse dans le scénario « deux onglets, même champ » rejoué sur l'ERP d'essai.
  - [x] **L5F-281** DÉFAUT : `frontend/src/features/crm/ScoreBadge.jsx` l. 14 attend `Tiede`, le serveur envoie `Tiède` : les leads tièdes sont peints en froid (déjà dans main). (file écran, groupe 02) Fini quand : test rouge avant, vert après ; les trois scores ont chacun leur pastille.
  - [x] **L5F-282** DÉFAUT : une dizaine d'écritures modifient un lead par mise à jour directe en base sans faire monter `lock_version` (répartition des leads, identité du client, deux tâches de fond, deux actions sur les référentiels, la fiche d'exemple, un fichier de la cadence) : après elles, un enregistrement fait sur une fiche périmée passe quand même, et le refus de L5F-279 ne protège pas. (file serveur ; le fichier de la cadence est signalé à la session suivi, pas modifié) Fini quand : liste exacte des chemins (fichier, ligne) au cahier ; chacun fait monter la version ou est justifié par écrit ; un test par chemin, rouge avant, vert après.
  - [x] **L5F-283** DÉFAUT : `crm/serializers_lead.py::LeadSerializer.get_chatter_recent` (l. 1478) et `fiche_selectors.py::lead_chatter_envelope` trient le journal par `('-pinned', '-created_at')` sans départage : deux lignes du même instant changent d'ordre d'un affichage à l'autre (jumeau de L5F-277). (file serveur) Fini quand : tri départagé par `-id` ; test rouge avant, vert après ; captures qui bougent listées.
  - [ ] **L5F-284** DÉFAUT (recette du 28/12 sur l'ERP d'essai, constat R-01) : un lead SIGNÉ affiche le montant d'un brouillon plus récent au lieu de celui du devis accepté (deux cas vus : montant affiché plus de quatre fois inférieur au montant accepté dans l'un). La règle « le devis le plus récent ni refusé ni remplacé » (L5F-113 à 115) doit préférer le devis ACCEPTÉ quand il existe. D'après le code, les totaux du pipeline et la prévision suivent la même règle : à vérifier. (file serveur puis écran) Fini quand : test rouge avant, vert après : lead signé avec un brouillon postérieur → montant, statut et référence du devis accepté, sur la liste, le kanban, la fiche, les totaux et la prévision ; un seul endroit porte la règle.
  - [ ] **L5F-285** DÉFAUT (même recette, R-03) : sur téléphone (390 × 844), la zone de note de la fiche descend de 591 à 977 px pendant le chargement et sort de l'écran ; sur ordinateur elle ne bouge pas (L5F-194 prouvée sur ordinateur seulement). (file écran) Fini quand : 0 px de déplacement à 390 × 844, mesuré sur l'ERP d'essai, 9 ouvertures.
  - [ ] **L5F-286** DÉFAUT mineur (même recette, R-02) : « ville » reste dans « À compléter » après le rattachement à une ville voisine. (file écran) Fini quand : test rouge avant, vert après.
  - [ ] **L5F-287** À VÉRIFIER (même recette, non reproduits à coup sûr) : recherche sans résultat sur un lead existant ; « Aucune activité » affiché pendant le chargement du journal ; la liste des leads plante sur téléphone (vu 2 fois). (file écran) Fini quand : chaque point est reproduit avec ses gestes ou écarté par écrit ; un défaut confirmé devient sa propre tâche.
  - [ ] **L5F-288** DÉFAUT : `crm/motifs-perte/`, `crm/tags/` et `crm/canaux/` font une à deux requêtes PAR LIGNE pour le champ « en usage » (`crm/serializers_referentiels.py` l. 12-37 et 71-73 : relecture de la société puis un comptage des leads par ligne, sans index) : 68 requêtes pour 30 motifs, 41 pour 17 tags, 23 pour 8 canaux (mesuré en local le 28/12). (file serveur) Fini quand : un seul comptage groupé par référentiel, filtré sur la société de l'utilisateur ; test de budget : même nombre de requêtes avec 5 et 50 lignes ; réponses identiques (captures inchangées). Les 5,6 s vues sur l'ERP d'essai ne sont PAS expliquées par ce seul défaut (0,2 s en local) : relever là-bas le temps de la route appelée seule avant de conclure.
  - [ ] **L5F-289** DÉFAUT hors CRM, pour le plan transverse (`core`) : `core/champs_plateforme.py::VerrouOptimisteMixin.save` calcule le nouveau numéro de version depuis la copie en mémoire : deux copies lues à la version v écrivent toutes deux v+1, et un numéro déjà servi est réécrit (confirmé par lecture le 28/12 ; figé par un test du CRM qui décrit le défaut). À reporter dans `docs/plans/PLAN_AUDIT_TRANSVERSE.md` ; ne pas corriger dans cette campagne. Fini quand : la tâche existe au plan transverse avec ce texte ; à sa correction, l'assertion du test CRM est inversée.
  - [x] **L5F-290** Test instable `apps.crm.tests_webhook_demande_rdv::test_limite_par_cle` (« 201 != 429 ») : la limite compte par minute d'horloge, deux envois à cheval sur un changement de minute passent tous les deux ; il a fait rejeter une PR verte de la file le 28/12. Heure figée dans le test seulement, `webhooks.py` inchangé. (file serveur, groupe 01) Fini quand : rouge reproduit en plaçant les deux envois à cheval sur une minute, vert avec l'heure figée, trois passages de suite.
  - Décision du 28/12 (point de cahier, orchestrateur) pour L5F-284 : un lead qui a un devis accepté affiche le devis accepté LE PLUS RÉCENT, jamais une somme ; sans devis accepté, la règle actuelle.
  - [ ] **L5F-291** DÉFAUT (demande du suivi, L5S-252) : dans `frontend/src/features/crm/module.config.jsx`, « Cockpit d'équipe » et « Attribution des leads » sont montrés au Commercial simple et aux deux techniciens, qui n'y trouvent que « Vous ne dirigez aucune équipe commerciale ». Ne les montrer qu'à ceux pour qui la page a un contenu : la condition vit au serveur (`crm/cockpit_equipe.py` l. 59, `crm/dispatch.py` l. 290, 738, 751 : administrateur, responsable de l'équipe ou de son département ; pour l'Attribution, aussi membre d'une équipe active « À prendre », donc un Commercial simple peut y avoir un contenu) et le profil `/auth/me/` n'en porte rien : une règle par rôle serait fausse. D'abord la file serveur (deux booléens `cockpit_equipe_visible` et `attribution_leads_visible`, une seule fonction du CRM), puis la file écran. Fini quand : test par rôle, rouge avant, vert après ; l'accès direct par l'adresse reste refusé proprement ; aucun autre rôle ne perd une entrée.
  - [ ] **L5F-292** DÉFAUT (demande du suivi, L5S-247) : après « joint » puis « Annuler » d'une étape, `Lead.first_contacted_at` (posé par `crm/leads_premier_contact.py` l. 28) n'est jamais remis à vide : le délai médian de premier contact reste faux. Exposer une fonction du CRM qui le vide quand le geste annulé est celui qui l'a posé et qu'aucun autre contact n'existe ; le suivi l'appelle depuis `cadence_touche.annuler_touche_relance`. (file serveur) Fini quand : test rouge avant, vert après : annuler le seul contact vide le champ ; un second contact existant le garde ; nom et signature donnés à la session suivi. **Élargie le 28/12 (L5S-264 du suivi)** : la même date fausse aussi `premier_contact.mediane_minutes`, `dans_le_delai`, `plus_longue_attente_heures` et `exceptions.premier_contact_hors_delai` (`crm/leads_selectors.py` l. 178-185) : une fiche jamais appelée, cliquée « joint » par erreur puis annulée, sort de la liste « hors délai ». Fini quand, en plus : un test pose « joint », annule, et retrouve les quatre valeurs et la fiche dans « hors délai » comme avant le clic.
  - [ ] **L5F-293** DÉFAUT (hors fichiers du CRM → plan du propriétaire de `apps/reporting`) : `reporting/pipeline.py::_lead_value` (l. 113, 127) prend le DERNIER devis du lead, même brouillon ou refusé. Un lead signé suivi d'un brouillon compte au montant du brouillon dans « gagnés » (l. 342), l'entonnoir (`commercial.py` l. 131) et « Mes équipes » (`crm/clients_selectors.py` l. 457). Défaut antérieur à la campagne. Fini quand : ces trois chiffres lisent la règle unique du devis retenu (`crm/devis_retenu.py`, par un sélecteur du CRM) ; test rouge avant, vert après ; liste à blanc des totaux qui changent.
  - [ ] **L5F-294** L'écran lit le drapeau `retenu` servi par le serveur sur chaque ligne de `devis[]` (L5F-284) au lieu de choisir lui-même dans `frontend/src/features/crm/stages.js::devisRetenu` (l. 184/191). (file écran, après fusion du lot serveur) Fini quand : la fonction de l'écran ne contient plus de règle de choix ; test : lead signé puis brouillon plus récent → montant de l'accepté, en liste, en carte et en fiche.
  - [ ] **L5F-295** DÉFAUT rare : quand une V2 signée est désacceptée à la sortie de « Signé », la V1 remplacée reste au statut « accepté » (`crm/fiche_funnel.py::desaccepter_devis_du_lead`, l. 123) : le CRM afficherait son montant sans vente en vigueur. Réglé par la règle « en vigueur » de L5F-284 si elle exclut un devis remplacé dont le remplaçant n'est plus accepté ; sinon à traiter ici. (file serveur) Fini quand : test du cas, rouge avant, vert après.
  - [x] **L5F-296** DÉFAUT (demande du suivi, L5S-263) : une mise au Froid faite à la main n'écrit pas la ligne que lit le contrôle du suivi (`crm/controle_listes.py` l. 15-39) : « Fiches passées au Froid » ne montre que celles du moteur. Les quatre chemins du CRM (`serializers_lead.py` l. 1249, `fiche_bulk.py` l. 533, `fiche_api_publique.py` l. 166, `liste_froide.py` l. 373) passent TOUS par `crm/fiche_funnel.py::parquer_lead` (l. 702) : un seul appel, dans cette fonction, au service que le suivi exposera (`noter_mise_au_froid(lead, user, *, raison, origine)`), y compris quand `journal=False`. Le cinquième chemin (`apps/ventes/domain/recouvrement.py` l. 1127) appartient aux ventes : à vérifier s'il passe par `parquer_lead`, sinon tâche chez son propriétaire. Fini quand : un test par chemin du CRM passe une fiche au Froid et retrouve la ligne lue par le contrôle, avec la raison et l'origine ; rouge avant. Attend le service du suivi. **Précisé le 28/12 avec le suivi** : le service existe déjà dans main, `crm/cadence_reperes.py::journaliser_mise_au_froid(lead, raison, body='')` (l. 290) ; pas de paramètre `origine`. `parquer_lead` l'appelle avec la raison reçue, derrière un mot-clé `ligne_controle=True` (le moteur du suivi passera `False` à ses quatre appels, dans sa PR suivante). La ligne s'écrit pour un geste d'une personne sur une fiche, y compris une fiche créée directement au Froid (`journal=False`) ; elle ne s'écrit PAS pour un import en masse ni une reprise de données : le lot dit quel appelant est lequel. À livrer avec : la liste fermée des valeurs de `raison` passées par les chemins manuels, donnée au suivi pour ses libellés. PRÉCISIONS DU 28/12 (elles l'emportent sur ce qui précède) : le mot-clé `ligne_controle` vaut `False` par défaut et seuls les gestes d'une personne passent `True` (fiche, action groupée, liste froide, écriture unitaire de l'API publique) ; l'import en masse (`apps/publicapi/bulk.py` l. 310, une ligne, exception écrite) passe `False` ; une fiche CRÉÉE directement au Froid n'écrit aucune ligne ; le recouvrement automatique n'en écrit aucune (boucle sans plafond lancée par `ventes.expire_stale_devis`, rafale possible ; limite acceptée par le suivi, L5S-270) ; un test tient la liste des appelants « geste » ; `selectors.py::libelle_raison_froid(code)` rend le libellé pour le suivi.
  - [ ] **L5F-297** DÉFAUT (demande du suivi, L5S-265) : `frontend/src/api/crmApi.js` l. 180-183, `reporterRelanceEtape` reconstruit le corps et jette `note`, alors que le serveur la reçoit (500 caractères au plus, refus 400 `erreurs.note`). Forme voulue : `(id, { rappel_le, rappel_heure, mode, note })`, corps inchangé quand la note est vide, `...(note ? { note } : {})` sinon. Fini quand : un test montre le corps envoyé avec et sans note (identique à aujourd'hui sans note) ; rouge avant. File écran, groupe écran 03.
  - [x] **L5F-298** MANQUE (décision du fondateur du 28/12) : la colonne « Dernier contact » est sortie des colonnes montrées d'emblée parce que la liste ne sert pas cette date. Servir par lead la date du dernier contact réel (appel, message, visite ; pas une note) dans la réponse de la liste, sans requête par ligne, puis remettre la colonne par défaut sans toucher aux choix de colonnes déjà enregistrés. Fini quand : un test serveur donne la date pour un lead contacté et `null` pour un lead jamais contacté, le budget de requêtes de la page 1 ne bouge pas, et un test d'écran montre la date ou « Jamais ». File serveur puis file écran.
  - [ ] **L5F-299** MANQUE : la nouvelle liste n'appelle pas la route des compteurs (`leads/compteurs`, fusionnée puis annulée dans `main` par eb7d54fb46) ; les nombres de fiches masquées et les compteurs de vues qui en dépendent manquent. Remettre la route (annuler l'annulation, refusionner la branche ne fait rien), avec les bornes de ses paramètres dans le schéma d'API (le fuzz essaie `page=0`), `core.tests.test_action_permissions` et le budget de requêtes rejoués, puis brancher l'écran. Fini quand : « N fiches masquées » affiche un nombre servi, test serveur et test d'écran verts, rouge avant. PARTIELLE après la PR 1817 : par `?view=`, le nombre est calculé par l'écran après 20 à 24 s : servir le compte « perdue ou opposée ».
  - [x] **L5F-300** DÉFAUT À CONFIRMER (figé tel quel par la capture `sla/GET_leads_sla-breach.json`) : une fiche vieille de 9 jours porte encore la raison de score « Lead récent » (+7). Lire la règle du score, dire à partir de quel âge un lead n'est plus « récent » et si 9 jours est voulu ; correction seulement après décision. Fini quand : la règle est citée avec fichier:ligne et soit un test fige le seuil voulu, soit une question est posée au fondateur. DÉCISION DE REDA DU 31/12/2026 : garder les points, corriger le mot (« Dernier échange il y a N jours » ; « Créé il y a N jours, jamais contacté »).
  - [x] **L5F-301** DETTE : les libellés des raisons de mise au Froid vivent en deux listes tenues à la main (`apps/crm/models.py` l. 299-315, `frontend/src/features/crm/raisonsFroid.js`), identiques aujourd'hui. Un contrôle compare les deux et rougit au premier écart (`plus_tard_date` n'existe que côté serveur : exception nommée). Fini quand : le contrôle est dans la CI et rougit sur un libellé modifié d'un seul côté.
  - [x] **L5F-302** MANQUE DE TEST (relecture de la PR 1806, pour L5F-280) : le refus 409 nomme les champs ENVOYÉS qui diffèrent de la fiche (`serializers_lead.py::_champs_changes`), pas ceux que l'autre personne a changés. Figer ce cas : A change la ville, B envoie un nouveau nom avec l'ancienne version → le 409 nomme le nom. L'écran de L5F-280 dit « la fiche a changé depuis l'ouverture » sans attribuer le changement. Fini quand : le test serveur existe et le texte de l'écran est vérifié par un test.
  - [x] **L5F-303** ÉCART À LA MAQUETTE (mesure de densité, 28/12) : dans la vue « Par étape » à 1440 × 900, la première carte commence 355 px sous le haut de la fenêtre ; la maquette (261) plus l'en-tête de l'ERP (53) donne 318 avec 4 px de tolérance : 33 px de trop. Piste non mesurée : la marge intérieure de 2 rem de la zone de contenu de l'ERP. Mesurer d'où viennent les 33 px sur l'ERP d'essai, puis les retirer pour la seule page des leads, dans les feuilles de la liste, sans toucher `components/layout`. Fini quand : le test de `e2e/leads-density.spec.js` sur l'en-tête de la vue « Par étape » est vert avec son plafond de 318, et une capture à 1440 à côté de la maquette le montre. Mesuré sur l'ERP d'essai le 28/12 à 1440 × 900 : première carte à 283 px ; en-tête de l'ERP 0-52, marge 52-68, en-tête de la liste 68-124, rangée de vues 142-182, tableau à 208, en-tête de colonne 216-278 (le 355 venait de l'écran simulé : refaire la mesure du test sur un vrai serveur avant de corriger).
  - [x] **L5F-304** MESURE SANS SOURCE (28/12) : le test au doigt de `e2e/leads-density.spec.js` garde ses seuils de l'ancien écran (carte ≤ 112 px, 4 cartes visibles) et est attendu rouge en nocturne : cartes de 138 et 181,5 px mesurées sur écran simulé. Regarder ce que contient la carte de 181 px sur l'ERP d'essai au format téléphone, vérifier si la maquette montre la vue « Par étape » au doigt ; puis soit corriger la carte, soit fixer le seuil depuis la maquette ou une décision de Reda. Fini quand : le test est vert avec un seuil dont la source est citée dans la spec. Mesuré sur l'ERP d'essai le 28/12 (1 579 leads, 390 × 844) : cartes de 138 px (858 cartes), 156 (598), 158 (107), 150 (10), 154 (1), 168 (1), 176 (4) ; la plus haute porte un nom long, la ville, le téléphone, « Renseigner la facture », « Devis en brouillon » et le responsable. DÉCISION (01/01/2027) : plafond de carte 188 px déduit de la maquette ; le plancher « 4 cartes au doigt » est retiré.
  - [x] **L5F-305** DÉFAUT (essai du 28/12 sur l'ERP d'essai, `C:/dev/taqinor-pile-revue/preuves-crm-fiche/essai-liste.md`) : dans la fiche, « Journaliser » : le bouton « Enregistrer » est hors d'atteinte à la souris à 1440 × 900 (le clavier marche). Fini quand : à 1440 × 900 et à 1366 × 768 le bouton est visible et cliquable sans défilement caché, prouvé par une capture et un test de rendu.
  - [x] **L5F-306** DÉCISION NON TENUE (essai du 28/12 sur l'ERP d'essai, `C:/dev/taqinor-pile-revue/preuves-crm-fiche/essai-liste.md`) : un changement d'étape en masse (barre de sélection, « Déplacer vers… ») n'offre pas « Annuler », alors que Reda a répondu « Oui, avec Annuler » ; sur une carte seule, « Annuler » marche. Fini quand : après un déplacement en masse, « Annuler » remet chaque fiche à son étape d'avant, test à l'appui, et le cas du Froid suit L5F-274.
  - [x] **L5F-307** À TRANCHER PAR REDA (essai du 28/12 sur l'ERP d'essai, `C:/dev/taqinor-pile-revue/preuves-crm-fiche/essai-liste.md`) : la page s'ouvre sur la vue « Par étape » à toutes les tailles (`DEFAULT_VIEW = 'kanban'` dans `urlFilters.js`), téléphone compris, où « Liste » est rangée dans « ⋯ » ; la maquette du téléphone montre la liste sur une ligne. Changer la vue d'ouverture change un comportement : question à poser (recommandation : liste au téléphone, vue actuelle au bureau), puis construire. Fini quand : la décision est écrite ici et un test fige la vue d'ouverture par taille. DÉCISION DE REDA DU 31/12/2026 : la liste au téléphone, « Par étape » au bureau ; une vue choisie par la personne reste gardée.
  - [x] **L5F-308** MESSAGE INCOMPRÉHENSIBLE (essai du 28/12 sur l'ERP d'essai, `C:/dev/taqinor-pile-revue/preuves-crm-fiche/essai-liste.md`) : mettre au Froid un lead jamais contacté est refusé (409) avec « aucun parcage à 0 touche ». Réécrire le refus en clair, avec ce qu'il faut faire (noter un premier contact, ou choisir une raison qui ne demande pas de contact), affiché sous le champ. Le texte vient du serveur : vérifier à qui appartient le fichier avant d'y toucher. Fini quand : le message affiché est lu et compris sans connaître le code, test à l'appui.
  - [x] **L5F-309** DÉFAUT (essai du 28/12 sur l'ERP d'essai, `C:/dev/taqinor-pile-revue/preuves-crm-fiche/essai-liste.md`) : dans les filtres du téléphone, un montant « 27 552 800 MAD » s'affiche sans libellé. Fini quand : le chiffre porte son libellé ou disparaît, capture à 390 × 844.
  - [x] **L5F-310** PERFORMANCE (essai du 28/12 sur l'ERP d'essai, `C:/dev/taqinor-pile-revue/preuves-crm-fiche/essai-liste.md`) : au téléphone, la vue « Par étape » monte toutes les cartes d'un coup (1 579 sur l'ERP d'essai), alors que le bureau en monte 4 par colonne avec « Voir les suivantes ». Fini quand : le téléphone ne monte qu'un nombre borné de cartes par colonne, test à l'appui. DÉCISION (01/01/2027, ordre de Reda du 01/08/2026) : 20 cartes au doigt puis les suivantes au défilement, sans bouton.
  - [x] **L5F-311** PERFORMANCE (essai du 28/12 sur l'ERP d'essai, `C:/dev/taqinor-pile-revue/preuves-crm-fiche/essai-liste.md`) : la liste met 71 à 82 s à se charger en entier pour 1 579 leads sur le poste d'essai (32 pages de 50, trois à la fois, réglage voulu de `crmSlice.js`), et les retards n'apparaissent qu'à la fin parce que le tri par urgence se fait dans le navigateur. Vraie correction côté serveur : servir la liste déjà triée par urgence (et, si possible, la seule vue demandée), pour que la première page montre les retards. Mesurer d'abord la durée en production (lecture seule). Fini quand : la première page affichée contient les fiches les plus urgentes, test serveur à l'appui, et la durée d'ouverture est mesurée avant et après.
  - [x] **L5F-312** À VÉRIFIER (second essai du 28/12 sur l'ERP d'essai, `C:/dev/taqinor-pile-revue/preuves-crm-fiche/essai-liste-b1.md`) : à 23 h 21 UTC la liste affichait « Aujourd'hui 0 / En retard 613 », contre 235 / 378 deux heures plus tôt. Chercher à quelle heure le jour bascule (heure du serveur, UTC, ou heure du Maroc) dans le calcul des vues « Aujourd'hui » et « En retard », côté serveur et côté écran, et si les deux s'accordent. Même essai, défaut mineur : en vue « Liste », un cadre blanc sans un mot s'affiche 1 à 2 s avant la première page. Fini quand : la règle de bascule du jour est écrite ici avec le fichier et la ligne, un test la fige à l'heure du Maroc, et le cadre vide porte un mot ou un squelette. RÈGLE DE BASCULE (écrite le 01/01/2027) : le jour bascule à minuit, heure du Maroc. Serveur : `backend/django_core/core/dates.py:44` et `:65`, utilisé à `apps/crm/leads_selectors.py:777`. Écran : `views/groupesUrgence.js:26`, `:33`, `:64`. Restent sur la date de l'appareil, hors de cette tâche : `CallLogPopover.jsx:53`, `SigneDialog.jsx:86`, `ForecastView.jsx:83`.
  - [x] **L5F-275** `webhooks.py` l. 900 : réorienter cette SEULE ligne d'import vers le nouveau module des sérialiseurs (autorisé par Reda pour cette ligne, rien d'autre dans le fichier), puis retirer l'exception C20 correspondante. (file serveur, avec ou après S03)
- `prochaine_touche_at` reste daté après la sortie de « Signé ».
- Les refus 409 portent tantôt le code `state_conflict`, tantôt `api_error`.
- Supprimer ou épingler n'écrit rien au journal.
- Sans le droit `client_pii_voir`, les coordonnées saisies à la création sont perdues sans message ; la réponse porte `null` + `pii_masked` (le texte de L5F-005 disait « ••• »).
- `ne_plus_contacter`, `lien_maps`, `ville_reference` saisis à la création ne sont pas enregistrés (couvert par E19).
- « Modifiée ailleurs » n'empêche pas l'enregistrement automatique d'écraser l'autre personne (couvert par E47, à vérifier).
- En panne réseau, l'envoi se répète sans fin (couvert par E22).

