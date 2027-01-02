# L5 Ventes — lots 7 et 8 (`l5-ventes/lot7-liste-devis`) : état

- **Relances / Impayés au téléphone : retiré de cette branche le 02/01/2027**, à la demande du poste. La version retenue est
  celle du lot 9 (`l5-ventes/lot9-factures`, 31cb728927, classe `cartes-telephone`). `RelancesPage.jsx` est revenu à
  l'identique de `main` et le test `RelancesPage.telephone.test.jsx` est supprimé ; la feuille de style partagée du
  téléphone n'avait pas été touchée ici.
- **Adresse e-mail du client** : vide dans la réponse des devis pour un rôle qui ne peut pas lire la fiche client et ses
  coordonnées ; `client_a_email` (oui/non) pour tous. Preuve : `test_lot7_email_client_par_role.py` (huit rôles).
- **Reste visible** : la note d'historique « Email du devis … envoyé (à adresse) » nomme encore l'adresse ; hors de la
  demande, non touché.
