# Rejuge 15 — tête a65782ad16, pile 5261 / 8051
Comptes : rev_directeur, rev_technicien. Écrans 1440, terrain 390. Captures dans `cap/`. « LU » = capture regardée ; sinon lecture du texte de l'écran ou de l'API.

## 1. ACHT1922 — PARTIEL
Gestes : environ 300 notes posées par le Directeur sur deux interventions (33/34/37) du chantier 122, plus consignes, horaires, contact, garantie, compte rendu, réserve et fil ; relus en Technicien sur la fiche, l'aperçu, l'intervention, Ma journée, Sur le toit, Fin de journée, Aujourd'hui, Réception (1440 et 390), puis en Directeur.
- Bon : les 40 phrases d'argent courantes de mon lot sont masquées (12 000 DH, 1 200 dhs, 12.000,00 MAD, « la pièce », cash, remise…) ; dates, heures, quantités, câbles, puissances (10K, 5K), calibre seul (DH 63, DH 125 A) lus tels quels. Le Directeur lit tout en clair. LU c1t0-fil, c1t1-fil, b2m-sur_le_toit, h1t-f122-Docu, h1tm-recm, c1-retire, g2-fil. Le Technicien ne peut pas écraser le compte rendu du bureau (403, message clair).
- Mauvais (ZF-1) : du matériel est pris pour de l'argent. « Coffret DH 40 et DH 63 » se lit « Coffret [montant…] [montant…] 63 ». LU h2t-masque34, h2t-masque37.
- Mauvais (ZF-2) : des montants écrits avec leur monnaie restent lisibles. LU h2t-fuite37.
- Sans verdict, « 12K » nu : « Karim 12K », « Voir Karim pour les 12K », « 12K pour Karim », « Prends 12K » se lisent tels quels (LU a2-iv34).

## 2. APOD21 — PASS (sauf actes signés, non jouables)
Chantier 126, client 2694 (A) vers 2691 (B). Le dialogue nomme A, B et les 6 documents déjà remis (LU d5-passe). Les 6 partages GED passent à B, aucun ne reste à A ; PV, bon de livraison et dossier au nom de B. Fil et historique : « Client : B (avant : A) — par Directeur » (LU d5-docs-apres). Attestation : « Établie au nom de l'ancien client : à réémettre. » + « Régénérer » ; le PDF refait est au nom de B et l'alerte part (LU d6-regen ; d6-att.pdf). Les actes émis non signés : même alerte, WhatsApp bloqué, régénérés au nom de B (LU d5-contrats-apres, d7-contrats). Annuler : 0 partage ; réactiver : 6 partages à B.

## 3. Bandeau d'accueil du Technicien — PASS
« 4 chantiers réceptionnés ce mois », plus de « 0 devis envoyés » (LU c1t0-dash).

## 4. Pastille Photos — PASS à 1440
0, 1, 2 puis 1 sans recharger (LU c1-retire). Retrait et ajout non rejoués à 390.

## 5. Réception sans PV signé — PASS pour la page de suivi ; futur et portail NON JOUABLES
124 réceptionné, 123 mis en service puis clôturé, 126 clôturé : la page dit « Réception avec vous », étape 6 sur 7, aucune date passée, jamais « Toutes les étapes sont faites » (LU e1-recept, e1-voit ; textes e2-clos, e2-mes).
- Portail « Mes chantiers » : 403 pour un compte interne ; ouvrir un compte client envoie un e-mail. Seule l'API des jalons a été lue, côté bureau : date de réception vide (voir ZF-5).
- Futur : une date de réception au 08/01/2027 posée par l'API sur 123 ne fait apparaître aucune date chez le client ; je n'ai trouvé aucun geste du bureau pour prévoir une réception.

## 6. Défauts de rejuge14
- ZB-1 PASS : 409, un seul « Clé : Cette clé d'étape existe déjà. » (LU f1-etape2).
- ZB-3 PASS : « Copier l'adresse de connexion », encadré sur l'envoi de l'accès par e-mail, message « Elle n'ouvre rien à elle seule » (LU f1-copie).
- ZB-4 PARTIEL : un seul champ sur la page (LU f1-refus), mais voir ZF-3.

## 7. supprimer-releve — PASS
Relevé 179 : ajouté 201, supprimé 204, second appel 409 ; en Corbeille (LU g2-corbeille), « Restaurer » le ramène, tracé au fil (LU g2-fil).

## 8. Régression — PASS
Directeur et Technicien, 1440 et 390 : Aujourd'hui, Planning, liste, Matériel, Interventions, fiches et leurs 7 onglets, Réception, Ma journée, Sur le toit, Fin de journée, suivi client, Étapes.
- Aucun 5xx, aucun débordement, aucun prix d'achat ni marge affiché. Technicien : aucun montant sur les écrans balayés, aucun prix d'achat dans les réponses reçues par son navigateur.
- Technicien sur un chantier qui n'est pas le sien (72, 126) : 404 et « Chantier introuvable… » (LU h1t-f126) : attendu. Paramètres : page 403 attendue. Donc fiche du Technicien vue sur le seul chantier 122.
- Une ligne de console chez le Directeur, sur Paramètres : le logo de la société pointe sur une adresse interne de la pile (chl5-minio:9000). Réglage de la pile, à vérifier ; hors module.

## Défauts
- ZF-1 (moyen) : deux références « DH » dans une phrase, ou « OK pour 10K hybride », deviennent « montant réservé » : le poseur perd le calibre. Aussi : « Coffrets DH 40, DH 63 », « Disjoncteurs DH 63 et DH 125 », « Poser DH 63 puis DH 40 », « 2 DH 63 et 1 DH 125 A ».
- ZF-2 (moyen) : restent lisibles « 1.2M DH », « 12 000 (DH) », « 1 200,- DH », « drahem 500 », « 12 000 د.م » ; « 12'000 DH » garde « 12' ». Sans monnaie écrite : « bénéfice 12 000 », « onduleur à 18 500 », « 60 000 encaissés », « remise de 5 % », « marge de 20 % » (règle à trancher).
- ZF-3 (mineur) : après avoir tapé le motif de réouverture, la fenêtre « Passer outre… » présente encore un « Motif (facultatif) » vide (LU f1-dlg).
- ZF-4 (mineur) : le fil dit « Relevé relevé ajouté », puis « Photo retirée » pour ce même relevé (LU h1t-f122-Docu).
- ZF-5 (à vérifier) : jalon « Réception » marqué atteint dans l'API des jalons alors que la page de suivi la dit en cours, sans PV signé. Écran du portail non vu.
- ZF-6 (mineur) : le PDF du compte rendu ouvert en Technicien retire le passage du montant sans mettre la mention (c2-cr-tech.pdf).
- Observation : « Premiers pas » propose au Technicien « Importer vos clients ».

## Laissé sur la pile (préfixe ZF)
Clients 2689, 2690, 2691, 2692, 2694 ; prospect 2412 ; produit « ZF Installation — test » ; devis 2334 (DEV-202612-0005) ; facture BROUILLON-125 ; chantiers 122, 123 (clôturé), 124 (réceptionné), 126 (réceptionné, actes non signés) ; interventions 33, 34, 35, 37, 38 ; relevé 179 ; zf-photo-2.jpg en corbeille ; compte de portail 3 non provisionné. Rien signé, rien envoyé, aucun chantier ni facture supprimé.

## Non joué
Actes et PV signés (signature interdite) ; portail client ouvert et réception au futur (point 5) ; pastille à 390.
