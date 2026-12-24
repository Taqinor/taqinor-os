# Serveur, synthèses et migrations : critique du tour 2

Tête lue : `66e0717f77` (branche `dev-l5-chantiers-lot3`), comparée à `origin/main` `75d4ab66ae`.
**Tout est « lu, non exécuté »** : aucun test, aucune base, aucun écran rejoué. Les chemins sans dossier sont sous `backend/django_core/apps/installations/`.

## 1. Les quatre observations faites à l'écran

| | Le code l'autorise encore ? | Où |
|---|---|---|
| (a) Rouge sur la carte, « À l'heure » sur la fiche | **OUI, inchangé** | `BandeauChantier.jsx:15-17`, `carte_chantier.py:674-680` sans appelant (S1) |
| (b) « Prêt à poser » avec 4 conditions sur 5 | **NON dans la synthèse**, corrigé (`synthese_chantiers.py:497-516`). **OUI ailleurs** : la clé servie reste sur 4 points, le cinquième n'existe que dans l'écran de la fiche | `prochaine_action.py:80-95`, `PretAPoser.jsx:62-66` (M1) |
| (c) Pastille 0/2 contre 3/5 | **NON**, corrigé : fil, carte, fiche, Matériel et Planning lisent `comptes_materiel` | `carte_chantier.py:206` |
| (d) « Solde à encaisser » alors que l'échéance due est la livraison | **OUI**, corrigé seulement si un jalon atteint porte la tranche et si le compte a `ventes_voir` | `carte_chantier.py:331-333`, `prochaine_action.py:161-168` (S2) |

## 2. Valeur par valeur : une seule règle ?

| Valeur | Lecteurs | Même fonction ? |
|---|---|---|
| En retard | carte, fiche, Aujourd'hui, Planning ; jumeau SQL du cockpit (`selectors_lot.py:53-72`) | Oui, `retard_du_chantier` |
| État (couleur) | carte : `etat_et_action` ; fiche : `retard` seul ; Aujourd'hui « à l'heure » : `en_cours - retards` | **Non** (S1) |
| Compte du matériel | carte, fiche, fil, Matériel, Planning | Oui, `comptes_materiel` |
| Badge « Matériel » du rail | Aujourd'hui : `badge_materiel` ; coque et Matériel : `manques_a_commander` | **Non** (S4) |
| Prêt à poser | fiche, synthèse : `preparations_chantiers` ; cinquième point : écran seul ; Matériel : sans le client | **En partie** (M1) |
| À encaisser | Aujourd'hui, carte, fiche : `_tranches_dues` | Oui, mais voir S2 |
| À facturer (Pilotage des chantiers) | `chantiers_a_facturer`, par clé d'échéance | **Autre règle** (M2) |
| Équipe de pose | phrase et « Prêt à poser ? » : `equipe_de_pose` ; entête et repli de la carte : `equipe_du_chantier` ; Matériel en pose : troisième règle | **Non** (S3, M3) |
| Date de pose | carte, fiche, Matériel, Planning, Aujourd'hui | Oui, `date_de_pose` / `date_retenue` |
| Conflits d'équipe | Planning ; Aujourd'hui redit le regroupement, tenu égal par un test | Oui pour les lignes « conflit » ; « à déplacer » suit une autre règle (M5) |
| Dossier réseau | `dossiers_en_lot` et `compute_chantier_readiness` | Même règle à la lecture |

## 3. Constats

### Bloquant
Aucun.

### Sérieux

**S1. Carte rouge, fiche « À l'heure » (observation a).**
`carte_chantier.py:674 etat_de_la_fiche` a été écrite pour ce défaut, mais son seul appelant est son test (`tests_carte_chantier.py:539-553`). `etat_carte` n'est servie qu'en liste (`serializers.py:570`, retirée hors liste) et `entete_chantier.py` ne la sert pas. `BandeauChantier.jsx:15-17` écrit donc « À l'heure » en vert dès que `retard.en_retard` est faux.
Scénario : chantier signé, pose dans 5 jours, acompte non reçu. Carte rouge « Pose prévue le X, acompte non reçu », fiche verte « À l'heure ».
Le test passe sans protéger l'écran.
Même écart sur Aujourd'hui : `synthese_chantiers.py:346` compte ce chantier « à l'heure » (formule déjà présente sur `origin/main`), contre la docstring « Un chantier « à régler » n'est jamais « à l'heure » ».

