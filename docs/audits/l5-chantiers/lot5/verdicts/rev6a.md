# Relecture 6a, lot 5 Chantiers (pile servant e133d9e9fe, samedi 26/12/2026)

Captures : `rev6a/cap/`. Données créées par moi : lead 2408, client 2686, devis 2333 (brouillon), chantier 122 « ZR6A Matériel — test » (ce chantier créé par l'API avec un devis en brouillon, pour ne signer aucun acte).

## Premiers constats prouvés
- ACHT1984 : intervention 4 du chantier 73, « Utilisé : 96, compté sur les numéros de série relevés » (C1-dir-02-Consomme-4.png). Les interventions 3, 4, 5, 6 comptent chacune les mêmes 96.
- ACHT1945 : Réception 73 « Numéros de série — 96 sur 222 relevés » dans « Documents remis », aucune ligne « Notice ».
- Planning : « 4 positions à renseigner » le samedi 26 alors que chaque carte porte sa ville (C1-dir-05-Planification.png). Toujours là.
- ACHT1405 : cases « Étanchéité » (Conforme) et « Production visible » (Non conforme) enregistrées sur le chantier 122 (recette, POST 201 puis PATCH 200), relues après rechargement ; Réception : coche « Étanchéité des passages de toit », croix « Production visible par le client · Non conforme » (D2-dir-05). PV à lire.
- ACHT1951 : réglage « Chantiers, Heure de départ du dépôt » présent dans Paramètres / Avancé, vide au départ, enregistré 07:30 et relu (D2-dir-09). Lecture en Ma journée à faire. A REMETTRE A VIDE.
- Identifiants : TOUJOURS LA. Après création de l'accès (200, « Accès portail créé »), la Réception dit « Identifiants de l'application, Pas encore créés, à faire ailleurs. » et juste dessous « Le client a déjà un accès à son espace. » (D2-dir-07, D2-dir-08, après rechargement).
- Page client deux dates : TOUJOURS LA. Chantier 70 : « Votre pose est prévue lundi 28 décembre » puis « Passage prévu mardi 29 décembre » sans le mot raccordement (D2-client-70.png).
- ACHT1984 : interventions 5 (27/12) et 6 (28/12), pas encore commencées, affichent aussi « Utilisé : 96 » (D1-dir-07/08).
- ACHT1406 pt 5 : mon client 2686 enregistré « entreprise » (« ZR6A Atlas SARL — test ») : page client « Bonjour ZR6A Atlas SARL — test » (D3-client-122.png). Usine Atlas Plast (73), Hôtel Al Kasbah (72), Coopérative Agdal (74), École Al Manar (77) sont enregistrés « particulier » au semis : « Bonjour » seul, conforme à la règle.
- « Pose prévue le » : TOUJOURS LA. Chantiers 101 et 114 : champ verrouillé, valeur 04/01/2027, « Date de l'intervention de pose : elle fait foi, à modifier dans l'onglet Interventions » ; onglet Interventions : « Aucune intervention. » (D3-dir-*).
- ACHT1405 PASS : PV en brouillon téléchargé par « Voir le procès-verbal » (cap/D3-pv122.pdf, « PROJET, document non émis ») : « ✓ L'étanchéité des passages de toit a été vérifiée avec moi : rien ne goutte. » coché ; « Je vois la production de mon installation… » sans coche.
- N3 corrigé, PASS : facture à moi BROUILLON-128 (client 2686, une ligne 40 000 HT). « Éditer » : champ « Prix HT » lu « 40000.00 » en entier, 40000 / 123456.78 / 1250000.00 aussi (D4-champs-montage.png, D4-dir-03).
- Mineur vu au passage : dans le même formulaire la case « TVA % » coupe son nombre (« 20.0( » pour 20.00) à 1440 px (D4-dir-03).
- ACHT1933 PASS : rev_technicien2, téléphone, `/mobile/equipe-terrain` : ses deux interventions du jour, « Vous ne pouvez pas réaffecter : demandez à votre responsable ou au Directeur. », aucun 403, plus « Lecture impossible » (E1-tec2-06).
- N6 corrigé, PASS : conflits « Hamza Chef — Omar Tazi (CHT-202612-0001), Usine Atlas Plast (CHT-202612-0006) — 26/12/2026 » (même capture).
- Bon d'assemblage du Technicien : CORRIGÉ. Mon ordre ASM-202612-0001 : nom d'étape « Câbler (retenue [montant réservé au bureau]) », composant « Rail à poser ([montant réservé au bureau]) », consignes masquées, 25 Nm gardé (cap/E1-tec2-asm1.pdf).
- Montants, rev_technicien2 au téléphone : 0 montant sur 20 écrans et onglets, 12 mentions « [montant réservé au bureau] » sur ma fiche 122 où j'avais écrit 1 800 DH, 1 800,00 dirhams, 12 kDH, DH 4 500, 2 500 Dhs, 1.250,00 MAD, 3k dh, 700 DH, 1 300 MAD ; aucune clé de prix dans les réponses lues.
- ACHT1951 PASS à la lecture : « Départ du dépôt à 07:30 » dans Ma journée, sous Demain, pour rev_technicien (Hamza) et rev_technicien2 (Youssef) (E2-m1.png). Reste : ligne absente une fois le réglage vidé.
- Montants, rev_technicien au téléphone : 0 montant sur Aujourd'hui, liste, fiches 73 et 70 (sept onglets), Matériel, Planning, Ma journée, Sur le toit, Fin de journée, interventions 4 et 2 (douze onglets), Atelier, comptes rendus PDF.
- A vérifier : une seule fois au premier passage, Ma journée a dit « Données gardées de 09:30 », « Demain : indisponible pour l'instant » en ligne (E1-tec2-05) ; pas revu en quatre lectures ensuite.
- rev_commercial et rev_adminventes (E3-com, E3-adv, bureau) : aucune clé ni texte de prix d'achat, coût ou marge sur les écrans Chantiers. Commercial : liste réduite à ses 2 chantiers, sans montant ; Admin Ventes : ventes et encaissements seulement. Liste des bons fournisseurs : colonne « TOTAL ACHAT HT (INTERNE) » avec « — ».
- La fiche 116 (ZC Commande) vient d'être commandée par le rejeu : son fil est lisible, ACHT1908 / N4 / ACHT1960 deviennent lisibles.
- ACHT1908 / N4 / N5 : captures du rejeu sur la même pile (c21, sha e133d9e9f, 03:50) regardées : bon en brouillon = étape « Signé », raison dans la carte « Prêt à poser ? », fil « Commande en préparation (brouillon) », « Commander les manques » remplacé par « Manques couverts par un bon au brouillon ». Relu par moi après envoi (E4-dir-01) : « Matériel commandé ».
- REV6A-02 (moyen) : BCF-202612-0001, envoyé le 26/12 par la route réelle : liste DATE « — », fiche « Date de commande » vide (E5-dir-06, E6-dir-02). Le jour d'envoi est gardé mais ne se lit pas sur le bon.
- REV6A-03 (moyen) : Équipe terrain, Responsable et Directeur : « Aujourd'hui, tous techniciens : Aucune intervention d'équipe aujourd'hui », sous deux doubles réservations du jour ; le serveur renvoie 6 interventions (E6-ter-*). La liste ne garde que les techniciens rattachés au lecteur, l'écran dit « tous techniciens ».
- REV6A-04 (mineur) : Commercial, onglet « Atelier » offert dans le menu : « Erreur de chargement, Réessayez », 3 refus 403 (E6-com-01, deux fois).
- ACHT1951 PASS complet : réglage remis à vide par l'écran (07:30 puis '' relu après rechargement, E7-dir) ; la ligne « Départ du dépôt » disparaît chez les deux techniciens (E7-rev_technicien, E9).

## Verdicts par ligne (jugés avant lecture de ecrans.md)
| Ligne | Verdict | Lu à l'écran |
|---|---|---|
| ACHT1984 | PARTIEL | « Utilisé 96, compté sur les numéros de série relevés » juste sur la visite en cours ; le même 96 déjà compté sur les visites des 27 et 28/12 non commencées (REV6A-01). Sortie de stock à la validation : non jouée |
| ACHT1945 | PASS | « Numéros de série — 96 sur 222 relevés » dans « Documents remis », plus de « Notice ». Passage à « remis » au complet : non vu |
| ACHT1960 | PARTIEL | Page client et fil datés du jour d'envoi ; bon « Envoyé » sans date (REV6A-02) ; Planning « Attend l'acompte et le matériel » sans raison (REV6A-05) |
| ACHT1951 | PASS | réglé, relu, « Départ du dépôt à 07:30 », absent une fois vidé |
| ACHT1406 pt 5 | PASS | « Bonjour ZR6A Atlas SARL — test » |
| ACHT1405 | PASS | deux cases enregistrées, relues à la Réception et au PV en brouillon |
| ACHT1908 | PASS sur captures du rejeu, non joué par moi | raison dans « Prêt à poser ? » avec le bon en brouillon |
| ACHT1933 | PASS | « Vous ne pouvez pas réaffecter : demandez à votre responsable ou au Directeur. » |
| N3 | PASS | « 40000.00 » en entier |
| N4 | PASS sur captures du rejeu | « Commande en préparation (brouillon) », puis « Matériel commandé » relu par moi après envoi |
| N5 | PASS sur captures du rejeu | « Manques couverts par un bon au brouillon », bouton absent |
| N6 | PASS | noms, chantiers, 26/12/2026 |
| Bon d'assemblage | CORRIGÉ | montant masqué dans le nom d'étape |
| Planning positions | ENCORE LÀ | « 5 positions à renseigner », villes connues |
| Identifiants « Pas encore créés » | ENCORE LÀ | après création et rechargement |
| « Pose prévue le » verrouillé | ENCORE LÀ | chantiers 101 et 114 |
| Page client, seconde date | ENCORE LÀ | « Passage prévu mardi 29 décembre », raccordement non dit |
| Montants, deux techniciens | PASS | 0 montant, prix d'achat ou marge (écrans et PDF ouverts) |
| rev_commercial, rev_adminventes | PASS | aucun prix d'achat ni marge |

Lu ensuite dans ecrans.md : les quatre « encore là » ont un correctif annoncé (f4e6f591bd, 13e0bf91ac, 6f7910fac8, ce1ad88b1f), aucun n'est dans e133d9e9fe (vérifié par git merge-base). A rejouer sur une pile plus récente.

## Constats nouveaux
- REV6A-01 (majeur) : intervention 5 (27/12) et 6 (28/12) du chantier 73, pas commencées, affichent « Utilisé : 96 » comme 3 et 4 : les mêmes panneaux comptés quatre fois. Attendu : chaque visite ne compte que ses relevés. Effet sur le stock si chacune est validée : à vérifier.
- REV6A-02 (moyen) : bon envoyé sans date visible (détail plus haut).
- REV6A-03 (moyen) : Équipe terrain vide sous « tous techniciens » (détail plus haut). La réaffectation par le Responsable n'a donc pas pu être vue.
- REV6A-04 (mineur) : Commercial, « Atelier » offert puis refusé.
- REV6A-05 (moyen) : Planning, chantier 116 dont le bon est envoyé : « Attend l'acompte et le matériel », ni « en route » ni « pas commandé », alors que Matériel dit « En route ». Même chose sur 115, pas commandé : les deux cartes se lisent pareil (E4-dir, Planning).
- REV6A-06 (mineur) : Sur le toit, intervention 26 terminée : « Arrivée — non déclarée » et dessous « Arrivée déclarée, sans position » (E1-tec2-19).
- REV6A-07 (mineur) : facture, « Éditer », 1440 px : « TVA % » coupé, « 20.0( » (D4-dir-03).
- REV6A-08 (mineur) : Équipe terrain, technicien Youssef : il lit le conflit de Hamza avec le nom des deux clients, alors que ces fiches lui sont refusées (E1-tec2-06).

## A vérifier
- Ma journée de Youssef : « Demain : indisponible pour l'instant » et « Données gardées de 09:30 » au premier affichage, vu deux fois (E1-tec2-05, E7-rev_technicien2-01), pas revu en six lectures de suite (E8, E9). Cause non établie.
- /chantiers de rev_adminventes : une fois « Le serveur met plus de temps que prévu à répondre » après 25 s (E3-adv) ; trois lectures ensuite en 6 à 7 s. Pile partagée avec un rejeu.

## Non joué
Créer et envoyer une commande moi-même (il faudrait accepter un devis, donc un acte signé) ; sortie de stock à la validation de la consommation ; remise complète des numéros de série ; bon de livraison et dossier de remise (409 « Disponible une fois le chantier installé » sur les chantiers lus) ; réaffectation par le Responsable.

## Traces laissées sur la pile
Lead 2408, client 2686, devis 2333 et facture 128 en brouillon, chantier 122 (recette, accès client, réserve, note), intervention 27, kit et ordre ASM-202612-0001, positions GPS d'essai (intervention 4), feuilles de consommation ouvertes par la lecture. Client 2686, chantier 122 (à partir d'un devis non accepté), intervention 27 et kit créés ou modifiés par l'API, pas par l'écran. Réglage du dépôt remis à vide. Aucun fichier du produit modifié.
