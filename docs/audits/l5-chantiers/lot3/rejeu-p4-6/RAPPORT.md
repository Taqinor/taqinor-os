# Rejeu P4 (droits), tour 6 — six comptes, dix écrans

Version servie : `3d3e6c5a89`. Écran http://127.0.0.1:5261, serveur http://127.0.0.1:8051. Jour : jeudi 24/12/2026. Captures dans ce dossier.

## Verdict : PROCHE

- Les champs de montant, les coûts et les marges restent fermés à qui n'y a pas droit ; les actes à montants sont refusés au Technicien avec une phrase claire.
- **Deux majeurs.** Un client qui a demandé à ne plus être contacté se voit encore proposer « Appeler » et « WhatsApp ». Le Technicien lit encore des montants dans quatre textes libres.
- Le Directeur n'est plus bloqué : saut, recul, annulation et suppression lui sont offerts, avec motif ou confirmation.

### Ce qui sépare de FIDÈLE

| Point | Gravité | Fermable |
|---|---|---|
| P46-01 client opposé, contact offert | majeur | par le code |
| P46-02 (reste de P45-01) quatre textes libres non masqués | majeur | par le code |
| P46-03 montant écrit sans « DH » | moyen | par le code |
| P46-05 refus muet, Admin Ventes, onglet Photos | moyen | par le code |
| P46-06 chantiers du Technicien, listes qui se contredisent | moyen | par le code |

Restent aussi trois mineurs : P46-04, P45-07 et P43-07, tous fermables par le code. Aucun point ne demande une décision de Reda.

## Sort des points du tour 5

| Point | Sort | Preuve à l'écran |
|---|---|---|
| P45-01 montant dans un texte libre, Technicien | PARTIEL | Réserve, fil, Réception, historique et acte de réception : « [montant réservé au bureau] ». Quatre autres textes laissent le chiffre : P46-02. Montant sans devise : P46-03 |
| P45-02 refus à l'ouverture du Planning, Admin Ventes | RÉGLÉ | Deux ouvertures isolées : aucun message, aucune réponse 4xx. `adminventes_planning-2.png` |
| P45-03 « Supprimer » une intervention, Directeur | RÉGLÉ | Fiche 73, Interventions : « Éditer », « Annuler l'intervention », « Supprimer ». `directeur_interventions-ch73.png` |
| P45-04 acte de livraison contradictoire | RÉGLÉ | « Pose commencée le 23 décembre 2026 » ; « dès l'encaissement » absent des actes 27, 28 et 29. Il reste dans le contrat (26), à propos de la commande du matériel : normal |
| P45-05 annuler sans savoir laquelle | RÉGLÉ | Colonne « État ». Confirmation : « Pose du mercredi 23 décembre 2026, état « Terminée » — elle quittera le planning. Le motif est obligatoire. » `directeur_ch73-pose-terminee_annuler.png` |
| P45-06 vignette cassée, Admin Ventes | RÉGLÉ | « Photo non accessible » à la place de l'image cassée. `adminventes_fiche73.png` |
| P45-07 bouton sans issue | PARTIEL | Réglé sur la fiche 71 : « Renseigner le dossier réseau — À faire par le responsable du chantier. » (`adminventes_fiche71-t6.png`) et sur les cartes « À placer » (« Se place dès que… »). Pas réglé : Technicien et Admin Ventes ont encore « Ouvrir le planning » sur un conflit, et le Planning montre la proposition sans bouton ni nom de qui la règle. `technicien_aujourdhui.png`, `technicien_planning.png`, `adminventes_aujourdhui.png` |

Points plus anciens :

| Point | Sort | Preuve |
|---|---|---|
| P43-01 recul de deux étapes, Directeur | RÉGLÉ | « Passer outre en tant que directeur ? », motif exigé, écrit au fil. `directeur_recul-deux_1-dialogue.png`, `directeur_fil80-apres-recul.png` |
| P43-02 Technicien et équipes | RÉGLÉ | 403 « Seul le bureau crée, modifie ou supprime une équipe de pose. » |
| P43-03 « Indisponibilité », Admin Ventes | RÉGLÉ | Bouton absent |
| P43-04 date de pose de l'acte | RÉGLÉ | Voir P45-04 |
| P43-05 `prix_achat`, `marge_pct` (constat) | INCHANGÉ | La fiche du Directeur charge toujours `stock/produits/` avec les deux champs ; rien à l'écran ; aucun autre profil ne les reçoit |
| P43-07 (mineur) | NON FAIT | Acte de livraison : « Installation et mise en service, 1 » sous « Le matériel livré » |

## Constats

