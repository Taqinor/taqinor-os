# Lot 5 — ce que les réponses du 01/01/2027 débloquent

Décisions : `docs/claude-memory/accueil-approbations-decisions-l5.md`. Exigences : `recherche/SYNTHESE-RECHERCHE.md` § 5 (tes identifiants
seulement). Existant : `inventaire/I1-accueil.md`, `inventaire/I2-approbations.md`. Images attendues : `maquettes/*.html` et `maquettes/captures/`.

Règles communes : touche SEULEMENT les fichiers de ta lane. Rien dans `frontend/src/ui/`, `components/layout/`, la navigation Ventes, ni dans
`apps/ged`, `apps/installations`, `apps/crm`, `apps/visites`, `apps/taches`, `core` : lis leurs `selectors`/`services`, et si une modification y est
nécessaire, dis-le. Société et acteur toujours posés par le serveur ; lecture d'une autre app par ses `selectors`, écriture par ses `services`.
Test rouge montré, puis vert, pour chaque point. Libellés en français avec accents, sans jargon, montants en DH. Aucune dépendance nouvelle. Un
commit par point, `À PROUVER À L'ÉCRAN` dans le message d'un changement visible. Pas de push. Pas de nouveau fichier de test si un voisin convient
(`python scripts/check_test_placement.py`), code conforme à `python scripts/check_forme_code.py`.
Une donnée que nous n'avons pas n'est jamais inventée : champ `null`, rien à l'écran.

**Tests serveur ici** (Postgres 16 et Redis tournent déjà ; ne les arrête pas). Depuis `backend/django_core` de TON arbre :
`S=/tmp/claude-0/s/342143190987/scratchpad; . $S/env.sh; export DJANGO_SETTINGS_MODULE=tset PYTHONPATH=$S/cfg TDB=test_<ta_lane>; $S/v311/bin/python manage.py test --noinput <modules>`
(base construite depuis les modèles, sans migrations : une migration se vérifie par `makemigrations --check --dry-run` avec `DJANGO_SETTINGS_MODULE=erp_agentique.settings.dev`).

## Contrat serveur ↔ écran (figé ; un écart se signale, il ne s'improvise pas)

