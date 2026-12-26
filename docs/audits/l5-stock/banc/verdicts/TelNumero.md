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
