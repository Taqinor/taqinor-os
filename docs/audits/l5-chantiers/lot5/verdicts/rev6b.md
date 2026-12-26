# Relecture rev6b — L5 Chantiers, lot 5 (pile chl5, commit e133d9e9fe)

Données : toutes créées par moi (client 2685 « ZR Client A — test », produits 22810/22811, devis 2329 à 2332, tous acceptés au bureau par « Accepter »). Captures : `cap/`.

## Conclusion
19 points vérifiés : 17 CORRIGÉ (D1, D3 à D10, APOD30, 31, 33, 41, 60, 73, 80, ACHT1922), 1 CORRIGÉ EN PARTIE (D2), 1 NON JOUABLE (APOD25). Aucune régression vue.
Défauts : R6B-1 (moyen, « Facturer… » annonce une tranche qu'on ne peut pas facturer), R6B-2 et R6B-3 (mineurs, Journal).

## D3 — CORRIGÉ
Devis DEV-202612-0001 créé, passé « envoyé », accepté par « Accepter » (nom laissé vide). Le menu du Directeur garde « Éditer » (`b6-05-menu-A.png`), l'éditeur ne dit nulle part « signé électroniquement ». Prix 1 200 → 1 100 : « Passer outre en tant que directeur ? », motif, 20 600 enregistré ; second changement → 20 100 (`b7-02`, `b7-04`). Chaque geste a sa ligne dans l'historique du devis. À noter : le motif tapé n'est pas repris dans la ligne de l'historique du devis (voir journal plus bas).

## D1 — CORRIGÉ
« Enregistrer les modifications » sans rien changer : « Aucune modification à enregistrer : le devis reste tel quel. » (`b7-05`), aucune date, aucune ligne d'historique, PDF sans mention (`A1-1p.pdf`). Après un vrai changement : PDF « Modifié le 26/12/2026 après acceptation » (`A2-1p.pdf`, `A3-1p-p1.png`).

## APOD31 — CORRIGÉ (rejoué sur DEV-202612-0001)
Premier changement : daté + une version acceptée gardée ; deuxième changement : la date avance, la même version gardée (pas de seconde copie) ; enregistrement sans changement : rien ne bouge.

## APOD25 — NON JOUABLE
Module apporteurs éteint sur la pile (liste des apporteurs : 404).

## APOD30 — CORRIGÉ (DEV-202612-0002)
Bon de commande, 5 panneaux livrés sur 10. Prix changé à l'écran avec passe-outre : « livré 5, reliquat 5 » conservés. Ligne livrée retirée (remplacement ou suppression, avec passe-outre) : 409 « a déjà été livré au moins en partie : cette ligne ne peut pas être retirée du devis. »

## D5 — CORRIGÉ
À l'écran, quantité 10 → 3 alors que 5 sont livrés : refus « 5 déjà livré(s), vous en demandez 3. Gardez au moins 5 dans le devis… » (`b7-10`). Devis inchangé, reliquat 5. Quantité 5 (= livré) acceptée, reliquat 0. Jamais de négatif.

## D4 — CORRIGÉ
Facture FAC-202612-0027 (600 facturés, 1 200 payés), Émettre → Confirmer → Passer outre, motif « ZR motif emission » : réponse 200, plus d'erreur ; la ligne passe de « Brouillon » à « Payée » sans recharger (`b8-03-apres-emission.png` ; « Payée » et non « Émise » car elle est entièrement réglée). Journal : « Passe-outre du directeur : Émission de la facture FAC-202612-0027 sous son payé — Le trop-perçu de 600,00 MAD sera crédité en avance … — motif : ZR motif emission ». Deux autres gestes avec motif : « Remettre en brouillon » et « Supprimer la facture » : réussis, motif au journal (`b8-06`, `b8-10`, `b8-11`).

## APOD73 — CORRIGÉ (côté Directeur)
Le refus annonce « Le trop-perçu de 600,00 MAD sera crédité en avance au client… » (`b8-02`). Émise avec motif : payée 600/600, avance de 600 au relevé ; remise en brouillon puis réémise : toujours une seule avance ; supprimée : l'avance disparaît, relevé à 0. Refus chez le Responsable : non jouable (403 « exige le droit d'encaissement », pas de bouton « Émettre » pour lui).

