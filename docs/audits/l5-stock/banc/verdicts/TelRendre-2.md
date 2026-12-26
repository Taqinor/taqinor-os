# Seconde relecture : planche TelRendre (`/stock/rendre`, téléphone 390 × 844), tête `9300cfa5ae`

## Passe très courte, tête 7c249054e2

Les trois premiers points ont été joués sur Charger (coffret ajouté à la main), pas rejoués sur Rendre.

- **Bloquant précédent : corrigé (ok).** Écran quitté, rouvert avant la réponse, ou rechargé pendant l'envoi : l'article ajouté quitte la liste, 1 clé, 1 compté.
- **Refus direct : ok.** 409 ou 400, écran quitté, rouvert, rechargé : l'article ajouté reste ; le renvoi compte une fois.
- **« Abandonner » un geste refusé après coup : partiel, non bloquant.** Rien n'est compté, mais l'article ajouté à la main disparaît (écran quitté pendant l'envoi, geste gardé hors réseau, ou rechargement). Ni le refus ni le dialogue ne nomment les articles perdus. Cause : `useGeste.js::oublier` traite « abandonné » comme « envoyé ». Correctif : remettre les lignes au brouillon, ou au moins les nommer.
- **`chantier_requis` : ok.** Direct, double toucher : 1 clé, 1 compté. Au rejeu, réponse perdue comprise : 3 envois, 1 clé, 1 compté. Depuis un autre écran, volet fermé puis rouvert : 1 clé, 1 compté, chantier choisi reçu. Simulé : la branche serveur lue (`e7c3731efc`) ne porte pas encore ce code.
- **`EtatEnvoi` sur les autres écrans : partiel, à corriger.** Une tête de hauteur fixe laisse le bloc du refus passer SOUS la suite. Mesuré par `elementFromPoint` au centre de chaque bouton, à 390 px, réponses simulées :
  - `/stock/aujourdhui` : « Choisir le chantier », « Passer quand même » et « Abandonner » sont recouverts par la recherche et les tuiles ; le toucher ouvre « Charger » ou « Rendre ». Cause : `styles/stock/77-accueil-telephone-l5.css:6`, `.st-at-tete { height: 52px }`.
  - `/stock/numero` : les mêmes boutons sont recouverts par la carte ou par l'état vide. Cause : `styles/stock/90-numero-telephone-l5.css:4`, `.st-numtel .st-tete { height: 52px }`.
  - `/stock/rendre`, `/stock/charger` et `/stock/produits/1` : boutons libres. `/stock/chercher` n'affiche aucun refus.
- **Planche : conforme.** Rien ne déborde, aucun texte ni bouton trop petit, un seul bouton doré, aucune erreur. Tests ciblés : 57 sur 57.

---

## Passe courte, tête `e2043f1747`

**Verdict : FIDÈLE à la planche. Aucun défaut bloquant propre à Rendre.** Les anciens points 1 à 4 sont corrigés.
Le bloquant de `TelCharger-2.md` ne touche pas Rendre, qui n'a pas de brouillon d'articles.

`capturer.mjs` : tout vide, 1 doré. Mesures : mêmes positions, tailles et rayons. `vitest` ciblé : 54 sur 54. Serveur simulé.

| Point | État | Preuve |
|---|---|---|
| Second geste identique | corrigé | 5 POST, 2 clés, 2 comptés |
| Réponse perdue après le serveur, second appui | tient | doré éteint, « Déjà fait » ; 4 POST, 1 clé, 1 compté |
| Écran quitté en vol, puis 409 | corrigé | refus visible, « Passer quand même » : 2 POST, 1 clé, 1 compté |
| 12,5 m | corrigé | « Un nombre entier seulement », bouton éteint |
| Hors ligne, reste du chantier | corrigé | rails puis câble : 2 gestes, articles distincts |
| `a-rendre/` sur deux pages | corrigé | pages 1 et 2 lues, chantiers 37 et 38 affichés |
| 409 `chantier_requis`, direct | corrigé | « Pour quel chantier ? », choix : 1 clé, 1 compté, bon `installation` ; réponse perdue ensuite : 1 compté |
| 409 `chantier_requis`, au rejeu | **pas corrigé** | voir ci-dessous |

### Défaut restant (hors planche, dépend du serveur)

- **Retour de réserve gardé hors ligne, puis refusé en `chantier_requis` : impasse.** `commun/fileEnvois.js:126-131` ne garde pas le code et
  `commun/Pieces.jsx::EtatEnvoi` n'offre que « Réessayer » (même refus, 2 sur 2) et « Abandonner ». Rien n'est compté à tort : le refus est visible,
  il faut abandonner et ressaisir. Non bloquant tant que le serveur n'envoie pas ce code (absent de `e7c3731efc`) ; à corriger avant de le brancher.

---

# Passage précédent, tête `9300cfa5ae` (gardé pour mémoire ; état à jour ci-dessus)

**Verdict : FIDÈLE à la planche** (ÉLOIGNÉ au premier passage). Textes, positions, tailles, graisses, couleurs et rayons à 2 px près, avec des produits
à la forme réelle du serveur. **À ne pas livrer en l'état : deux défauts bloquants**, partagés avec TelCharger.

`capturer.mjs` : `deborde`, `petits`, `basses`, `erreurs`, `nonServies` vides, 1 doré. `vitest` ChargerTelephone, RendreTelephone et `commun` : 48 sur 48.
Serveur simulé d'après le contrat et `core/idempotency.py` ; le vrai serveur n'a pas été appelé.

## Défauts restants

1. **BLOQUANT, nouveau : le second retour identique n'est pas compté, mais l'écran dit « Enregistré ».** `gestestelephone/useGeste.js:34-43`.
   - Reproduire : `/stock/rendre?chantier=37`, réseau coupé, 2 rails bons, « Rendre » ; revenir à la liste, rouvrir le chantier, le réseau
     revient (le premier part) ; sans quitter l'écran, rendre encore 2 rails bons.
   - Constaté : 5 POST, **1 clé, 1 retour compté** sur 2, écran « 1 article rendu, Enregistré ». Deux rails manquent au dépôt.
   - Correction : oublier la clé quand la file se vide (effet des lignes 47-51), pas seulement à l'ouverture.
2. **BLOQUANT, limite reconnue et reproduite : écran quitté pendant l'envoi, refus 409 perdu.** `commun/fileEnvois.js:120-123`.
   1 POST, 0 compté, file vide ; à la réouverture « Tout est envoyé », aucun refus, doré actif. Le technicien croit avoir rendu.
   Correction dans `commun/useEnvois.js:23` et `commun/fileEnvois.js` : voir `TelCharger-2.md`, défaut 2.
3. **Non bloquant : 12,5 m de câble impossibles à rendre.** `gestestelephone/Volet.jsx:33-40` accepte la décimale, le serveur la refuse
   (`corps_gestes.py:39` de `origin/claude/l5-stock-lot1`) : « Quantite : Nombre entier attendu. », 0 compté.
4. **Non bloquant : hors ligne, un seul retour par chantier.** `RendreTelephone.jsx:38` éteint le doré, « Déjà fait, en attente d'envoi »,
   même pour des articles qui n'étaient pas dans le premier retour. Lu dans le code, rejoué seulement côté Charger.

## Défauts du premier verdict, rejoués

| Défaut | État | Preuve |
|---|---|---|
| 1. Id de l'unité affiché (bloquant) | corrigé | « 120 m », « 80 m », « 40 m », « 6 au plus », « Combien de mètres ? », « 6 rails et 40 m de câble » |
| 2. Deux retours après une coupure | corrigé | réouverture : 4 POST, 1 clé, 1 compté, second appui impossible |
| 3. 2,5 rails, 50 rails | corrigé | « Un nombre entier seulement », bouton éteint ; « Trop : 6 au plus » signalé, le serveur tranche |
| 4. Un article illisible bloque tout | corrigé | fiches en 500 : les lignes s'affichent depuis le bilan, unités comprises |
| Rayons 14 px | corrigé | mesures |

## Double comptage, dans le navigateur

| Cas | POST | Clés | Comptés |
|---|---|---|---|
| Double clic | 1 | 1 | 1 |
| Réponse perdue après le serveur, page rechargée | 5 | 1 | 1 |
| Page fermée pendant l'envoi | 2 | 1 | 1 |
| Deux chantiers de suite | 2 | 2 | 2 |
| 409 direct, « Rendre quand même » | 2 | 1 | 1 |
| Le même, réponse perdue | 6 | 1 | 1 |
| 409 au rejeu, double clic sur « Passer quand même » | 3 | 1 | 1 |

## Autres contrôles

- 360 × 640, y compris 30 lignes à noms longs : rien hors écran, rien de coupé, aucun bouton sous 48 px.
- Aucun prix affiché. Champs envoyés et lus conformes au contrat, sauf l'écart des décimales (défaut 3).

## Changements annoncés du serveur (hors planche, absents de `e7c3731efc`)

| Changement | L'écran actuel | Où corriger |
|---|---|---|
| `a-rendre/` paginé | **casse** : `/stock/rendre` sans chantier tombe sur « Une erreur est survenue » (reproduit) | `commun/api.js:22` (lire `results`) et `gestestelephone/Choisir.jsx:31` ; prévoir les pages suivantes, sinon des chantiers manquent |
| 409 `depassement` nommant un chantier | s'en sort (`useGeste.js:78-79`) | rien, si `code` et `lignes[].message` gardent leur forme |
| Abîmé seulement au dépôt principal | s'en sort : `destination: null` toujours envoyé (`RendreTelephone.jsx:60`) | rien, si `null` reste le dépôt principal |
| Retour sans chantier : 409 qui le demande | **impasse** : la phrase s'affiche au pied, aucun moyen de choisir un chantier (reproduit avec un code supposé, `chantier_a_dire`) | `useGeste.js:80` et `RendreTelephone.jsx:60` : proposer les chantiers puis renvoyer avec `installation` |
