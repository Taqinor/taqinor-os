# Rejeu direct 6 (ciblé P2, technicien) — sha d86a56fb1b (integ-l5ch) — 2026-12-19
Verdict P2 : PASS. Front servi = build de ce sha (chunk usePeutLireVentes présent, index servi = dist). Pile relancée (elle était arrêtée).
Technicien 390x844, liste + fiches 1/2/3 (7 onglets, « Ce que voit le client »), Ma journée, sur-le-toit 1/2, fin-de-journée 1/2, matériel, planification, aujourd'hui, réception ?id=2/?id=3 :
0 réponse 5xx, 0 403 argent/ (plus aucune requête argent/), 0 404 approvisionnement/, 0 pageerror (n1.json, r7.json, s6.json).
Seules erreurs restantes, classées à part : 12 x 404 records/attachments/{1..12}/download/ (onglet Photos des fiches 2 et 3, pièces factices) + leurs 12 « Failed to load resource » console.
Balayage montants : 0 DH/MAD/درهم/Prix/Réglé/Reste/TTC/Coût/Marge ; seul le mot « montants » dans deux phrases de refus. Onglet Contrats : 0 bouton, 0 lien, 0 montant.
Contre-épreuve demo_admin 1440 : fiche 1 « L'argent » 110 400 / 0 / 110 400 DH (argent 200) ; réception ?id=2 « Reste à régler 80 400 DH » ; onglet Contrats Prix/Réglé/Reste + Émettre/Aperçu/Modifier/Télécharger, Aperçu ouvre le contrat (c6.json, C6_0*.png).
Constat N6-1 (S3, déjà présent au rejeu 5, non relevé) : réception à 390, bouton « Ajouter » d'une réserve hors écran (x 402–483), champ qui déborde (w6.json).
Oracle 10 : 14 violations identiques au rejeu 5, aucune sur chantiers. Aucune donnée métier écrite.
Détail : constats.txt ; résultats : resultats.json. Pile en marche : Django 2113, vite preview 2283.
