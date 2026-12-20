ecran: TelIntervention (« Sur le toit », écran central du téléphone)
maquette: docs/audits/l5-chantiers/maquettes/TelIntervention.dc.html (+ captures/TelIntervention.png)
taille: 390 × 844, tactile mobile (hasTouch, isMobile), fuseau Africa/Casablanca
profil: technicien (hamza.idrissi) — URL /ma-journee/sur-le-toit/31 (et atteint depuis « Continuer le chantier »)
sha: e159a4d18e (branche integ-l5ch ; rien de rendu n'a changé depuis b168d8f032)
verdict: PROCHE
instrument: réponses SIMULÉES de capturer.mjs (ma_tournee_journee + intervention 31), PAS de serveur réel ; 0 erreur console.
  NB outil : INTERVENTION_31 porte statut « en_cours », valeur qui n'existe pas pour une intervention (a_preparer…validee) ;
  d'où « en_cours » brut et statut vide dans l'ancien tiroir (rel-T-04-scanner.png) — artefact, non compté.
preuves: preuve/TelIntervention-paire-technicien.png, rel-T-01-ouverture.png (= reel), rel-T-02-en-bas.png, rel-T-04-scanner.png,
  rel-T-05-vignette.png, rel-T-06-micro.png, rel-T-07-etape4.png, rel-G3-continuer.png ; mesures : scratchpad/rev/j3.json

La structure du contenu suit la maquette (bandeau, 5 traits « 3 sur 5 aujourd'hui », temps faits, temps en cours déplié avec
photos / check-list / séries, temps à venir 4-5, bas fixe « Tout est gardé… » + micro + doré). Les écarts :

| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| 1 | cadre | plein écran : bandeau 64 px, journée de 64 à 740, bas fixe 740-844 ; les 5 temps tiennent sans défiler | barre d'application (52 px, titre « Sur le t… » tronqué) + barre du bas à 5 entrées (55 px) ; bas fixe remonté à ~690-790 ; temps 4 et 5 hors écran (main 1071 px pour 738 visibles) ; liseré sombre autour du contenu (outline du `main` focalisé) | FORME | S2 |
| 2 | « Scanner » (geste) | scanner sur place | quitte l'écran : /ma-journee + ancien tiroir onglet « N° série » (champ fichier natif, « Ajouter le relevé » doré) ; fermer le tiroir ramène à Ma journée, pas au toit | FORME | S2 |
| 3 | micro (« Note vocale », geste) | dicter sur place | quitte l'écran : /ma-journee + ancien tiroir onglet Mémos, « Enregistrer un mémo » | FORME | S2 |
| 4 | sous les temps 4-5 | rien | bouton EN TROP « Tout le détail » (pleine largeur) | FORME | S3 |
| 5 | temps 4 « Fin de journée » | « à venir » sur une ligne | « à / venir » coupé sur deux lignes ; description sur 2 lignes | FORME | S3 |
| 6 | temps fait « Arrivée » | « Arrivée », une ligne de description | « Arrivée sur le chantier », description sur 2 lignes (bloc plus haut) | FORME | S3 |
| 7 | bas fixe | « Tout est gardé sur le téléphone, même sans réseau. » (1 ligne, icône) | « … même sans réseau (sauf les notes vocales). » sur 2 lignes, sans icône | FORME | S4 |
| 8 | vignettes photo | photos réelles ; 6e case « Vue d'ensemble » à faire ; « 1 à envoyer » | 6 cases, la 6e est « Étiquettes suivante » ; pas de compteur « à envoyer » ; vignettes grises | DONNÉE (simulation : 5 faites sur 6) | S4 |
| 9 | check-list | « les deux suivants » + 2 grandes cases à cocher | « 11 / 11 » seul (tout est fait) | DONNÉE | S4 |
| 10 | séries / bandeau | « 96 / 216 panneaux » ; « Pose · jour 2 sur 4 » ; « 3 à envoyer » | « 148 / à renseigner » + « 52 aujourd'hui » ; « Pose » ; « Tout est envoyé » | DONNÉE (total et jour n sur m non servis) ; « / à renseigner » se lit mal | S3 |

Mesures DOM : bouton doré visible 1 (« Prendre la photo suivante », 56 px) ; dans le contenu aucune cible < 48 px (retour 48,
vignettes, Scanner, micro 56) ; plus petit texte du contenu ≥ 13 px, mais barre du bas 9,92 px, « FR » 11,2, « CHANTIERS » 11,5 ;
aucune clé brute, aucun identifiant, aucun montant / DH / MAD / prix / marge ; pas de débordement (390 = 390).

Les gestes :
1. « Prendre la photo suivante » → ouvre l'appareil (input image/*, capture=environment), on reste sur l'écran. Bon.
2. « Scanner » → sort vers l'ancien tiroir (n°2). Toucher la vignette faite « Fixations » → rien ne se passe (ni aperçu ni reprise).
3. Flèche « Retour à Ma journée » → /ma-journee. Toucher le temps 4 « Fin de journée » → rien (aucun accès à Fin de journée depuis ici).
Atteint par « Continuer le chantier » : même écran, mais sous-titre « Intervention » au lieu de « Pose » et « Arrivée déclarée,
sans position 07:12 » (charge utile de Ma journée sans type affiché ni GPS) — à vérifier sur serveur réel.

Ce qui empêcherait FIDÈLE :
- le chrome d'application qui retire ~110 px à l'écran central et repousse les temps 4-5 hors écran (n°1) ;
- Scanner et micro qui éjectent le technicien du toit vers l'ancien tiroir (n°2, n°3) ; bouton « Tout le détail » en trop (n°4).
