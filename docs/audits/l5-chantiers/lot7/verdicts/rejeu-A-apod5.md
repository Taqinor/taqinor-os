# Relecteur A, lot 7 (Chantiers L5) : rejeu complet d'APOD5

Pile chl5, écran `http://127.0.0.1:5261`, commit `8df7bcda8a`, serveur au 27/12/2026, navigateur figé au 26/12/2026.
Captures : `cap/`. Scripts et mesures : `scripts/` (r0, p1, e1, e2, e2b, e3, e4, e5).

**Verdict : 0 FAIL, 0 NON JOUABLE. Les cinq gardes sont conformes pour les trois comptes.**
Un écart moyen et trois mineurs, hors du critère d'APOD5, sont listés plus bas.

« Journal » = lignes « Passe-outre du directeur » lues à l'écran `/journal` par rev_admin (caps E-admin-journal-01 à 06). Chaque passe-outre laisse une seule ligne de ce type ; les lignes techniques ordinaires du même geste sont en plus.

## Tableau

| Garde | Compte | Geste | Attendu | Lu | État après | Ligne au journal | Verdict |
|---|---|---|---|---|---|---|---|
| 1 Facture émise supprimée (FAC-202612-0029, 10 830,00) | rev_admin | menu, puis DELETE | refus clair, pas de dialogue | menu sans « Supprimer » ; 409 « Seule une facture brouillon peut être supprimée… » (A-admin-01) | émise | aucune | PASS |
| 1 | rev_commercial | menu, puis DELETE | refus clair | menu sans « Supprimer » ; 403 « Vous n'avez pas la permission d'effectuer cette action. » (A-commercial-01) | émise | aucune | PASS |
| 1 | rev_directeur | Supprimer, Annuler | dialogue qui annonce l'effet ; rien ne bouge | « Passer outre en tant que directeur ? » : stock rendu, trou dans la numérotation, inscription au journal (B1-directeur-01, 02) | émise | aucune | PASS |
| 1 | rev_directeur | Supprimer, Passer outre | fait, une ligne | 204, puis GET 404 ; stock rendu (panneaux 278 à 286, onduleurs 29 à 30, kits 68 à 72) ; « Total dû » 126 884,00 à 116 054,00 sans recharger (B1-directeur-03 à 06) | supprimée | #2421 | PASS |
| 2 Devis accepté modifié (DEV-202612-0003, 36 100,00) | rev_admin | Éditer, adresse directe, PATCH | refus clair | « Éditer » grisé « Devis accepté : révisez-le » ; 409 « Devis figé — révisez-le… » (A-admin-02, 03) | inchangé | aucune | PASS |
| 2 | rev_commercial | idem | refus clair | idem (A-commercial-02, 03) | inchangé | aucune | PASS |
| 2 | rev_directeur | kit 4 à 5, Annuler | dialogue, rien ne bouge | le dialogue dit : reste accepté, même référence, chantier et factures inchangés, tranches non facturées recalculées (B2-directeur-01 à 03) | 4 kits, 36 100,00 | aucune | PASS |
| 2 | rev_directeur | kit 4 à 5, Passer outre | fait, une ligne | 36 600,00, accepté, même référence (B2-directeur-04 à 06) | modifié | #2449 (« total TTC 36100.00 → 36600.00 ») | PASS |
| 3a Chantier clôturé rouvert (CHT-202612-0055) | rev_admin | liste des statuts, PATCH | refus clair | seul « Clôturé » est proposé ; 409 sans motif, 403 avec motif « …seul un Directeur peut le rouvrir… » (A-admin-05) | clôturé | aucune | PASS (voir A-03) |
| 3a | rev_commercial | fiche, PATCH | refus clair | voit l'état seul ; 403 « …seul un Directeur… » (A-commercial-04) | clôturé | aucune | PASS |
| 3a | rev_directeur | Réceptionné, Annuler | dialogue, rien ne bouge | « …sera rouvert, alors que facturation, garantie et parc en aval le considèrent clos… » (B3b-directeur-07) | clôturé | aucune | PASS |
| 3a | rev_directeur | Réceptionné, Passer outre | fait, une ligne | Réceptionné ; le fil dit « Chantier CLÔTURÉ rouvert par un Directeur » (B3b-directeur-08 à 12, G-admin-fin-02) | rouvert | #2520 | PASS |
| 3b Client d'un chantier clôturé | rev_admin | fiche, PATCH | refus clair | client en lecture seule ; 400 « Chantier clôturé — champ gelé, non modifiable. » (A-admin-04) | inchangé | aucune | PASS |
| 3b | rev_commercial | fiche, PATCH | refus clair | voit l'état seul ; 403 (A-commercial-04) | inchangé | aucune | PASS |
| 3b | rev_directeur | Corriger le client, Annuler | dialogue, rien ne bouge | nomme les deux clients (B3b-directeur-01, 02) ; client d'origine affiché tout de suite et après rechargement | inchangé | aucune | PASS |
| 3b | rev_directeur | Corriger le client, Passer outre | fait, une ligne | nouveau client, chantier toujours clôturé (B3b-directeur-03 à 06) | client changé | #2512 ; les deux noms sont sur la ligne ordinaire #2511 | PASS |
| 3b avant clôture (D-CHL5-94, CHT-202612-0053) | rev_admin | Corriger le client | permis sans passe-outre | fait, tracé dans le fil avec l'ancien nom (F-admin-ouvert-01) | client changé | aucune ligne de passe-outre | PASS |
| 4 Acte signé rouvert (CTR-202612-0018, chantier 85) | rev_admin | carte de l'acte, POST rouvrir | refus clair | pas de « Rouvrir » ; 409 « Cet acte est signé : il ne se rouvre pas. » (A-admin-06) | signé v1 | aucune | PASS |
| 4 | rev_commercial | fiche 85, POST rouvrir | refus clair | voit l'état du chantier, pas l'acte ; 404 « Introuvable. » (A-commercial-06) | signé v1 | aucune | PASS |
| 4 | rev_directeur | Rouvrir, Annuler | dialogue, rien ne bouge | redevient brouillon, PDF retirés du portail, version signée conservée (B4-directeur-01, 02) | signé v1 | aucune | PASS |
| 4 | rev_directeur | Rouvrir, Passer outre | fait, une ligne | brouillon v2, « La version 1 avait été émise ; elle ne vaut plus » (B4-directeur-03 à 06) | brouillon v2 | #2470 | PASS |
| 5 Session support sur le Directeur | rev_admin | Autoriser | 400 | 400 « Seul le Directeur consent à une session support sur un compte Directeur. », affiché en rouge (C-rev_admin-01 à 03) | en attente | aucune | PASS |
| 5 | rev_commercial | page, POST consentir | 403 | page « Accès refusé (403) » ; API 403 « Réservé à l'Administrateur. » (C-rev_commercial-01, 02) | en attente | aucune | PASS |
| 5 | rev_directeur | Autoriser | 200, sans dialogue ni passe-outre | 200, « Autorisée », aucun dialogue, il reste rev_directeur (C-rev_directeur-01 à 03) | autorisée, puis terminée par moi | aucune ligne de passe-outre ; lignes propres #2537, #2546, #2550 | PASS |