## D6 — CORRIGÉ
Actions → « Remettre en brouillon » : aucun menu resté ouvert au-dessus de la confirmation (`b8-05-B-dlg0.png`, mesuré à 0).

## APOD33 — CORRIGÉ (DEV-202612-0003, FAC-202612-0029 d'acompte émise, 6 480)
Échéancier 30/60/10 changé au clavier en 40/50/10, « Enregistrer les modifications », passe-outre avec motif : refus « La tranche « Acompte » est déjà facturée : elle ne peut plus être modifiée. » (`c3-06`). Échéancier et facture inchangés.

## R6B-1 — défaut nouveau, moyen (rejoué deux fois)
rev_directeur, Ventes > Devis, DEV-202612-0003, acompte émis : « Facturer… » annonce « Prochaine tranche : Livraison du matériel — 9 120,00 MAD », mais Acompte et Solde sont éteints et seule « Totalité » est offerte (« Facture du reste à facturer : 9 120,00 MAD »). « Créer la facture » est refusé : « Cette vente est déjà facturée par FAC-202612-0029 : une facture complète ne peut plus être créée (corrigez par un avoir). » (`c2-05`, `c3-03`). Attendu : la tranche annoncée est proposée et acceptée ; un bouton offert n'est jamais refusé. Le conseil « corrigez par un avoir » est faux ici.

## APOD60 — CORRIGÉ (DEV-202612-0003)
Deux factures émises (6 480 et 9 120 ; la seconde créée par un appel direct, l'écran ne le permettant pas, voir R6B-1). Prix baissé à 10 600 à l'écran, passe-outre avec motif. Panneau : « Facturé au-delà du prix convenu de 5 000 DH TTC : faites un avoir de correction sur la facture FAC-202612-0030. » (`c4-03`). La phrase disparaît après l'avoir (`c4-06`).

## APOD41 — CORRIGÉ (DEV-202612-0003)
« Confirmer l'avoir » : AVO-202612-0001 de 5 000 émis sur FAC-202612-0030, facturé 10 600 = prix convenu. Second appel : 409 « Aucun avoir de révision n'attend de confirmation sur cette vente. »

## D2 — CORRIGÉ EN PARTIE
Corrigé : montant « 5 000 DH TTC » ; la facture nommée (FAC-202612-0030) est bien celle qui reçoit l'avoir ; même statut « Émise » dans la ligne et dans le panneau.
Reste : la boîte dit seulement « Confirmer l'avoir de révision du devis DEV-202612-0003 ? Un avoir sera émis sur la facture de ce devis. » : ni la facture (il y en a deux) ni le montant (`c4-04`). Aucun message de réussite après « Confirmer ».

## D7 — CORRIGÉ (DEV-202612-0004, chantier CHT-202612-0054, contrat CTR-202612-0054)
Contrat émis à l'écran. Passe-outre sur le devis : « Actes émis qui repassent en brouillon si le prix ou l'échéancier change (leur lien client ne vaudra plus) : Contrat d'installation. » (`c5-04`). C'est ce qui arrive ensuite.
Phrase encore inexacte pour une vente que personne n'a signée : « la signature du client reste celle du contenu signé » (mineur).

## APOD80 — CORRIGÉ (même vente)
Enregistrer sans rien changer : contrat toujours émis, version 1, signable. Prix 21 600 → 20 600 : contrat en brouillon version 2, non signable, non envoyable ; carte « La version 1 avait été émise ; elle ne vaut plus : ce document est redevenu un brouillon. » (`c5-06`).

## D8 — CORRIGÉ (mes notes sur le chantier CHT-202612-0054)
Deux notes tapées à l'écran par rev_directeur (« Noter »). rev_technicien2 lit « Le montant est de [montant réservé au bureau] » et « Montant [montant réservé au bureau] à voir samedi » : au téléphone (`f1-tech-01`), sur ordinateur (texte lu à l'écran, `e1-o.json`) et dans la réponse servie.

