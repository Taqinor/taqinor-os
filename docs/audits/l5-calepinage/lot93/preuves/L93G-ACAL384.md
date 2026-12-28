# ACAL384 : rejeu du relecteur G (lot 94)

Front servi : `index-DmZDltba.js` (tête `11b58598f`). Rejeu : 28/12/2026, 08:57 à 09:16 (UTC). Preuve en direct jouée depuis ma copie de la spec : `npx playwright test calepinage-visuel.spec.js --update-snapshots`, puis la même commande sans le drapeau. Une seule différence avec la spec du dépôt : le préfixe « CAL93-G » des noms créés.

| Lancement | Résultat |
|---|---|
| Avec le drapeau, 1er essai | Rouge avant toute capture : création du lead sans réponse en 15 s, serveur saturé (processeur à 99 %, 2 à 12 s par réponse). Instrument, pas le produit. |
| Avec le drapeau, rejoué une fois | 8 verts sur 8 (2,6 min), 8 images écrites dans ma copie. |
| Sans le drapeau, deux fois | **Rouge deux fois** : liste, atelier et production en clair verts ; « documents, clair » à 87 534 pixels d'écart (11 %, pour 2 % permis). Les 4 captures sombres n'ont pas été comparées (la spec s'arrête au premier rouge). |

| Clause | Verdict | Mesure |
|---|---|---|
| Une spec `@visual` du module : liste, atelier (rail et toit), Production, Documents, en clair et en sombre | TENUE | 8 cas listés et joués, thème sombre bien pris sur les 4 images. |
| Mêmes options que `visual.spec.js` (animations coupées, 2 %) | TENUE | Lu dans la spec. « Plein écran » vaut pour la liste et l'atelier ; Production et Documents sont capturés par panneau, avec la raison écrite. |
| Chaque écran a sa capture de référence | **NON TENUE** | `git ls-files` : la spec et le workflow `calepinage-visuel-images.yml`, aucune image. |
| La base juge un écart de rendu | **NON TENUE** pour Documents | Le même écran, sans changement de code, sort dans deux états (L93G-25). |
| La spec saute avec une raison nommée quand la carte n'est pas servie | NON JOUÉE | La carte est servie sur cette pile. Il faut un serveur sans clé de carte. Lu : motif « carte non servie : PUBLIC_MAPTILER_KEY… », alors que la ligne écrit « carte indisponible ». |

## Images regardées

- Liste et atelier : justes, lisibles dans les deux thèmes. Une seule carte, aucun nom de client.
- Production en clair : lisible en entier. Le reste de l'image est blanc (dossier sans toit).
- Documents en clair : l'image s'arrête au deuxième document. La suite de la liste n'est couverte par aucune image.
- Production et Documents en sombre : vues en taille réduite seulement.
- Mes images sont en `-win32` : elles ne peuvent pas servir de référence au runner. Rien n'est rangé dans le dépôt.

## Constat

**L93G-25, moyen (garde) : l'image de Documents dépend du moment où elle est prise.**
- Dossier neuf, même gestes. Image d'origine : « 7 contrôles sur 17 sont bons », « Matériel électrique désigné : Non désigné ». Aux deux rejeux : « 8 contrôles sur 17 », « Matériel : Proposé par le calcul », et un point de plus, « Puissance des panneaux face à l'onduleur ». Tout le bas descend de 79 px.
- Cause probable, non prouvée : le calcul lancé à la création du lead finit avant ou après la capture. La spec n'attend pas sa fin.
- Captures : `L93G-384-documents-expected.png`, `-actual.png`, `-diff.png`.

Autres captures : `L93G-384-calepinage-<écran>-<thème>.png` (8), `L93G-384-lead-reste-ouvert.png`.

COCHABLE : NON — À CORRIGER : `frontend/e2e/calepinage-visuel.spec.js` doit attendre la fin du calcul du lead avant de capturer Documents ; ensuite lancer le workflow `calepinage-visuel-images.yml`, relire les 8 images et les ranger sous `frontend/e2e/calepinage-visuel.spec.js-snapshots/` ; remplacer dans la ligne « carte indisponible » par « carte non servie ».
