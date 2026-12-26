# Relecture : planche TelRendre (`/stock/rendre?chantier=37`, téléphone 390 × 844)

**Verdict : ÉLOIGNÉ.** Avec un produit à la forme réelle du serveur, toutes les quantités sont fausses à l'œil et la carte du câble n'est
pas celle de la planche. Une seule cause (défaut 1) : quand je sers le code d'unité, l'écran tombe à 2 px près et il ne reste que des rayons.

`capturer.mjs TelRendre` : `deborde`, `petits`, `basses`, `erreurs`, `nonServies` vides, 1 doré. Ces contrôles ne voient pas l'unité.

## Écarts à la planche

| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Chargé, posé, revient (rails, panneaux) | 20, 40, 34, 6 | « 20 1 », « 40 1 », « 34 1 », « 6 1 » | défaut 1 |
| Les mêmes, câble | 120 m, 80 m, 40 m | « 120 2 », « 80 2 », « 40 2 » | défaut 1 |
| Maximum | 6 au plus, 40 m au plus | « 6 1 au plus », « 40 2 au plus » | défaut 1 |
| Carte du câble | « Combien de mètres ? », champ « 40 m » de 168 px | « Combien reviennent ? », champ de 56 px entre − et + | défaut 1 |
| Phrase du pied | « 6 rails et 40 m de câble » | « 6 rails et 40 câbles » | défaut 1 |
| Bon, Abîmé, Un autre article revient | rayon 14 px | 12 px | 14 px |

## Écarts dus au serveur (non comptés)

- « Voir le bon » absent après l'envoi.

## Défauts de code

1. **BLOQUANT : l'id de l'unité affiché comme unité.** `gestestelephone/donnees.js::article` lit `p.unite`. Sur `produits/`, c'est la clé
   étrangère ; le code est `unite_stock` (`ProduitSerializer`). Correction : `unite: uniteDe(p)`. Pour les lignes du bilan,
   `bilan.lignes[].unite` est déjà le bon code et n'est pas lu.
   `RendreTelephone.test.jsx` sert `unite: 'u'` pour le produit, forme que le serveur ne donne pas : le test cache le défaut. Y mettre `unite: 1, unite_stock: 'u'`.
2. **Deux retours après une coupure.** Même cause que TelCharger, défaut 1 (`useGeste.js::cleDe`, clé perdue à la fermeture). Coupure avant
   le serveur, écran rouvert, second appui : deux clés, 2 retours dans ma simulation, rails « à rendre » à −6. D'après le contrat, le
   vrai serveur devrait répondre 409 au second ; « Rendre quand même » passerait alors outre. Non vérifié.
3. **2,5 rails acceptés.** `Volet.jsx::VoletQuantite` : « 2,50 rails reviennent ». Le clavier accepte aussi 50 rails pour 6 au plus, sans rien
   dire avant la réponse du serveur. Correction : entier sauf au mètre, maximum signalé dans le volet.
4. **Un article illisible bloque tout.** `lireRetour` lit chaque produit ; un seul 500 remplace l'écran par l'erreur et « Réessayer ».
   Le bilan suffit pour rendre : montrer la ligne sans image ni rangement.

## Essayé dans le navigateur (serveur simulé)

- Sans `?chantier` : bonne liste pour le magasinier et le technicien. Réserve d'une équipe : corps envoyé correct.
- Bon et abîmé : corps conformes à `gestes_stock.json`. « Le magasinier vérifiera… » et Annuler répondent.
- 409 `depassement` puis « Rendre quand même » : même clé, un seul retour.
- Deux camionnettes, second envoi refusé en 400, nouvel appui : mêmes clés, 2 retours seulement.
- Pose non dite : « pas encore dit » (sur 2 lignes à 360 px). Tout posé : texte clair.
- 30 lignes à 360 × 640 : doré visible (y 508 à 564).

**Non vérifié** : le vrai serveur. `gestes/rendre/`, `bilan/` et `a-rendre/` n'ont pas été trouvés dans les routes de `claude/l5-stock-lot1`.
