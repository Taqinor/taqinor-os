# CIBLE 5a — relecture à l'écran (pile chl5, commit d72733a425)

**Conclusion.** D1 et D2 sont corrigés. ACHT1908 ne l'est qu'à moitié et ACHT1933 ne l'est pas. Les dialogues de suppression et de retour en brouillon d'une facture sont clairs, mais seule une partie des points APOD61 à 69 a été jouée. La pile a été rebâtie en cours de route : APOD70, APOD71, APOD3 et les six décisions n'ont PAS été joués.

Captures : dossier `captures/` à côté de ce fichier. Notes brutes : `constats.md`.

## Un verdict par point

| Point | Verdict | Ce que j'ai vu | Capture |
|---|---|---|---|
| D1 — quantité « Consommé » | **CORRIGÉ** | Technicien, 390×844, intervention 20, « Câble solaire 6 mm² » : gardée après Entrée (11), sortie du champ (12), Échap (13), retour du navigateur (14), arrière-plan simulé (15), croix (16), autre onglet (17). Serveur et écran rouvert disent la même valeur, une seule écriture à chaque fois. | S2-tec-03 à 09 |
| D2 — archive documentaire | **CORRIGÉ** | Directeur, 1440 : 8 aperçus (chantiers 117 et 89) s'ouvrent dans la fenêtre PDF commune, aucun onglet, aucun téléchargement, Échap ramène à l'archive. Les aperçus de factures du 89 n'ont pas été ouverts. | D2-117-0..3, D2-89-0..3 |
| ACHT1908 — raison de « Signé » | **PAS CORRIGÉ (à moitié)** | Chantier 115 : juste après « Commander les manques », la raison est écrite et claire. Fiche rouverte, brouillon toujours là : la frise dit « Signé » sans raison, l'onglet Matériel & BC non plus. | S3-dir-12 (bon) ; S3-dir-13, S3-dir-14 (manque) |
| ACHT1933 — le Technicien ne réaffecte pas | **PAS CORRIGÉ** | `/mobile/equipe-terrain` : « Lecture impossible. La liste n'a pas pu être lue », « Vous n'avez pas la permission… » deux fois, 403 sur la liste des comptes. La phrase prévue « Vous ne pouvez pas réaffecter… » n'apparaît jamais. Bon : aucun bouton de réaffectation offert, ni là, ni sur la fiche 106, ni sur l'intervention 20. Nuance : écran ouvert par son adresse, je n'ai vu aucun menu du Technicien qui y mène. | S2-tec-10 à 13 |
| APOD70 — une seule question | **NON JOUÉ, pile rebâtie** | — | — |
| APOD71 — client d'un BC confirmé | **NON JOUÉ, pile rebâtie** | — | — |
| APOD3 — rejeu après 401 | **NON JOUÉ, pile rebâtie** | — | — |
| APOD61 — avoir avec retour en stock | **NON JOUÉ, pile rebâtie** | — | — |
| APOD62 — paiement par lien ou mandat | **NON JOUABLE** | Aucune facture de ce type vue dans les données permises. | — |
| APOD63 — « Émettre » sous le déjà payé | **NON JOUABLE par l'écran sur un acompte** | Le total d'une facture d'acompte ne peut pas baisser depuis « Éditer » (voir N1) : le refus n'a donc pas pu être provoqué. Réémission au même montant : acceptée, facture de nouveau « Payée ». | S7-dir-edit40, S8-dir-rouvert, S6-dir-emettre |
| APOD64 — stock rendu | **NON JOUÉ, pile rebâtie** | L'annonce le promet (« Le stock sorti pour la vente DEV-ZK-18 y est rendu ») ; l'effet réel n'est pas vérifié. | S4-dir-supp-120 |
| APOD65 — transmise à la DGI | **NON JOUABLE** | Aucune facture transmise dans les données permises. | — |
| APOD66 (et 75) — l'annonce dit tout | **CORRIGÉ pour l'annonce** | FAC-0014 et 0026 : paiement supprimé et son montant, stock rendu (0026), numéro « ne sera réattribué à aucune facture : il laissera un trou », inscription au journal. « Annuler » : rien n'est écrit, aucune erreur. La suppression elle-même et le journal n'ont pas été joués. | S4-dir-supp-108, S4-dir-supp-120 |
| APOD67 — droit d'encaissement | **Rien offert puis refusé** (vu pour Admin Ventes seulement) | Facture payée : menu = WhatsApp, Aperçu UBL. Brouillon : Aperçu du PDF. Ni « Supprimer » ni « Remettre en brouillon ». Aucune phrase ne dit pourquoi. Autres profils non joués. | S4-adv-02, 03, 04 |
| APOD68 — remise clôturée | **NON JOUÉ, pile rebâtie** | — | — |
| APOD69 — copie gardée | **NON JOUABLE** | La copie ne concerne qu'une facture envoyée au client ; envoi externe interdit. | — |
| Retour en brouillon (Directeur) | **CORRIGÉ** | FAC-0017 : l'annonce dit ce qui est refusé, l'argent qui reste rattaché, le numéro gardé, le statut recalculé. Passer outre : « Facture … remise en brouillon. », réémission acceptée. | S5-dir-brou-111, S5-dir-04 |
| ACHT1941, 1942, 1948, 1954, 1962, 1975 | **NON JOUÉ, pile rebâtie** | Aucune des six décisions n'a été vérifiée à l'écran. | — |

