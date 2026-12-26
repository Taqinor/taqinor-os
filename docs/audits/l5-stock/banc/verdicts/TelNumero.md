# TelNumero (téléphone) : PROCHE

Relecture neuve du commit `923e363355`. Capture reprise avec `capturer.mjs` (port 5311) : aucun débordement, aucune erreur console. Planche et réel mesurés avec Playwright. Aucun fichier du produit modifié.

## Écarts à la planche (lane)
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Titre « Numéro de série » | y 19 | y 14 | descendre de 5 px (`90-numero-telephone-l5.css`, `.st-numtel .st-tete`) |
| Ligne d'envoi | y 41 | y 36 | descendre de 5 px |
| Carte nuit, article et numéro | `rgb(199 204 227)` | blanc | `.st-numtel__heros p` : `--st-nuit-texte` vaut blanc ; écrire `rgb(199 204 227)` |
| Bord du bouton blanc | alpha .16 | alpha .10 | .16 |

## Écarts dus au serveur (non comptés)
- « Prendre celui-ci pour Villa Idrissi » devient « Charger pour Villa Idrissi » ; les deux lignes « Le numéro 0412 redevient libre. / La pose de mardi 29 ne change pas. » manquent. `reserver` et `sortir` (`serie_entrepot.py`) sont réservés aux responsables.
- Nom court non servi (`nom_court` absent de `apps/stock`) : « Onduleur réseau Huawei 6 kW » au lieu de « Onduleur Huawei 6 kW ».
- « par Omar » : classé serveur, mais `recu_par_username` est servi par `/stock/receptions-fournisseur/`, déjà lu par l'écran. Cette part revient à la lane.

## Défauts
1. **Le magasinier ne verra pas l'écran du banc.** Le banc répond 200 à Omar sur `/sav/equipements/` et `/sav/warranty-claims/` ; le serveur exige `equipement_voir` et un code du module SAV, absents des droits que le banc lui donne. Rendu avec 403 : « Réclamation : aucune » disparaît (honnête), mais un appareil **posé s'affiche « Sorti »**, sans chantier, comme si le parc avait été lu. Le dire (« posé ou sorti : parc non lisible »), ou ouvrir la lecture au magasinier.
2. **Bilan absent du backend de cette branche** (`GET /stock/gestes/bilan/`). Rendu avec 404 : « un chantier attend un autre numéro », « Charger pour un chantier ». Honnête, mais sans nom.
3. **Dates sans année.** `numero/donnees.js::dateLongue` : reçu le 2024-11-12 et posé le 2024-11-25 donnent « mardi 12 novembre » et « lundi 25 novembre ». Rien d'autre à l'écran ne corrige.
4. **Compte plafonné** : « 50 numéros contiennent « HW6K ». » pour 68, sans dire que la liste est coupée (`chercherNumero` ne lit pas `count`).
5. **Appareil remplacé ou hors service dit « Posé »**, et « aucune réclamation » quand l'appareil est hors de portée : même code, voir `Numero.md` (2 et 3 ; rendus au bureau).
6. **Encart d'attente** : `attente()` prend le premier numéro promis de la liste. Deux chantiers en attente : le choix est arbitraire (lu, non rendu).

## Vérifié sans défaut
360 x 740 avec un article de 95 signes et un chantier de 39 : rien de superposé ni de rogné, mais le texte touche les bords haut et bas de la carte nuit (prévoir 12 px de marge verticale). Aucun prix à l'écran.

## Non couvert
Backend non exécuté (droits lus dans le code). Aucun rôle Magasinier trouvé dans `permissions_registre.py` : ses droits sont ceux du banc. Scanner non essayé.

## Relecture 2 (œil neuf, correctif 5706ce4773) : FIDÈLE
Aucun écart de la lane à 390 x 844. Restent deux écarts dus au serveur. Backend non exécuté, gardes lues.

