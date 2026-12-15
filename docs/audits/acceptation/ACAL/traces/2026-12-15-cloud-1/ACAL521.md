# ACAL521 - releve de l'horizon au telephone, capteurs simules

Avis du joueur : POSTE pour la partie WebKit/iPhone (Safari absent ici, geste ci-dessous) ; pas de verdict final. Partie Chromium emulee : cas "permission refusee" OK, cas "douze visees" NON ABOUTI (voir ci-dessous).

Geste a faire au poste : vrai iPhone (Safari), calepinage -> mode Expert -> onglet Horizon -> "Relever au telephone" -> "Demarrer les capteurs" -> AUTORISER l'orientation, preciser 10, 12 fois "Enregistrer cette visee" (cap 0 a 330), "Enregistrer le profil", recharger : 12 points relus. Puis refuser l'orientation : le message "saisissez l'azimut et la hauteur a la main" doit apparaitre et "Ajouter le point" rester utilisable.

Ce que j'ai joue (scripts/zze1-ACAL521.spec.js = la spec du depot avec Pixel 5 Chromium 390x664 a la place d'iPhone 13/WebKit, captures ajoutees) :
- Cas refuse : PASSE (message "saisissez l'azimut et la hauteur a la main" visible, point manuel 45/8 ajoute, scrollWidth <= innerWidth). Capture ACAL521-3-permission-refusee (vue) : le panneau est defile sous le message, "Ajouter le point" et "Releve au telephone" visibles.
- Cas douze visees : 3 essais, 3 echecs, causes differentes. Essai 3 (capture ACAL521-1-douze-visees, vue) : "Visee 12 sur 8 minimum", "Precision 10" OK, mais "Enregistrer le profil" reste grise avec "Conception illisible : rien n'est enregistre." et un toast "Erreur serveur. Reessayez ou contactez le support..." (toasts empiles en haut). Les essais 1-2 : liste des leads sans option / "Catalogue des modules indisponible". A VERIFIER : en meme temps la base Postgres de la pile est saturee ("too many clients") ; l'erreur serveur est tres probablement liee, non prouvee comme defaut produit.
- Bandeau "Carte indisponible : la cle MapTiler n'est pas configuree" : propre a ce reseau ferme, hors sujet.
ATTENDU (texte) : douze visees -> profil enregistre avec releve {telephone, 10}, source saisie ; refus -> saisie manuelle. VU : refus conforme ; enregistrement non verifie ecran.
Non joue : WebKit, vraie boussole, relecture API du profil et rechargement.