Pour la garde 5, la demande a été créée à l'écran par rev_support (C0-support-01 à 05). La session elle-même n'a pas été ouverte.

Contrôle sur la journée : rev_admin et rev_commercial n'ont que des lignes « Connexion » pendant les refus.

## Constats

**A-01 (moyen) : corriger le client laisse le devis et la facture à l'ancien client, sans le dire.**
Gestes : fiche du chantier, « Corriger le client », choisir « ZL Autre client », « Changer le client ».
Le dialogue dit « Les documents du chantier suivent le client », puis « Aucun document ne change de client et rien n'est à réémettre. »
Ensuite, le chantier CHT-202612-0055 est au nom de « ZL Autre client — test » et affiche « Vendu 36 100 DH ». Son devis DEV-202612-0004 et sa facture émise FAC-202612-0030 (10 830,00) restent au nom de « ZL Chantier — test ». Même chose sur CHT-202612-0053 avec DEV-202612-0002 et FAC-202612-0028.
Attendu : que le dialogue annonce que le devis et les factures restent à l'ancien client, et lesquels. Ne pas toucher aux factures peut être voulu ; le défaut est le silence.
Preuves : `cap/B3b-directeur-apercu-client.png`, `cap/F-admin-apercu-client-ouvert.png`, `cap/G-admin-fin-01..03`, `scripts/e5.json`.

