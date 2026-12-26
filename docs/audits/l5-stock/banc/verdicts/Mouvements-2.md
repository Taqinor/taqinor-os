# Mouvements, 2e lecture : PROCHE

Relu sur la tête `8e4e379e86`, banc sur le port 5394, `/api/**` intercepté : le serveur réel n'a pas été lancé.
« Joué » = dans un vrai navigateur ; « lu » = vu dans le code seulement.

**L'image est fidèle.** Le bloquant de la 1re lecture est corrigé. Mais un double comptage reste possible par
d'autres chemins : la casse (bloquant, surtout côté serveur), puis charger et rendre (à corriger).

## Image, 1440 x 900

Capture refaite, identique octet pour octet à `captures/Mouvements.png`. 155 textes de la planche comparés
(position à 2 px, taille, graisse, couleur). Restent :
- « Voir le bon de pose » absent : route manquante, connu.
- « déplacés » 3,4 px trop à droite : facultatif.

## Défauts restants

1. **BLOQUANT, casse comptée deux fois après une réponse perdue.** `mouvements/Gestes.jsx:211` et
   `apps/stock/views/produit.py:1775` (`rebuter`).
   - Reproduction : `?geste=casse&article=1`, le serveur enregistre mais la réponse se perd. L'écran dit
     « Connexion perdue. Vérifiez le réseau, puis réessayez. » ; second appui : 2 envois, même clé `bfdbc699` (joué).
   - `rebuter` ne lit pas la clé (lu, et dans toutes les branches `l5stk`) : la casse est donc retirée deux fois.
   - Serveur : passer `rebuter` par `_avec_idempotence`. Cela ne suffit pas : fermer, rouvrir et renvoyer donne
     deux clés, `aa381a6b` puis `f1598b9c` (joué). Une fois le serveur corrigé, ôter `gardable: false`.
2. **À corriger, chargement compté deux fois.** `mouvements/useGeste.js:12`, clé perdue au remontage
   (`Panneau.jsx:34`).
   - 503 : « En attente d'envoi », puis « Charger une autre camionnette » remontre le MÊME chantier, liste pleine et
     bouton actif, sans dire qu'un envoi attend. Un appui : `17ff2858` rejouée et `0a6c1c00` neuve, deux 201 (joué).
   - Serveur lent : fermer pendant l'envoi, rouvrir, appuyer : `3e47dda5` et `29fa6adb`, deux 201 (joué).
   - Le total de la société ne bouge pas, mais dépôt et camionnette deviennent faux. Correction : tant qu'un envoi du
     même geste et du même chantier est en cours ou gardé, le dire et bloquer le bouton.
3. **À corriger, retour compté deux fois.** `Gestes.jsx::Rendre`, même cause. 503, le chantier reste proposé,
   second appui : `41732942` et `43902640`, deux 201 (joué).
4. **À corriger, retour depuis la mauvaise camionnette.** `Gestes.jsx:104` prend `lignes[0].emplacement` pour tout
   l'envoi. Chantier avec des articles dans deux camionnettes : tout part de la première (`source: 3`, joué). Le
   contrat donne un `emplacement` par ligne, et `RendreTelephone.jsx:55` (branche `charger`) fait un envoi par lieu.
5. **Mineur, droit `stock_mouvement` jamais regardé** (`Mouvements.jsx:30`). Avec `stock_magasin` seul, « Entrée sans
   commande » et « Déclarer la casse » sont actifs (joué) alors que le serveur exige `stock_mouvement` (lu).
   Rôle touché : seulement un rôle réglé à la main ; Omar (Magasinier du banc) a les deux.

## Les 14 défauts de la 1re lecture

