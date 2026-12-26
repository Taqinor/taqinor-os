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

# Relecture 3 (c1e7c0a31f)

**Verdict : FIDÈLE.** Reste « Autre chose est arrivé » (route à venir). Essais au navigateur, contre un simulateur du lot 2 (pas le serveur réel).

| Point | Verdict | Preuve |
|---|---|---|
| B, C, F, G, H | ok | mêmes essais que `Reception-2.md`, rejoués au téléphone |
| K. Deux lignes du même produit | ok | rejoué au bureau seulement, même code (`reception/photos.js`) |
| J. Réception gardée partie | ok | rejoué au téléphone, voir `Reception-2.md` |
| E. Reste 0 | ok | ligne repliée : « 70 reçu, 0 encore attendu » |
| L. Nombres longs | ok | 3 et 4 chiffres tiennent à 390 et 360 |
| L. Saisies fausses | ok | « Un nombre entier seulement » affiché pour « abc » |
| A, I et la coupure entre annuler et créer | non rejoué | chemin remplacé par le PATCH du lot 2 |

Planche recapturée à 390 : deux vignettes, « Photo » et « Numéro : 1 sur 2 » sur une ligne, « Avant de signer… » coupé après « dégât », comme la planche.

360x740 : rien ne déborde. « Numéro » passe seul sur la ligne suivante et « Valider » sur deux lignes, tout reste lisible et visible, 12 abîmés, 4 photos et 30 lignes compris.

Non couvert : vrai téléphone, vrai appareil photo, serveur réel.

## Relecture 4 (5643b18b19, contrat 367ed5950d)

**Planche : FIDÈLE** à 390, tout ce qu'elle montre est à sa place. Mêmes défauts et mêmes preuves que `Reception-2.md`, sauf ci-dessous.

| Point | Verdict | Preuve |
|---|---|---|
| Place de « Garder en brouillon » | ok | absent de la planche, sous la barre du bas à l'ouverture (776 à 824 sur 844). Au bout du défilement (56 px à 390, 160 px à 360), entièrement visible et touchable. Rien ne dit qu'il existe avant de défiler |
| « Garder » hors ligne | ok | refusé clairement : « Sans réseau : le brouillon ne se garde pas » ; pas de double brouillon ici |
| « Valider » hors ligne avec un article non commandé | ok | gardé, parti une fois, « Garder » et « Rendre » proposés au retour |
| Article non commandé seul, hors ligne | non-fait | « Elle partira au retour du réseau », puis 400 au retour ; « Réessayer » ne peut pas réussir, il faut « Abandonner » et ressaisir |
| Collègue, à « Valider » | non-fait | `modifiee_le_lu` non envoyé, saisie du collègue remplacée |
| Réponse perdue au PATCH, puis autre nombre | partiel | 409 contre soi-même |
| Article déjà commandé choisi | non-fait | 400 |
| Nombre refusé puis « Relire » | non-fait | « 1.5 » affiché, bouton actif à 50 |
| 70, 71, 70 ; double appui ; numéros ; retiré ; 188 | ok | rejoué au téléphone |

360x740 : rien ne déborde, avec l'article non commandé et la recherche ouverte.

Non couvert : vrai téléphone, vrai serveur.

## Relecture 5 (b3930ec6fc, contrat 3100c7d2d2)

**Planche : FIDÈLE**, inchangée. Les sept points sont ok au téléphone, ainsi que garder, fermer, rouvrir (un seul brouillon), garder puis valider hors ligne, et la reprise d'un brouillon créé ailleurs. « Garder » hors ligne garde maintenant la saisie sur l'appareil.

Partiel : valider hors ligne après une réponse perdue. Mêmes gestes, mêmes phrases et même cause que dans `Reception-2.md`. Non-fait : la phrase sur les numéros de série après « Garder ».

Non couvert : vrai téléphone, vrai serveur, ouverture de l'application installée sans réseau.
