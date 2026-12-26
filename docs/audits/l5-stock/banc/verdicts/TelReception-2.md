# Réception (téléphone, 390x844), deuxième relecture

Branche `lane/l5stk-reception`, 78d35f68d3. Serveur du lot 2 (900adfe583) lu, non lancé ; essais en vrai navigateur contre un simulateur écrit d'après ce code.
Le téléphone partage `useReception.js` et `modele.js` avec l'ordinateur : le détail, le tableau des champs et les lettres sont dans `Reception-2.md`.

## Verdict : PROCHE. Trois défauts bloquants dans le fonctionnement, communs avec l'ordinateur.

7,05 % de pixels différents, surtout de légers décalages et la zone des photos.

## Défauts bloquants

- **A. Un brouillon gardé ne peut plus être corrigé.** Garder 60, rouvrir, mettre 72, Garder : 409, le brouillon reste à 60. `ecrans/reception/useReception.js::garder`, l.145.
- **B. Ce qui est réglé par un avoir reste « à recevoir ».** « Tout est arrivé » remplit 2 panneaux qu'on n'attend plus et les envoie. `ecrans/reception/modele.js::resteDe`, l.11.
- **C. « Reçu » annonce un nombre qui n'est pas entré.** 72 annoncés, 2 entrés, quand quelqu'un a reçu entre-temps. `useReception.js::recevoir`, l.118. Joué sur l'ordinateur ; même code ici.

## Défauts non bloquants

- D, F, G, H, I, J et K de `Reception-2.md` : même code.
- E : la ligne repliée annonce encore un manque quand un avoir est choisi. `ecrans/RecevoirTelephone.jsx`, l.45.
- L'heure du brouillon est affichée comme « chiffres de ». Ce n'est pas l'heure à laquelle les chiffres ont été lus. `RecevoirTelephone.jsx`, l.91.

## Premiers défauts rejoués

| Premier défaut | Résultat |
|---|---|
| 1. Réception gardée perdue | corrigé |
| 2. Rouvrir l'écran entre la livraison deux fois | corrigé : même clé, une entrée |
| 3. Brouillon annulé si la validation est refusée | corrigé |
| 4. « Gardé » qui reste affiché | corrigé : « La réception gardée est partie. Voici ce qui reste. » |
| Compteur « Abîmé » qui déborde à 360 | corrigé |

## Écarts avec la planche

- « Garder en brouillon » occupe la place de « Autre chose est arrivé », demandé par le plan (A2, l.345). Le serveur n'a pas de route pour cela : à trancher par le fondateur.
- Les deux vignettes de photos sont absentes. Le lot 2 les sert : à afficher.
- « Avant de signer… » se coupe après « du » au lieu d'après « dégât ».

## Tailles

360x740 : rien ne déborde, Valider visible (328x56), encore visible avec 30 lignes.

## Non couvert

Vrai téléphone, vrai appareil photo, lecture d'un code par la caméra, serveur réel.
