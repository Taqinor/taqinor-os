# ACAL865 — trace joueur (pile 2, cal 50, 1440x900, clair)

Clause jouée : la partie ÉCRAN du verdict composite (« Réussis dépliés, compte par étape : maquette v2 (D-ACAL-233). 44 px à l'écran »). Le texte/mutant n'est pas rejoué.
Spec : scripts/zze1-ACAL865.spec.js (p7d). État préparé : cal 50 (« T6-demo », 6 panneaux, Casablanca), mode guidé, étape Électrique.

## Clause 1 — panneau « Prêt à envoyer ? » en tête, un seul compte
- Geste : `/calepinage/50?mode=guide`, clic sur Électrique.
- ATTENDU : « en tête de EtapeElectrique, le panneau dit « n points à régler » … un seul compte à l'écran ».
- VU : en tête « Prêt à envoyer ? — 5 points à régler » ; un seul motif « n points à régler » dans le texte de la page (mesuré : 1 occurrence) ; la pastille du rail dit « 5 à régler » (même nombre). Lignes : Dossier électrique, Courant des panneaux…, Puissance des panneaux…, Chutes de tension (1 point), Terre et protections (1 point), chacune avec « ? » et « Régler ».
- Capture : captures/ACAL865-1-electrique.png. Avis : tenu.

## Clause 2 — réussis dépliés (maquette v2)
- ATTENDU : maquette v2 : « Contrôles · 4 bons » déplié sous le panneau.
- VU : « Contrôles · 4 bons sur 10 » est déplié (details open=true), lignes Matériel désigné, Tension grand froid, forte chaleur, orientation, compatibilité. Même disposition que la maquette (capture ACAL865-3-maquette.png, même taille). Écarts visibles : dans la maquette le panneau tient avec une seule ligne rouge/orange ; ici avec 5 points, les lignes pleines (textes longs « Puissance des panneaux… » coupés par le bas du panneau, il faut défiler pour atteindre Contrôles et « Voir les résultats ») — normal pour 5 points. Le bloc Onduleur est placé AVANT « Contrôles » comme la maquette. Pas de carte onduleur repliée comme la maquette (ici liste de 15 onduleurs en détail). Avis : tenu.

## Clause 3 — 44 px
- VU (mesures) : « Régler » 68×44 (5 fois), « ? » 44×44 (10 fois), « Voir » 60×44. Lien « Comparer avec 2 autres onduleurs » 203×32 et « Réglages avancés » 340×32 : sous 44 px (ce ne sont pas des lignes du panneau mais des boutons-liens de l'étape). Lignes du panneau : hauteur 52 à 212. Avis : tenu pour les lignes du panneau ; liens à 32 px notés.

## Clause 4 — « Régler » ouvre le champ (rappel du texte, hors ÉCRAN, vu au passage)
- Geste : clic sur le 1er « Régler » (Dossier électrique). VU : URL `?mode=guide&onglet=verdict-electrique` (pas de `champ=`), le panneau reste sur l'étape ; l'écran ne change pas visiblement (capture ACAL865-2-apres-regler.png). Le texte demande « ?onglet=<cible.onglet>&champ=<cible.champ> » : la cible de cette ligne n'a pas de champ. À vérifier avec une ligne qui a un champ (Pente, absente de cal 50).

## Défaut vu
- En bas à droite, la pastille « Fond non affiché… » chevauche le texte « Jeu de réglages — Réglages société… » (capture 1). Déjà connu (ACAL1801).
- Le titre du calepinage est « T6-demo mxp2j3vu2 » : ce n'est pas un nom client (donnée de démo).
