# Rapport du lot `srv-syntheses` (Chantiers L5, lot 3)

Branche `lane/l5ch3-srv-syntheses`, partie de `origin/dev-l5-chantiers-lot3` (3449a0eb). Aucune PR, aucune fusion, aucune migration.

1. **Contrat d'abord** — `5a4f14dc` : `chantiers_synthese.json`, `chantiers_aujourdhui.json`, `chantiers_planning_semaine.json` (dont le bloc `saisie_indisponibilite`), `chantiers_materiel.json` étendus, tests de forme ajoutés. Textes d'exemple réalignés ensuite sur ce que le serveur écrit (météo : « … : pose à revoir (Riad Fassi). » ; sans nouvelle : « Client sans nouvelle depuis 9 jours. »).
2. **ACHT1511** — `ad90490e` : position du site servie (`synthese.positions[]`, `latitude`/`longitude` sur les cartes du planning), `null` les deux si l'une manque (`carte_chantier.position_du_site`).
3. **ACHT1527** — `de692dc9` : `charge[]` porte `jours_occupes`, `nb_chantiers`, `premier_jour`, `dernier_jour` ; le remède d'un conflit nomme `nom_personne` et `equipe_nom` ; `legende` complète (4 entrées).
4. **ACHT1513** — `7436fa18` : UNE lecture `planning_semaine.qui_sort` / `sorties_du_jour` pour la grille du Planning et « À charger demain matin » ; une sortie sans liste de chargement est servie (`lignes: []`). Constat : le serveur servait déjà Villa Idrissi dans la ligne « Sans équipe » du planning depuis le lot 2 ; l'écart restant est à l'écran (lot planning).
5. **ACHT1512** — `7b16e661` : `carte_chantier.etape_utile` et `phrase_reception` (carte de « Par étape » et ligne d'Aujourd'hui : même phrase). Réceptionné avec une tranche due ⇒ « Solde à encaisser ». Lecteurs trouvés : la carte (`carte_chantier.etat_et_action`), la ligne d'Aujourd'hui (`synthese_chantiers._a_regler`), la prochaine action de la fiche (`prochaine_action._prochaine`). **Pas fait** : le troisième n'appelle pas encore la même fonction (`prochaine_action.py` n'est pas à ce lot) ; mêmes sources et même ordre, à brancher par son propriétaire.
6. **ACHT1900** — `9ed2bee4` : `planning_semaine.lire_indisponibilites` (LA lecture, Planning et Aujourd'hui) ; routes `GET/POST equipes/{id}/indisponibilites/` et `POST …/indisponibilites/retirer/` (`views/equipe.py`, garde `SaisieIndisponibilite` : qui planifie, jamais le Technicien ; AUD421 respecté par `declared_action_permissions`). Aujourd'hui : `statut: indisponible`, `motif`, `jusquau`, ligne des 7 jours, `retards[].cause`. **Modèle** : la cible ÉQUIPE n'était pas poussée sur `origin/lane/l5ch3-srv-terrain` à la lecture (24/12). Le code lit et écrit le champ `equipe` d'`IndisponibiliteRessource` dès qu'il existe (`planning_semaine.cible_equipe`, champs supposés : `equipe`, `date_debut`, `date_fin`, `motif`, `type_indispo`, `created_by`, `company`) ; d'ici là, un geste pose l'absence de chaque membre (FG302, déjà respectée par la proposition de créneau). À vérifier quand la migration arrive : nom du champ `equipe`, et que `clean()` admet la cible équipe seule.
7. **ACHT1901** — `467ccf06` : seuils en un endroit (`weather.SEUIL_PLUIE_MM = 5`, `SEUIL_VENT_KMH = 40`, règle `weather.causes_du_risque` ; vent STRICTEMENT au-dessus de 40, `evaluate_risk` et le message de « Ma journée » la suivent). Servi : `planning.meteo` (`null` sans prévision) et `aujourdhui.meteo_a_risque`, pose et électricité (`raccordement`, `mise_en_service`, `reverification_62446`). **Comment c'est servi** : `weather.risques_meteo` ne lit QUE le cache (un `get_many`, aucun appel réseau) ; le cache est rempli par tout `fetch_forecast` réussi (balayage J+3, météo de « Ma journée »), gardé 4 jours. Rien sur une route publique. **Reste (hors lot, `tasks.py`)** : le balayage ne couvre que les poses à J+3 ; pour couvrir 7 jours et l'électricité il doit appeler `weather.memoriser_previsions(lat, lng, debut)` (écrit, prêt, non branché). Hypothèses à confirmer : « pluie annoncée » = au moins 5 mm (seuil existant) ; la ligne « Soleil · 19° » de la maquette n'a pas de source.
8. **ACHT1904** — `e8066c4f` : `synthese_chantiers.dernieres_nouvelles` (5 requêtes pour tous les chantiers), `SEUIL_SANS_NOUVELLE_JOURS = 7`, servi dans `synthese.clients_sans_nouvelle` et en ligne `client_sans_nouvelle` d'« À régler » (après les réceptions, jamais en double d'un retard). Comptent : WhatsApp, courriel, appel noté (sauf « non joint » : mon interprétation), visite technique réalisée, arrivée de l'équipe, avis de livraison, passage d'étape ; plancher = création du chantier. **Écart au brief** : le CRM et les visites sont lus par `apps.get_model` (comme `carte_chantier` pour le stock), pas par `crm/selectors.py`, qui n'est pas à ce lot : une fonction de lecture en lot y serait plus propre.

