# Vérification : lot25/listes-a-blanc-2 et lot25/pvgis-hors-ligne (base de test « blanc »)

Modèle de base : **RAPIDE** pour toutes les sorties ci-dessous (`clone-db.sh blanc`, `settings_rapide`, base test_erp_blanc, toujours `--keepdb`).
Le modèle MIGRÉ n'a jamais été prêt (DB_PRETE absent après plus de 30 min), donc aucune sortie MIGRÉ. Le coordinateur a demandé d'arrêter l'attente.
Fusions LOCALES, non poussées : `git merge --no-edit origin/dev-lot24` (f7a50050ba) faite dans les deux worktrees.
- wt-pvgis-hors-ligne : HEAD 39d4d35827
- wt-listes-a-blanc-2 : HEAD e253cc7e12

## Relation entre les branches
- Le test `git merge-base --is-ancestor origin/lot25/listes-a-blanc-2 origin/lot25/pvgis-hors-ligne` réussit : pvgis-hors-ligne (ab0ca317cc) = listes-a-blanc-2 (4d87e97581) + 1 commit.
- Ce commit touche 7 fichiers :
  - `pvgis_profils.sans_reseau` (contextvar) ;
  - l'option `--reseau` ;
  - la catégorie « impossible sans PVGIS » ;
  - 3 tests `SansReseauTests` ;
  - 1 test de commande.
- **À intégrer : lot25/pvgis-hors-ligne seule.** Elle contient listes-a-blanc-2 et corrige l'appel réseau de celle-ci (voir point 3).

## 1. Tests (RAPIDE)
- **pvgis-hors-ligne.** `manage.py test --keepdb` sur apps.parametres.tests_pvgis_profils et les 3 modules test_acal_dryrun_* donne `Ran 68 tests ... FAILED (failures=1)`.
- **listes-a-blanc-2.** Les 3 modules donnent `Ran 15 tests ... FAILED (failures=1)`.
- **Le même rouge sur les deux branches.** Il s'agit de `test_acal_dryrun_inclinaison_20::test_ecriture_avalee_comptee_rendu_incomplet`, à `test_acal_dryrun_inclinaison_20.py:124`.
  - Le test attend `devis N (...) : rendu incomplet` sur une ligne de LISTE.
  - Pour inclinaison_20 (`liste=None`), un devis incomplet n'apparaît que dans la section « rendu incomplet » (« N écriture(s) tentée(s) »), et la sortie se termine par « LISTE VIDE ».
- **Cause : la BRANCHE**, pas la référence ni l'environnement. Le fichier de test est nouveau (commit 4d87e97581), il n'existe pas sur wt-base, et le moteur réel ne produit pas cette ligne. L'assertion à la ligne 123 (le compteur) passe.
- **tests_pvgis_profils.py est découvert.**
  - Le fichier contient 52 `def test_`, et `manage.py test apps.parametres.tests_pvgis_profils` donne `Ran 52 tests OK`.
  - `manage.py test apps.parametres -k SansReseauTests` donne `Found 3 test(s)`, 3 ok.

## 2. « À blanc » : zéro écriture (pvgis-hors-ligne, mes devis de démo)
Jeu de données : sociétés vbla et vblb, 8 devis de démo couvrant envoyé, accepté signé, expiré, agricole, brouillon niveau 15 et brouillon niveau 11 marqué lot10.

Méthode : scratchpad/verif-blanc/harness.py.
- Empreinte md5 de chaque table, sur 730 tables, et sommes n_tup de pg_stat, avant et après.
- Garde SQL sur INSERT/UPDATE/DELETE.
- Garde réseau sur socket, urllib, http.client et requests.
- Garde sur l'écriture de fichier, Celery apply_async, Storage.save et l'envoi de mail.

Résultats pour chacune des 3 commandes `--company <vbla>` :
- **Passage 1 (sans ligne de paramètres société) :**
  - « tables dont le contenu a changé : AUCUNE (730 tables comparées) » ;
  - pg_stat identique avant et après ;
  - 36 à 45 INSERT tentés (get_or_create sur TariffSettings et DocumentTemplates), refusés et avalés ;
  - zéro écriture réelle, mais voir le BLOQUANT A.
- **Passage 2 (paramètres présents) :**
  - 0 écriture SQL émise ;
  - tables inchangées ;
  - pg_stat inchangé (1233/435/0 avant et après) ;
  - aucun Celery, stockage, mail ni fichier ;
  - urllib n'a vu que des URL `data:` en ligne de WeasyPrint (locales).
- **Lecture du code :** `lecture_seule` (SET TRANSACTION READ ONLY + rollback), `_guetter_ecritures` et un savepoint par rendu. Il n'y a aucun save/update/create/delete direct dans les 3 commandes ni dans le module commun.
- **Verdict : ok** sur la non-écriture.

