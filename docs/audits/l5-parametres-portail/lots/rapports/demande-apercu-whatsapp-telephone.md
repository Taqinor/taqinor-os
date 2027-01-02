# Demande : l'aperçu WhatsApp sort de l'écran au téléphone (02/01/2027)

`frontend/src/components/ApercuWhatsAppDialog.jsx`, partagé par les relances, la fiche client, les factures et le portail.
À 390 px, l'adresse d'un lien public n'a pas d'espace : elle élargit la boîte, et le message et les boutons passent sous le bord droit.

À changer : sur le `<pre>` et sur le paragraphe « Lien public », `break-words` devient `[overflow-wrap:anywhere]` (il compte dans la largeur
minimale de la grille, `break-words` non). À voir ensuite à 390 px avec un vrai lien de suivi.
