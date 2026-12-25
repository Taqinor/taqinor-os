# Serveur, synthèses et migrations : critique du tour 3

Tête lue : `c746f99da1` (branche `dev-l5-chantiers-lot3`), comparée à `origin/main` local (aucun `fetch`). Le commit suivant, `b67c4b3f1c`, ne touche ni `backend` ni `frontend`.
Les chemins sans dossier sont sous `backend/django_core/apps/installations/`. « **Exécuté** » : fonction appelée en Python sur des objets fabriqués, sans base, le jour fabriqué étant le 24/12/2026. « **Lu** » : non exécuté. Aucun test Django ni vitest lancé, aucun écran rejoué.

## 1. Le tour 2 est-il fermé ?

| Constat du tour 2 | Verdict | Preuve |
|---|---|---|
| S1. Carte rouge, fiche « À l'heure » | **ok** (lu) | `serializers.py:853-855` sert `etat_fiche` = `carte_chantier.py:751-757`, tiré de `etat_carte` ; `FicheChantier.jsx:166-169` l'affiche avec le composant de la carte |
| S2. Tranche des chantiers déjà avancés | **partiel** | Fermé avec `ventes_voir` (`synthese_chantiers.py:183-201`, lu). Reste ouvert sans ce droit : voir S7 |
| S3. Deux équipes | **partiel** | Carte, fiche et « Date et équipe » lisent `equipes_des_chantiers` ; Aujourd'hui, Matériel et Planning non : voir S4 |
| S4. Badge « Matériel » | **partiel** | Badge et écran Matériel partagent `chantiers_en_manque` ; le filtre de la liste non : voir S5 |
| M1. Cinquième point « client confirmé » | **ok** (lu) | Servi par `prochaine_action.py:121-126` ; `PretAPoser.jsx:60-66` ne l'ajoute pas deux fois |
| M2. Tranche d'un jalon | **ok** (lu) | `_tranche_du_jalon` prend `cle_echeance` d'abord (`synthese_chantiers.py:155-180`) |
| M3. Équipe du Matériel | **partiel** | Interventions annulées exclues ; repli sur une visite encore possible : voir M1 ci-dessous |
| M4. Comptes à portée limitée | **partiel**, limite déclarée (`rapports/srv-syntheses.md:191`) | `aujourdhui()` limite encore terrain et 7 jours au `queryset` (`synthese_chantiers.py:610-617`) |
| M5. « À déplacer » contre conflit | **partiel** | Voir M2 ci-dessous |
| M6. `get_model` d'une autre app | **partiel**, déclaré (`srv-syntheses.md:193`) | `carte_chantier.py:86-87, 251, 438, 489` ; `synthese_chantiers.py:493` ; `planning_semaine.py:335` ; `entete_chantier.py:170` |

## 2. Quatre jeux de faits et plus, sorties comparées (exécuté)

| Faits | Carte et fiche (`etat_et_action`) | Prochaine action de la fiche | Aujourd'hui (`_a_regler`) | Accord |
|---|---|---|---|---|
| En retard de 3 jours, sans nouvelle 9 jours | En retard de 3 jours | Terminer la pose | En retard de 3 jours. / Client sans nouvelle depuis 9 jours. | Oui |
| Réceptionné, solde dû | Solde à encaisser | Facturer : Solde | À encaisser : Solde. | Oui |
| Le même, compte sans `ventes_voir` | Solde à encaisser | **Facturer : Mise en service** | (aucune ligne) | **Non** (S7) |
| 2 articles manquants, pose dans 4 jours | 2 articles manquent pour la pose du 28 déc. | Commander le matériel manquant | 2 articles manquent pour la pose du 28 déc.**.** | Oui, sauf le double point (M4) |
| Pose, jour 2 sur 4 | Pose jour 2 sur 4 | Terminer la pose | (rien) | Oui pour l'état ; **non** pour la date (S3) |
| Installé, mise en service datée | Mise en service prévue le 26 déc. (vert) | Mise en service prévue le 26 déc. | **Installé depuis 6 jours, réception pas encore faite. / Fixer la réception** | **Non** (S1) |
| Réceptionné, facture complète impayée | Solde à encaisser | (non exécuté) | **aucune tranche** | **Non** (S2) |

## 3. Constats

### Bloquant
Aucun.

### Sérieux

**S1. Installé avec une mise en service datée : deux phrases et deux gestes.** Exécuté.
`carte_chantier.py:337-344` fait passer la mise en service avant la réception. `_a_regler` (`synthese_chantiers.py:985-991`) ne regarde pas `mise_en_service` et demande toujours la réception. La carte est verte (« tout va bien »), et le même chantier est dans « À régler ».