**P46-01, majeur. Un client qui a demandé à ne plus être contacté est offert à l'appel et au WhatsApp.** Chantier 81 « Villa Opposée — test » ; sur sa fiche commerciale, « Ne plus contacter : Non → Oui » (`directeur_lead-oppose.png`). Gestes : Responsable, puis Directeur, puis Admin Ventes, ouvrir la fiche 81. « Appeler » et « WhatsApp » sont actifs comme pour tout le monde. Le clic sur WhatsApp part vers wa.me (arrêté par mon script, rien d'envoyé). Le motif n'est lisible nulle part sur la fiche. `responsable_fiche81.png`, `responsable_ch81_clic-WhatsApp.png`, `adminventes_ch81_clic-WhatsApp.png`. « Appeler » : lien d'appel lu dans la page, pas cliqué. La fiche commerciale garde elle aussi un bouton « WhatsApp » vert. Attendu : aucun des deux, et la raison écrite à leur place.

**P46-02, majeur, reste de P45-01. Le Technicien lit « 900 DH » dans quatre textes libres.** Textes posés par le Responsable sur le chantier 73 (appels au serveur), lus ensuite à l'écran par le Technicien :

| Texte | Où il le lit | Capture |
|---|---|---|
| Consignes d'accès : « badge chez le gardien, lui remettre 900 DH » | Carte client de la fiche ; panneau d'intervention, onglet Trajet ; Tout le détail | `technicien_libre_fiche73.png`, `technicien_libre_panneau-trajet.png` |
| Notes du chantier : « acompte de 900 DH pris en espèces » | Tout le détail, Aperçu | `technicien_libre_notes-chantier.png` |
| Compte rendu : « pose avancée, retenue de 900 DH » | Tout le détail, Interventions | `technicien_libre_detail-interventions.png` |
| Mémo dicté : « dire au client de régler 900 DH au gardien » | Intervention, Mémos | `technicien_libre_iv4-Memos.png` |

Le même compte rendu est bien masqué dans l'historique de l'intervention : la règle existe, elle n'est pas appliquée partout. Réponses qui servent le chiffre : `chantiers/`, `chantiers/73/`, `interventions/`, `interventions/4/`, `interventions/4/memos/`, `interventions/ma-tournee/`. Le ticket SAV né de la réserve lui est fermé (404).

**P46-03, moyen. Un montant écrit sans « DH » passe.** Dans le fil de la fiche 73, le Technicien lit « reste 4 500 à encaisser, chèque de 7 000 remis au chef », « Le client paie 12 000 en espèces », « Il doit encore 3 200 au maçon ». `technicien_fiche73-fin.png`. C'est la façon courante d'écrire une somme. Bien masqués : « Retenue de 900 DH », « Deux mille dirhams ». Pas de masquage de trop : « 3 câbles », « 2 crochets », « Facture FA-T6 » restent lisibles.

**P46-05, moyen. L'Admin Ventes reçoit un refus muet à l'onglet Photos.** Fiche 75, puis 74 : Tout le détail, Photos. « Accès réservé aux rôles du module. » s'affiche en bas à droite ; l'onglet marche. Cause vue : 403 sur `installations/interventions/`. Deux fois sur deux. C'est la phrase de P45-02, à un autre endroit : ni ce qui est refusé, ni quoi faire. `adminventes_detail75-Photos-toast.png`, `adminventes_detail74-Photos-toast.png`.

**P46-06, moyen. Le Technicien ne retrouve pas ses chantiers.** Son tableau et Aujourd'hui annoncent « 1 chantier en cours » (Usine Atlas). Son Planning lui montre aussi Omar Tazi aujourd'hui et Riad Fassi samedi ; Ma journée lui donne Omar Tazi comme « Prochaine intervention » ; la fiche d'Omar Tazi s'ouvre pour lui par son adresse. Mais ce chantier est absent du tableau, de « Sur le terrain aujourd'hui » et des « 7 prochains jours ». `technicien_chantiers-2.png`, `technicien_aujourdhui.png`, `technicien_planning.png`, `technicien_tel_ma-journee.png`, `technicien_fiche68-fin.png`. Attendu : la même liste partout. Ses droits n'en sont pas élargis, la fiche lui est déjà ouverte.

**P46-04, mineur. Le masquage efface toute la phrase.** Le Technicien a écrit « le gardien a avancé 900 DH pour le sable » : son propre mot devient « [montant réservé au bureau] », sans rien d'autre. `technicien_fiche73-fin.png`. Même chose pour une réserve dans l'acte de réception qu'il ouvre : le travail à faire disparaît avec le chiffre. Attendu : masquer le chiffre, garder la phrase.

## Table profil × écran

Captures : `<profil>_<écran>.png`. Pour chaque page, texte et réponses du serveur relus (montants, coûts, erreurs).

