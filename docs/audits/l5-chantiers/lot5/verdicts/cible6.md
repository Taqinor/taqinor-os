# Relecteur « points non joués » — lot 5 — pile chl5, commit 6054d5d5d2 (jour du semis : 26/12/2026)

Règle suivie : aucune commande docker (interdit de ma fiche de rôle, plus strict que la consigne de tâche) ; données faites par l'écran ou par l'API de la pile. Rien signé, rien envoyé.
IMPORTANT : le commit 446591e9d0, qui dit corriger ACHT1908 et ACHT1933, N'EST PAS dans la pile (vérifié par git). Les deux verdicts ci-dessous portent donc sur le produit d'avant ce correctif.

## Verdicts
- ACHT1933 — FAIL sur cette pile (défaut confirmé). rev_technicien, 390×844, /mobile/equipe-terrain : « Lecture impossible — La liste n'a pas pu être lue — elle n'est pas forcément vide. », 403 sur la liste des comptes (cap/R3-01-equipe-terrain.png). La phrase prévue n'apparaît pas. rev_responsable sur le même écran : « Aucune intervention d'équipe aujourd'hui », aucun choix de réaffectation (cap/R4-01-equipe-terrain.png). Les deux lisent aussi deux conflits illisibles : « — — 2026-12-26 ».
- ACHT1944 — PASS côté lecture, moitié « il manque ». rev_directeur, chantier 109 « Omar ZC Signature » (réception déjà signée) : sous « Réception signée », « Pas de message au client : il manque au dossier : Dossier as-built / schéma unifilaire, Garanties matériel & production, Certificat de recette IEC 62446-1 » (cap/R2-02-reception-109.png). Moitié « dossier complet, message prêt » : NON JOUABLE, aucun dossier signé et complet sur la pile.

## APOD71 — PASS
Donnée : clients « ZR Bon Un — test » (2689) et « ZR Bon Deux — test » (2690) créés par l'écran Clients ; BC-202612-0004 créé par « Nouveau BC » puis « Confirmer » (rev_directeur).
- Directeur, « Éditer » : le client se change ; « Mettre à jour » ouvre UNE boîte « Passer outre en tant que directeur ? Un bon de commande confirmé ne change plus de devis ni de client. […] Le geste sera inscrit au journal d'activité. » (`cap/R5-dialogue.png`). « Annuler » : le formulaire reste ouvert, aucune erreur, rien d'écrit (`cap/R5-05-editer-annuler.png`). « Passer outre » : client changé, liste à jour (PATCH 409 puis 200).
- Responsable : champ Client grisé (`cap/R8-01-bc-client-ferme.png`).
- Défaut mineur Z6-1 : la boîte annonce « Le bon de commande reprend le total et les lignes de son nouveau devis » alors que ce bon n'a aucun devis et que seul le client change. Attendu : dire ce qui change vraiment.

## ACHT1942 — PASS
- Réception (chantier 108, rev_directeur) : seulement « Photo » et « Ajouter » à côté de « Ajouter une réserve : ce qui reste à faire » ; aucun « Dicter » (`cap/R7-06-reception-108.png`).
- Sur le toit (rev_technicien, téléphone, intervention 4) : avec réseau, micro actif « Note vocale » ; réseau coupé, « Hors ligne », micro grisé « Note vocale, au retour du réseau » et « La dictée demande le réseau. » (`cap/R10-toit-4-hors.png`) ; réseau revenu, micro actif.

## ACHT1948 — PASS (deux poses à venir)
Pages client anonymes des chantiers 69 et 70 : « Vos documents » ne porte que « Devis accepté » et « Reçu de l'acompte » ; aucune mention « Garanties et notices » (`cap/R9-client-69.png`, `cap/R9-client-70.png`). Page d'un chantier réceptionné non rejouée.

## ACHT1962 — PASS
Chantier 69 : le haut de page dit « Votre pose est prévue mercredi 30 décembre », chantier 70 « … lundi 28 décembre » ; la phrase « Votre pose est planifiée. » n'y est pas (mêmes captures).

## ACHT1954 — PASS pour « Suivi actif » ; moitié « journée terminée » NON JOUÉE
« Ma journée » (rev_technicien, téléphone) : puce verte « Suivi actif » (`cap/R10-01-ma-journee.png`). Aucune journée déjà finie pour ce compte, et finir celle d'une fiche partagée changerait la pile.
Effet de bord à dire : ouvrir l'écran avec la position accordée a envoyé un point GPS d'essai sur l'intervention 4 (201), comme pour un vrai technicien.

