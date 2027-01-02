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

## Première revue d'écran du poste (02/01/2027)

- **Un seul montant par devis** : la ligne, le panneau, le menu, le total de l'en-tête, le tri « Total TTC » et les cartes
  lisent `total_affiche` — l'option signée quand elle est connue, sinon l'option que le document met en avant (avec
  batterie en résidentiel, règle du 25/08/2026 ; sans batterie en commercial et industriel). Signé : ce montant seul.
  Pas signé, deux options : l'autre option en petit, dessous. La règle est écrite à côté du total.
- **Totaux rangés** : un total absent ou périmé n'est plus jamais additionné ; le montant vient du noyau
  (`Devis.total_ttc`), sans appel au moteur du PDF. Un devis est « en attente » dès que son empreinte a bougé : le devis,
  ses lignes, ses produits, son client, la société, ou le CODE de `ventes`, `core`, `parametres` (donc chaque déploiement
  qui le touche les remet tous en attente).
- **Pourquoi 712 restaient en attente** : le balayage (toutes les 10 min, file `scheduled`) calculait tout avant d'écrire
  quoi que ce soit ; au-delà de 600 s la tâche était tuée, rien n'était gardé, et elle repartait de zéro. Elle écrit
  maintenant par paquets de 50, s'arrête d'elle-même à 7 min et reprend la suite au passage suivant. Une pile sans
  worker ni beat sur la file `scheduled` ne range rien du tout, mais les montants y restent justes.
- **Modifier l'en-tête d'un devis** (note, validité) périmait son total sans le ranger : il est rangé juste après.
- **Cartes et option batterie** : mêmes devis que la liste (ni version remplacée, ni vieux brouillon, ni brouillon rangé).
- **Synthèse** : elle ne dépend d'aucun filtre ; elle n'est plus relue à chaque clic (une minute, ou après un geste).
- **Aperçu du PDF** : demande le format que le dialogue présélectionne (une page sans onduleur) et le nomme.