## Défauts nouveaux

**Importants**
- **N1 — « Éditer » une facture d'acompte montre un total que l'enregistrement ne garde pas.** Directeur, FAC-202612-0017 remise en brouillon (60 000 TTC), une ligne à 40 000 HT : l'écran annonce « Total TTC (estimation) 48 000,00 DH ». « Mettre à jour » : la fenêtre se ferme sans avertir. La facture reste à 60 000. Rouverte, elle affiche « Sous-total HT 40 000 » au-dessus de « Total HT 50 000 ». Attendu : refuser la ligne ou dire que le montant d'une tranche ne se change pas ici. S7-dir-edit40, S8-dir-rouvert.
- **N2 — Impossible de compléter une facture d'acompte sans lui inventer un produit.** L'écran demande la date de livraison et les conditions de paiement ; on ne remplit que ça, « Mettre à jour » : rien n'est enregistré, « Chaque ligne doit avoir un produit » sur la ligne vide ajoutée d'office. Le message est plus haut, hors de vue : en bas, le bouton semble ne rien faire. Vu avec le Directeur ; même refus de ligne sans produit pour l'Admin Ventes. S7-dir-cond.

**Moyens**
- **N3 — Prix coupé dans « Éditer » une facture.** Le champ « Prix HT » montre « 4000 » pour 40 000 (« 0000 » pendant la saisie). S8-dir-rouvert, S7-dir-edit40.
- **N4 — Le fil du chantier 115 dit « Besoin matériel commandé : 1 bon(s) de commande fournisseur brouillon ».** Un brouillon n'est pas commandé : c'est l'inverse de la raison écrite par ACHT1908.
- **N5 — « Commander les manques (1) » reste offert** alors que le brouillon qui couvre ce manque existe. S3-dir-12. Le risque de doublon n'a pas été testé.
- **N6 — Conflits d'affectation illisibles** sur l'écran du Technicien : « — — 2026-12-25 », sans nom ni chantier, date à l'envers. S2-tec-10.

**Petits**
- **N7** — Réémettre une facture déjà numérotée annonce « Un numéro légal lui sera attribué », alors que le retour en brouillon vient de dire « Elle garde son numéro ». S6-dir-emettre.
- **N8** — L'annonce du retour en brouillon écrit « 300000.00 MAD », celle de la suppression « 300 000,00 MAD ». S4-dir-brou-108, S4-dir-supp-108.
- **N9** — « Annuler la facture » dit « elle n'est jamais supprimée », alors que « Supprimer la facture » est dans le même menu du Directeur. S4-dir-annul-120.
- **N10** — Dans l'archive, le titre de la fenêtre PDF est le numéro du chantier pour tous les documents : on ne sait pas lequel on lit. D2-117-0..3.

## Ce qui est bon, à ne pas casser
- La saisie « Consommé » qui survit à toutes les sorties, et la phrase « La validation, qui sort le matériel du stock, se fait au bureau. »
- Les dialogues « Passer outre » : clairs, motif facultatif, « Annuler » n'écrit rien et ne montre pas d'erreur.
- « Annuler la facture » demande où va l'argent encaissé et garde son bouton éteint tant qu'on n'a pas choisi.

## Pas vérifié
- Tout ce qui est marqué NON JOUÉ ou NON JOUABLE ci-dessus.
- ACHT1933 avec le Responsable ; aucun compte « Technicien responsable » n'existe sur la pile.
- À vérifier : un second clic sur « Commander les manques » crée-t-il un deuxième brouillon ? Une facture COMPLÈTE baissée sous son payé est-elle refusée à l'émission (APOD63) ? Que montre au client le PDF de l'acompte après N1 ?

## Laissé dans les données (avant la reconstruction)
Intervention 20 : quantité 30 passée à 17. Chantier 115 : brouillon BCF-202612-0002. FAC-202612-0017 : brouillon avec une ligne d'essai. Aucun acte signé, aucun message envoyé, aucun chantier supprimé.
