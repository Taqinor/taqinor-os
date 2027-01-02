# Notifications : sécurité, charge et garde contestée (02/01/2027)

Commit 111538ce63f, et le suivant pour le récapitulatif. Relecture hostile faite par un relecteur à part, en lecture seule, chaque constat prouvé. Chaque test est rouge sur le code d'avant.

## 1. Sécurité

Cinq constats (S1 à S5), tous corrigés dans 111538ce63f, un test chacun. **Détail donné au bureau** : ce dépôt est public et le correctif n'est pas encore en ligne.

## 2. Charge : un geste, deux cents personnes

Base d'essai PostgreSQL, 200 comptes, e-mail allumé, envoi simulé.

| Geste | Requêtes | Temps | Partis tout de suite | Mis en file |
|---|---|---|---|---|
| Un événement à 200 personnes | 1 802 (9 par personne) | 2,3 s | 5 | 195 |
| Récapitulatif du matin | 2 621 (13) | 3,0 s | 5 | 195 |
| Récapitulatif du lundi | 2 020 (10) | 2,2 s | 5 | 195 |

Le journal d'activité fait trois des neuf requêtes ; il est à un autre module. Plafonds en test : 10 par personne pour un événement, 20 pour un récapitulatif.

**Avant** : les 200 envois se faisaient un par un pendant la requête, et rien n'allait en file. Avec un service d'e-mail muet, 200 attentes de 10 s ; la tâche du matin est arrêtée à 180 s, donc la fin de la liste ne recevait rien.

**Quand le service lâche** (`DeuxCentsPersonnesTests`)
- Refus à mi-chemin : 120 partis, 80 refusés. Quinze minutes après, les 80 repartent ; les 120 ne reçoivent rien de plus.
- Service muet : essayé une fois, puis laissé une minute ; les autres sont repris plus tard.
- Réponse perdue après la demande : l'e-mail a pu partir, il n'est **pas** renvoyé (avant, il l'était, donc parfois reçu deux fois). Le suivi dit « résultat inconnu ».
- Tâche rejouée par la file : aucun second envoi, même pour qui a coupé la cloche.
- Annonce : double clic, un seul envoi ; coupée en route, rien n'est publié et on peut recommencer.

Pas mesuré : un vrai fournisseur et de vrais délais de réseau ; par SMTP (la production passe par l'API de Brevo), une réponse perdue est encore reprise.

## 3. `test_feuille_neuve_jugee` : la version de Node, pas `pr4-lots`

Commande, à la racine de `origin/l5-pp/pr4-lots` :

`python -m unittest scripts.tests.test_ci_guards.TestControleBranche.test_feuille_neuve_jugee_par_les_tests_de_logique_pure`

Sortie ici (Node 22.24.0) : `AssertionError: 'non jugé' != 'rouge'`, « NON JUGÉ (1) : node:test interrompu (code 1, node-test.log) ».

Il ne juge **aucun fichier du dépôt** : il crée un dépôt temporaire, y ajoute `frontend/src/neuve.css`, et attend que `frontend/src/feuilles.test.mjs` (créé aussi) soit rouge. `scripts/controle_branche.py` ligne 74 cherche `file="…"` dans le rapport de Node. Node 22 ne l'écrit pas (22.20 à 22.24 essayés, 24.0.0 non plus), Node 24.11.1 oui. Avec Node 24.24.0, les 20 tests de la classe passent ici. Le même test est vert dans la CI (run 53284403036) : la tâche `stage-names` n'installe pas Node et prend celui de l'image.

**Demande au propriétaire de `scripts/`** : sur un poste en Node 22, la version que la CI installe pour le front, `controle_branche.py` répond « non jugé » au lieu de nommer le test rouge. Lire le fichier dans la trace quand `file=` manque, ou exiger Node 24.
