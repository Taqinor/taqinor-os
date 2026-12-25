# Rejeu P4 (droits), tour 7 — six comptes, dix écrans

Version servie : `ff56ad77f1`. Écran http://127.0.0.1:5261, serveur http://127.0.0.1:8051. Jour : jeudi 24/12/2026. Captures dans ce dossier.

## Verdict : PROCHE

- Les champs de montant, coûts et marges restent fermés à qui n'y a pas droit. Le Directeur n'est jamais bloqué. La suppression d'une intervention est refusée par le serveur à tout autre que lui.
- **Le masquage des textes libres est incomplet.** Le Technicien lit encore des montants à sept endroits. Un texte interne avec montant sort aussi dans le PDF du client.
- **Chantier 81 :** contact fermé pour Directeur et Responsable, encore offert à l'Admin Ventes, et à tous les trois sur la fiche commerciale.

### Ce qui sépare de FIDÈLE

| Point | Gravité | Fermable |
|---|---|---|
| P47-01 consignes et horaires d'accès, PDF, recherche : montants lus par le Technicien | majeur | par le code |
| P47-02 consignes d'accès internes et montants dans le PDF du client | majeur | par le code |
| P47-03 la recherche montre un ticket hors périmètre, montant compris | majeur | par le code |
| P46-01 (reste) client opposé : contact offert | majeur | par le code |
| P46-03 (reste) montant sans « DH » dans le fil | moyen | par le code |
| P47-04 le masquage efface des nombres qui ne sont pas des montants | moyen, régression | par le code |
| P45-02 et P46-05 refus muet, Admin Ventes, Planning et Photos | moyen, régression au Planning | par le code |
| P46-06 chantiers du Technicien, listes qui se contredisent | moyen | par le code |
| P47-05 « Aucun ticket SAV sur ce chantier », faux, Admin Ventes | moyen | par le code |

Mineurs : P47-06, P47-07, P43-07, tous fermables par le code. Aucun point ne demande une décision de Reda.

## Où un montant fuit encore

Textes posés en Responsable sur le chantier 73 : « retenue de 900 DH, avance DH 900, reste 4 500 à encaisser ».

| # | Profil | Endroit | Preuve |
|---|---|---|---|
| 1 | Technicien | Fiche 73, carte client : consignes d'accès en clair (bureau et téléphone) | `technicien_libre_fiche73.png` |
| 2 | Technicien | Panneau d'intervention, onglet Trajet : horaires d'accès « gardien 900 DH ». Servi aussi par `chantiers/`, `chantiers/73/`, `interventions/`, `interventions/4/`, `interventions/ma-tournee/` | `technicien_libre_panneau-trajet.png` |
| 3 | Technicien | Recherche globale : sous-titre du ticket SAV | `technicien_recherche-globale.png` |
| 4 | Technicien | Ticket SAV, « Rapport d'intervention (PDF) » | `technicien_sortie-sav-1.png`, texte du PDF relu |
| 5 | Technicien | `sav/tickets/8/fiche-pdf/` : servi, aucun bouton vu | texte du PDF relu |
| 6 | Technicien | Intervention, « Compte-rendu PDF », section « Accès au site » | `technicien_sortie-iv4Outils-1.png`, texte du PDF relu |
| 7 | Technicien | Fil du chantier, montants sans devise (P46-03) | texte du fil relu à l'écran |
| 8 | Technicien 2 | Recherche globale : ticket d'un chantier qui n'est pas le sien | `technicien2_recherche-globale-sav.png` |
| 9 | Commercial | Recherche globale : même ticket, hors de ses chantiers | `commercial_recherche-globale.png` |
| 10 | Client | PDF du compte rendu, section « Accès au site » | `client_page-compte-rendu.png`, `client_compte-rendu-73.pdf` |

À part : `chantiers/73/rapport-energie/` sert au Technicien un PDF avec « 336 000,00 MAD sur la période » et « 1,75 MAD/kWh ». Aucun bouton vu ; c'est une économie calculée, pas une vente. Constat seulement.

**Bien masqués pour le Technicien :** réserve (Réception, intervention), consignes d'accès du panneau Trajet, notes du chantier, notes de réception, compte rendu à l'écran, mémo dicté, ticket SAV (description, instructions, historique, note), fil avec devise. « Prix du câble à revoir, rangée 3 » reste lisible partout.

## Sort des points du tour 6

