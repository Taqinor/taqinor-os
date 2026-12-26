# TelReception : PROCHE

Relu sur `4e2cf4ab8d`, banc 5309, 390 × 844 et 360 × 740. Mêmes méthode et réserve (serveur simulé) que Reception.md.
**Fidélité : PROCHE. Code : bloquant (réception perdue, double entrée).**

## Écarts à corriger dans l'écran
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| « commandé 72 » | rgb(101,107,140) | rgb(74,80,114) | couleur de la planche |
| « Tout est arrivé comme commandé » | 13 px | 14 px | 13 px |
| Boutons − et + : bord | rgb(216,213,202) ; abîmé rgb(238,185,160) | sans la couleur de la planche (le bord calculé suit le texte) | à vérifier à l'œil |
| Bas de page | « Autre chose est arrivé » (16;658, 358 × 48, noir) | « Garder en brouillon » (16;529, 358 × 48, bleu) | remettre le bouton, ou faire trancher |
| Titre des abîmés | sans icône, x 40 | icône, x 65 | retirer l'icône |

## Écarts du serveur (comptés à part)
- « Photo du bon (facultatif) » (132 × 48) absent : « Tout est arrivé » prend 358 px au lieu de 218.
- Bloc « Que fait-on des 2 abîmés ? » absent : carte de 303 px au lieu de 432, la suite est 129 px plus haut.

## Défauts du code
**1. BLOQUANT. Une réception gardée sans réseau est perdue.** `useReception.js` : `cleRecevoir` n'est renouvelée qu'après un succès et n'est pas liée à la commande ; `fileEnvois.js::garder` remplace alors le geste gardé.
Joué : réseau coupé, Valider 31 (72 + 2), « gardé » ; retour à la liste ; Valider 28. Même clé pour les deux. Au retour du réseau, seule 28 entre ; 31 reste à 0 et 0, sans message.
Correction : une clé par commande, ou `key={commande}` sur l'écran.

**2. BLOQUANT. Deux entrées après un rechargement.** Joué : Valider 30 sans réseau (gardé), page rechargée, 30 ressaisi, Valider, réseau revenu : deux clés, 60 entrés pour 30. La page rouverte ne dit pas que cette commande a déjà une réception en attente.
Correction : lire la file à l'ouverture et bloquer la commande qui y est.

**3. Le brouillon est annulé sans que rien ne soit entré.** `recevoir` met l'annulation en file juste après la réception. Joué : réception refusée au retour, brouillon 90 annulé quand même. Il reste le geste refusé, avec « Réessayer » et « Abandonner » ; après « Abandonner », tout est perdu.

**4. L'écran reste sur « Gardé… partira » une fois la réception partie.** Joué : stock entré, formulaire toujours actif avec la même clé. Corrigé à 32 puis validé, le simulateur rejoue l'ancienne réponse et l'écran dit « Reçu : 32 » pour 30 entrés. Le vrai serveur refuse une clé déjà utilisée avec un autre corps (`core/idempotency.py`, lu, non joué). Le message « Gardé » suit aussi sur la commande suivante.

**5.** Les défauts 1, 2, 4, 5 et 7 de Reception.md valent ici : même hook.

## Joué et conforme
- Double appui et troisième appui pendant un envoi lent : un seul envoi, 74 entrés.
- Réponse perdue puis second appui : même clé, réponse rejouée, 74 entrés, pas 148.
- Aucun prix. Lecture en panne : phrase et « Réessayer ». Aucune livraison : « Aucune livraison attendue. »

## 360 px
- Pas de débordement de page ; Valider 328 × 56, visible.
- Le compteur des abîmés finit à x 342 : il sort de 12 px de la marge de la carte (330) et touche presque son bord (344). Réduire les champs de 56 à 50 px, soit 12 px gagnés.
- 30 lignes : page de 2 990 px, Valider tout en bas (y 2 756) et haut de 158 px.
