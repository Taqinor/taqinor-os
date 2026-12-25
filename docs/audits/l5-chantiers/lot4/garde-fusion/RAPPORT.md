# Garde d'avant fusion du lot 4 : un parcours client complet

Pile `chl5` (sert 5a71bb799a ; l'écart jusqu'à la tête ne touche que des tests et des documents), D = vendredi 25/12/2026. Joué par un vérificateur neuf.

## Verdict : PAS BON

Un seul bloquant, **B1** : sur 75 et 76, le PV de réception et le PV de livraison annoncent au client une tranche « Livraison du matériel 48 600,00 DH, Réglé » alors que 32 400,00 DH ont été payés.
**C'est une régression du lot 4** : sur le même chantier, la garde du lot 3 lisait « À régler · reste 16 200,00 DH » (`lot3/garde-fusion-3/`, même ligne), et le commit a0a71ff7e9 (ACTR12) n'est pas sur `origin/main`.

Ce qui plaide pour passer quand même : le total payé et la somme due restent exacts partout, rien n'a été émis, et le comportement découle d'une décision écrite (D-ACTR-6). Je le classe bloquant parce que la règle de la mission range « un document faux » dans les bloquants. L'accepter est une décision du responsable, pas la mienne.

Tout le reste passe : aucune fuite de prix ni de donnée interne vers le client, aucune erreur 5xx, aucune page client cassée.

| Étape | Résultat | Preuve |
|---|---|---|
| 1. Bureau (70, 80, 73, 81) | PASS | `G1-*` |
| 2. Page du client, 390×844, sans connexion | PASS (m1) | `G2-*`, `G9-suivi-72.*` |
| 3. Même vérité au bureau et chez le client | PASS | `G1-fiche-*`, `G2-public-*`, `G3-*` |
| 4a. Compte rendu PDF | PASS | `G4-*`, `G9-compte-rendu-*` |
| 4b. PV de réception de 75 | **FAIL** (B1) | `G5-75-pv_reception.*` |
| 5. Client opposé (81) | PASS, un geste non jouable | `G7-81-*`, `G7-oppose-*` |

## Les six points

1. **« Posé » = quantités validées : PASS**, joué en direct sur l'intervention 12 (chantier 72). Avant validation, ni la page ni le PDF ne disent « posé », alors que les lignes étaient déjà pré-remplies. Après : panneaux 64, onduleurs 3, kits 6, structures 64, tableau 2. « Installation et mise en service » n'apparaît pas. Les 2 photos vues sur la page sont dans le PDF ; la troisième, hors emplacement, est annoncée par « 1 photo non reproduite dans ce document. ».
2. **Lien du compte rendu : PASS.** Intervention 4 (sur site) : bouton grisé, « Disponible quand l'intervention est terminée. ». Interventions 3 et 12 (terminées) : page et PDF en 200.
3. **Client opposé : PASS** sur la fiche et ses 7 onglets. Appeler, WhatsApp et les signatures sont grisés avec le motif, aucun numéro à l'écran, aucun bouton d'envoi. 81 n'a aucune intervention : la génération d'un lien pour un client opposé n'est **pas jouée** (refus 409 lu dans le code seulement, `whatsapp_client.py::corps_lien_rapport`).
4. **Date, durée, équipe, étape : PASS.** Fiche, Planning et page client concordent pour 70, 80 et 73.
5. **Aucun montant : PASS.** Compte rendu de l'intervention 4 : texte identique pour le Technicien et le Directeur, sans montant. Une justification saisie « Une pièce de plus, payée 500 DH » sort « Une pièce de plus ».
6. **Dossier contractuel : partiel.** 45 aperçus lus (9 chantiers), tous en 200, avec le filigrane « PROJET — DOCUMENT NON ÉMIS ». Jamais « payé intégralement », et chaque solde dû est écrit. **Non vérifiables sur cette pile** : logo, ICE et RC (fiche société vide) et part d'un organisme financeur (aucune vente financée).

## Ce que lit le client