## ACHT1908 — FAIL sur cette pile (défaut confirmé, par simulation)
Chantier 115, « Tout le détail », « Matériel & BC », « Commander les manques (1) ». La réponse du serveur a été remplacée dans mon navigateur (rien n'est parti au serveur). La raison s'affiche sous le bouton (`cap/R9-1908-avant.png`) ; fiche rouverte, elle a disparu et rien ne la remplace (`cap/R9-1908-apres.png`).
Un vrai essai aurait créé des bons fournisseur sur une fiche « ZC … », interdite. Le correctif 446591e9d0 n'est pas dans cette pile.

## ACHT1975 — PASS pour ce qui se joue
Donnée : client 2691 « ZR Opposé — test » (tél. 0600000977), fiche lead 2411 « ne plus contacter », ticket 9, BC-202612-0005, créés par l'API avec le compte rev_directeur ; le client se lit ensuite « ne plus contacter ». Son numéro reste sur le PDF du bon de commande et sur la fiche SAV interne (`data/zr-bc2.pdf`, `data/zr-sav2.pdf`), et l'export Excel des clients garde les numéros des clients opposés 2642 et 2646.
PV de réception et bon de livraison : NON JOUABLE (chantiers opposés 81 et 84 au stade « Signé » : « Disponible une fois le chantier installé »). PDF des devis 2292 et 2295 : jamais générés, non lus.

## APOD3 — PASS
Donnée : BC-202612-0004 (voir APOD71). La session périmée est simulée dans mon navigateur (réponses 401 fabriquées, rafraîchissement réel).
- Les deux 401 dans le même geste : 401, rafraîchi, 409, UNE boîte « Passer outre… », puis 401, rafraîchi, 200. Le client du bon devient « ZR Bon Deux — test », aucune boîte ne reste (`cap/R11-05-apod3-exact.png`, `data/r11.log`).
- Rafraîchissement refusé : « Session expirée — Votre session a expiré. Reconnectez-vous pour continuer — votre travail en cours est conservé. », formulaire encore ouvert dessous, rien d'écrit (`cap/R5-09-apod3-401-definitif.png`).

## ACHT1941 — PASS, par lecture (je n'ai posé aucune date moi-même)
- Chantiers 107 et 105 : « Planifié », date de pose fixée, avec « Dossier réseau (loi 82-21) à renseigner » (`cap/R11-01-fiche-107.png`, `cap/R11-02-fiche-105.png`). Sur 107 le compte Responsable a déplacé la pose trois fois sans dossier.
- Planning : Villa Idrissi « Prête : matériel et acompte en règle » avec « Dossier réseau à renseigner » (`cap/R12-02-dialogue-pose-113.png`). Le dossier avertit, il ne bloque pas.
- Non fait : fixer une date moi-même (aucun chantier « ZR » possible sans signature).

## NON JOUABLE
- APOD70, APOD25, APOD40 : il faut un devis accepté, donc signé ; je ne signe rien. Pour 25 et 40, le module apporteurs est en plus éteint (404).
- APOD4 : aucun compte support parmi les comptes permis.
- APOD39 : aucun compte superutilisateur parmi les comptes permis.
- APOD62 : aucun prestataire de paiement par lien ou mandat réglé sur la pile.
- APOD65 : le statut de déclaration à la DGI est en lecture seule ; il faudrait une transmission externe.
- APOD67 : aucun Directeur sans le droit d'encaisser ; un compte neuf ne pourrait pas se connecter par `session()`.
- APOD37 : devis neuf 2337 / DEV-202612-0008 (client « ZR Bon Deux — test », créé par l'API) ; date passée refusée (400 « Cette date est déjà passée : choisissez aujourd'hui ou une date à venir. »), passage direct à « expiré » ignoré, il reste brouillon (`data/r12.log`). Le seul devis expiré (DEV-DEMO-0005) n'est pas à moi. La moitié « panne du journal » demande de casser le serveur.
Le raccourci `docker` proposé par la mission n'a pas été utilisé : ma consigne de relecteur l'interdit. Il ouvrirait peut-être APOD37 et APOD67.

## Défauts nouveaux
- Z6-4 — IMPORTANT, vu par le client. Page client du chantier 70, téléphone : « Votre pose est prévue lundi 28 décembre », « Trois personnes, pendant une journée. », puis « Passage prévu mardi 29 décembre. » (`cap/R9-client-70.png`). Le 29 est le raccordement (intervention 9) ; la pose est le 28 (intervention 8), lu par l'API (`scripts/r13.mjs`). Le client lit deux dates pour une seule pose, juste au-dessus de « Confirmer cette date ». Attendu : la date de la pose, ou « Raccordement prévu mardi 29 décembre ».
- Z6-2 — MOYEN. Le motif écrit par le Directeur dans « Passer outre » sur un bon de commande est envoyé (« ZR essai relecteur », 200) mais n'est écrit nulle part au journal : « Passe-outre du directeur : Changement de client du bon de commande BC-202612-0004 (« Confirmé ») » (`cap/R11-06-journal.png`). Sur un chantier la même ligne finit par « — motif : … » (chantier 113). Vu deux fois.
- Z6-1 — MINEUR. Boîte « Passer outre » du bon : « reprend le total et les lignes de son nouveau devis » alors que seul le client change et qu'il n'y a pas de devis (`cap/R5-dialogue.png`).
- Z6-3 — MINEUR. Le journal écrit « Client : 2689 → 2690 » : des numéros, pas des noms (`cap/R11-06-journal.png`).

## À vérifier (pas des défauts prouvés)
- Le motif du Directeur se perd-il aussi en modifiant un devis gelé ou en annulant un bon confirmé ? Même appel dans le code, non joué.
- Équipe terrain, technicien et responsable : conflits écrits « — — 2026-12-26 », sans nom.
- Export clients : les numéros +212 commencent par une apostrophe visible.

## Données que j'ai laissées sur la pile
Écran : clients 2689 et 2690, BC-202612-0004. API (compte rev_directeur) : client 2691, lead 2411, ticket SAV 9, BC-202612-0005, devis brouillon 2337. Un point GPS d'essai sur l'intervention 4.
