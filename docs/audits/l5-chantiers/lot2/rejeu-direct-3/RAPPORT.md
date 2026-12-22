# Chantiers L5, lot 2 : rejeu direct n° 3 (pile chl5, sha e247ec336, 22/12/2026)

Instrument : front http://127.0.0.1:5261, API http://127.0.0.1:8051. Navigateur Playwright, horloge figée au 21/12/2026 10:30 ; le serveur calcule au 22/12 réel (les artefacts d'horloge ne sont pas comptés). Détail pas à pas : `constats.txt` ; traces : `traces/` ; captures : `captures/` ; verdicts machine : `resultats.json`.

## Parcours

| Parcours | Profil | Verdict | Résumé |
|---|---|---|---|
| P1 | rev_directeur 1440 | PASS | Liste, filtres (Tous 13, En retard 2, Matériel manquant 1, Prêts à poser 1), recherche, fiches, Tout le détail (7 onglets), note 152 sur le 69 relue « par Directeur » une fois. 0 pageerror ; seuls 404 = sonde volontaire `chantiers/999999`. « Passer outre un gel » non jouable (aucun gel franchissable dans le semis). N3-RESTE vu ici aussi, compté en P3. |
| P2 | responsable, technicien (1440 et 390), commercial, admin ventes | PASS | 0 5xx, 0 pageerror. Seuls 4xx : 404 de périmètre (réception 75 pour le technicien, fiches 69/73 pour le commercial) dits en clair avec « Retour aux chantiers ». Aucun montant chez le technicien. Défaut S3 NEUF-3. |
| P3 | rev_responsable 1440 | FAIL | Kasbah : Replanifier part bien du 24/12, mais fiche, ligne de liste et carte Par étape disent « En retard de 3 jours » d'une pose prévue le 24/12 (N3-RESTE, S2). Plus NEUF-4, NEUF-5, NEUF-6 (S3). |
| P4 | rev_technicien 390 | FAIL | Check-list « par Hamza Chef », EPI coché puis décoché, n° de série saisi, 0 échec. FAIL : V2 persiste (prestation proposée dans « Il me manque »), N5 partiel (ACHT1443). |
| P5 | public 390 | PASS | Aucun prix, aucun identifiant, « Arrivée prévue lundi 21 décembre, entre 9 h et 10 h » ; faux jeton : page propre. |
| P6 | rev_responsable tablette 1180x820 | PASS | Réception 75 : réserve ajoutée, relue « Ouverte », levée par le dialogue, relue « Levée » après rechargement. |
| P7 | rev_responsable puis rev_directeur | PASS | Glisser Boulangerie Nour (79) Signé -> Installé : toast « … ne peut avancer ou reculer que d'une étape à la fois dans l'entonnoir ; elle reste dans la colonne Signé. », aucune requête d'écriture ; PATCH direct 409 « Passage de Signé à Installé refusé : un pas à la fois. » ; statut relu `signe`. Pas de « passer outre » : attendu (règle d'ordre, GEL-K10 point 2). Les deux profils. |

## Défauts des rejeux précédents