**Contrôles lancés (24/12)** — `flake8 --max-line-length=120` + `py_compile` sur chaque fichier modifié avant chaque commit : aucun message. `lint-imports` (import-linter 2.11) : « Contracts: 22 kept, 0 broken. » `python scripts/check_forme_code.py --base origin/main` : « OK — forme du code conforme (C20) ». `python scripts/check_ownership.py` : « OK — 20591 fichiers, chacun à UN propriétaire ». `python scripts/check_action_permission_override.py` : OK. `python scripts/check_api_contract.py` : « OK : 2412 appel(s) frontend ». `python scripts/check_api_shapes.py` : OK après `--write` (`docs/api-contracts.md`, 2 lignes, dans le commit du rapport).

**Non lancé** : AUCUN test Django (ni Django ni base dans cette session, base de test interdite). Tous les tests ajoutés (`tests_synthese_chantiers`, `tests_planning_semaine`, `tests_materiel_chantiers`, `tests_carte_chantier`, `tests_fg302_indispo`, `tests_xfsm21_meteo_planning`) sont à faire tourner par la CI ; le test de nombre de requêtes d'« Aujourd'hui » (`test_nombre_de_requetes_constant`) est à surveiller. `docs/openapi-schema.yml` n'est pas régénéré (trois routes nouvelles sur `equipes/`) : à régénérer par qui a Django.

**Gel** : `test_gel_l5_chantiers.py` et `test_regime.py` non touchés (`git diff --name-only 3449a0eb HEAD` : 0 ligne). **Fichiers partagés touchés** : aucun (`installationsApi.js`, `ownership.yml`, `urls.py` intacts ; les routes passent par le routeur existant des équipes). Aucun fichier neuf.

**À juger à l'écran** : la phrase de chaque carte de « Par étape » ; hachures et ligne d'une équipe absente (Planning, Aujourd'hui) ; le geste de saisie ; la vue « Carte » ; le texte météo ; la ligne « Client sans nouvelle » et son bouton « Donner des nouvelles » (le geste `donner_nouvelles` est à câbler côté écran).

## Rejeu P4 n°1 (24/12) — défauts 4 et 5

Branche fusionnée avec `origin/dev-l5-chantiers-lot3` (c817442a) par `git merge --no-ff`, sans conflit. Aucun code modifié : les deux défauts ont été examinés, voici ce que les faits disent.

- **Défaut 4 (Matériel : « Aucune équipe ne sort demain »)** — déjà corrigé par ACHT1513 (`7436fa18`), que le banc du rejeu n'avait pas : `git merge-base --is-ancestor 7436fa18 8b5af2567` répond non, et `git diff 8b5af2567 origin/dev-l5-chantiers-lot3 -- …/materiel_chantiers.py` montre exactement ce commit (46 lignes ajoutées, 36 retirées). Cause sur le banc : l'ancien `_a_charger` ne servait que les interventions ayant une liste de chargement préparée ; la pose d'Atlas jour 3 n'en avait pas. Depuis `7436fa18`, toute intervention non annulée datée de demain est servie (`planning_semaine.sorties_du_jour`, aucun filtre de statut, de jour férié ni de liste) ; test `tests_materiel_chantiers.test_acht1513_technicien_lit_la_sortie_de_demain` (non lancé ici). À rejouer sur un banc à jour.
- **Défaut 5, l'heure (08:12 contre 09:12)** — `synthese_chantiers` convertit bien au fuseau du Maroc (`timezone.localtime`, `TIME_ZONE = 'Africa/Casablanca'`). C'est 08:12 qui est juste : le Maroc est repassé à GMT (UTC+0) de façon permanente le 20/09/2026, et la base des fuseaux du serveur le sait (tzdata 2026f : `python3 -c "…astimezone(ZoneInfo('Africa/Casablanca'))"` rend `2026-12-24 08:12:00+00:00` ; Node, tz 2026e, rend aussi 08:12). Les écrans du technicien calculent l'heure dans le NAVIGATEUR, dont la base de fuseaux est plus ancienne (encore UTC+1) : ce sont eux qui ont une heure d'avance, de même que « 01:28 » contre « 00:28 » dans le fil. **Risque réel** : tout téléphone dont le système n'a pas reçu la mise à jour des fuseaux affichera une heure de trop. Remède hors de ce lot (écrans et réponses du terrain) : faire servir les heures déjà mises en forme par le serveur (ou un décalage servi), et vérifier que l'image de production embarque un tzdata d'après septembre 2026.
- **Défaut 5, « Sur site » après la fin de journée** — la règle d'« Aujourd'hui » (`_statut_terrain`) suit déjà le retour noté : un retour au dépôt postérieur à l'arrivée ferme la journée (« Rentré au dépôt »). Sur le banc, le retour a été horodaté par l'horloge RÉELLE du serveur (24/12 00:28Z) alors que l'arrivée semée est à 08:12Z le même jour, donc dans le futur du clic : le retour précède l'arrivée et la règle lit « l'équipe est repartie sur site ». En vie réelle un retour suit toujours l'arrivée. Je n'ai pas changé la règle (la remplacer par « tout retour ferme la journée » effacerait une équipe réellement repartie l'après-midi) ; si l'orchestration préfère cette simplification, c'est une ligne dans `_statut_terrain`. Pour rejouer : semer l'arrivée avant l'heure réelle du rejeu, ou figer aussi l'horloge du serveur.