**S2. La tranche livraison ou pose des chantiers déjà avancés n'est jamais due (observation d).**
`_tranches_dues` (`synthese_chantiers.py:195-202`) ne compte une tranche que si un jalon ATTEINT la porte. Cette tranche n'est posée qu'à l'ARRIVÉE au statut (`jalon_reception.py:127-153`). La pose de la tranche est nouvelle dans ce lot (commit `ce1fa033c0`, rien sur `origin/main`), et aucune reprise n'existe : les migrations 0142 à 0148 n'ajoutent que des champs.
Scénario : un chantier passé « Matériel commandé » avant le déploiement garde un jalon sans tranche.
- « À encaisser » d'Aujourd'hui ne montre ni la livraison ni son montant : le total est trop bas, contre ACHT1530 (« Toute tranche exigible et non payée y figure »).
- Une fois réceptionné, si aucun jalon ne donne de tranche due, la carte dit « Solde à encaisser » et la fiche « Facturer : Livraison du matériel » avec « Solde à encaisser. » dessous : c'est l'École Al Manar.
- Si le jalon de réception porte le solde (`services.py:6646-6660`), les deux disent « Solde » alors que la livraison n'est pas facturée, et `argent_chantier.py:120` annonce la livraison comme prochaine échéance.

La même contradiction reste pour un compte sans `ventes_voir` : `tranche_due` est vide (`carte_chantier.py:515-527`), mais `echeances` est rempli sans regarder ce droit (`:582-583`). Le test `tests_prochaine_action.py:456` fige « Solde à encaisser » pour la carte dans les deux cas (sans jalon, sans droit), sans regarder la fiche.
À confirmer sur les données : combien de chantiers réels sont concernés.

**S3. Deux équipes sur la même fiche.**
L'entête lit `equipe_du_chantier`, qui se replie sur l'équipe de n'importe quelle intervention non annulée (`entete_chantier.py:287-313`). « Prêt à poser ? » et la phrase lisent `equipe_de_pose` (`date_de_pose.py:138-151`). La carte mêle les deux (`carte_chantier.py:655-656`).
- Visite faite par l'Équipe Youssef, pose datée sans équipe : entête « Équipe Youssef », et dessous « équipe à choisir ». Vu à l'écran sur la Coopérative Agdal (`verdicts-2/Chantiers.md`), non corrigé.
- Même visite, pose confiée à Karim seul : la carte dit Karim, l'entête de la fiche dit Équipe Youssef, qui ne pose pas.

**S4. Le badge « Matériel » du menu change selon l'écran.**
`synthese_chantiers.py:317-319, 354-355` compte tous les chantiers avant « Installé », « En cours » compris. `materiel_chantiers.py:376, 409-416, 444-445` ne compte que les chantiers à venir, dans la limite de 60. `AujourdhuiChantiers.jsx:702` lit le premier, `coque/contexteCoque.js:29-43` et `MaterielChantiers.jsx:589` le second.
Scénario : un seul chantier « En cours » avec un article manquant. Badge à 1 et ligne « Commander les manques » sur Aujourd'hui ; badge à 0 sur Matériel, et l'article n'y figure pas dans la liste à commander.
Le calcul du serveur existait déjà sur `origin/main`.

### Mineur

**M1. « 4 sur 4 » ou « 4 sur 5 » selon le compte.** Le serveur sert quatre points (`prochaine_action.py:80-95`) ; le cinquième vient d'une seconde route lue par l'écran, dont l'échec est avalé (`useConfirmationPose.js:29`). Sans cette réponse, la fiche affiche 4 sur 4, complet, alors que le client n'a pas confirmé. Vu pour le Technicien par `verdicts-2/Fiche.md` (T1) ; la cause chez lui est à confirmer. Le Matériel dit aussi « Complet, rangé pour X » sans la confirmation (`materiel_chantiers.py:169-174`).

**M2. Deux règles pour la tranche d'un jalon.** `jalons_non_factures` suit la clé écrite (`jalon_reception.py:50-71`). `_tranches_dues` ne lit pas `cle_echeance` et devine la tranche par la phase (`synthese_chantiers.py:147-163, 195-202`).
Scénario : deux tranches de matériel, la première déjà facturée et payée avant « Matériel commandé ». Le jalon reçoit la clé de la seconde. « À facturer » (`PilotageChantiersPage.jsx:39`) la dit due ; la synthèse prend la première, payée, et n'affiche rien.

**M3. Matériel, « déjà sur chantier » : l'équipe de la première intervention.** `materiel_chantiers.py:383-391, 447` prend la première équipe nommée, sans écarter une intervention annulée ni une visite, alors que `equipes_pose` est calculée ligne 397. Visite par A puis pose par B : Matériel dit A, la fiche dit B. `interventions.setdefault` (l. 386) lit de même une intervention annulée. Déjà ainsi sur `origin/main` (l. 228-236).

**M4. Aujourd'hui oublie les poses de l'équipe pour un compte à portée limitée.** Dans la même réponse, « À régler » lit `_miennes` (`synthese_chantiers.py:562-566`), mais « Sur le terrain », « Équipes sorties » et les 7 jours ne lisent que `scoper_interventions` (l. 538-543), limité au technicien désigné et au créateur. Un équipier non désigné voit sa pose au Planning, et sur Aujourd'hui son équipe « dispo » même si elle est sur site. La route est ouverte au module (`views/chantier_synthese.py:42-43`). Usage réel de cet écran par un technicien : à confirmer.

