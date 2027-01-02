# Relecture croisée du lot 9 (factures, encaissements, avoirs) par la session du lot 7

- Jugé : `origin/l5-ventes/lot9-factures` à `283505e618`, comparé à `origin/main` à `28f51e02bf` (base commune `fc02e14ae5`).
- Joué le 02/01/2027, dans un vrai navigateur, sur deux copies locales (une par version) remplies de la même façon : 236 factures inventées, 93 paiements. Aucune donnée réelle, rien joué en production.
- Trois comptes : directeur (`essai_directeur`), vendeuse (`essai_vente`, rôle Commercial), comptable (`essai_compta` : voir, exporter, encaisser ; ni créer ni modifier les ventes). Le contrôle des avoirs (§ 6) est joué avec `demo_admin`.
- La branche du lot 9 n'a été ni modifiée ni poussée.

## Verdict

**Les chiffres sont justes** : tous les compteurs et montants contrôlés égalent la liste servie par l'API, au centime, et chaque geste d'argent joué déplace les totaux d'exactement son montant.

**Deux régressions à corriger avant la fusion** : la retenue de garantie ne peut plus être libérée (D1) et le nom du client disparaît à l'impression (D2). Les autres défauts existent aussi sur `main`, ou sont d'affichage.

## Défauts, par gravité

| N° | Gravité | Défaut | Sur `main` |
|---|---|---|---|
| D1 | Majeur | Aucun geste n'ouvre plus le formulaire complet d'une facture émise : retenue, conditions, n° de commande client, note, pièces jointes | Non, il s'ouvre |
| D2 | Majeur | « Imprimer » : aucun nom de client, presque aucun titre de colonne | Non pour le client, il est imprimé |
| D3 | Majeur | « Imprimer » une liste de plus de 100 lignes n'en sort que 20, sous un en-tête qui en annonce 226 | Oui, 20 lignes |
| D4 | Majeur | Les factures cochées le restent après un changement d'onglet ; les gestes groupés visent des factures invisibles | Oui, après une recherche |
| D5 | Moyen | « Exporter Excel » ignore l'onglet et les filtres, et n'a aucun montant | Oui (lu dans le code) |
| D6 | Moyen | Une vue enregistrée oublie la recherche et le tri | Oui (lu dans le code) |
| D7 | Mineur | Avec un lien `?facture=`, l'en-tête compte une facture de plus que l'onglet | Non comparable : pas d'en-tête de ce type |
| D8 | Mineur | Chercher une facture annulée dans « Toutes » répond « Aucun résultat » | Non, elle est trouvée |
| D9 | Mineur | À 390 px, des cibles font moins de 44 px | Non comparé |
| D10 | À décider | La balance âgée et l'en-tête des factures donnent deux restes différents sans l'expliquer | Même serveur |

### D1. Retenue de garantie
Geste : ouvrir `/ventes/factures?id=<facture émise avec 1 200,00 de retenue>`.
- `main` : le formulaire s'ouvre ; bouton « libérer la retenue » 1, pièces jointes 1, note interne 1.
- Lot 9 : la fiche latérale s'ouvre ; 0, 0, 0. Elle ne modifie que l'échéance.
- Son menu, lu en entier : Payer en ligne, Générer le PDF, Créer un avoir, Marquer payée, Relancer par WhatsApp, Aperçu UBL, Note de débit, Remettre en brouillon, Pénalités, Abandonner le solde, Retour client, Annuler, Supprimer. Rien n'ouvre le formulaire.
- Dans le code, `libererRetenueFacture` n'est appelé que par `FactureForm.jsx`, et « Éditer » n'est proposé que pour un brouillon.

Conséquence : l'en-tête continue d'annoncer « 1 200,00 MAD de retenues de garantie » sans geste d'écran pour les libérer. L'affirmation du propriétaire du lot est donc **confirmée, et `main` ne fait pas de même**.