- **70** : pose dimanche 27 décembre, équipe de Hamza, trois personnes, une journée, étape 3 sur 7.
- **73** : pose en cours, jour 2 sur 4, du 24 au 27, équipe de Hamza, étape 4 sur 7.
- **80** : matériel commandé, pose mardi 29 décembre, équipe de Solo, une personne, une journée, étape 2 sur 7.
- **75** : étape 5 sur 7, passage le 27 décembre.
- **72** : pose commencée le 21, retour lundi 28, fin mardi 29, équipe de Karim, étape 4 sur 7. Sur deux photos choisies, seule celle que le bureau a acceptée est visible.
- Quatre faux jetons : 404 et page propre « Ce lien n'est plus valide ».
- **PV de réception de 75** : 8,1 kWc, Villa Chraibi, solde à régler à la réception 24 300,00 DH (exact : le total réglé de 56 700,00 DH figure sur l'acte de clôture et le PV de livraison). L'aperçu ouvert depuis l'écran Réception est identique, texte pour texte, à celui du dossier.

## Défauts, du plus grave au moins grave

**B1, BLOQUANT, régression du lot : une tranche dite réglée pour un montant qui n'a pas été payé.**
- PV de réception de 75 : « Acompte 24 300,00 DH · 30 %, Réglé », « Livraison du matériel 48 600,00 DH · 60 %, Réglé le 16 décembre 2026 », « Solde 8 100,00 DH · 10 %, À régler · reste 24 300,00 DH ».
- Le PV se contredit : un solde de 8 100 DH aurait un reste de 24 300 DH. Ses deux lignes « Réglé » font 72 900 DH, alors que le PV de livraison écrit « Déjà réglé : 56 700,00 DH ».
- L'acte de clôture du même chantier liste le vrai paiement : 16 décembre, 32 400,00 DH.
- 76 a le même défaut : « 42 000,00 DH, Réglé le 3 décembre 2026 », payé 28 000,00 DH.
- Cause : `documents/contrats/etapes_paiement.py::poser_cibles_facturees` et `cible_due`. L'état suit le montant facturé ; le montant imprimé reste celui convenu. La règle a été décidée et testée pour un écart de 96 DH, pas pour 16 200 DH.
- Portée : ici l'écart vient du jeu d'essai (facture de 40 % pour une tranche de 60 %). Le produit le permet aussi : `ventes/domain/facturation_vente.py::_tranche_au_montant` accepte un montant tapé, plafonné au seul reste à facturer (lu, pas joué).
- Aucun avertissement sur ce PV, qui peut être émis.
- Piste : quand le facturé diffère du convenu, imprimer le montant réellement réglé, et un solde cohérent avec son reste.

**m1, mineur : lien mort sur la page de 80.** « Devis signé, Télécharger » ouvre une page technique 404 en anglais, « Document indisponible pour le moment. » (`G10-devis-signe-80.png`, jeton masqué). `installations/suivi_client.py::_documents_de_la_vente` propose le document sans savoir s'il se génère. Déclencheur : un devis de pompage du jeu d'essai que `quote_engine/builder.py::build_quote_data` refuse.

**m2, mineur : une prestation parmi le matériel.** Le bon de livraison et le PV de 75 (documents du chantier) listent « Installation et mise en service 1 » sous « Composants installés », contre D-APDF-4. `documents/builders.py::_est_service` n'a pas reçu la règle commune `stock/selectors_prestation.py::est_prestation`. Même ligne dans « Le matériel livré » du PV de livraison ; sur 81, c'est la seule.

**m3, mineur : une dette de zéro reconnue.** PV de livraison de 75, « reste à régler » : « s'élèvent à 0,00 DH (). Le Client reconnaît […] devoir cette somme ».

**m4, mineur : heure fausse d'une heure.** « Document généré le 25/12/2026 à 09:37 » alors qu'il était environ 10:37 au Maroc (bon de livraison et PV).

**m5, mineur : puissance différente entre devis et contrat, sans avertissement.** 75 : 7,7 contre 8,1 kWc. 73 : 118,8 contre 120 kWc. Valeurs du jeu d'essai ; le contrat lit le chantier.

**m6, mineur, antérieur :** la frise de 80 dit « Installé prévu 30 déc. » pour une pose d'un jour le 29.

## Non joué ou non vérifié
- Signature et émission d'un acte, envoi d'un message (interdits).
- Logo, ICE, RC ; part d'un financeur ; lien pour une intervention d'un client opposé.
- Versions arabes des actes.
- Le clic sur « Compte-rendu PDF » côté technicien : le PDF a été obtenu par sa route.

## Écritures faites en base
- Jetons de suivi créés ou relus : interventions 8, 4, 16, 15, 13. Jetons de compte rendu : interventions 3 et 12.
- Lignes de matériel pré-remplies par simple ouverture : interventions 3 et 12.
- **Intervention 12 (chantier 72), irréversible** : 3 photos ajoutées (154 à 156), tableau passé de 1 à 2, matériel validé (stock sorti), photos 155 et 156 choisies pour le client, 156 acceptée, 155 en attente.
- Rien de signé, rien d'envoyé, rien de supprimé, aucun fichier produit modifié.

## Facultatif
- 81 : la réponse JSON du bureau contient un numéro de téléphone (`+212…`) que l'écran masque.
- PV de livraison, variante « tranche réglée » : le brouillon dit l'argent encaissé même à 0 DH payé. Son émission est bien refusée (`peut_emettre=false` sur 70).
- « Devis signé » est un rendu sans signature, qui invite encore à valider le devis.
- « 294000.00 » dans les reçus ; « Casablanca » en double dans l'en-tête du compte rendu.
