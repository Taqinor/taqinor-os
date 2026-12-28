# Critique de la correction de la boucle ventes / calepinage

Tête relue : `e642a4f88d`. La branche a avancé pendant la relecture (`fcdc136b47`) : dans `apps/calepinage`, `apps/ventes` et `core`, une seule ligne a changé, l'empreinte figée du rendu.
Chemins relatifs à `backend/django_core/apps/`.

## Verdict : PEUT FUSIONNER

Aucun constat bloquant. Condition : la CI de `fcdc136b47`, en cours à la relecture, doit finir verte (voir « CI »).

## 1. La boucle est-elle coupée ? Oui, sur tous les chemins trouvés

**Banc** : les vraies fonctions du cycle (extraites par AST) et le vrai fichier `calepinage/services/publication_unique.py`. L'ORM, le calcul du résultat et les entrées du moteur sont des doublures.

| Lecture | Avant, 3,5 % | Après, 3,5 % | Avant, 1,5 % | Après, 1,5 % |
|---|---|---|---|---|
| résultat complet | ne finit pas (arrêt à 5 000) | **6 calculs**, 2 niveaux | 1 | 1 |
| ombrage du devis (`perte_ombrage_du_devis`) | ne finit pas | 6 | 1 | 1 |
| `base_de_production` | ne finit pas | 12 | 2 | 2 |
| `ecart_avec_onduleur`, lu par la page du devis | ne finit pas | **30** | 0 | 0 |
| publication non croisée | 1 | 1 | 1 | 1 |

**Graphe d'appels** : la garde ne protège pas une lecture qui part déjà en `publication_croisee=False` (`publication_unique.py`, `une_publication_unique`). J'ai donc cherché les retours depuis ce mode, tâches Celery exclues (autre processus). Il en existe quatre dans le code, tous fermés à l'exécution :

- `production_nulle_du_calepinage` : sa propre garde, `calepinage/selectors_devis.py`, `_PRODUCTION_NULLE_EN_COURS` ;
- `onduleur_du_devis` : rend `None` si le calepinage a un devis lié ou pendant la décision (`calepinage/services/devis_apercu.py:404-417`, décorateur ligne 691) ;
- `_forme` → `_suivi_des_devis` → `bloc_frais` : fermé par `suivi_des_devis=False` sur les deux routes (`calepinage/services/produits_de_page.py:80`, `ventes/conception/service.py:551`).

Une fois ces branches retirées : 2 598 fonctions atteintes, **0 retour**.

## 2. Un chiffre servi change-t-il ? Aucun trouvé

Seules les clés croisées manquent à une lecture imbriquée. Les lecteurs imbriqués trouvés par le graphe n'en lisent aucune :

- `ombrage_servi` : `simule`, `simulation_perimee`, `motif`, `ombrage`, `cascade` ;
- `contrat_depuis_servi` : `production`, `cascade`, `meteo`, `calcule_le`, `entree_electrique` ;
- `production_nulle_du_calepinage` et `cablage_de_la_pose` : `electrique.verdicts`, calculés avant toute lecture croisée (`electrique.py:1769` contre `:1911`) ;
- `batterie_devis` : `batterie.total`, `autoconsommation.energie` et `par_mois`. Les taux, seuls relus en mode croisé, ne sont pas pris (`relire_les_taux_a_la_conception` ne touche pas aux énergies).

La phrase « l'onduleur du devis écrête 3,5 % » reste servie quand le bloc est frais (banc). À 1,5 %, la sortie est identique avant et après.

**Résultat partiel gardé comme complet : non.** `_memorisee` range le drapeau `croisee` et ne sert jamais un partiel à une demande complète. Sous `une_publication_par_lecture`, le banc rend un résultat complet, sans recalcul.

## 3. La garde fuit-elle ? Non