### D2 et D3. Impression
Geste : « Exporter », « Imprimer » (joué par l'impression PDF du navigateur, format A4).
- En retard, 71 factures, paysage : 71 références sur 71, montants présents, **0 nom de client** ; seul le titre « Où ça en est » reste. Cause lue : `print.css` masque tous les `button`, or le client et les titres triables en sont devenus.
- Portrait : la référence est coupée à sa première lettre.
- Toutes, 226 factures : 20 lignes imprimées. `main`, 241 factures : 20 lignes aussi, client visible mais colonnes coupées à droite.

### D4. Sélection cachée
Geste : « En retard », « Tout sélectionner » (71), puis onglet « Payées ».
- La barre dit toujours « 71 factures sélectionnées », aucune ligne visible n'est cochée, et « Relancer » ouvre « Relancer 71 factures ? » avec leurs références. Je n'ai pas confirmé.
- `main` : 241 cochées, puis recherche d'une seule facture : toujours « 241 factures sélectionnées ».

### D5. Export Excel
Geste : « En retard » (71 à l'écran), « Exporter Excel ». Le fichier a **236 lignes**, brouillons et annulées compris, et cinq colonnes : Référence, Client, Statut, Échéance, Émise le. Aucun montant ; une facture « En retard » à l'écran y est « Émise ». Il n'a donc ni les lignes ni les totaux de l'écran. Le fichier serveur est identique sur `main`.

### D6. Vue enregistrée
Geste : enregistrer une vue avec recherche et tri (5 factures, 303 432,13), puis la rappeler : 69 factures, 2 845 366,50.

### D7. Lien vers une facture hors de l'onglet
- `?facture=<annulée>` : en-tête 227, onglet « Toutes » 226.
- `?vue=en_retard&facture=<payée>` : en-tête 73, onglet « En retard » 72. Le reste à payer n'est pas faussé, la facture ajoutée étant soldée.

### D8. Recherche d'une annulée
La liste est vide (« Aucun résultat ») pendant que l'onglet voisin affiche « Annulées 1 ». « Toutes » exclut les annulées sans le dire.

### D9. Cibles sous 44 px à 390 px
Champs de recherche (40 de haut), menu « … » (40 de large), retour, précédente et suivante (40 de large), échéance (37×40), « Historique » (40 de haut), fermeture des fenêtres (24 de large), lien de la facture dans Encaissements (87×16).

### D10. Balance âgée
En-tête des factures 6 614 309,65 ; balance âgée 6 573 508,86. L'écart de 40 800,79 est entièrement expliqué : + 1 200,00 de retenue comptée par la balance, − 24 000,79 d'une facture exclue des relances, − 18 000,00 d'une facture contestée. Aucun mot à l'écran ne le dit.

## Point par point

### (1) Compteurs et montants : vu juste
Écran et API sont égaux pour chaque valeur ci-dessous.

| Valeur | Directeur et comptable | Vendeuse (ses ventes) |
|---|---|---|
| Toutes | 224 | 117 |
| En retard | 72, soit 2 931 247,55 | 47, soit 1 899 291,92 |
| À payer | 154, soit 6 658 189,91 | 71, soit 3 045 866,12 |
| Payées / Annulées | 47 / 12 | 23 / 0 |
| Paiements reçus | 93, soit 3 238 284,75 | 46, soit 1 698 503,02 |

Les retenues (1 200,00) sont dites à part. Le tableau par colonnes donne 23 + 59 + 71 + 23 + 48 = 224, le nombre de son en-tête. En défilant la liste, 224 lignes distinctes sont atteintes sur 224.

La page Avoirs, inchangée par le lot, n'affiche aucun montant total : rien à comparer.

### (2) États et mouvements : vu juste
Sur une facture de 129 130,06, sauf mention contraire :

| Geste | Mouvement mesuré |
|---|---|
| Paiement partiel de 30 000,01 | reste à payer − 30 000,01, paiements + 30 000,01, reste 99 130,05, toujours « Émise » |
| Solde payé | « Payée » ; à payer 154 → 153, payées 47 → 48 |
| Ce paiement rejeté | + 99 130,05 dans le reste à payer |
| Saisie annulée | + 30 000,01 dans le reste à payer |
| Avoir partiel | − 43 043,35 ; reste 86 086,71 |
| Facture en retard soldée (43 880,26) | en retard 72 → 71 |
| Échéance mise dans le passé | en retard 71 → 72, total inchangé |
| Note de débit de 100,00 HT | 6 570 156,19 → 6 570 276,19, soit + 120,00 |
| Solde de 4 437,07 abandonné | → 6 565 839,12 ; « Payée », la fiche dit « Abandon de créance » |
| Paiement de 100,10 par la comptable | 97 → 98 paiements, 3 307 165,01 → 3 307 265,11 |
| Paiement de 10,01 par la vendeuse | 2 957 942,51 → 2 957 932,50 |

La balance âgée a bougé des mêmes montants pour les paiements et l'avoir de la facture de 129 130,06. Les deux derniers totaux se mettent à jour sans recharger la page.

### (3) Facture émise : règles vues justes, formulaire complet perdu (D1)
Par l'API, avec les trois comptes, mêmes réponses sur le lot 9 et `main` :
- remise, TVA, client, lignes, suppression, échéance effacée, trop-payé : refusés (409 ; 403 pour la suppression par la vendeuse et la comptable) ;
- statut, référence et date d'émission envoyés directement : 200, mais rien ne change.

À savoir, identique sur `main` et hors du lot :
- la comptable, sans droit de modifier, peut changer par l'API les champs non financiers d'une facture émise (200) ;
- elle peut créer une facture (201) et un avoir ;
- un avoir envoyé par l'API avec une liste de lignes **vide** crée un avoir **total** : la facture passe à « Payée », reste 0,00.

### (4) Filtres, tri, vues
- Juste : brouillon 23, émise 82, partielle 46, à relancer 69 ; les quatre colonnes triables dans les deux sens ; recherche par montant (`107511,30`, `107511.30`, `107511`).
- Juste, Encaissements : chèque 23 et 479 639,87 ; période 53 et 1 467 716,85 ; client 5 et 31 793,59.
- Faux : D6, D7, D8.

### (5) Exports
- Juste : journal des ventes et export comptable de décembre, 83 factures et 4 226 077,55 TTC (HT 3 521 731,31, TVA 704 346,24), comme la liste hors brouillons et annulées. Identique sur `main`. Fichiers demandés par l'API, pas par les fenêtres de l'écran.
- Juste : PDF d'une facture, total 19 389,40, déjà payé 1 000,00, reste 18 389,40, comme la liste.
- Faux : D2, D3, D5.

### (6) Les constats laissés par le propriétaire
1. **Relevé importé deux fois, réponse 200 : vrai, sans conséquence, pareil sur `main`.** Premier import : 201, un paiement de 1 000,00. Second : l'aperçu dit « Déjà importée » et le bouton est éteint ; forcé par l'API, 200, 0 créé, 1 ignoré. La facture garde un seul paiement. Le contrôle P2.3 échoue sur les deux versions parce qu'il attend un 409.
2. **Annuler un avoir, 409 « Stock insuffisant pour ressortir » : vrai, pareil sur `main`.** Il ne concerne que l'avoir d'une facture annulée, quand l'article n'est plus en stock :
   - départ 0 : facturé → −1, facture annulée → 0, annuler l'avoir → **409** ;
   - départ 5 : 4, puis 5, puis annuler l'avoir → 200, stock 4 ;
   - avoir partiel de 18 827,93 annulé depuis la page Avoirs → 200, reste 18 827,91 → 37 655,84.

   Incohérence à trancher : la vente passe le stock en négatif, mais sa restauration le refuse. P4.2 échoue sur ce refus dans les deux versions ; P4.3 y échoue aussi, sur une comparaison de texte que je n'ai pas analysée.
3. **Formulaire complet d'une facture émise : vrai, et propre au lot 9** (D1).

### (7) Mise en page
Joués à 1440 et 390 px, clair et sombre : liste, fiche, Encaissements, « Noter un paiement », import de relevé, Avoirs, Relances. Débord horizontal de la page : 0 px partout. À 390 px, le tableau des avoirs défile dans son cadre et sa colonne Motif est coupée (page inchangée par le lot). Cibles : D9.

### (8) Erreurs
Sur les parcours au calme : aucune erreur de console et aucun 4xx ou 5xx non provoqué. Deux 500 sont apparus dans un passage, sur des adresses étrangères au lot, pendant que ma base locale refusait des connexions (« too many clients ») ; absents du passage refait.

## Hors du lot : journal d'audit cassé par des connexions simultanées
Le contrôle ASUP13 a échoué sur la copie du lot 9 (« chaîne valide avant ») et passé sur `main`. **Le lot 9 n'y est pour rien** : refait avec le code du lot 9 sur une base saine, il passe. La cause est dans `apps/audit/recorder.py` : deux écritures simultanées lisent la même dernière ligne. Reproduit sur `main` : chaîne valide sur 609 lignes, puis trois salves de quatre connexions simultanées, et la vérification casse à la ligne 612. À transmettre au propriétaire de l'audit.

## Non joué
- Envoi réel d'e-mails et de WhatsApp, paiement en ligne, télédéclaration, aperçu UBL.
- Confirmation des gestes groupés ; export de plus de 2 000 lignes, préparé en arrière-plan.
- Vrai téléphone (390 px simulés) ; autre navigateur que Chromium.
- Vues enregistrées et export Excel de `main` à l'écran : code lu seulement. Tailles des cibles de `main` : non mesurées.
- Page Relances : mise en page et erreurs seulement, pas ses montants.
- Intégration continue et suites de tests automatiques du lot 9 : non lancées ici.
