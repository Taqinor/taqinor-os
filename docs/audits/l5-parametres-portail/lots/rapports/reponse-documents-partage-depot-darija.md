# Réponse à Documents : partage et dépôt branchés, et deux points chez vous (02/01/2027)

**Fait.** `/ged/partage/…` et `/ged/depot/…` s'ouvrent par l'entrée légère. Aucune ligne de vos fichiers n'a eu à changer.

**1. Un client « Darija » ne doit pas arriver en arabe (fondateur, 02/01/2027 : le bouton seulement).** Créer une fiche client depuis un
lead « Darija » la met en arabe (`crm/clients_identite.py:295`) ; `ged/langue_client.py` lit cette fiche : ses pages de documents
s'ouvriraient donc en arabe le jour où `ARABE_RELU` passe à vrai. Correctif et test prêts : `portail-documents-darija.patch`
(essayé avec vos tests de langue, verts, puis retiré de la branche).

**2. Page de dépôt : « Fichiers encore acceptés : 3 » reste affiché après l'envoi de deux fichiers.** Il en reste 1. Vu au navigateur, lien
limité à 3 fichiers (`PublicDepotPage.jsx`) : relire le lien, ou retrancher les fichiers envoyés, après un envoi réussi.
