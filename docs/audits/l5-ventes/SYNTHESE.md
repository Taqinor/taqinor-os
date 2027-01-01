# Synthèse de la recherche : module Ventes (01/01/2027)

Ce document décide quoi construire, quoi refuser, et dans quel ordre. Il ne change aucun écran.

**Comment lire les preuves**
- `P` = mesure de production (`usage-prod.md`). `C` = lu dans le code (`usage-ecran-par-le-code.md`, `causes-racines.md`). Un constat `C` n'a pas été vu à l'écran.
- `F1`, `F2`, `F3`, `V1`, `V2`, `E1`, `B1` = premier tour de recherche, avec le numéro du constat. Sans mention, il est confirmé par `recherche/r1/CONTRE-VERIFICATION.md`. « (partiel) » = repris dans sa version corrigée.
- `R2-…` = second tour. **Aucun de ces constats n'est encore contre-vérifié** : ils portent « à c.-v. » et aucune ligne gardée ne repose sur eux seuls.
- « Cible » = chiffre que je propose ici. Ce n'est pas une mesure.
- Les nombres de clics et les tailles de texte viennent du code, pas d'un essai à l'écran.

**Fichiers lus** : usage, tour 1, contre-vérification, tour 2, `tri.md` et `causes-racines.md` (arrivés pendant la rédaction, lus en entier). **Code relu** : pastille de statut, puces de la ligne de devis, cockpit, « Action requise », onglet devis de la fiche lead, refus, facturation.

---

## A. Notre usage aujourd'hui

1. 329 devis créés en 90 jours, 183 envoyés, 8 acceptés (2 %), 112 expirés (34 %), 145 restés brouillons (44 %). `P`
2. Sur 5 jours de journal, 964 appels viennent de la fiche lead, 4 des Paramètres, 2 du cockpit Ventes. **On travaille les devis depuis la fiche lead.** `P`
3. Sur ces 5 jours, la liste des devis n'a donné que 7 appels, tous en échec, et la liste des factures un seul. Période courte et de fin d'année : à re-mesurer. `P`
4. Préparer un devis est déjà rapide : 5 minutes en médiane entre création et envoi. `P`
5. Le temps part dans les attentes : enregistrer les lignes prend 11 s en médiane et 41 s dans les cas lents. Ouvrir le PDF prend 11 s. L'aperçu monte à 20 s. `P`
6. Le client attend aussi : 3,7 s pour les données de sa page, 12 s pour son PDF. `P`
7. 38 devis envoyés sur 183 (21 %) n'ont jamais été ouverts. Parmi les expirés, 94 avaient été ouverts. `P`
8. On corrige le devis envoyé sur place : 102 corrections sur 64 devis. Les versions servent peu (7 devis). `P`
9. 143 brouillons ont plus de 14 jours. 85 devis ont été refaits moins de 24 h après le précédent du même lead. `P`
10. 24 factures en tout, dont 15 annulées. 9 paiements, dont 8 virements, tous saisis par le directeur. `P`
11. Zéro bon de commande en 90 jours, 3 en tout. `P`
12. 1 refus saisi en 90 jours. 24 acceptations annulées. 895 notes automatiques « à facturer » sur 13 devis. `P`
13. 11 e-mails en échec sur 21, dont 10 sans adresse. `P`
14. **Jamais servis (0 ligne)** : modèles de devis, listes de prix, commissions, paliers de remise, remises en banque, promesses de paiement, avenants, proformas, lots, dossiers réglementaires, et d'autres. `P`

---

## B. Les trois axes

### B1. Fonctions

| | |
|---|---|
| **Ce que font les meilleurs** | Ils trient les devis par ce qu'il faut faire : expire bientôt, en attente (HubSpot, F1-1), envoyé jamais ouvert, ouvert (PandaDoc, F1-10). Ils gardent la date de la dernière relance sous les yeux (Sellsy, F3-4). Ils montrent le reste à facturer à côté du devis (Sellsy, F3-12). Ils empêchent deux brouillons de facture à la fois (Pennylane, F3-9). |
| **Ce que nous faisons** | Beaucoup de fonctions, peu utilisées. La relance du client est déjà portée par la file du CRM. Ventes a en plus un cockpit sans liste, une page « Action requise » et une page « Relances / Impayés ». La liste des devis montre déjà « Reste à payer ». La fiche lead porte déjà le panneau de la vente. |
| **L'écart** | On ne sait pas d'un coup d'œil ce qui attend. Une relance par l'icône ne laisse pas de trace. Les vieux brouillons n'ont pas de sortie. On ne sait pas pourquoi 15 factures sur 24 ont été annulées. L'écran dit « signée » même quand l'équipe a saisi l'accord. |
| **La proposition** | Pas de nouvelle fonction lourde. Une seule page « À faire » qui remplace le cockpit et « Action requise », sans refaire la file du CRM. Des onglets utiles sur la liste. Des traces honnêtes. Onze familles de fonctions refusées (voir C). |

