# Lot 5 de Ventes, l'éditeur de devis — état et gestes à jouer à l'écran

Dernière écriture : 01/01/2027 (UTC), session cloud, branche `l5-ventes/lot5-editeur`, `origin/main@778b48f9a10` fusionné
dedans (`89b7638d2db`). Aucune PR (choix de la campagne). Écran seul : aucun fichier serveur, calcul solaire ni PDF changé.
Fichier à part de `../ETAT.md` (campagne), que le poste tient : pas de conflit entre les lots.

## Ce qui est prouvé, et comment
- Tests d'écran (vitest) et douze essais au navigateur (quatre gestes à 390, 1024 et 1440 px), **avec un serveur simulé**.
- **Pas vérifié : le vrai serveur.** Aucun des gestes ci-dessous n'a été joué sur l'ERP d'essai. C'est le but de cette liste.

## Avant de commencer
- Servir cette branche sur la pile de revue, compte commercial `anon_*`, même compte tout du long (sauf geste 9).
- Largeurs : 1440, 1024 et 390 px pour les gestes 1 et 2 ; 1440 et 390 pour 3 à 5 ; 1440 pour le reste.
- Les brouillons de saisie vivent dans le navigateur (`localStorage`, clés `taqinor:draft:devis…`). Garder le MÊME contexte
  de navigateur pendant un geste ; en ouvrir un neuf entre deux gestes.
- Écran : « Nouveau devis » = `/ventes/devis/nouveau` ; depuis un lead = `?lead=<id>` ; édition = `?edit=<id>`.
- Un avertissement connu peut demander un second clic (écart avec la facture du lead, lignes sans produit) : ce n'est
  pas un défaut du lot.

## Gestes

