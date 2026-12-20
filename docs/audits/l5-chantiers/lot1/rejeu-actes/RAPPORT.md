# Rejeu « actes sans montant » - d81a7f6867 - 2026-12-20 - ACHT

Verdict : 5/5 PASS. Aucun montant vu par le technicien, aucun geste demandé en échec.

- A-TECH-ECRAN PASS : contrat/quitus fermés avec libellé clair ; livraison/PV « Version sans montant » ; aperçu avec matériel, quantités, zones de signature, 0 montant.
- A-TECH-SIGNATURE PASS : actes 7 (livraison) et 9 (PV) émis, envoyés, signés à distance (200) ; acte 12 signé sur place (200) ; PDF signé sans montant.
- A-BALAYAGE PASS : contrat/quitus 403 partout ; 0 montant sur JSON, PDF fr/ar, lien, page publique, PDF signé, GED.
- A-BUREAU PASS : admin voit les montants sur un acte non émis par le technicien ; régénération admin rend la version avec montants ; le technicien garde la version sans montant (200, pas 403) et ne voit pas les GED avec montants. Acte signé : régénération refusée 409 (passer outre non exercé).
- A-ARABE PASS : aperçu arabe ouvert, droite à gauche, 0 montant.

Constats (constats.txt) : C-1 S2 barre bureau (Annuler/Marquer réceptionné) visible au technicien et PATCH 200, venant de la base sans dev-chantiers-roles ; C-2 S3 « Livré le : Date à porter » vide sur PV signé à distance ; C-3 S3 deux cartes Livraison de même réf. ; C-4 S3 ancien lien valide après régénération ; C-5 S4 console.warn PdfCanvas ; C-6 S4 lien WhatsApp sur :8000 (config locale) ; C-7 info ?langue.

Données écrites : voir constats.txt (actes 7, 9, 12 émis/signés, acte 12 régénéré v2, GED 1-8, PATCH {} ch2).