| N° | Verdict | Preuve |
|---|---|---|
| 1 ligne passée renvoyée | corrigé | Entrée, 2e refusée puis second appui : produit 1 un envoi ; 2 `e4183c32` deux fois ; 3 `183a130e` une fois. Message « 1 article est déjà passé et ne repartira pas. » Sortir : un seul envoi |
| 2 dépassement non montré | corrigé | 409 sur 1 puis sur 2 : chaque « quand même » ne couvre que sa ligne |
| 3 chantier caché | corrigé | `chantier=999` : `installation: null` |
| 4 succès à tort | corrigé | 503 : « En attente d'envoi » |
| 5 boutons refusés | partiel | « Annuler » : 0 sans `stock_magasin` ; reste le défaut 5 ci-dessus |
| 6 « Annuler » sans clé | corrigé | clé tenue après un refus ; double clic : un envoi |
| 7 casse à virgule | corrigé | 1,5 : bouton éteint, phrase claire ; la clé côté serveur reste (défaut 1) |
| 8 « Aucun » à tort | corrigé | `null` et 500 : « ne sont pas disponibles » ou erreur et « Réessayer » |
| 9 export | corrigé | mêmes paramètres que la liste : genre, dates, chantier, personne, produit |
| 10 200 articles | corrigé | pages suivies (test, échoue sur l'ancien code) |
| 11 scan d'un autre objet | corrigé | `type === 'produit'` exigé (test) |
| 12 retour sans « Annuler » | corrigé | test |
| 13 accords | corrigé | test |
| 14 casse, autre lieu | corrigé | « 24 à Camionnette Karim aujourd'hui. » |

Écarts visuels de la 1re lecture : tous corrigés (graisses, couleur de la ligne annulée, unité, phrase de Rendre,
noms longs : panneau à 480 px, 1180 x 820).

## Double comptage : ce qui tient

Vrai double clic souris sur Charger, Sortir, Casse, « Annuler » : un seul envoi. Entrée et Sortir, réponse perdue :
rejeu avec la même clé, aucun doublon. Entrée fermée en cours d'envoi : 3 envois, 3 articles.

## Droits et export

- Lecture seule, `stock_mouvement` seul, technicien (Youssef) : ni panneau, ni « Annuler », même par l'adresse.
- « Exporter » éteint sans `stock_export`.

## Tailles

1180 x 820, 1280 x 800, 5 gestes, noms courts et longs ; 1280 x 720 pour Charger : rien ne sort du panneau ni du
journal, bouton doré toujours visible, aucune barre horizontale. Journal ouvert : lignes sur deux étages, lisible.

## Tests

Copie temporaire : 17 sur 17 avec les correctifs ; ancien code (`a8e91b662e`) : les 12 nouveaux échouent, les 5
anciens passent. Six retours en arrière ciblés font échouer au moins un test chacun. Deux passent inaperçus (17 sur
17) : ôter `gardable: false` de la casse, et ôter `geste.enCours` du bouton doré (garde du double clic).

## Non vérifié

Serveur réel (routes `gestes/*` et `journal/` absentes de cette branche), caméra du scan, fichier exporté lui-même.

## Facultatif

- Panneau ouvert à 1440 : nom de chantier de plus de 100 caractères, l'« Annuler » de la Pose sort du journal
  (`84-mouvements-l5.css:66`). Rien à 55 caractères.
- 1180 et 1280, panneau ouvert : « Casse et corrections » seul, étiré sur toute une ligne.

---

# 3e passe, tête `04e7814646` : PROCHE, un double comptage reste sur Charger et Rendre

Joué en vrai navigateur, serveur simulé qui lit la clé partout, `rebuter` compris (à venir au lot 1). 1440 : capture
identique à l'octet près. Tests Mouvements et `commun` en copie temporaire : 53 sur 53.

| Défaut | Verdict | Preuve jouée |
|---|---|---|
| 1 casse | corrigé à l'écran, attend `rebuter` | réponse perdue puis second appui, panneau rouvert, page rechargée, ou fermeture pendant l'envoi : même clé, comptée une fois |
| 2 charger | **partiel, à corriger** | tant que l'envoi attend : dit et bouton éteint. Dès qu'il est passé tout seul, voir ci-dessous |
| 3 rendre | **partiel, à corriger** | même chose : dit et bouton éteint tant que l'envoi attend, puis bouton rallumé |
| 4 deux camionnettes | corrigé | `source` 3 puis 2, une clé chacun, « Annuler » annule les deux ; 2e refusée : la 1re ne repart pas |
| 5 `stock_mouvement` | inchangé à l'écran | casse réglée si `rebuter` passe à `stock_magasin` ; « Entrée sans commande » demande encore `stock_mouvement` (`views/mouvement.py:60`, lu) |

**Reste sur Charger et Rendre.** `?geste=charger&chantier=41`, 503, « Charger une autre camionnette » : bouton éteint. Environ
15 s plus tard l'envoi gardé passe (`0ff6bd57`, 201) : la phrase disparaît, la même liste de 5 articles reste et le bouton se rallume.
Un appui : clé neuve `9b3f4d35`, chargement compté deux fois. Même effet après fermeture pendant un envoi lent
(`affb94fa`, `9726d84f`). Rendre, deux 503, « Continuer », même chantier : après le rejeu, les 3 lignes restent et un
appui rend tout une 2e fois (`4535fd05` et `c3314af2`, puis `bd18d6a7` et `170aa314`). Cause : rien n'est relu quand la file se vide (Charger : aucune lecture en 17 s, mesuré).
Correction : quand un envoi gardé du chantier quitte `gardes` (`useGeste.js`, `Charger.jsx`,
`Gestes.jsx::Rendre`), relire la liste et `aujourdhui/`, et dire que l'envoi est passé. Le contrat s'y prête :
`quantite` = « ce qui reste à charger ».

**L'inverse tient.** Réponse reçue, puis même geste voulu : casse 3 fois sur 3, sortie 2 sur 2, entrée de 2 articles 4 lignes
sur 4, clés neuves. Casse perdue, renvoyée, puis une autre voulue : 2.

Non vérifié : serveur réel, dont la clé dans `rebuter`.

---

# 4e passe, tête `b48e953bbd` : PROCHE, plus aucun double comptage joué ; quatre phrases ou états faux restent

Vrai navigateur, vraie file, serveur simulé qui lit les clés et rend une liste vide une fois le chantier chargé. 1440 : capture
identique à l'octet près. Tests Mouvements et `commun` en copie temporaire : 59 sur 59.

| Cas joué | Résultat |
|---|---|
| gardé puis passé seul, Charger | 1 clé (`2976f725`, 503 puis 201), 1 compté ; « Charger 0 article », bouton éteint |
| idem, Rendre (deux camionnettes) | 2 clés, une par camionnette, 2 comptés ; plus rien à rendre |
| idem, Sortir et Entrée, même saisie refaite pendant l'attente | 1 clé, 1 compté ; la saisie est retirée, bouton éteint |
| panneau fermé pendant un envoi de 3 s, rouvert | Charger 1, Sortir 1, Rendre 1 par camionnette ; jamais recompté |
| relecture en échec, Charger et Rendre | « … La liste n'a pas pu être relue. », rien à presser, « Réessayer » rend la liste à jour ; 1 par envoi |
| gardé refusé (400), Charger, Sortir, Rendre | dit avec la raison, bouton rallumé ; Charger et Sortir renvoyés : clé neuve, 1 compté |
| l'inverse, second geste identique voulu | Sortir et Entrée après « passée » : clé neuve, 2 comptés |

Restent, aucun ne compte deux fois :

1. **Bandeau de Charger, refus faux.** Villa Idrissi gardée, bandeau quitté, puis refusée ; Riad Fassi gardé, bandeau laissé
   ouvert, et il passe (201) : le bandeau dit « Le chargement a été refusé : Stock insuffisant. ». `Panneau.jsx` passe `null`
   à `usePassage` quand le bandeau est quitté : `suivi.relire()` lève « Cannot read properties of null (reading 'relire') »
   (vu dans la page) et l'ancien envoi reste suivi, avec son refus.
2. **Bandeau de Charger, passage faux.** Villa Idrissi et Riad Fassi gardés : la première passe, le second reçoit encore 503. Le
   bandeau du second dit « Le chargement est passé. ». `Panneau.jsx::concerne` prend tout chargement ; il doit suivre le sien.
3. **Rendre, refus effacé.** 1re camionnette refusée, 2e passée : « Le retour a été refusé » reste environ 0,1 s, puis « Le
   retour est passé. » reste seul. La ligne refusée est bien reproposée, mais la raison n'est plus à l'écran.
4. **Charger bloqué.** Relecture en échec, puis « Changer » vers un autre chantier : sa liste s'affiche, bouton éteint, sans
   « Réessayer » (`Charger.jsx` ne le montre que si `lu.erreur`). Fermer et rouvrir devrait suffire (non joué).

Le bandeau de Charger, regardé : « Le chargement est passé. », coche verte, juste avec un seul envoi. Refusé : la
phrase est juste, mais avec la même coche verte. Sortir et Rendre, bandeau laissé ouvert : « En attente d'envoi » reste à côté de
« La sortie est passée. » / « Le retour est passé. » (`Panneau.jsx` ne suit que Charger).

Non vérifié : serveur réel ; second geste voulu sur Charger et Rendre (leur liste est vide après passage).

---

# 5e passe, tête `988f36f773` : FIDÈLE

Vrai navigateur, vraie file, serveur simulé qui lit les clés. 1440 : capture identique à l'octet près. Tests Mouvements et
`commun` en copie temporaire : 65 sur 65.

| Point de la 4e passe | Verdict | Preuve jouée |
|---|---|---|
| 1 bandeau de Charger, refus faux | ok | 41 refusé, puis 44 gardé et passé : « Le chargement est passé. » ; plus d'erreur dans la page |
| 2 bandeau de Charger, passage faux | ok | 41 passé, 44 encore en attente : le bandeau de 44 reste « En attente d'envoi » |
| 3 Rendre, refus effacé | ok | 1re refusée, 2e passée : les deux phrases restent, à l'écran comme au bandeau, qui nomme chaque camionnette |
| 4 Charger bloqué | ok | relecture en échec sur 41, puis « Changer » : bouton de 44 actif |
| coche verte sur un refus | ok | triangle rouge, fond neutre |
| « En attente » à côté de « passée » | ok | Sortir et Rendre : le bandeau ne dit plus que « passée » / « passé » |

- **Bandeau d'un refus, regardé à 1440 et 1180**, Charger et Rendre : lisible, rien ne déborde. Sous un refus de Rendre, la
  camionnette refusée reste proposée (« Camionnette Karim · Usine Atlas Plast · 1 article »).
- **Second geste voulu** (la liste redemande la même chose) : Charger 2 comptés, Rendre 4 (2 par camionnette), clés neuves,
  après une réponse reçue comme après un envoi gardé puis passé.
- **Double comptage, rejoué** : gardé puis passé (Charger, Rendre, Sortir, Entrée), panneau fermé pendant un envoi lent (Charger,
  Rendre, Sortir), relecture en échec, refus puis renvoi (Charger, Sortir) : 1 clé par geste compté, aucun double.
- **Refus d'un envoi lent, panneau fermé puis rouvert** (Charger, Rendre) : dit avec sa raison, jamais « passé ».

Hors écran, toujours ouvert dans cette branche (lu) : `views/produit.py::rebuter` ne lit pas la clé (défaut 1 de la 2e lecture), et
« Entrée sans commande » exige `stock_mouvement` (`views/mouvement.py:60`), que l'écran ne regarde pas (défaut 5).

Facultatif : à deux camionnettes, le triangle est seul sur sa ligne, au-dessus des phrases ; bandeau quitté, les
deux phrases de Rendre ne nomment plus la camionnette.

Non vérifié : serveur réel ; annulation gardée (`MOTS.annuler`), non jouée.
