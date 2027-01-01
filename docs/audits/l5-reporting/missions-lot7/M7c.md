# Mission 7c — paquet du mois pour le comptable (F7, D15). Branche `l5-reporting/lot7c-comptable`, base de tests `lot7c`.
Maquette : `docs/audits/l5-reporting/maquettes/03-*.html`, captures `captures/03-*.png` (à REGARDER avec Read). On ne construit que le
bloc « Paquet du mois pour le comptable » (pas la liste « Autres rapports »).

Ce qui existe et se RÉUTILISE, jamais réécrit : `ventes/exports.py` (`export_journal_ventes` : journal + feuille « Résumé TVA »,
`build_export_xlsx_bytes`, `pieces_rectificatives`, `lignes_ventilees`, `paniers_figes`), droit `DroitDeLaGrille('ventes_export')` ;
`reporting/balance_export.py::_balance` (balance âgée) ; la liste des paiements de `reporting/chiffres_periode.py` (fusionnée avant toi :
lis-la) dont le total = `kpis_q2c_periode(...)['encaisse']` ; PDF des factures : `ventes/utils/pdf.py` (`cle_facture_pdf_a_jour`) ;
retenues : `Facture.retenues_subies` (XFAC4). Fichiers : `reporting/export_fichier.py` et `apps.records.xlsx`.

Serveur : module neuf `reporting/paquet_comptable.py`
1. `GET /reporting/paquet-comptable/?mois=AAAA-MM` (aperçu JSON typé) : par pièce (journal, encaissements, résumé de TVA, balance âgée,
   factures PDF) lignes, totaux HT/TVA/TTC, nom de fichier, contrôle {conforme, phrase} ; les deux rapprochements de la maquette (journal =
   résumé de TVA ; encaissements du fichier = `kpis_q2c_periode`), un écart se DIT avec son montant ; factures dont le PDF manque, nommées.
   Mois proposé par défaut : le dernier mois CLOS ; un mois en cours est permis et marqué « mois non clos » ; mois futur ou illisible : 400.
2. `GET /reporting/paquet-comptable/fichier/?mois=AAAA-MM` : un ZIP `paquet-comptable_AAAA-MM.zip` : journal-ventes, encaissements (date,
   client, ICE ou « sans ICE », mode, facture ou « avance », montant TTC reçu, colonne « Retenue » dont tu dis la base dans l'en-tête),
   resume-tva, balance-agee (datée du JOUR DE PRODUCTION : la balance d'une date passée n'est pas lisible ; écris-le en toutes lettres dans le
   fichier et l'aperçu), un dossier `factures/` de PDF, et `LISEZ-MOI.txt` : société, période, totaux, PDF manquants nommés, et la ligne
   « Régime de TVA (débits ou encaissements) : à confirmer avec votre comptable ». Ce régime n'est JAMAIS supposé.
3. Un GET n'écrit RIEN : ne génère aucun PDF manquant, ne pose aucune clé. Il le liste comme manquant avec ce qu'il faut faire.
4. Accès : `IsResponsableOrAdmin` + `ventes_export` + `reporting_export`, et paquet de la société ENTIÈRE : un compte à portée restreinte
   reçoit un 403 expliqué. Testés : autre société, Commercial, Viewer, mois vide (aperçu « rien ce mois », pas de ZIP vide), avoir seul dans
   le mois, facture multi-taux, paiement rejeté, avance sans facture, PDF absent, mémoire bornée (fichier temporaire, pas tout en RAM).
5. Le classeur d'un texte client qui commence par = + - @ ne s'exécute pas (regarde `_append_sur`).

Écran : `frontend/src/pages/reporting/PaquetComptablePage.jsx`, route `/reporting/paquet-comptable`, entrée de menu « Paquet comptable »
(responsable, admin ; `perm: 'ventes_voir', permRepliPalier: true` comme ses voisines), titre, icône non prise. Choix du mois, tableau des
pièces, rapprochements, bouton « Préparer le paquet de décembre », « à confirmer » bien visible, états (chargement, mois vide, erreur
« Réessayer », export raté, sans droit d'export : bouton désactivé et pourquoi, écart : « Ne pas envoyer avant d'avoir trouvé la ligne »).
Tests : `tests_paquet_comptable.py`, `PaquetComptablePage.test.jsx`.
