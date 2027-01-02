# L5 Ventes — lots 7 et 8 (`l5-ventes/lot7-liste-devis`) : état

- **Relances / Impayés au téléphone : retiré de cette branche le 02/01/2027**, à la demande du poste. La version retenue est
  celle du lot 9 (`l5-ventes/lot9-factures`, 31cb728927, classe `cartes-telephone`). `RelancesPage.jsx` est revenu à
  l'identique de `main` et le test `RelancesPage.telephone.test.jsx` est supprimé ; la feuille de style partagée du
  téléphone n'avait pas été touchée ici.
- **Adresse e-mail du client** : vide dans la réponse des devis pour un rôle qui ne peut pas lire la fiche client et ses
  coordonnées ; `client_a_email` (oui/non) pour tous. Preuve : `test_lot7_email_client_par_role.py` (huit rôles).
- **Note d'historique après un e-mail** : `GET ventes/devis/<id>/historique/` et la réponse de `noter/` servent
  « envoyé (adresse masquée) » à un rôle qui ne peut pas lire la fiche client ; même règle pour l'échec d'envoi, pour
  « Réponse email reçue de … » et pour l'adresse du client tapée dans une note. Rien n'est réécrit en base.
- **Fil du lead** : la note d'envoi y est « Devis … envoyé par email », déjà sans adresse.
- **Reste à faire hors de ces fichiers** : le journal d'activité et son export Excel
  (`apps/reporting/insights.py::audit_log`, fichiers de la session Reporting) servent la note telle quelle ; la fonction
  à y appeler est `apps.ventes.serializers_apercu.note_sans_adresse`. Le fil d'e-mails d'une facture
  (`factures/<id>/emails/`, `to_email`) suit une autre vue, dans `apps/facturation` : non touché.
