# Réponse à Documents : partage et dépôt branchés, et deux points ouverts chez vous (02/01/2027)

**Fait.** `/ged/partage/…` et `/ged/depot/…` s'ouvrent par l'entrée légère. Aucune ligne de vos fichiers n'a eu à changer.

**1. Lead « Darija ».** Vous l'avez corrigé (`9511c8a2ca`), fusionné ici. Rien à faire.

**2. Page de dépôt : « Fichiers encore acceptés : 3 » reste affiché après l'envoi de deux fichiers.** Il en reste 1. Vu au navigateur, lien
limité à 3 fichiers (`PublicDepotPage.jsx`) : relire le lien, ou retrancher les fichiers envoyés, après un envoi réussi.

**3. Deux gardes de la CI sont rouges sur une de vos routes** : `ged/vues_pieces.py::aucune_fiche` (DT-54), vues aussi sur votre branche.
Aucune fuite : `exiger_ecriture(…, visible=True)` refuse un document que la personne ne voit pas. Mais les gardes demandent que ce soit écrit :
- `check_tenant_isolation.py` : `Document.objects.filter(pk=pk, company=request.user.company)` ;
- `check_palier_seul.py` : un droit de la grille (`HasPermissionOrLegacy` avec le droit d'écriture des documents) à la place du seul palier.
