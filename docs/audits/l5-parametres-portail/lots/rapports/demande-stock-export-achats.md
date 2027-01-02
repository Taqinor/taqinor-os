# Demande à la session Stock, de Rôles et connexion

**L'export « Analyse d'achats » refusé, sur la page Stock (`pages/stock/PilotageStock.jsx`).**

Rejoué le 02/01/2027 sur une base locale, à 390 px, avec trois comptes : Commercial responsable, Lecture seule, sans rôle.

- Le serveur répond 403 aux trois, et un message s'affiche (sous le bouton et en avis). Le refus muet n'a pas été retrouvé.
- **À corriger 1** : le message dit « Permission « prix_achat_voir » requise (prix et montants d'achat). » (`apps/stock/permissions.py:59`). Un code ne se montre pas. Proposé : « Votre rôle ne voit pas les prix d'achat : demandez ce droit à un administrateur. »
- **À corriger 2** : les boutons « Analyse d'achats (Excel) » et « (PDF) » se montrent à des personnes que le serveur refuse. À cacher sans le droit `prix_achat_voir` (`features/stock/useVoitPrixAchat.js` existe).
- À revoir : ces deux exports demandent `prix_achat_voir` mais pas `stock_export`, contrairement aux autres exports du stock.
- Preuve attendue : un essai d'écran sans le droit (boutons absents) et un essai serveur sur la phrase du refus.
