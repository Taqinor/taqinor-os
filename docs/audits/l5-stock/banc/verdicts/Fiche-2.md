# Fiche (article, bureau 1440 × 900) : seconde relecture

**Verdict : FIDÈLE.** Tête relue : 9a362e2673. Aucun défaut bloquant, cinq défauts de justesse non bloquants.

Recapture : identique octet pour octet à `captures/Fiche.png` ; ni débordement, ni texte trop petit, ni route non servie, un seul doré.
Mesure planche / réel, texte par texte et carte par carte : aucune position à plus de 2 px, aucune taille, graisse ou couleur différente
sur les textes appariés ; les textes découpés autrement dans le code ont été rapprochés par leur position (écart de 0 à 2 px).
Seul texte différent : 0414 « libre » au lieu de « libre, rendu le 11 déc. » ; la date n'est pas servie, écart du serveur, bien omis.

## Défauts du premier verdict

| Défaut | État | Preuve (navigateur, serveur simulé) |
|---|---|---|
| « Libérer » absent | corrigé | 4 boutons, à la place de la planche |
| « Prix d'achat » sans « moyen » | corrigé | « Prix d'achat moyen 7 850 DH » |
| Numéros absents de l'historique | corrigé à l'écran | « 0414 · par Youssef » ; voir l'écart serveur plus bas |
| 1. 1180 × 820 illisible | corrigé | historique 292 px (100 avant), ligne d'accès entière, « Commander » et sa note visibles, rien hors de la fenêtre ; 319 px à 1280, 342 à 1366 |
| 2. Rendu au fournisseur compté en stock | corrigé | « En stock 4 », « rendu au fournisseur » |
| 3. Égalité fausse | corrigé | « 5 en stock − 4 promis − 1 mis de côté = 0 disponible » ; égalité absente si le champ n'est pas servi ou si le compte ne tombe pas juste |
| 4. « Régler » | corrigé | curseur dans `pf-seuil`, visible, à la souris et au clavier |
| 5. « Sous le seuil » à égalité | corrigé | « Au seuil : 1 pour un seuil de 1 » |
| Mineur : « posé » pour une vente au comptoir | corrigé | « sorti » |

## Défauts restants, non bloquants

1. **Après « Libérer », un « Annuler » qui échoue ne peut plus être refait.** `fichearticle/Promis.jsx:33` : `setSuite({ refus })` efface
   `{ libere }`. Reproduire : Libérer Villa Idrissi, couper le réseau, « Annuler ». On lit « Vérifiez le réseau, puis réessayez », mais le
   bouton a disparu et le chantier n'est plus dans la liste : la promesse reste levée. Même effet sur un 409.
   Correction : garder `libere` à côté de `refus` ; la clé stable déjà prévue servira alors.
2. **Annulation gardée hors réseau : l'écran ne suit pas l'envoi.** `fichearticle/Historique.jsx:63`. Reproduire : ligne `mouvement-77`,
   couper, « Annuler », rétablir. L'envoi repart une fois, avec la même clé (bien), mais aucune relecture : la ligne repropose « Annuler »
   et les quantités restent celles d'avant. Si le serveur refuse (409), la raison n'est écrite nulle part : l'écran ne lit pas `refuses`.
   Correction : relire quand l'envoi quitte `gardes` ; montrer le refus. Aucun test ne couvre ce chemin.
3. **« Annuler » suit le mauvais droit.** `FicheArticle.jsx:67` passe `stock_mouvement` ; le serveur (`services_annulation.py`, lot 1) exige
   `stock_magasin`, ou d'être l'auteur du geste. Le rôle livré Technicien a le premier sans le second : il voit « Annuler » sur le geste
   d'un autre et reçoit un refus, écrit clairement. À l'inverse, `stock_magasin` seul ne voit pas le bouton.
4. **Unité fausse sur un article au mètre.** `fichearticle/Promis.jsx:57` et `:85` : câble promis 360 m, l'en-tête dit « 360 unités » et les
   lignes « 90 » sans unité. Correction : `quantite(n, uniteDe(produit))`.
5. **1180 × 820, nom de chantier long.** `styles/stock/79-fiche-l5.css:68` et `:149` : ligne fixe de 56 px alors que le nom et le détail
   passent chacun sur deux lignes ; les textes de deux chantiers se chevauchent. Reproduire : « Résidence Al Andalous Extension Nord,
   bâtiment 0 ». Correct à 1280 et 1440. Correction : `min-height`.

## Éprouvé sans défaut

- « Libérer » : visible avec `stock_magasin`, absent sans ; confirmation ; un seul POST au double clic ; même clé après un 500 ; hors réseau,
  message et rien de gardé ; « Annuler » réussi envoie `reserver` une fois.
- Prix d'achat moyen : absent pour Omar et Youssef, même si le serveur l'envoyait à Omar ; ligne absente si `cout_moyen` n'est pas servi,
  « à renseigner » s'il est nul.
- 1180 × 820, 1280 × 800 et 900, 1366 × 768, 1440 × 820 et 900, avec 4 et 30 lignes : les listes défilent dans leur carte.
- `FicheArticle.test.jsx` : 12 tests sur 12.

## Écart du serveur (hors lane)

`selectors_journal.py::_ligne_mouvement` (lot 1) ne passe pas les numéros de série : en réel, Pose et Entrée diront seulement « par Youssef ».
Le banc les sert comme des gestes et ne le montre pas. Lu dans le code, non exécuté.

## Non vérifié

Serveur réel, caméra, contenu des onglets de la fiche complète, pages d'arrivée des liens.

## Optionnel

« gardée sur le téléphone » se lit aussi sur le bureau. Le banc sert `prix-fournisseurs` en page et non en liste : « Régler » y fait planter
le formulaire, ce que le vrai serveur ne fait pas (il rend une liste).