| Point | Sort | Preuve |
|---|---|---|
| P46-01 client opposé | PARTIEL | Directeur et Responsable : « Appeler » et « WhatsApp » inactifs, « Contact refusé : la personne a demandé à ne plus être contactée ». Admin Ventes : les deux actifs, aucune raison. Fiche commerciale 2401 : téléphone et WhatsApp offerts aux trois. `directeur_contact_fiche81.png`, `adminventes_contact_fiche81.png`, `directeur_contact_lead-page81.png` |
| P46-02 (P45-01) textes libres | PARTIEL | Notes, compte rendu et mémo réglés ; consignes d'accès seulement au panneau : P47-01 |
| P46-03 montant sans « DH » | PARTIEL | Masqués : « chèque de 7 000 », « reste 4 500 à encaisser ». Passent : « Le client paie 12 000 en espèces », « Il doit encore 3 200 au maçon », « Le client doit 5 600 », « Il reste 8 300 sur la facture », « On lui a donné 1 500 pour le sable », « 2 400 en liquide au gardien » |
| P46-04 toute la phrase effacée | RÉGLÉ | Seul le chiffre est remplacé (mais voir P47-04) |
| P46-05 refus muet, onglet Photos | NON FAIT | Fiches 75, 74 et 73 : « Accès réservé aux rôles du module. » `adminventes_rejeu-75-photos.png` |
| P46-06 chantiers du Technicien | NON FAIT | « 1 chantier en cours » (Atlas) ; Planning montre aussi Tazi et Fassi ; Ma journée donne Tazi comme prochaine intervention. `technicien_aujourdhui.png`, `technicien_ma-journee.png` |
| P45-07 bouton sans issue | RÉGLÉ | Planning : « Lecture seule avec votre compte : un responsable des chantiers règle ce conflit. » `adminventes_rejeu-planning.png` |
| P45-02 refus à l'ouverture du Planning, réglé au tour 6 | RÉGRESSION | Trois passages sur trois : même message, 403 sur les interventions des chantiers 68 et 70. `adminventes_rejeu-planning.png` |
| P43-05 `prix_achat`, `marge_pct` (constat) | INCHANGÉ | Chargés par la fiche du Directeur seulement, pas affichés |
| P43-07 acte de livraison | NON FAIT | Actes 27 et 28 : « Installation et mise en service, 1 » sous « Le matériel livré » |

## Contre-vérifications du tour 7

- **Suppression d'une intervention, PASS.** Essayée sur une intervention créée pour cela. Responsable : 403 « Supprimer une intervention est réservé au Directeur : demandez au Directeur. Pour l'écarter sans la supprimer, annulez-la. » Technicien, Technicien 2, Commercial, Admin Ventes : 403. Aucun bouton « Supprimer » pour Responsable, Technicien, Admin Ventes. L'intervention existe toujours après les cinq essais. `responsable_interventions73.png`.
- **Directeur, PASS.** Suppression et annulation offertes sur la pose terminée du 23/12 ; arrêté à la confirmation. `directeur_ch73-pose-terminee_supprimer.png`, `directeur_ch73-pose-terminee_annuler.png`.
- **Saut avant et recul de deux étapes, Directeur, chantier 80, PASS.** Motif exigé, écrit au fil. `directeur_saut-avant_1-dialogue.png`, `directeur_fil80-apres-recul.png`.
- **Actes, Technicien, PASS.** 26 et 30 : 403 « Ce document porte des montants : il n'est pas visible avec votre profil. » 27, 28, 29 : aucun montant.
- **Coûts et marges, PASS.** Aucun autre profil que le Directeur n'en reçoit. À l'écran du Directeur : « vous seul le voyez ».

## Constats nouveaux

**P47-01, majeur.** Lignes 1 à 6 du tableau des fuites. Le même texte est masqué au panneau Trajet et lisible sur la carte client de la fiche. Attendu : la même règle à toutes les sorties, PDF et recherche compris.

**P47-02, majeur. Le PDF remis au client contient les consignes d'accès internes.** Responsable, fiche 73, « Ce que voit le client », « Ouvrir » (Compte rendu d'intervention, 23 déc.), « Télécharger le compte rendu (PDF) ». On y lit « Accès au site », puis « badge chez le gardien, retenue de 900 DH, avance DH 900, reste 4 500 à encaisser ». L'aperçu annonce « Aucun prix n'y figure ». Attendu : pas de section « Accès au site » dans la version du client.

**P47-03, majeur. La recherche ne respecte pas le périmètre.** Technicien 2 (aucun chantier, 0 ticket), écran Tickets SAV, recherche « fuite » : « SAV-202612-0001 — T7-desc : fuite, retenue de 900 DH, avan ». Même résultat pour le Commercial depuis Chantiers ; le clic mène à « Ticket introuvable ». Attendu : aucun résultat.

**P47-04, moyen, régression. Des nombres utiles disparaissent.** Le Technicien lit dans le fil « Il faut avoir [montant réservé au bureau] câbles de rechange » (3), « Remise des [...] clés » (2), « Acompte reçu le [...] décembre » (28), « Payer attention aux [...] crochets du bas » (4). Il ne sait plus combien prendre ni quel jour.