`GET reporting/approbations-en-attente/?vue=a_decider|mes_demandes|decidees` (défaut `a_decider`) ; les filtres et tris actuels restent.
Réponse : `{items, total, sla_jours, vue, voit_tout}` ; `voit_tout` = vrai pour le Directeur.
Chaque ligne garde ses clés actuelles et ajoute :
- `source` peut valoir `demande_libre` (en plus de `automation`, `ged`, `installations`, `workflow`) ;
- `peut_decider` (bool) ; `motif_blocage` (phrase ou `null`) quand elle ne peut pas l'être par ce compte ;
- `ma_demande` (bool : j'en suis le demandeur) ;
- `passe_outre` (bool : ma demande, que je décide en Directeur ; l'écran demande le motif, obligatoire, avant d'envoyer l'accord) ;
- `au_nom_de` (`{id, nom}` ou `null`) : je la décide comme suppléant de cette personne ;
- `irreversible` (bool) et `effet` (phrase ou `null`) : ce qui part aussitôt approuvé et ne se défait pas ;
- `complement_possible` (bool : demandes libres seulement).
- En `mes_demandes` et `decidees` : `etat` (`en_attente` | `approuvee` | `refusee` | `complement`), `decide_par`, `decide_le`, `motif`,
  `attend` (noms de qui doit décider, liste, `[]` si inconnu). Décidées : 60 derniers jours.
`a_decider` ne sert que ce que ce compte peut décider (directement ou comme suppléant) ; le Directeur reçoit tout ce qui est en attente, et sa
propre demande y est avec `ma_demande: true`.

`GET reporting/approbations-en-attente/<source>/<id>/` : la fiche. La ligne, plus `champs` (`[{libelle, valeur}]`), `message` (texte du demandeur ou
`null`), `pieces` (`[{nom, url}]`), `alertes` (`[texte]`), `historique` (`[{quand, texte}]`), `lien` (écran d'origine ou `null`). 404 si ce compte
ne voit la ligne dans aucune vue.

`POST …/decider/` : corps inchangé. Directeur sur sa propre demande : sans accord, **409** marqué `passe_outre: "directeur"` par
`core/passe_outre.py` ; avec l'en-tête et `motif_passe_outre` non vide, la décision passe et laisse « Passe-outre du directeur » au journal. C'est le
dialogue commun existant qui s'affiche ; on ne le réécrit pas. En lot, sa propre demande est rendue en échec : « à décider seule, avec un motif ».
`POST …/complement/` : `{id, motif}` pour une demande libre.

`GET reporting/a-traiter/` : `{lignes: [{cle, n, en_retard, precision, lien}], non_charge: [cle]}`. `cle` parmi `approbations`, `relances_retard`,
`relances_jour`, `visites`, `taches`. `n` = entier = longueur de la liste que `lien` ouvre pour CE compte. Une famille à 0 n'est pas servie ; une famille
en panne va dans `non_charge`, les autres restent. `precision` : une phrase (la plus ancienne, la prochaine) ou `null`.

## Lane 5A — droits de la boîte, serveur (opus)
Fichiers : `apps/reporting/approbations.py`, un module neuf `apps/reporting/approbations_droits.py`, `apps/automation/services.py` et `selectors.py`,
`apps/notifications/views.py` (`attention_summary` seulement), tests voisins.
1. **H4, A2** : vue `a_decider`, `peut_decider`, `motif_blocage`, `voit_tout`. La règle de chaque source se lit chez elle (palier, séparation des
   tâches, approbateur désigné, droit `approuver_demande_achat`) ; écris un prédicat par source SANS effet de bord (ni journal ni exception) et un test
   croisé : pour chaque rôle et chaque source, `peut_decider` = le résultat réel de `decider/`. Le compteur de `attention_summary` = le nombre de
   lignes décidables.
2. **H6, A1** : source `demande_libre` (lecture par un sélecteur neuf de `automation`, décision par `decide_request`), lot compris, avec le rang et
   « déjà décidée par moi » respectés ; une demande au complément quitte la file.
3. **H5** : suppléant. Pour `automation`, `workflow` et `demande_libre` : il voit et décide ce que le délégant pourrait décider, la décision est notée
   « au nom de » (`decide_step` et `decide_request` savent déjà le garder ; pour `automation`, dans le journal existant, sans champ neuf). JAMAIS sa propre
   demande, JAMAIS une demande du délégant lui-même. Aujourd'hui `decide_request` prend le DEMANDEUR pour délégant : corrige, c'est le DÉCIDEUR absent qui
   délègue. `ged` et `installations` refusent encore dans leur service : n'affiche rien de décidable là, et donne-moi le texte de la tâche à écrire.
4. **H7** : Directeur sur sa propre demande, selon le contrat (`core.passe_outre`). L'Administrateur garde son comportement actuel. `ged` et
   `installations` : même remarque qu'au point 3.

## Lane 5B — la bande, serveur (sonnet)
Fichiers : module neuf `apps/reporting/a_traiter.py`, `apps/reporting/urls.py` (une ligne), tests voisins.
1. La route ci-dessus. Chaque famille passe par le sélecteur QUI SERT DÉJÀ la liste que `lien` ouvre, avec les mêmes paramètres que l'écran par défaut pour ce
   compte ; test d'égalité entre `n` et la longueur réelle de la liste, par famille. Un compte sans le droit d'une famille ne la reçoit pas.
   `approbations` : appelle `approbations_droits.compter_a_decider(user)` (livrée par 5A ; en attendant, import local et test simulé, dis-le).
2. Panne d'une source : test qui met chacune en erreur à son tour.
3. Requêtes bornées : nombre de requêtes SQL constant quel que soit le nombre de lignes (test).

## Lane 5C — la boîte, écran (sonnet)
Fichiers : `frontend/src/pages/approbations/` (découpe `ApprobationsPage.jsx` en fichiers du même dossier), `frontend/src/api/reportingApi.js` (ajouts).
1. **H4, H6** : onglets « À décider (n) », « Mes demandes », « Décidées », « Délégations » ; l'onglet des demandes libres disparaît, « Nouvelle demande » reste
   offert dans « Mes demandes ». Aucun bouton sur une ligne que `peut_decider` refuse ; `motif_blocage` est écrit à la place.
2. **H8** : après « Approuver », la ligne laisse place à « Approuvé · Annuler » pendant 8 s ; l'appel au serveur part à la fin du délai, ou aussitôt
   si l'on quitte la page ou l'onglet (jamais perdu) ; « Annuler » n'envoie rien. Échec à l'envoi : la ligne revient avec la raison. Clavier et lecteur
   d'écran compris. `irreversible` et lot : une confirmation qui nomme l'effet, le montant et la personne, sans délai ensuite.
3. **H10, A17** : la fiche (volet au bureau, feuille au téléphone), boutons toujours visibles, « Demander un complément » si `complement_possible` ;
   `/approbations/<source>/<id>` ouvre la fiche.
4. **H5** : bandeau « Vous remplacez … du … au … » et étiquette « Au nom de … » ; le formulaire de délégation exige la date de fin.

## Lane 5D — l'accueil, écran (sonnet)
Fichiers : `frontend/src/pages/home/`, `frontend/src/lib/apps/useAppBadges.js`, `frontend/src/api/reportingApi.js` (ajouts),
`frontend/src/features/reporting/module.config.jsx` (ajout seulement), styles de l'accueil dans `frontend/src/index.css` (bloc `home-menu`).
1. **H1, E1, E5** : la bande au-dessus de la grille ; 4 lignes au plus au téléphone, « voir tout » au-delà ; rien la première seconde, « non chargé » et
   « Réessayer » en panne, une phrase quand rien n'attend. La carte « Reprendre la visite » reste en tête. La grille ne change pas (tests E9 verts).
2. **H2, H3, E2, E7** : les chiffres des tuiles viennent de `a-traiter` (CRM = relances en retard, Visites, Tâches, Approbations) avec leur mot ; l'accueil
   n'appelle plus `kpi-federes`.
3. **H9** : tuile « Approbations » à son nom, sans ajouter de tuile à qui n'a pas accès à la boîte ; ANALYSE garde le reste.
4. **E10** : un interrupteur rend l'ancien accueil (sans bande) à l'identique, réglable dans la bande elle-même.

## Lane 5E — vues, fiche, complément et avis au suppléant, serveur (ajoutée après 5A : le contrat les décrivait, aucune lane ne les portait)
Fichiers : `apps/reporting/approbations.py`, modules neufs `apps/reporting/approbations_vues.py` et `approbations_fiche.py` au besoin, `apps/reporting/urls.py`
(ajouts), `apps/reporting/a_traiter.py`, `apps/automation/{selectors,services,views}.py`, `apps/notifications/{signals,services}.py`, tests voisins. Le droit de
décider se lit TOUJOURS par `approbations_droits` ; un montant d'achat reste caché sans `prix_achat_voir`, dans chaque vue et dans la fiche.
1. **`vue=mes_demandes`** : ce que CE compte a demandé, toutes sources, états du contrat, `attend` = noms de qui doit décider. Un sélecteur absent chez `ged`,
   `installations` ou `core` ne s'ajoute pas : sers ce que les sélecteurs existants permettent et rapporte le manque (fichier::fonction, test).
2. **`vue=decidees`** : 60 derniers jours, ce que ce compte a décidé (ou qui l'a été en son nom) ; le Directeur voit toutes les décisions.
3. **La fiche** `GET …/<source>/<id>/` : visible seulement si la ligne l'est dans une des trois vues, sinon 404 (jamais 403 : on ne confirme pas qu'elle existe).
   Pièces jointes : seulement par une route qui vérifie déjà la société et la session. Ce que la source n'a pas reste `null` ou `[]`.
4. **`POST …/complement/`** : par `droit_sur`, motif obligatoire ; 403 pour qui ne peut pas décider, 404 hors société.
5. **H5, l'avis** : le suppléant est prévenu quand on le nomme (qui, du … au …), et reçoit pendant la période les avis « approbation demandée » que le délégant
   reçoit, avec « au nom de … », jamais en double s'il les reçoit déjà, jamais pour une demande qu'il ne peut pas décider. Un avis en panne ne bloque rien.
6. Bande : `approbations` sert `en_retard` (nombre, même règle que la boîte) et `precision` (« La plus ancienne : … »), sans requête par ligne.

## Lane 5F — suites de la critique adverse et de la vue à l'écran, serveur (après 5E)
1. **H7 partout** : `automation/approvals/{id}/approve|reject/` et `automation/approval-requests/{id}/approve|reject/` appliquent au Directeur, sur sa propre
   demande, la même garde que la boîte (409 marqué, puis en-tête et motif écrit, ligne au journal) : une seule fonction partagée, pas une copie. Un autre
   administrateur garde son comportement. La décision en lot de `core` est chez son propriétaire (ASEC100).
2. **H11** : le refus (ou l'accord) fait par `automation/approvals/{id}/…` garde le motif reçu dans `decision_note`.
3. **Complément** : `request_more_info` et sa route directe exigent le droit de décider (`droit_sur` ou la règle du service), 403 sinon, demande inchangée.
4. **Droit affiché = décision** : une étape de circuit dont le formulaire requis est incomplet sert `peut_decider: false` et la raison.
5. **Nombre = lignes** : pour le Directeur, le nombre de la bande et du badge est celui des demandes qu'il PEUT décider ; l'onglet « À décider » affiche ce même
   nombre : la réponse gagne `a_decider` (nombre), `total` reste la longueur de la liste.
6. **Noms** : `demandeur`, `delegant_nom`, `suppleant_nom`, `decide_par`, `attend` rendent le nom complet, l'identifiant seulement s'il est vide.
7. **Ce que dit la demande** : une ligne `demande_libre` sert `detail`, les textes écrits par le demandeur hors montant, joints par « · », 120 caractères au plus,
   `null` s'il n'y en a pas (l'écran l'affiche déjà sous le titre).
8. **Requêtes** : horaires et jours fériés lus une fois par appel, pas par jour ni par ligne (mesuré : 70 lignes de 60 jours = 3 629 requêtes).