`try/finally` présent. Exécuté : contexte rendu après une `Exception` et après une `BaseException` ; un autre calepinage reste entier ; un autre fil ne voit pas la garde. Un calepinage sans `pk` n'est pas protégé, sans boucle trouvée dans ce cas.

## 4. Borne de temps de `juger_simulations` (par lecture, non exécutée)

- `SIGALRM` par `setitimer`, fil principal seulement, alarme remise à zéro dans `finally` (`calepinage/services/jugement_simulation.py:51-67`).
- Elle n'entoure que la lecture `_nature_du_jour`. L'écriture (`ranger_nature`, un seul `update()`) est dehors : pas de coupure en cours d'écriture.
- Dossier abandonné : rien n'est rangé, donc aucun faux « à jour ». Un ancien verdict reste, et « à jour » ne rend jamais la ligne à jour (`jugee_perimee`, ligne 104).

## 5. Enveloppe déplacée : tous les importeurs suivent

Recherche dans tout `backend/`, `scripts/` et `.github/` : quatre fichiers citent les noms déplacés, tous sur le nouveau chemin (`views/sorties.py:684`, `services/rapport/__init__.py:1103`, `tests/test_cal175_sorties.py:302`, et le module lui-même). `publication_unique` n'importe que la bibliothèque standard : pas d'import circulaire.

## CI

Run 52178654533 sur `e642a4f88d`, annulé à 22:35:43 UTC par le push de `fcdc136b47` :

- Lots backend 0, 1, 2, 4, 5 et 6 verts. Le lot 3 a été coupé par ce push après 26 minutes ; il avançait encore et n'était pas bloqué.
- Lot 7 : **un échec**, `test_le_code_de_rendu_ne_change_pas_sans_la_version`, dû à cette correction (la ligne d'import déplacée dans `rapport/__init__.py`). `fcdc136b47` refige la valeur que la CI demandait, sans monter `VERSION_RENDU`. C'est juste : dans `services/rapport`, `services/documents` et `planche.py`, seule cette ligne d'import a changé.
- Aucun `RecursionError` dans les journaux des huit lots.
- **Non établi** : le lot où tournent les deux tests `test_lot92_…` de `test_acal_ecart_devis.py`, qui prouvent la correction en base. S'ils sont dans le lot 3, ils n'ont pas encore de résultat.

Run 52182104667 sur `fcdc136b47` : en cours à la fin de cette relecture. **Attendre qu'il soit vert avant de fusionner.**

## OPTIONNEL

1. **Page du devis : 30 calculs** du résultat pour une seule phrase, dans le cas qui bouclait. Ce n'est pas faux, mais peut être lent ; durée réelle non mesurée. Piste : garder l'empreinte de l'écrêtage le temps de la requête.
2. Les `except Exception` du cycle avaleraient encore un `RecursionError` et masqueraient une boucle future : `ventes/horaire/ombrage.py:53`, `ventes/horaire/productible_pose.py:294` et `:318`, `ventes/domain/ecretage_onduleur.py:204`, `ventes/domain/inclinaison_residentielle.py:175`, `ventes/selectors_conception.py:647`. Piste : relever `RecursionError` avant.
3. `juger_apres_ecriture` range l'empreinte du catalogue même si un dossier a été abandonné : il n'est rejugé qu'au passage de nuit.
4. Beaucoup de dossiers lents à 30 s chacun peuvent encore dépasser la limite de la tâche (1 500 s).

## Non couvert

- Aucun test Django lancé : ni Django ni base en local. Aucune donnée réelle, ni le devis 798.
- La borne de temps n'a pas été exécutée (Windows n'a pas `setitimer`).
- Le graphe résout par nom : un appel par méthode ou par signal peut lui échapper.
- Le PDF n'a pas été rendu : l'absence d'effet est déduite des clés lues.

Banc : `C:\Users\kasri\AppData\Local\Temp\claude\s\600115127897\scratchpad\banc_critique.py` ; graphes : `graphe3.py` et `graphe4.py` dans le même dossier temporaire.
