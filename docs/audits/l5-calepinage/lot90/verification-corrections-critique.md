# Lot 90 — vérification des corrections de la critique serveur

Lecture seule, tête `3fbc4fd4e3` (branche `dev-lot90`), PR #1770. Les chemins sans préfixe sont sous `backend/django_core/`.

| Correction | Verdict |
|---|---|
| C1 `c279e9f0e7` | **TIENT** |
| C2 `6e9b81a304` | **TIENT** |
| C3 `69680f60bb` | **TIENT EN PARTIE** |
| C4 `f997b3786d` | **TIENT EN PARTIE** |
| C5 `f225284a28`, `9c35bf432e` | **TIENT**, aucun test affaibli |
| Écran `760aa98efb` | **TIENT** pour les lignes changées ; reste du point 3 non traité |

## Comment les cas ont été exécutés

Django n'est pas installé ici et `frontend/node_modules` n'existe pas : ni test Django, ni vitest en local.
Pour C2, C3 et C4, du Python pur a chargé le vrai `revision_lignes.py`, le vrai `domain/catalogue.py`, le vrai `core/product_roles.py`,
et les vraies fonctions extraites par `ast` de `stock/selectors.py`, `stock/selectors_fiche_technique.py`, `composition.py`, `resynchronisation.py` et `regles_calcul.py`.
Seuls les objets (devis, ligne, produit, fiche) et l'écriture en base (`creer_ligne`) sont des doublures.
La CI donne le reste, à la dernière lecture : lots serveur 0, 2, 5, 6 et 7 verts, lots 1, 3 et 4 encore en cours.

## C1 — `_nom_produit` : TIENT

- `apps/ventes/conception/moteur.py::_refus_du_designe` importe `_produit_ecarte` de `porte_calepinage` (l.511), qui rend `{nom, cause}` sur chaque chemin ; `CAUSE_AUTRE_GENRE['onduleur']` existe (l.473).
- CI, lot serveur 0, qui portait les erreurs d'origine : `Ran 7619 tests … OK`, dont `test_pvcompat_verdicts`.
- Le test ne double plus que `apps.stock.selectors.get_produit_scoped`, plus le nom mort.

**Balayage des autres imports.** Méthode : pour chaque module de production changé entre la base de fusion `133d81852c` et HEAD, `ast` donne les noms de niveau module perdus. Puis chaque `ImportFrom` de `apps/`, y compris dans une fonction et en relatif, est résolu vers le vrai fichier.

```
noms perdus : calepinage.services.lecture_liste (CLE_EMPREINTE_POSE, Cast, KeyTextTransform, KeyTransform, MD5, TextField, _extraits)
              ventes.conception.porte_calepinage (_nom_produit)
              ventes.public.payload_economie (MOROCCO_SOLAR_MONTHLY_WEIGHTS)
imports controles 77925 — CASSES 4
```

Les 4 restants n'ont aucun rapport avec le lot : `adminops/views_facturation_licence.py:255` (`plan_code_for_company`, sous `try/except` voulu) et `ged/services.py:454, 521, 3160`. Aucun de ces fichiers, ni leurs cibles `parametres/feature_flags.py` et `ged/__init__.py`, n'est touché par `origin/main...HEAD`. Aucun import ne vise un nom perdu par ce lot.

## C2 — ACAL999, devis envoyé ou signé : TIENT

La porte est `domain/regles_calcul.py:742-753::barres_de_la_pose_ouvertes`, bâtie sur `_sorti_du_brouillon_avant` (l.687), la même aide que ses précédents. Sortie de l'exécution :

```
envoye avant la cle                 nouvelles barres=False
accepte, envoye avant               nouvelles barres=False
envoye apres                        nouvelles barres=True
brouillon                           nouvelles barres=True
envoye, cle absente                 nouvelles barres=False
brouillon, cle absente              nouvelles barres=True
envoye sans date_envoi, cree avant  nouvelles barres=False
```

- **(a) Page et PDF, même coupure : oui.** Un seul endroit écrit `prod_profil_mensuel` (`quote_engine/etude_chiffrage.py:352-358`), derrière la porte. Les deux lecteurs sont `public/payload_economie.py::_monthly_production` et `quote_engine/residential/charts.py:426`, via `productible.production_mensuelle`. Sans la clé, la formule est celle d'avant (`round(annuel * w)` sur les poids du Maroc). La clé n'entre dans les données que si elle existe (`builder.py:1646`) : l'empreinte du PDF ne bouge pas.
- **(b) Envoyé après la mise en service : nouvelle répartition, oui.**
- **(c) Brouillon : nouvelle répartition, oui.** Sans lire l'instant.
- **(d) Avant que la clé existe : aucun devis envoyé ne change.** Instant `None` donne « sorti avant ».
- **(e) Clé posée au déploiement : oui.** `en-service:ventes.barres_de_la_pose` est dans `CLES_MISE_EN_SERVICE` (`selectors_deploiement.py`), écrite comme les autres par `marquer_mise_en_service`, branchée dans `ventes/apps.py:107-108`, au premier accès à la base d'un processus serveur. En cas de retour arrière, `scripts/auto-deploy.sh:575-580` efface les clés `en-service:` nées de ce déploiement.
- **Signature après la mise en service d'un devis envoyé avant : inchangé.** `domain/negociation.py::preparer_acceptation` ne regèle, donc ne ré-horodate `date_envoi`, que si le devis est un brouillon.

