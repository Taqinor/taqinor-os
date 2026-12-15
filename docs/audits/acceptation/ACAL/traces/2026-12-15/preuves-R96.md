# Preuves R96 — rejeu M2 (pose et enregistrement sur copie), pile 127.0.0.1:5251 / API 8041, code f7a50050b, compte anon_admin
Captures : dossier R96/ (à côté). Scripts : C:\dev\taqinor-pile-revue\tmp\preuves\R96. Je constate, je ne coche rien.
Objets (miens, leads « Preuve-R96 <tâche> ») : copies de 604 (60 panneaux, intacte) par `dupliquer/` : 680 (lead 1953, ACAL1330), 681 (1954, 1552), 682 (1955, 1532 / 1665), 683 (1956, 1641), 684 (1957, 1980). Aucun devis envoyé, ni catalogue ni réglages société touchés.
ÉCRITURE DIRECTE sur 680 SEULEMENT, par l'API (POST layout), pas par un geste d'écran : retrait de `moduleId` de la zone et `modules=[]` pour poser l'état « pan sans module résoluble ». Un état posé ainsi ne vaut pas le geste de l'utilisateur ; la clause « rouvrir, lire 60 » porte sur l'état, les gestes suivants (retirer, Enregistrer) sont faits à l'écran.

## ACAL1330 (calepinage 680) — a1330.json, b1330.json
Geste 1 : POST layout sans moduleId (1er essai 409 « modifié ailleurs », rejoué avec l'empreinte : 200). GET : `moduleId` nul, `modules` vide, 60 panneaux, hash f4fc17e7.
Geste 2 : ouvrir en Expert > Panneaux (R96_1330a_1_ouvert_expert.png) : « 60 panneaux · 42,90 kWc », « 60 posés / 60 cible ». Rechargement (R96_1330a_2_recharge.png) : 60 panneaux relus. Écritures réseau à l'ouverture et au rechargement : AUCUNE (hors reporting/vitals) ; `modifie_le` et hash inchangés (16:23:54). VU.
Geste 3 : Guidé > Panneaux > « Retirer un panneau » (R96_1330b_2_apres_retrait.png : « 59 panneaux · 42,19 kWc », « Modifications non enregistrées ») ; Enregistrer ; GET : n = 59 (layout_nb_panneaux 59, 59 positions gardées sur 60, 0 nouvelle). Rechargement Expert (R96_1330b_4_recharge.png) : 59 relus. Aucune écriture après le rechargement (journal : seulement le POST layout / roof-image / DELETE brouillon de l'Enregistrer).
Constat : à l'enregistrement le serveur a REPOSÉ le moduleId (« produit-1165 », `modules` = 1 entrée) : le document enregistré a un module résolvable, 59 conservés tels quels. Le cas « re-pavage » est exclu pour ce geste (59 positions identiques à celles de 60, 0 nouvelle).
Clause non jouée : journal réseau à l'ouverture d'un document dont le moduleId reste nul APRÈS enregistrement : impossible, l'enregistrement le résout.
### DÉFAUT POSSIBLE (note du coordinateur) : cible « 60 » avant, « 6 (Factures du lead) · 54 de plus » après rechargement
- Avant (R96_1330a_1_ouvert_expert.png, bandeau « Calcul de la conception du lead en cours ») : « 60 posés / 60 cible ». Après rechargement (R96_1330a_2_recharge.png, l'en-tête s'allonge de « 1 onduleur 5 kW ») : « 60 posés / 6 cible (Factures du lead) · 54 de plus que la cible ». Même constat sur b1330.json d : « 59 posés / 6 cible (Factures du lead) · 53 de plus que la cible — il reste de la place sur le toit, laissée libre ».
- Réponse du serveur : GET calepinages/680/design-context/ = 200, `devis` nul, pose 59 (kwc 42,185) ; la carte Guidé dit « Couvrir la facture : 6 panneaux 4,29 kWc, ≈ 77 % de la consommation » (R96_1330b_2_apres_retrait.png), « Le plus de panneaux 72 ». La cible 6 vient donc de la facture du lead, pas de la pose.
- Lecture : « 60 cible » = valeur provisoire pendant le calcul de la conception ; « 6 cible » = la facture du lead, et le texte dit « 54 de plus que la cible » pour une pose de 60 panneaux voulue. Deux valeurs différentes pour le même document selon le moment de lecture ; la seconde fait paraître une pose de 60 comme un excès de 54. DÉFAUT POSSIBLE, à trancher par le fondateur (non conclu).

## ACAL1552 (calepinage 681, copie de 604, 60 panneaux) — j1552.json
Geste : Expert > Panneaux > « Remplir automatiquement » > (attendre) > « Appliquer ce plan » > Enregistrer > recharger > Enregistrer sans geste. Aucune écriture directe en base.
Vu : le plan proposé est « Optimum prouvé (42) », méthode dp_exact_1cm (R96_1552_1_plan_propose.png) ; JAMAIS 60. Appliqué : « Plan du moteur appliqué — 42 modules reposés », en-tête « 42 panneaux · 30,03 kWc » (R96_1552_2_applique.png) : le calepinage passe de 60 à 42, 18 panneaux perdus. Après Enregistrer : GET 42, hash 827f34f9 (R96_1552_3_enregistre.png). La pose de départ de 60 est donc remplacée par un plan à 42 que le moteur dit « prouvé » ; la note dit ensuite « 42 posés / 6 cible (Factures du lead) — pose tenue telle quelle ».
Rechargement : 42 relus, 0 écriture au rechargement (journal : seulement POST calculer, PUT brouillon, POST layout, roof-image, DELETE brouillon de l'Appliquer/Enregistrer ; rien après « --- rechargement ») (R96_1552_4_recharge.png).
Enregistrer sans geste : le bouton « Enregistrer le calepinage » n'existe pas (n = 0) quand rien n'est modifié ; Ctrl+S sans effet. `modifie_le` 16:33:27,24 et hash identiques avant/après (m2 = m3). Capture R96_1552_5_sans_geste.png.
Verdict constaté : les « mêmes 60 relus » ne sont pas atteints : ce que « Remplir » pose est 42 (pas 60), et les 42 sont relus sans écriture. Cas « Remplir (60) » : NON JOUÉ, le moteur ne propose pas 60 sur ce toit (même constat que R85).

## ACAL1665 (copie 682, lead 1955) - « Le plus de panneaux », enregistrer, recharger

Geste : Guidé > étape Panneaux > carte « Le plus de panneaux » ; Enregistrer ; rechargement ; relecture Expert puis Guidé.
Vu : après le clic, 72 panneaux · 51,48 kWc, « Modifications non enregistrées », bandeau « 12 panneaux posés ne sont raccordés à aucune chaîne : la production ne compte que les 60 panneaux raccordés » (R96_1665_1_choix_guide.png). Enregistrer : GET layout n = 72, hash c523c36e, modifie_le 16:42:37. Rechargement Expert : 72 panneaux · 51,48 kWc, « Enregistré à 17:42 » (R96_1665_2_expert_recharge.png). Rechargement Guidé : la carte « Le plus de panneaux » est sélectionnée, texte « 72 panneaux 51,48 kWc » ; carte « Couvrir la facture 6 panneaux 4,29 kWc ≈ 77 % » (R96_1665_3_guide_recharge.png).
Mesure : après rechargement n = 72, hash et modifie_le identiques, aucune écriture réseau après le rechargement ; aucune erreur console.
Clause : la carte doit dire « N posés — le plus possible » : CE LIBELLÉ N'A PAS ÉTÉ VU, ni dans le texte relu (regex « le plus possible / cible / 400 » vide) ni sur les 3 captures. La carte affiche « 72 panneaux 51,48 kWc » sans mention « le plus possible ». Pas de « 400 cible » non plus (le piège cible n'apparaît pas ici). À vérifier : le libellé est peut-être rendu dans une autre zone (note sous l'étape Panneaux, Expert) non ouverte.
Note : les 12 panneaux en plus ne sont pas raccordés (bandeau), état « Électrique : 4 à régler ».

## ACAL1641 (copie 683, lead 1956) - module retiré de la chaîne 1, survol « · non raccordé » : NON JOUÉ

Geste tenté : Électrique > « Modifier une chaîne » (barre du bas de la carte) puis clic sur un module de la chaîne 1 (402,402) ; Expert > Panneaux > « Déplacer les panneaux », balayage souris x 460-670, y 500-650 pas de 14 px.
Vu : le clic « Modifier une chaîne » ne change aucun libellé visible (R96_1641_4_mode_modifier.png) ; le clic sur le module ne change rien à l'écran (R96_1641_5_clic_module.png, « Enregistré à 17:22 » inchangé, aucun bouton « Enregistrer ») ; seule requête d'écriture : POST evaluer-electrique (évaluation serveur, pas un enregistrement). Aucun module retiré de la chaîne 1, donc l'état « non raccordé » n'a pas été produit par le geste. L'écran « Affectation des chaînes » (cal234) ne propose que de réaffecter à une autre chaîne, aucun « retirer de la chaîne » trouvé. Balayage Expert : aucune infobulle lisible dans le DOM (0 sur ~165 positions ; panneaux 3D hors DOM) (R96_1641_1_deplacer.png).
Clause non jouée : « survoler CE module : il doit dire · non raccordé ». Non vue. Pas d'écriture directe en base faite pour cette clause. À vérifier par un geste de retrait réel que je n'ai pas trouvé.
Note vue : la route GET affectation-chaines/ que j'avais devinée renvoie 404 (URL devinée, sans conséquence produit).

## ACAL1980 (copie 684, lead 1957) - module retiré de la réponse modules-disponibles

Geste : route Playwright sur `**/modules-disponibles/**` qui retire `produit-1165` (module du pan) de la réponse réelle (2 appels interceptés) et met `module_de_depart` à null ; ouverture du calepinage, puis étapes Panneaux et Électrique. Aucune écriture (net vide, rien enregistré).
Vu : dès l'ouverture, bandeau « À régler : Zone 1 : le module « Panneau Canadien Solar 715W » ne figure plus dans le catalogue de la société — rechargez le catalogue, ou choisissez un module de la liste. [Choisir un module] [En savoir plus] » (R96_1980_1_toit.png). À l'étape Électrique le même bandeau reste affiché en haut ET la même phrase est en bas de carte (R96_1980_3_electrique.png) ; le panneau de droite « Prêt à envoyer ? 4 points à régler » ne reprend pas cette cause mais l'onduleur « ne convient pas pour 60 panneaux ». Étape Panneaux : R96_1980_2_panneaux.png.
Mesure : 0 erreur console hors imagerie, 0 écriture.
Clause : module retiré dit à l'étape Électrique : vu (bandeau + phrase carte). Réserve : le texte est celui du catalogue de la société (« ne figure plus dans le catalogue »), pas « retiré du pan ».

## ACAL1532 - alerte d'ombre (seuil 95 % / ombre -72 %) : NON JOUÉ
Raison : la copie de 604 n'a aucun obstacle (cheminée) ni seuil réglé ; poser un obstacle puis un seuil demande de modifier le calepinage et un réglage, non fait faute de temps. Aucune observation ; « alerte absente après rechargement » reste à jouer.

## ACAL1735 - pente confirmée après coupe en 2 pans : NON JOUÉ
Raison : demande un toit neuf (lead + tracé + coupe en 2 pans) non joué dans ce passage. Aucune observation.