**S2. « Solde à encaisser » sur la carte, rien dans « À encaisser ».** Exécuté pour les tranches et pour la phrase, séparément.
La carte lit `reste_a_payer` (`carte_chantier.py:353-354, 606`). Aujourd'hui lit `_tranches_de_la_vente` (`synthese_chantiers.py:121-152`), qui écarte toute facture complète, de BC ou consolidée (`[]` obtenu) et rend `montant: None` pour la facture d'une version antérieure du devis, donc jamais comptée. Le total « À encaisser » est alors trop bas de tout ce reste. À confirmer sur les données : combien de chantiers sont concernés.

**S3. Pose commencée : trois dates pour un chantier.** Lu.
La fiche dit « pose depuis le [premier jour] » (`entete_chantier.py:340-354`, `debut_pose`), comme la page du client (`suivi_client.py:272-280`). La carte sert `date_pose` = `fait['date']`, la journée du jour ou la prochaine (`carte_chantier.py:731, 739`). La liste l'affiche sous « Pose prévue » (`ListView.jsx:233-240`) et la vue État écrit « Pose le [aujourd'hui] » (`VueEtatChantiers.jsx:32, 41`), alors que la pose a commencé avant.

**S4. « Équipe A » sur la carte et la fiche, « sans équipe » ailleurs.** Exécuté.
Jour 1 posé par l'Équipe A, jour 2 (aujourd'hui) sans équipe ni technicien. Obtenu : `equipes_des_chantiers` = « Équipe A » ; `equipe_de_pose` (celle du Matériel) = `None` ; ligne du Planning = `None` (« Sans équipe ») ; Aujourd'hui = « Pose aujourd'hui sans équipe. ».
Cause : le repli « dernière pose qui porte une équipe » (`entete_chantier.py:312-332`) n'existe que là. Autres lecteurs : `materiel_chantiers.py:477`, `synthese_chantiers.py:828-848`, `planning_semaine.py:502`. Le point « Date et équipe » de la fiche est donc vert pour une journée sans personne.

**S5. Filtre « Matériel manquant » : la pastille et la liste ne comptent pas pareil.** Lu.
La pastille montre `synthese.filtres.materiel_manquant`, chantiers à venir seulement (`synthese_chantiers.py:411-412`, `materiel_chantiers.py:66-76`). Le filtre garde tout chantier dont `materiel_resume.manques > 0`, « En cours » compris (`KanbanView.jsx:342, 619-620`). Un chantier à venir et un chantier en cours, chacun avec un manque : pastille 1, deux chantiers affichés.

**S6. Conflits : le Planning en compte 2, Aujourd'hui 1.** Exécuté.
Équipe A sur deux chantiers, et son membre Karim seul sur l'un des deux le même jour. `_conflits_a_venir` rend 1 conflit (`equipe`) ; le Planning garde aussi le conflit de personne que rend `_conflits_de_personnes`, donc 2. Le filtre « mêmes chantiers » n'existe que dans `synthese_chantiers.py:881-885`, pas dans `planning_semaine.py:576-583`. `test_conflits_de_la_semaine_identiques_au_planning` (`tests_synthese_chantiers.py:510-568`) ne couvre qu'un troisième chantier : il ne voit pas ce cas, que la docstring dit tenu.

**S7. Sans `ventes_voir`, la fiche nomme la mauvaise tranche (reste du S2 du tour 2).** Exécuté.
`tranche_due_cle` est absente, donc `_prochaine` prend `echeances[0]` (`prochaine_action.py:198-202`), la première échéance non facturée. Obtenu : « Facturer : Mise en service », avec dessous « Solde à encaisser. », et la carte dit « Solde à encaisser ».

**S8. Le jour du clic est encore dit comme une date de pose, jusque dans un document du client.** Exécuté pour l'acte de livraison, lu pour les autres.
Chantier « Planifié » sans pose fixée, estampillé au 24/12/2026 : `date_de_pose.date_saisie` rend `None`, mais `_livraison_defaut` (`apps/documents/contrats/contenu.py:1416-1431`) écrit « Pose le 24 décembre 2026 », et la même phrase en arabe, dans l'acte de livraison. Ce lecteur ignore aussi une intervention de pose replanifiée.
Mêmes lecteurs du champ brut :
- export Excel lancé depuis la liste, colonne « Pose prévue » (`apps/dataimport/exports_view.py:85`), contraire à la colonne de l'écran ;
- calendrier, son flux et la carte (`apps/reporting/calendar.py:228-237, 395, 507-510`, `apps/reporting/geo.py:270-282`) ;
- « Date de pose planifiée : ok » (`services.py:2213-2220`), rappels (`apps/notifications/sweeps.py:264-304`), assistant (`selectors_assistant.py:148, 195, 213-233, 313`).

