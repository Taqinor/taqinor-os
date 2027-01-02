# Notifications : constats d'étape 0 (instrument 127.0.0.1:5261, données de démo)

Conditions : vendredi 01/01/2027, gestes faits entre 16:55 et 18:00, donc dans la fenêtre d'envoi (08:30 à 20:00, lundi à vendredi). Rien ne sort de cette pile (ni e-mail, ni push, ni WhatsApp). Une cloche vide ou peu remplie peut venir des données de démo. Les captures sont dans `captures/`, les mesures dans les `.json` du même dossier.

## Ce que voit chaque rôle

| Rôle | Entrées | Pastille à l'arrivée | Lignes de la cloche à l'arrivée | Qui concernent son propre travail |
|---|---|---|---|---|
| rev_directeur | cloche (en-tête), Préférences (engrenage), Paramètres > Notifications (société), /annonces | 3 | 5, plus 2 factures dans « Financier » | 3 sur 5 (2 sont des alertes de sécurité) |
| rev_responsable | cloche, Préférences | 2 | 3 (non lues, de type information) | 0 |
| rev_commercial | cloche, Préférences | 1 | 2 | 1 (lead assigné) |
| rev_technicien | cloche, Préférences | 0 (avec 2 non lues) | 2 alertes de sécurité | 0 |

Écrans ouverts : cloche (4 rôles, ordinateur ; téléphone pour commercial et technicien), `/parametres/notifications` (4 rôles), Paramètres > Notifications et `/annonces` (directeur seulement, non essayés avec les autres rôles). Aucun refus rencontré.

## Constats, du plus gênant au moins gênant