| Écran | Directeur | Responsable | Technicien | Commercial | Admin Ventes |
|---|---|---|---|---|---|
| Aujourd'hui | PASS | PASS | FAIL P45-07, P46-06 | PASS refus clair | FAIL P45-07 |
| Chantiers | PASS saut et recul avec motif | PASS saut refusé, raison dite | FAIL P46-06 | PASS aucun chantier à lui, dit | PASS lecture, sans glisser |
| Planning | PASS | PASS | FAIL P45-07 | PASS refus clair | FAIL P45-07 |
| Matériel | PASS | PASS | PASS | PASS réduit au chargement | PASS |
| Fiche | FAIL P46-01 | FAIL P46-01 | FAIL P46-02, 03, 04 | PASS « pas dans vos chantiers » | FAIL P46-01, 05 |
| Réception | PASS | PASS | PASS montants masqués | PASS refus clair | PASS |
| Ma journée | PASS vide, dit | PASS vide, dit | PASS | PASS refus clair | PASS refus clair |
| Sur le toit | PASS (note) | PASS (note) | PASS | PASS refus clair | PASS refus clair |
| Fin de journée | PASS (note) | PASS (note) | PASS | PASS refus clair | PASS refus clair |
| Ce que voit le client | PASS | PASS | PASS | non essayé | PASS |

Note : l'intervention 4 n'est pas dans leur journée, l'écran le dit et renvoie à Ma journée. L'écran lui-même n'a pas été vu avec ces deux profils.

Compte : **40 PASS, 9 FAIL, 1 non essayé.**

**rev_technicien2 : PASS.** Aucun chantier, « Aucun chantier ne vous est confié pour le moment. » ; Planning « Non visible » ; fiches et réceptions des autres introuvables. `technicien2_aujourdhui.png`, `technicien2_planning.png`.

## Montants et coûts

| Profil | À l'écran | Servi |
|---|---|---|
| Directeur | Ventes, et le coût « (vous seul le voyez) » | `cout/` ouvert ; `prix_achat`, `marge_pct` (P43-05) |
| Responsable, Admin Ventes | Ventes ; ni coût ni marge | `cout/` et contrôle budgétaire refusés |
| Technicien | Aucun montant, sauf textes libres (P46-02, 03) | Aucun champ de montant ; actes 26 et 30 : 403 « Ce document porte des montants : il n'est pas visible avec votre profil. » ; actes 27, 28, 29 sans montant |
| Commercial | Aucun montant | Refus ou listes vides |
| Aperçu client (73, 75) | Aucun montant, « Aucun prix n'y figure » | Aucun champ de montant |

## Le Directeur

- Saut avant et recul de deux étapes, motif obligatoire : PASS.
- Annuler une intervention terminée (pose du 23/12, chantier 73) : offert ; arrêté à la confirmation. PASS.
- Supprimer une intervention : offert, « Elle ne pourra pas être récupérée ; la suppression sera notée dans le fil du chantier. » ; arrêté à la confirmation. PASS.

## Aussi vérifié

- Chantier 82 : « Client sans nouvelle depuis 9 jours » sur la carte. PASS. `directeur_chantiers.png`.
- Responsable, glisser de deux étapes : « Mouvement impossible : un chantier ne peut avancer ou reculer que d'une étape à la fois. » `responsable_glisser-saut.png`.
- Aucun « [object Object] », aucun JSON brut, aucune page blanche.

## À ne pas casser

Les refus par page avec retour ; les actes sans montant ; « vous seul le voyez » ; le motif écrit au fil ; la confirmation qui nomme la pose, sa date et son état ; « À faire par… » sur la prochaine action ; le masquage qui laisse passer « 3 câbles ».

## À vérifier (non prouvé)

- Signature sur le téléphone du Technicien : si l'acte affiché cache la réserve, le client signerait un texte incomplet. Vu dans l'aperçu du Technicien seulement ; jamais signé.
- Une note de plusieurs lignes s'affiche d'un seul bloc dans le fil. Elle a été posée par appel au serveur, pas tapée à l'écran.
- Ce qui suit la confirmation d'annulation ou de suppression.

## Non essayé

Commercial sur un chantier à lui (il n'en a aucun) ; page publique du client par son lien (aperçu interne seulement) ; suppression d'une intervention réellement signée (non repérée dans les données) ; signature, envoi, annulation et suppression (interdits).

## Laissé changé dans la base

- Chantier 73, **remis en état et relu** : notes, consignes d'accès et compte rendu de l'intervention 4 sont de nouveau vides.
- Chantier 73, **resté** : deux notes au fil commençant par « T6 droits » ; deux lignes « Intervention modifiée : Pose » ; réserve 7 sur l'intervention 4 (« fuite au presse-étoupe, retenue de 800 DH ») et le ticket SAV 8 né d'elle ; mémo dicté 1 sur l'intervention 4. Rien n'a été supprimé, la consigne l'interdit.
- Chantier 80 : avancé puis reculé, revenu à « Matériel commandé » (relu) ; lignes de passage et de passe-outre au fil.