Le test Django `test_acal_ombrage_etude_devis` est vert en CI (lot 7 : `Ran 7537 tests … OK`). Il ne couvre pas le cas « clé absente » (d), prouvé seulement par l'exécution ci-dessus. Non vérifié : un vrai PDF rendu.

## C3 — ancienne ligne reconnue par rôle et fiche : TIENT EN PARTIE

**Ce qui tient** (exécuté, face à une composition qui vend déjà onduleur, 2 batteries, tableau et installation) :
- « Onduleur Huawei SUN2000-8KTL-M1 », « Dyness Powerwall 10 kWh », « Micro-onduleur Hoymiles HMS-2000 » : retirés, même sans rôle ni fiche ;
- noms muets avec un rôle déclaré, une fiche ou une catégorie onduleur / batterie : retirés ;
- ancien onduleur hybride contre onduleur réseau décidé, avec ou sans le mot « hybride » : retiré ;
- deux batteries décidées (quantité 2) : la ligne composée n'est jamais touchée, et l'ancienne batterie part.

**Ce qui passe encore, sur deux des cinq exemples de la critique :**

```
GARDEE  classe=None  Coffret de protection AC/DC (produit muet)
GARDEE  classe=None  Coffret de protection AC/DC {'fiche': 'protection'}
GARDEE  classe=None  Main d'oeuvre et pose (produit muet)
retiree classe=tableau       Coffret de protection AC/DC {'role': 'tableau'}
retiree classe=installation  Main d'oeuvre et pose {'role': 'installation'}
```

- Cause : `CLASSE_DE_LA_FICHE` ne lit ni la fiche « protection » ni la catégorie « service », et `classer_produit` ne connaît ni « coffret » ni « main d'oeuvre ».
- Effet : la V2 vend le coffret et le tableau, la pose et l'installation ; le total montré au client est trop haut. Il faut une ligne d'avant la provenance (`ligne_composee` vide) et un produit sans « Rôle de devis ».
- Nuance : la règle A2 garde exprès « un coffret ajouté par le vendeur ». Le code ne peut pas distinguer les deux cas, et rien ne le dit au vendeur à l'écran (voir Écran). C'est un choix à trancher, pas forcément un mot de plus à reconnaître.

**Second passage** : un produit sans rôle, sans fiche et sans catégorie parlante, au nom muet, reste gardé à côté du matériel décidé (« Huawei SUN2000-8KTL-M1 », « Dyness Powerbox Pro »). Double onduleur ou double batterie possible, seulement pour un produit saisi sans aucune de ces trois informations.

## C4 — commercial, industriel, agricole : TIENT EN PARTIE

**Ce qui tient** : `_recomposer_par_la_decision` appelle `garder_les_lignes_non_decidees` après l'écriture et avant les études, et rend l'avertissement « ligne hors conception, gardée ». Exécuté :
- commercial et industriel : ancien onduleur, batterie ou coffret AC reconnus par `role_ci` ou par la fiche : retirés ; « Transformateur du client » : gardé ;
- agricole : ancienne pompe reconnue par rôle ou par nom : retirée ; « Onduleur réseau… », « Batterie … kWh », onduleur ou batterie avec fiche : retirés.

**Ce qui passe encore : du matériel de batterie peut rester sur un devis de pompage.** En agricole, `_role_de_marche` ne lit que le rôle de pompage, jamais `role_ci`. Exécuté sur les deux articles du catalogue de départ (`stock/management/commands/_articles_ht.py:36-43`, seedés avec `role_ci` seul, sans fiche ni « Rôle de devis », et rangés par `classify_categorie` en « Protection & accessoires ») :

```
== agricole
GARDEE  Boîtier de contrôle haute tension Deye BOS-B-PDU-2-A {'ci': 'boitier_batterie_ht'}
GARDEE  Rack et câblage de puissance Deye BOS-B Pro {'ci': 'rack_batterie_ht'}
GARDEE  Dyness Tower T14 {'ci': 'batterie_ci'}
GARDEE  Huawei SUN2000-20KTL {'ci': 'onduleur_string_tri'}
== commercial : les mêmes sont retirées
```