Voix d'utilisateurs, réécrites en problèmes :
- « Relancer les devis » (V1-4 : 545 votes, au moins 13 auteurs) : *je perds des ventes parce que rien ne me rappelle un devis sans réponse.*
- « Suivre l'acompte et le solde » (V1-1 et F3 voix 1, le même fil : 13 auteurs dont un vendeur ; V2, au moins 10 auteurs) : *je ne sais pas combien il me reste à demander sur une vente.*
- « Corriger un devis envoyé » (F1, voix A, environ 18 auteurs) : *une faute ne doit pas me faire repartir de zéro.* Nous le faisons déjà.

**Manque** : aucun installateur solaire n'a été entendu (R2-installateurs), et aucune voix marocaine (R2-maroc).

### B2. Facilité

| | |
|---|---|
| **Ce que font les meilleurs** | Réponse sous 1 s, attention perdue après 10 s (Nielsen, E1-20). Entre 2 et 10 s, un signe d'attente ; au-delà, une barre qui dit où on en est (E1-21). Filtres visibles et signalés (E1-1). Peu d'icônes par ligne, le reste dans un menu (Carbon, E1-4). Un statut se lit par la couleur **et** par le mot (E1-17). |
| **Ce que nous faisons** | Nos meilleurs gestes sont très bons : devis depuis la fiche lead en 4 clics et 0 champ ; facture « déjà payée » en 3 clics. Le reste est plus lourd : environ 7 clics depuis la liste ; paiement reçu plus tard = 3 clics et une recherche à l'œil. |
| **L'écart** | Les attentes de 11 à 41 s. Des statuts gris identiques (commande : En attente, Confirmé, Livré ; facture : Brouillon, Émise, Annulée). Des puces qui ouvrent la liste entière au lieu du document. Un lien « devis de ce client » qui montre tous les devis. Aucun tri, sauf une colonne. Pas de recherche sur Encaissements et Relances. Environ 25 entrées dans le menu d'un devis. |
| **La proposition** | D'abord supprimer les attentes, puis les défauts qui trompent, puis raccourcir les écrans. |

Ce qui existe déjà et qu'on ne refait pas : la virgule dans les prix (D-AGNR-5) ; « Reprendre le brouillon » dans le générateur (présence lue dans le code, non essayée).

**Manque** : personne n'a été observé ni chronométré à l'écran. Les comptes de clics viennent du code.

### B3. Beauté

| | |
|---|---|
| **Ce que font les meilleurs** | Un seul gabarit de liste : titre, contrôles, tableau (Stripe, B1-10). Six tons de statut liés à ce qu'il faut faire (Stripe, B1-7). Moins de traits et d'icônes (Linear, B1-4). Six informations clés au plus (Attio, B1-14). Un aperçu de côté avec « 1 sur 500 » (Attio, B1-15). |
| **Ce que nous faisons** | Nos tailles de texte sont sages : 1 à 3 par écran. Mais chaque écran a son dessin, et une ligne de devis peut empiler beaucoup de puces. |
| **L'écart** | Pas de famille commune entre les six listes. Peu de relief : le client et le montant ne ressortent pas assez. **Jugement tiré du code, à confirmer en regardant les écrans.** |
| **La proposition** | Un gabarit commun, peu de traits, le client et le montant en premier. Mots d'ambiance proposés : **calme, net, sûr, rapide, chaleureux**. |

**Ce qui manque, exactement** : aucun écran de référence n'a été REGARDÉ. Les constats ci-dessus viennent de textes. Aucun de nos écrans n'a été capturé non plus. Le bureau doit ouvrir, capturer et regarder :

| Référence | Adresse | À regarder |
|---|---|---|
| Linear | https://linear.app/changelog/2024-03-20-new-linear-ui | densité, alignement |
| Linear 2026 | https://linear.app/now/behind-the-latest-design-refresh | traits adoucis, barre latérale |
| Stripe Invoicing | https://docs.stripe.com/invoicing/dashboard | liste et fiche de facture |
| Stripe, gabarit de liste | https://docs.stripe.com/stripe-apps/patterns/listpage | titre, contrôles, tableau |
| Stripe, écran vide | https://docs.stripe.com/stripe-apps/patterns/empty-state | deux sortes de vide |
| Stripe, pastilles | https://docs.stripe.com/stripe-apps/components/badge | six tons |
| Attio | https://attio.com/changelog/2026/record-page-redesign | fiche, aperçu de côté |
| Mercury | https://mercury.com/blog/updated-transactions-page | trois vues, chiffres qui suivent le filtre |
| Pennylane | https://pennylane.com/fr/logiciel-facturation | facture en français |
| Qonto | https://qonto.com/en-de/invoicing/quotes | liste de devis |
| OpenSolar | https://www.opensolar.com/proposals/ | seul écran solaire nommé |

