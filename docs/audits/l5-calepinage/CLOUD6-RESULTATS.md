# Cloud 6 — étape Résultats du calepinage (constats R104)

Branche `lot69/cloud6-resultats`, partie de `origin/lot69/base-73b` (`92cf61fe8`). Aucun fichier serveur modifié : tout est
corrigé à l'écran, en lisant ce que `GET resultat/` et `GET variantes/comparer/` servent déjà. Chaque défaut a été vérifié
à cette tête par un test écrit d'abord et vu rouge, puis vert après la correction.

## Constats

| Constat | Commit | Ce qui change à l'écran | Preuve exécutée |
|---|---|---|---|
| R104-9 (majeur) | `f43557847a` | Scène modifiée depuis l'enregistrement (signal de la coque) : un bandeau dit que les chiffres sont ceux de la pose enregistrée de N panneaux, donne le compte de la pose à l'écran quand il diffère, et le geste (enregistrer puis relancer). Le héros se nomme « … · pose enregistrée » et la phrase de la conception dit « la pose enregistrée », plus « votre pose ». | `production/lectureUnique.test.jsx`, bloc R104-9 : 2 rouges sur 3 avant, 3 verts après. |
| R104-13 | `ad3ade1562` | Une seule lecture du devis reçu (`devisRecuServi`). Quand l'étape cite un devis envoyé du lead qui n'est pas lié au calepinage, la ligne de l'annonce le nomme (« le devis … envoyé du lead n'est pas lié à ce calepinage ») au lieu de « aucun devis lié ». | `production/BandeauProvenanceProduction.test.jsx`, test R104-13 rouge puis vert ; l'ancienne assertion T4-X7-013 (« aucun devis lié » à côté d'un devis envoyé servi) est remplacée par la nouvelle phrase. |
| R104-3 | `30782bacf2` | Une seule vérité, le verdict servi (`simule`, `simulation_perimee`). Le motif rangé par le calcul sans consommation proposait « ou relancez la simulation si elle l'est déjà » à côté de « Simulation à jour » : la proposition est retirée quand le serveur dit la simulation à jour (tuile, « Mois par mois », « Où va l'énergie »). Périmée, le motif reste entier. | `production/BandeauProvenanceProduction.acal.test.jsx`, bloc R104-3 : 1 rouge avant, 2 verts après. |
| R104-4 / R104-6 | `de94366ccb` | Tuile « De la consommation » sans valeur : la raison (bloc non servi, ou motif servi) et, quand la simulation n'a eu aucun profil de consommation, le champ de la fiche du lead à renseigner pour la part couverte, l'autoconsommation et le surplus, avec le lien vers la fiche quand le lead est connu. « Où va l'énergie » ne dit plus « non calculé » sans raison. | même module, bloc R104-4 / R104-6 : 3 rouges sur 4 avant, 4 verts après. |
| R104-11 | `efb2dc3946` | La phrase et le geste servis (`batterie_du_devis_non_simulee`) restent sur chaque état : part d'une autre taille, part non servie, résultat incomplet (sans tuiles). | bloc R104-11 du même module (2 rouges puis verts) et `lectureUnique.test.jsx` (résultat incomplet : rouge sans la correction, vert avec). |
| R104-10 / R104-5 | `faa1c7eaaf` | Variantes : après « Retenir », « Revenir à la pose précédente » retient de nouveau la variante d'avant, compare l'empreinte de la pose avant / après et dit si elle est exactement celle de départ. Chaque « — » du comparatif dit sa raison au survol, dans la cellule et dans une légende sous le tableau. Les deux constats touchent les deux mêmes fichiers : un seul commit. | `VariantesCompare.test.jsx` : 9 rouges avant, 53 verts après. |

## Contrôles joués sur la tête de la branche

- vitest `src/features/calepinage` : 127 fichiers, 4 102 tests verts.
- eslint sur tous les fichiers modifiés : rien.
- `node --test frontend/src/features/calepinage/e2eHooks.test.mjs` : 3 verts (aucun `data-testid="cal-*"` neuf ; les repères neufs sont des `data-zone` / `data-tuile`).
- `python scripts/check_frontend_errors.py` : OK. `python scripts/check_api_shapes.py` : OK.
- `python scripts/check_forme_code.py --base origin/main` et `check_test_placement.py --base origin/main` : OK (aucun fichier de test neuf, aucun fichier de 2 000 lignes grossi).
- Tests Django et flake8 : sans objet, aucun fichier Python modifié.

## Restes

- **R104-9 non rejoué dans un navigateur.** Pas de pile locale dans cette session : la preuve est le rendu du composant sous vitest. Le bandeau dépend du signal « scène modifiée » de la coque (`publierPoseModifiee`) : à rejouer à l'écran avec une pose de 24 panneaux non enregistrée sur un dossier simulé à 10.
- **Garde VX75 rouge sur la base.** `frontend/src/lib/format.guard.test.mjs` échoue sur `atelier/coque/etapes/EtapeToit.helpers.js:295`, fichier identique à `lot69/base-73b` et hors de ce périmètre : non corrigé ici.
- **R104-3.** `simulation_non_verifiee` et le verdict en cache ne sont servis que par la LISTE des calepinages, pas par `GET resultat/` ; l'étape lit donc le verdict que `resultat/` sert (`simulation_perimee`). Si le constat visait la liste, il reste à regarder de ce côté.
- **R104-11, côté serveur.** La clé n'est servie que pour un devis LIÉ au calepinage et quand la part de la consommation est un nombre (`services/ecart_devis.py`). Un devis à batterie seulement rattaché au lead, ou une simulation sans consommation, ne déclenche rien : l'écran ne peut pas le dire. Non modifié (la clé entre dans le rapport d'étude).
- **R104-10.** Sans variante retenue avant le choix, aucun bouton : le serveur n'a pas d'action pour « ne plus retenir », l'écran dit la marche à suivre (dupliquer, puis restaurer la version). Le retour exact n'est prouvé que contre un serveur simulé ; l'empreinte comparée couvre le dessin, pas l'entrée électrique. L'offre de retour ne dure que la session de l'onglet.
- **R104-4 / R104-6.** Le champ à renseigner est nommé par l'écran (le serveur ne sert ni champ ni cible pour une consommation absente) ; un calepinage sans lead n'a pas de lien.