## ACHT1922 — CORRIGÉ, un reste à trancher
Masqués au Technicien (fil du chantier, volet de l'intervention `e1-03`, texte du ticket SAV) : « Montant 1 250 », « Montant : 1 250 », « Laisser 300 au gardien », « Payer 300 au gardien », « retenue, après discussion avec le client, de 900 », « Karim : retenue de 900 appliqués », « 900 dirhams pour le grutier », « Goulotte à payer 450 DH ».
Restent lisibles, comme il faut : « Coffret DH 63 à refixer », « Passer samedi à 14 h, sonner deux fois », « Câble de 25 m livré, 2 rouleaux ».
À trancher : « Il manque 1 800 » reste lisible. La règle P46-03 (« une quantité n'est jamais réservée ») contredit ici la consigne.
Non joués : export (aucun bouton d'export pour le Technicien dans le SAV ; adresses d'export : 404) ; texte d'une réserve (mon appel de création a été refusé 405, pas rejoué à l'écran).

## D9 — CORRIGÉ
rev_technicien2 : « 900 DH », « 800 DH », « changer, 900 », « 1 250 », « 1250 », « 450 DH », « 300 au gardien », « au gardien » ne donnent aucun résultat (recherche générale `e1-05`, liste SAV, liste des chantiers). Le ticket reste trouvé par « Onduleur à changer ».
Reste (mineur) : dans le résultat, la mention est coupée : « ZR Onduleur à changer, [montant réservé » (`f1-rech-01`).

## D10 — CORRIGÉ
Lien client créé sur mon intervention 28 : le Journal dit « Lien client : créé » (`d2-01`). Aucun caractère de jeton à l'écran ; aucun dans les 523 entrées servies relues. « Remplacé » non joué (geste non trouvé à l'écran).

## R6B-2 — défaut nouveau, mineur : la révocation d'un lien client de devis ne laisse aucune trace
rev_directeur, Ventes > Devis, DEV-202612-0004, « Révoquer le lien client » vers 03 h 46 : message « Lien client de DEV-202612-0004 révoqué. » (`f1-01`). Journal d'activité filtré sur DEV-202612-0004 : 16 événements, le dernier à 03 h 40, aucun sur le lien (`g3-01`, `g2-o.json`) ; rien non plus dans l'historique du devis.
Attendu : « Lien client : révoqué », comme « créé » pour une intervention.

## R6B-3 — défaut mineur : le Journal montre du code et des données brutes (`g3-01`, `d2-01`)
« Etude params : {'scenario': 'Les deux (Sans + Avec)', 'modifie_apres_acceptation': {'date': …, 'instantane': 438}} » ; « Clauses/cgv appliquées (figées à l'envoi) : [{'type': 'doc_texts_geles', … &#160; … » ; « Dernière connexion : 2026-12-26 03:43:44.435417+00:00 → … » à chaque connexion (déjà noté par la relecture précédente) ; « total TTC 21600.00 → 20600.00 » ; plusieurs lignes « Modification » avec « — » pour seul détail (`g3-01`).
Attendu : une phrase lisible, ou pas de ligne.

## Libellés (mineurs)
- « ZR Client A — test , imputable » : espace avant la virgule. « paiements 600.00 MAD » dans « Remettre en brouillon » (`b8-05`). « 1 factures liées » dans l'éditeur de devis.
- Aucun message de réussite après une émission par passe-outre (seul le statut change) ni après « Confirmer l'avoir ».
- Le motif du passe-outre est dans le Journal, pas dans l'historique du devis.

## À vérifier (non prouvé par une capture)
- « Ce que voit le client » dit « Votre devis est signé » pour un devis accepté au bureau sans signature (texte lu dans `d1-o.json`, capture non regardée).
- La boîte de confirmation d'une baisse sous le facturé ne semble pas annoncer le trop-facturé.

## Non jouables
APOD25 (module apporteurs éteint, 404) ; APOD73 côté Responsable (403) ; ACHT1922 export et réserve ; D10 « remplacé ».

## Données laissées sur la pile (toutes à moi)
Client 2685 ; produits 22810/22811 ; devis DEV-202612-0001 à -0004 ; chantiers 118, 120, 121 ; BC-202612-0001 ; FAC-202612-0028, -0029, -0030 ; AVO-202612-0001 ; contrat 21 (brouillon v2, non signé) ; ticket SAV-202612-0001 ; 14 notes ; intervention 28 et ses liens.
Attention pour le rejeu scripté : l'intervention 28, datée du jour et confiée à rev_technicien2, affiche un conflit avec « ZC Pose Du Jour — test ». Aucune fiche du semis modifiée.
