# APOD5 — rejeu en direct, trois comptes, 1440

Pile de revue : écran http://127.0.0.1:5261, serveur http://127.0.0.1:8051, `main` au commit a424eeca72 (commit donné par le mandat, non relu par moi).
Joué le 27/12/2026, horloge du navigateur figée au 26/12/2026 10:30.
Captures : `cap/`. Scripts et relevés bruts : `scripts/` (`r0`, `e0` à `e5`, `.mjs` et `.json`).

## Comptes
- Directeur : rev_directeur. Il porte « Voir le journal » et le droit de passe-outre.
- Administrateur : rev_admin. **Son rôle ne porte PAS « Voir le journal »** (lecture du journal : 403 ; sur 17 rôles, seul Directeur a ce droit). La condition du texte n'est pas remplie. Je n'ai pas changé ce rôle, partagé par la pile.
- Commercial : rev_commercial.

Conséquence : les « PASS (R) » de l'Administrateur valent pour un Administrateur SANS « Voir le journal ». Que ce droit ne donne pas à lui seul le passe-outre n'est pas prouvé ici.

## Tableau

| Garde | Compte | Geste | Attendu | Lu | Relu (rechargement + API) | Journal | Verdict |
|---|---|---|---|---|---|---|---|
| 1 facture émise supprimée | Directeur | Supprimer FAC-202612-0027 (36 100,00), Annuler | dialogue avec effet, aucun message, inchangée | dialogue : stock de la vente rendu, trou dans la numérotation ; aucun message | ligne présente, émise, 36 100,00 | aucune ligne | PASS |
| 1 | Directeur | même geste, Passer outre | supprimée | DELETE 204 | ligne absente, API 404 ; stock 294→302, 31→32, 76→80 | #2371 « Passe-outre du directeur : Suppression de la facture FAC-202612-0027 (Émise) » | PASS (défaut 1) |
| 1 | Administrateur | menu de FAC-202612-0028, puis DELETE par l'API | refus simple | pas de « Supprimer » au menu ; 409 « Seule une facture brouillon peut être supprimée… », sans proposition de passe-outre | émise, inchangée | aucune | PASS (R) |
| 1 | Commercial | idem | refus simple | pas de « Supprimer » au menu ; 403 « Vous n'avez pas la permission… » | émise, inchangée | aucune | PASS |
| 2 devis accepté modifié | Directeur | DEV-202612-0003, Kit fixation 4→5, Enregistrer, Annuler | dialogue avec effet, aucun message, inchangé | dialogue : reste accepté, même référence, chantier et factures inchangés ; aucun message | 4 kits, 36 100,00 | aucune ligne | PASS |
| 2 | Directeur | même geste, Passer outre | modifié | 200 | 5 kits, 36 600,00, toujours accepté | #2385 « … total TTC 36100.00 → 36600.00 » | PASS |
| 2 | Administrateur | menu, adresse directe de l'éditeur, PATCH par l'API | refus simple | « Éditer » grisé « Devis accepté : révisez-le » ; l'adresse directe ramène à la liste ; 409 « Devis figé — révisez-le… », sans passe-outre | inchangé | aucune | PASS (R) |
| 2 | Commercial | idem | refus simple | idem | inchangé | aucune | PASS |
| 3a client d'un chantier clôturé | Directeur | CHT-202612-0055, autre client, Enregistrer le client, Annuler | dialogue avec effet, aucun message, inchangé | dialogue : « client : ZH Chantier — test → ZH Autre client — test » ; aucun message | ancien client | aucune ligne | PASS |
| 3a | Directeur | même geste, Passer outre | client changé | 200 | nouveau client, toujours clôturé | #2390 « … Modification des champs gelés du chantier clôturé… » ; le changement lui-même est en #2389 | PASS |
| 3b chantier clôturé rouvert | Directeur | statut Réceptionné, motif saisi, Annuler | dialogue avec effet, aucun message, inchangé | dialogue : facturation, garantie et parc le considèrent clos ; aucun message | clôturé | aucune ligne | PASS |
| 3b | Directeur | même geste, Passer outre | rouvert | « Enregistré. » | Réceptionné, verrou levé | #2396 « … Réouverture du chantier clôturé… » | PASS |
| 3a et 3b | Administrateur | fiche, puis PATCH par l'API | refus simple | client en lecture seule, statut limité à « Clôturé » ; API : client 400 « champ gelé », statut sans motif 409, avec motif 403 « seul un Directeur peut le rouvrir » ; jamais de passe-outre | inchangé | aucune | PASS (R) |
| 3a et 3b | Commercial | idem | refus simple | état seul, « Le détail est suivi par le bureau. » ; API 403 pour le client et le statut | inchangé | aucune | PASS |
| 4 acte signé rouvert | Directeur | chantier 119, REC-202612-0052, Rouvrir, Annuler | dialogue avec effet, aucun message, inchangé | dialogue : redevient brouillon, PDF signés retirés du portail, version signée conservée ; aucun message | signé, version 1 | aucune ligne | PASS |
| 4 | Directeur | même geste, Passer outre | rouvert | brouillon, version 2 | brouillon, version 2 | #2401 « … Réouverture d'un acte signé — REC-202612-0052 » | PASS |
| 4 | Administrateur | carte de l'acte, puis appel API | refus simple | pas de « Rouvrir » ; 409 « Cet acte est signé : il ne se rouvre pas. », sans passe-outre | toujours signé | aucune | PASS (R) |
| 4 | Commercial | fiche 119, puis appel API | refus simple sur un acte qu'il voit | « Chantier introuvable » ; API 404 ; aucun dialogue | acte toujours signé | aucune | NON JOUABLE : aucun acte signé sur un chantier à lui, et signer m'est interdit |
| 5 session de support sur le Directeur | Directeur | Autoriser | 200 | écran « Aucune demande. » ; API sur un numéro inexistant : 404 | sans objet | aucune | NON JOUABLE |
| 5 | Administrateur | Autoriser | 400, sans session ouverte | idem, 404 | sans objet | aucune | NON JOUABLE |
| 5 | Commercial | Autoriser | 403 | écran « Accès refusé (403) » ; liste des demandes 403 ; « Autoriser » sur un numéro inexistant : 404 | sans objet | aucune | NON JOUABLE |

