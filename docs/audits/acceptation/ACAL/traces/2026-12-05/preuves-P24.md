# Preuves P24 (relecteur, pile 2a28c75b2, anon_admin)

## Montage réel (écarts avec l'ordre de mission)
- Le « calepinage / lead 1742 » et le devis 564 (envoyé à 35, conception 48) N'EXISTENT PAS sur cette pile : lead 1742 = 404, calepinage 1742 = 404 ; devis 564 = brouillon d'un autre lead, sans calepinage. Aucun calepinage de la pile n'est lié à un devis ENVOYÉ.
- Montage de remplacement : devis 672 (envoyé, 2 options « Sans + Avec », option envoyée « avec », 8 panneaux 5,72 kWc, lead 1316). J'ai créé le calepinage 312 « Preuve-P24 devis envoye » sur ce lead (POST, titre Preuve-P24). `calepinage.devis` reste null (champ en lecture seule, PATCH refusé 400 « Champ en lecture seule »), mais `resultat/` et la conception voient le devis envoyé par le lead.
- Conséquence : conception courante = 8 = devis envoyé (option avec) : le cas « écart 48 / 35 » et le cas « sans à 35 » ne sont pas montables sans modifier un devis ou un lead d'autrui -> NON-JOUEES.

## Relevés (tâche par tâche, textes lus)
### Panneaux (312, devis envoyé 672)
- design-context `cible` : panneaux 8, kwc 5.72, option "avec", source "factures", version 1, refus null (lecture API, a3.json).
- Écran Panneaux (j1_panneaux.png) : « Couvrir la facture — Recommandé — 8 panneaux 5,72 kWc — Factures du lead ≈ 65 % de la consommation ».
- Toit créé 14x9 + « Le plus de panneaux » (j2_1_rempli.png) : « 30 panneaux 21,45 kWc » ; bandeau : « Production et économie calculées pour la conception du lead : 5,72 kWc — votre pose en compte 21,45 kWc. » Aucune mention « posés / au devis ».
### Résultats avant simulation (312, j1_resultats.png)
- Lu : « Production de la conception : 8 992 kWh par an. Le devis envoyé DEV-202612-0015 porte le même chiffre. » puis carte « Production pas encore calculée … [Lancer la simulation] ». API `resultat/` : `production_devis` = {reference DEV-202612-0015, statut envoye, 8992.11, origine etude_horaire}.
- Absent : la phrase « Production retenue par le devis : N kWh par an », le lien « Voir le devis », le libellé « Simuler la pose » (bouton = « Lancer la simulation »).
### Électrique (312, sans saisie)
- API `entree-electrique/` : module 715 W provenance "moteur", onduleur « Deye 5kW Monophasé » provenance "moteur", `devis_retenu` null.
- Après « Couvrir la facture » + enregistrement : 8 panneaux, `resultat/` : longueur de chaîne 8 (origine « fiche »), `ecarts_longueur` [], ratio 1,144, avertissements sans « contre » ni « 1,50 » (j4.json). Onduleur Deye 5kW hybride, provenance « moteur » (= onduleur de l'option avec du devis 672). Écran Électrique (j4_elec8.png) : aucune phrase « contre 16 », aucune alerte 1,50 ; la provenance (« moteur ») n'est pas écrite à l'écran (texte lu : seulement la liste des onduleurs).
- (Pose forcée à 30 panneaux, pour mémoire) alerte « ratio DC/AC de 4,29 au-dessus du seuil d'alerte 1,50 » : légitime (4,29), pas de « contre 16 ».
### Résultats après simulation (j6_res.png, j6.json)
- La simulation est partie TOUTE SEULE à l'enregistrement (calcule_le 03:08, durée 112 s) ; le bouton « Lancer la simulation » n'existait plus.
- Lu : « Production de la conception : 8 992 kWh par an. Le devis envoyé DEV-202612-0015 porte le même chiffre. » et grande carte « Production simulée de la pose 10 107 kWh ». Lien présent : référence du devis -> /ventes/devis?devis=672.
- Le chiffre du devis est nommé « conception », pas « devis » ; l'écart 8 992 / 10 107 n'est dit nulle part, alors que « porte le même chiffre » est lu juste au-dessus de 10 107.
### Sans devis / lead sans conception (API design-context, a8/a9)
- Lead d'essai 1587 « Preuve-P24 sans devis » (facture hiver 1200) + calepinage 318 : `cible` « Conception du lead en cours de calcul : elle s'affichera dans quelques secondes. » (calcul_en_cours true). Elle est restée ainsi plus de 4 minutes (j7 : l'écran Panneaux dit « calcul en cours … dans quelques secondes. Actualiser »), puis a donné 8 panneaux. Lenteur du moteur sur la pile, à noter, pas un verdict.
- Lead 1588 « Preuve-P24 vide » (aucune facture) + calepinage 319 : `panneaux` null, `refus` : « Conception du lead pas encore calculée par le moteur : elle se calcule dès qu'une entrée de la fiche (facture, ville, taille souhaitée…) est enregistrée. » = refus nommé, aucune taille inventée.
- Calepinage sans lead ni client : POST refusé 400 « Rattachez ce calepinage à un lead ou à un client » -> le cas « sans lead » n'existe pas sans client ; NON-JOUE.
### Consommation (312)
- Pas d'étape « Consommation » dans le rail (Toit, Panneaux, Électrique, Résultats, Documents) ; aucun écran de collage de relevé CSV trouvé (grep front : aucun libellé « relevé » de collage). `resultat/` `consommation` : courbe_origine « layout », profil mensuel 852,33 / 858,39 / 852,18 … kWh ; conception (devis 672 etude_horaire) : 852,3 kWh chaque mois -> mensuel conforme à ±0,7 % ; avertissement lu : « Courbe de base : les 24 valeurs horaires SAISIES dans l'atelier (méthode « facture »), modulées mois par mois par la répartition de la consommation de la conception du lead. »
### Matériel désigné à la main (calepinage 318, lead 1587 sans devis) — j9.json, j10.json, j11.json
- Avant : onduleur « Deye 5kW Monophasé » provenance « moteur », module 715 W « moteur », en-tête « 8 panneaux · 5,72 kWc · 1 onduleur 5 kW ».
- Choix de « Onduleur hybride Deye 10kW Monophasé » dans la liste : provenance devient « explicite » (pas « saisie ») ; tant qu'on n'enregistre pas, la conception reste version 2 (designations vides). Après « Enregistrer le calepinage » : cible version 3, raison « Recalculé le 05/12 à 3 h 25 : matériel désigné à l'atelier : Panneau Canadien Solar 715W / Onduleur hybride Deye 10kW Monophasé » ; conception.designations : « Onduleur désigné à la main « … » : il sert l'option avec batterie ; l'option sans batterie garde l'onduleur choisi par le moteur. » ; avertissements sans « 1,50 » ni « contre » ; ratio 0,572.
- Fiche du lead 1587 (j11 capture `j11_crm_leads_1587.png`) : notes « Conception recalculée : matériel désigné à l'atelier : … » et la même phrase « Onduleur désigné à la main … » ; carte « Avec batterie retenue … Taille 8 panneaux · 5,72 kWc ».
- Écran Résultats (318) : la phrase « Onduleur désigné à la main … » est affichée sous « Production de la conception : 8 992 kWh par an » ; aucun bouton « Relancer / Recalculer / Simuler » visible en mode Guidé ni Expert (liste des boutons lue) ; la simulation est partie seule à l'enregistrement (04:26).
- Résultats 318 : « Production simulée de la pose 10 160 kWh » alors que « Production de la conception : 8 992 kWh » (= fiche du lead : « Production 8 992 kWh/an »).

## Tableau des verdicts
| id | verdict | clauses vues / non vues | capture | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL1951 | NON-JOUEE | Vu : devis envoyé recommandé « avec » (8) -> cible 8 option « avec » (a3.json, j1_panneaux.png) ; sans devis -> cible issue des factures du lead (source « factures », 318). Non vu : recommandé sans (35) + toit rempli à 48 + « 48 posés, 35 au devis » (le cas n'existe pas sur la pile) ; option visée mémorisée au document (non lue). Toit rempli à 30 vs cible 8 : le bandeau dit « Production et économie calculées pour la conception du lead : 5,72 kWc — votre pose en compte 21,45 kWc », sans « au devis ». | j1_panneaux.png, j2_1_rempli.png | |
| ACAL2012 | NON-JOUEE | Vu : sans devis, cible = conception du lead (318 : 8, après calcul) ; lead sans conception : refus nommé (319) ; cible 8 avec devis envoyé à 8, aucun 35/16. Non vu : cible 48 avec « le devis envoyé dit 35 » (cas absent), calepinage sans lead (création refusée 400 sans lead ni client). | j7_pan.png, a8/a9 sorties | |
| ACAL1952 | PERIMEE | Provenance « devis » remplacée par « moteur » (ACAL2013) : lue « moteur » sur 312 (devis envoyé) et 318. Non vu : saisie Y avec « écart avec le devis » (la saisie écrirait sur le lead 1316 d'autrui ; 318 n'a pas de devis). | | |
| ACAL2013 | NON-JOUEE (3 clauses sur 4 vues) | Vu : module, onduleur, nombre (« 1 onduleur 5 kW ») « moteur » sans saisie ; désignation -> « explicite », moteur relancé à l'enregistrement avec la phrase « pourquoi », fiche du lead mise à jour, aucune alerte 1,50. Non attribuable : la longueur de chaîne vient de « fiche » (« longueur CALCULÉE sur les fiches »), pas lue comme venant de la conception. | j9_elec_apres.png, j10_apres_save.png | |
| ACAL1953 | NON-JOUEE | Vu : aucun « contre 16 » sur 312 (devis envoyé) et 318 (sans devis) ; chaîne 8, ecarts_longueur []. Non vu : chaînes 12/12 et 12/14 au devis (non montables sans toucher un devis). | j4_elec8.png | |
| ACAL2014 | NON-JOUEE | Vu : lead, aucune phrase « contre 16 », longueur de référence = « fiche »/« dossier » null. Non vu : dossier d'appel d'offres (16 et 60 kWc) : aucun dossier trouvé (module AO parqué). | j4_elec8.png | |
| ACAL2017 | NON-JOUEE | Cas 1742 (cible 35) absent. Analogue joué à 8 panneaux : cible 8, onduleur de l'option envoyée (Deye 5kW hybride), aucun « contre 16 », aucune alerte 1,50, mêmes valeurs sans devis (318). | j4_elec8.png | |
| ACAL1956 | DEFAUT | Clause 1 : écran sans simulation = « Production de la conception : 8 992 kWh par an. Le devis envoyé DEV-… porte le même chiffre. » + « Production pas encore calculée » + « Lancer la simulation » : pas la phrase « Production retenue par le devis : N kWh par an », pas de lien « Voir le devis » (seule la référence est cliquable, après simulation), geste nommé « Lancer la simulation ». Clause 2 : deux chiffres côte à côte nommés « conception » (8 992) et « simulation de la pose » (10 107), jamais « devis » ; « porte le même chiffre » est lu juste au-dessus de 10 107 sans dire l'écart de 12 %. Clause 3 sans devis : aucune mention de devis (318), état d'aujourd'hui. | j1_resultats.png, j6_res.png, j12_res0.png | Lead 1316 / calepinage 312, étape Résultats (avant puis après enregistrement). |
| ACAL2019 | NON-JOUEE | Aucun bouton « Relancer / Recalculer / Simuler » visible en Guidé ni en Expert après simulation (j13.json : listes vides) ; la simulation part seule à l'enregistrement. « Une seule exécution » : preuve de code, non jouable. Clause 2 : « Production de la conception 8 992 » = fiche du lead 8 992, mais le grand chiffre de Résultats est 10 160. | j13_exp.png, j12_res0.png | |
| ACAL2020 | NON-JOUEE | Vu : profil mensuel de 312 = 852,33 / 858,39 / 852,18… vs conception 852,3 kWh/mois (±0,7 %). Non vu : forme horaire (aucun écran), étape « Consommation » (absente du rail), collage d'un relevé CSV (aucun écran). | | |

## Autres observations (sans verdict)
- Le calepinage « de devis » 312 n'a pas `devis` lié (design-context `devis_lie` null) alors que Résultats cite le devis envoyé du lead : le rattachement se fait par le lead.
- Provenance du matériel non écrite à l'écran (Électrique) ; l'API dit « moteur » / « explicite » (le plan dit « saisie »).
- Le calcul de la conception d'un lead neuf est resté « en cours de calcul … dans quelques secondes » plus de 4 minutes (318) avec un bouton « Actualiser ».
- La désignation d'un onduleur ne relance la conception qu'après « Enregistrer le calepinage ».
- Résultats 318 : « Production simulée de la pose 10 160 kWh » contre « Production de la conception 8 992 kWh » et la fiche du lead : écart de 13 % sans explication à l'écran.
- Les 403 console sont la clé de carte factice (api.maptiler.com), sans rapport.

## Objets créés
- Calepinage 312 « Preuve-P24 devis envoye » sur le lead 1316 (lead d'autrui, devis envoyé 672 ; le devis n'a pas été modifié, la fiche du lead non plus).
- Lead 1587 « Preuve-P24 sans devis » + calepinage 318 ; lead 1588 « Preuve-P24 vide » + calepinage 319.
- Scripts et captures : C:/dev/taqinor-pile-revue/tmp/preuves/P24/.
