# Demande à la session Ventes : prévenir quand le devis part incomplet

Décision du fondateur, 02/01/2027 : **prévenir, jamais bloquer**. Rien n'est changé dans `apps/ventes/` ni dans les écrans Ventes.

**Déjà servi par Paramètres** : `apps.parametres.selectors.manques_du_devis(company)`. Il rend l'ICE, le téléphone et le logo encore vides, chacun avec `cle`, `libelle`, `raison`, `onglet`, `champ` ; une liste vide quand rien ne manque. Aucune valeur de réglage n'est rendue.

**Ce qui manque** : un commercial ne lit pas `GET parametres/reste-a-regler/` (403, voulu). Ventes joint donc la liste à une réponse que l'écran d'envoi lit déjà, par exemple sous `manques_societe`.

**À l'écran d'envoi** (e-mail et WhatsApp), au-dessus du bouton, une seule ligne :

> Ce devis part sans ICE ni logo.

- Pour qui a `parametres_modifier` : un lien « Compléter » vers `/parametres?onglet=<onglet>#<champ>` du premier manque. Pour les autres : « Le Directeur peut les compléter dans Paramètres. »
- Le bouton « Envoyer » reste actif, sans clic de plus.

**Acceptation**
1. Société sans ICE ni logo : la ligne cite les deux, l'envoi part.
2. Société complète : aucune ligne.
3. Commercial : il voit la ligne, sans le lien.
4. Lecture des manques en échec : l'envoi part, sans ligne fausse.
5. À 390 px, la ligne et le bouton tiennent sans défilement de côté.
