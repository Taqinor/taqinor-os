# Client 9 : un parcours complet, pile chl5, commit 7f532cdaf9

## Verdict
Aucun défaut bloquant. Un défaut majeur (D1), déjà présent sur origin/main, donc non apporté par la fusion.

## Parcours joué
- Bureau (rev_responsable) : devis DEV-202612-0001 créé à l'écran (60 700 TTC), resté brouillon car l'envoi est interdit.
  SUBSTITUTION : devis semé DEV-DEMO-0002 (Salma Bennani, 80 400 TTC) accepté au bureau, d'où le chantier 119 (CHT-202612-0052).
  Fiche remplie, pose du 26/12 (intervention 29), client confirmé par téléphone, matériel 3/3 chargé.
- Terrain (rev_technicien, 390 px, position non autorisée) : Ma journée, Sur le toit, Fin de journée, sans signature.
  Fin refusée en clair : « Photos obligatoires manquantes » (409 et son erreur de console, attendus).
- Réception du 119 : refusée à raison (chantier à l'étape « Signé »). Facture d'étape : 409, rien créé.
- Page client : 119, puis SUBSTITUTION semée pour un dossier complet : 73 (en cours), 77 (réceptionné) ; écrans aussi sur 76 et 97.

## Défauts
### D1, MAJEUR : le Technicien ouvre le devis et le reçu avec leurs montants
- Écran : Interventions, onglet Outils, 390 px (cap/t3-lien-tech.png). Gestes : « Générer le lien de suivi », ouvrir la page, « Devis accepté » ou « Reçu de l'acompte ».
- Attendu : aucun montant pour lui. Le devis, les factures et les actes à montants lui répondent 403.
- Lu : 73 : reçu 294 000,00 DH, reste dû sur la vente 686 000,00 DH (cap/t3-recu73.pdf), devis 980 000,00 MAD (cap/t3-devis73.pdf) ; 119 : devis de 80 400,00.
- L'écran écrit à côté du bouton « Aucun prix, aucune note interne ».
- Ce n'est pas un choix assumé : `suivi_client.py::_documents_de_la_vente` lui sert ces documents avec url null (« ces PDF portent des prix »), vérifié sur /chantiers/73/suivi-client/. `views/intervention.py::lien_client` (IsResponsableOrAdmin) contourne cette garde. Le lien du compte rendu, lui, est refusé à ce rôle (ACHT1906).
- Origine : e9f6cc0b61, ancêtre d'origin/main ; `lien_client` y a la même permission.
- Question liée, déjà consignée (ACHT1947 ouverte) : D-CHL5-47 (25/12) dit « Non, au portail avec compte » ; le code sert ces PDF sans compte.

### Mineurs
- D2 Fiche, Tout le détail, Aperçu : après « Mettre à jour » réussi, « Fermer » demande « Quitter sans enregistrer ? » (cap/b2-fermer-apres-maj.png).
- D3 Ventes, Facturer : « Prochaine tranche : Livraison 48 240 » est proposée alors que l'acompte est en brouillon, puis 409 clair (cap/b6-facturer.png).
- D4 Puissance : chantier 77, 23 kWc à l'écran et 23,1 sur les actes ; 76 : 6,00 et 6,05. Valeurs semées, artefact probable.
- D5 Compte rendu d'une visite non terminée : « Statut À préparer » à côté de l'arrivée 17:45 et du retour 17:54 (PDF du bureau seul).
- À vérifier : la liste des techniciens propose « Client Portail » ; portée réelle du compte non contrôlée.

## PDF lus
- Compte rendu client (iv 3) : prénoms, dates 25/12/2026 08:05 à 17:40, ni montant ni note d'accès. Bureau (iv 4) : 96 séries et « 6 photos non reproduites » = écran.
- Actes 77 et 76 : quantités = matériel ; 190 000 = 57 000 + 114 000 + 19 000 ; 70 000 = 49 000 + 21 000 ; réserve et garantie datées ; « PROJET ».
- Devis accepté du 119 : 80 400 TTC, 67 000 HT, TVA 13 400 = devis. Aucun None/undefined/null, prix d'achat, coût ni marge.

## Non vérifié
Signatures (consignes, client, PV) et ce qu'elles ouvrent : photos et séries sur le toit, « Terminée », réception prononcée ; actes émis ; envoi de devis ou de facture ; signature du devis par le client ; versions arabes ; passe-outre Directeur ; mémo vocal ; envoi d'un manque de matériel.
Le lien affiché porte le port 8051 (404), page ouverte sur 5261 : `url_page_client` suit PUBLIC_BASE_URL, réglage de la pile ; valeur de production non contrôlée.

## Laissé sur la pile
Client « ZY Benkirane — test », devis 2330 brouillon, chantier 119, intervention 29 (3 consignes, note ZYNOTE), BROUILLON-121, liens de suivi des interventions 29, 17, 3 et d'une pose du 73, actes brouillons éventuels du 119. DEV-DEMO-0002 passé à accepté (réservations de stock). La pose donnée à Hamza Chef ajoute un conflit affiché sur Omar Tazi et Usine Atlas Plast.

## OPTIONNEL
Décimales à point dans le fil (« 11.00 ») ; page 2 du compte rendu réduite au pied de page ; le PDF « Devis accepté » invite encore à valider le devis.