### NOT-01 (grave) Affecter un ticket SAV à un technicien ne le prévient jamais
- Gestes : directeur, SAV > ticket TCK-DEMO-0001 > Technicien = rev_technicien > « Mettre à jour ».
- Captures : `bur-dir-p2-technicien-choisi.png`, `tel-tech-p2-recu-cloche.png`, `bur-dir-p5-ticket-avant-restauration.png`.
- Ce qui arrive : aucune notification, ni après 50 s, ni après environ 7 minutes (la liste du technicien ne contient que les 2 alertes de sécurité). La liste des préférences propose « Ticket SAV ouvert », « proche de son délai », « résolu », mais aucun « Ticket assigné », alors que lead, chantier, intervention et visite technique ont chacun leur « assigné ».
- Attendu : le technicien est prévenu, avec le ticket et le client. (Ticket remis à « Non assigné » après l'essai.)

### NOT-15 (grave) Confier une activité à un collègue ne le prévient pas
- Gestes : directeur, fiche lead « essai-notif-lead » > Activités > Planifier une activité > « À faire », Assigné à rev_technicien, résumé « essai-notif-activite » > Créer.
- Captures : `bur-dir-p21-activite-creee.png`, `bur-tech-p23-cloche.png`.
- Ce qui arrive : l'activité est bien au nom de rev_technicien, échéance du jour, mais sa cloche ne bouge pas (60 s, puis revue plusieurs minutes plus tard). Les préférences n'ont aucun « Activité assignée ».
- Attendu : le technicien est prévenu, avec le lead et l'échéance.

### NOT-02 (grave) Les lignes de la cloche ne disent ni de quoi il s'agit ni quand
- Gestes : ouvrir la cloche (tous les rôles).
- Captures : `bur-dir-cloche-1.png`, `bur-com-p1-recu-cloche.png`, `bur-com-p10-survol.png`.
- Ce qui arrive : seul le titre (« Nouveau lead assigné », « Devis accepté »). Ni nom du client ou du lead, ni référence, ni date ou âge. Après deux affectations, deux lignes strictement identiques. Le nom et la date n'apparaissent que dans l'aperçu au survol, après un délai (ordinateur).
- Attendu : « Nouveau lead : Nom, il y a 5 min » sur la ligne (le corps du message existe déjà côté serveur).

### NOT-03 (grave) Préférences : 124 lignes et 497 interrupteurs, sans recherche ni groupe
- Gestes : cloche > engrenage.
- Captures : `bur-tech-prefs-1.png`, `bur-tech-prefs-2-page.png`, `tel-tech-prefs-1.png`.
- Ce qui arrive : la même liste pour les quatre rôles (le technicien voit paie, S&OP, appels d'offres). Aucune recherche, aucun titre de famille, aucun « tout couper ». Environ 6 écrans sur ordinateur (5 356 px), 11 sur téléphone (8 997 px). Couper une famille oblige à cliquer ligne par ligne.
- Attendu : familles repliables, seulement celles du rôle, un interrupteur par famille, une recherche.

### NOT-04 (grave) Des liens de notification mènent à « Page introuvable (404) »
- Méthode : ligne INJECTÉE dans la réponse de la liste (seule l'arrivée est testée ici ; l'émission de ces liens vient de l'inventaire du code). Les trois derniers ont été vérifiés en ouvrant l'adresse.
- 404 : `/sav/tickets/5` (`bur-dir-inj-sav-chemin.png`), `/approbations/automation/1` (`bur-dir-inj-appro-auto.png`), `/approbations/workflow/1` (`bur-dir-inj-appro-wf.png`), `/parametres/api` (`bur-dir-inj-param-api.png`), `/chantiers/consultations` (`bur-dir-url-chantiers-consult.png`), `/crm/clients` (`bur-dir-url-crm-clients.png`).
- Mauvaise cible : `/crm?client=1` ouvre la liste des 20 clients, pas le client (`bur-dir-url-crm-client-q.png`).
- Pour comparer : `/sav?id=5` ouvre bien le ticket (`bur-dir-inj-sav-id.png`) et `/approbations` s'ouvre.

### NOT-05 (moyen à grave) La pastille ignore les « informations » et la cloche se contredit
- Gestes : se connecter en technicien, ou en directeur.
- Captures : `bur-tech-arrivee-1.png`, `bur-tech-cloche-1.png`, `bur-resp-cloche-1.png`.
- Ce qui arrive : technicien avec 2 non lues et pastille à 0. Chez le directeur, « Devis accepté » et la demande d'un client du portail ne comptent pas dans la pastille. Sous des lignes non lues s'affiche « Rien à signaler ici ».
- Attendu : un devis accepté ou une demande client se voient sans ouvrir la cloche ; pas de message « rien » sous une liste pleine.

### NOT-06 (moyen à grave) Téléphone : préférences déformées et coupées
- Gestes : 390x844, cloche > engrenage.
- Captures : `tel-tech-prefs-1.png`, `tel-com-prefs-1.png`.
- Ce qui arrive : interrupteurs étirés en ovales verticaux (36x44), 4e colonne coupée, la page glisse de côté (425 px de large pour 390).
- Attendu : une ligne par événement avec des interrupteurs normaux, tout visible.

### NOT-07 (moyen) « Financier » compte des factures non échues, sans montant ni date, et ouvre la liste générale
- Gestes : directeur, cloche > Financier > « Factures impayées » FAC-DEMO-0001.
- Captures : `bur-dir-cloche-3.png`, `bur-dir-att-facture.png`.
- Ce qui arrive : deux factures à échéance 27/01 et 31/01/2027 (non échues au 01/01) comptées dans la pastille comme à traiter. La ligne n'a ni montant ni échéance. Le clic ouvre la liste des 13 factures sans mettre en avant la facture choisie.
- Attendu : « en retard » ou rien, avec montant et échéance, et la facture ouverte.

### NOT-08 (moyen) La colonne Push est allumée partout alors que le push de l'appareil est coupé
- Gestes : commercial, Préférences, descendre tout en bas.
- Capture : `bur-com-p7-push-avant.png`.
- Ce qui arrive : 124 « Push » sur ON ; l'interrupteur de l'appareil, sous les 124 lignes, est sur OFF. On croit recevoir des push. (Le refus de permission au clic vient du navigateur sans écran, pas du produit.)
- Attendu : le réglage de l'appareil en haut ; colonne grisée tant qu'il est coupé.

### NOT-09 (moyen) La note « Les notifications in-app sont toujours disponibles » est fausse, et rien ne confirme l'enregistrement
- Gestes : commercial coupe « Nouveau lead assigné, In-app » ; directeur crée le lead « essai-notif-lead-coupe » pour lui.
- Captures : `bur-com-p7-inapp-coupe.png`.
- Ce qui arrive : aucune notification (le réglage agit bien), alors que la note promet le contraire. Aucun message « enregistré ». (Réglage remis sur ON.)
- Attendu : note exacte et confirmation discrète.

### NOT-10 (moyen) Après « lu » ou « Tout marquer lu », la pastille reste l'ancienne 12 à 23 s
- Gestes : cloche > coche d'une ligne, ou « Tout marquer lu ».
- Captures : `bur-com-p10-tout-lu.png`, `bur-com-p13-pastille-apres-75s.png`.
- Ce qui arrive : les points disparaissent, mais la pastille et « Activités 1 » restent jusqu'au rafraîchissement suivant (12,2 s après « lu », 23,3 s après « non lu »). Après rechargement, juste.
- Attendu : le compteur suit le geste.

### NOT-11 (moyen) La demande d'un client du portail ouvre le mauvais onglet
- Gestes : directeur, cloche > demande portail « essai-l5-etape0 » (créée par un autre lecteur).
- Capture : `bur-dir-att-portail.png`.
- Ce qui arrive : `/portail/administration`, onglet « Comptes d'accès ». La demande n'est pas à l'écran.
- Attendu : l'onglet des demandes, avec la demande ouverte.

### NOT-12 (moyen) « @rev_technicien » dans une note de lead ne prévient personne
- Gestes : directeur, fiche lead 2403 > note « essai-notif @rev_technicien ».
- Captures : `bur-dir-p3-mention-saisie.png`, `tel-tech-p3-cloche.png`.
- Ce qui arrive : aucune suggestion pendant la frappe, aucune notification après 3 minutes, alors que les préférences proposent « Vous avez été mentionné ».
- Attendu : suggestion de la personne et notification, ou pas de promesse. (Seul le champ de note du lead a été essayé ; les commentaires d'autres écrans non.)

### NOT-13 (mineur) Alerte de sécurité : le clic ne fait rien
- Capture : `bur-dir-att-securite.png`.
- Ce qui arrive : on reste sur la même page ; les deux alertes se ressemblent.
- Attendu : le détail (appareil, heure) ou la page Sécurité du compte.

### NOT-14 (mineur) En panne, pas de « Réessayer » et pastille à 0
- Gestes : requête de la liste bloquée (500 puis coupure).
- Captures : `bur-com-etat-panne500-cloche.png`, `bur-com-etat-coupure-cloche.png`, `bur-com-etat-prefs500.png`.
- Ce qui arrive : « Notifications indisponibles » sans bouton ; la pastille tombe à 0 comme s'il n'y avait rien. Préférences en panne : tableau vide et message « Préférences indisponibles. ».

### NOT-16 (mineur) Téléphone : toucher le milieu d'une ligne peut ouvrir les préférences
- Gestes : 390x844, commercial, cloche, toucher la première ligne à mi-hauteur, vers la gauche.
- Captures : `tel-com-p25-cloche.png`, mesures `p25.json`.
- Ce qui arrive : on arrive sur `/parametres/notifications#lead_assigned` au lieu de la fiche. Le lien « Régler » (28x13 px) est à 2 px sous le point touché. Un toucher sur le titre ouvre bien la fiche. (Vu en émulation tactile, deux fois ; à confirmer sur un vrai téléphone.)
- Attendu : « Régler » hors de la zone du doigt (menu de ligne), la ligne entière ouvre la fiche.

## Arrivées testées (directeur)

| Notification | Arrivée | Verdict |
|---|---|---|
| Lead assigné (réel, commercial) | fiche du bon lead en fenêtre | bon |
| Chantier assigné (réel) | fiche CHT-202701-0001 | bon |
| Devis accepté (réel) | liste des devis, la ligne surlignée, sans ouvrir le devis | partiel |
| Demande portail (réel) | onglet Comptes d'accès | mauvais (NOT-11) |
| Alerte de sécurité (réel) | rien | NOT-13 |
| Facture « Financier » (calculée) | liste générale | mauvais (NOT-07) |
| 14 liens injectés ou ouverts par adresse | 6 en 404, 1 mauvaise cible, `/sav?id=5`, `/approbations`, `/stock`, `/annonces` ouverts ; devis et chantier disparus avec message clair ; lead disparu : pipeline sans message | NOT-04 |

Détail mineur : un lien vers un lead supprimé (`/crm/leads?lead=999999`, injecté) ouvre le pipeline sans rien dire (`bur-dir-inj-lead-disparu.png`), alors que devis et chantier disent « introuvable ».

## Ce qui est bien et ne doit pas casser
- La cloche à un clic partout ; sur téléphone, feuille basse avec lignes et onglets confortables.
- Lead assigné : arrivé à l'écran en 18 s, bon lien profond, raison « Assigné à vous » et raccourci « Régler ».
- Chargement, vide et panne ont chacun un texte clair dans la cloche.
- « Tout marquer lu » avec « Annuler » qui fonctionne.
- Aperçu au survol avec date et « Ouvrir ».
- « Chantier introuvable » et « Devis introuvable ».
- La préférence enregistrée tient après rechargement et agit réellement.

## Observations
- Devis DEV-DEMO-0002 accepté par la responsable : en 60 s, seule elle reçoit quelque chose (« Nouveau chantier assigné — CHT-202701-0002 », pour son propre geste) ; directeur, commercial et technicien rien. Qui doit recevoir « Devis accepté » reste à décider ou vérifier (le créateur du devis n'est pas un compte de relecture).
- Hors module : l'écran de fête après acceptation annonce 80 399,94 MAD pour le devis affiché 80 400,00 MAD dans la liste (`bur-resp-p23-apres-accepter.png`, `bur-dir-explore-fiche-dv.png`).

## À vérifier (non vu à l'écran)
- L'aperçu par appui long sur téléphone : non obtenu en émulation (l'appui a agi comme un toucher).
- Les 30 types sans émetteur et les usages du type « digest » (inventaire du code).
- L'émission réelle des liens morts de NOT-04.

## Données modifiées sur l'instrument
Leads « essai-notif-lead » et « essai-notif-lead-coupe » ; note et activité « essai-notif » sur le premier ; tâche « essai-notif-tache » ; DEV-DEMO-0002 passé à Accepté (chantier CHT-202701-0002 créé), non réversible. Remis en état : technicien du ticket TCK-DEMO-0001, préférence du commercial. Des notifications ont été marquées lues.

## Non essayé
- Confier une tâche d'un projet partagé (aucun projet chez le directeur ; une tâche personnelle ne se confie pas).
- Ticket créé par un client, ticket résolu ou changement de statut.
- Envoi réel e-mail, push, WhatsApp (rien ne sort de la pile).
- Comptes du portail client (pas de cloche selon l'inventaire).
- Paramètres de société et `/annonces` avec les rôles autres que directeur.
- Report hors fenêtre d'envoi (soir, week-end).
