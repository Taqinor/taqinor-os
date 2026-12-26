# Réception (ordinateur, 1440x900), deuxième relecture

Branche `lane/l5stk-reception`, 78d35f68d3. Serveur comparé : `origin/claude/l5-stock-lot2`, 900adfe583, **par lecture seulement** (Django n'est pas installé ici).
Les essais ont été joués dans un vrai navigateur, contre un simulateur écrit pour cette relecture d'après le code du lot 2. Les totaux de stock cités sont ceux du simulateur.
Les chemins partent de `frontend/src/features/stock/`.

## Verdict : PROCHE. Trois défauts bloquants dans le fonctionnement.

L'image est très près de la planche (2,62 % de pixels différents). Les quatre bloquants de la première relecture ne se reproduisent plus tels quels, mais la correction du brouillon en a ouvert un autre (A).

## Défauts bloquants

**A. Un brouillon gardé ne peut plus être corrigé.** `ecrans/reception/useReception.js::garder`, l.145 et 153.
L'écran crée le nouveau brouillon avant d'annuler l'ancien. Le serveur (`ReceptionFournisseurSerializer.create`) retire du reste dû ce que l'ancien brouillon contient déjà, donc il refuse.
Reproduire : commande de 72, garder 70, rouvrir, mettre 71, Garder. Réponse 409 « dépasse le reste dû (2, réceptions en brouillon déduites) ». À la réouverture : 70.
Même refus si l'on change seulement « À décider » en « Un remplacement », alors que le PATCH du lot 2 accepte ce changement.
Valider directement fonctionne toujours.

**B. Ce qui est réglé par un avoir ou un remboursement reste « à recevoir ».** `ecrans/reception/modele.js::resteDe`, l.11.
Le reste est calculé « commandé moins reçu ». Le serveur sert `quantite_restante`, qui retire aussi ce qu'on n'attend plus ; aucun fichier de l'écran ne le lit.
Reproduire : 72 commandés, 70 entrés, 2 en avoir. La liste annonce 2 panneaux, l'écran dit « 2 panneaux encore attendus », « Tout est arrivé » en remplit 2 et les envoie. Le serveur répond 2 en trop et ouvre un point à vérifier.

**C. « Reçu » annonce un nombre qui n'est pas entré.** `useReception.js::recevoir`, l.118 ; affiché par `ecrans/reception/Communs.jsx::Resultat`, l.49.
Le nombre vient des anciens chiffres de l'écran, pas de `trop_recu[].entre` rendu par le serveur.
Reproduire : ouvrir la commande, une autre personne entre 70, valider 72. L'écran dit « Reçu : 72 panneaux. … 70 en trop, non ajouté au stock ». Il en est entré 2.

## Défauts non bloquants

- **D. Refus perdu.** Quitter l'écran pendant « Envoi… », puis réponse 409 : la liste dit « Tout est envoyé », la saisie a disparu et le refus n'est écrit nulle part. `commun/fileEnvois.js::envoyerUn`.
- **E. « Reste à recevoir » contredit la page.** Avec « Un avoir » ou « Un remboursement », la colonne affiche 2 et la même page dit 0 en route. `ecrans/Reception.jsx`, l.38.
- **F. Plus d'abîmés que commandé.** 80 abîmés sur 72 : « 0 en bon état + 80 à remplacer = 80 commandés ». On en a commandé 72. `modele.js::phraseLigne`, l.82.
- **G. Photos.** Un échec après avoir quitté l'écran n'est jamais dit. Après « Annuler », le message « La réception est enregistrée. Réessayer les photos » reste. La photo d'un article remis à 0 abîmé disparaît sans un mot.
- **H. Brouillon périmé.** Il est bien annoncé (« Ne le validez pas »), mais il bloque « Garder en brouillon » (409) et cet écran n'offre aucun moyen de l'annuler avant validation.
- **I. Clé réutilisée.** Garder 70, puis 71, puis 70 : l'écran rejoue le premier brouillon, déjà annulé, puis annule le dernier. Il n'en reste aucun, et l'écran dit « Brouillon gardé ». `useReception.js::ecrireUneFois`, l.87. Caché par A aujourd'hui ; il apparaîtra quand A sera corrigé.
- **J. Réception gardée hors ligne.** Quand elle part, l'écran dit seulement qu'elle est partie : rien sur le trop reçu.
- **K. Photos rattachées par produit** (`ecrans/reception/photos.js`, l.4-12). Deux lignes du même produit peuvent échanger leurs photos. Lu, non joué.
- **L. Compteur « Abîmé »** coupé à partir de 4 chiffres (1200 se lit « 12 »). Le champ accepte -1 et 12,7.

## Premiers défauts rejoués

| Premier défaut | Résultat |
|---|---|
| Brouillon compté deux fois à la validation | corrigé : `brouillon` part dans le même envoi |
| Résultat qui reste sur la commande suivante | corrigé |
| Réception gardée perdue à la suivante | corrigé : 2 clés, les deux entrent |
| Champs absents du serveur | corrigé avec le lot 2, pas avec le lot 1 |
| Garder détruit l'ancien brouillon | partiel, et régression A |
| Brouillon annulé quand la validation est refusée | corrigé |
| Tout abîmé | corrigé : quantité 0 avec abîmés, rien en stock |
| Accord des étiquettes, titres serrés à 1180, couleurs | corrigé |

## Écran et serveur, champ par champ (lot 2, lu)

| Champ | Constat |
|---|---|
| `numero_bon`, `brouillon`, `numeros_serie`, `abimes{quantite, suite, attente, numeros_serie, note}` | acceptés, mêmes noms, mêmes choix |
| `quantite: 0` | acceptée seulement avec des abîmés ; l'écran n'envoie pas les lignes vides |
| Création d'un brouillon alors qu'un autre existe | **refusée** si le total dépasse le reste (A) |
| PATCH des lignes d'un brouillon | accepté si seuls les abîmés changent ; l'écran ne s'en sert pas |
| Photos `photo`, `genre`, `abime` | acceptées ; refusées sur une réception annulée |
| Filtre `statut=envoye` | servi |
| `quantite_restante` | servi, **ignoré par l'écran** (B) |
| `photos_bon`, `abimes[].photos` | servis, ignorés par l'écran |
| `statut_vu` à l'annulation | non vérifié sur le lot 2 |

Avec le lot 1 seul, `numero_bon`, `brouillon` et `abimes` seraient ignorés en silence et `quantite: 0` refusée. **L'écran ne doit pas partir avant le lot 2.**

## Écarts avec la planche

- « Autre chose est arrivé » absent. Le plan le demande (A2, l.218) et le serveur n'a pas de route pour cela. Écart au plan, à trancher par le fondateur.
- Vignettes de photos d'un brouillon absentes. Le lot 2 les sert : à afficher.
- « sur son téléphone » absent : acceptable, le serveur ne connaît pas l'appareil.
- « Livraisons » au lieu d'« Achats » pour le magasinier : acceptable, la page Achats ne lui est pas ouverte.
- Lien « Lots, dates » retiré : acceptable seulement si un brouillon périmé peut s'annuler (H).

## Essais réussis

Réponse perdue : 2 envois, même clé, une seule entrée. Perdue puis écran rouvert : 3 envois, même clé, 30 entrés. Double appui : 1 envoi. Changement de commande : rien ne passe de l'une à l'autre. 80 comptés sur 72 : 72 entrés, 8 en trop, dit. Photos en échec : « Réessayer » reprend les mêmes clés, 3 photos, aucun double.
1180x820 : rien ne déborde, Valider visible (260x56). La colonne de droite défile et le bloc « à réclamer » est coupé par le bas.
`Reception.test.jsx` : 12 sur 12. Aucun de ces tests ne porte sur les photos.

## Non couvert

Serveur réel, vrai appareil photo, mesure au pixel de chaque position et couleur.

## OPTIONNEL

« 1 pompe abîmé » (accord). Texte « (facultatif) » coupé à 1180. Commentaire de `useReception.js`, l.133, dépassé par le lot 2.

# Relecture 3 (c1e7c0a31f)

**Verdict : PROCHE.** Un seul défaut empêche FIDÈLE : le nombre d'abîmés à 3 chiffres est coupé. Essais au navigateur, contre un simulateur du lot 2 (pas le serveur réel).

| Point | Verdict | Preuve |
|---|---|---|
| B. Avoir et remboursement encore attendus | ok | reste 0, en route 72 → 0 ; 40 reçus + 2 en avoir : « Tout est arrivé » met 30 et envoie 30 |
| C. Reçu réel après un croisement | ok | « Reçu : 2 panneaux … 70 en trop » ; 80 envoyés : « 72 … 8 en trop » |
| E. Reste 0 | ok | la colonne affiche 0 |
| F. Sommes | ok | 80 sur 72 : « = 80 comptés » ; 70 + 5 : « = 75 comptés » |
| G. Photos non envoyées | ok | avis affiché après avoir quitté l'écran ; reprise avec les mêmes clés, 3 photos, aucun double |
| H. Brouillon périmé | ok | « Annuler le brouillon REC-90 » marche, la saisie 30 reste ; refus 409 affiché |
| J. Réception gardée partie | ok | « 72 panneaux en stock … 8 en trop » ; la bonne réception, même s'il en existe une identique (rejoué au téléphone seulement, même code) |
| K. Deux lignes du même produit | ok | chaque photo va au bon abîmé |
| L. Nombres longs | partiel | 4 et 5 chiffres tiennent. **3 chiffres sont coupés dans « Abîmé »** : 188 se lit « 18 », à 1180 et 1440 (36 px pour 30). Cause : `reception/Communs.jsx::Stepper`, l.12, seuil « plus de 3 » au lieu de « plus de 2 » |
| L. Saisies fausses | ok | −1, 1.5, 12.7, abc : « Un nombre entier seulement », rien de faux n'est envoyé |
| A, I et la coupure entre annuler et créer | non rejoué | chemin remplacé par le PATCH du lot 2 |
| D | non rejoué | autre lane |

Planche recapturée : vignettes affichées, mêmes nombres, mêmes textes. Restent « Autre chose est arrivé » (route à venir), « Livraisons » et « sur son téléphone », admis.

1180x820 : « Valider » sur deux lignes ne gêne pas (rien de coupé, bouton visible). « à réclamer » gêne un peu, sans bloquer : la colonne défile, mais seul le haut de la première ligne se voit. Même coupe à 1280x800.

`Reception.test.jsx` : 22 sur 22. E, F, K et L n'ont pas de test.

OPTIONNEL : « Valider » reste actif quand un nombre est refusé (70 et « 1.5 » abîmés : envoie 70 sans abîmé ; l'écran et le bouton le disent). « Gardez-les sur le téléphone » s'affiche aussi au bureau.

## Relecture 4 (5643b18b19, contrat 367ed5950d)

Simulateur mis à la forme de `contract_samples/reception_abimes.json`. Les 400 et 409 sont ceux du code du lot 2 (`corps_achats.py`, `autres_reception.py`, `brouillon_reception.py`) ; aucun essai sur un vrai serveur.

**Planche : FIDÈLE.** Ligne des numéros à la même place que la planche (écart nul), « Autre chose est arrivé » 3 px plus bas. 1180x820 : rien ne déborde.

| Point | Verdict | Preuve |
|---|---|---|
| 70, 71, 70 | ok | 1 POST puis 2 PATCH, même id, à 70 ; quatrième appui identique : rien n'est écrit |
| Collègue, au PATCH | ok | 409 affiché (qui, quand), rien d'écrasé, « Relire » |
| Collègue, à « Valider » | non-fait | `useReception.js::recevoir` envoie `brouillon` sans `modifiee_le_lu` : les 50 du collègue sont remplacés par 70 sans un mot. Le 409, s'il arrive, est bien affiché |
| Deux « Garder » hors ligne, sans brouillon | non-fait | 30 puis 31 : deux POST, deux brouillons. « Valider » part sans `brouillon` : les deux restent ouverts après la réception et peuvent être reçus en plus |
| Hors ligne sur un brouillon : 71 puis 72 | non-fait | 71 passe, 72 est refusé en 409 (même `modifiee_le_lu`). L'écran dit encore « gardé sur cet appareil » ; rouvert : 71, aucun refus affiché |
| Réponse perdue au PATCH | partiel | même nombre : rejoué, ok. Autre nombre (69) : 409 contre soi-même, il faut « Relire » et retaper |
| Article non commandé seul | non-fait | `receptions: []` ou `lignes: []` : 400. L'écran propose pourtant « Valider : rien en stock » et affiche « Receptions : Assurez-vous que ce champ a au moins 1 élément. » |
| Avec le reste, numéros de série, retiré | ok | rouvert intact (`autres[].nom` lu), retiré : `autres: []`, 3 numéros pour 2 refusés |
| Article déjà commandé choisi dans la recherche | non-fait | dit « Pas sur la commande », puis 400 du serveur : toute la validation est bloquée jusqu'à « Retirer » |
| « Garder » / « Rendre », double appui | ok | vrai double clic et double toucher : un POST, « Noté » |
| Décision hors ligne ou réponse perdue | ok | une seule décision au retour |
| Nombre refusé | ok | « Valider » et « Garder » éteints, message |
| Nombre refusé puis « Relire » | non-fait | le champ montre encore « 1.5 », le bouton actif dit « Valider : 50 panneaux » (`commun/Pieces.jsx::Compteur`) |
| 188 abîmés | ok | 40 px pour 40 |

`Reception.test.jsx` et `Reception.relecture3.test.jsx` : 29 sur 29.

À dire : « Garder » fait entrer l'article en stock (`trop_recu.py::_entrer`) et ses numéros de série ne sont pas enregistrés ; l'écran dit seulement « Noté : à garder. ».

## Relecture 5 (b3930ec6fc, contrat 3100c7d2d2)

Vrai navigateur, serveur simulé d'après le code du lot 2. Bureau et téléphone, sauf mention contraire.

**Planche : FIDÈLE**, inchangée.

| Point | Verdict | Preuve |
|---|---|---|
| 1. Deux « Garder » hors ligne | ok | 30 puis 31 : un POST, un brouillon à 31, annulé à la validation |
| 2. Collègue, à « Valider » | ok | `modifiee_le_lu` envoyé, 409 affiché, 50 gardé, « Relire » puis valider : ok |
| 3. Hors ligne 71 puis 72 | ok | un PATCH à 72 au retour ; rouvert : 72 |
| 4. Article non commandé seul | ok | « Valider » et « Garder » éteints, phrase claire |
| 5. Article déjà commandé | ok | « Déjà sur la commande », non touchable |
| 6. « 1.5 » puis « Relire » | ok | champ à 50, bouton à 50 |
| 7. Réponse perdue, autre nombre | ok | relu puis PATCH à 69 ; création perdue puis 69 : un seul brouillon |
| Garder hors ligne, fermer, rouvrir | ok | un seul brouillon, article en plus et numéros compris ; troisième ouverture : rien de plus |
| Garder puis valider hors ligne | ok | une réception de 71, brouillon d'avant annulé, rien sur l'appareil |
| Valider hors ligne après un PATCH à réponse perdue | partiel | rien n'entre en double, mais sept gestes : refus « modifiée par Omar » (lui-même), « Réessayer » échoue toujours, « Abandonner » et confirmer, « Valider » de nouveau refusé, « Relire » remplace 69 par 71, retaper 69, « Valider ». Cause : après « Abandonner », `useReception.js` ne relit pas la commande |
| Valider hors ligne après une création à réponse perdue | partiel | la réception passe, le brouillon reste ouvert ; l'écran dit « Ne le validez pas » et propose « Annuler le brouillon » |
| Brouillon créé ailleurs | ok | refus avec REC-077 ; « Relire » le reprend à 40, puis garder et valider sur lui : ok. Les nombres tapés sont à refaire, le bouton le dit |
| Déconnexion | ok | essayée au bureau avec le vrai `logoutUser` : la saisie gardée est effacée |
| Aucun prix dans le navigateur | ok | essayé au téléphone, prix ajoutés à toutes les réponses du stock : aucun dans localStorage, sessionStorage ni IndexedDB, après garder et après valider hors ligne |
| Phrase après « Garder » (article non commandé) | non-fait | « Ses numéros de série ne sont pas encore enregistrés au stock. » s'affiche aussi pour un crochet, qui n'en a pas (`AutreChose.jsx::DECIDE`) |

Tests ciblés : 44 sur 44.