## Critique adverse (24/12) — corrections

Branche fusionnée avec `origin/dev-l5-chantiers-lot3` (`ac8247a0`, sans conflit). Critique lue : `docs/audits/l5-chantiers/lot3/critique/srv-syntheses.md`. Morceaux à fichiers disjoints confiés à des sous-agents en parallèle (modèle nommé, règle d'ancrage mot pour mot), chaque diff relu avant le push. **Aucun test Django lancé** (Django absent, base de test interdite) : tout test cité est écrit, non exécuté.

| Écart | Commit | Ce qui change | Test écrit |
|---|---|---|---|
| **B1** équipe absente encore proposée | `58980924`, `f1eb8811` et `bf4473ca` (module `indisponibilites.py`, fichier neuf : `selectors.py` est borné par la garde de forme) | UNE lecture `indisponibilites.absences_des_personnes` (la personne OU une équipe dont elle est membre, une requête, société filtrée) ; `ressource_indisponible`, `contexte_planification` (créneau suggéré, remède de conflit, replanification en lot) et `_camionnette_indispo_jours` y passent ; l'assistant des visites passe par `ressource_indisponible`, donc corrigé sans y toucher. Les deux tests qui contredisaient le code sont réécrits (l'assertion `ressource_indisponible` est gardée). | `tests_fg302_indispo` |
| **S6** retrait qui efface | `58980924` | `retirer` marque `retiree_le` / `retiree_par` (migration 0146 de `srv-terrain`), rien n'est supprimé ; `indisponibilites_actives()` est le départ de toute lecture, une ligne retirée n'est lue nulle part. Seules les lignes de l'ÉQUIPE se retirent ici (plus l'absence personnelle d'un membre). Durée bornée à 366 jours (l'`OverflowError` du 31/12/9999 de la rubrique OPTIONNEL). | `tests_fg302_indispo` (2 tests sautés tant que 0146 n'est pas dans la branche) |
| **S1** météo servie au Technicien | `82d19681` | `planning.meteo` = `null` et `aujourdhui.meteo_a_risque` = `[]` pour le rôle Technicien (`planning_semaine.voit_la_meteo_a_risque`, même règle que la fiche réservée au bureau). | `tests_planning_semaine`, `tests_synthese_chantiers` |
| **S2** risque jamais alimenté | `9674a184` | `tasks.meteo_planning_j3` appelle d'abord `weather.memoriser_previsions` : un appel par site distinct, d'aujourd'hui à J+7, pose et électricité, poses datées sans intervention comprises ; retour enrichi de `sites_prevus` ; le comportement J+3 est inchangé. Horaire inchangé (06:30 chaque jour). | `tests_xfsm21_meteo_planning` |
| **S3** « Aucune équipe ne sort demain » | `cb467a01` | Pour « À charger », la portée est celle des INTERVENTIONS du compte (`scoper_interventions`) : le technicien affecté à l'intervention de demain voit sa sortie sans être responsable du chantier ; la sortie d'un autre reste cachée. Le test qui masquait le cas est réécrit (rôle Technicien réel, autre responsable). | `tests_materiel_chantiers` |
| **S4** carte et fiche divergent | `7e890619` | `carte_chantier.etape_utile(chantier, faits)` décide seule ; la carte et `prochaine_action` l'appellent sur les mêmes faits lus en lot (`faits_des_chantiers`). Réceptionné avec un reste à payer (facturé ou non) : « Solde à encaisser », jamais « tout va bien ». | `tests_carte_chantier`, `tests_prochaine_action` (parité sur 9 cas) |
| **B2** réserve retirée comptée ouverte | `7e890619` | Carte et fiche écartent `retiree_le`. | `tests_carte_chantier` |
| **S5** poses datées sans intervention | `82d19681` | « Aujourd'hui » lit `planning_semaine._dates_sans_intervention` : la pose est dans les 7 jours (ligne `equipe: null`) et dans la météo. | `tests_synthese_chantiers` |
| **S7** « Donner des nouvelles » n'enregistre rien | `82d19681` | Nouvelle route `POST chantiers/<id>/nouvelle-donnee/` (bureau, grille « Gérer », jamais le Technicien ; autre société 404) : une ligne au journal du chantier marquée `nouvelle_client`. **C'est cet événement qui compte** : `dernieres_nouvelles` le lit, la ligne « sans nouvelle » disparaît. Entrée `noterNouvelleDonnee` ajoutée à `installationsApi.js` (ajout seul). | `tests_synthese_chantiers` |
| **M1** météo sur le passé | `82d19681` | Un travail d'un jour passé ou terminé n'a plus d'entrée de risque. | `tests_planning_semaine`, `tests_synthese_chantiers` |

**Phrases changées, à juger à l'écran (S4)** — carte : l'acompte passe devant le matériel (« Acompte attendu, 1 article manque ») ; « Dossier réseau à faire avancer » / « Pose prévue le X, dossier réseau non approuvé » ; « Pose en cours, 1 article manque ». Fiche : facturé impayé → « Solde à encaisser » (avant : « Clôturer le chantier ») ; réserve ouverte → « Lever les réserves avant de clôturer » (libellé NOUVEAU).

**Ce qui reste, hors de mes fichiers (non touché)**
- **Écran** : le bouton « Donner des nouvelles » (`AujourdhuiChantiers.jsx`, `FicheChantier.jsx`) doit appeler `installationsApi.noterNouvelleDonnee(id)` quand l'utilisateur ouvre WhatsApp ; tant que ce n'est pas fait, la ligne ne disparaît pas à l'écran. L'écran d'indisponibilité : `ids` n'a plus qu'un élément, le refus « équipe sans membre » n'existe plus.
- **B2** : comptent encore une réserve retirée `serializers.py:461`, `services.py:2772` (blocage de la remise), `services.py:2994`, `views/intervention.py:79`.
- `services.py::sync_indisponibilite_maintenance` lit `IndisponibiliteRessource.objects` directement : après 0146, une ligne de maintenance retirée compterait encore comme « déjà ouverte ». Partir de `indisponibilites.indisponibilites_actives()`.
- **S3, limite** : un simple MEMBRE de l'équipe de l'intervention (ni `technicien` ni créateur) n'est pas dans `scoper_interventions` ; « Ma journée » filtre pareil. Décision de portée à prendre.
- **M2** : `dernieres_nouvelles` lit le CRM et les visites par `apps.get_model`, et `carte_chantier.dossiers_en_lot` lit `ventes.RegulatoryDossier` de même : une lecture par `selectors.py` de ces apps serait la forme voulue (fichiers d'autres lots).
- L'absence d'une équipe archivée (`actif=False`) bloque encore ses membres : non tranché.
- `docs/openapi-schema.yml` à régénérer (routes d'indisponibilité, `nouvelle-donnee`).

## ACHT1530 (décision de Reda du 24/12) — « À encaisser » : toute tranche exigible et non payée

**Fait** (`synthese_chantiers.py`, tests écrits dans `tests_synthese_chantiers.py`, **non exécutés**) :
- `_tranches_dues(company, user, chantiers)` est LA lecture : toute tranche exigible (jalon atteint qui la porte) et non payée, FACTURÉE OU NON, attribuée une seule fois par vente (deux jalons ou deux chantiers du même devis ne la comptent pas deux fois ; une tranche payée garde sa place pour qu'un jalon n'en prenne pas une autre).
- Synthèse : `a_encaisser.tranches` = `[{installation_id, cle, libelle, montant_ttc}]` (ajout seul ; libellé de l'échéancier ; montant gardé par le droit de voir les montants de vente, comme avant). Totaux et `a_encaisser_ttc` par étape : mêmes clés, comptent maintenant toutes ces tranches ; `nb_etapes` compte des tranches.
- « À régler » d'Aujourd'hui n'avait AUCUNE ligne d'argent : nouveau genre `a_encaisser`, une ligne par chantier qui nomme ses tranches (geste `demander_acompte` si l'acompte est seul, sinon `facturer_etape`).
- `tranches_a_encaisser(company, user, chantiers)` → `{installation_id: [{cle, libelle, montant_ttc|None}]}` : la fonction publique pour la carte et la fiche.
- Constat : l'ancien code ne comptait jamais la tranche matériel (clé `intermediaire` cherchée comme `materiel`).

**Choix faits, à confirmer par Reda**
- L'acompte, qu'aucun jalon ne porte seul, est exigible dès qu'un chantier non clôturé a un devis accepté, y compris après la pose : le total et « À régler » vont grossir.
- Un brouillon de facture compte comme non payé.

**Pas fait, dit en clair**
- **Carte et fiche non branchées sur `tranches_a_encaisser`** : elles lisent le reste à payer de la vente (`etat_vente_map`, correction S4), qui couvre aussi le « facturé impayé » ; les brancher change le nombre de requêtes de la page des cartes, mesuré par des tests que je ne peux pas lancer ici. À faire avec la CI sous les yeux.
- **Mise en service** : comptée seulement si son jalon est posé à la main ; aucun passage d'étape ne le marque atteint aujourd'hui (règle du lot `srv-regles`, ACHT1533).
- **Lecture hors `ventes.selectors`** : le reste dû d'une tranche facturée est lu sur `devis.factures` (relation, sans import) parce que `etat_vente_map` ne sert ni la clé de tranche ni le reste dû d'une facture. Correctif propre, dans `apps/ventes` (pas mon lot) : servir `cle_tranche`, `libelle`, `montant_du_ttc` dans `_facture_etat`.
- Non comptées (rien d'inventé) : une facture impayée émise sur une version antérieure du devis ; les factures complètes, de bon de commande ou consolidées.
- **Écran** (`AujourdhuiChantiers.jsx`) : « N étapes atteintes, pas encore facturées » devient faux, dire « N tranches à encaisser » ; style du genre `a_encaisser` à poser.

**Contrôles relancés sur le tout (24/12, après fusion de `origin/dev-l5-chantiers-lot3`)** — `check_forme_code.py --base origin/main` : « OK — forme du code conforme (C20) » ; `lint-imports` : « Contracts: 22 kept, 0 broken. » ; `check_ownership.py` : OK ; `check_action_permission_override.py` : OK ; `check_api_contract.py` : OK (2426 appels) ; `check_api_shapes.py` : OK après `--write` (`docs/api-contracts.md`, 2 lignes) ; flake8 et `py_compile` sans message sur chaque fichier. Gel : `test_gel_l5_chantiers.py` et `test_regime.py` non touchés. **Aucun test Django lancé.**

## Relecture sur la pile réelle (Aujourd'hui, Planning, Matériel) — clé par clé

Trois morceaux à fichiers disjoints, un sous-agent chacun, diffs relus. **Aucun test Django lancé** (Django absent) : tout test cité est écrit, non exécuté.

### Aujourd'hui (`ed19bdec`)
| Point | État | Source ou raison |
|---|---|---|
| `arrivee_prevue` | servie | début de la fenêtre promise au client (`Intervention.fenetre_debut`), sinon `null` |
| `a_faire` | servie | points restants de la check-list (« 5 points à faire ») ; « Essai de débit à faire » de la maquette n'a aucun champ |
| `client_prevenu_a` | nulle documentée | aucun envoi « nous arrivons » n'est horodaté en base ; il faudrait un geste daté sur l'intervention (migration + écran) |
| rang « jour N » des 7 jours | servi | `jour_rang` / `jour_total` (`selectors_lot.jour_sur_total`, en lot) ; libellé « Client, jour 3 » dès le 2e jour |
| `meteo_a_risque` vide | pas de défaut de code trouvé | le cache n'est rempli que par le balayage `installations.meteo_planning_j3` (06:30, accès à api.open-meteo.com requis) ; sur un banc sans balayage : vide. Commande : `python manage.py shell -c "from apps.installations.tasks import meteo_planning_j3; print(meteo_planning_j3())"`. Non vérifié sur le banc. |
| « équipes sur N » | corrigé | le total compte les ÉQUIPES actives ; un technicien seul n'y entre (numérateur et dénominateur) que lorsqu'il est sorti |
| AUJ-2 « Donner des nouvelles » 403 au responsable | **non reproduit** | gardes jouées hors Django sur les rôles du registre : Directeur, Administrateur, Responsable, Technicien responsable passent ; Technicien et Commercial refusés. Gardes identiques à `RetirerReserveView`. Cause probable : le rôle du compte du banc (à lire par `GET /auth/me`, ou `init_roles` à relancer). Aucune garde changée ; test par profil ajouté. |
| `planifier-pose` 403 au responsable | vérifié seulement | « Responsable » et « Technicien responsable » ont les droits requis (`permissions_registre.py`) ; « Commercial responsable » n'a aucun des trois ; « Technicien » est barré par `FicheReserveeAuBureau`. Même piste : le rôle du compte du banc. |

### Planning (commit de cette section)
| Point | État | Source ou raison |
|---|---|---|
| G1 technicien « Libre » un jour où il pose | corrigé | il reçoit, une à une, les interventions de sa portée (`scoper_interventions`) ET celles d'une équipe dont il est membre ou chef (extension propre au planning) ; jamais celles d'un autre ; `meteo` reste `null`, aucun montant. `equipes[].lecture_partielle` dit qu'une ligne n'est pas lue en entier. |
| G2 une personne sur deux chantiers | servi | `conflits[].genre` (`equipe` / `personne`) et `personnes` ; cartes `conflit: true` ; `jours_en_double` suit |
| G3 confirmation du client | servie | `cartes[].confirmation_client` {etat, date, date_proposee} sur tous les jours de la pose (lecture du lot voisin) ; la vue Mois lit la même route |
| G5 dimanche | servi | 7e jour seulement s'il porte une carte |
| `nb_panneaux`, `materiel_manques`, `retard_jours` | servies | nomenclature gelée, `resumes_materiel`, `retard_du_chantier` ; `null` sans source |
| « véhicule au garage » | servie | `charge[].raisons_indisponibles` (libellé, phrase, jusqu'au) |
| « proposé ici » | servie en partie | `remede.equipe_id` / `remede.technicien_id` pour placer la carte |
| ciel et température par jour | impossible aujourd'hui | le cache météo ne garde que pluie et rafales ; aucune clé créée |

### Matériel (`547d601b`)
| Point | État | Source ou raison |
|---|---|---|
| MAT-1 trois chiffres | corrigé pour carte, écran Matériel et « Matériel complet » de la fiche | `carte_chantier.comptes_materiel` = LE compte (total, prêts, en route, manques) ; un article en route n'est plus compté prêt (effet : un chantier en route n'est plus « prêt » dans « À placer ») |
| MAT-6 commercial 403 | corrigé côté API | `materiel` ajouté à `LECTURES_VENTES_CONSERVEES` (`permissions.py`) ; il lit « à charger » SEULEMENT, sur les chantiers de ses ventes, même avec un droit d'achat |
| `note` | servie | `Livraison.note` de la prochaine livraison ni livrée ni annulée |
| `demande` | servie | objet de la dernière demande d'achat soumise du chantier |

**Fichiers hors lot touchés pour MAT-6, à valider par l'orchestrateur** : `permissions.py` (une ligne), `tests_acht79_balai_permissions.py` et `tests_argent_chantier.py` (attentes 403 → 200 « à charger » pour le commercial).

**Reste hors de mes fichiers**
- Écran Planning (`PlanificationPage.jsx`) : ne pas écrire « Libre » / « 0 jour » si `lecture_partielle` (sans cela le technicien lit encore « Libre » sur les AUTRES équipes) ; marquer les cases par `cartes[].conflit` ; lire `confirmation_client` (Semaine et Mois) ; grille du Mois à 6 ou 7 jours ; nouvelles clés.
- « Aujourd'hui » garde la règle de conflit « équipe seule » : pas de conflit de personne.
- Écran Matériel fermé au commercial côté interface (`module.config.jsx` exige `installation_voir`).
- Pastille « 0/2 » du fil (`fil_chantier.py` l.151 et 185 : compte les lignes de bon fournisseur) ; `services.py::compute_chantier_readiness` dit « tout le matériel est disponible » même en route.

## Contre-vérification (quatre constats)

- **(4) Météo de « Ma journée » servie au Technicien — RIEN CHANGÉ, et pourquoi.** Le texte de D-CHL5-2 (`lot3/DECISIONS-2312.md`, ligne ACHT1901) dit : « Météo à risque : pose ou travail électrique un jour de pluie annoncée ou de vent > 40 km/h ; bureau seulement, rien au client ». Il porte sur la météo À RISQUE des écrans de pilotage (Planning, Aujourd'hui), que le Technicien ne reçoit plus (critique S1). Il ne dit pas de retirer la météo de la journée du technicien (`views_meteo.py`, `serializers.py:373`), qui existait avant le lot et sert sa propre sortie ; `docs/claude-memory/chantiers-decisions-l5.md` ne dit rien de la météo. Décision à faire préciser par Reda si « bureau seulement » doit aussi couvrir « Ma journée ».
- **(1) Carte et fiche, pose non confirmée — corrigé.** Cause : la fiche (`prochaine_action.py`) lisait la confirmation du client à part et changeait « poser » en « confirmer la pose » ; la carte ne la lisait pas (venu d'ACHT1902, gardé par la fusion). Maintenant la règle est dans `carte_chantier.cle_de_pose`, appelée par `etape_utile` ; la fiche n'habille que la clé rendue. Carte : « Pose prévue le X, à confirmer avec le client » (ou « le client propose plutôt le Y »), niveau `a_surveiller` ; confirmée : « Pose prévue le X », `tout_va_bien`. Test carte/fiche du même chantier dans les deux modules, parité portée à dix cas. La confirmation est lue en lot (deux requêtes pour la page).
- **(2) Matériel, simple membre d'une équipe — corrigé** (`c61557b4`) : « À charger » lit la portée du Planning (`planning_semaine._miennes`).
- **(3) `nivellement_charge` et absences — corrigé** (`709332c1`) : un destinataire absent (lui ou son équipe) n'est plus proposé, capacité réduite de ses jours ouvrés d'absence, clé `jours_absents` ajoutée ; `selectors.py` 14 lignes ajoutées, 15 retirées. Deux remarques non traitées dans la même fonction : `deja = set(affecte.get(interv.id, {}))` indexe par id d'intervention un dictionnaire indexé par personne ; une personne sur-chargée par son absence voit déplacer ses interventions les plus tardives, pas d'abord celles du jour d'absence.

Aucun test Django lancé pour ces quatre constats. `check_forme_code --base origin/main` : OK sur toute la branche.

**Tests d'autres lots qui tomberont, non touchés (à corriger par leur lot ou l'orchestrateur)**
- `tests_date_de_pose.py::test_toutes_les_sorties_donnent_la_meme_date` (l. 86-92) : pose non confirmée, mais attend « Poser le X » (fiche — tombait déjà depuis ACHT1902) et « Pose prévue le X » (carte — tombe avec le constat 1). Remède : confirmer la date en tête du test (`enregistrer_reponse(self.inst, self.pose, canal=ReponseDatePose.Canal.TELEPHONE, par=self.user)`).
- `tests_reserve_retiree.py` l. 14 et 94 importe `carte_chantier._faits_de_la_page`, renommée `faits_des_chantiers(chantiers, materiel, poses, jour)` par la correction S4 de ce lot : le module échoue à l'import. Remède : appeler le nouveau nom.

## CI de la PR, shard 7 (trois rouges du lot)

Suite Django NON lancée ici (Django absent) : chaque correction est raisonnée sur le code, test relu ligne à ligne.

1. **`tests_reserve_retiree.py` (ImportError `_faits_de_la_page`)** — le test lit maintenant `carte_chantier._reserves_ouvertes([chantier])`, le compteur que `faits_des_chantiers` sert à la carte et à la fiche ; attendu `{pk: 1}` (une réserve retirée, une en vigueur, toutes deux sur l'intervention du chantier). Sa preuve est gardée, et ne dépend plus du statut du chantier.
2. **`test_meme_tranche_jamais_deux_fois` (UniqueViolation)** — la ligne qui créait un second chantier sur le même devis est retirée (cas interdit par `installation_unique_devis_par_societe`, donc sans objet) ; restent les deux preuves permises : deux jalons pour la même tranche, jalon d'acompte en plus de la règle sans jalon.
3. **`test_nombre_de_requetes_constant` (7, 18) ≠ (7, 12)** — cause trouvée par le décompte : 12 = jalons (1) + factures et leurs six relations (7) + société, lignes, produits du devis (3) + **1 lecture du profil société** ; cette dernière revient une fois PAR VENTE. Elle vient de l'échéancier (`ventes.utils.company_settings._profile`, appelé par `tranches_normalisees`), mémorisé seulement pendant une requête HTTP (`core.request_cache`). Ce n'est donc pas `Facture.montant_du` (ses six relations sont préchargées, lu ligne à ligne). Sur les routes réelles (requête HTTP) le nombre était déjà constant ; hors requête (test direct, tâche planifiée) il ne l'était pas. Correction : `synthese_chantiers._etats_des_ventes` ouvre le mémo de configuration autour de `etat_vente_map` quand aucun n'est ouvert (lecture seule). L'attente du test n'est pas touchée. À savoir : le module `core.request_cache` dit que son ouverture est faite par le middleware ; cet usage hors requête est le seul ajouté, à valider.
4. ADOC38 `check_liste_page1` : pas à ce lot, non touché.

## CI de la PR, suite Django (quatre rouges de plus)

Suite NON lancée ici ; chaque test relu ligne à ligne contre le code.

- **(C) `tests_date_de_pose.py::test_toutes_les_sorties_donnent_la_meme_date`** — la pose du test (J+2) n'est pas confirmée : la fiche est attendue en `confirmer_pose` (« Confirmer la pose… », détail « Pose du X : le client n'a pas encore confirmé. ») et la carte en « Pose prévue le X, à confirmer avec le client ». Les deux nomment la même date ; les assertions de date qui suivent (`date_pose`, Matériel, Aujourd'hui, planning, suivi client) sont inchangées.
- **(D) `test_acht1901_meteo_null_sans_prevision_puis_risque_depuis_le_cache`** — le texte attendu lit le jour du lundi calculé (`lundi.day`), plus « 21 » en dur.
- **(D) `RelectureProduitPlanningTests.test_nombre_de_requetes_constant`** — horloge gelée (`core.dates.aujourd_hui_local`, lu par `planning_semaine` au moment de l'appel) trois jours avant la semaine lue : les deux mesures portent des poses à venir, donc la lecture des réponses du client est faite dans les deux. Attente inchangée (égalité stricte).
- **(E) `test_acht1901_meteo_bureau_seulement_et_jamais_sur_un_travail_passe`** — c'est le TEST qui avait tort : ACHT1901 demande qu'un travail sans prévision connue n'ait pas la clé ; une semaine dont la seule pose est terminée n'a plus aucun travail exposé, aucune prévision n'est lue, `meteo` vaut `null` (docstring de `_meteo`). Le test attend maintenant `null`. Code inchangé.

## Tour 2 des relecteurs (pile réelle) — Matériel et Tous les chantiers

Aucun test Django lancé ; tests relus contre le code.

### Matériel
1. **« À charger demain matin » vide** — cause : `_a_charger` ne lisait que `PreparationMaterielLigne`. Une POSE sans préparation (chantier pas encore installé) sert ce qui reste à sortir de la nomenclature (requis − déjà sorti), clé `source` (`preparation` / `nomenclature`) ajoutée au contrat. Un contrôle ou un dépannage sans préparation garde `lignes: []`. Limites : deux équipes de pose sans préparation sur le même chantier reçoivent chacune la liste entière ; un chantier sans nomenclature gelée relit son devis (une lecture par chantier concerné) ; l'écran ne lit pas encore `source`.
2. **3/5 contre 0/2** — la pastille du fil comptait les lignes de bon fournisseur ; elle lit `carte_chantier.comptes_materiel`. **Fichier hors lot touché : `fil_chantier.py` et `tests_fil_chantier.py`** (demandé par le verdict), à valider.
3. **« Choisir l'équipe » : 14 personnes, aucune équipe** — pas de ma synthèse : `GET crm/assignable-users/?permission=intervention_gerer`, appelée par `DialoguePlanifier` (`frontend/src/pages/installations/PlanificationPage.jsx:1021`). Rien changé.
4. **« Installation × 1 »** — donnée semée : `authentication/management/commands/seed_demo.py:243-246` range « Installation » et « Transport » dans « Accessoires » (type accessoire) ; à classer dans une catégorie de type service (fichier hors lot, base déjà semée à reclasser). Code : la règle `_nature_ligne_bom` s'applique aux deux chemins ; aucun filtre par nom.

### Tous les chantiers
1. **Omar Tazi, rouge sur la carte et « À l'heure » sur la fiche** — même règle de retard des deux côtés ; le rouge de la carte est le niveau `a_regler` (pose datée sans acompte, matériel ou dossier), que le bandeau de la fiche (`frontend/.../coque/BandeauChantier.jsx:17`) ne lit pas : il ne lit que `retard`. Source commune exposée : `carte_chantier.etat_de_la_fiche(chantier, user)`, testée égale à la carte. **Reste à brancher hors lot** : une clé de détail (p. ex. `etat_fiche`) dans `serializers.py` (`_CLES_DETAIL_SEULEMENT`, l. 570) et le bandeau qui l'affiche au lieu de « À l'heure ». La fiche réelle d'Omar Tazi n'a pas pu être lue ici.
2. **Al Manar, « Solde à encaisser »** — texte fixe d'`etape_utile` ; carte et fiche nomment maintenant la première tranche due par `tranches_a_encaisser` (ACHT1530), sans montant ; « Solde à encaisser » reste sans `ventes_voir` ou sans tranche due. Câblage fait : `views/installation.py:226` passe l'utilisateur à `cartes_de_la_page` (**une ligne hors lot**, sans elle la carte ne nommait pas la tranche).
3. **Agdal, mise en service aujourd'hui** — la date est celle de l'intervention de type `mise_en_service` ; carte et fiche disent « Mise en service aujourd'hui » / « prévue le X » (clé `mettre_en_service`). Une mise en service datée seulement par `JalonProjet.date_cible` n'est pas lue. À ajouter hors lot : `mettre_en_service` dans la liste des clés de `contract_samples/chantier_pret_a_poser.json`. « Aujourd'hui » range encore un chantier installé sous « réception pas encore faite » ce jour-là.

**Clés des cartes** : `puissance_installee_kwc` déjà servie ; `reserves_ouvertes` (sans les retirées) et `series_onduleur` (depuis `sav.Equipement`) sont CALCULÉES par `cartes_de_la_page` mais pas encore servies : il faut les déclarer dans `serializers.py` (`_CLES_LISTE_SEULEMENT`, l. 567 — hors lot, change le schéma OpenAPI). Les numéros saisis seulement dans `ComponentSerial` ne sont pas lus.