## 3. Réseau (PVGIS injoignable ici ; scratchpad/verif-blanc/reseau.py)
Pour ce test, le drapeau de panne PVGIS a d'abord été effacé du Redis partagé.
- **listes-a-blanc-2, par défaut :**
  - JOURNAL réseau `[('http','127.0.0.1','re.jrc.ec.europa.eu'), ('socket',"('127.0.0.1', 36205)")]` ;
  - panne avant None, après True : la commande **écrit le drapeau de panne dans le cache partagé** ;
  - le devis est compté « identique » parce qu'elle bascule en silence sur la table ;
  - elle ne dit pas ce qu'elle n'a pas pu mesurer.
  - **Cette branche seule appelle le réseau et ment par omission.**
- **pvgis-hors-ligne, par défaut :**
  - JOURNAL réseau `[]` ;
  - panne None avant et après ;
  - « impossible sans PVGIS (donnée absente du cache ; --reseau pour l'autoriser) : 1 » ;
  - **ok**.
- **pvgis-hors-ligne, `--reseau` :** la commande tente le réseau et pose le drapeau de panne. Ce comportement est volontaire, sur demande explicite.
- **Lecture du code :**
  - Le seul chemin réseau atteint par le rendu est `pvgis_profils._appel_pvgis` (urlopen).
  - `pvgis.fetch_productible` et `weather_feed.fetch_irradiance_tmy` ne sont atteints que via `etude.run_bankable_study` (tâche Celery), pas via le rendu du devis.
- **Fin de l'essai :** le drapeau a été remis à None.

## 4. Sortie (filtrage société, envoyés/brouillons, comptes, montants)
- **Filtre société : ok.** Le devis de vblb n'apparaît jamais dans la sortie `--company <vbla>`.
- **Comptes vérifiés à la main :**
  - inclinaison_20 : périmètre 7, hors tâche 2 (les 2 brouillons), signé 1, candidats 4 (3 envoyés, 1 expiré), 4 identiques. Les devis n'ont pas d'étude, donc la production n'est pas touchée, ce qui est cohérent.
  - pdf_lot10 : 4 candidats.
    - Les 2 devis dont le lead a une ville : « adresse, téléphone ».
    - Les 2 sans lead : « téléphone ».
    - Le signé n'est jamais rendu.
    - Le décompte est conforme à `ce_qui_change`.
  - niveau_15_seul : 5 candidats (1 brouillon, 3 envoyés, 1 expiré). Les « changent 5 » sont faux, voir BLOQUANT B.
- **Envoyés/liés et brouillons : ok.** Le statut est imprimé sur chaque ligne, et le signé est compté à part.
- **Noms de client : ok.** Aucun nom de client ne sort ; seuls l'identifiant interne, la référence, la société, le statut et le niveau apparaissent.
- **Montants : NON CONFORME à ACAL2071 (« sans montant ni nom de client »).** Voir BLOQUANT C.

## 5. Messages de refus (pvgis-hors-ligne)
- `--dry-run` donne `error: unrecognized arguments: --dry-run`, une erreur argparse en anglais. ACAL2071 demande « chaque commande en `--dry-run` ». Les commandes jumelles (acal_dryrun_capacite.py:54 et les autres) acceptent `--dry-run` (store_true, défaut True), mais pas les 3 nouvelles. Verdict : **non-fait**.
- `--ids a,b` provoque une trace Python brute : `ValueError: invalid literal for int() with base 10: 'a'` (acal_dryrun_commun.py:133, et :131 sur listes-a-blanc-2). Ce n'est pas un refus en clair.
- `--company abc` donne une erreur argparse en anglais (« invalid int value »). C'est un comportement Django standard, mis en FACULTATIF.
- `--company 99999` (société inexistante) imprime « LISTE VIDE » sans prévenir que la société n'existe pas.

## 6. flake8 / py_compile / help
- `/root/.local/bin/flake8 --extend-ignore=E501` et `py_compile` sur les 9 fichiers donnent rc=0, sur les deux branches.
- `manage.py help` liste acal_dryrun_inclinaison_20, acal_dryrun_niveau_15_seul et acal_dryrun_pdf_lot10 (vu sur pvgis-hors-ligne).

## Constats BLOQUANTS
**A. « LISTE VIDE » trompeur.** `acal_dryrun_commun.py:327` (et :307 sur listes-a-blanc-2), `Bilan.imprimer`.
- `listes` ne compte que les devis qui changent.
- Au passage 1, TOUS les candidats étaient « rendu incomplet », et inclinaison_20 comme pdf_lot10 ont quand même imprimé « LISTE VIDE ».
- La même chose arrive avec « impossible sans PVGIS : 1 » (point 3).
- D-ACAL-243 n'autorise l'application que si la liste est vide : un fondateur appliquerait donc sur 4 devis jamais évalués.

**B. niveau_15_seul : « changent » = tous les candidats.**
- Les seules « figures » qui bougent sur mes devis sont des drapeaux internes de niveau : `regles_pose_reelle None -> True`, `regles_*_historique`.
- Elles ne sont pas exclues par `CLES_INTERNES` (`acal_dryrun_commun.py:50`).
- La liste montrée au fondateur est donc gonflée de faux changements.

**C. Montants imprimés.**
- `valeur_sure` (:184) et la ligne :313 impriment avant -> après pour toute figure numérique.
- Le test de la branche l'affirme lui-même (`roi_a : 7.0 -> 6.5`).
- Sur des données réelles, les figures monétaires du niveau 15 (économies annuelles, trésorerie) bougent (relevé listes-a-blanc.md), donc la liste du niveau 15 sortirait des montants.
- ACAL2071 exige « sans montant », alors qu'ACAL2061 demande avant/après et écart % : il faut une **décision de l'orchestrateur**. Proposition : pour les figures monétaires, n'imprimer que le nom de la figure et l'écart %.

**D. `--dry-run` refusé**, avec une erreur en anglais (point 5), contrairement au texte d'ACAL2071 et aux commandes jumelles.

**E. (listes-a-blanc-2 seulement)** Appel réseau PVGIS et écriture du drapeau de panne dans le Redis partagé ; le devis est compté « identique » sans le signaler. Corrigé par pvgis-hors-ligne.

Rouge de test : `test_acal_dryrun_inclinaison_20.py:124` (cause : la branche).

## Comptes de verdicts
| Point | Verdict |
|---|---|
| Tests | partiel (1 rouge sur 68 et sur 15, cause branche) |
| Découverte de tests_pvgis_profils | ok |
| Zéro écriture | ok |
| Réseau | ok (pvgis) / non-fait (listes) |
| Filtre société | ok |
| Envoyés/brouillons | ok |
| Comptes | partiel (B) |
| Sans montant | non-fait (C) |
| Refus en clair | partiel (D, ids) |
| flake8 / py_compile / help | ok |

## NON couvert
- Modèle MIGRÉ (jamais prêt).
- Devis réels avec étude et production : les montants qui bougent sont établis par le code, le test de la branche et le relevé antérieur, pas observés sur mes données.
- Copie anonymisée de production.
- Rejeu sur wt-base : non nécessaire pour le rouge, car le fichier de test n'existe pas sur la référence.

## FACULTATIF
- `_verrou_serie` fait `cache.add` dans le Redis partagé avant `_appel_pvgis`, même sous `sans_reseau`. C'est une clé de verrou éphémère, pas une donnée.
- `--company` est optionnel : sans lui, le périmètre couvre toutes les sociétés. C'est acceptable pour une commande d'exploitation, mais à documenter.
- Emplacement : ACAL2071 cite `apps/calepinage/management/commands/`, et les commandes sont dans `apps/ventes`.
- `--company abc` : message argparse en anglais (standard Django).

A REPRENDRE (lot25/listes-a-blanc-2): à ne pas intégrer seule. pvgis-hors-ligne la contient et corrige son point 5. Mêmes points 1 à 4 que ci-dessous (numéros de ligne : commun :307, :296, :182, :49, :131), plus :
5. apps/ventes/management/acal_dryrun_commun.py `Bilan.comparer` : le rendu appelle PVGIS et pose le drapeau de panne partagé. Reprendre `sans_reseau` / `--reseau` de pvgis-hors-ligne.

A REPRENDRE (lot25/pvgis-hors-ligne):
1. apps/ventes/tests/test_acal_dryrun_inclinaison_20.py:124 : l'assertion attend « : rendu incomplet » dans une ligne de LISTE que le moteur n'imprime pas. Corriger l'assertion pour qu'elle cible la section incomplète, ou imprimer les incomplets dans la LISTE ; ne pas affaiblir la ligne 123.
2. apps/ventes/management/acal_dryrun_commun.py:327 `Bilan.imprimer` : ne jamais imprimer « LISTE VIDE » s'il y a des devis impossibles, sans PVGIS, incomplets ou non rendus. Imprimer par exemple « LISTE NON CONCLUANTE : N devis non évalués ».
3. apps/ventes/management/acal_dryrun_commun.py:50 `CLES_INTERNES` (ou `_aplatir`) : exclure les clés `regles_*` (drapeaux de niveau), qui font « changer » chaque candidat du niveau 15.
4. apps/ventes/management/acal_dryrun_commun.py:184 `valeur_sure` et :313 : pas de montant dans la liste du niveau 15 (ACAL2071). Ne garder que le nom de la figure et l'écart % pour les figures monétaires. Décision de l'orchestrateur sur le conflit avec ACAL2061.
5. apps/ventes/management/acal_dryrun_commun.py:115 `ajouter_options` : accepter `--dry-run` (store_true, défaut True, comme acal_dryrun_capacite.py:54).
6. apps/ventes/management/acal_dryrun_commun.py:133 `devis_du_perimetre` : refuser `--ids` non numérique avec un message en français (CommandError « --ids : identifiants entiers séparés par des virgules »), et signaler une `--company` inexistante.