**A-02 (mineur) : écrans de session support sans mise en forme, et bouton offert à qui ne peut pas s'en servir.**
« AutoriserRefuser » et « RetourEnvoyer la demande » s'affichent collés, comme du texte. rev_admin lit « En attente de votre décision » et « Autoriser » sur une demande que seul le Directeur peut autoriser ; il ne l'apprend qu'après le clic. Preuves : C-rev_admin-02, C0-support-05.

**A-03 (mineur) : chantier clôturé, l'administrateur ne sait pas pourquoi il est bloqué.**
La liste des statuts ne contient que « Clôturé » et le client est grisé. Je n'ai vu à l'écran aucune phrase disant que seul un Directeur rouvre. Preuve : A-admin-05.

**A-04 (mineur) : petits accrocs.**
- Réouverture : le motif est demandé deux fois, obligatoire dans le bandeau puis facultatif dans le dialogue (B3b-directeur-07).
- Dialogue du client : espace avant le point final, « ZL Autre client — test . » (B3b-directeur-01).
- Adresse directe d'édition d'un devis accepté : retour à la liste sans message (A-admin-03).

## À vérifier (vu, non essayé)

- « Annuler le chantier » est offert à rev_admin sur un chantier clôturé (A-admin-05). Non cliqué.
- rev_support voit « Autoriser » sur sa propre demande. Non cliqué.
- Le journal montre à rev_admin une ligne « Marge HT figée (interne, manager-only) ». Je ne sais pas si ce compte doit la lire.
- Beaucoup de lignes du journal ont un détail « — ».

## Ce qui est bon, à ne pas casser

- Les dialogues de passe-outre annoncent l'effet réel ; Annuler ne laisse aucune trace.
- « Total dû » se corrige tout de suite après la suppression, et la fiche n'affiche plus un client non enregistré après Annuler.
- Pas de contournement en deux temps : après « Remettre en brouillon », rev_admin ne peut toujours pas supprimer FAC-202612-0028 (409 « …un numéro légal ne se supprime jamais »).

## Non vérifié

- Retrait effectif des PDF signés du portail client, et conservation de la version signée v1 : seulement annoncés par le dialogue.
- Expiration d'une demande de support, bouton « Refuser », format téléphone.
- Sondes `scripts/sonde.py` d'APOD5 et procès-verbal `docs/audits/acceptation/APOD/` : hors de mon mandat, **non faits**.

## Laissé modifié sur la pile

- Acte CTR-202612-0018 (chantier 85) : brouillon v2, il était signé v1.
- FAC-202612-0029 supprimée (trou de numéro) ; stock +8 panneaux, +1 onduleur, +4 kits.
- FAC-202612-0027 et 0030 émises ; FAC-202612-0028 en brouillon ; brouillons 121 et 122 annulés.
- Devis 2330 à 2333 (DEV-202612-0001 à 0004) acceptés ; 0003 à 36 600,00 avec 5 kits.
- Chantiers 119 à 122 (CHT-202612-0052 à 0055) : 0053 et 0055 passés à « ZL Autre client », 0055 rouvert à Réceptionné.
- Clients 2686 à 2690 « ZL … — test ».
- Demande de support n° 1 terminée.
- Lignes de journal correspondantes, dont le passe-outre de préparation #2341.