Le constructeur l'a déclaré non corrigé (`rapports/srv-fiche.md:103`). Les autres écrans du module sont justes. Les chantiers estampillés avant cette branche n'ont pas la marque : leur date reste dite partout.

### Mineur

**M1. Matériel « déjà sur chantier » : l'équipe d'une visite peut passer pour celle de la pose.** Lu. `equipes_pose.get(pk) or equipes.get(pk)` (`materiel_chantiers.py:544`) se replie sur toute intervention non annulée, alors que la fiche ne nomme personne.

**M2. Un conflit dit, un jour pas marqué « à déplacer ».** Lu. `_poses_par_equipe` (`synthese_chantiers.py:749-758`) compte poses et travaux électriques ; les conflits comptent tous les types (`planning_semaine.py:563-575`). Une pose et une visite le même jour sur deux sites : ligne de conflit, mais jour non marqué.

**M3. Fiche : deux dates de début.** Lu. L'étape « En cours » de la frise porte la date du passage au journal (`entete_chantier.py:244-253`) ; l'entête de la même fiche dit le premier jour de pose. La page du client corrige cette étape (`suivi_client.py:129-130`), la fiche non. Écart dès que le statut est changé un autre jour que celui du début.

**M4. Double point dans une ligne d'Aujourd'hui.** Exécuté. « 2 articles manquent pour la pose du 28 déc.. » : `synthese_chantiers.py:982` ajoute un point à une phrase qui finit par un mois abrégé.

## 4. Points vérifiés sans constat

- **État** : carte, `etat_fiche` et « à l'heure » partent du même `_faits_et_etats` (lu).
- **Argent** : dérivé à la lecture, total = somme des lignes servies, une tranche une seule fois par vente, `a_encaisser` absent sans `ventes_voir`, montants absents sans `voit_montants_vente` (lu).
- **Conflits** : `conflit_id` est stable et calculable depuis une entrée du Planning, une ligne par conflit (lu).
- **Légende du Planning** : servie avec cinq entrées (`planning_semaine.py:38-44`) et affichée telle quelle. Les états du client (`a_confirmer`, `autre_date_proposee`) ont leur phrase (`PlanningSemaine.helpers.js:34-39`). La correspondance forme par forme avec le CSS n'a pas été vérifiée.
- **Requêtes** : lots partout ; par ligne seulement l'approvisionnement du Matériel (60 au plus), les séries attendues (20 au plus) et le remède d'un conflit (lu, non mesuré).
- **Sociétés** : chaque nouvelle requête lue filtre par société ou par des identifiants déjà filtrés (lu).
- **Migrations 0142 à 0148** (chargeur Django, sans base) : chaîne unique depuis 0141, seulement `CreateModel` et `AddField`, toutes réversibles, aucune donnée réécrite, aucun écart avec les modèles. `origin/main` local s'arrête à 0141 : pas de collision.
- **Gel** : le diff de `test_gel_l5_chantiers.py` ajoute un simulacre pour ACHT1531 et ne retire aucune assertion (lu).

## 5. Pas couvert

Aucun test lancé. Aucune vraie donnée : la fréquence de S2 et S8 est inconnue. Nombre de requêtes non mesuré. `contract_samples/chantiers_*.json` non comparés champ par champ aux réponses. Frise non exécutée (elle lit la base). `origin/main` non rafraîchi.

## 6. Facultatif

- `aujourdhui(aujourd_hui=)` accepte un jour, mais `preparations_chantiers` (`prochaine_action.py:63`), `_complements` et `_meteo` (`planning_semaine.py:364, 210`) relisent l'horloge. Sans effet en production ; un test qui fige le jour par le paramètre peut mentir.
- `materiel_chantiers.py` utilise `timezone.localdate()` et le reste `aujourd_hui_local()` : même jour tant que `TIME_ZONE` vaut `Africa/Casablanca` (`settings/base.py:668`). Les tests du Matériel et de la carte utilisent `date.today()`, l'horloge de la machine : ils peuvent échouer près de minuit.
- Le total arrondit la somme, les lignes arrondissent chaque montant : un centime d'écart possible si un reste dû a plus de deux décimales.
- `Installation.devis` n'est pas unique (`models_installation.py:118`) : deux chantiers d'un même devis se partagent une tranche sur Aujourd'hui, et chaque fiche la nomme.
- Matériel plafonne à 60 chantiers, le badge non (limite déclarée, `srv-syntheses.md:189`).
- « Complet, rangé pour X » (`materiel_chantiers.py:240-243`) ne dit pas que le client n'a pas confirmé.
