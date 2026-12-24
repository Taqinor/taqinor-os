# Critique lot 3 : jointure écran ↔ serveur

Lecture seule du code de `dev-l5-chantiers-lot3` (caa1c4979e). Aucun test lancé, aucun serveur démarré : les constats viennent de la lecture du code. Chemins abrégés : `apps/installations/` = `backend/django_core/apps/installations/`, `features/` et `pages/` = `frontend/src/…`.

## Constats de correction

### C1 (sérieux, à corriger avant de brancher C2) : une réserve retirée compte toujours comme OUVERTE

- **Ce que fait le code** : `views/commissioning.py:439-443` (`RetirerReserveView.post`) écrit `retiree_le`, `retiree_par`, `motif_retrait` et laisse `statut = 'ouverte'`. Aucun compteur ne lit `retiree_le` : les seuls lecteurs sont `selectors_recette.py:135` et la vue du retrait.
- **Ce qui est attendu** : ACHT1528 (D-CHL5-29). Contrats `chantier_reserve_retirer.json` et `chantier_reception.json` : « ne compte plus dans les réserves ouvertes ni dans le PV à émettre ». Même phrase au modèle, `models_field.py:486-488`.
- **Lecteurs faux** (tous filtrent sur `statut=OUVERTE` seul) :
  - `services.py:2767::reserves_ouvertes`, puis `:2785` (refus de la remise), `:2795` (avertissement), `:2929` (refus de la réception définitive) ;
  - `selectors.py:3123::pv_recette_ci` (réserves imprimées sur le PV de recette) ;
  - `selectors.py:3173::recette_ci_portail`, lue par `features/portail/client/PortailClientChantiers.jsx:116` : **le client voit la réserve retirée** ;
  - `carte_chantier.py:360-366` (nombre de réserves ouvertes de la carte) ;
  - `serializers.py:453` et `views/intervention.py:79` (`reserves_ouvertes` des interventions).
- **Autre trou** : `views/installation.py:1818::lever_reserve` accepte de LEVER une réserve déjà retirée.
- **Scénario** : réserve bloquante saisie par erreur → retrait 200 → la remise reste refusée « Réserve(s) bloquante(s) non levée(s) : … » et le PV de recette la liste encore.
- **Déjà signalé, jamais repris** : `rapports/srv-fiche.md:16` (« À router, sinon ACHT1528 est incomplet »). Le seul commit du lot sur `services.py` est ce1fa033c0 (ACHT1514).
- **Aucun test ne le voit** : `tests_argent_chantier.py:481` vérifie le marquage, pas les compteurs.
- **Portée actuelle** : atteignable par l'API seulement, faute de bouton (C2). Le défaut devient visible dès que l'écran est branché.

### C2 (sérieux) : ACHT1528 n'a pas d'écran, personne ne peut retirer une réserve

- `POST chantiers/<pk>/reserves/<rid>/retirer/` (`urls.py:179`) n'a ni méthode dans `installationsApi.js` ni appelant. `ReceptionChantier.jsx` ne lit ni `peut_retirer_reserve` (servie `views/chantier_fiche.py:120`) ni `retrait`.
- `TACHES.md:21` confie l'écran au lot « reception ». `rapports/reception.md:19` dit honnêtement « attend le contrat » : la route est arrivée après, dans une autre branche, et rien n'a été repris au pli.
- Même situation, **mineur**, pour la photo : `POST …/reserves/<rid>/photo/` (`urls.py:182`) existe sans appelant, et le commentaire `ReceptionChantier.jsx:386-389` affirme encore « aucune route ne joint encore une photo ». La tâche ACHT1509 ne demandait que la photo « servie ».

### C3 (sérieux, le pendant écran de C1) : une réserve retirée s'affiche « Ouverte », avec le bouton « Lever »

- `ReceptionChantier.jsx:186` : `ouvertes = reserves.filter((r) => r.statut === 'ouverte')`, sans regarder `retrait`. Elle entre aussi dans `bloquanteOuverte` (`:188`) et dans le compteur de la section (`:253`). Le contrat dit : « l'écran la range à part ».
- **Scénario** : retrait fait par l'API → l'écran Réception affiche « 1 ouverte » et propose de la lever.

### C4 (mineur) : « À charger demain matin » affiche une équipe vide

- `planning_semaine.py:263-266::sorties_du_jour` sert les poses datées sans intervention avec `equipe: None`. `materiel_chantiers.py:171,179::_a_charger` renvoie alors `equipe: null`.
- `features/installations/ecrans/MaterielChantiers.jsx:262` écrit `{e.equipe} · {e.chantier}` : l'écran montre « · Villa Atlas — Rabat ». La même page dit « équipe à choisir » dans ce cas, ligne 138.
- **Scénario** : une pose datée de demain, sans intervention ni équipe.

### C5 (mineur) : `demain.heure_depart_depot` est TOUJOURS `null`

- `journee_terrain.py:221` sert `None` en dur ; l'exemple du contrat montre « 07:30 ». `MaJourneePage.jsx:439` masque la ligne quand la clé est nulle : rien de faux n'est affiché, mais l'heure de départ de la maquette n'apparaîtra jamais.

## Verdict par contrat