(R) = réserve : Administrateur sans « Voir le journal ».

Les numéros de journal viennent de l'API. À l'écran, `/journal` au 27/12/2026 montre les cinq lignes de passe-outre des gardes 1 à 4 ; aucune au nom de l'Administrateur ou du Commercial (`J-directeur-01`, `J-directeur-02`). Ma première lecture de cet écran était vide parce qu'il s'ouvre au 26/12, date figée du navigateur : artefact du banc, pas un défaut.

## Garde 5 : ce qui manque exactement
- Une demande naît de l'écran `/admin/impersonation/demander` (POST `/adminops/impersonation/`, motif et utilisateur visé). Le serveur la réserve à un compte support de l'éditeur ou super-utilisateur.
- Mes trois comptes y reçoivent 403 « Réservé au staff support de l'éditeur. » Il faut donc un compte support utilisable par le relecteur, qui crée une demande visant rev_directeur. Elle expire en 30 minutes (lu dans le code).
- Les trois 404 ne prouvent rien : le serveur cherche la demande AVANT de contrôler le rôle.
- Lu dans le code, non joué : le refus « Seul le Directeur consent à une session support sur un compte Directeur. » (`backend/django_core/apps/adminops/impersonation_service.py`).

## Verdict global (hors sondes)
**APOD5 n'est pas clos.** Aucun FAIL sur les gestes joués : les quatre gels par statut tiennent. Il reste trois manques :
1. un Administrateur dont le rôle porte « Voir le journal » (4 gardes) ;
2. un acte signé visible du Commercial (garde 4) ;
3. une demande de support visant le Directeur (garde 5, trois comptes).

Le « fini quand » exige aussi un enregistrement PASS dans `docs/audits/acceptation/APOD/` et les sondes : hors de mon mandat, non faits.

## Défauts
1. **Mineur — total faux après suppression d'une facture.** Directeur, `/ventes/factures`, supprimer une facture émise puis Passer outre. Environ 4,5 s après, sans recharger : « Total dû 79 954,00 MAD » et « 3 factures à encaisser », alors que le même écran dit « Reste à encaisser 43 854,00 MAD » et « Émises 2 ». Juste après rechargement. Attendu : tous les chiffres suivent. Vu une fois. `G-directeur-05`, `G-directeur-06`.
2. **Mineur — écrans de support sans mise en forme.** `/admin/impersonation/demander` : la zone « Motif » n'a pas de cadre et « Continuer » ressemble à du texte. `/admin/impersonation` : texte nu, titre compris. Attendu : l'habillage des autres écrans. `I-directeur-07`, `I-directeur-08`.
3. **Cosmétique — dialogue du client.** Une espace avant le point final : « ZH Autre client — test . ». `H-directeur-01`.

Observations, non comptées comme défauts :
- Réouverture d'un chantier : le motif est demandé deux fois, obligatoire sur la fiche puis facultatif dans le dialogue (`H-directeur-07`, `H-directeur-08`).
- Après « Annuler », la fiche chantier montre encore le nouveau client non enregistré ; l'ancien revient au rechargement (`H-directeur-02`).

## À vérifier
- L'Administrateur peut remettre une facture émise en brouillon (joué sur FAC-202612-0028, 200, numéro conservé, `J-admin-01`). L'écran ne lui propose ensuite pas « Supprimer » (`K-admin-01`), mais le refus de l'API dit que seule une facture brouillon se supprime. Je n'ai pas appelé cette suppression : si elle passe, un Administrateur supprime en deux temps une facture déjà numérotée, sans passe-outre au journal.
- Retrait des PDF signés du portail et conservation de la version signée, annoncés par le dialogue de la garde 4 : non contrôlés.

## Laissé sur la pile
- **REC-202612-0052 (chantier 119, à l'orchestrateur) était signé en version 1 ; il est maintenant brouillon, version 2.**
- Clients 2687 à 2690 (« ZH … — test ») ; devis 2331, 2332 (accepté, 36 600,00) et 2333 ; chantiers 120, 121, 122 (CHT-202612-0055, réceptionné, client 2690).
- Factures : BROUILLON-122 annulée, BROUILLON-123 brouillon, FAC-202612-0028 remise en brouillon par rev_admin. FAC-202612-0027 supprimée : trou dans la numérotation, stock de trois articles rendu.
- Aucun acte signé, aucun message envoyé, aucun chantier supprimé, aucun rôle modifié.
