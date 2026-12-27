# Lot 7 — relecteur G (rejeu court), pile chl5, commit 3d429e6ef2

**Point 1 : FAIL** (aucune fuite, mais deux phrases à lire sont masquées dans le champ Accès). **Point 2 : PASS. Point 3 : FAIL** (la livraison apparaît deux fois dans l'aperçu ; tout le reste est tenu).

[m] = `[montant réservé au bureau]`. Lectures à l'écran (texte du DOM) et par la réponse serveur ; captures dans `cap/`.

## Point 1 — petits montants (chantier 68 Omar Tazi, intervention 2)

Saisi en rev_responsable : Accès sur une ligne (17 phrases séparées par des espaces), 17 notes au fil, une note d'intervention (17 lignes). Relu en rev_technicien à 1440 et à 390 : mêmes résultats aux deux tailles.

À masquer (9) : veut 200 / veut 300 / a pris 350 / faut 700 / prix 900 / 12 000 DH / Karim 12K / marge de 20 % / manque 1 800. À lire (8) : 300 m, 250 vis, 120 A, 550 W, 5000 W, rendement 21 %, Huawei 10K, tél.

| Compte | Endroit | Attendu | Lu | Verdict |
|---|---|---|---|---|
| rev_technicien | Fil (fiche, Documents & historique) | 9 masquées, 8 lues | 9/9, 8/8 | PASS |
| rev_technicien | Note d'intervention (Détail, Historique) | 9 masquées, 8 lues | 9/9, 8/8 | PASS |
| rev_technicien | Accès (« Consignes d'accès », carte client, Trajet) : montants | 9 masquées | 9/9 masquées | PASS |
| rev_technicien | Accès, même endroit : « rendement 21 % » | lu en entier | « rendement [m] » | **FAIL** |
| rev_technicien | Accès, même endroit : « Huawei 10K » | lu en entier | « Huawei [m] » | **FAIL** |
| rev_technicien | Compte-rendu PDF (Outils) | aucun montant imprimé | aucun des 9 montants | PASS |
| rev_responsable (1440) | Accès, fil, note, trajet | tout lu | tout lu, 0 masque | PASS |

Accès, fin du texte lu mot pour mot : « … Il manque [m] lundi il faut 300 m de câble il me faut 250 vis le disjoncteur prend 120 A 12 panneaux de 550 W onduleur 5000 W rendement [m] Huawei [m] tél 0661 23 45 67 ».

Compléments hors mandat (même masquage en trop), rev_technicien 1440 et 390 :
- Champ Notes du chantier, phrases mélangées : en plus des deux ci-dessus, « le disjoncteur prend 120 A » se lit « le disjoncteur prend [m] A ».
- Au fil, une seule ligne : « prix 900 onduleur 5000 W rendement 21 % » → « prix [m] onduleur 5000 W rendement [m] » ; « Acompte de 12 000 DH reçu Huawei 10K » → « Acompte de [m] reçu Huawei [m] ». Lu correctement : « Karim 12K rendement 21 % » → « Karim [m] rendement 21 % ». Déduction, non prouvée : un mot de prix (Acompte, prix) dans la ligne fait masquer aussi les « % » et « K » techniques.

Observations sur le PDF :
- Version technicien : les montants disparaissent sans marqueur, avec des mots (« prix », « Acompte de »), et « 21 % » / « 10K » manquent. Lu : « le gardien veut pour ouvrir […] il me faut pour la quincaillerie l'unité reçu Karim Il manque lundi […] rendement Huawei tél … ».
- Version rev_responsable : porte « marge de 20 % » et les petits montants, sur une feuille qui a un cadre de signature du client (« Bon pour accord Omar Tazi ») ; « Acompte de 12 000 DH » y manque. **À vérifier** : si le client reçoit cette même version (le lien public n'existe qu'une fois l'intervention terminée).

Captures : `l1t1440-iv-trajet.png`, `v2t390-02-carte-client-acces.png`, `l1t390-iv-detail.png`, `t1440-cr2.pdf`, `t390-cr2.pdf`, `r1440-cr2.pdf`. La capture `l1t390-fiche-fil.png` ne montre que le haut du fil : le fil à 390 est lu dans le DOM.

## Point 2 — /admin/users, barre groupée (1440)

« Désactiver » et « Activer » jamais cliqués ; aucune écriture envoyée (journal d'écritures vide pour les deux comptes).

| Compte | Coché | Attendu | Lu | Verdict |
|---|---|---|---|---|
| rev_admin | rev_directeur | éteint + raison | éteint, « La sélection contient un Directeur : seul un Directeur gère ce compte (rev_directeur). » | PASS |
| rev_admin | rev_support | éteint + raison | éteint, même phrase « (rev_support). » | PASS |
| rev_admin | rev_directeur + rev_technicien | éteint + raison | éteint, « (rev_directeur). » | PASS |
| rev_admin | rev_support + rev_technicien | éteint + raison | éteint, « (rev_support). » | PASS |
| rev_admin | rev_technicien | allumé | allumé, sans raison | PASS |
| rev_directeur | rev_admin | actions offertes | Activer et Désactiver allumés | PASS |

Observation hors mandat : « Activer » reste allumé pour rev_admin quand un Directeur est coché. Captures `u1-*.png`.

## Point 3 — aperçu « Corriger le client » (rev_responsable, nouveau client « ZC Repreneur — test »)

| Chantier | Geste | Attendu | Lu mot pour mot | Verdict |
|---|---|---|---|---|
| 73 Usine Atlas Plast (non enregistré) | aperçu | réception signée nommée | « Signature de réception : déjà signée sur le chantier, jamais réécrite ; à faire signer à nouveau par ZC Repreneur — test, avec un motif » | PASS |
| 73 | aperçu | reçu nommé | « Reçu de l'acompte : établi d'après la facture d'acompte, à refaire avec elle » | PASS |
| 73 | aperçu | aucun document deux fois | « Livraison du matériel LIV-202612-0006 » sur **deux lignes identiques** | **FAIL** |
| 95 ZK Livraison — test (CHT-202612-0028) | aperçu | aucun document deux fois | « Livraison du matériel LIV-202612-0028 » sur **deux lignes identiques** | **FAIL** |
| 95 | enregistré une fois | contrat, livraison, réception au nouveau nom | PDF CTR, LIV (les deux), REC : « ZC Repreneur — test », ancien nom absent | PASS |
| 95 | enregistré | quitus au nouveau nom | le PDF CLO (brouillon PROJET) n'imprime **aucun** nom de client | non vérifiable sur la pièce |
| 95 | enregistré | devis, facture, reçu restent à l'ancien nom | devis accepté PDF DEV-ZK-13, liste des factures (FAC-202612-0020), reçu REC-0001 : « ZK Livraison — test » | PASS |
| 95 | enregistré | trace | « Client : ZC Repreneur — test (avant : ZK Livraison — test) — par Responsable » | PASS |

Origine du doublon : l'onglet Contrats montre deux brouillons de livraison sous le même numéro, « Livraison du matériel — reste à régler » et « Livraison du matériel — 90 % réglés ». L'aperçu enlève ce qui les distingue ; le lecteur voit deux fois la même ligne.

Captures : `c1-05-73-apercu.png`, `c2-apercu-95.png`, `c2-05-contrats-apres.png`, `c2-acte-1.pdf` à `c2-acte-5.pdf`, `c3-devis-accepte.pdf`, `c3-recu-acompte.pdf`.

## Non vérifié
- PDF du compte-rendu par le lien public client.
- PDF de la facture FAC-202612-0020 : nom lu dans la liste, pas dans la pièce.
- Nom du client sur le quitus.
- Points 2 et 3 à 390 ; rev_responsable à 390 (point 1).

## Laissé modifié sur la pile
- Chantier 68 Omar Tazi : Consignes d'accès et Notes remplies (vides avant), 26 notes au fil.
- Intervention 2 : une note d'historique.
- Chantier 95 (CHT-202612-0028) : client passé de « ZK Livraison — test » à « ZC Repreneur — test ».
- Chantier 73 et comptes utilisateurs : rien d'enregistré.
