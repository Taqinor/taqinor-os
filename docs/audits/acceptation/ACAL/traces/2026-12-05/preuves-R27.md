# Preuves R27 — gestes manquants de lot19-i (et lot19-g pour ACAL565)

Relecteur neuf, pile de revue (front 5251, API 8041), compte anon_admin. D-ACAL-182 : seul relecteur autorisé à écrire les réglages. Aucune simulation lancée, aucun devis envoyé, aucun fichier produit modifié. Travail sur des copies de calepinage (496 pans, 497 électrique). Preuves : `C:/dev/taqinor-pile-revue/tmp/preuves/R27/` (chemins relatifs à ce dossier).

| id | verdict | clauses | preuves |
|---|---|---|---|
| ACAL572 | PROUVÉE | Valeur saisie sans source : refus nommant « Largeur de la bande de rive (m) » et sa référence ; lestage relu inchangé (`{}`). | 572_refus_sans_source.png, a572_495.out |
| ACAL495 | PROUVÉE | Cas « sans largeur » : refus « « Largeur de la bande » est obligatoire : aucune valeur par défaut n'est supposée. » ; zones_types relu inchangé (`{}`). | 495_refus_sans_largeur.png, a572_495.out |
| ACAL714 | PROUVÉE | Sans seuil : « Retrait proposé : aucun seuil réglé par votre société (Réglages › simulation) », aucun bouton, avec la carte d'accès solaire (copie à 45 panneaux). Seuil 0,6 saisi DEPUIS l'écran Réglages (« Réglages enregistrés. », relu : valeur 0,6, source société). Ensuite la carte dit « dont 4 sous le seuil de votre société (60 %) » et propose le retrait (bouton présent). | 714_1_sans_seuil.png, 714_2_saisie_reglages.png, 714_3_reglages_enregistre.png, 714_4_avec_seuil.png, a714.out |
| ACAL686 | PROUVÉE | Bandeau ENTIER lisible : planche exportée par le produit (« Télécharger le SVG ») rendue en entier ; trois lignes : « Calibres et sections non calculés : aucune norme électrique n'est choisie — choisissez-la dans « Norme électrique » des réglages … Côté alternatif non dessiné (disjoncteur AC, compteur de production, TGBT, compteur du réseau) : il dépend de la norme. » Les 4 organes + « Norme électrique » nommés. | 686_e_planche_svg_entiere.png, 686_planche.svg, a686e.out, 686_a_vue_initiale.png, a686b.out |
| ACAL562 | PARTIELLE | Vu à l'écran sur un pan fermé en pente : retraits de la table société (faîtage 0,2 / égout 0,4 / rive 0,3, saisis depuis Réglages) ; seul l'égout reçoit 0,4 (`retraitOrigine: societe`) et 3 arêtes « inconnue » n'en reçoivent aucun (toast « 3 arêtes de type inconnu : aucun retrait de la société posé »). Arêtes ensuite typées à l'écran (faîtage, rive, rive ; égout déduit) : layout servi = faîtage et 2 rives `manuel: true` SANS `retraitM`, égout 0,4 seul. Donc « 3 retraits (égout, rive, faîtage) » n'est pas obtenu : retyper une arête à la main ne pose pas le retrait de la société (candidat DÉFAUT, à trancher par le lot). Arête « saisie intacte » : non prouvée (re-typages égout↔rive tentés, layout relu inchangé, probablement avant l'enregistrement automatique : inconclusif). | 562_1_table_societe.png, 562_3_pan_ferme.png, 562_7_quatre_aretes_typees.png, 562_layout_aretes_typees.json, p562b.out, p562e.out |
| ACAL859 | PROUVÉE | Pays de la société renseigné (« ma ») ; gabarit déposé (fichier + pièce obligatoire « Plan de masse »). « Prêt à envoyer ? » (mode Guidé, Documents) : ligne « Pièces du dossier réglementaire — 1 pièce(s) à fournir », bouton « Régler dans Documents » ; la bulle « ? » nomme « Plan de masse » ; l'API sert `cause: "Plan de masse"`. | 859_pret_a_envoyer.png, 859_bulle_plan_de_masse.png, 859_pret.json, q859.out, g859.out |
| ACAL565 | PROUVÉE | Quatre paramètres saisis depuis Réglages › Lestage, chacun avec sa source (« Réglages de lestage enregistrés. », relus). Système catalogue lesté créé ; copie à toit plat (15 panneaux), Documents › Plan de lestage › Télécharger → PDF (14 643 octets). Texte lu : Centre 6 module(s) lest 0 kg ; Rive 5 module(s) lest additionnel 75 kg ; Coin 4 module(s) lest additionnel 120 kg ; total 195 kg ; 6+5+4 = 15 ; les quatre sources citées. | 565_1_reglages_saisie.png, 565_2_reglages_enregistre.png, 565_3_documents_bouton.png, 565_plan_lestage.pdf, 565_plan_lestage.txt, r565.out, t565.out |

## Autres observations
- ACAL565 : la mention du PDF se termine par « … fictive -- non calculées. » juste après la liste des sources : phrase peu claire (qu'est-ce qui n'est pas calculé ?). À relire.
- ACAL686 : l'aperçu dans le panneau latéral reste coupé à droite (déjà noté en R24) ; le bandeau entier n'est lisible que dans la planche exportée.
- Le panneau Documents ne montre « Prêt à envoyer ? » qu'en mode Guidé ; en Expert il est absent (le mode choisi est mémorisé d'une ouverture à l'autre).
- 562 : en rouvrant la copie, le bandeau « Brouillon d'un autre poste » oblige à « Effacer ce brouillon » avant de pouvoir sélectionner une arête.

## Limites
- Les captures 686_c (vue défilée) identiques entre elles ont été retirées ; toutes les captures conservées ont des md5 distincts.
- Il reste des processus chrome-headless-shell sur la machine : aucun ne porte R27 dans sa ligne de commande (autres sessions).

## Objets créés
Copies 496 et 497 (leads 1770, 1771). Système de fixation fictif, gabarit de dossier fictif : supprimés.

## Réglages écrits puis remis
Sauvegarde avant écriture : `SAUVEGARDE.json` (+ `CATALOGUE_AVANT.json`). Écrits : degagements (3 retraits), simulation.seuil_acces_retrait=0,6, norme_electrique vidée, imagerie.pays=ma, lestage (4 paramètres), catalogue (1 système), gabarit de dossier (1). Remis par `restore.mjs`, relus : toutes les sections identiques à la sauvegarde (`same` : true partout, `diff` vide), catalogue identique, gabarits vides (`RESTAURATION.out`).