**M5. « À déplacer » ne suit pas la règle des conflits.** `_poses_par_equipe` (`synthese_chantiers.py:658-666`) ne compte que les poses. Une pose et un raccordement de la même équipe, le même jour, sur deux chantiers : conflit au Planning et dans « À régler », mais la ligne des 7 jours n'est pas « à déplacer ».

**M6. Lectures entre apps hors `selectors.py` / `services.py`.** Aucun import direct de `models` ou `views` de crm, ventes, stock, sav, achats ou documents dans le code nouveau. Mais des modèles sont lus par `django_apps.get_model`, que import-linter ne voit pas :
- nouveaux dans ce lot : `carte_chantier.py:422` (ventes.RegulatoryDossier), `:473` (sav.Equipement, alors que `sav.selectors.equipements_series_du_chantier` existe), `synthese_chantiers.py:431-432` (crm.LeadActivity, visites.VisiteTerrain), `argent_chantier.py:83`, `planning_semaine.py:333`, `materiel_chantiers.py:233` (stock.Produit) ;
- déjà sur `origin/main` : `carte_chantier.py:82, 97-98, 262`, `entete_chantier.py:169`.

## 4. Requêtes par chantier (N+1)

- `_tranches_dues` (18 requêtes au lieu de 12) : **corrigé à la lecture**. `_etats_des_ventes` (`synthese_chantiers.py:166-177`) ouvre le mémo de configuration hors requête HTTP, et les factures sont préchargées en lot (l. 224). Le compte de requêtes n'a pas été mesuré ici.
- Même appel sans ce mémo : `carte_chantier.py:561`, `prochaine_action.py:67`, `jalon_reception.jalons_non_factures`. Une requête de plus par vente, seulement hors HTTP (tâche, test).
- Restent, bornés : `_equipes_sorties` (`synthese_chantiers.py:614`), une requête par équipe pour un compte à portée limitée (déjà sur main) ; `approvisionnement_chantier` par chantier au Matériel (60 au plus) ; séries des chantiers en pose (20 au plus) ; `_quantites`, une lecture par chantier avec devis et sans nomenclature gelée.

## 5. Dates

- Aucun « aujourd'hui » en UTC dans le code nouveau : `aujourd_hui_local()` ou `timezone.localdate()`, avec `TIME_ZONE = 'Africa/Casablanca'` (`settings/base.py:668`).
- `date.today()` reste dans `views/chantier_fiche.py:88`, `planification_lot.py:126`, `planification_pose.py:177`, `selectors_assistant.py:261, 359` et `serializers.py:901`. Correct sous Linux (Django règle le fuseau du processus). Tous existaient déjà sur `origin/main`.
- Jours ouvrés du plan de charge : lundi à vendredi, sans jours fériés (`selectors.py:783-797`). Les absences sont retirées avec la même règle (`indisponibilites.py:65-68`), donc sans écart entre les deux.

## 6. Migrations 0142 à 0148

Aucun défaut.
- Chaîne droite depuis 0141, dernière migration d'`origin/main` : pas de collision. `records.__first__` suffit (Activity et Attachment naissent dans `records.0001`).
- Champs ajoutés seulement, nuls ou texte vide par défaut ; toutes réversibles ; conformes aux modèles.
- La contrainte unique (chantier, date de pose) tient avec `perimee_le` : `enregistrer_reponse` reprend la ligne existante (`confirmation_pose.py:286-302`).
- Absence de reprise de données : voir S2.

## 7. Optionnel

- Revenir en arrière sur 0145 ou 0146 réactive des réserves ou absences retirées ; sur 0144, laisse des absences sans cible ; sur 0142, 0143, 0147 et 0148, perd les réponses, choix de photos et clés.
- Pas d'index sur `retiree_le`. L'entête de 0142 cite D-CHL5-16.
- `compute_chantier_readiness` (`services.py:2133-2230`) dit « Tout le matériel requis est disponible » si le reste est seulement en route, et ne lit que `date_pose_prevue`. Aucun écran de `frontend/src` trouvé qui l'appelle.
- « Matériel complet » est coché quand le chantier n'a aucune ligne de matériel (`prochaine_action.py:85`, état absent). Comportement voulu ou non : à confirmer.
- `confirmation_pose.py:216, 244` importe `apps.records.models` directement (app hors de la liste demandée).

## 8. Non couvert

- Rien n'a été exécuté : ni test, ni compte de requêtes, ni migration sur une base remplie, ni écran.
- Données réelles non lues : nombre de chantiers touchés par S2, échéanciers à deux tranches de même phase (M2).
- Cause exacte du « 4 sur 4 » du Technicien ; règles de nivellement et de replanification en lot, lues en partie.
- Exactitude des montants et droits : autre mission (`serveur-montants-tour2.md`).