### Qui regarde : Youssef. Banc corrigé
- `A2-ecrans-produits.md` : « TelNumero (téléphone, pour Youssef au dépôt ; le même écran sert sur le toit) ». Le retour de la planche va à l'accueil du technicien.
- `/sav/equipements/` demande `equipement_voir` ; `/sav/warranty-claims/` demande un code du module SAV. `TECHNICIEN_PERMISSIONS` porte `equipement_voir`, `sav_voir` et `sav_gerer`.
- `ecrans/TelNumero.mjs` sert donc `youssef` avec ces droits ; le 403 forcé est retiré. **« Réclamation : aucune » redevient juste** pour le 0413 (parc lu, appareil en stock), à la place de la planche.
- Limite : le serveur filtre le parc à la portée du technicien. Un appareil posé hors de sa portée donne « Sorti », sans ligne de réclamation (rendu).

### Défauts du verdict 1, rejoués à 360 x 740
| Défaut | Verdict | Rendu |
|---|---|---|
| 1. Parc refusé | ok | « Posé ou sorti », « Votre compte ne voit pas le parc installé. » En 500 : « Le parc installé ne répond pas. » |
| 2. Bilan absent du backend de la branche | non rejoué pour le 0413 | Le 0410 avec bilan en 404 reste juste : « Villa Tazi », sans la ville |
| 3. Année | ok | « mardi 12 novembre 2024 », « lundi 25 novembre 2024 » |
| 4. `count` | ok | « 68 numéros contiennent » ; 260 : « Au moins 260 », « Liste coupée : 200 numéros montrés. » |
| 5. Remplacé, hors service, rebut | ok | « Remplacé », « Hors service », « Au rebut » ; vie : « Posé, puis remplacé » |
| 6. Deux chantiers en attente | ok | La pose la plus ancienne passe d'abord (Villa Tazi, 25/11, avant Villa Idrissi, 29/12) |

### 360 px
Page à 360, rien de rogné ni de débordant, y compris avec un article de 95 signes et un chantier de 39. Boutons : 48 et 56 de haut, champ et « Scanner » 52. Avec les noms longs, le bouton doré passe sous les onglets et se lit en défilant.

### Écarts dus au serveur (non comptés)
- « Charger pour Villa Idrissi » au lieu de « Prendre celui-ci pour Villa Idrissi » : l'échange de deux numéros n'est pas construit.
- « Le numéro 0412 redevient libre. / La pose de mardi 29 ne change pas. » absentes, même cause.

### Défaut restant (hors de la planche dessinée)
**Le technicien ne peut pas signaler un problème depuis le toit.** Appareil posé (0410), compte Youssef : le bouton doré est « Ouvrir la fiche article ». Le plan demande « Signaler un problème » dans cet état. `numero/actions.js::useSignalement` n'ouvre le geste qu'aux rôles `responsable` et `admin`, alors que le serveur (`IsResponsableOrAdmin`, module `sav`) accepte un porteur de `sav_gerer`. Correction : ajouter `useHasPermission('sav_gerer')`. L'état est classé « à dessiner plus tard » dans le plan.

### Non couvert
Scanner, tiroir « Ce n'est pas le bon appareil », accès du magasinier.

## Relecture 3 (tête 824f7d3f58) : FIDÈLE
Planche recapturée : aucun écart de la lane à 390 x 844, mêmes deux écarts dus au serveur, rien de faux.
- **Signalement par le technicien : ok, pas une impasse** (gardes lues, serveur non exécuté). `sav/views.py::WarrantyClaimViewSet.get_permissions` garde la création par `IsResponsableOrAdmin`. Le module de la vue est `sav`. `TECHNICIEN_PERMISSIONS` y porte deux codes d'écriture, `sav_gerer` et `sav_repondre_client_externe` : la garde passe. `perform_create` ne vérifie que la société.
- Les six codes testés par `numero/actions.js::useEcritGarantie` sont exactement les codes d'écriture du module `sav` au registre (comparés par script).
- Rendu à 360 px, compte Youssef, 0410 posé : « Signaler un problème ». L'appui envoie `POST /sav/warranty-claims/` avec l'appareil et la date, puis l'écran dit « Enregistré » (réponse du banc).
- Aucun test serveur ne crée une réclamation avec le rôle Technicien : à ajouter.
- Remplacé et au rebut : « Remplacé » et « Au rebut », avec « Signaler un problème » encore proposé (facultatif : le retirer pour un appareil au rebut).
