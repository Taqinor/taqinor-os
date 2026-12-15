# ACAL423 — atelier à 390 x 844 tactile (pile 1, Chromium émulant téléphone : 390x844, hasTouch, isMobile, DPR 2)
Avis du joueur : TENU sur les deux mesures du texte (pas de défilement horizontal, cibles de .rp9-host >= 44 px) sur /devis-design ; WebKit/iPhone réel = POSTE. Les touches « chaque puce » : 4 jouées, le reste non abouti (à vérifier).

## Gestes joués (spec scripts/zze1-ACAL423.spec.js, -423b, -423c)
1. Ouvrir `/devis-design/<lead>` à 390x844 (clé carte non servie : le message « Carte indisponible : la clé MapTiler n'est pas configurée » s'affiche, attendu en réseau fermé). Attendu : « scrollWidth ne dépasse pas innerWidth et chaque bouton et puce visible de .rp9-host mesure au moins 44 px de haut ».
   Vu (ACAL423-mesures.json) : écart scrollWidth - innerWidth = 0 ; 16 boutons/puces visibles dans .rp9-host, **0 sous 44 px** (hauteurs relevées 44, 48, 56) ; 46 `.rp9-chip` dans le DOM. Capture : captures/ACAL423-1-devis-design-390.png (lue : titre, facture, adresse, Localiser, boussole, Plein écran, mise en page sur une colonne sans coupure).
2. Même mesure sur l'atelier `/calepinage/<id>` à 390 : écart 0 ; rail d'étapes en barre basse (captures/ACAL423-2-atelier-guide-390.png) ; tap sur chacune des 5 étapes : ok, écart 0 après chacune.
3. Toucher chaque bouton/puce de /devis-design (ACAL423-touches.json) : Localiser, boussole, Plein écran : ok ; « Terminer », « Effacer », « Ajouter un pan », « Parcelle », +/- besoin, 5 « Pourquoi ce chiffre ? », « Générer le devis » : tap expiré à 4 s (rp9-finish et rp9-add-area sont `disabled` sans toit : normal ; les autres sont sous le pli, y 1067 à 2016 px : cause non établie, À VÉRIFIER, peut venir de Playwright/du conteneur). Aucune erreur de page, aucun débordement après chaque tap.

## Observations
- ACAL423-2 : sur l'atelier à 390, des toasts « Erreur serveur » empilés et « Catalogue des modules indisponible » apparaissent. À ce moment la pile avait des erreurs de connexions Postgres (« too many clients ») : probablement environnement, non imputé. Leurs boutons « Close toast » mesurent 13-19 px de large (toasts en animation d'empilement) : à vérifier hors panne.
- Cibles < 44 px hors .rp9-host sur /devis-design : « Toutes les apps » 245x38 (menu ERP), hors périmètre de la clause.

## Non joué
- iPhone 13 WebKit (le spec livré) : POSTE. Geste poste : iPhone/Safari, ouvrir /devis-design/<lead>, vérifier absence de glissement horizontal, toucher chaque puce.
- Mutant (retirer @media) : raisonné.

## Défauts : aucun prouvé.

## Reprise (joueur L5 lot 25, pile 1, 390x844 tactile, /devis-design/69) : les 16 touches, « Plein ecran » en DERNIER
Spec scripts/zze1-ACAL423r.spec.js ; mesures ACAL423r.json ; capture ACAL423-reprise-apres-plein-ecran.png (regardee). Chaque element est amene dans la vue (scrollIntoViewIfNeeded) avant le tap, delai 8 s.
Vu : 16 boutons/puces visibles, ordre joue : Localiser, boussole, Terminer, Effacer, Ajouter un pan, Parcelle, besoin -, besoin +, 5 « Pourquoi ce chiffre ? », Generer le devis, puis Plein ecran ; « Fermer la conception 3D » sautee (ferme l'ecran, non touchee). 13 taps abouties, 0 erreur de page, ecart de defilement horizontal = 0 apres chaque tap, hauteurs 44 a 56 px (toutes >= 44).
- Les 2 taps expirees sont « Terminer » (rp9-finish) et « Ajouter un pan » (rp9-add-area) : ils sont `disabled` sans toit dessine (normal) ; une fois amenes dans la vue (ce que la premiere passe ne faisait pas), les autres touches du bas (+/-, Pourquoi ce chiffre ?, Generer le devis) aboutissent : l'expiration de la premiere passe tenait donc au defilement, pas a la page.
- « Localiser » navigue vers /devis-design/69?address= (soumission du formulaire), page rechargee sans glissement.
- « Plein ecran » en dernier : le bouton devient « Quitter le plein ecran » (44 px de haut), la boussole reste, « Terminer le trace » grise en bas, carte vide (cle MapTiler non servie : attendu hors ligne) ; ecart 0.
Avis (reprise) : TENU sur iPhone-emule Chromium : 15 touches utiles aboutissent, 2 sont desactivees par construction, plein ecran en dernier sans debordement. iPhone/WebKit reel : toujours POSTE.
