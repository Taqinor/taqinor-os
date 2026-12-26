# Seconde relecture : planche TelCharger (`/stock/charger`, téléphone 390 × 844), tête `9300cfa5ae`

**Verdict : FIDÈLE à la planche.** Textes, positions, tailles, graisses, couleurs et rayons à 2 px près.
**À ne pas livrer en l'état : deux défauts bloquants**, dans du code partagé avec TelRendre. Dans les deux, le technicien croit son chargement compté et il ne l'est pas.

`capturer.mjs` : `deborde`, `petits`, `basses`, `erreurs`, `nonServies` vides, 1 doré. `vitest` ChargerTelephone, RendreTelephone et `commun` : 48 sur 48.
Serveur simulé d'après le contrat et `core/idempotency.py` ; le vrai serveur n'a pas été appelé.

## Défauts restants

1. **BLOQUANT, nouveau : le second geste identique n'est pas compté, mais l'écran dit « Enregistré ».**
   `frontend/src/features/stock/ecrans/gestestelephone/useGeste.js:34-43`. Une clé partie n'est oubliée qu'à l'ouverture de l'écran.
   - Reproduire : `/stock/charger?reserve=4`, réseau coupé, 1 coffret, « Charger » ; revenir à la liste, rouvrir la réserve, le réseau
     revient (le premier part) ; sans quitter l'écran, charger encore 1 coffret.
   - Constaté : 5 POST, **1 seule clé, 1 chargement compté** sur 2. Le serveur rejoue la première réponse, l'écran affiche « Camionnette
     chargée · 1 article, Enregistré ». En ligne tout du long, le même enchaînement donne bien 2 clés et 2 comptés.
   - Correction : oublier aussi la clé quand la file se vide, dans l'effet des lignes 47-51 (`attente` qui baisse).
2. **BLOQUANT, limite reconnue et reproduite : écran quitté pendant l'envoi, refus 409 perdu.** `commun/fileEnvois.js:120-123`.
   - Reproduire : envoi lent, « Charger 3 articles », flèche retour, le 409 arrive ; rouvrir le chantier.
   - Constaté : 1 POST, 0 compté, file vide, aucun refus affiché, « Tout est envoyé », doré de nouveau actif. Le technicien est parti en croyant avoir chargé.
   - Cause : `attentes.has(cle)` reste vrai sans écran ; l'opération est rendue `replayed`, donc effacée.
   - Correction : `commun/useEnvois.js:23` retient les clés attendues et, au démontage, appelle un `detacher(cle)` à ajouter dans `fileEnvois.js`
     (retire la clé de `attentes`). Le refus suit alors le chemin des lignes 124-131 et `EtatEnvoi` propose « Passer quand même ».
3. **Non bloquant : 12,5 m refusés.** `gestestelephone/Volet.jsx:33-40` accepte les décimales au mètre ; le serveur n'accepte que des entiers
   (`corps_gestes.py:30` et `:39` de `origin/claude/l5-stock-lot1`). Reproduit côté Rendre : « Quantite : Nombre entier attendu. », 0 compté. Un côté doit céder.
4. **Non bloquant : hors ligne, le reste du chantier est bloqué.** `ChargerTelephone.jsx:46`. 3 articles gardés, écran rouvert, « Tout est
   prêt » : doré éteint et « Déjà fait, en attente d'envoi » alors que 2 articles n'ont jamais été chargés. Aucun faux compte, mais la phrase est fausse pour eux.

## Défauts du premier verdict, rejoués

| Défaut | État | Preuve |
|---|---|---|
| 1. Double chargement (bloquant) | corrigé | coupure avant le serveur puis réouverture : 4 POST, 1 clé, 1 compté, doré éteint |
| 2. Unité d'un article ajouté | corrigé | « 599 m au dépôt après », « 1m » |
| 3. « 0 au dépôt après » quand il en manque | corrigé | « il en manque 3 » |
| 4. 409 au rejeu, impasse | corrigé | « Passer quand même » : 3 POST, 1 clé, 1 compté ; « Envoi refusé, pas compté » |
| 5. 2,5 onduleurs | corrigé | « Un nombre entier seulement », bouton éteint |
| 6. Correction perdue au second chargement | corrigé | câble à 80 gardé après l'envoi des autres |
| 7. « Continuer sans numéro » sans trace | corrigé | « Série à compléter » |
| 8. Une seule série | corrigé | « Lu 2 sur 2 », `numeros_serie: ["AAA1111","BBB2222"]` |
| Rayons 14 px, pied en 700 | corrigé | mesures |
| Rangée de série coupée | corrigé | « Sans scanner » finit à 374 (écran 390) et 344 (écran 360) |

## Double comptage, dans le navigateur

| Cas | POST | Clés | Comptés |
|---|---|---|---|
| Double clic | 1 | 1 | 1 |
| Réponse perdue après le serveur, page rechargée | 5 | 1 | 1 |
| Page fermée pendant l'envoi | 2 | 1 | 1 |
| Deux chantiers de suite | 2 | 2 | 2 |
| 409 direct, « Charger quand même » | 2 | 1 | 1 |
| Le même, réponse perdue | 6 | 1 | 1 |
| 409 au rejeu, double clic sur « Passer quand même » | 3 | 1 | 1 |

Plus aucun double compte. Le seul faux compte restant est en moins (défaut 1).

## Autres contrôles

- 360 × 640 : rien hors écran, aucun bouton sous 48 px. Avec 30 noms très longs, la phrase du pied est coupée par « … ».
- Aucun prix à l'écran ni dans le stockage du téléphone.
- Contrat : tous les champs envoyés et lus existent, sauf l'écart des décimales (défaut 3).
- `fileEnvois.js` et `Pieces.jsx::EtatEnvoi` : à la lecture, pas de régression pour réception, comptage et accueils. Ces écrans n'ont pas été rejoués.

## Changements annoncés du serveur (hors planche)

- 409 `depassement` nommant un autre chantier : l'écran s'en sort (`useGeste.js:78-79`), si `code` et `lignes[].message` gardent leur forme.
- Les trois autres concernent Rendre : voir `TelRendre-2.md`.
