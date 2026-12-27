# Critique adverse du diff serveur, lot 6 L5 Chantiers

HEAD `711452d43e`, base `11dee73e6c` (origin/main). `git diff origin/main...HEAD -- backend/` : 81 fichiers, +2276/-400, 1 migration.
Méthode : lecture du code et greps. Aucun test Django lancé (consigne). Seul code exécuté : le détecteur de montants, en Python pur, sur environ 25 phrases.

## Verdict
Aucun défaut bloquant trouvé dans ce qui a été relu. Deux défauts prouvés par lecture, à corriger après.

## Défaut 1 - « Supprimer un relevé » détruit encore la pièce d'un chantier (à corriger après)
- Où : `apps/installations/views/installation.py::supprimer_releve` (POST `/api/django/installations/chantiers/<id>/supprimer-releve/`, responsable ou admin).
- Code : `delete_attachment(att.file_key, liberee_par=(att,))`, `activity.log_note(...)`, puis `att.delete()`.
- Règle : « rien n'est supprimé » (`pieces_retirees.py`). Le lot l'applique au chemin général, `apps/records/views.py::perform_destroy` (« Sur un chantier, rien n'est détruit »), pas à ce jumeau, alors qu'il a touché cette fonction (ajout de `sans_pieces_retirees`).
- Entrée : corps `{"releve": <id d'une pièce du chantier en phase releve ou drone>}`. Résultat : ligne effacée et fichier libéré, aucune entrée de corbeille, pas de restauration. La même pièce retirée par `records` part à la corbeille.
- Portée : comportement antérieur au lot ; aucun appel trouvé dans `frontend/src`, donc par l'API seulement.
- Correction : remplacer les trois instructions par `pieces_retirees.retirer(att, request.user)` (écrit déjà la ligne au fil).

## Défaut 2 - Une pièce retirée d'un chantier est importée dans la GED et reliée au chantier (à corriger après)
- Où : `apps/ged/management/commands/migrate_attachments_to_ged.py::import_attachments`, `qs = Attachment.objects.select_related('content_type').all()` : aucun filtre des pièces retirées. Lancé par `ged.migrer_pieces_jointes`, lundi 3 h 25 (`erp_agentique/celery.py`).
- Avant le lot, `perform_destroy` effaçait la ligne : rien à importer. Depuis, elle reste avec une marque `PieceChantierRetiree`.
- Entrée : photo déposée par erreur, retirée avant l'import du lundi. Résultat : un `Document` GED est créé, puis `_ensure_lien` le relie au chantier ; `ged/selectors.py::documents_for_target` le rend. La pièce retirée revient par la GED.
- Limite : une pièce déjà importée avant son retrait était déjà dans la GED avant ce lot ; seul le cas « retirée avant l'import » est nouveau.
- Correction : sauter les pièces retirées dans l'import, par un lecteur public d'`installations` (comme `sons_reserves_au_bureau`, déjà appelé là), sans poser le marqueur `PieceJointeImportee`, pour qu'une pièce restaurée soit importée ensuite.

## Vérifié, sans défaut trouvé
- Valeur du stock : JSON, XLSX et PDF du rapport, tableau de bord et alertes KPI la retirent sans le droit ; `valorisation` (coût) reste `IsAdminRole`.
- Échéancier et factures : reprise du montant du devis sous verrou ; `apercu_facturer` suit la même règle que le refus ; tranche brouillon franchie seulement avec le droit de suivi et l'en-tête Directeur, tracée ; tranche émise figée.
- Changement de client (D-CHL5-87) : `aligner_partage_portail_chantier` suit B et quitte A.
- Accès de dépannage : retrait borné au rôle posé ; tous les chemins de rôle relus appellent `refus_retrait_directeur`.
- Corbeille : restauration scopée société ; tous les lecteurs de photos de chantier relus filtrent les pièces retirées, sauf l'import GED (défaut 2).
- Calendrier : colonnes technicien, équipe, « Non assigné » ; l'écran lit les colonnes d'équipe (`PlanificationPage.helpers.js::affectation`).
- Échéance modifiable en liste : offerte sur `emise`/`en_retard`/en retard, donc pas sur un brouillon ordinaire.
- Migration `0153_piece_chantier_retiree` : `CreateModel` seul, additive.

## Relu en entier
Tout le diff serveur de production (hors tests, contrats et schéma) ; décisions D-CHL5-70 à 91 ; `breakglass.py` ; `apps/trash` (registry, services, views, permissions, selectors, receivers) ; `pieces_retirees.py` ; `calendrier_interventions.py` ; `migrate_attachments_to_ged.py`. Par extraits : `vente_facturation.py`, `facturation_vente.py`, vue `facture.py`, `synthese_chantiers.py`, `jalon_reception.py`, `jours_reels.py`, `kpi_alertes.py`, `reports.py`.

## PAS relu / PAS vérifié
- Tests : seulement les noms ajoutés ou retirés et les lignes supprimées. Aucun lancé.
- Exemples de contrat (`contract_samples`) et schéma OpenAPI : pas relus, cohérence non jugée.
- Écrans : greps ciblés seulement.
- `documents_vente.py` n'est PAS dans ce diff : ni ce fichier ni ses routes n'ont été relus.
- Retrait d'une pièce utilisée comme photo d'une réserve ou d'une livraison sur un PV déjà signé : non prouvé, ni dans un sens ni dans l'autre.

## FACULTATIF
- « Pose des panneaux finie. Il manque 1 800 » reste lisible : le mot de matériel est cherché dans tout le texte qui précède. Limite écrite dans `test_montants_ecrits.py`.
- `views/intervention.py::supprimer_photo` (et mémo) détruit le fichier avec motif et trace : décision ACHT41, hors lot, à rapprocher de la règle « rien n'est supprimé ».