**P47-05, moyen. Admin Ventes : « Aucun ticket SAV sur ce chantier. »** Fiche 73, Tout le détail, Interventions. Le Responsable y voit SAV-202612-0001. L'écran ne demande rien au serveur et affirme une chose fausse. Attendu : « Non visible avec votre compte ». `adminventes_interventions73.png`, `responsable_tickets73.png`.

**P47-06, mineur. Une note tapée pendant l'envoi de la précédente est perdue.** Fiche 73, Responsable : le champ se vide quand le premier envoi finit. `responsable_note_pendant-envoi.png`, `responsable_note_apres-envoi.png`.

**P47-07, mineur. Le Technicien a deux boutons qui lui sont refusés.** « Exporter Excel » des tickets : « Droit « Exporter » manquant (sav_export). », avec un nom technique (`technicien_sortie-savxlsx-0.png`). « Générer le lien du compte-rendu » : 403 « Vous n'avez pas la permission d'effectuer cette action. »

## Table profil × écran

Captures : `<profil>_<écran>.png`.

| Écran | Directeur | Responsable | Technicien | Commercial | Admin Ventes |
|---|---|---|---|---|---|
| Aujourd'hui | PASS | PASS | FAIL P46-06 | PASS refus clair | PASS |
| Chantiers | PASS | PASS | FAIL P46-06 | FAIL P47-03 (recherche) | PASS |
| Planning | PASS | PASS | PASS | PASS refus clair | FAIL P45-02 |
| Matériel | PASS | PASS | PASS | PASS | PASS |
| Fiche | PASS | FAIL P47-06 | FAIL P47-01, 04, P46-03 | PASS « pas dans vos chantiers » | FAIL P46-01, 05, P47-05 |
| Réception | PASS | PASS | PASS montants masqués | PASS refus clair | PASS |
| Ma journée | PASS vide, dit | PASS vide, dit | FAIL P47-01 (réponse du serveur ; rien à l'écran) | PASS refus clair | PASS refus clair |
| Sur le toit | PASS (note) | PASS (note) | PASS | PASS refus clair | PASS refus clair |
| Fin de journée | PASS (note) | PASS (note) | PASS | PASS refus clair | PASS refus clair |
| Ce que voit le client | PASS aperçu | FAIL P47-02 | PASS aperçu | non essayé | PASS aperçu |

Note : « Cette intervention n'est pas dans votre journée. » ; l'écran lui-même n'a pas été vu avec ces deux profils. Le PDF du client n'a été ouvert qu'en Responsable ; il est le même pour tous.

Compte : **40 PASS, 9 FAIL, 1 non essayé.**

**rev_technicien2 :** aucun chantier, aucune intervention, fiches 60 à 90 introuvables, messages clairs : PASS. Seule brèche : la recherche (P47-03).

Six profils sur quinze adresses : aucun « [object Object] », aucun JSON brut, aucune page blanche.

## À ne pas casser

Le refus de suppression qui dit quoi faire ; « Contact refusé : … » ; « Lecture seule avec votre compte : … » ; les actes sans montant ; « vous seul le voyez » ; le passe-outre avec motif ; la confirmation qui nomme la pose, sa date et son état.

## Non essayé

Commercial sur un chantier à lui (il n'en a aucun) ; saut refusé au Responsable (pas rejoué) ; suppression d'une intervention dont la signature est certaine ; ce qui suit la confirmation ; signature, envoi, annulation (interdits).

## À vérifier (non prouvé)

- Aujourd'hui du Technicien : « Équipe Hamza : pas encore en route » alors qu'elle est « rentrée au dépôt ». D'autres relecteurs agissaient en même temps.
- Admin Ventes : un 403 silencieux (`chantiers/<id>/conf…/`) à chaque fiche, sans effet vu.

## Laissé changé dans la base

- Chantier 73, **remis en état et relu** : notes, consignes d'accès, horaires d'accès, notes de réception, et compte rendu de l'intervention 4 sont de nouveau vides.
- Chantier 73, **resté** : quatre notes au fil commençant par « T7 » ; réserves 4 et 5 sur l'intervention 4 ; ticket SAV 8 né de la réserve 4 (confié à Hamza Chef, description, instructions, une note) ; mémo dicté 1 ; **intervention 19, contrôle du 15/03/2027**, « T7-suppr : essai de droit de suppression » ; les lignes d'historique de ces gestes.
- Chantier 80 : avancé puis reculé, revenu à « Matériel commandé », pose du 28/12 inchangée (relu) ; six lignes de passage et de passe-outre restent au fil.
- Une erreur de ma part : mon script a cliqué « Générer le lien du compte-rendu » en Technicien. Le serveur a refusé, aucun lien créé.