| Défaut | Verdict | Preuve |
|---|---|---|
| R1 (auteur dit deux fois) | CORRIGÉ | Fil : « par Directeur » une fois (p1c_note69.png) ; check-list « par Hamza Chef » (P4). Les anciennes lignes « par demo_admin@taqinor.local » sont un journal enregistré. |
| R5 (date d'Omar Tazi) | CORRIGÉ | 21/12 avec Hamza Chef sur la liste, Matériel et le Planning (P2 responsable). |
| V2 (prestation dans « Il me manque ») | PERSISTE | p9_manque_prestation.png : « Installation et mise en service » proposée et copiée dans la Désignation. |
| N2 (introuvable sans sortie) | CORRIGÉ | « Chantier introuvable … » + « Retour aux chantiers » (technicien 75, commercial 69/73). |
| N3 (dates de Kasbah) | PARTIEL | Dialogue Replanifier, en-tête et frise au 24/12 ; reste « En retard de 3 jours » (N3-RESTE). |
| N4 (colonne Équipe) | CORRIGÉ | Colonne « Équipe », « à choisir » sans équipe, plus de « un membre de l'équipe ». |
| N5 (Aujourd'hui technicien 390) | PARTIEL | Plus de recouvrement de texte ni de débordement horizontal, mais le bloc d'outils dépasse la carte de 7 px en haut et en bas. |
| R4-reste (Demandes d'achat) | CORRIGÉ | Technicien : aucune colonne de montant, 0 toast, 0 requête refusée ; commercial : « Accès refusé » sans requête refusée ; admin ventes : 0 échec. |
| Fil « Paiement reçu : 18 600 DH » | CORRIGÉ | Montant formaté dans le fil. |

## Tâches du lot 2

| Tâche | Verdict | Trace / raison |
|---|---|---|
| ACHT1410 | NON JOUABLE | `lead` null sur tous les devis du semis (API lecture) : `suivi_par` null est attendu ; aucun conseiller à montrer. |
| ACHT1413 | NON JOUABLE | Aucune photo sur la pile ; téléverser n'est pas une écriture permise. |
| ACHT1414 | PASS | « Au total : 99 sur 222 » (p4). |
| ACHT1416 | PASS | p4 ; dates des cases au 22/12 = horloge serveur. |
| ACHT1421 | PASS | Aucun champ prix dans la demande d'achat du technicien (p4). |
| ACHT1423 | PASS | Liste et fiche nomment la même équipe (p2). |
| ACHT1424 | PASS | Même manque sur Par étape et Matériel (Riad Fassi 4 sur 6, les autres complets) (p3). |
| ACHT1425 | PASS | Un seul chantier prêt, Youssef Bennani, sur la liste, Aujourd'hui et Matériel (« Complet »). Le bandeau de Matériel compte des jours : NEUF-4. |
| ACHT1430 | PASS | Planning : Omar Tazi sous « Hamza Chef », pas « Sans équipe » (p2, p3). |
| ACHT1431 | PASS | « Pose prévue le » 24/12/2026, « elle fait foi » (p9a). |
| ACHT1433 | NON JOUABLE | GED vide sur la pile. |
| ACHT1434 | FAIL (API) | `argent` du chantier 68 : prochaine échéance Acompte `montant_ttc` 96.00 pour DEV-DEMO-0003 accepté à 110 400 (p10). L'écran ne montre pas ce montant. |
| ACHT1440 | PASS | Par étape à 390 défile (1721 / 345), colonnes 210 à 284 px. |
| ACHT1441 | PASS | Légende « Glisser … » chez le responsable, absente chez le technicien. |
| ACHT1442 | PASS | Réception 390 : « Ajouter » dans la carte. |
| ACHT1443 | FAIL | Bloc d'outils y 60..130, carte d'en-tête y 67..123. |
| ACHT1444 | NON JOUABLE | « Terminer la journée » (retour au dépôt) n'est pas une écriture permise. |
| ACHT1445 | PASS | Aucun nom inversé sur liste, Ma journée, fiche 73. |
| ACHT1446 | PASS (limité) | Le technicien voit une seule carte LIV-202612-0006 sur 73 ; la présence d'une variante écartée n'est pas prouvée. |
| ACHT1447 | PASS | Admin ventes : aucun 403 SAV. |
| ACHT1448 | NON JOUABLE | Aucun bon de livraison signé ; signer est interdit. |
| ACHT1991 | PASS | `type` présent dans la réponse (p1b). |
| ACHT1992 | PASS | Le cockpit retient 72 et 71 (p1b). |

## Défauts, du plus grave au moins grave

Aucun S1.

**S2 N3-RESTE : Hôtel Al Kasbah, « En retard de 3 jours » pour une pose prévue le 24/12.**
- Écrans : fiche /chantiers?id=72 (en-tête), ligne de la liste, carte Par étape, Aujourd'hui « à régler ».
- Profils : rev_directeur et rev_responsable.
- Geste : ouvrir la fiche.
- Vu (p1_fiche72.png, p3_replanifier_dialog.png) : « En retard de 3 jours » sur la même ligne que « pose le jeudi 24 décembre ». L'API sert `date_pose_prevue` 2026-12-16 et `retard.jours` 3, avec `equipe_pose.date_debut` 2026-12-24.
- Attendu : une pose replanifiée au 24/12 n'est pas dite en retard, ou l'écran dit de quoi elle est en retard. Le responsable ne sait pas s'il doit replanifier.

**S2 V2 : « Il me manque du matériel » propose une prestation.**
- Profil : rev_technicien 390.
- Geste : Ma journée -> « Il me manque du matériel » -> choisir « Installation et mise en service ».
- Vu (p9_manque_prestation.png) : la Désignation est remplie et la demande est prête à envoyer. Fermé par Annuler, rien envoyé.
- Attendu : aucune prestation dans cette liste.

**S3 ACHT1443 / N5 : le bloc d'outils sort de la carte d'en-tête.**
- Écran : Aujourd'hui, technicien 390 (p2_technicien_390_aujourdhui.png).
- Vu : la recherche sort du bord haut de la carte et « Tout est à jour · 10:30 » chevauche le bord bas (7 px de chaque côté).

**S3 NEUF-3 : deux navigations empilées.**
- Écrans : Demandes d'achat et Parc, technicien et responsable (p2_technicien_demandes.png).
- Vu : la barre de l'ERP et le rail du module sont affichés ensemble ; « Aujourd'hui » et « Matériel » apparaissent deux fois. Les autres écrans du module n'ont que le rail.

**S3 NEUF-4 : le mot « prêt » se contredit d'un écran à l'autre.**
- Écran : Matériel, responsable (p3_materiel.png).
- Vu : le bandeau dit « 2 jours de pose, 0 prêt et 2 avec un manque ». Aujourd'hui dit « Prêts à poser 1 (Youssef Bennani) », et le même écran montre Bennani « Complet ». Le Planning montre des poses du 23 au 26.
- Le compteur compte des jours sans le dire.

**S3 NEUF-5 : Kasbah « jour à dater » sur Matériel.**
- Vu : la ligne est dans « Déjà sur le chantier » (p3_materiel.png).
- Attendu : la date que donnent la fiche, la liste et le Planning (jeudi 24 et vendredi 25).

**S3 NEUF-6 : la frise de Kasbah finit la pose un jour trop tôt.**
- Vu : la frise dit « Installé prévu 24 déc. » (p3_replanifier_dialog.png), alors que le Planning place « Jour 4 sur 4 » le vendredi 25 (p3_planning.png).

**S3 (observation) P7 : la colonne refusée s'allume comme une cible.**
- Vu : pendant le glisser, la colonne « Installé » s'allume comme une cible acceptée (p7_responsable_pendant.png). Le refus n'arrive qu'après le lâcher.

## À vérifier (non vu à l'écran)
- Dialogues Planifier et Replanifier : le choix « Technicien » contient « Youssef (demo_tech) » et « Youssef (demo_tech2) » dans le DOM. C'est un identifiant de connexion affiché à côté du nom ; la liste n'a pas été ouverte à l'écran.
- ACHT1434 : le texte du message « Demander l'acompte » du chantier 68. Il n'a pas été ouvert, car c'est un envoi vers l'extérieur.

## Non joué et pourquoi
- « Passer outre un gel » (P1) : aucun gel franchissable dans le semis (aucun chantier clôturé, gate d'acompte inactive).
- ACHT1410, 1413, 1433, 1444, 1448 : voir le tableau des tâches. La donnée est absente, ou le geste est interdit (téléverser, terminer la journée, signer).
- ACHT1446 : la présence d'une variante écartée sur 73 n'est pas prouvée.

## Écritures laissées sur l'instrument (pile chl5)
- Note 152 sur le chantier 69 : « Rejeu L2 direct n°3 : note de test du Directeur (à ignorer) ».
- Intervention 4 (Usine Atlas Plast) : case « Onduleur » cochée et numéro de série REVUE-L2C-OND-0004 sur l'onduleur.
- Chantier 75 : réserve « Rejeu L2 direct n°3 : réserve de test (à lever) », levée.
- EPI : coché puis décoché, remis comme avant.
- Lignes d'appareil « ce-navigateur » créées à chaque connexion.