| contrat | verdict |
|---|---|
| `chantier_argent`, `chantier_changer_statut`, `chantier_confirmation_date_pose`, `chantier_fil`, `chantier_pret_a_poser`, `chantier_suivi_client`, `chantiers_aujourdhui`, `chantiers_planning_semaine`, `chantiers_synthese`, `intervention_photos_client` | ok |
| `assignable_users` | ok (`crm/selectors.py:274::ligne_assignable` ; `email`, lu par `PlanificationPage.jsx:988`, n'est pas servi : simple repli) |
| `calendrier_visite` | ok (une ligne `forme_serveur`, aucune clé changée) |
| `chantiers_materiel` | partiel (C4) |
| `ma_tournee_journee` | partiel (C5) |
| `chantier_reception` | partiel (C2, C3) |
| `chantier_reserve_photo` | partiel (route sans écran, C2) |
| `chantier_reserve_retirer` | non-fait côté écran (C2), effet faux côté serveur (C1) |

Aucune clé lue par un écran du périmètre lu ne manque côté serveur. Aucune clé renommée.

## Méthodes ajoutées à `installationsApi.js`

| méthode | route et vue | corps envoyé / lu | verdict |
|---|---|---|---|
| `repondreDatePosePublique` | POST `public_urls.py:16` | `{reponse, date, date_proposee}` / `public_views.py:171` ; relit `confirmation_client` (`:216`) | ok |
| `saisirIndisponibiliteEquipe` | POST `views/equipe.py:168` | `{du, au, type, motif}` ; types = `models_indispo.py:34-38` | ok |
| `retirerIndisponibilitesEquipe` | POST `views/equipe.py:219` | `{ids}` | ok |
| `getConfirmationsDatePose` | GET `urls.py:186`, avant `include(router.urls)` (`:198`) : jamais prise pour un `<pk>` | `{confirmations: […]}` | ok |
| `getChantierReception` | GET `views/chantier_fiche.py:104` | sans objet | ok, deux clés ignorées (C2) |
| `getPhotosClient`, `choisirPhotosClient` | GET, POST `urls.py:192` | `{photos}` | ok |
| `getConfirmationDatePose`, `confirmerDatePose` | GET, POST `urls.py:188` | `{date}` / `views/confirmation_pose.py:79` | ok |
| `getPhotosClientChantier` | GET `urls.py:194` | sans objet | ok |
| `relirePhotoClient` | POST `urls.py:196` | `{decision}` / `photos_client.py:124` | ok |
| (aucune) | POST `urls.py:179` et `:182`, réserves `retirer/` et `photo/` | sans objet | manquantes (C2) |

## Pas regardé

- Aucune exécution : ni test, ni serveur, ni vraie réponse HTTP. Un écart de TYPE à l'exécution (nombre servi en texte) n'est exclu que par lecture.
- Clés du lot 2 non modifiées, le reste du portail client, les pages imprimées, le mode hors ligne.
- Droits et cloisonnement par société : seulement dans les vues lues pour la jointure.
- Les écrans d'intervention hors « Ma journée » et « Fin de journée ».

## OPTIONNEL

- `chantier_pret_a_poser.json:33` : la mention de frise « reçu le 15 déc. » de l'exemple n'est jamais servie (le serveur rend `null`).
- `chantiers_synthese` : `prets_a_poser.chantiers[].resume` n'a pas le même texte que l'exemple ; aucun écran de « Tous les chantiers » ne le lit.
- `chantier_suivi_client.json` garde des phrases « TOUJOURS null » périmées ; `exemple_requete_choisir` cite une photo 9101 absente de l'exemple.
- Planning : le risque météo d'une pose sans intervention n'apparaît que dans l'en-tête du jour, pas sur la carte.

## Détail clé par clé

Les lignes ont été repérées par recherche du nom de clé (première occurrence hors commentaire), puis comparées à ma lecture des fonctions citées. Un nom présent plusieurs fois dans un contrat n'est listé qu'une fois. La ligne « lue par » d'un nom très courant (`id`, `date`, `nom`, `statut`…) est indicative. Fichiers serveur : `apps/installations/` sauf `core/`.

### `chantier_argent`

GET /api/django/installations/chantiers/<int:pk>/argent/

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `installation` | argent_chantier.py:66 | — | servie, non lue ; ok |
| `reference` | argent_chantier.py:67 | — | servie, non lue ; ok |
| `vendu_ttc` | argent_chantier.py:68 | ArgentChantier.jsx:57 | ok |
| `encaisse_ttc` | argent_chantier.py:69 | ArgentChantier.jsx:59 | ok |
| `reste_ttc` | argent_chantier.py:70 | ArgentChantier.jsx:68 | ok |
| `prochaine_echeance` | argent_chantier.py:72 | ArgentChantier.jsx:61 | ok |
| `prochaine_echeance.libelle` | argent_chantier.py:72 | ArgentChantier.jsx:22 | ok |
| `prochaine_echeance.pourcentage` | argent_chantier.py:73 | ArgentChantier.jsx:51 | ok |
| `prochaine_echeance.montant_ttc` | argent_chantier.py:26 | — | servie, non lue ; ok |
| `prochaine_echeance.a_facturer` | argent_chantier.py:76 | ArgentChantier.jsx:79 | ok |
| `cout` | argent_chantier.py:81 | ArgentChantier.jsx:62 | ok |
| `cout.prevu` | argent_chantier.py:83 | ArgentChantier.jsx:83 | ok |
| `cout.depense` | argent_chantier.py:84 | ArgentChantier.jsx:83 | ok |
| `cout.source` | argent_chantier.py:85 | — | servie, non lue ; ok |
| `technicien_refus>.detail` | views/chantier_fiche.py:44 | ArgentChantier.jsx:9 | ok |

### `chantier_changer_statut`

PATCH /api/django/installations/chantiers/<int:pk>/

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `detail` | regles_etape.py:205 | passeOutre.js:35 | ok |
| `statut` | regles_etape.py:24 | passeOutre.js:7 | ok |
| `passe_outre` | passe_outre.py:45 | passeOutre.js:28 | ok |
| `passe_outre_effet` | passe_outre.py:48 | passeOutre.js:45 | ok |

### `chantier_confirmation_date_pose`

GET /api/django/installations/chantiers/<int:pk>/confirmation-date-pose/

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `installation` | confirmation_pose.py:67 | PlanificationPage.jsx:894 | ok |
| `etat` | confirmation_pose.py:67 | PretAPoser.jsx:45 | ok |
| `date` | confirmation_pose.py:67 | useConfirmationPose.js:11 | ok |
| `confirmee_le` | confirmation_pose.py:68 | PretAPoser.jsx:47 | ok |
| `canal` | confirmation_pose.py:68 | PretAPoser.jsx:48 | ok |
| `par` | confirmation_pose.py:68 | useConfirmationPose.js:10 | ok |
| `date_proposee` | confirmation_pose.py:69 | PretAPoser.jsx:47 | ok |
| `proposee_le` | confirmation_pose.py:69 | — | servie, non lue ; ok |
| `tache` | confirmation_pose.py:69 | — | servie, non lue ; ok |
| `peut_confirmer` | confirmation_pose.py:88 | PretAPoser.jsx:63 | ok |
| `lot>.confirmations` | confirmation_pose.py:99 | PlanificationPage.jsx:1355 | ok |
| `requete_publique_confirmer>.reponse` | public_views.py:134 | SuiviClient.jsx:201 | ok |
| `reponse_publique>.confirmation_client` | public_views.py:216 | PretAPoser.jsx:52 | ok |
| `erreur_409>.detail` | confirmation_pose.py:86 | PlanificationPage.jsx:1032 | ok |

### `chantier_fil`

GET /api/django/installations/chantiers/<int:pk>/fil/

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `installation` | fil_chantier.py:184 | — | servie, non lue ; ok |
| `compteurs` | fil_chantier.py:185 | FilChantier.jsx:114 | ok |
| `compteurs.materiel` | fil_chantier.py:82 | FilChantier.jsx:12 | ok |
| `compteurs.materiel.recu` | fil_chantier.py:156 | FilChantier.jsx:34 | ok |
| `compteurs.materiel.total` | fil_chantier.py:156 | FilChantier.jsx:34 | ok |
| `compteurs.photos` | fil_chantier.py:185 | FilChantier.jsx:12 | ok |
| `compteurs.documents` | fil_chantier.py:186 | FilChantier.jsx:159 | ok |
| `entrees` | fil_chantier.py:187 | FilChantier.jsx:117 | ok |
| `entrees[].id` | fil_chantier.py:46 | FilChantier.jsx:186 | ok |
| `entrees[].genre` | fil_chantier.py:46 | FilChantier.jsx:67 | ok |
| `entrees[].date_heure` | fil_chantier.py:46 | FilChantier.jsx:40 | ok |
| `entrees[].titre` | fil_chantier.py:47 | FilChantier.jsx:46 | ok |
| `entrees[].detail` | fil_chantier.py:44 | FilChantier.jsx:67 | ok |
| `entrees[].auteur` | fil_chantier.py:44 | FilChantier.jsx:184 | ok |
| `entrees[].lien` | fil_chantier.py:44 | — | servie, non lue ; ok |
| `entrees[].vignettes` | fil_chantier.py:45 | FilChantier.jsx:69 | ok |
| `entrees[].vignettes[].url` | fil_chantier.py:121 | FilChantier.jsx:195 | ok |
| `entrees[].vignettes[].nom` | fil_chantier.py:122 | FilChantier.jsx:195 | ok |
| `suite` | fil_chantier.py:188 | FilChantier.jsx:74 | ok |
| `page` | fil_chantier.py:170 | FilChantier.jsx:143 | ok |

### `chantier_pret_a_poser`

GET /api/django/installations/chantiers/<int:pk>/

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `entete` | entete_chantier.py:343 | FicheChantier.jsx:142 | ok |
| `entete.client` | entete_chantier.py:214 | FicheChantier.jsx:143 | ok |
| `entete.ville` | entete_chantier.py:214 | FicheChantier.jsx:141 | ok |
| `entete.type_libelle` | entete_chantier.py:215 | — | servie, non lue ; ok |
| `entete.resume_materiel` | entete_chantier.py:216 | — | servie, non lue ; ok |
| `entete.onduleur_kw` | entete_chantier.py:217 | — | servie, non lue ; ok |
| `retard` | serializers.py:855 | FicheChantier.jsx:26 | ok |
| `retard.en_retard` | retard_chantier.py:31 | — | servie, non lue ; ok |
| `retard.jours` | retard_chantier.py:31 | — | servie, non lue ; ok |
| `etape_rang` | serializers.py:815 | — | servie, non lue ; ok |
| `etape_total` | serializers.py:819 | — | servie, non lue ; ok |
| `frise` | entete_chantier.py:343 | FicheChantier.jsx:26 | ok |
| `frise[].cle` | entete_chantier.py:277 | FicheChantier.jsx:179 | ok |
| `frise[].libelle` | entete_chantier.py:277 | FicheChantier.jsx:36 | ok |
| `frise[].etat` | entete_chantier.py:278 | FicheChantier.jsx:67 | ok |
| `frise[].date` | entete_chantier.py:278 | FicheChantier.jsx:171 | ok |
| `frise[].mention` | entete_chantier.py:278 | FriseEtapes.jsx:6 | ok |
| `equipe_pose` | entete_chantier.py:344 | FicheChantier.jsx:128 | ok |
| `equipe_pose.equipe_nom` | entete_chantier.py:312 | FicheChantier.jsx:130 | ok |
| `equipe_pose.date_debut` | entete_chantier.py:312 | FicheChantier.jsx:129 | ok |
| `equipe_pose.date_fin` | entete_chantier.py:313 | — | servie, non lue ; ok |
| `prochaine_action` | prochaine_action.py:41 | FicheChantier.jsx:26 | ok |
| `prochaine_action.detail` | prochaine_action.py:36 | FicheChantier.jsx:59 | ok |
| `prochaine_action.geste` | prochaine_action.py:37 | ApercuClient.jsx:10 | ok |
| `pret_a_poser` | prochaine_action.py:41 | FicheChantier.jsx:26 | ok |
| `pret_a_poser.ok` | prochaine_action.py:97 | PretAPoser.jsx:46 | ok |
| `pret_a_poser.nombre_ok` | prochaine_action.py:103 | PretAPoser.jsx:60 | ok |
| `pret_a_poser.total` | prochaine_action.py:103 | PretAPoser.jsx:62 | ok |
| `pret_a_poser.points` | prochaine_action.py:104 | FicheChantier.jsx:179 | ok |
| `pret_a_poser.points[].valeur` | prochaine_action.py:104 | FicheChantier.jsx:179 | ok |
| `client_site` | entete_chantier.py:345 | FicheChantier.jsx:39 | ok |
| `client_site.civilite` | entete_chantier.py:101 | — | servie, non lue ; ok |
| `client_site.nom` | entete_chantier.py:100 | FicheChantier.jsx:180 | ok |
| `client_site.suivi_par` | entete_chantier.py:333 | ClientChantier.jsx:44 | ok |
| `client_site.suivi_par_telephone` | entete_chantier.py:334 | — | servie, non lue ; ok |
| `client_site.adresse` | entete_chantier.py:335 | ClientChantier.jsx:23 | ok |
| `client_site.acces` | entete_chantier.py:336 | ClientChantier.jsx:46 | ok |
| `client_site.telephone` | entete_chantier.py:113 | FicheChantier.jsx:39 | ok |
| `client_site.itineraire_possible` | entete_chantier.py:337 | — | servie, non lue ; ok |
| `peut_modifier` | serializers.py:747 | — | servie, non lue ; ok |
| `peut_remplir` | serializers.py:570 | — | servie, non lue ; ok |

### `chantier_reception`

GET /api/django/installations/chantiers/<int:pk>/reception/

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `installation` | selectors_recette.py:22 | ReceptionChantier.jsx:71 | ok |
| `date_pose` | selectors_recette.py:178 | ReceptionChantier.jsx:172 | ok |
| `date_pose_fin` | selectors_recette.py:179 | — | servie, non lue ; ok |
| `equipe_nom` | selectors_recette.py:180 | ReceptionChantier.jsx:172 | ok |
| `signature` | selectors_recette.py:181 | ReceptionChantier.jsx:179 | ok |
| `signature.image` | selectors_recette.py:91 | ReceptionChantier.jsx:473 | ok |
| `signature.signataire_nom` | selectors_recette.py:92 | ReceptionChantier.jsx:474 | ok |
| `signature.signe_le` | selectors_recette.py:93 | ReceptionChantier.jsx:243 | ok |
| `signature.mode` | selectors_recette.py:95 | ReceptionChantier.jsx:475 | ok |
| `reserves` | selectors_recette.py:182 | ReceptionChantier.jsx:26 | ok |
| `reserves[].id` | services.py:2805 | ReceptionChantier.jsx:111 | ok |
| `reserves[].description` | services.py:2806 | ReceptionChantier.jsx:177 | ok |
| `reserves[].origine` | services.py:2807 | ReceptionChantier.jsx:396 | ok |
| `reserves[].bloquante` | services.py:2808 | ReceptionChantier.jsx:188 | ok |
| `reserves[].date_echeance` | services.py:2809 | ReceptionChantier.jsx:375 | ok |
| `reserves[].responsable` | services.py:2811 | ReceptionChantier.jsx:372 | ok |
| `reserves[].statut` | services.py:2812 | ReceptionChantier.jsx:186 | lue, mais reste `ouverte` après un retrait (C1, C3) |
| `reserves[].levee_le` | services.py:2813 | — | servie, non lue ; ok |
| `reserves[].photo` | selectors_recette.py:154 | ReceptionChantier.jsx:367 | ok |
| `reserves[].photo.url` | selectors_recette.py:105 | ReceptionChantier.jsx:227 | ok |
| `reserves[].photo.nom` | selectors_recette.py:106 | ReceptionChantier.jsx:484 | ok |
| `reserves[].memo` | selectors_recette.py:155 | ReceptionChantier.jsx:371 | ok |
| `reserves[].memo.transcription` | selectors_recette.py:118 | ReceptionChantier.jsx:371 | ok |
| `reserves[].retrait` | selectors_recette.py:155 | — | servie, JAMAIS LUE (C2, C3) |
| `reserves[].intervention` | selectors_recette.py:153 | — | servie, non lue ; ok |
| `reserves[].retrait.le` | selectors_recette.py:138 | ReceptionChantier.jsx:21 | ok |
| `reserves[].retrait.par` | selectors_recette.py:139 | ReceptionChantier.jsx:21 | ok |
| `reserves[].retrait.motif` | selectors_recette.py:27 | — | servie, non lue ; ok |
| `peut_retirer_reserve` | views/chantier_fiche.py:120 | — | servie, JAMAIS LUE (C2) |

### `chantier_reserve_photo`

POST /api/django/installations/chantiers/<int:pk>/reserves/<int:rid>/photo/

AUCUN écran n’appelle cette route (constat C2) : la colonne « lue » est vide.

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `id` | services.py:2805 | — | servie, non appelée |
| `description` | services.py:2806 | — | servie, non appelée |
| `origine` | services.py:2807 | — | servie, non appelée |
| `bloquante` | services.py:2808 | — | servie, non appelée |
| `date_echeance` | services.py:2809 | — | servie, non appelée |
| `responsable` | services.py:2811 | — | servie, non appelée |
| `statut` | services.py:2812 | — | servie, non appelée |
| `levee_le` | services.py:2813 | — | servie, non appelée |
| `photo` | commissioning.py:386 | — | servie, non appelée |
| `photo.url` | selectors_recette.py:105 | — | servie, non appelée |
| `photo.nom` | selectors_recette.py:106 | — | servie, non appelée |
| `memo` | selectors_recette.py:155 | — | servie, non appelée |
| `retrait` | selectors_recette.py:155 | — | servie, non appelée |
| `intervention` | selectors_recette.py:153 | — | servie, non appelée |

### `chantier_reserve_retirer`

POST /api/django/installations/chantiers/<int:pk>/reserves/<int:rid>/retirer/

AUCUN écran n’appelle cette route (constat C2) : la colonne « lue » est vide.

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `id` | services.py:2805 | — | servie, non appelée |
| `description` | services.py:2806 | — | servie, non appelée |
| `origine` | services.py:2807 | — | servie, non appelée |
| `bloquante` | services.py:2808 | — | servie, non appelée |
| `date_echeance` | services.py:2809 | — | servie, non appelée |
| `responsable` | services.py:2811 | — | servie, non appelée |
| `statut` | services.py:2812 | — | reste `ouverte` : compteurs faux (C1) |
| `levee_le` | services.py:2813 | — | servie, non appelée |
| `photo` | commissioning.py:386 | — | servie, non appelée |
| `memo` | selectors_recette.py:155 | — | servie, non appelée |
| `retrait` | selectors_recette.py:155 | — | servie, non appelée |
| `retrait.le` | selectors_recette.py:138 | — | servie, non appelée |
| `retrait.par` | selectors_recette.py:139 | — | servie, non appelée |
| `retrait.motif` | commissioning.py:423 | — | servie, non appelée |
| `intervention` | selectors_recette.py:153 | — | servie, non appelée |

### `chantier_suivi_client`

GET /api/django/installations/chantiers/<int:pk>/suivi-client/

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `societe` | suivi_client.py:40 | SuiviClient.jsx:297 | ok |
| `societe.nom` | suivi_client.py:206 | SuiviClient.jsx:274 | ok |
| `societe.telephone` | suivi_client.py:176 | SuiviClient.jsx:227 | ok |
| `client_nom` | suivi_client.py:40 | — | servie, non lue ; ok |
| `salutation_client` | suivi_client.py:40 | SuiviClient.jsx:289 | ok |
| `salutation_client.civilite` | entete_chantier.py:101 | SuiviClient.jsx:57 | ok |
| `salutation_client.prenom` | suivi_client.py:174 | SuiviClient.jsx:57 | ok |
| `salutation_client.appel` | entete_chantier.py:103 | SuiviClient.jsx:8 | ok |
| `etape_courante` | suivi_client.py:40 | SuiviClient.jsx:285 | ok |
| `etapes` | suivi_client.py:40 | SuiviClient.jsx:280 | ok |
| `etapes[].cle` | suivi_client.py:128 | SuiviClient.jsx:370 | ok |
| `etapes[].libelle` | suivi_client.py:128 | SuiviClient.jsx:165 | ok |
| `etapes[].etat` | suivi_client.py:128 | SuiviClient.jsx:114 | ok |
| `etapes[].date` | suivi_client.py:128 | SuiviClient.jsx:12 | ok |
| `pose` | suivi_client.py:41 | SuiviClient.jsx:12 | ok |
| `pose.date_debut` | suivi_client.py:232 | SuiviClient.jsx:287 | ok |
| `pose.date_fin` | suivi_client.py:233 | — | servie, non lue ; ok |
| `pose.duree_jours` | suivi_client.py:234 | SuiviClient.jsx:105 | ok |
| `pose.fenetre_debut` | suivi_client.py:235 | SuiviClient.jsx:72 | ok |
| `pose.fenetre_fin` | suivi_client.py:236 | SuiviClient.jsx:76 | ok |
| `pose.a_venir` | suivi_client.py:120 | — | servie, non lue ; ok |
| `pose.confirmation_client` | suivi_client.py:239 | SuiviClient.jsx:11 | ok |
| `pose.confirmation_client.confirmee_le` | confirmation_pose.py:68 | — | servie, non lue ; ok |
| `pose.confirmation_client.canal` | confirmation_pose.py:68 | SuiviClient.jsx:227 | ok |
| `pose.confirmation_client.date_proposee` | confirmation_pose.py:69 | SuiviClient.jsx:222 | ok |
| `pose.equipe_sur_place` | suivi_client.py:240 | SuiviClient.jsx:312 | ok |
| `equipe` | suivi_client.py:41 | SuiviClient.jsx:48 | ok |
| `equipe.chef_prenom` | suivi_client.py:242 | SuiviClient.jsx:95 | ok |
| `equipe.effectif` | suivi_client.py:243 | SuiviClient.jsx:103 | ok |
| `nouvelles` | suivi_client.py:41 | SuiviClient.jsx:143 | ok |
| `nouvelles[].type` | suivi_client.py:148 | SuiviClient.jsx:145 | ok |
| `nouvelles[].texte` | suivi_client.py:148 | SuiviClient.jsx:56 | ok |
| `nouvelles[].photo_url` | suivi_client.py:149 | SuiviClient.jsx:145 | ok |
| `garanties` | suivi_client.py:41 | SuiviClient.jsx:164 | ok |
| `garanties[].duree_mois` | suivi_client.py:139 | SuiviClient.jsx:165 | ok |
| `documents` | suivi_client.py:41 | SuiviClient.jsx:281 | ok |
| `conseiller` | suivi_client.py:41 | SuiviClient.jsx:48 | ok |
| `document>.url` | suivi_client.py:198 | SuiviClient.jsx:396 | ok |

### `chantiers_aujourdhui`

GET /api/django/installations/chantiers/aujourdhui/

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `date` | synthese_chantiers.py:180 | AujourdhuiChantiers.jsx:27 | ok |
| `jour_libelle` | synthese_chantiers.py:372 | AujourdhuiChantiers.jsx:356 | ok |
| `synthese` | synthese_chantiers.py:373 | AujourdhuiChantiers.jsx:340 | ok |
| `synthese.en_cours` | synthese_chantiers.py:181 | AujourdhuiChantiers.jsx:90 | ok |
| `synthese.a_l_heure` | synthese_chantiers.py:182 | AujourdhuiChantiers.jsx:91 | ok |
| `synthese.en_retard` | synthese_chantiers.py:145 | AujourdhuiChantiers.jsx:91 | ok |
| `synthese.par_etape` | synthese_chantiers.py:184 | AujourdhuiChantiers.jsx:84 | ok |
| `synthese.par_etape[].cle` | synthese_chantiers.py:113 | AujourdhuiChantiers.jsx:97 | ok |
| `synthese.par_etape[].libelle` | synthese_chantiers.py:185 | AujourdhuiChantiers.jsx:85 | ok |
| `synthese.par_etape[].nombre` | synthese_chantiers.py:185 | AujourdhuiChantiers.jsx:85 | ok |
| `synthese.par_etape[].a_encaisser_ttc` | synthese_chantiers.py:186 | — | servie, non lue ; ok |
| `synthese.filtres` | synthese_chantiers.py:189 | — | servie, non lue ; ok |
| `synthese.filtres.tous` | synthese_chantiers.py:189 | MaterielChantiers.jsx:188 | ok |
| `synthese.filtres.materiel_manquant` | synthese_chantiers.py:190 | — | servie, non lue ; ok |
| `synthese.filtres.prets_a_poser` | synthese_chantiers.py:190 | AujourdhuiChantiers.jsx:344 | ok |
| `synthese.badge_materiel` | synthese_chantiers.py:191 | AujourdhuiChantiers.jsx:392 | ok |
| `synthese.retards` | synthese_chantiers.py:192 | — | servie, non lue ; ok |
| `synthese.retards[].installation_id` | synthese_chantiers.py:95 | AujourdhuiChantiers.jsx:123 | ok |
| `synthese.retards[].reference` | synthese_chantiers.py:147 | AujourdhuiChantiers.jsx:53 | ok |
| `synthese.retards[].client` | synthese_chantiers.py:72 | AujourdhuiChantiers.jsx:110 | ok |
| `synthese.retards[].ville` | synthese_chantiers.py:148 | AujourdhuiChantiers.jsx:309 | ok |
| `synthese.retards[].jours_retard` | synthese_chantiers.py:148 | — | servie, non lue ; ok |
| `synthese.retards[].fin_prevue` | synthese_chantiers.py:149 | — | servie, non lue ; ok |
| `synthese.retards[].cause` | synthese_chantiers.py:150 | — | servie, non lue ; ok |
| `synthese.prets_a_poser.chantiers` | synthese_chantiers.py:193 | AujourdhuiChantiers.jsx:301 | ok |
| `synthese.prets_a_poser.chantiers[].resume` | synthese_chantiers.py:326 | AujourdhuiChantiers.jsx:85 | ok |
| `synthese.a_encaisser` | synthese_chantiers.py:199 | AujourdhuiChantiers.jsx:346 | ok |
| `synthese.a_encaisser.montant_ttc` | synthese_chantiers.py:114 | AujourdhuiChantiers.jsx:368 | ok |
| `synthese.a_encaisser.nb_etapes` | synthese_chantiers.py:201 | AujourdhuiChantiers.jsx:369 | ok |
| `synthese.positions` | synthese_chantiers.py:194 | — | servie, non lue ; ok |
| `synthese.positions[].statut` | synthese_chantiers.py:130 | AujourdhuiChantiers.jsx:181 | ok |
| `synthese.positions[].latitude` | synthese_chantiers.py:312 | — | servie, non lue ; ok |
| `synthese.positions[].longitude` | synthese_chantiers.py:312 | — | servie, non lue ; ok |
| `synthese.clients_sans_nouvelle` | synthese_chantiers.py:195 | — | servie, non lue ; ok |
| `synthese.clients_sans_nouvelle.seuil_jours` | synthese_chantiers.py:195 | — | servie, non lue ; ok |
| `synthese.clients_sans_nouvelle.chantiers[].jours` | synthese_chantiers.py:148 | AujourdhuiChantiers.jsx:274 | ok |
| `synthese.clients_sans_nouvelle.chantiers[].derniere_nouvelle` | synthese_chantiers.py:176 | — | servie, non lue ; ok |
| `equipes_sorties` | synthese_chantiers.py:374 | AujourdhuiChantiers.jsx:341 | ok |
| `equipes_sorties.sorties` | synthese_chantiers.py:374 | AujourdhuiChantiers.jsx:362 | ok |
| `equipes_sorties.total` | synthese_chantiers.py:374 | AujourdhuiChantiers.jsx:192 | ok |
| `equipes_sorties.detail` | synthese_chantiers.py:374 | AujourdhuiChantiers.jsx:126 | ok |
| `equipes_sorties.detail[].equipe_id` | synthese_chantiers.py:361 | AujourdhuiChantiers.jsx:241 | ok |
| `equipes_sorties.detail[].technicien_id` | synthese_chantiers.py:401 | — | servie, non lue ; ok |
| `equipes_sorties.detail[].nom` | synthese_chantiers.py:370 | AujourdhuiChantiers.jsx:59 | ok |
| `equipes_sorties.detail[].initiale` | synthese_chantiers.py:402 | AujourdhuiChantiers.jsx:210 | ok |
| `equipes_sorties.detail[].motif` | synthese_chantiers.py:364 | AujourdhuiChantiers.jsx:69 | ok |
| `equipes_sorties.detail[].jusquau` | synthese_chantiers.py:365 | AujourdhuiChantiers.jsx:69 | ok |
| `a_regler` | synthese_chantiers.py:375 | AujourdhuiChantiers.jsx:375 | ok |
| `a_regler[].genre` | synthese_chantiers.py:475 | AujourdhuiChantiers.jsx:164 | ok |
| `a_regler[].titre` | synthese_chantiers.py:476 | AujourdhuiChantiers.jsx:53 | ok |
| `a_regler[].bouton` | synthese_chantiers.py:478 | AujourdhuiChantiers.jsx:23 | ok |
| `a_regler[].geste` | synthese_chantiers.py:478 | AujourdhuiChantiers.jsx:24 | ok |
| `sur_le_terrain` | synthese_chantiers.py:375 | AujourdhuiChantiers.jsx:376 | ok |
| `sur_le_terrain[].equipe` | synthese_chantiers.py:456 | AujourdhuiChantiers.jsx:212 | ok |
| `sur_le_terrain[].nb_poseurs` | synthese_chantiers.py:531 | AujourdhuiChantiers.jsx:212 | ok |
| `sur_le_terrain[].chantier` | synthese_chantiers.py:532 | AujourdhuiChantiers.jsx:27 | ok |
| `sur_le_terrain[].jour` | synthese_chantiers.py:419 | AujourdhuiChantiers.jsx:189 | ok |
| `sur_le_terrain[].jours_total` | synthese_chantiers.py:534 | AujourdhuiChantiers.jsx:189 | ok |
| `sur_le_terrain[].depuis` | synthese_chantiers.py:536 | AujourdhuiChantiers.jsx:181 | ok |
| `sur_le_terrain[].arrivee_prevue` | synthese_chantiers.py:538 | AujourdhuiChantiers.jsx:184 | toujours null, écrit ainsi dans le code ; ok |
| `sur_le_terrain[].client_prevenu_a` | synthese_chantiers.py:538 | AujourdhuiChantiers.jsx:204 | toujours null, écrit ainsi dans le code ; ok |
| `sur_le_terrain[].a_faire` | synthese_chantiers.py:538 | AujourdhuiChantiers.jsx:205 | toujours null, écrit ainsi dans le code ; ok |
| `sur_le_terrain[].checklist` | synthese_chantiers.py:539 | AujourdhuiChantiers.jsx:192 | ok |
| `sur_le_terrain[].checklist.faits` | synthese_chantiers.py:540 | AujourdhuiChantiers.jsx:192 | ok |
| `sur_le_terrain[].photos` | synthese_chantiers.py:539 | AujourdhuiChantiers.jsx:198 | ok |
| `sur_le_terrain[].series` | synthese_chantiers.py:528 | AujourdhuiChantiers.jsx:193 | ok |
| `sur_le_terrain[].series.releves` | synthese_chantiers.py:540 | AujourdhuiChantiers.jsx:193 | ok |
| `sur_le_terrain[].series.attendues` | synthese_chantiers.py:540 | AujourdhuiChantiers.jsx:193 | ok |
| `meteo_a_risque` | synthese_chantiers.py:376 | AujourdhuiChantiers.jsx:376 | ok |
| `meteo_a_risque[].texte` | synthese_chantiers.py:420 | AujourdhuiChantiers.jsx:265 | ok |
| `meteo_a_risque[].nature` | synthese_chantiers.py:421 | — | servie, non lue ; ok |
| `meteo_a_risque[].causes` | synthese_chantiers.py:421 | AujourdhuiChantiers.jsx:230 | ok |
| `jours[].lignes` | synthese_chantiers.py:565 | AujourdhuiChantiers.jsx:151 | ok |
| `jours[].lignes[].a_deplacer` | synthese_chantiers.py:561 | AujourdhuiChantiers.jsx:287 | ok |

### `chantiers_materiel`

GET /api/django/installations/chantiers/materiel/

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `date` | materiel_chantiers.py:229 | MaterielChantiers.jsx:58 | ok |
| `poses_7_jours` | materiel_chantiers.py:290 | MaterielChantiers.jsx:300 | ok |
| `poses_7_jours.jours` | materiel_chantiers.py:290 | MaterielChantiers.jsx:321 | ok |
| `poses_7_jours.prets` | materiel_chantiers.py:291 | MaterielChantiers.jsx:324 | ok |
| `poses_7_jours.avec_manque` | materiel_chantiers.py:292 | MaterielChantiers.jsx:324 | ok |
| `poses_7_jours.par_jour` | materiel_chantiers.py:293 | MaterielChantiers.jsx:326 | ok |
| `poses_7_jours.par_jour[].etat` | materiel_chantiers.py:99 | MaterielChantiers.jsx:74 | ok |
| `complets` | materiel_chantiers.py:294 | MaterielChantiers.jsx:319 | ok |
| `complets.nombre` | materiel_chantiers.py:294 | MaterielChantiers.jsx:148 | ok |
| `complets.chantiers` | materiel_chantiers.py:274 | MaterielChantiers.jsx:18 | ok |
| `complets.chantiers[].installation_id` | materiel_chantiers.py:92 | MaterielChantiers.jsx:99 | ok |
| `complets.chantiers[].client` | materiel_chantiers.py:93 | MaterielChantiers.jsx:99 | ok |
| `en_attente_livraison` | materiel_chantiers.py:295 | MaterielChantiers.jsx:331 | ok |
| `en_attente_livraison.chantiers[].livraison_prevue` | materiel_chantiers.py:95 | MaterielChantiers.jsx:92 | ok |
| `manques_a_commander` | materiel_chantiers.py:296 | MaterielChantiers.jsx:307 | ok |
| `manques_a_commander.articles` | materiel_chantiers.py:268 | MaterielChantiers.jsx:116 | ok |
| `manques_a_commander.par_chantier` | materiel_chantiers.py:297 | MaterielChantiers.jsx:332 | ok |
| `chantiers[].reference` | materiel_chantiers.py:92 | MaterielChantiers.jsx:99 | ok |
| `chantiers[].ville` | materiel_chantiers.py:93 | MaterielChantiers.jsx:110 | ok |
| `chantiers[].date_pose` | materiel_chantiers.py:94 | MaterielChantiers.jsx:91 | ok |
| `chantiers[].equipe` | materiel_chantiers.py:95 | MaterielChantiers.jsx:105 | ok |
| `chantiers[].note` | materiel_chantiers.py:95 | MaterielChantiers.jsx:105 | toujours null, écrit ainsi dans le code ; ok |
| `chantiers[].articles_ok` | materiel_chantiers.py:98 | MaterielChantiers.jsx:116 | ok |
| `chantiers[].articles_total` | materiel_chantiers.py:98 | MaterielChantiers.jsx:116 | ok |
| `chantiers[].manque` | materiel_chantiers.py:98 | MaterielChantiers.jsx:111 | ok |
| `chantiers[].manque[].designation` | materiel_chantiers.py:111 | MaterielChantiers.jsx:32 | ok |
| `chantiers[].manque[].quantite` | materiel_chantiers.py:111 | MaterielChantiers.jsx:38 | ok |
| `chantiers[].manque[].unite` | materiel_chantiers.py:112 | MaterielChantiers.jsx:30 | ok |
| `chantiers[].ligne_etat` | materiel_chantiers.py:100 | MaterielChantiers.jsx:113 | ok |
| `chantiers[].geste` | materiel_chantiers.py:99 | MaterielChantiers.jsx:15 | ok |
| `deja_sur_chantier` | materiel_chantiers.py:299 | MaterielChantiers.jsx:298 | ok |
| `deja_sur_chantier[].jour` | materiel_chantiers.py:188 | MaterielChantiers.jsx:21 | ok |
| `deja_sur_chantier[].jours_total` | materiel_chantiers.py:206 | MaterielChantiers.jsx:127 | ok |
| `deja_sur_chantier[].series` | materiel_chantiers.py:206 | MaterielChantiers.jsx:133 | ok |
| `deja_sur_chantier[].series.releves` | materiel_chantiers.py:200 | MaterielChantiers.jsx:141 | ok |
| `deja_sur_chantier[].series.attendues` | materiel_chantiers.py:200 | MaterielChantiers.jsx:141 | ok |
| `deja_sur_chantier[].pourcentage` | materiel_chantiers.py:208 | MaterielChantiers.jsx:141 | ok |
| `deja_sur_chantier[].demande` | materiel_chantiers.py:208 | MaterielChantiers.jsx:64 | toujours null, écrit ainsi dans le code ; ok |
| `deja_sur_chantier[].demande.libelle` | — | MaterielChantiers.jsx:49 | toujours null, écrit ainsi dans le code ; ok |
| `a_commander` | materiel_chantiers.py:114 | MaterielChantiers.jsx:50 | ok |
| `a_commander[].produit_id` | materiel_chantiers.py:112 | MaterielChantiers.jsx:168 | ok |
| `a_commander[].fournisseur_nom` | materiel_chantiers.py:273 | MaterielChantiers.jsx:184 | ok |
| `a_commander[].stock_total` | materiel_chantiers.py:274 | MaterielChantiers.jsx:355 | ok |
| `tronque` | materiel_chantiers.py:303 | MaterielChantiers.jsx:339 | ok |
| `tronque.a_venir_servis` | materiel_chantiers.py:235 | MaterielChantiers.jsx:277 | ok |
| `tronque.a_venir_total` | materiel_chantiers.py:235 | MaterielChantiers.jsx:277 | ok |
| `tronque.en_pose_servis` | materiel_chantiers.py:236 | MaterielChantiers.jsx:278 | ok |
| `tronque.en_pose_total` | materiel_chantiers.py:236 | MaterielChantiers.jsx:278 | ok |
| `a_charger` | materiel_chantiers.py:230 | MaterielChantiers.jsx:246 | ok |
| `a_charger.equipes` | materiel_chantiers.py:188 | MaterielChantiers.jsx:255 | ok |
| `a_charger.equipes[].equipe_id` | materiel_chantiers.py:179 | MaterielChantiers.jsx:261 | ok |
| `a_charger.equipes[].initiale` | materiel_chantiers.py:180 | MaterielChantiers.jsx:261 | ok |
| `a_charger.equipes[].chantier` | materiel_chantiers.py:181 | MaterielChantiers.jsx:14 | ok ; voir C4 pour `equipe` |
| `a_charger.equipes[].lignes` | materiel_chantiers.py:89 | MaterielChantiers.jsx:168 | ok |
| `a_charger.equipes[].intervention_id` | materiel_chantiers.py:183 | MaterielChantiers.jsx:261 | ok |
| `a_charger.equipes[].type_libelle` | materiel_chantiers.py:184 | MaterielChantiers.jsx:252 | ok |
| `a_charger.equipes[].jour_rang` | materiel_chantiers.py:185 | MaterielChantiers.jsx:252 | ok |
| `a_charger.equipes[].jour_total` | materiel_chantiers.py:185 | MaterielChantiers.jsx:252 | ok |

### `chantiers_planning_semaine`

GET /api/django/installations/chantiers/planning-semaine/?debut=

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `debut` | planning_semaine.py:454 | PlanificationPage.jsx:71 | ok |
| `jours` | planning_semaine.py:63 | PlanificationPage.jsx:245 | ok |
| `jours[].date` | planning_semaine.py:191 | PlanificationPage.jsx:568 | ok |
| `equipes` | planning_semaine.py:455 | PlanificationPage.jsx:1093 | ok |
| `equipes[].equipe_id` | planning_semaine.py:56 | PlanificationPage.jsx:1094 | ok |
| `equipes[].technicien_id` | planning_semaine.py:325 | PlanificationPage.jsx:658 | ok |
| `equipes[].nom` | planning_semaine.py:322 | PlanificationPage.jsx:198 | ok |
| `equipes[].initiale` | planning_semaine.py:431 | PlanificationPage.jsx:1480 | ok |
| `equipes[].nb_membres` | planning_semaine.py:431 | PlanificationPage.jsx:1482 | ok |
| `equipes[].jours[].cartes` | planning_semaine.py:412 | PlanificationPage.jsx:1225 | ok |
| `equipes[].jours[].cartes[].intervention_id` | planning_semaine.py:170 | PlanificationPage.jsx:716 | ok |
| `equipes[].jours[].cartes[].installation_id` | planning_semaine.py:169 | PlanificationPage.jsx:1021 | ok |
| `equipes[].jours[].cartes[].reference` | planning_semaine.py:275 | PlanificationPage.jsx:878 | ok |
| `equipes[].jours[].cartes[].client` | planning_semaine.py:170 | PlanificationPage.jsx:526 | ok |
| `equipes[].jours[].cartes[].ville` | planning_semaine.py:171 | PlanificationPage.jsx:1233 | ok |
| `equipes[].jours[].cartes[].type` | planning_semaine.py:61 | PlanificationPage.jsx:691 | ok |
| `equipes[].jours[].cartes[].type_libelle` | planning_semaine.py:61 | PlanificationPage.jsx:1234 | ok |
| `equipes[].jours[].cartes[].puissance_kwc` | planning_semaine.py:278 | PlanificationPage.jsx:1295 | ok |
| `equipes[].jours[].cartes[].statut` | planning_semaine.py:278 | PlanificationPage.jsx:1051 | ok |
| `equipes[].jours[].cartes[].jour_rang` | planning_semaine.py:260 | PlanificationPage.jsx:1309 | ok |
| `equipes[].jours[].cartes[].jour_total` | planning_semaine.py:260 | PlanificationPage.jsx:1309 | ok |
| `equipes[].jours[].cartes[].conflit` | planning_semaine.py:279 | PlanificationPage.jsx:89 | ok |
| `equipes[].jours[].cartes[].peut_modifier` | planning_semaine.py:280 | PlanificationPage.jsx:1384 | ok |
| `equipes[].jours[].cartes[].latitude` | planning_semaine.py:281 | PlanificationPage.jsx:1269 | ok |
| `equipes[].jours[].cartes[].longitude` | planning_semaine.py:281 | PlanificationPage.jsx:1269 | ok |
| `conflits` | planning_semaine.py:455 | PlanificationPage.jsx:674 | ok |
| `conflits[].equipe_nom` | planning_semaine.py:56 | PlanificationPage.jsx:1494 | ok |
| `conflits[].remede` | planning_semaine.py:334 | PlanificationPage.jsx:1389 | ok |
| `conflits[].remede.technicien_nom` | planning_semaine.py:322 | PlanificationPage.jsx:780 | ok |
| `conflits[].remede.nom_personne` | planning_semaine.py:324 | PlanificationPage.jsx:1525 | ok |
| `a_placer` | planning_semaine.py:456 | PlanificationPage.jsx:1417 | ok |
| `a_placer[].prete` | planning_semaine.py:304 | PlanificationPage.jsx:1417 | ok |
| `a_placer[].manques` | planning_semaine.py:305 | PlanificationPage.jsx:1539 | ok |
| `charge` | planning_semaine.py:456 | PlanificationPage.jsx:607 | ok |
| `charge[].nb_cartes` | planning_semaine.py:441 | — | servie, non lue ; ok |
| `charge[].jours_occupes` | planning_semaine.py:445 | PlanificationPage.jsx:1600 | ok |
| `charge[].jours_en_double` | planning_semaine.py:451 | PlanificationPage.jsx:1575 | ok |
| `charge[].nb_chantiers` | planning_semaine.py:446 | — | servie, non lue ; ok |
| `charge[].premier_jour` | planning_semaine.py:447 | PlanificationPage.jsx:1584 | ok |
| `charge[].dernier_jour` | planning_semaine.py:448 | PlanificationPage.jsx:1585 | ok |
| `charge[].jours_indisponibles` | planning_semaine.py:450 | PlanificationPage.jsx:1592 | ok |
| `indisponibilites` | planning_semaine.py:457 | PlanificationPage.jsx:1393 | ok |
| `indisponibilites[].ids` | planning_semaine.py:55 | PlanificationPage.jsx:1410 | ok |
| `indisponibilites[].toute_l_equipe` | planning_semaine.py:57 | PlanificationPage.jsx:1490 | ok |
| `indisponibilites[].personnes` | planning_semaine.py:59 | PlanificationPage.jsx:1492 | ok |
| `indisponibilites[].du` | planning_semaine.py:60 | PlanificationPage.jsx:464 | ok |
| `indisponibilites[].au` | planning_semaine.py:60 | PlanificationPage.jsx:440 | ok |
| `indisponibilites[].motif` | planning_semaine.py:62 | PlanificationPage.jsx:1092 | ok |
| `indisponibilites[].libelle` | planning_semaine.py:62 | PlanificationPage.jsx:1159 | ok |
| `meteo` | planning_semaine.py:459 | PlanificationPage.jsx:1396 | ok |
| `meteo.seuil_pluie_mm` | planning_semaine.py:190 | — | servie, non lue ; ok |
| `meteo.seuil_vent_kmh` | planning_semaine.py:190 | — | servie, non lue ; ok |
| `meteo.risques` | planning_semaine.py:191 | PlanificationPage.jsx:1396 | ok |
| `meteo.risques[].nature` | planning_semaine.py:193 | — | servie, non lue ; ok |
| `meteo.risques[].causes` | planning_semaine.py:193 | PlanificationPage.jsx:1248 | ok |
| `meteo.risques[].texte` | planning_semaine.py:194 | PlanificationPage.jsx:1017 | ok |
| `a_confirmer_par_client` | planning_semaine.py:459 | — | toujours null, écrit ainsi dans le code ; ok |
| `peut_saisir_indisponibilite` | planning_semaine.py:458 | PlanificationPage.jsx:1394 | ok |
| `legende` | planning_semaine.py:460 | PlanificationPage.jsx:1509 | ok |
| `legende[].cle` | planning_semaine.py:460 | PlanificationPage.jsx:1199 | ok |

### `chantiers_synthese`

GET /api/django/installations/chantiers/synthese/

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `date` | synthese_chantiers.py:180 | InstallationsPage.jsx:113 | ok |
| `en_cours` | synthese_chantiers.py:181 | KanbanView.jsx:313 | ok |
| `a_l_heure` | synthese_chantiers.py:182 | — | servie, non lue ; ok |
| `en_retard` | synthese_chantiers.py:145 | KanbanView.jsx:98 | ok |
| `par_etape` | synthese_chantiers.py:184 | KanbanView.jsx:589 | ok |
| `par_etape[].cle` | synthese_chantiers.py:113 | KanbanView.jsx:316 | ok |
| `par_etape[].libelle` | synthese_chantiers.py:185 | KanbanView.jsx:316 | ok |
| `par_etape[].nombre` | synthese_chantiers.py:185 | KanbanView.jsx:447 | ok |
| `par_etape[].a_encaisser_ttc` | synthese_chantiers.py:186 | KanbanView.jsx:448 | ok |
| `filtres` | synthese_chantiers.py:189 | KanbanView.jsx:520 | ok |
| `filtres.tous` | synthese_chantiers.py:189 | KanbanView.jsx:316 | ok |
| `filtres.materiel_manquant` | synthese_chantiers.py:190 | KanbanView.jsx:318 | ok |
| `filtres.prets_a_poser` | synthese_chantiers.py:190 | KanbanView.jsx:319 | ok |
| `badge_materiel` | synthese_chantiers.py:191 | — | servie, non lue ; ok |
| `retards` | synthese_chantiers.py:192 | — | servie, non lue ; ok |
| `retards[].installation_id` | synthese_chantiers.py:95 | KanbanView.jsx:491 | ok |
| `retards[].reference` | synthese_chantiers.py:147 | KanbanView.jsx:64 | ok |
| `retards[].client` | synthese_chantiers.py:72 | ListView.jsx:210 | ok |
| `retards[].ville` | synthese_chantiers.py:148 | KanbanView.jsx:415 | ok |
| `retards[].jours_retard` | synthese_chantiers.py:148 | — | servie, non lue ; ok |
| `retards[].fin_prevue` | synthese_chantiers.py:149 | — | servie, non lue ; ok |
| `retards[].cause` | synthese_chantiers.py:150 | — | servie, non lue ; ok |
| `prets_a_poser.chantiers` | synthese_chantiers.py:193 | KanbanView.jsx:491 | ok |
| `prets_a_poser.chantiers[].resume` | synthese_chantiers.py:326 | — | servie, non lue ; ok |
| `a_encaisser` | synthese_chantiers.py:199 | — | servie, non lue ; ok |
| `a_encaisser.montant_ttc` | synthese_chantiers.py:114 | — | servie, non lue ; ok |
| `a_encaisser.nb_etapes` | synthese_chantiers.py:201 | — | servie, non lue ; ok |
| `positions` | synthese_chantiers.py:194 | KanbanView.jsx:529 | ok |
| `positions[].statut` | synthese_chantiers.py:130 | KanbanView.jsx:53 | ok |
| `positions[].latitude` | synthese_chantiers.py:312 | KanbanView.jsx:345 | ok |
| `positions[].longitude` | synthese_chantiers.py:312 | KanbanView.jsx:345 | ok |
| `clients_sans_nouvelle` | synthese_chantiers.py:195 | KanbanView.jsx:501 | ok |
| `clients_sans_nouvelle.seuil_jours` | synthese_chantiers.py:195 | — | servie, non lue ; ok |
| `clients_sans_nouvelle.chantiers[].jours` | synthese_chantiers.py:148 | KanbanView.jsx:99 | ok |
| `clients_sans_nouvelle.chantiers[].derniere_nouvelle` | synthese_chantiers.py:176 | — | servie, non lue ; ok |

### `intervention_photos_client`

GET /api/django/installations/interventions/<int:pk>/photos-client/

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `intervention` | photos_client.py:46 | FinDeJournee.jsx:265 | ok |
| `max` | photos_client.py:49 | FinDeJournee.jsx:92 | ok |
| `peut_choisir` | photos_client.py:42 | FinDeJournee.jsx:91 | ok |
| `photos` | photos_client.py:50 | FinDeJournee.jsx:21 | ok |
| `photos[].id` | photos_client.py:50 | FinDeJournee.jsx:75 | ok |
| `photos[].url` | photos_client.py:50 | FinDeJournee.jsx:149 | ok |
| `photos[].creneau` | photos_client.py:51 | FinDeJournee.jsx:138 | ok |
| `photos[].etat` | photos_client.py:47 | FinDeJournee.jsx:75 | ok |
| `bureau>.installation` | photos_client.py:101 | FinDeJournee.jsx:258 | ok |
| `bureau>.peut_relire` | photos_client.py:105 | PhotosDuClient.jsx:42 | ok |
| `bureau>.photos[].jour` | photos_client.py:89 | FinDeJournee.jsx:51 | ok |
| `bureau>.photos[].choisie_par` | photos_client.py:83 | PhotosDuClient.jsx:94 | ok |
| `bureau>.photos[].choisie_le` | photos_client.py:93 | — | servie, non lue ; ok |
| `bureau>.photos[].relue_par` | photos_client.py:94 | PhotosDuClient.jsx:100 | ok |
| `bureau>.photos[].relue_le` | photos_client.py:95 | — | servie, non lue ; ok |
| `requete_relire>.decision` | photos_client.py:124 | PhotosDuClient.jsx:46 | ok |
| `erreur_409>.detail` | photos_client.py:90 | — | servie, non lue ; ok |

### `ma_tournee_journee`

GET /api/django/installations/interventions/ma-tournee/?date=AAAA-MM-JJ

| clé | servie par | lue par | verdict |
|---|---|---|---|
| `date` | journee_terrain.py:210 | MaJourneePage.jsx:407 | ok |
| `stops` | intervention.py:2490 | MaJourneePage.jsx:482 | ok |
| `stops[].id` | journee_terrain.py:42 | MaJourneePage.jsx:484 | ok |
| `stops[].itineraire_url` | intervention.py:2532 | MaJourneePage.jsx:296 | ok |
| `stops[].jour_chantier` | journee_terrain.py:167 | MaJourneePage.jsx:280 | ok |
| `stops[].jour_chantier.n` | selectors_lot.py:178 | MaJourneePage.jsx:226 | ok |
| `stops[].jour_chantier.total` | journee_terrain.py:28 | MaJourneePage.jsx:260 | ok |
| `stops[].site_lat` | intervention.py:2537 | MaJourneePage.jsx:711 | ok |
| `stops[].site_lng` | intervention.py:2538 | MaJourneePage.jsx:712 | ok |
| `stops[].contact_site` | journee_terrain.py:168 | MaJourneePage.jsx:193 | ok |
| `stops[].contact_site.nom` | journee_terrain.py:130 | MaJourneePage.jsx:237 | ok |
| `stops[].contact_site.telephone` | journee_terrain.py:126 | MaJourneePage.jsx:196 | ok |
| `stops[].contact_site.peut_appeler` | journee_terrain.py:130 | MaJourneePage.jsx:196 | ok |
| `stops[].contact_site.motif` | journee_terrain.py:131 | MaJourneePage.jsx:194 | ok |
| `stops[].photos_client` | journee_terrain.py:169 | — | servie, non lue ; ok |
| `stops[].photos_client.choisies` | photos_client.py:127 | FinDeJournee.jsx:126 | ok |
| `stops[].photos_client.acceptees` | photos_client.py:127 | — | servie, non lue ; ok |
| `stops[].photos_client.max` | photos_client.py:127 | MaJourneePage.jsx:747 | ok |
| `stops[].photos_demandees` | journee_terrain.py:170 | — | servie, non lue ; ok |
| `stops[].photos_demandees.faits` | journee_terrain.py:28 | MaJourneePage.jsx:306 | ok |
| `stops[].checklist` | journee_terrain.py:171 | MaJourneePage.jsx:305 | ok |
| `stops[].series` | journee_terrain.py:172 | MaJourneePage.jsx:305 | ok |
| `stops[].series.jour` | journee_terrain.py:40 | MaJourneePage.jsx:316 | ok |
| `stops[].bilan_du_jour` | journee_terrain.py:174 | MaJourneePage.jsx:305 | ok |
| `stops[].bilan_du_jour.panneaux_poses` | journee_terrain.py:177 | FinDeJournee.jsx:327 | ok |
| `stops[].bilan_du_jour.chantier_nettoye` | journee_terrain.py:178 | FinDeJournee.jsx:207 | ok |
| `stops[].bilan_du_jour.photos` | journee_terrain.py:179 | MaJourneePage.jsx:316 | ok |
| `stops[].bilan_du_jour.checklist_jour` | journee_terrain.py:181 | MaJourneePage.jsx:310 | ok |
| `stops[].bilan_du_jour.series_jour` | journee_terrain.py:182 | FinDeJournee.jsx:353 | ok |
| `stops[].bilan_du_jour.series_total` | journee_terrain.py:183 | FinDeJournee.jsx:348 | ok |
| `stops[].bilan_du_jour.duree_sur_site_min` | journee_terrain.py:108 | FinDeJournee.jsx:218 | ok |
| `demain` | intervention.py:2490 | MaJourneePage.jsx:406 | ok |
| `demain.installation` | journee_terrain.py:202 | MaJourneePage.jsx:725 | ok |
| `demain.installation_reference` | journee_terrain.py:212 | MaJourneePage.jsx:293 | ok |
| `demain.client_nom` | journee_terrain.py:213 | MaJourneePage.jsx:293 | ok |
| `demain.heure_depart_depot` | journee_terrain.py:221 | MaJourneePage.jsx:439 | TOUJOURS null (C5) ; masquée à l’écran |
| `demain.a_charger` | journee_terrain.py:222 | MaJourneePage.jsx:426 | ok |
| `demain.a_charger[].designation` | journee_terrain.py:223 | MaJourneePage.jsx:235 | ok |
| `demain.a_charger[].quantite` | journee_terrain.py:223 | MaJourneePage.jsx:238 | ok |
