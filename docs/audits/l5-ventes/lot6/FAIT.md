# Ventes L5, lot 6 : « À faire » et le menu

- [x] L5V-601 Serveur, `GET ventes/a-faire/` : trois groupes en un appel. Nouveau fichier car : `backend/django_core/apps/ventes/tests/test_a_faire.py` ; le sélecteur et la vue sont des modules neufs. Exclusion : un devis dont le lead a une touche À FAIRE dans la file du CRM.
- [x] L5V-602 Page « À faire », quatre états, gestes existants. Nouveau fichier car : `frontend/src/pages/ventes/AFairePage.test.jsx` ; l'écran est neuf, les tests des écrans remplacés partent avec eux.
- [x] L5V-603 « Il a dit non » depuis la page : motif facultatif, les cinq plus utilisés d'abord, « Je ne sais pas » (D-VENTES-5). Testé dans le fichier de L5V-602.
- [x] L5V-604 Menu Ventes avec « Plus », pastille, barre du téléphone. Nouveau fichier car : `frontend/src/components/layout/menuVentes.test.jsx` ; le comportement porte à la fois sur `Sidebar` et `BottomTabBar`.

## À savoir pour la fusion

- Retirés, remplacés par « À faire » (D-VENTES-1) : `VentesCockpit.jsx`, `DevisActionBoardPage.jsx` et leurs tests. Leurs adresses y mènent. La carte « Chantiers à facturer » du cockpit n'a pas d'équivalent sur la page ; `getChantiersAFacturer` n'a plus d'appelant.
- Gardé : l'endpoint `devis/action-requise/`.
- Un devis relancé quitte la page trois jours, puis y revient sans réponse. Une facture en retard y reste jusqu'au paiement. Une facture contestée ou exclue des relances n'y figure pas.
- « Voir la liste » ouvre `/ventes/devis?statut=…` et `/ventes/relances` : les comptes peuvent différer de la page tant que les lots 7 et 9 n'ont pas leurs filtres.