- Portée : ce chemin n'ajoute rien, il garde ce que l'ancienne version de pompage portait déjà, de provenance inconnue. Cas rare, mais la règle « jamais d'onduleur ni de batterie sur un pompage » n'est pas tenue.
- Correction courte : lire aussi `role_ci` contre `ROLES_DE_MARCHE_DECIDES` quand le marché est agricole.
- Les deux articles HT ci-dessus sont gardés de la même façon en résidentiel (exécuté).
- Aucun test ne couvre un onduleur ou une batterie sur un devis agricole.

## C5 — tests réalignés : TIENT, pas d'affaiblissement

- `test_moteur_zero_invention.py` : avant, le module public devait importer `MOROCCO_SOLAR_MONTHLY_WEIGHTS`. Maintenant, il doit importer `production_mensuelle`, et `quote_engine/productible.py` doit importer ces poids sans contenir `83.99`. Les interdits sur les fichiers publics (`83.99`, `_GHI_MONTHLY`) restent. La source unique est toujours prouvée, un maillon plus loin.
- `test_pvcompat_verdicts.py` : le faux devis reçoit un attribut `lignes` vide ; aucune assertion changée. Vert en CI (lot 0).
- `profil_depart.py` : `sans_insistance` devient `_sans_insistance`, ses deux usages suivent, aucune autre référence.
- `9c35bf432e` ne contient aucun test : il régénère `docs/openapi-schema.yml` (`backend-openapi` vert en CI).

Non vérifié : `test_moteur_zero_invention` vert en CI (lot non terminé).

## Écran `reviserDevis.js` : TIENT pour les lignes changées

- Lu : `nouveau.revision.lignes_changees` (`frontend/src/features/ventes/reviserDevis.js::montrerLesChangements`), puis `{designation, avant, apres, variante}` (`ChangementsVersion.jsx:16`).
- Servi, sortie réelle de `lignes_changees` : `{'designation': 'Onduleur A', 'avant': '1', 'apres': None, 'variante': ''}`. Mêmes clés dans le contrat (`views/devis_cycle.py:116-127`) et composant `DevisRevisionLigneChangee` présent dans l'OpenAPI.
- Le vitest de cet écran passe : les 4 lots vitest sont terminés, un seul échec, dans `AtelierPanneaux.test.jsx`.

**Reste du point 3 non traité** : `non_appliquees`, `simulation_a_relancer` et `message_simulation` sont servis par « Réviser » et n'ont toujours aucun lecteur pour ce geste (recherche dans `frontend/src` : seul `BandeauConception.jsx:114`, autre route). Donc, à « Réviser » :
- l'avertissement « ligne hors conception, gardée » de C3 et C4 n'est jamais montré, alors que c'est lui qui permettrait au vendeur de repérer une double vente ;
- « simulation à relancer » n'est jamais montré.

Autre cas muet : si la réponse se perd et que la version est relue (`relireVersionCreee`), elle arrive sans `revision`, donc sans la liste des changements.
La critique demandait un test passant la vraie réponse du serveur à l'écran ; le test utilise une copie écrite à la main.

## CI rouge à cette tête, hors des sept commits vérifiés

- vitest lot 2 : `AtelierPanneaux.test.jsx`, « lot 90 — « Resynchroniser » avant le choix » : texte « Choisissez d'abord quel matériel garder » introuvable. Cause non cherchée (test ou produit).
- e2e lot 1 : `e2e/calepinage-parcours.spec.js:982`, « carte(s) de document coupée(s) par le bas du cadre » en 1440 × 900.
- `frontend-lint` et `e2e` sont rouges aussi ; journal de `frontend-lint` sans détail (sortie 1).

## Non vérifié

- Les tests Django ajoutés par C3 et C4 (`test_err_qjr570_ligne_composee`) : pas lancés ici, et absents des lots CI terminés.
- Un « Réviser » réel de bout en bout, un PDF réel, la production.
- Le nombre de lignes `ligne_composee` vide en production : il décide de la portée réelle de C3 et C4.

## OPTIONNEL

- Lignes produit sans produit (« Pompe Lorentz 4 kW », « Variateur INVT », « Étude et ingénierie », « Micro onduleur » avec une espace) : gardées à l'exécution, mais le sérialiseur et l'écrivain refusent une ligne produit sans produit. Cas théorique.
- Le motif `\d\s*kwh` classe batterie, donc retire, une ligne comme « Audit énergétique (consommation 5000 kWh) ». Le retrait est dit dans la liste des changements.
- Un test « clé absente » pour C2.