| # | Devis qu'il faut | Gestes | Ce qu'on doit voir |
|---|---|---|---|
| 1. Un bouton, total toujours là | Résidentiel, **brouillon, une option, 39 lignes** (sinon en ajouter : Entrée dans la quantité de la dernière ligne en crée une ; enregistrer) | Ouvrir en édition, défiler du haut au bas. Refaire sur un nouveau devis | Un seul bouton : « Enregistrer les modifications » (création : « Créer le devis »). Il reste à l'écran avec « Total TTC, N lignes », N = lignes comptées (quantité > 0, sans titre ni note). À 390 px, les deux sont dans une bande en bas, sans défilement horizontal |
| 2. Entrée sur toutes les lignes | Le même, 39 lignes | Cliquer la 1re quantité, appuyer sur Entrée 38 fois | Le champ actif passe à la ligne suivante, jamais caché sous la barre, l'en-tête ou la bande. Rien n'est enregistré |
| 3. Nom du total | Résidentiel, **brouillon, deux options** (sans et avec batterie) | Ouvrir ; changer l'option recommandée | « Total TTC sans batterie » ou « Total TTC avec batterie ». Le montant est celui de cette option dans la liste et le PDF |
| 4. Session expirée | Résidentiel, **brouillon** existant | Mettre 11,5 en quantité ; faire répondre 401 aux écritures (ou effacer les cookies de session) ; enregistrer ; se reconnecter ; rouvrir le devis | « Votre saisie de HH:MM a été retrouvée sur cet appareil et remise en place. » 11,5 est là, sans arrondi. Enregistrer, recharger : plus de bandeau, 11,5 gardé |
| 5. Création à moitié faite (le défaut grave) | **Aucun devis** : un lead résidentiel avec des factures, sans devis | Créer depuis `?lead=<id>` en faisant répondre 400 à `PATCH …/etude-params/` ; changer une quantité ; recharger la même adresse | Avant : message que l'étude n'est pas enregistrée. Après : « Le devis DEV-… est déjà créé : vous le continuez ici. », la quantité changée, bouton « Enregistrer les modifications ». Lever le 400, enregistrer. **Le lead porte UN seul devis** |
| 6. Réponse de création perdue | **Aucun devis** : un autre lead, même type | Laisser `POST …/devis/atomic/` arriver au serveur mais couper sa réponse (Playwright : `route.fetch()` puis `route.abort()`) ; recharger ; changer une quantité ; « Créer le devis » | **Un seul devis**, avec la quantité changée. C'est le geste qui dépend le plus du vrai serveur (même clé, même demande) |
| 7. Commencer un autre devis | La suite du geste 5, **avant** d'enregistrer (le rejouer sur un autre lead) | « Commencer un autre devis », confirmer | Écran de création neuf. Le premier devis reste dans la liste. Recharger : le bandeau ne revient pas |
| 8. Devis parti entre-temps | Le devis créé à moitié du geste 5, passé à **envoyé** depuis un autre navigateur | Revenir sur la même adresse `?lead=<id>` dans le premier navigateur | Écran de création neuf ; le devis envoyé n'est ni rouvert ni modifié |
| 9. Modifié par quelqu'un d'autre | **Brouillon**, ouvert par deux comptes | A tape sans enregistrer ; B change et enregistre ; A recharge | « Brouillon local ignoré : ce devis a été modifié depuis. » La version de B est affichée, rien n'est écrasé |
| 10. Repartir de zéro, annuler | **Brouillon** existant | a) Taper, attendre 2 s, recharger, « Repartir de zéro », confirmer. b) Taper, « Annuler », « Abandonner », rouvrir | a) La dernière version enregistrée. b) Aucune saisie ne revient |
| 11. Tout au clavier | **Aucun devis** : un client existant, deux produits avec prix | Sans souris : Tab jusqu'au client, Entrée, taper le nom, Entrée ; de même pour les produits ; quantités ; Ctrl+S (une seconde fois si des lignes sans produit sont annoncées) | Le repère de position se voit à chaque pas. Le devis est créé avec ces lignes |
| 12. Devis envoyé | **Envoyé** | Ouvrir en édition, changer un prix, Ctrl+S | Bandeau « Devis envoyé », statut toujours Envoyé, prix gardé au centime |
| 13. Du lead à WhatsApp | **Aucun devis** : un lead résidentiel prêt pour un devis automatique, avec téléphone | Fiche du lead : « Devis automatique », « Envoyer », « WhatsApp », puis l'envoi dans WhatsApp (ne pas envoyer) | 4 clics, aucun champ, adresse de la page inchangée |
| 14. Les autres marchés | **Commercial**, **industriel** et **agricole** : un brouillon chacun | Noter total et chiffres d'étude ; ouvrir, changer un prix, recharger avant d'enregistrer ; enregistrer | La saisie revient. Le total suit le prix. Le PDF montre les mêmes chiffres que l'écran |

À relever pendant tout le parcours : erreurs de console, réponses 4xx/5xx non provoquées, toute valeur tapée qui change
seule, toute marge ou prix d'achat hors du générateur.

Les gestes 5 à 8 créent des devis : ERP d'essai seulement, jamais le vrai.

## Laissé aux autres lots
- Lot 11 : interrupteur des raccourcis globaux à une touche (`ShortcutsProvider`) ; encaisser au clavier (avec le lot 9).
- Pas attribué, à décider par le poste : l'en-tête dit la référence et non le nom du client ; « saisie gardée à HH:MM » n'est qu'au rail,
  donc plus bas au téléphone ; une saisie locale n'a pas d'âge maximal ; les onglets et le bloc HT / TVA de la maquette ne
  sont pas ajoutés.

## « Rejeu 25 » (`DevisGeneratorPaybackMoteur.test.jsx`)
Le fichier passe (32 sur 32) sur cette branche après fusion ET sur `origin/main@778b48f9a10`, avec des paquets conformes au
`package-lock.json`. Le rouge du critique n'a pas été reproduit ici ; sa cause exacte n'est pas établie.
