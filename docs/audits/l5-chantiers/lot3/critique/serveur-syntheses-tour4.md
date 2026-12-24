# Serveur, synthèses du module Chantiers : critique du tour 4

Vérificateur neuf, lecture seule. Lecture commencée à `2b58a8b9dd`, contrôlée jusqu'à `ac7dce6cdd` (branche `dev-l5-chantiers-lot3`) : aucun des fichiers serveur de la surface n'a changé entre les deux (`git diff --stat 2b58a8b9dd..HEAD`). Seul lecteur touché : `KanbanView.jsx`, relu à la dernière tête.

Méthode : scripts `t1.py` à `t4.py` (dossier `scratchpad/c4-syntheses/`, sorties `.out` à côté). Ils appellent les vraies fonctions avec des chantiers fabriqués, jour 24/12/2026, connexion à la base refusée. « Exécuté » = sorti d'un de ces scripts. « Lu » = lecture du code seule. Chemins sous `backend/django_core/apps/installations/` sauf mention.

## 1. Sort des points du tour 3

| Point | Sort | Preuve |
|---|---|---|
| S1 mise en service / réception | **FERMÉ** | Exécuté. `synthese_chantiers.py:1058` appelle `etape_utile` : carte et ligne disent « Mise en service prévue le 28 déc. », geste `ouvrir_planning`. Sans mise en service : « Installé depuis 9 jours, réception pas encore faite. » |
| S2 solde absent d'« À encaisser » | **FERMÉ** | Exécuté. `_ajouter_les_soldes` (`synthese_chantiers.py:239`) : facture complète de 120 000 dont 20 000 payés, solde dû 100 000 (réceptionné et installé) ; solde de 30 000 déjà dû, pas compté deux fois ; tout payé, rien. Deux chantiers réceptionnés d'une même vente : une seule ligne (limite déclarée par le constructeur) |
| S3 trois dates pour une pose commencée | **PARTIEL** | Exécuté. Carte, liste et vue État disent le premier jour (`carte_chantier.py:271`). Le Matériel sert encore la prochaine journée (`materiel_chantiers.py:427`) : voir N5 |
| S4 équipe héritée | **PARTIEL** | Exécuté. Fiche, carte, terrain d'Aujourd'hui, Planning : « Équipe A » partout. Restent trois lecteurs : N3, N4, N6 |
| S5 pastille / filtre « Matériel manquant » | **OUVERT à l'écran** | Exécuté pour les deux règles : pastille 1, filtre 2. La clé juste existe (`carte_chantier.py:755`), mais `serializers.py` ne l'expose pas et `KanbanView.jsx:344` compte toujours `materiel_resume.manques > 0`. Le test ajouté (`tests_synthese_chantiers.py:165-175`) lit `cartes_de_la_page` directement, pas la route : il est vert alors que l'écran est faux |
| S6 conflits 1 contre 2 | **FERMÉ** | Exécuté. Équipe A sur deux chantiers et Karim seul sur l'un : `equipe` + `personne`. Le test de parité couvre maintenant ce cas (`tests_synthese_chantiers.py:578`) |
| S7 mauvaise tranche sans `ventes_voir` | **FERMÉ** | Exécuté. `prochaine_action.py:199` : sans clé, la fiche dit « Solde à encaisser », comme la carte ; avec clé, « Facturer : Solde » |
| S8 date du clic dite comme date de pose | **PARTIEL** | Exécuté pour l'acte : chantier estampillé, « Date de pose à convenir » ; Lahcen, « Pose le 28 décembre 2026 », comme la fiche. Les autres lecteurs restent ouverts : N7 |
| M1 équipe d'une visite | **FERMÉ** | Exécuté : visite d'une équipe, pose sans personne, rend `None` |
| M2 conflit sans « à déplacer » | **FERMÉ** | Exécuté : pose et contrôle, conflit dit et pose marquée |
| M3 deux dates de début sur la fiche | **OUVERT** | Exécuté. Pose commencée le 20, étape passée le 23 : frise de la fiche 23/12, page du client 20/12. `entete_chantier.py:244` n'a pas la correction de `suivi_client.py:137-138` |
| M4 double point | **FERMÉ** | Exécuté |

Total : 7 fermés (S1, S2, S6, S7, M1, M2, M4), 3 partiels (S3, S4, S8), 2 ouverts (S5, M3).