Plus nos six listes, la page « Action requise », le cockpit et le générateur : ordinateur et téléphone, clair et sombre.

---

## C. Les exigences

GARDÉ = à construire. ATOUT = ce que nous avons déjà ou pouvons faire mieux que les autres, à protéger par un test. REJETÉ = on ne le fait pas.

### Fonctions

| Id | Preuve | Produit de référence | Exigence observable | Fini quand | Décision |
|---|---|---|---|---|---|
| V-F-01 | P : 112 expirés, 94 déjà ouverts ; C : trois pages à visiter le matin ; F1-17, F2-2, F3-5 | HubSpot, Evoliz | Une seule page « À faire » : accepté à facturer, facture en retard, devis sans prochaine étape au CRM. Elle remplace le cockpit et « Action requise ». Un devis déjà suivi au CRM n'y est pas répété. | Test : un devis avec une étape CRM ouverte n'apparaît pas ; sans étape, il apparaît une seule fois. Chaque élément se traite en 2 clics au plus, sans changer de page. | GARDÉ (place : question 1) |
| V-F-02 | P : 103 relances préparées, envoi inconnu ; V2-16 ; F3-4 | Sellsy | Toute relance laisse une trace, même par l'icône. On écrit « préparée », puis « envoyée » seulement si la personne le confirme. La date de dernière relance se lit sur la ligne. | Test : clic sur l'icône WhatsApp = une trace « préparée » ; « envoyée » n'existe jamais sans confirmation. | GARDÉ |
| V-F-03 | P : 38 jamais ouverts, 112 expirés ; F1-1, F1-10, B1-17 | HubSpot, PandaDoc | Des onglets tout prêts sur la liste des devis : À envoyer, Jamais ouverts, Ouverts sans réponse, Expirent bientôt, Acceptés à facturer. Chacun porte son nombre. | Test : le nombre de l'onglet = le nombre de lignes affichées, calculé par le serveur sur toute la société. | GARDÉ |
| V-F-04 | P : 143 brouillons de plus de 14 jours, 61 sur un lead déjà servi, 85 devis refaits en 24 h ; C : aucun chemin de sortie | aucun trouvé, mesure de production seule | Les vieux brouillons ne gênent plus la liste. On les range par lot. Le devis automatique continue de créer un brouillon à chaque clic (D-ACAL-153). | Test : la vue par défaut ne montre pas un vieux brouillon ; un filtre le montre ; sa référence le retrouve ; rien n'est supprimé seul. | GARDÉ (règle : question 2) |
| V-F-05 | P : 24 factures, jusqu'à 4 sur un devis ; F3-12 ; V1-3, V2-1 à 3 (au moins 10 auteurs) | Sellsy | Les mêmes chiffres partout pour une vente : total, facturé, payé, reste à payer. « Reste à payer » en principal (D-ADEV-7). | Test : mêmes valeurs servies sur la liste des devis, la facture, l'encaissement et la fiche lead. | GARDÉ |
| V-F-06 | P : 15 factures annulées sur 24 ; F3-9 | Pennylane | Annuler une facture demande une raison, prise dans une liste courte (erreur de montant, essai, client qui renonce, autre). | Test : annulation sans raison refusée ; la raison se lit sur la facture. | GARDÉ |
| V-F-07 | P : 895 notes sur 13 devis ; C : une note par jour sans fin | aucun, défaut de notre code | Une seule note « à facturer » par acceptation. Le devis reste visible dans « À faire ». | Test : deux passages à deux dates = une note ; nouvelle acceptation = une nouvelle note. | GARDÉ |
| V-F-08 | P : 11 e-mails en échec sur 21, 10 sans adresse ; C : adresse jamais préremplie ; E1-11, E1-14 | GOV.UK (ne pas redemander) | La fenêtre d'envoi montre l'adresse connue du client. Sans adresse, « Envoyer » est éteint et l'écran dit quoi faire. | Test : adresse servie et limitée à la société ; bouton éteint sans adresse. | GARDÉ |
| V-F-09 | P : 15 signatures, aucun navigateur connu ; C : l'écran dit « signée » dans tous les cas ; F2-19 (partiel) | Solargraf | L'écran distingue « signée par le client » et « accord saisi par l'équipe ». L'accord saisi dit comment il a été donné. | Test : accord interne = « saisi par l'équipe » ; accord en ligne = « signée ». | GARDÉ (preuve : question 5) |
| V-F-10 | P : 1 refus saisi, 112 expirés ; C : motif facultatif | HubSpot (F1-17 : tâche à l'expiration) | « Le client a dit non » en un geste depuis la ligne, l'onglet « Expirent bientôt » et « À faire ». | Test : refus enregistré en 2 clics, avec date. Mesure à 60 jours : refus saisis. | GARDÉ (motif : question 4) |
| V-F-11 | P : 141 liens avec lecture suivie, 145 devis ouverts ; F1-18, F2-17 | Qwilr, OpenSolar | Dire au vendeur ce que le client a lu (économies, options, signature) et depuis quand. Un non-ouvert se dit « pas d'ouverture vue », jamais « pas lu » : l'ouverture peut se tromper (F2, contre-argument). | Test : le texte reprend les parties lues ; aucune phrase sans donnée. | ATOUT |
| V-F-12 | P : 102 corrections sur 64 devis ; F1-12, F1-14, voix A | PandaDoc (versions) | Corriger sur place, même lien, avec la mention « corrigé après envoi », et dire si le client a relu depuis. | Test existant à garder vert ; filtre « corrigé, pas relu depuis » sur la liste. | ATOUT |
| V-F-13 | P : 0 modèle de devis en tout l'historique ; le devis automatique part en 4 clics | Odoo (F1-5) | Modèles de devis libres. | sans objet | REJETÉ : le devis automatique fait déjà ce travail, personne n'a créé de modèle. |
| V-F-14 | P : 0 approbation ; remise sur 13 % des devis, surtout 5 % ; F1-9 | HubSpot | Nouveau circuit d'approbation avant envoi. | sans objet | REJETÉ : trop lourd à deux ou trois vendeurs. Le seuil de remise actuel reste. |
| V-F-15 | P : 2 factures intermédiaires ; F3-11 | Sellsy | Factures d'avancement ligne par ligne. | sans objet | REJETÉ : l'échéancier par tranches couvre l'usage mesuré. Sellsy montre trois mécanismes qui se gênent. |
| V-F-16 | D-WHATSAPP ; F3-24 ; R2-installateurs 12 à 15 (à c.-v.) | Zoho, Sellsy | Relances envoyées toutes seules. | sans objet | REJETÉ : décision prise, la personne appuie elle-même. |
| V-F-17 | D-PAIEMENT ; P : 3 liens de paiement, aucun payé | Stripe, Xero | Paiement par carte en ligne. | sans objet | REJETÉ pour l'instant : décision prise. |
| V-F-18 | P : 9 paiements, 8 virements, 0 remise en banque ; R2-commande 15 à 20 (à c.-v.) | Odoo, Sellsy | Bordereau de chèques, suivi des chèques à date. | sans objet | REJETÉ : aucun usage. Ne jamais nommer le « chèque de garantie ». |
| V-F-19 | P : 9 paiements, 0 répartition ; V1-2 (519 votes) | Xero | Répartir un paiement sur plusieurs factures, en plus de l'encaissement groupé actuel. | sans objet | REJETÉ : forte demande ailleurs, aucun cas chez nous. |
| V-F-20 | V2-23 ; R2-maroc 6 et 7 (à c.-v.) | Sage | Format de facture électronique marocain. | sans objet | REJETÉ tant qu'aucun décret n'en fixe le format. |
| V-F-21 | P : 0 ligne optionnelle, 0 groupe, 0 remise par ligne ; F1-5 | Odoo, PandaDoc | Options à cocher par le client, sections de lignes. | sans objet | REJETÉ : le devis « sans / avec batterie » et les tailles couvrent le besoin. |
| V-F-22 | P : 0 liste de prix, 0 commission, 0 palier | Zoho, Odoo | Développer listes de prix, paliers, commissions. | sans objet | REJETÉ : tables vides. Place au menu : question 3. |
| V-F-23 | P : 3 factures en retard ; R2-commande 22 à 26 (à c.-v.) | Xero, Zoho | Nouveau relevé et nouvelle balance par ancienneté. | sans objet | REJETÉ : 3 factures se lisent à l'œil. |

### Facilité

| Id | Preuve | Produit de référence | Exigence observable | Fini quand | Décision |
|---|---|---|---|---|---|
| V-E-01 | P : 11 s en médiane, 41 s en cas lent (21 appels) ; C : toutes les études recalculées à chaque enregistrement ; E1-20 | règle des 1 s et 10 s (Nielsen) | Changer un prix et enregistrer ne recalcule pas les études. | Test : prix seul changé = aucun recalcul, mêmes chiffres qu'un recalcul complet. Cible en production : 3 s en médiane, 10 s en cas lent. Si le nombre de panneaux change, l'attente reste : elle est alors annoncée (V-E-05). | GARDÉ |
| V-E-02 | P : aperçu 5,6 s, 20 s en cas lent ; C : un changement de prix relance tout le calcul ; E1-20 | idem | L'aperçu réutilise le calcul quand seul le prix change. | Test : deux aperçus qui ne diffèrent que par le prix = un seul calcul ; jamais de partage entre sociétés. Cible : 2 s en médiane. | GARDÉ |
| V-E-03 | P : PDF 11 s (équipe), 12 s (client) ; C : refait à chaque ouverture ; E1-20 | idem | Un PDF inchangé s'ouvre sans être refait. | Test : deux ouvertures = un seul rendu ; une ligne modifiée = nouveau rendu ; ni option ni niveau de lien mélangés. Cible : 2 s à la deuxième ouverture. | GARDÉ |
| V-E-04 | P : 3,7 s en médiane pour les données de la page client ; E1-20 | idem | La page du client s'affiche vite. | Mesure d'abord, puis cible proposée : 2 s en médiane, sans changer un seul chiffre. | GARDÉ |
| V-E-05 | P : PDF 11 s, enregistrement 11 à 41 s ; C : l'acceptation peut dépasser 20 s ; E1-21 | Nielsen | Toute attente de plus de 2 s se voit. Au-delà de 10 s, on dit l'étape en cours. Un double clic ne fait rien de plus. | Test avec réponse retardée à 3 s puis 12 s : le signe change ; un seul envoi. | GARDÉ |
| V-E-06 | C : clés absentes de la table des tons, relu ce jour ; E1-17, F1-2 | Carbon, HubSpot | Chaque statut de commande, de facture et d'avoir se distingue par la couleur et par le mot. | Test : aucun statut servi ne tombe sur le gris par défaut ; seul « Brouillon » et « En attente » sont neutres. | GARDÉ |
| V-E-07 | C : puces vers la liste entière et lien client mort, relus ce jour ; F3-21 (avoir lié, filtre « Avoir lié ») | Sellsy | Une puce ou une référence ouvre le bon document. « Devis de ce client » ne montre que ses devis. | Test : chaque lien arrive sur le document ou sur la liste filtrée, filtre visible. | GARDÉ |
| V-E-08 | C : aucun tri, pas de recherche sur deux écrans ; F2-1, F3-5 ; R2-listes 13 (à c.-v.) pour le tri | Evoliz, OpenSolar | Trier par client, montant, date. Chercher sur Encaissements et Relances. | Test : le tri porte sur toutes les pages, pas sur la page affichée. | GARDÉ |
| V-E-09 | C : vue nommée par une boîte du navigateur ; E1-1 ; R2-listes 3 (à c.-v.) | NN/g | Le filtre actif se voit, s'efface en un clic et reste après « retour » ou rechargement. | Test : recharger la page garde filtre, tri et recherche. | GARDÉ |
| V-E-10 | C : environ 25 entrées, e-mail à 3 clics ; E1-4, E1-23 | Carbon | Une action principale par ligne, choisie selon le statut. Le reste rangé par groupes dans un menu court. Aucune action ne disparaît. | Test : table statut → action principale ; menu de 10 entrées visibles au plus, le reste par groupe. | GARDÉ |
| V-E-11 | P : 20 lignes en médiane, 39 au plus ; C : jusqu'à trois boutons « Créer », totaux cachés sous 1 200 px ; V2-10 | Obat (contre-exemple) | Dans l'éditeur : un seul bouton pour créer, et le total toujours visible. | Test à 390, 1 024 et 1 440 px : un seul bouton, total à l'écran après défilement de 39 lignes. | GARDÉ |
| V-E-12 | V2-9 (4 auteurs) ; C : « Reprendre le brouillon » existe ; E1-16 (partiel) | NN/g | Ni une coupure, ni une session expirée, ni un appel téléphonique ne fait perdre la saisie. | Test : session expirée à l'enregistrement, puis reconnexion = lignes retrouvées ; idem sur téléphone. | GARDÉ |
| V-E-13 | P : 102 appels depuis un téléphone ; C : commandes sans nom de champ, « Dû » sans libellé ; E1-27, E1-28 | NN/g | Au téléphone, chaque valeur a son nom. Aucune barre de défilement horizontale. Zones à toucher d'au moins 24 px. | Test à 390 px sur les six listes : toute valeur a un libellé. | GARDÉ |
| V-E-14 | C : pas de « Réessayer » sur commandes et avoirs, roue seule sur trois écrans ; E1-21, E1-22, B1-11 | Stripe | Chargement, vide, filtre sans résultat et erreur sont quatre états distincts sur les six listes. L'erreur propose « Réessayer ». | Test des quatre états sur les six listes. | GARDÉ |
| V-E-15 | E1, voix HN : 8 auteurs disent le clavier plus rapide ; E1-24, E1-26, E1-31 | Linear | Recherche, lignes de l'éditeur et fenêtres se font au clavier. Le repère de position reste visible. Une touche seule peut être coupée. | Test au clavier : créer, chercher, encaisser sans souris ; aucun repère caché. | GARDÉ |
| V-E-16 | C : le cockpit charge toutes les pages ; E1-20 | idem V-E-01 | Aucun écran ne charge tout l'historique pour trois chiffres. | Test : la page « À faire » fait un seul appel de synthèse. | GARDÉ |
| V-E-17 | F1-10 ; R2-listes 8 et 11 (à c.-v., 14 auteurs) | PandaDoc | Le total de la vue filtrée se lit en tête de liste. | Test : total servi = somme de toute la vue, pas de la page. | GARDÉ |
| V-E-18 | P : 5 min en médiane ; C : 4 clics et 0 champ | aucun équivalent lu | Le chemin « fiche lead → devis → WhatsApp » reste à 4 clics, 0 champ, 0 changement de page. | Test qui compte les clics. | ATOUT |
| V-E-19 | C : facture « déjà payée » en 3 clics ; F1-24, F3-19 | Odoo, Zoho | Ce geste reste à 3 clics, et fait partie de la page « À faire ». | Test qui compte les clics. | ATOUT |
| V-E-20 | R2-editeur 1, 2, 4 à 6 (à c.-v.) ; décision QJR5 | GitLab | Enregistrer tout seul dans un devis envoyé. | sans objet | REJETÉ : le client verrait une saisie en cours. Brouillon de secours sur l'appareil seulement. |
| V-E-21 | R2-listes 7 (à c.-v.) : aucun usage mesuré | Linear | Palette de commandes. | sans objet | REJETÉ : aucune preuve, pour deux ou trois personnes. |
| V-E-22 | R2-listes 15 (à c.-v.) | Cloudscape | Bouton « serré / aéré ». | sans objet | REJETÉ : un seul bon réglage vaut mieux. |
| V-E-23 | F1-3 ; C : Kanban déjà présent ; P : listes non ouvertes sur 5 jours | Odoo | Ajouter tableau croisé, calendrier, graphes. | sans objet | REJETÉ : personne ne les ouvrirait. |

### Beauté

| Id | Preuve | Produit de référence | Exigence observable | Fini quand | Décision |
|---|---|---|---|---|---|
| V-B-01 | B1-10 ; C : chaque liste a son dessin | Stripe | Les six listes partagent un gabarit : titre et action, contrôles, tableau. | Mesure : mêmes hauteurs et mêmes marges sur les six écrans. Jugement par paires, dans les deux sens. | GARDÉ |
| V-B-02 | B1-7, B1-18 | Stripe | La couleur dit ce qu'il faut faire : orange et rouge seulement quand on doit agir. | Test : table statut → ton unique pour tout le module. | GARDÉ |
| V-B-03 | B1-5 ; C : 1 à 3 tailles, dont une de 11 px | Linear | Trois tailles au plus. Le client et le montant ressortent, le reste est plus discret. | Mesure à l'écran : 3 tailles au plus, aucune sous 12 px. | GARDÉ |
| V-B-04 | B1-4 ; C : ligne de devis chargée de puces | Linear | Moins de traits, d'icônes et de puces. Deux lignes de texte au plus par devis ; le reste au clic. Une anomalie reste toujours visible. | Mesure : hauteur de ligne égale sur 25 devis variés. | GARDÉ |
| V-B-05 | B1-9, E1-29 ; D-SUIVI-20 | Stripe | Lisible en clair et en sombre, comme le suivi commercial. | Mesure : contraste 4,5 pour le texte, 3 pour les signes, dans les deux thèmes. | GARDÉ |
| V-B-06 | B1-14, B1-17 ; C : cinq cartes de chiffres qui ne font rien au clic | Attio, Mercury | Un chiffre affiché s'ouvre sur sa liste, sinon il disparaît. Cinq au plus. | Test : chaque chiffre mène à une liste du même compte. | GARDÉ |
| V-B-07 | B1-15, B1-12, E1-2 | Attio | Ouvrir un devis ou une facture de côté, garder la liste, passer au suivant (« 3 sur 27 »). | Test : flèche suivante, retour à la même ligne. Au téléphone, pleine page. | GARDÉ (forme : question 6) |
| V-B-08 | B1-6 ; R2-listes 14 (à c.-v.) | Linear | Montants alignés à droite, chiffres de même largeur, même format partout. | Mesure : bord droit identique sur toutes les lignes des six listes. | GARDÉ |
| V-B-09 | B1-20 | NN/g | Mouvements courts ou aucun. | Mesure : 300 ms au plus ; rien si l'utilisateur les a coupés. | GARDÉ |
| V-B-10 | F2-26 ; C : la piste des documents existe | Solargraf | La vie d'une vente se lit en une ligne : devis, factures, payé. | Jugement par paires ; mêmes états sur la liste et la fiche lead. | ATOUT |
| V-B-11 | V1-11 (13 auteurs) | QuickBooks (contre-exemple) | Refaire tous les écrans d'un coup. | sans objet | REJETÉ : la refonte brutale fait fuir. Un écran à la fois. |
| V-B-12 | P : 2 appels depuis le cockpit en 5 jours ; B1, contre-argument Tuch | tableaux de bord décoratifs | Ajouter graphes et cartes de chiffres au cockpit. | sans objet | REJETÉ : personne ne le regarde, et il ne dit pas quoi faire. |

**Anecdotes, qui ne fondent rien** (moins de 3 auteurs) : prolonger un devis expiré en un clic (V1-8, 2 personnes nommées) ; insérer une ligne au milieu (R2-editeur 11) ; numéro d'avenant (F1-14, 1 demandeur). Le devis dans un style « copie conforme du papier » n'a pas été étudié.

---

## D. Les lots, dans l'ordre

Ordre : la douleur mesurée d'abord, la facilité avant la beauté. Un lot = une session.

**Étape 0, avant toute maquette (bureau).** Capturer les 11 références et nos écrans. Faire contre-vérifier le second tour. Re-mesurer les pages ouvertes sur 14 jours (voir F1).

| Lot | Écrans ou zones | Exigences | La CI suffit pour | À voir ou à mesurer en vrai | Maquette |
|---|---|---|---|---|---|
| **1. Enregistrer sans attendre** | Enregistrement des lignes, aperçu du devis | V-E-01, V-E-02, V-E-05 | nombre de calculs, chiffres identiques, signe d'attente | durées en production, avant et après | non |
| **2. Le PDF et la page du client, vite** | PDF équipe, PDF client, page client | V-E-03, V-E-04 | un seul rendu, jamais un vieux chiffre | durées en production ; PDF comparé page par page | non |
| **3. Ce qui trompe l'œil** | Commandes, factures, avoirs, relances, liens entre documents | V-E-06, V-E-07, V-E-13, V-E-14, V-B-02 | tout | un passage clair, sombre et téléphone | non |
| **4. Des traces honnêtes** | Note « à facturer », e-mail, accord saisi, raison d'annulation | V-F-06, V-F-07, V-F-08, V-F-09 | tout | un passage à l'écran | non |
| **5. L'éditeur de devis** | Générateur, seul et dans la fiche lead | V-E-11, V-E-12, V-E-15, V-E-18 | bouton unique, total visible, saisie retrouvée, clics comptés | confort sur un devis de 39 lignes, téléphone | **oui** |
| **6. La page « À faire »** | Remplace cockpit et « Action requise » | V-F-01, V-F-02, V-F-10, V-F-11, V-E-16, V-E-19, V-B-06 | contenu, absence de doublon avec le CRM, traces | le parcours du matin, chronométré | **oui** |
| **7. La liste des devis** | Liste des devis : onglets et contrôles | V-F-03, V-F-04, V-F-12, V-E-08, V-E-09, V-E-17, V-B-01 | nombres, tri, filtres gardés, totaux | lisibilité, clair, sombre, téléphone | **oui** |
| **8. La ligne et l'aperçu d'un devis** | Ligne, menu, aperçu de côté | V-E-10, V-B-03, V-B-04, V-B-07, V-B-10 | action par statut, menu, navigation | densité, comparaison par paires | **oui** |
| **9. Factures et encaissements** | Liste des factures, Encaissements | V-F-05, V-B-08, V-B-01, V-E-08, V-E-17 | mêmes montants partout, recherche, tri | retrouver et encaisser un virement, chronométré | **oui** |
| **10. Relances, avoirs, commandes** | Les trois dernières listes | V-B-01, V-E-08, V-E-09, V-B-06 | gabarit, recherche, tri | clair, sombre, téléphone | non, reprend le gabarit des lots 7 et 9 |
| **11. Le fini** | Tout le module | V-B-05, V-B-09, V-E-15 | contrastes, tailles, clavier | jugement par paires face aux références | non |

- **Arrêt prévu après le lot 5.** Si la nouvelle mesure dit que les listes Ventes ne sont toujours pas ouvertes, on garde le lot 6, on met son compteur là où l'équipe travaille (CRM), et on réduit les lots 7 à 10 au minimum.
- Les lots 1 et 2 touchent le calcul et le PDF. Un vieux chiffre montré au client serait pire que l'attente : test de comparaison obligatoire, et mesure des étapes avant de coder.
- Le lot 2 touche peut-être le site public : à répartir selon `docs/ownership.yml`.
- Les 16 défauts réels de `tri.md` (calcul commercial, batterie, assistant) ne sont pas dans ces lots. Ils ne sont pas des questions d'écran et gardent leur propre ordre.
- Règles respectées partout : statuts des documents inchangés, étapes du CRM jamais mêlées aux statuts, un seul chemin pour le PDF du devis client, aucun prix d'achat ni marge côté client.

---

## E. Questions au fondateur

Six questions, à poser une seule fois, avec les maquettes. Aucune n'a trouvé de réponse dans `docs/audits/decisions.yml` (recherche par mots) ni dans les mémoires de décision lues.

1. **Le matin, où voit-on ce qu'il faut faire ?**
   - **(a) Le client se relance dans la file du CRM. Ventes n'a qu'une page courte « À faire » pour l'argent et les devis oubliés.** Recommandé : pas de doublon, et c'est là que l'équipe travaille déjà.
   - (b) Tout dans la file du CRM, aucune page côté Ventes.
   - (c) Tout dans Ventes.
2. **Que fait-on des vieux brouillons (143 ont plus de 14 jours) ?**
   - **(a) On les cache de la liste après 30 jours, avec un filtre pour les revoir et un bouton pour les ranger par lot.** Recommandé : rien n'est perdu.
   - (b) On les range tout seuls après 60 jours.
   - (c) On ne touche à rien.
3. **Que fait-on des écrans jamais servis (bons de commande, listes de prix, remises d'encaissement, dossiers réglementaires) ?**
   - **(a) On les range sous « Plus » dans le menu.** Recommandé : le menu se vide, rien n'est retiré.
   - (b) On les cache, et on les rallume dans Paramètres.
   - (c) On laisse le menu tel quel.
4. **Quand un client dit non, le motif est-il obligatoire ?** (reprend H3 de `tri.md`)
   - **(a) Facultatif, mais proposé d'abord, en une touche, avec « je ne sais pas ».** Recommandé : un seul refus est saisi aujourd'hui ; un champ obligatoire en ferait saisir encore moins.
   - (b) Obligatoire pour tous.
   - (c) Obligatoire pour l'agricole seulement.
5. **Quand l'équipe saisit l'accord du client, que demande-t-on ?**
   - **(a) Comment il a dit oui (WhatsApp, papier, appel), et une photo si on l'a.** Recommandé : une trace utile sans bloquer la vente.
   - (b) Une preuve jointe obligatoire.
   - (c) Rien de plus qu'aujourd'hui.
6. **Comment s'ouvre un devis ou une facture depuis la liste ?** (à trancher sur maquette)
   - **(a) De côté, la liste reste visible.** Recommandé : on enchaîne les dossiers sans se perdre.
   - (b) En pleine page.
   - (c) Sous la ligne.

`tri.md` porte quatre autres questions (H1, H2, H4, H5). Elles ne dépendent pas de cette recherche ; à poser dans le même envoi.

---

## F. Ce qui n'est pas établi, et comment trancher

| Point | Ce qui le tranche |
|---|---|
| F1. Les écrans Ventes sont-ils vraiment délaissés ? 5 jours de journal, fin d'année, sessions de vérification mêlées | Garder le journal 14 jours au moins, compter les pages ouvertes par utilisateur, hors comptes de test |
| F2. Pourquoi 15 factures sur 24 sont annulées (essais, erreurs, décision ?) | Lire ces 15 dossiers avec le directeur. Jusque-là, V-F-06 ne fait que recueillir la raison |
| F3. Pourquoi 24 acceptations annulées | Lire les notes des devis concernés |
| F4. Où passent les 11 à 41 s, et les 11 s du PDF | Chronométrer chaque étape sur un devis de 20 lignes (méthode dans `causes-racines.md`, points 1 à 3) |
| F5. Les 40 aperçus abandonnés sur 108 sont-ils une gêne ? L'écran annule lui-même l'aperçu précédent pendant la saisie | Compter les abandons suivis d'une nouvelle demande et ceux sans suite |
| F6. Les 15 signatures viennent-elles de l'équipe ? L'absence de navigateur ne le prouve pas : le site ne le transmet pas | Compter celles qui portent le consentement du client |
| F7. Les relances préparées partent-elles ? | Construire V-F-02, mesurer 30 jours |
| F8. Une file unique vaut-elle mieux que des listes ? Aucune étude trouvée (R2-listes 21) | Chronométrer le matin avant et après le lot 6 |
| F9. Nos écrans sont-ils beaux, lisibles, rapides à l'œil ? Rien n'a été vu | Étape 0, puis jugement par paires dans les deux sens |
| F10. Que veut l'équipe ? Aucun utilisateur observé, aucun installateur solaire entendu | Regarder 20 minutes un vendeur et le directeur travailler, sans parler |
| F11. Tout le second tour | Contre-vérification comme au premier. Si un constat tombe, V-E-08 perd le tri, V-E-17 et V-B-08 perdent un appui, mais gardent F1-10 et B1-6 |
| F12. **TVA à 10 % ou 20 % sur une installation complète**, et pompage exonéré (R2-maroc 9 à 11, à c.-v.). Une position de 2022 du fisc semble dire 20 % sur le tout pour un prix global. Cela touche chaque devis | Question écrite au comptable, avec un devis type. **Aucun changement de taux avant sa réponse** |
| F13. Mentions de facture, attestation fiscale du client professionnel (R2-maroc 1, 3, 12, à c.-v.) | Même question au comptable, avec une facture imprimée |
| F14. Le second tour apporte-t-il encore du neuf ? Oui : Maroc, WhatsApp, éditeur et listes sont absents ou minces au premier. La part exacte n'a pas été comptée | Compter les constats neufs pendant la contre-vérification ; un troisième tour seulement si un axe dépasse 5 %. Pour la beauté, regarder vaut mieux que chercher |
