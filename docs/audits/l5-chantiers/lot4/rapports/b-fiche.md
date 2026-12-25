# Lot 4, lane « b-fiche » : finir la fiche du chantier

Branche `lane/l5ch4b-fiche`, tirée de `137d610aa7`. Fusionnées dedans, sans rebase ni force : `lane/l5ch4-fiche-restes` (`b022878463`), `lane/l5ch4-reserve-conflit` (`ac989b52f5`, un conflit dans `ReceptionChantier.jsx` : les deux corrections sont gardées), puis `dev-l5-chantiers-lot3` à `cd45cec818` (`a38f6f112d`), pour avoir le verdict corrigé de « Lever ».

**Rien n'a été vu sur la pile de revue.** Seul le refus d'enregistrement a été rendu en local, avec une API simulée à partir des contrats, à 390 et à 1440 : une seule phrase, à côté du bouton, sans débordement.
**Le test par la route n'a pas été exécuté** (ni Django ni base ici) : il compile, rien de plus. À passer en CI.

## Fermé dans cette lane
| Point | Commit | Ce qui change |
|---|---|---|
| Verdict 12, n° 9 | `5d7877cca4` | « Photos 0 », comme « Documents 0 » ; compteur absent : pas de nombre |
| P48-02 | `aa69588c85` | « Générer le lien du compte-rendu » éteint avec sa raison avant « terminée » / « validée », ou si l'intervention est annulée ; « Couper le lien » reste |
| P410-02, P410-03 | `c4be2b260d` | Effacer une photo d'intervention se confirme ; le son d'un mémo n'apparaît plus parmi les photos |
| P49-04 | `2d6b4a562b` | « Infos client » : la description du ticket passe à la ligne |
| T10-3 | `18d1d96c99` | Refus d'enregistrer dit une fois, à côté de « Mettre à jour » : « Horaires d’accès : 200 caractères au plus, raccourcissez le texte. » Depuis un autre onglet, un refus d'étape renvoie à « Aperçu » |
| P410-04 sur la fiche de recette | `71c2b3aecf` | `ReservesPanel` ne montre « Lever » et « Ajouter la réserve » que si le serveur l'accepte ; sinon une phrase le dit |

Déjà fermés par les branches fusionnées, vérifié dans le code : F-10 et F12-1 (`8adf9e4970`).

### Choix fait pour P410-04
Aucune route modifiée. Le panneau lit `peut_lever_reserve` sur `GET chantiers/{id}/reception/`, la route de la Réception : la règle reste écrite à un seul endroit, il n'y avait rien à extraire. « Ajouter » suit le même champ, car `get_permissions` donne aux deux routes les mêmes gardes (palier et `installation_gerer`). Le test par la route (`test_p410_04_lever_et_ajouter_suivent_le_droit_servi`, Admin Ventes et Responsable) échouera si elles se séparent. Champ absent ou lecture en échec : boutons affichés. Coût : une lecture de plus à l'ouverture de la fiche de recette.

## Champs que l'écran sait lire dès qu'ils arrivent
Tous attendus dans `GET chantiers/{id}/`. Absents, l'écran reste comme avant.
| Nom exact | Forme | Effet | Commit |
|---|---|---|---|
| `equipements_parc` | `{ nombre, visibles, code, motif }`, comme `tickets_sav` | Onglet Matériel et « Infos client » : « aucun » seulement si `nombre` vaut 0, sinon le motif | `ea2b403d00` |
| `etapes_permises` | liste de codes d'étape, pour le compte qui lit | Remplace la règle de l'écran dans le champ Statut ; et dans le kanban si la LISTE le sert aussi. **Nom proposé par cette lane** | `42fee139a8` |
| `reserves_ouvertes` | entier | Seconde ligne d'alerte de l'en-tête (T6-3) ; l'écran la lisait déjà, test ajouté | `d8a0fe0953` |
| `sans_nouvelle_jours` | entier | Idem ; lecture et test existaient déjà | aucun |

## Reste ouvert, côté serveur
- T6-3 : servir `reserves_ouvertes` et `sans_nouvelle_jours` au détail (`serializers.py`, `_CLES_LISTE_SEULEMENT`).
- Fil « Date de pose à fixer » alors que la date est fixée : `activity.log_passage_a_planifie`, `fil_chantier._passages_a_planifie`.
- T10-2, « Aucun matériel à livrer » contre « Matériel à renseigner » : `prochaine_action._point_du_materiel`.
- « Réserve ajoutée (Recette) » dans le fil : `services.creer_reserve_chantier`.
- 69, phrase sous « Prochaine action » : l'écran affiche `prochaine_action.detail` ; il est vide pour ce cas.
- 78, « Dossier requis non approuvé (À déposer) » sur deux lignes : phrase de `carte_chantier.py`.
- P48-04 : non traité ici, côté serveur.
- Dates du fil de 74 et 75 : semis ou produit, non établi.

Hors de ce lot : P410-01 (mémo dans la Réception), dialogue du passe-outre, onglet Contrats.

## Question au fondateur
Le verdict 12 ne laisse aucune décision en attente. Une question ancienne reste sans réponse ; rien n'a été construit :
1. Garder le bouton « Replanifier la pose » sur téléphone ? **Oui / Non**

## Contrôles, après le dernier commit de code
- `vitest` (installations, interventions, providers, styles, api) : 102 fichiers, 2 167 tests sur 2 167.
- `node --test` : 4 766 tests, 4 763 réussis, 0 échec.
- `eslint` (installations, api, lib) : aucune erreur.
- Gardes à 0 : `check_duplicats_litteraux`, `check_garde_contact`, `check_tests_source_regex`, `check_ownership`, `check_api_shapes`, `check_routes_appelees`, `check_frontend_errors`, `check_stages`.
- `InstallationDetail.jsx` : 2 178 lignes (plafond 2 238).

Travail fait sans sous-agents : de petits changements liés, souvent dans les mêmes fichiers. Aucune PR, aucun déploiement, ni docker ni base.

## Arrêt et reprise
Arrêt demandé : la suite se fait dans la session locale. Tout le code de cette lane est poussé, aucun point n'est commencé à moitié.

À faire à la reprise :
1. Exécuter `test_p410_04_lever_et_ajouter_suivent_le_droit_servi` (`tests_argent_chantier.py`), jamais lancé.
2. Fusionner `lane/l5ch4b-fiche` dans le lot ; la branche contient `dev-l5-chantiers-lot3` jusqu'à `cd45cec818`.
3. Regarder sur la pile les six points du premier tableau, à 390 et à 1440.
4. Traiter la liste « Reste ouvert, côté serveur » et servir les quatre champs attendus.
5. Obtenir la réponse à la question sur « Replanifier la pose » (Oui / Non).
