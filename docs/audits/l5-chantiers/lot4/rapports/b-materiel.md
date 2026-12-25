# Lot 4 — les restes du Matériel

Branche `lane/l5ch4b-materiel`, tirée de `dev-l5-chantiers-lot3` à `137d610aa7` (le lot a depuis reçu
`cd45cec818`, non repris ici). Aucune PR, aucune fusion, aucun déploiement.

**Rien n'a été vu sur le vrai ERP.** L'écran Matériel a seulement été rendu avec les données d'exemple du
contrat et mesuré à 1440×900 : l'avertissement affiché sur les quatre lignes, la page tient sans défiler.
Le Planning n'a été vu que par ses tests.

## 1. Écarts du verdict 10

| Point | État | Commit |
|---|---|---|
| T6-3 recherche | La recherche ne lit plus les prestations (« installation », « transport »), à la règle du stock. | `f35f0a420e` |
| T8-2 lundi 28 | La carte du Planning dit « Livraison dim. 27 » quand rien ne manque mais que tout n'est pas arrivé ; « Matériel en route » sans date connue. Clé servie ajoutée : `materiel_en_route`. Le bandeau du Matériel ne change pas. | `5a40f97b10` |
| T10-1 avertissement | Affiché sur toutes les lignes concernées (Riad Fassi compris), après le manque. | `f35f0a420e` |
| T10-2 deux tournures | Une seule : « Dossier réseau (loi 82-21) à renseigner / à déposer / non approuvé / refusé », sur une ligne à 1440. | `f35f0a420e`, `573be353e0` |
| T10-3 refus 403 sur la fiche | Déjà corrigé avant ce lot. | `01091e203e` |

T6-3, T10-1 et T10-2 sont dans un même commit (mêmes fichiers), et non un par écart comme demandé.

## 2. P46-03, « Il manque 1 800 »

C'est une phrase tapée par un relecteur dans un texte libre (fil, consignes, compte rendu). Elle s'affiche telle
que tapée, à tous, Technicien compris ; sans unité parce qu'aucune n'a été tapée. Elle n'est pas prise pour un
montant : rien à corriger. « Il manque 1 800 DH » et « … sur le règlement » restent masqués. Un vrai cas voisin
est corrigé : « Reste 1 800 boulon à poser » était masqué (`8cb5e0a8aa`, `835b172b09`).

## 3. Détecteur de montants

- Corrigés : « Onduleur Deye 12K » reste entier ; « B51 900 DH » masque 900 DH et garde B51 (`8cb5e0a8aa`).
- Une contre-vérification adverse a trouvé que ce premier correctif **rouvrait des fuites** (« CHQ20 000 DH »,
  « Prix : Deye 45K, Huawei 50K »). Fermées dans `835b172b09` : **ne pas reprendre `8cb5e0a8aa` seul.**
- Après correction, 200 000 phrases aléatoires comparées à l'ancien détecteur : 2 283 différences, toutes vers
  « plus lisible ». Échantillon de 44 relu : des références et des modèles, plus le cas « MC47 500 DH » ci-dessous.
- Restes connus : « Deye 12K » sans le mot onduleur, ou à côté d'un mot d'argent, est masqué (dans le doute, on
  masque) ; « Onduleur Deye 45K » seul est lu comme un modèle ; « B7 500 DH » se lit B7 puis 500 DH et
  « MC47 500 DH » laisse voir 47 ; « Coffret DH 63 » tapé hors catalogue perd « DH 63 » ; « B51 DH » devient « B ».

**Question fermée pour le fondateur** : un nombre sans devise dans une désignation tapée à la main (« Location
nacelle 900 ») doit-il être caché au Technicien et retiré des documents du client ? Oui / non. Aujourd'hui : non.

## 4. Bon de livraison et PV

La fuite existait : une désignation tapée « Location nacelle 900 DH » s'imprimait avec son prix. Le bon de
livraison planifié, le bon et le PV du chantier passent maintenant par la règle du compte rendu (`a85a9c5fd8`).

Restes, non corrigés :
- PV et bon du chantier : une ligne du devis **liée à un produit** puis retouchée à la main sort mot pour mot, donc
  avec un prix si quelqu'un en a tapé un ;
- fiche de remise (`quote_engine/extra_docs.py::_chantier_composants`) : une ligne libre du devis sort sans filtre ;
- bon de livraison : le nom du transporteur et l'adresse, textes libres, ne sont pas filtrés.

## Vérifications

- Tests sans base : 60 passés. Écrans installations : 1 709 passés. Tests `node` du frontend : 4 763 passés,
  3 sautés (avant les deux derniers commits). ESLint et flake8 propres ; import-linter : 22 contrats tenus.
- Les tests nouveaux du Matériel, des documents et des deux écrans ont été vus rouges sur l'ancien code.
- **Non joués ici** (pas de base) : les tests avec base, dont ceux ajoutés pour T6-3 et la clé du Planning
  (`test_t63_recherche_sans_prestations`, `test_t82_carte_dit_la_livraison_attendue`), et le nombre de requêtes.
  La CI doit les juger.
- Recouvrement possible à la fusion : `planning_semaine.py`, `PlanningSemaine.vues.jsx` et le contrat du Planning,
  aussi modifiés par d'autres branches du lot 4.

## Passation (arrêt de la session cloud)

La suite se fait dans la session locale. Code terminé à `835b172b09` ; les commits suivants ne touchent que ce rapport.

Reste à faire :
1. Jouer les tests avec base (CI ou poste local) : aucun n'a tourné ici.
2. Reprendre la branche dans le lot, en entier, en surveillant le recouvrement sur les fichiers du Planning.
3. Voir sur la pile de revue : la recherche et les avertissements du Matériel, la carte du Planning du 28, un bon de
   livraison et un PV avec une ligne tapée à la main.
4. Obtenir la réponse à la question fermée du point 3 (« Location nacelle 900 »), encore sans réponse.
5. Décider des trois restes du point 4 (ligne liée à un produit puis retouchée, fiche de remise, transporteur et adresse).