## 2. Les quatre cas vus à l'écran

| Cas | Réponse |
|---|---|
| Pose de plusieurs jours qui devait finir avant-hier | **Faux dès qu'une journée est datée d'aujourd'hui ou plus tard** (N1). Juste sans journée à venir : 2 jours |
| Article au stock 0 dans la liste à charger | **Oui, chargé sans aucune mention** (N2a) |
| Prestations comptées comme articles | **Oui dans « prêts / total »**, et elles peuvent se retrouver « à commander » (N2b) |
| « Rangé pour l'équipe » alors que tout est sorti | **Oui** (N2c) |

## 3. Constats

### Bloquant

Aucun.

### Sérieux

**N1. Un chantier en retard est dit « à l'heure » dès qu'une journée de pose est datée d'aujourd'hui ou plus tard.** Exécuté.
`date_de_pose.py:157-167` part de la pose retenue (la prochaine), puis `fin_de_pose` (`:146-155`) écarte la fin prévue parce qu'elle précède cette pose.

| Entrées (fin prévue 22/12, jour 24/12, « En cours ») | Obtenu | Attendu (D-CHL5-6) |
|---|---|---|
| Aucune journée à venir | 2 jours de retard | 2 jours |
| Journées 20, 21 et 27/12 (Hôtel Al Kasbah) | `en_retard: false`, carte verte « Pose en cours, prochaine journée le 27 déc. » | 2 jours |
| Journées 20 et 24/12 (on pose encore aujourd'hui) | `en_retard: false` | 2 jours |

- La décision, confirmée par Reda « rien à changer », dit : fin de pose prévue passée. Une journée de rattrapage ne change pas cette fin.
- Le contrat lui-même attend l'inverse du code : `contract_samples/chantiers_liste_carte.json`, « En retard de 2 jours, reprise mar. 22 ». Aucune règle ne peut plus produire un retard avec une reprise, et la phrase servie (`carte_chantier.py:676`) n'a pas le mot « reprise ».
- Faux partout ensemble : carte, fiche, `retards[]` et « à l'heure » d'Aujourd'hui, `retard_jours` du Planning, cockpit (`selectors_lot.chantiers_en_retard_qs`, jumelle SQL). L'assistant, lui, dit `pose_depassee` pour le même chantier.
- Le vrai report n'a pas besoin de cette exception : `planification_pose.py:126` efface déjà une fin prévue antérieure à la nouvelle date.
- Attention en corrigeant : `tests_retard_chantier.py:140` et `:165` figent le mauvais comportement (fin prévue passée, pose à venir, « pas en retard »). Ils contredisent D-CHL5-6 et sont à réécrire, avec `fin_retenue_sql`.

**N2. Le Matériel ne sait pas ce qui se charge.** Exécuté.
- **a. Stock nul.** `_lignes_nomenclature` (`materiel_chantiers.py:280`) rend « requis moins déjà sorti » et ne lit jamais le stock. Coffret AC 25 A à stock 0 : listé « 1 à charger ». La réponse ne porte que `designation`, `quantite`, `unite`, donc l'écran ne peut pas le signaler. Même absence quand une préparation existe (lu).
- **b. Prestations.** `_est_prestation` (`materiel_chantiers.py:188`) ne sert qu'à la liste à charger. `comptes_materiel` (`carte_chantier.py:195`) compte les prestations : 8 matériels et 2 prestations donnent « 10 / 10 ». Prestations à stock 0 : « 1 / 3 », « À commander », avec Installation et Transport dans le manque, donc le badge, « Matériel manquant », et la fiche « Commander le matériel manquant » sont faux aussi. Dans la liste à charger, une prestation sans catégorie « service » ni rôle déclaré passe encore, ainsi qu'une ligne libre « Transport ».
- **c. Déjà sorti.** `_evaluer` (`materiel_chantiers.py:243`) ne regarde pas `deja_sorti`. Tout sorti : « Complet, rangé pour Équipe A » et le geste d'impression, alors que la liste du même chantier est servie `source: 'deja_sorti'`.

### Moyens

**N3. « Équipes sorties » ignore l'équipe héritée.** Exécuté.
`_equipes_sorties` (`synthese_chantiers.py:736`) ne lit que l'affectation écrite. Équipe A a posé hier ; la journée d'aujourd'hui n'a pas d'affectation et l'arrivée est notée. Le même écran dit « Équipe A, sur site » dans « Sur le terrain » et « Équipe A, dispo » dans les équipes, avec 0 sortie. Avec l'affectation écrite : « sur site ».

**N4. Une pose héritée d'une équipe absente n'est jamais « à déplacer ».** Exécuté.
`_a_deplacer` (`synthese_chantiers.py:813`) cherche l'absence par `equipe_ref_id`, vide ici. Équipe A au garage ce jour-là : pose affectée, `True` ; pose héritée, `False`. Le Planning range pourtant cette pose sur la ligne d'Équipe A, jour haché. Aucune ligne « à déplacer » n'est donc servie.

**N5. Matériel, « Déjà sur chantier » : une autre date de pose que la carte et la fiche.** Exécuté.
Pose commencée le 20, prochaine journée le 27 : le Matériel sert `date_pose` 27/12 et l'écran écrit « pose dim. 27 déc. » (`MaterielChantiers.jsx`, `LigneEnPose` et `TuileEnPose`) ; la carte dit 20/12. Il faut soit le premier jour, soit le mot « prochaine journée ».

**N7. Les lecteurs restants de la date brute (suite de S8).** Lu, sauf l'assistant (exécuté).
Lahcen : fiche 28/12, assistant 29/12. Chantier estampillé : fiche sans date, assistant 24/12, puis `pose_depassee` le lendemain pour une pose que personne n'a fixée.
- `selectors_assistant.py:148, 195, 213-215, 222, 233, 263, 313`, qui porte en plus sa propre règle du retard (`:156`).
- `apps/dataimport/exports_view.py:85` ; `apps/reporting/calendar.py:228-237, 395, 507-510` ; `apps/reporting/geo.py:270-282` ; `apps/notifications/sweeps.py:280-304` ; `services.py:2213-2218, 2236`.
- Deux lecteurs pas cités au tour 3 : « mes travaux » (`selectors.py:2834`) et le diagramme de Gantt (`views/installation.py:1444`).

### Mineurs

**N6. Page du client : l'équipe de la seule intervention retenue.** Exécuté pour les valeurs. `suivi_client.py:310` n'utilise pas `equipes_des_chantiers` : la fiche dit « Équipe A », le client reçoit `chef_prenom` vide et `effectif` 0. L'écran retombe sur « Notre équipe » sans nombre : rien de faux n'est affiché, l'information manque. L'écran ne le montre qu'avant la pose.

**N8. Bandeau des 7 jours du Matériel : une pose à venir de plusieurs jours compte pour un seul.** Lu. `materiel_chantiers.py:508-510` n'ajoute que la date retenue ; `:513-516` ajoute tous les jours des chantiers en cours. Pose « Planifié » du 26 au 28 : 1 jour au bandeau, 3 au Planning.

**N9. Mise en service datée : « tout va bien » et « À régler » à la fois.** Exécuté. Reste de S1 : la phrase est la même, mais la carte est verte, le chantier compte « à l'heure », et sa ligne reste dans « À régler » sous le genre `reception`.

## 4. Pas couvert

- Aucun test Django lancé, aucune base, aucun écran ouvert. Les réponses HTTP complètes ne sont pas rejouées : les fonctions le sont une par une, certaines lectures de base étant remplacées par des faits fabriqués.
- `_tranches_dues` en entier (lecture des jalons et des factures) : lu ; seul `_ajouter_les_soldes` est exécuté.
- La jumelle SQL du retard : lue, pas exécutée. Son texte dit lui-même « quand une pose est à venir : aucun retard ».
- Fréquence de N2b et N7 sur les vraies données : inconnue.
- Droits, montants et nombre de requêtes : non revus à ce tour.

## 5. OPTIONNEL

- `duree_pose_jours` n'est lu par aucune règle du retard : pose d'hier prévue sur 3 jours, sans fin saisie ni journées, « en retard de 1 jour » (exécuté), alors que la page du client dit trois jours. Conforme à la lettre de D-CHL5-6 ; à trancher seulement si le cas existe.
- Aujourd'hui sert `nb_a_regler`, mais l'écran ne le dit pas : « 13 dont 10 à l'heure et 0 en retard » laisse 3 chantiers sans explication (déjà au verdict écran AU4-8).
- Le contrat `chantiers_liste_carte.json` garde une phrase de retard que le serveur ne sait pas produire (voir N1).
