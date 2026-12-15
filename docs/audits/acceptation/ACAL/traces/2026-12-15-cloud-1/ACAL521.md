# ACAL521 - releve de l'horizon au telephone, capteurs simules

Avis du joueur : POSTE pour la partie WebKit/iPhone (Safari absent ici, geste ci-dessous) ; pas de verdict final. Partie Chromium emulee : cas "permission refusee" OK, cas "douze visees" NON ABOUTI (voir ci-dessous).

Geste a faire au poste : vrai iPhone (Safari), calepinage -> mode Expert -> onglet Horizon -> "Relever au telephone" -> "Demarrer les capteurs" -> AUTORISER l'orientation, preciser 10, 12 fois "Enregistrer cette visee" (cap 0 a 330), "Enregistrer le profil", recharger : 12 points relus. Puis refuser l'orientation : le message "saisissez l'azimut et la hauteur a la main" doit apparaitre et "Ajouter le point" rester utilisable.

Ce que j'ai joue (scripts/zze1-ACAL521.spec.js = la spec du depot avec Pixel 5 Chromium 390x664 a la place d'iPhone 13/WebKit, captures ajoutees) :
- Cas refuse : PASSE (message "saisissez l'azimut et la hauteur a la main" visible, point manuel 45/8 ajoute, scrollWidth <= innerWidth). Capture ACAL521-3-permission-refusee (vue) : le panneau est defile sous le message, "Ajouter le point" et "Releve au telephone" visibles.
- Cas douze visees : 3 essais, 3 echecs, causes differentes. Essai 3 (capture ACAL521-1-douze-visees, vue) : "Visee 12 sur 8 minimum", "Precision 10" OK, mais "Enregistrer le profil" reste grise avec "Conception illisible : rien n'est enregistre." et un toast "Erreur serveur. Reessayez ou contactez le support..." (toasts empiles en haut). Les essais 1-2 : liste des leads sans option / "Catalogue des modules indisponible". A VERIFIER : en meme temps la base Postgres de la pile est saturee ("too many clients") ; l'erreur serveur est tres probablement liee, non prouvee comme defaut produit.
- Bandeau "Carte indisponible : la cle MapTiler n'est pas configuree" : propre a ce reseau ferme, hors sujet.
ATTENDU (texte) : douze visees -> profil enregistre avec releve {telephone, 10}, source saisie ; refus -> saisie manuelle. VU : refus conforme ; enregistrement non verifie ecran.
Non joue : WebKit, vraie boussole, relecture API du profil et rechargement.

## Reprise (joueur, pile 1, base désaturée) - 2026-12-15

Avis du joueur (pas un verdict) : « douze visées » **tenu en Chromium émulé** (Pixel 5 390x664) ; **POSTE** pour le vrai iPhone/Safari et la vraie boussole ; une assertion de la spec de dépôt (pastille « Caler le fond ») échoue ici pour une raison de réseau fermé.
Geste (`scripts/zze1-ACAL521.spec.js`, puis variante `scripts/zze1-ACAL521b.spec.js`) : capteurs simulés accordés, « Relever au téléphone », « Démarrer les capteurs », précision 10, 12 visées (caps 0 à 330 par 30), « Enregistrer le profil ».
VU (captures `ACAL521-1-douze-visees.png`, `ACAL521-2-profil-enregistre.png`, vue) : « Visée 12 sur 8 minimum », 12 points listés, pas de défilement horizontal ; clic « Enregistrer le profil » : message « Profil d'horizon enregistré — la simulation affichée est périmée… » (plus de « Conception illisible », plus de « Erreur serveur » : le premier échec venait bien de la base saturée) ; boutons >= 44 px, champs >= 44 px ; la variante (`zze1-ACAL521b`) rejoue aussi la relecture du layout par l'API et passe (2 passed : douze visées + permission refusée).
Échec résiduel (spec du dépôt, 1 sur 4) : `#rp9-fond-chip` « Caler le fond » absent (count 0) car il n'y a pas de fond de carte (« Carte indisponible », réseau fermé) ; l'assertion ACAL1815 de non-recouvrement de la barre du bas n'a donc pas pu être mesurée ici : à rejouer là où la carte charge (POSTE).
Écart de forme : sur cette capture, la bannière « Carte indisponible » occupe 1/4 de l'écran de 664 px de haut et le panneau d'horizon n'en garde qu'une bande (message d'enregistrement coupé en bas) ; propre au réseau fermé.
