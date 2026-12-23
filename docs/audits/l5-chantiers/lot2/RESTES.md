# Restes des rejeux 19-20/12 : tri contre le code

Tâches écrites dans docs/plans/PLAN_AUDIT_CHANTIERS.md, après ACHT1431 (ACHT1440 à ACHT1447). Aucune n'est commitée par cet agent.

| Reste | Verdict | Cause (fichier::symbole) | Taille |
|---|---|---|---|
| 1 Par étape illisible à 390 px | ACHT1440 | 63-tous-les-chantiers.css::.cte-col (min-width:0, sept colonnes écrasées) | S |
| 1 légende « glisser » vue du technicien | ACHT1441 | KanbanView.jsx::VueParEtape (cte-legende rendue sans condition) | S |
| 1 recherche d'en-tête coupée à 390 px | ACHT1443 | 64-aujourdhui.css::.ch-auj__recherche (width:380px, media seulement sous 1100 px) | S |
| 1 Échap ne ferme pas « Ce que voit le client » | à voir à l'écran | ApercuClient.jsx utilise ui/Dialog (Radix), qui gère Échap en natif : cause non prouvée par la lecture, probablement un parent qui intercepte | - |
| 2 bouton « Ajouter » hors écran | ACHT1442 | 71-reception.css::.ch-reception__ajout (champ sans min-width:0, bouton flex:none) | S |
| 3 « Livré le » vide après signature à distance du PV de livraison | PROPRIÉTAIRE DOCUMENTS, non écrit ici | contenu.py::_livraison_defaut met date None ; rendu/documents.py::pv_livraison n'a pas de repli ; services.py::_poser_signature écrit seulement signatures.client.signe_le. Jumeau déjà fait : contenu.py::date_reception_signee. Correctif : repli sur signe_le uniquement si signé. Fichiers rendu/documents.py et contrats/*.py appartiennent à documents : à ajouter dans PLAN_AUDIT_DOCUMENTS.md | S |
| 4 deux cartes « Livraison du matériel » (technicien) | ACHT1446 (front seul) | documents/contrats/selectors.py::resume_acte donne le même titre aux deux variantes (documents : non touché) ; ContratsChantier.jsx les rend toutes | S |
| 5 Aujourd'hui « Pas de chantier » alors que l'intervention est arrivée puis rentrée | ACHT1444 | synthese_chantiers.py::_statut_terrain / _pas_parti retournent None quand retour_depot_le est posé | M |
| 6 nom client « Omar Tazi » / « Tazi Omar » | ACHT1445 | serializers.py::get_client_nom, journee_terrain.py, selectors_assistant.py::_client_nom, intervention_pdf.py, livraison_pdf.py assemblent nom puis prénom ; entete_chantier._nom_client, synthese_chantiers._client, planning_semaine._client, materiel_chantiers._client font prénom puis nom ; aucune fonction commune | M |
| 7 3 refus SAV 403 (Admin Ventes) | ACHT1447 | InstallationDetail.jsx : l'effet d'ouverture appelle sans condition loadEquipements, loadTickets, loadContrats | S |
| 8 version signée vue du bureau | à voir à l'écran, pas de tâche | aucun défaut prouvé par la lecture | - |

## Reste 8, ce que la lecture montre
- services.py::regenerer (rouvrir puis émettre) donne version+1, contenu avec montants pour le bureau.
- services.py::_passer_sans_montant : avant signature par un profil sans prix (ou par son lien), l'acte devient sa version sans montant et la preuve garde celle-là. Le bureau voit donc comme signée la version sans montant (acte.sans_montant vrai).
- liens.py::jeton_public porte {a, l, s} sans version : « le lien suit l'acte ». L'ancien lien technicien meurt à la réouverture (brouillon), puis resert la nouvelle version sans montant une fois réémise (services.py::contenu_du_lien). Aucune fuite de montant, empreinte cohérente. C-4 « survit » est donc voulu.
- À regarder à l'écran : le bureau voit-il « Version sans montant » et le PDF GED correspondant après signature.

## Non vérifié
Aucun écran rejoué par cet agent ; géométrie 390 px non testable en jsdom (les tests rouges CSS lisent la feuille). L'énumération du statut dans contract_samples/chantiers_aujourdhui.json (ACHT1444) et les goldens PDF (ACHT1445) sont à contrôler à la rédaction.
