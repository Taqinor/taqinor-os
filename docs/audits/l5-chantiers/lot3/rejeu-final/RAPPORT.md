# Rejeu final du lot 3, Chantiers L5 : P1, P2, P3, P5, P6, P7 et parcours terrain

- Tête servie par la pile `chl5` : `6fecc6f7be`. Base neuve semée au jeudi 24/12/2026, horloge du navigateur figée à 10:30.
- Relecteur neuf, un seul navigateur à la fois. P4 (« les droits ») est joué à part par un autre relecteur, sur la même pile et en même temps : les textes « T11 … » du chantier 73 sont à lui.
- Dans le brief d'origine, P4 est le parcours terrain du technicien. La mission l'a demandé en plus : il est rapporté sous « Terrain ».
- Les oracles 1 à 10 de `qa-explorer` ne sont pas évalués un par un : `resultats.json` le dit.
- Limite : la branche a avancé depuis (B1 et G1 : montant écrit dans une réserve, sur le PV et le portail). Ce correctif n'est pas servi par la pile : rien ici ne le prouve.

## Verdict

| Parcours | Verdict | En une phrase |
|---|---|---|
| P1 Directeur : liste, fiche, note, aperçu client | **PASS** | Joué de bout en bout, aucune erreur ; l'aperçu client casse plus tard, quand une photo est acceptée (RF-1) |
| P2 cinq profils | **FAIL** | Un seul geste échoue : l'Admin Ventes ouvre une fiche, le serveur refuse `confirmation-date-pose` (403) et la console porte une erreur (RF-4). Les quatre autres profils passent |
| P3 les écrans disent la même chose | **FAIL** | Un compteur diverge : le Planning annonce « 5 chantiers prêts à poser », Aujourd'hui et la liste en comptent 1 (RF-2). Tout le reste concorde, sauf le conflit d'Usine Atlas (RF-3) |
| P4 les droits | joué à part | Autre relecteur |
| P5 page publique | **PASS** | Aucun prix, heure d'arrivée affichée, jeton faux traité proprement |
| P6 Réception | **PASS** | Réserve ajoutée, levée, persistante ; « Remis au client » cohérent |
| P7 gel des étapes | **PASS** | Refus clair, 409, statut inchangé ; le Directeur passe outre avec motif et trace |
| Terrain technicien (P4 du brief d'origine) | **PASS** | « Terminer la journée » compris ; Ma journée ne redevient pas grise |

Les deux FAIL sont étroits : aucun ne bloque un geste de l'utilisateur. Ils tombent parce que la règle du brief est « aucun 4xx inattendu, aucune erreur de console, la règle tenue ».

## Constats, du plus grave au moins grave

**RF-1, moyen. L'aperçu « Ce que voit le client » montre une photo cassée.** Fiche 73, Responsable. Geste : « Accepter » une des trois photos choisies par le technicien, puis « Ce que voit le client ». Attendu : la photo, comme sur la page du client. Vu : une image cassée dans « Dernières nouvelles », 404 « Lien invalide ou expiré » sur `photo-client`, une erreur de console. Rejoué une fois : pareil. La vraie page publique du même chantier affiche bien la photo : seul l'aperçu est touché. Le bureau croit la page du client cassée au moment où il va le prévenir. Captures `S4-02-Aperçu-défilé-aux-photos.png` et `S5-page-publique-73.png`.

**RF-2, moyen. Le Planning annonce 5 chantiers « prêts à poser », il y en a 1.** Planning, Responsable et Admin Ventes. Attendu : le même compte qu'Aujourd'hui (« Prêts à poser 1 ») et que la liste (« Prêts à poser 1 »). Vu : « À placer, 5 chantiers prêts à poser, sans date », alors que 4 des 5 cartes portent un cadenas et « Attend l'acompte ». Le sous-titre vient de la maquette (`rapports/planning.md`, ligne 15), mais il est faux avec ces données. Captures `S2-02-Semaine-du-11-janvier.png`, `P3-03-Aujourdhui.png`, `P3-04-Liste.png`.

**RF-3, moyen. Le conflit du jour d'Usine Atlas n'est dit ni dans la liste ni sur la fiche.** Aujourd'hui le met en tête des urgences (« Conflit aujourd'hui : Hamza Chef aussi sur Omar Tazi »), le Planning l'encadre en rouge. Au même moment, la carte de la liste et la fiche 73 ont le point vert « tout va bien : Pose jour 2 sur 4 ». Celui qui part de la liste ne le voit pas. Captures `P3-03-Aujourdhui.png`, `P3-04-Liste.png`, `P3-09-Fiche-73.png`.

**RF-4, petit à l'écran, mais fait tomber P2. 403 à chaque fiche ouverte par l'Admin Ventes.** `GET chantiers/<id>/confirmation-date-pose/` répond 403 « Accès réservé aux rôles du module. », avec une erreur de console. Vu sur 69 et 74, et sur 69 aux deux passages. Aucun message à l'écran. Déjà signalé aux tours 6 et 10 (`verdicts-6/Chantiers.md`, `verdicts-10/Materiel.md`). Traces `P2b-adminventes.json`, `P3b-adminventes.json`.

**RF-5, moyen, seulement quand le serveur est lent. La Réception dit « introuvable » alors que le serveur n'a pas répondu.** Admin Ventes, Réception du chantier 75, machine chargée. Vu : « Ce chantier est introuvable ou vous n'y avez pas accès. », sans aucun 404 dans la trace. Au second passage, machine calme, le même écran s'ouvre. Attendu : dire que le serveur tarde et proposer « Réessayer ». Capture `P2-adminventes-07-Réception-75.png`.

**RF-6, petit, même cause. Texte technique anglais à l'écran.** « Tous les chantiers » affiche « Impossible de charger les chantiers / timeout of 20000ms exceeded ». Le bouton « Réessayer » est bien là. Capture `P2-adminventes-01-Liste.png`.

**RF-7, petit. Doublon de numéro de série dit deux fois, dont une avec un nom de champ brut.** Terrain : l'avis « Numero serie : N° de série déjà relevé. » s'ajoute au message clair sous le champ. L'avis avait disparu au moment de la capture ; il est dans la trace `PT3.json` (« Relevé saisi en double »).

**RF-8, petit. Double point au fil** quand le motif du passe-outre finit par un point. Captures `P7b-06…` et `P7c-04…` (tableau de P7).

**RF-9, petit. Jargon** « Loi 82-21 : Dossier requis non approuvé (À déposer). », Matériel et passe-outre.

### À vérifier (non prouvé)

- Le lien préparé pour le client (rappel de pose, « Prévenir le client ») commence par `http://127.0.0.1:8051`, l'adresse du serveur et non celle du site ; ouvert tel quel, il donne une page technique 404. C'est sans doute un réglage de la pile. À contrôler en production avant le premier envoi : c'est le seul point qui serait grave s'il était réel.
- Fil : « Matériel sorti du stock : 7 lignes » contre « Matériel 6 / 6 » (73), 6 lignes contre 5 / 5 (69).
- Bouton « Émettre » du bon de livraison offert au technicien ; Admin Ventes sans « Retirer » ni « Photo » en Réception : à croiser avec le relecteur des droits.
- Fiche 73 : la pastille du fil dit « Photos 3 », l'onglet Photos du bureau dit « 0 photo · 0/3 phase couverte » et renvoie aux photos de l'intervention (`S1-02-Ouvrir-Photos.png`).
- « Tout est à jour » reste affiché en même temps que « Le serveur met plus de temps que prévu à répondre ».
- Matériel écrit « Jeu 24 prêt » pour Omar Tazi, qui attend l'acompte (« prêt » y parle du matériel).

### Lenteur : la machine, pas le produit

Au premier passage, d'autres sessions occupaient tout le processeur : l'écran Matériel mettait 24 à 30 s et le navigateur coupe à 20 s. J'ai rejoué les cinq profils une fois la machine calmée : tous les écrans de P2 s'ouvrent en 5,5 à 9,5 s, attentes de mon script comprises. Je ne compte donc que la façon de dire la lenteur (RF-5, RF-6).

## P1 Directeur (1440×900) : PASS

Liste : 15 chantiers ; En retard 1 (Kasbah), Matériel manquant 1 (Fassi), Prêts à poser 1 (Idrissi), Mes chantiers 0 avec une phrase claire. Recherche par client, référence, n° de série et mot inconnu ; vues Liste, Carte, Par étape. Fiche 73 : sept onglets, note enregistrée et retrouvée après rechargement, aperçu client sans prix fermé par Échap. Passer outre : voir P7.

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Tous les chantiers ouverture | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `P1-01-Tous-les-chantiers-ouverture.png` |
| Filtre Tous | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `P1-02-Filtre-Tous.png` |
| Filtre En retard | pil: Tous 15 · En retard 1* · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Hôtel Al Kasbah, vide:  | aucune erreur | `P1-03-Filtre-En-retard.png` |
| Filtre Matériel manquant | pil: Tous 15 · En retard 1 · Matériel manquant 1* · Prêts à poser 1 · Mes chantiers, cartes: Riad Fassi, vide:  | aucune erreur | `P1-04-Filtre-Matériel-manquant.png` |
| Filtre Prêts à poser | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1* · Mes chantiers, cartes: Villa Idrissi, vide:  | aucune erreur | `P1-05-Filtre-Prêts-à-poser.png` |
| Filtre Mes chantiers | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1* · Mes chantiers*, cartes: , vide: Aucun chantier ne vous est confié pour le moment. « Tous » affiche les autres. | aucune erreur | `P1-06-Filtre-Mes-chantiers.png` |
| Retour à Tous | 0 | aucune erreur | `P1-07-Retour-à-Tous.png` |
| Recherche Bennani | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Youssef Bennani, vide:  | aucune erreur | `P1-08-Recherche-Bennani.png` |
| Recherche CHT-202612-0006 | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Usine Atlas Plast, vide:  | aucune erreur | `P1-09-Recherche-CHT-202612-0006.png` |
| Recherche SN-ATLAS-0001 | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Usine Atlas Plast, vide:  | aucune erreur | `P1-10-Recherche-SN-ATLAS-0001.png` |
| Recherche zzzinconnu | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: , vide: Aucun chantier en cours ne correspond à ces filtres ou à cette recherche. « Tous » les ret… | aucune erreur | `P1-11-Recherche-zzzinconnu.png` |
| Recherche vidée | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `P1-12-Recherche-vidée.png` |
| Vue Liste | Par étapefalse, Listetrue, Cartefalse | aucune erreur | `P1-13-Vue-Liste.png` |
| Vue Carte | Par étapefalse, Listefalse, Cartetrue | aucune erreur | `P1-14-Vue-Carte.png` |
| Vue Par étape | Par étapetrue, Listefalse, Cartefalse | aucune erreur | `P1-15-Vue-Par-étape.png` |
| Clic sur la carte Usine Atlas | b: Aujourd'hui, Chantiers, Planning, Matériel 1 chantier avec un manque, Parc posé, Plus, Tous 15, En retard 1, Matériel manquant 1, Prêts à poser 1, Mes chantiers, Par étape, Liste, Carte, … | aucune erreur | `P1-16-Clic-sur-la-carte-Usine-Atlas.png` |
| Tous rejeu Mes chantiers puis Tous | avec_mes: 0, apres_tous: 15, attente_ms: 2908 | aucune erreur | trace P1b.json |
| Fiche 73 | fiche ouverte devant la liste : voir la capture | aucune erreur | `P1b-02-Fiche-73.png` |
| Bouton Matériel | d: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Équip… | aucune erreur | `P1b-03-Bouton-Matériel.png` |
| Bouton Photos | d: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Équip… | aucune erreur | `P1b-04-Bouton-Photos.png` |
| Bouton Documents | d: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Équip… | aucune erreur | `P1b-05-Bouton-Documents.png` |
| Bouton Plan de pose | d: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Équip… | aucune erreur | `P1b-06-Bouton-Plan-de-pose.png` |
| Bouton Tout le détail | d: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Équip… | aucune erreur | `P1b-07-Bouton-Tout-le-détail.png` |
| Onglet Aperçu | /chantiers?id=73 | aucune erreur | `P1b-08-Onglet-Aperçu.png` |
| Onglet Jalons | /chantiers?id=73 | aucune erreur | `P1b-09-Onglet-Jalons.png` |
| Onglet Matériel & BC | /chantiers?id=73 | aucune erreur | `P1b-10-Onglet-Matériel-BC.png` |
| Onglet Photos | /chantiers?id=73 | aucune erreur | `P1b-11-Onglet-Photos.png` |
| Onglet Interventions | /chantiers?id=73 | aucune erreur | `P1b-12-Onglet-Interventions.png` |
| Onglet Documents & historique | /chantiers?id=73 | aucune erreur | `P1b-13-Onglet-Documents-historique.png` |
| Onglet Contrats | /chantiers?id=73 | aucune erreur | `P1b-14-Onglet-Contrats.png` |
| Retour fiche note | true | POST chantiers/73/noter/ 201 | `P1b-15-Retour-fiche-note.png` |
| Note après rechargement | true | aucune erreur | trace P1b.json |
| Ce que voit le client | d: t: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Éq… | aucune erreur | `P1b-17-Ce-que-voit-le-client.png` |
| Echap | dlg: 1, focus: ChantiersnJeudi 24 décembrenCtrl KnTout est à jour · 10:30nAujourd'huinChantiersnPlanningnMatérieln1nchantier avec un manquenParc posénPlusn15 chantiers en coursnTousn15nEn re… | aucune erreur | `P1b-18-Echap.png` |
| Autres actions |  | aucune erreur | `P1b-19-Autres-actions.png` |
| Replanifier la pose | t: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Équip… | aucune erreur | `P1b-20-Replanifier-la-pose.png` |

## P2 cinq profils : FAIL (Admin Ventes, geste « Fiche 69 »)

- **Technicien** : 4 chantiers, aucun montant à l'écran ni dans les réponses du serveur, aucun bouton Modifier, Annuler ni Supprimer ; Réception d'un chantier qui n'est pas le sien : 404 attendu, dit clairement.
- **Commercial** : aucun chantier, fiche « Ce chantier n'est pas dans vos chantiers. », Aujourd'hui, Planning et Réception « Accès refusé (403) », aucun montant. Conforme à la décision gardée.
- **Responsable** et **Directeur** : tout s'ouvre, 0 erreur. Les champs de coût ne sont servis qu'au Directeur.
- **Admin Ventes** : tout s'ouvre, montants de vente visibles. **Geste qui échoue** : ouvrir la fiche 69, 403 et erreur de console (RF-4).

Passage qui fait foi (machine calme) :

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Liste | pil: Tous 4* · En retard 0 · Matériel manquant 1 · Prêts à poser 0 · Mes chantiers, cartes: Omar Tazi, Riad Fassi, Youssef Bennani, Usine Atlas Plast, vide:  | aucune erreur | `P2b-technicien-01-Liste.png` |
| Fiche 69 | dh: , reserve: 0, b: Retour aux chantiers, Ce que voit le client, Autres actions : toutes les commandes du chantier, Aujourd'hui, Chantiers, Planning, Matériel, Parc posé, Plus, Matériel 5 /… | aucune erreur | `P2b-technicien-02-Fiche-69.png` |
| Fiche 73 | dh: , reserve: 0, b: Retour aux chantiers, Ce que voit le client, Autres actions : toutes les commandes du chantier, Aujourd'hui, Chantiers, Planning, Matériel, Parc posé, Plus, Matériel 6 /… | aucune erreur | `P2b-technicien-03-Fiche-73.png` |
| Fiche tout le détail | tabs: Aperçu, Jalons, Matériel, Photos, Interventions, Documents & historique, Contrats, actions: , champs: 7, 17 | aucune erreur | `P2b-technicien-04-Fiche-tout-le-détail.png` |
| Onglet Jalons | Ouvrir la fiche de recette, Générer le pack de remise, Ouvrir la réception avec le client, Imprimer la checklist, Repérage du toit, Photos — Repérage du toit, Pose des rails, Photos — Pose d… | aucune erreur | `P2b-technicien-05-Onglet-Jalons.png` |
| Onglet Interventions | Correctif, — Aucun —, Ouvrir un ticket éteint, Contrats, Fermer | aucune erreur | `P2b-technicien-06-Onglet-Interventions.png` |
| Onglet Documents & historique | PV de réception éteint, Bon de livraison éteint, Signer la réception éteint, Dossier de remise éteint, Fiche de remise / garantie éteint, Attestation d’installation éteint, Attestation de fi… | aucune erreur | `P2b-technicien-07-Onglet-Documents-historique.png` |
| Onglet Contrats | Français, العربية, Aperçu (PDF), Émettre, Télécharger, Aperçu (PDF), Télécharger, Fermer | aucune erreur | `P2b-technicien-08-Onglet-Contrats.png` |
| Aujourdhui | fiche ouverte devant la liste : voir la capture | aucune erreur | `P2b-technicien-09-Aujourdhui.png` |
| Matériel | Matériel / Jeudi 24 décembre / Tout est à jour · 10:30 / Aujourd'hui / Chantiers / Planning / Matériel / Parc posé / Plus / Matériel / Vous voyez le chargement du lendemain ; le reste du mat | aucune erreur | `P2b-technicien-10-Matériel.png` |
| Planning | Planning / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Autres vues / Aujourd'hui / Chantiers / Planning / Matériel / Parc posé / Plus / Planning / Semaine du 21 décembre / lun. 21 | aucune erreur | `P2b-technicien-11-Planning.png` |
| Réception 75 | avis: Ce chantier est introuvable ou vous n'y avez pas accès. | 404 GET chantiers/75/ | `P2b-technicien-12-Réception-75.png` |
| Liste | fiche ouverte devant la liste : voir la capture | aucune erreur | `P2b-commercial-01-Liste.png` |
| Fiche 69 | dh: , reserve: 0, b: Chantiers, Matériel, Parc posé, Plus, Retour aux chantiers | 404 GET chantiers/69/ | `P2b-commercial-02-Fiche-69.png` |
| Fiche tout le détail | pas de bouton Tout le détail | aucune erreur | `P2b-commercial-03-Fiche-tout-le-détail.png` |
| Aujourdhui | Aller au contenu / TAQINOR Démo / ERP SOLAIRE / COMMERCIAL / Choisissez une application pour commencer. / Toutes les apps / Déconnexion / ERP / ⌘K / FR / Clair / Système / Sombre / R / rev_c | aucune erreur | `P2b-commercial-04-Aujourdhui.png` |
| Matériel | Matériel / Jeudi 24 décembre / Tout est à jour · 10:30 / Chantiers / Matériel / Parc posé / Plus / Matériel / Vous voyez le chargement du lendemain ; le reste du matériel est réservé aux per | aucune erreur | `P2b-commercial-05-Matériel.png` |
| Planning | Aller au contenu / TAQINOR Démo / ERP SOLAIRE / COMMERCIAL / Choisissez une application pour commencer. / Toutes les apps / Déconnexion / ERP / ⌘K / FR / Clair / Système / Sombre / R / rev_c | aucune erreur | `P2b-commercial-06-Planning.png` |
| Réception 75 | Aller au contenu / TAQINOR Démo / ERP SOLAIRE / COMMERCIAL / Choisissez une application pour commencer. / Toutes les apps / Déconnexion / ERP / ⌘K / FR / Clair / Système / Sombre / R / rev_c | aucune erreur | `P2b-commercial-07-Réception-75.png` |
| Liste | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `P2b-responsable-01-Liste.png` |
| Fiche 69 | dh: 18 600 DH, 600 DH, 000 DH, 600 DH, 400 DH, reserve: 0, b: Retour aux chantiers, Ce que voit le client, Autres actions : annuler ce chantier…, toutes les commandes du chantie, Aujourd'hui… | aucune erreur | `P2b-responsable-02-Fiche-69.png` |
| Fiche tout le détail | tabs: Aperçu, Jalons, Matériel & BC, Photos, Interventions, Documents & historique, Contrats, actions: Autres actions : annuler ce chantier…, toutes les commandes du chantie, Annuler le chan… | aucune erreur | `P2b-responsable-03-Fiche-tout-le-détail.png` |
| Onglet Jalons | Ouvrir la fiche de recette, Générer le pack de remise, Ouvrir la réception avec le client, Imprimer la checklist, Matériel reçu, Photos — Matériel reçu, Structure posée, Photos — Structure p… | aucune erreur | `P2b-responsable-04-Onglet-Jalons.png` |
| Onglet Interventions | Créer les interventions standard éteint, Ouvrir la planification, Éditer, Annuler l'intervention, Éditer, Annuler l'intervention, —, —, Ajouter éteint, Ajouter éteint, Correctif, — Aucun —, … | aucune erreur | `P2b-responsable-05-Onglet-Interventions.png` |
| Onglet Documents & historique | PV de réception éteint, Bon de livraison éteint, Signer la réception éteint, Dossier de remise éteint, Fiche de remise / garantie éteint, Attestation d’installation éteint, Attestation de fi… | aucune erreur | `P2b-responsable-06-Onglet-Documents-historique.png` |
| Onglet Contrats | Français, العربية, Émettre cet acte, Aperçu (PDF), Modifier, Émettre, Télécharger, Aperçu (PDF), Modifier, Émettre, Télécharger, Aperçu (PDF), Modifier, Télécharger, Aperçu (PDF), Modifier, … | aucune erreur | `P2b-responsable-07-Onglet-Contrats.png` |
| Aujourdhui | fiche ouverte devant la liste : voir la capture | aucune erreur | `P2b-responsable-08-Aujourdhui.png` |
| Matériel | Matériel / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Matériel / Poses des 7 proc | aucune erreur | `P2b-responsable-09-Matériel.png` |
| Planning | Planning / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Autres vues / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Planning / Se | aucune erreur | `P2b-responsable-10-Planning.png` |
| Réception 75 | Réception avec le client / Réception — Omar Chraibi, Rabat / 14 panneaux · 8,1 kWc · 1 onduleur · pose le mercredi 16 déc. · Équipe Youssef / Tout est enregistré / 1 Vérifier ensemble / En c | aucune erreur | `P2b-responsable-11-Réception-75.png` |
| Liste | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `P2b-directeur-01-Liste.png` |
| Fiche 69 | dh: 18 600 DH, 600 DH, 000 DH, 600 DH, 400 DH, 540 DH, 540 DH, reserve: 0, b: Retour aux chantiers, Ce que voit le client, Autres actions : annuler ce chantier…, toutes les commandes du chan… | aucune erreur | `P2b-directeur-02-Fiche-69.png` |
| Fiche tout le détail | tabs: Aperçu, Jalons, Matériel & BC, Photos, Interventions, Documents & historique, Contrats, actions: Autres actions : annuler ce chantier…, toutes les commandes du chantie, Supprimer le ch… | aucune erreur | `P2b-directeur-03-Fiche-tout-le-détail.png` |
| Onglet Jalons | Ouvrir la fiche de recette, Générer le pack de remise, Ouvrir la réception avec le client, Imprimer la checklist, Matériel reçu, Photos — Matériel reçu, Structure posée, Photos — Structure p… | aucune erreur | `P2b-directeur-04-Onglet-Jalons.png` |
| Onglet Interventions | Créer les interventions standard éteint, Ouvrir la planification, Éditer, Annuler l'intervention, Supprimer, Éditer, Annuler l'intervention, Supprimer, —, —, Ajouter éteint, Ajouter éteint, … | aucune erreur | `P2b-directeur-05-Onglet-Interventions.png` |
| Onglet Documents & historique | PV de réception éteint, Bon de livraison éteint, Signer la réception éteint, Dossier de remise éteint, Fiche de remise / garantie éteint, Attestation d’installation éteint, Attestation de fi… | aucune erreur | `P2b-directeur-06-Onglet-Documents-historique.png` |
| Onglet Contrats | Français, العربية, Émettre cet acte, Aperçu (PDF), Modifier, Émettre, Télécharger, Aperçu (PDF), Modifier, Émettre, Télécharger, Aperçu (PDF), Modifier, Télécharger, Aperçu (PDF), Modifier, … | aucune erreur | `P2b-directeur-07-Onglet-Contrats.png` |
| Aujourdhui | fiche ouverte devant la liste : voir la capture | aucune erreur | `P2b-directeur-08-Aujourdhui.png` |
| Matériel | Matériel / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Matériel / Poses des 7 proc | aucune erreur | `P2b-directeur-09-Matériel.png` |
| Planning | Planning / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Autres vues / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Planning / Se | aucune erreur | `P2b-directeur-10-Planning.png` |
| Réception 75 | Réception avec le client / Réception — Omar Chraibi, Rabat / 14 panneaux · 8,1 kWc · 1 onduleur · pose le mercredi 16 déc. · Équipe Youssef / Tout est enregistré / 1 Vérifier ensemble / En c | aucune erreur | `P2b-directeur-11-Réception-75.png` |
| Liste | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `P2b-adminventes-01-Liste.png` |
| Fiche 69 | dh: 18 600 DH, 600 DH, 000 DH, 600 DH, 400 DH, reserve: 0, b: Retour aux chantiers, Ce que voit le client, Autres actions : toutes les commandes du chantier, Aujourd'hui, Chantiers, Planning… | 403 GET chantiers/69/confirmation-date-pose/ | `P2b-adminventes-02-Fiche-69.png` |
| Fiche tout le détail | tabs: Aperçu, Jalons, Matériel, Photos, Interventions, Documents & historique, Contrats, actions: , champs: 7, 16 | aucune erreur | `P2b-adminventes-03-Fiche-tout-le-détail.png` |
| Onglet Jalons | Ouvrir la fiche de recette, Générer le pack de remise, Ouvrir la réception avec le client, Imprimer la checklist, Matériel reçu, Photos — Matériel reçu, Structure posée, Photos — Structure p… | aucune erreur | `P2b-adminventes-04-Onglet-Jalons.png` |
| Onglet Interventions | Contrats, Fermer | aucune erreur | `P2b-adminventes-05-Onglet-Interventions.png` |
| Onglet Documents & historique | PV de réception éteint, Bon de livraison éteint, Dossier de remise éteint, Fiche de remise / garantie éteint, Attestation d’installation éteint, Attestation de fin de travaux éteint, Archive… | aucune erreur | `P2b-adminventes-06-Onglet-Documents-historique.png` |
| Onglet Contrats | Français, العربية, Aperçu (PDF), Télécharger, Aperçu (PDF), Télécharger, Aperçu (PDF), Télécharger, Aperçu (PDF), Télécharger, Aperçu (PDF), Télécharger, Fermer | aucune erreur | `P2b-adminventes-07-Onglet-Contrats.png` |
| Aujourdhui | fiche ouverte devant la liste : voir la capture | aucune erreur | `P2b-adminventes-08-Aujourdhui.png` |
| Matériel | Matériel / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Matériel / Poses des 7 proc | aucune erreur | `P2b-adminventes-09-Matériel.png` |
| Planning | Planning / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Autres vues / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Planning / Se | aucune erreur | `P2b-adminventes-10-Planning.png` |
| Réception 75 | Réception avec le client / Réception — Omar Chraibi, Rabat / 14 panneaux · 8,1 kWc · 1 onduleur · pose le mercredi 16 déc. · Équipe Youssef / Tout est enregistré / 1 Vérifier ensemble / En c | aucune erreur | `P2b-adminventes-11-Réception-75.png` |

Premier passage, machine saturée : traces `P2-<profil>.json`, `P2c-responsable.json`, `P3b-adminventes.json`.

## P3 Responsable, les écrans se contredisent-ils ? : FAIL (compteur « prêts à poser » du Planning)

Concordent : 15 chantiers (4+2+3+2+2+2) ; 11 à l'heure, 3 à régler, 1 en retard ; à encaisser 1 384 420 DH = somme des colonnes ; Fassi manque 2 ; Omar Tazi attend l'acompte ; Atlas jour 2 sur 4 et 96/222 ; Kasbah 2 jours de retard ; conflits de jeudi et samedi identiques dans Aujourd'hui et Planning ; Maison Sans Nouvelle 9 jours ; les chantiers datés sont dans la grille. **Geste qui échoue** : lire « À placer » au Planning (RF-2). Second écart : RF-3.

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Matériel | relances: jamais, avis: Le serveur met du temps à répondre. Nouvel essai automatique dans quelques secondes. / Réessayer | aucune erreur | `P3-01-Matériel.png` |
| Planning | relances: 0, avis: Le serveur met plus de temps que prévu à répondre. Réessayez dans un instant., Le serveur met plus de temps que prévu à répondre. Réessayez dans un instant. | aucune erreur | `P3-02-Planning.png` |
| Aujourdhui | relances: 0, avis: Le serveur met plus de temps que prévu à répondre. Réessayez dans un instant., Le serveur met plus de temps que prévu à répondre. Réessayez dans un instant. | aucune erreur | `P3-03-Aujourdhui.png` |
| Liste | relances: 0, avis: Le serveur met plus de temps que prévu à répondre. Réessayez dans un instant., Le serveur met plus de temps que prévu à répondre. Réessayez dans un instant. | aucune erreur | `P3-04-Liste.png` |
| Fiche 68 | r: 0, d: Chantier — CHT-202612-0001 / Omar Tazi — Casablanca / CHT-202612-0001 · 14 panneaux · 2 onduleurs / à régler : / Pose jeu. 24 déc., acompte non reçu / Ce que voit le client / Aujour… | aucune erreur | `P3-05-Fiche-68.png` |
| Fiche 70 | r: 0, d: Chantier — CHT-202612-0003 / Riad Fassi — Fès / CHT-202612-0003 · Résidentiel · 12 panneaux · 6,6 kWc · 1 onduleur / à régler : / 2 articles manquent, acompte non reçu, pose sam. 26… | aucune erreur | `P3-06-Fiche-70.png` |
| Fiche 71 | r: 0, d: Chantier — CHT-202612-0004 / Villa Idrissi — Mohammedia / CHT-202612-0004 · Résidentiel · 10 panneaux · 5,8 kWc · 1 onduleur / à surveiller : / Matériel complet, date de pose à fixe… | aucune erreur | `P3-07-Fiche-71.png` |
| Fiche 72 | r: 0, d: Chantier — CHT-202612-0005 / Hôtel Al Kasbah — Marrakech / CHT-202612-0005 · Industriel / Commercial · 64 panneaux · 37 kWc · 3 onduleurs / à régler : / En retard de 2 jours / Ce qu… | aucune erreur | `P3-08-Fiche-72.png` |
| Fiche 73 | r: 0, d: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 ·… | aucune erreur | `P3-09-Fiche-73.png` |
| Fiche 74 | r: 0, d: Chantier — CHT-202612-0007 / Coopérative Agdal — Meknès / CHT-202612-0007 · Agricole (pompage) · 15 panneaux · 8 kWc / tout va bien : / Mise en service aujourd'hui / Ce que voit le … | aucune erreur | `P3-10-Fiche-74.png` |

## P5 page publique, sans connexion (390×844) : PASS

Lien pris dans l'écran (dialogue « Envoyer le rappel par WhatsApp » de la fiche 69, non envoyé). Vu : « Votre pose est prévue lundi 28 décembre », « L'équipe de Hamza arrive entre 8 h et 9 h. », étapes 3 sur 7, aucun prix ni champ d'argent servi (`P5-client-69.png`). Jeton faux : « Ce lien n'est plus valide… », 404 attendu (`P5-jeton-faux.png`). Page de 73 ouverte aussi, photo acceptée visible, 0 erreur (`S5-page-publique-73.png`). J'ai remplacé l'adresse du serveur par celle du site dans le lien (voir « À vérifier »).

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Fiche 74 | b: Retour aux chantiers, Ce que voit le client, Autres actions : annuler ce chantier…, toutes les commandes du chantie, Aujourd'hui, Chantiers, Planning, Matériel, Parc posé, Plus, Ouvrir le… | aucune erreur | `P5a-01-Fiche-74.png` |
| WhatsApp préparé 74 | href: https://wa.me/<tel> | aucune erreur | `P5a-02-WhatsApp-préparé-74.png` |
| Fiche 69 | b: Retour aux chantiers, Ce que voit le client, Autres actions : annuler ce chantier…, toutes les commandes du chantie, Aujourd'hui, Chantiers, Planning, Matériel, Parc posé, Plus, Envoyer l… | aucune erreur | `P5a-03-Fiche-69.png` |
| WhatsApp préparé 69 | d: t: Rappeler la pose à Youssef Bennani / Rien n’est encore envoyé : relisez le message, puis envoyez-le vous-même dans WhatsApp. / Bonjour, la pose de votre installation solaire est prévue… | aucune erreur | `P5a-04-WhatsApp-préparé-69.png` |
| Interventions 7 | b: Aujourd'hui, Chantiers, Planning, Matériel, Parc posé, Plus, Plein soleil, Tous les statuts, Tous les types, Liste, Kanban, rev_technicien, rev_technicien, rev_technicien, rev_karim1, rev… | aucune erreur | `P5a-05-Interventions-7.png` |
| Aujourdhui boutons | b: Usine Atlas Plast — Mohammedia, Ouvrir le planning, Riad Fassi — Fès, Ouvrir le planning, Omar Tazi — Casablanca, Demander l’acompte, Hôtel Al Kasbah — Marrakech, Replanifier et prévenir,… | aucune erreur | `P5a-06-Aujourdhui-boutons.png` |
| Lien du rappel sur la fiche 69 | http://127.0.0.1:8051/intervention/gWZb… | aucune erreur | trace P5b.json |
| Intervention 7 trajet | d: t: Mise en service — CHT-202612-0007 / Détail / Préparation / Trajet / Sécurité / Fiche / Photos / 6 / N° série / Consommé / Mémos / Réserves / Signature / Outils / Chargement des infos c… | aucune erreur | `P5b-02-Intervention-7-trajet.png` |

## P6 Réception, Responsable (1180×820) : PASS

Réserve « Rejeu final : capot de goulotte à revisser » ajoutée sur 75, présente après rechargement, levée après confirmation, toujours levée après rechargement. « Remis au client aujourd'hui : 0 sur 5 », lignes « à renseigner / manque / facultatif », rien à cocher ici. Petit : 2 lignes de documents sur 7 visibles avant défilement à 820 px de haut.

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Réception 75 ouverte | t: Réception avec le client / Réception — Omar Chraibi, Rabat / 14 panneaux · 8,1 kWc · 1 onduleur · pose le mercredi 16 déc. · Équipe Youssef / Tout est enregistré / 1 Vérifier ensemble / E… | aucune erreur | `P6-01-Réception-75-ouverte.png` |
| Ouvrir l ajout de réserve | d: , z: Réservesn2 réserves notéesnnUne réserve n'empêche pas de signer.nnAjouter une photonGoulotte du garage à refixernResponsable : Équipe KarimnOuverte · à lever avant le 28 déc.nLevernR… | aucune erreur | `P6-02-Ouvrir-l-ajout-de-réserve.png` |
| Fiche 74 boutons client | b: Aujourd'hui, Chantiers, Planning, Matériel, Parc posé, Plus, Tous 15, En retard 1, Matériel manquant 1, Prêts à poser 1, Mes chantiers, Par étape, Liste, Carte, Villa Opposée — test Rabat… | aucune erreur | `P6-03-Fiche-74-boutons-client.png` |
| Ce que voit le client 74 | d: t: Ce que voit le client / Lecture seule : la page de suivi telle que le client la lit. Aucun prix n'y figure. / TAQINOR DÉMO / Votre installation solaire / Bonjour, / Votre équipe est en… | aucune erreur | `P6-04-Ce-que-voit-le-client-74.png` |
| Ouvrir | Réserves / 2 réserves notées / Une réserve n'empêche pas de signer. / Ajouter une photo / Goulotte du garage à refixer / Responsable : Équipe Karim / Ouverte · à lever avant le 28 déc. / Lev… | aucune erreur | `P6b-01-Ouvrir.png` |
| Ajouter ma réserve | z: Réserves / 3 réserves notées / Une réserve n'empêche pas de signer. / Ajouter une photo / Goulotte du garage à refixer / Responsable : Équipe Karim / Ouverte · à lever avant le 28 déc. / … | POST chantiers/75/reserves/ 201 | `P6b-02-Ajouter-ma-réserve.png` |
| Recharger après ajout | z: Réserves / 3 réserves notées / Une réserve n'empêche pas de signer. / Ajouter une photo / Goulotte du garage à refixer / Responsable : Équipe Karim / Ouverte · à lever avant le 28 déc. / … | aucune erreur | `P6b-03-Recharger-après-ajout.png` |
| Lever ma réserve | d: t: Lever cette réserve ? / « Rejeu final : capot de goulotte à revisser » passera à « Levée » : faites-le une fois le point réglé avec le client. / Annuler / Lever la réserve, btn: Annule… | aucune erreur | `P6b-04-Lever-ma-réserve.png` |
| Valider la levée | d: , z: Réserves / 3 réserves notées / 1 levée / Une réserve n'empêche pas de signer. / Ajouter une photo / Goulotte du garage à refixer / Responsable : Équipe Karim / Ouverte · à lever avan… | POST chantiers/75/reserves/5/lever/ 200 | `P6b-05-Valider-la-levée.png` |
| Recharger après levée | z: Réserves / 3 réserves notées / 1 levée / Une réserve n'empêche pas de signer. / Ajouter une photo / Goulotte du garage à refixer / Responsable : Équipe Karim / Ouverte · à lever avant le … | aucune erreur | `P6b-06-Recharger-après-levée.png` |
| Remis au client 75 | Remis au client aujourd'hui / 0 sur 5 / — / Garantie des panneaux / à renseigner / — / Garantie de l'onduleur / à renseigner / — / Garantie de pose / à renseigner / — / Schéma de l'installat… | aucune erreur | `P6b-07-Remis-au-client-75.png` |
| Réception 76 déjà signée | t: Réception avec le client / Réception — Villa Tazi, Rabat / 11 panneaux · 6 kWc · 1 onduleur · pose le vendredi 4 déc. · équipe : à renseigner / Tout est enregistré / 1 Vérifier ensemble /… | aucune erreur | `P6b-08-Réception-76-déjà-signée.png` |
| Réception 77 déjà signée | t: Réception avec le client / Réception — École Al Manar, Kénitra / 42 panneaux · 23 kWc · 2 onduleurs · pose le dimanche 29 nov. · équipe : à renseigner / Tout est enregistré / 1 Vérifier e… | aucune erreur | `P6b-09-Réception-77-déjà-signée.png` |

## P7 gel des étapes, chantier 78 : PASS

Responsable : glisser Signé vers Planifié, puis vers Installé, donne « Mouvement impossible : un chantier ne peut avancer ou reculer que d'une étape à la fois. », sans aucune écriture ; par l'API, 409, statut relu inchangé. Directeur : 409 marqué « passe-outre » ; dialogue avec motif obligatoire, bouton éteint tant qu'il est vide ; passage enregistré, étapes intermédiaires et motif au fil. Statut d'origine (Signé) remis et relu. Les deux 409 sont voulus.

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Ouverture par étape | c: pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison S… | aucune erreur | `P7a-01-Ouverture-par-étape.png` |
| Glisser El Amrani Signé vers Planifié | avis: Mouvement impossible : un chantier ne peut avancer ou reculer que d'une étape à la fois. / Fermer, d: , btn: 0, ou: Signén4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-20… | aucune erreur | `P7a-02-Glisser-El-Amrani-Signé-vers-Planifié.png` |
| Glisser El Amrani Signé vers Installé | avis: Mouvement impossible : un chantier ne peut avancer ou reculer que d'une étape à la fois. / Fermer, d: , btn: 0, ou: Signén4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-20… | aucune erreur | `P7a-03-Glisser-El-Amrani-Signé-vers-Installé.png` |
| API PATCH statut planifie | s: 409, d: detail:Passage de Signé à Planifié refusé : un pas à la fois.,statut:Passage de Signé à Planifié refusé : un pas à la fois.,error:code:state_conflict,message:Passage de Signé à Pl… | voir la réponse | trace P7a.json |
| API PATCH statut installe | s: 409, d: detail:Passage de Signé à Installé refusé : un pas à la fois.,statut:Passage de Signé à Installé refusé : un pas à la fois.,error:code:state_conflict,message:Passage de Signé à In… | voir la réponse | trace P7a.json |
| Relecture après rechargement | Signé 4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-202612-0011 / à surveiller : / Acompte attendu / Matériel en stock | aucune erreur | `P7a-06-Relecture-après-rechargement.png` |
| Ouverture | Signé 4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-202612-0011 / à surveiller : / Acompte attendu / Matériel en stock | aucune erreur | `P7b-01-Ouverture.png` |
| API PATCH sans passer outre | s: 409, d: detail:Passage de Signé à Planifié refusé : un pas à la fois.,statut:Passage de Signé à Planifié refusé : un pas à la fois.,passe_outre:directeur,passe_outre_effet:Le chantier tra… | voir la réponse | trace P7b.json |
| Glisser El Amrani vers Planifié | avis: d: t: Passer outre en tant que directeur ? / Passage de Signé à Planifié refusé : un pas à la fois. Le chantier traversera dans l'ordre : Matériel commandé, Planifié. Chaque étape prod… | 409 PATCH chantiers/78/ | `P7b-03-Glisser-El-Amrani-vers-Planifié.png` |
| Motif trop court ou vide | desactive: true | aucune erreur | `P7b-04-Motif-trop-court-ou-vide.png` |
| Motif saisi et valider | avis: d: , ou: Signén4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-202612-0011 / Passage à « Planifié » en cours… / Matériel en stock, statut: planifie | 409 PATCH chantiers/78/ | `P7b-05-Motif-saisi-et-valider.png` |
| Fil de la fiche 78 | fiche ouverte devant la liste : voir la capture | aucune erreur | `P7b-06-Fil-de-la-fiche-78.png` |
| Liste après passe-outre | ou: Planifién4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-202612-0011 / à surveiller : / Acompte attendu / à surveiller : / Date de pose à fixer / Matériel complet, st: planif… | aucune erreur | `P7c-01-Liste-après-passe-outre.png` |
| Reculer El Amrani vers Matériel commandé | avis: d: , ou: Planifién4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-202612-0011 / Passage à « Matériel commandé » en cours… / à surveiller : / Date de pose à fixer / Matériel… | PATCH chantiers/78/ 200 | `P7c-02-Reculer-El-Amrani-vers-Matériel-commandé.png` |
| Reculer El Amrani vers Signé | avis: CHT-202612-0011 passé à « Signé ». / Annuler, d: , ou: Signén4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-202612-0011 / à surveiller : / Acompte attendu / Matériel en st… | PATCH chantiers/78/ 200 | `P7c-03-Reculer-El-Amrani-vers-Signé.png` |
| Etat final fiche 78 | signe | aucune erreur | `P7c-04-Etat-final-fiche-78.png` |

## Terrain, technicien (390×844), intervention 4 : PASS

Ma journée, Sur le toit, 12 consignes cochées et signées, check-list cochée, persistante puis décochée, n° de série relevé (97/222) et doublon refusé, « Il me manque » ouvert sans envoyer, trois photos choisies, mot pour demain, « Terminer la journée ». L'écran de fin dit « Journée terminée, envoyée. L'intervention reste ouverte. » et récapitule 96 panneaux, 6 sur 11, 97 sur 222, 3 photos sur 3 et le mot. Ma journée dit ensuite « Usine Atlas Plast : journée terminée », propose la prochaine intervention et n'est pas grise.
Le blocage visible dans `PT2` vient de ma propre garde réseau, pas du produit ; le geste a abouti dans `PT3`. Le 409 de `PT3` est le doublon voulu.

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Ma journée | A:Aller au contenu, A:Application CHANTIERS — aller à son écran d'accueil, A:Ma journée, A:Chantiers, A:Demandes d'achat, A:Interventions, A:Planification, A:Parc installé, A:Atelier, A:Prod… | POST positions-techniciens/ping/ 201 | `PT1-01-Ma-journée.png` |
| Ouvrir le nom de l arrêt | u: http://127.0.0.1:5261/ma-journee/sur-le-toit/4, c: A:Retour à Ma journée, B:Arrivée, faite : 08:12. Rouvrir, B:button=false, B:button=false, B:button=false, B:button=false, B:button=false… | aucune erreur | `PT1-02-Ouvrir-le-nom-de-l-arrêt.png` |
| Sur le toit | c: A:Retour à Ma journée, B:Arrivée, faite : 08:12. Rouvrir, B:button=false, B:button=false, B:button=false, B:button=false, B:button=false, B:button=false, B:button=false, B:button=false, B… | aucune erreur | `PT1-03-Sur-le-toit.png` |
| Fin de journée, lecture | c: B:Retour à Ma journée, B:prendre la photo, B:Photo, pas choisie, B:Photo, pas choisie, B:Photo, pas choisie, B:Photo, pas choisie, B:Photo, pas choisie, B:Photo, pas choisie, T:Note pour … | aucune erreur | `PT1-04-Fin-de-journée-lecture.png` |
| Cocher les 12 consignes | n: 12, cochees: 12, b: true | POST interventions/4/cocher-safety/ 200 ; POST interventions/4/cocher-safety/ 200 ; POST interventions/4/cocher-safety/ 200 ; POST interventions/4/cocher-safety/ 200 ; POST interventions/4/c… | `PT2-01-Cocher-les-12-consignes.png` |
| Signer les consignes de sécurité | d: , a: Connexion perdue. Vérifiez le réseau, puis réessayez., c: B:Arrivée, faite : 08:12. Rouvrir, B:buttoncheckbox=true, B:buttoncheckbox=true, B:buttoncheckbox=true, B:buttoncheckbox=tru… | GARDE bloqué POST interventions/4/signer-safety/ | `PT2-02-Signer-les-consignes-de-sécurité.png` |
| Recharger Sur le toit | B:Arrivée, faite : 08:12. Rouvrir, B:buttoncheckbox=true, B:buttoncheckbox=true, B:buttoncheckbox=true, B:buttoncheckbox=true, B:buttoncheckbox=true, B:buttoncheckbox=true, B:buttoncheckbox=… | aucune erreur | `PT2-03-Recharger-Sur-le-toit.png` |
| Photos du jour | u: /ma-journee, d: Photos du jour / Les photos du chantier : touchez un emplacement pour prendre la photo. / Voir aussi les photos du chantier / Photos obligatoires manquantes / Toiture avan… | POST positions-techniciens/ping/ 201 | `PT2-04-Photos-du-jour.png` |
| Check-list | u: /ma-journee, d: Check-list / Cochez chaque point fait : c'est gardé sur le téléphone, même sans réseau. / 55% / Repérage du toit / par Hamza Chef le 24/12/2026 / Pose des rails / par Hamz… | POST positions-techniciens/ping/ 201 | `PT2-05-Check-list.png` |
| Numéros de série | u: /ma-journee, d: Numéros de série / Scannez ou saisissez le numéro : il est gardé sur le téléphone, même sans réseau. / N° de série : 96/222 relevés / Panneau mono 550W 96/216 / Onduleur r… | POST positions-techniciens/ping/ 201 | `PT2-06-Numéros-de-série.png` |
| Il me manque | u: /ma-journee, d: Il me manque du matériel / Votre responsable reçoit la demande. Le chantier et l’intervention sont déjà renseignés. / Chantier / Usine Atlas Plast · CHT-202612-0006 / Inte… | POST positions-techniciens/ping/ 201 | `PT2-07-Il-me-manque.png` |
| Signer les consignes de sécurité | a: , t: 3 sur 5 aujourd'hui / Arrivée / 08:12 / Arrivée déclarée, sans position / Sécurité / 12 sur 12 / EPI portés et 11 autres / 3 / Pose et photos / En cours / Photos demandées / 0 sur 6 … | POST interventions/4/signer-safety/ 200 | `PT3-01-Signer-les-consignes-de-sécurité.png` |
| Recharger Sur le toit | 3 sur 5 aujourd'hui / Arrivée / 08:12 / Arrivée déclarée, sans position / Sécurité / 12 sur 12 / EPI portés et 11 autres / 3 / Pose et photos / En cours / Photos demandées / 0 sur 6 / Toitur… | aucune erreur | `PT3-02-Recharger-Sur-le-toit.png` |
| Check-list : cocher Nettoyage du site | h: <label class=flex min-h-11 flex-1 items-center gap-3 cursor-pointer><button type=button role=checkbox aria-checked=false data-state=unchecked value=on class=peer shrink-0 rounded border b… | POST positions-techniciens/ping/ 201 ; POST chantiers/73/cocher-checklist/ 200 | `PT3-03-Check-list-cocher-Nettoyage-du-site.png` |
| Check-list après rechargement | d: Check-list / Cochez chaque point fait : c'est gardé sur le téléphone, même sans réseau. / 64% / Repérage du toit / par Hamza Chef le 24/12/2026 / Pose des rails / par Hamza Chef le 24/12/… | POST positions-techniciens/ping/ 201 | `PT3-04-Check-list-après-rechargement.png` |
| Check-list : décocher | d: Check-list / Cochez chaque point fait : c'est gardé sur le téléphone, même sans réseau. / 55% / Repérage du toit / par Hamza Chef le 24/12/2026 / Pose des rails / par Hamza Chef le 24/12/… | POST chantiers/73/cocher-checklist/ 200 | `PT3-05-Check-list-décocher.png` |
| Relevé n° de série | noms: N° de série (optionnel)/N° de série/, Modèle/Modèle/, Puissance (Wc)/Puissance (Wc)/, Fabricant/Fabricant/, a: N° de série enregistré., d: Numéros de série / Scannez ou saisissez le nu… | POST positions-techniciens/ping/ 201 ; POST interventions/4/ajouter-serial/ 201 | `PT3-06-Relevé-n-de-série.png` |
| Relevé retrouvé après rechargement | t: Numéros de série / Scannez ou saisissez le numéro : il est gardé sur le téléphone, même sans réseau. / N° de série : 97/222 relevés / Panneau mono 550W 96/216 / Onduleur réseau 10kW 1/6 /… | POST positions-techniciens/ping/ 201 | `PT3-07-Relevé-retrouvé-après-rechargement.png` |
| Relevé saisi en double | a: Numero serie : N° de série déjà relevé., N° de série déjà relevé., Numero serie : N° de série déjà relevé., N° de série déjà relevé., d: Numéros de série / Scannez ou saisissez le numéro … | 409 POST interventions/4/ajouter-serial/ | `PT3-08-Relevé-saisi-en-double.png` |
| Ma journée puis Continuer | u: /ma-journee/sur-le-toit/4, d: , a: , t: 3 sur 5 aujourd'hui / Arrivée / 08:12 / Arrivée déclarée, sans position / Sécurité / 12 sur 12 / EPI portés et 11 autres / 3 / Pose et photos / En … | POST positions-techniciens/ping/ 201 | `PT4-01-Ma-journée-puis-Continuer.png` |
| Aller à Fin de journée | u: /ma-journee/fin-de-journee/4, d: , a: , t: Aujourd'hui / rempli par l'appli / 96 / panneaux posés / 7 / photos / 11 h 42 / sur site / Check-list : 6 sur 11 · 6 cochés aujourd'hui / Au tot… | aucune erreur | `PT4-02-Aller-à-Fin-de-journée.png` |
| Choisir trois photos | av: Photo, pas choisie=false, Photo, pas choisie=false, Photo, pas choisie=false, Photo, pas choisie=false, Photo, pas choisie=false, Photo, pas choisie=false, ap: Photo, choisie en premier=… | POST interventions/4/photos-client/ 200 ; POST interventions/4/photos-client/ 200 ; POST interventions/4/photos-client/ 200 | `PT4-03-Choisir-trois-photos.png` |
| Un mot pour demain | u: /ma-journee/fin-de-journee/4, d: , a: , t: Aujourd'hui / rempli par l'appli / 96 / panneaux posés / 7 / photos / 11 h 42 / sur site / Check-list : 6 sur 11 · 6 cochés aujourd'hui / Au tot… | aucune erreur | `PT4-04-Un-mot-pour-demain.png` |
| Terminer la journée | u: /ma-journee/fin-de-journee/4, d: Terminer la journée ? / Votre retour au dépôt est noté et votre position n’est plus relevée. Le mot pour demain part avec ; sans réseau, il partira tout s… | aucune erreur | `PT4-05-Terminer-la-journée.png` |
| Répondre au dialogue | u: /ma-journee/fin-de-journee/4, d: , a: , t: Aujourd'hui / rempli par l'appli / 96 / panneaux posés / 7 / photos / 11 h 42 / sur site / Check-list : 6 sur 11 · 6 cochés aujourd'hui / Au tot… | POST chantiers/73/noter/ 201 ; POST interventions/4/retour/ 200 | `PT4-06-Répondre-au-dialogue.png` |
| Écran de fin, page entière | u: /ma-journee/fin-de-journee/4, d: , a: , t: Aujourd'hui / rempli par l'appli / 96 / panneaux posés / 7 / photos / 11 h 42 / sur site / Check-list : 6 sur 11 · 6 cochés aujourd'hui / Au tot… | aucune erreur | `PT4-07-Écran-de-fin-page-entière.png` |
| Ma journée après | u: /ma-journee, d: , a: , t: Bonjour Hamza / Jeudi 24 décembre / Tout est envoyé / Usine Atlas Plast / : journée terminée / Prochaine intervention / Omar Tazi / Casablanca · pose / Check-lis… | aucune erreur | `PT4-08-Ma-journée-après.png` |
| Sur le toit après | u: /ma-journee/sur-le-toit/4, d: , a: , t: Journée terminée / Arrivée / 08:12 / Arrivée déclarée, sans position / Sécurité / 12 sur 12 / EPI portés et 11 autres / 3 / Pose et photos / 0 sur … | aucune erreur | `PT4-09-Sur-le-toit-après.png` |
| Fin de journée rouverte | u: /ma-journee/fin-de-journee/4, d: , a: , t: Aujourd'hui / rempli par l'appli / 96 / panneaux posés / 7 / photos / 11 h 42 / sur site / Check-list : 6 sur 11 · 6 cochés aujourd'hui / Au tot… | aucune erreur | `PT4-10-Fin-de-journée-rouverte.png` |
| Fin de journée : compte de photos | t: Aujourd'hui / rempli par l'appli / 96 / panneaux posés / 6 / photos / 11 h 42 / sur site / Check-list : 6 sur 11 · 6 cochés aujourd'hui / Au, vignettes: 6 | aucune erreur | `PT5-01-Fin-de-journée-compte-de-photos.png` |
| Réponses servies | /installations/interventions/4/: 200, photos_obligatoires_manquantes:6,series_manquantes:125, /installations/interventions/4/photos-client/: 200, photos:id:150,url:/api/django/installations/… | aucune erreur | trace PT5.json |
| Photos de l intervention 4 | Pose — CHT-202612-0006 / Détail / Préparation / 0% / Trajet / Sécurité / Fiche / Photos / 6 / N° série / Consommé / Mémos / Réserves / Signature / Outils / Voir aussi les photos du chantier … | aucune erreur | `P5c-01-Photos-de-l-intervention-4.png` |
| Relire les photos pour le client | semis-l5-6.png, semis-l5-5.png, semis-l5-4.png, semis-l5-3.png, semis-l5-2.png, semis-l5-1.png | aucune erreur | `P5c-02-Relire-les-photos-pour-le-client.png` |
| Aujourdhui après la fin de journée | Sur le terrain aujourd'hui / H / Hamza Chef / Omar Tazi — Casablanca · pose, jour 1 sur 1 / Pas encore en route / 8 points à faire / H / Équipe Hamza · 3 poseurs / Usine Atlas Plast — Mohamm… | aucune erreur | `P5c-03-Aujourdhui-après-la-fin-de-journée.png` |
| Fiche 73 après la fin de journée | n: Chantiers / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / 15 chantiers en cours /… | aucune erreur | `P5c-04-Fiche-73-après-la-fin-de-journée.png` |

## Gestes en plus : photos relues par le bureau, indisponibilité d'équipe

Indisponibilité de l'Équipe Karim le 13 janvier : saisie, hachurée dans la grille, retirée après confirmation. Photos : une acceptée, aperçu (RF-1), page publique, puis les trois retirées. Dans `S1`, la zone lue est la liste placée derrière la fiche ; dans `S3` et `S4`, les « Retirer » restés sans effet viennent de mon script (nom de bouton mal visé). Le retrait a abouti dans `S5`.

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Fiche 73 bureau | b: Tous 15, En retard 1, Matériel manquant 1, Prêts à poser 1, Mes chantiers, Par étape, Liste, Carte, Villa Opposée — test Rabat Résidentiel CHT-202612-0014 à surveiller : , Boulangerie Nou… | aucune erreur | `S1-01-Fiche-73-bureau.png` |
| Ouvrir Photos | t: 15 chantiers en cours / Tous / 15 / En retard / 1 / Matériel manquant / 1 / Prêts à poser / 1 / Mes chantiers / Par étape / Liste / Carte / Signé / 4 / 94 320 DH à encaisser / Villa Oppos… | aucune erreur | `S1-02-Ouvrir-Photos.png` |
| Planning Indisponibilité | u: /planification, d: t: Équipe indisponible / Congé, formation, véhicule au garage : la grille hachure ces jours et les propositions de créneau les évitent. / Équipe / Choisir l’équipe / Éq… | aucune erreur | `S1-03-Planning-Indisponibilité.png` |
| Saisir indisponibilité | Planning / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Autres vues / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Planning / Se | POST equipes/3/indisponibilites/ 201 | `S2-01-Saisir-indisponibilité.png` |
| Semaine du 11 janvier | t: Planning / Semaine du 11 janvier / lun. 11 au sam. 16 · 3 équipes / Indisponibilité / Semaine / Mois / Carte / Équipe Karim indisponible. / Masquer / Équipes / Lun. / 11 / Mar. / 12 / Mer… | aucune erreur | `S2-02-Semaine-du-11-janvier.png` |
| Ouvrir la case hachurée | n: 1, d:  | aucune erreur | `S2-03-Ouvrir-la-case-hachurée.png` |
| Retirer indisponibilité | d: t: Retirer l’indisponibilité / Rejeu final : essai · Équipe Karim, le mercredi 13 janvier. L’équipe redevient disponible ces jours-là. / Annuler / Retirer, btn: Annuler, Retirer, a: , res… | POST equipes/3/indisponibilites/retirer/ 204 | `S3-01-Retirer-indisponibilité.png` |
| Photos à relire |  / Terminer la pose / À faire sur place, par l’équipe de pose. / Le fil du chantier / Matériel / 6 / 6 / Photos / 3 / Documents / 0 / Plan de pose / Tout le détail / Noter / Photos pour le c… | aucune erreur | `S3-02-Photos-à-relire.png` |
| Accepter la première | d: t: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Éq… | POST chantiers/73/photos-client/3/relire/ 200 | `S3-03-Accepter-la-première.png` |
| Ce que voit le client | d: t: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Éq… | 404 GET public/inst…/photo-client/mUto…/ | `S3-04-Ce-que-voit-le-client.png` |
| Retirer mes photos | v: 0, a: p: / Terminer la pose / À faire sur place, par l’équipe de pose. / Le fil du chantier / Matériel / 6 / 6 / Photos / 3 / Documents / 0 / Plan de pose / Tout le détail / Noter / Photo… | aucune erreur | `S3-05-Retirer-mes-photos.png` |
| Aperçu client 73 | t: Ce que voit le client / Lecture seule : la page de suivi telle que le client la lit. Aucun prix n'y figure. / TAQINOR DÉMO / Votre installation solaire / Bonjour, / Votre pose est en cour… | 404 GET public/inst…/photo-client/mUto…/ | `S4-01-Aperçu-client-73.png` |
| Aperçu défilé aux photos | Photo de votre chantier | aucune erreur | `S4-02-Aperçu-défilé-aux-photos.png` |
| Rouvrir fiche | geste non abouti : TimeoutError: locator.waitFor: Timeout 40000ms exceeded. Call log: 2m - waiti | aucune erreur | `S4-03-Rouvrir-fiche.png` |
| Retirer photo 1 | 0 | aucune erreur | `S4-04-Retirer-photo-1.png` |
| Retirer photo 2 | 0 | aucune erreur | `S4-05-Retirer-photo-2.png` |
| Retirer photo 3 | 0 | aucune erreur | `S4-06-Retirer-photo-3.png` |
| Prévenir le client sans envoyer | tag: BUTTON , all: , , Prévenir Usine Atlas PlastnnRien n’est encore envoyé : relisez le message, puis envoyez-le vous-même dans WhatsApp.nnBonjour, de nouvelles photos de votre chantier son… | aucune erreur | `S5-01-Prévenir-le-client-sans-envoyer.png` |
| Page publique 73 | h: , t: TAQINOR DÉMO / Votre installation solaire / Bonjour, / Votre pose est en cours / Aujourd'hui, jour 2 sur 4. / Pose commencée mercredi 23 décembre. / Votre équipe revient vendredi 25 … | aucune erreur | `S5-02-Page-publique-73.png` |
| Fermer sans prévenir | fiche ouverte devant la liste : voir la capture | aucune erreur | `S5-03-Fermer-sans-prévenir.png` |
| Retirer photo 1 | n: 3, nom: Retirer : Photo du 24 déc. choisie par Hamza Chef, t: null, reste: 2 | POST chantiers/73/photos-client/3/relire/ 200 | `S5-04-Retirer-photo-1.png` |
| Retirer photo 2 | n: 2, nom: Retirer : Photo du 24 déc. choisie par Hamza Chef, t: null, reste: 1 | POST chantiers/73/photos-client/2/relire/ 200 | `S5-05-Retirer-photo-2.png` |
| Retirer photo 3 | n: 1, nom: Retirer : Photo du 24 déc. choisie par Hamza Chef, t: null, reste: 0 | POST chantiers/73/photos-client/1/relire/ 200 | `S5-06-Retirer-photo-3.png` |

## Tâches du lot 3

Seulement ce que ce rejeu a vu ; le reste est marqué « non joué », sans supposer.

| Tâche | Constat | Preuve |
|---|---|---|
| ACHT1500 passe-outre du Directeur | PASS | P7 |
| ACHT1503 noms à la place des identifiants | PASS sur les écrans vus | P3-03, fil de 73 |
| ACHT1505 lignes de stock regroupées au fil | PASS, compte à vérifier | P1b |
| ACHT1510 prochaine échéance, dates d'étapes | PASS en partie (dépensé et note d'accès non contrôlés un par un) | S1-02 |
| ACHT1512 phrase d'état utile par carte | PASS | P3-04 |
| ACHT1518 « jour N sur M » | PASS | P3, terrain |
| ACHT1519 page publique, date et étapes justes | PASS | P5 |
| ACHT1520 « Dernières nouvelles » | PASS sur la page ; ligne des garanties non vue | S5 |
| ACHT1521 après « Terminer la journée » | PASS | PT4, P5c |
| ACHT1527 charge de la semaine, conflit nommé | PASS | P3-02 |
| ACHT1530 « À encaisser » | PASS (somme juste ; tranches non recomptées une à une) | P3 |
| ACHT1900 indisponibilités | PASS (Responsable) | S2, S3 |
| ACHT1903 trois photos pour le client | FAIL dans l'aperçu (RF-1) ; choix, relecture et page publique bons | PT4, S3 à S5 |
| ACHT1904 client sans nouvelle | PASS (9 jours) | P3-03, P3-04 |
| ACHT1901 météo | NON JOUABLE : positions des chantiers non renseignées | P3-02 |
| ACHT1511 carte | NON JOUABLE : 14 chantiers sans position | P1 |
| ACHT1428, 1532, 1508 PV et signature | NON JOUABLE : signature interdite dans ce rejeu | |
| ACHT1902 confirmation de la date de pose | NON JOUÉ : aucun moyen vu de revenir en arrière | |
| ACHT1528 retirer une réserve | NON JOUÉ : j'ai levé, pas retiré | |
| ACHT1529 et droits | joué à part | |
| Fidélité à la maquette (1341, 1342, 1400 à 1408) | NON JUGÉE ici | |
| Toutes les autres lignes de `TACHES.md` | NON CONTRÔLÉES une à une | |

## Non joué, et pourquoi

- Signature du client, PV, contrat, quitus, « Générer le pack de remise » : actes, interdits ou hors rejeu.
- Envoi réel d'un message WhatsApp : interdit ; message et lien lus seulement.
- Confirmation d'une date de pose, côté client et côté bureau.
- Page publique du chantier 74 : aucun lien trouvé à l'écran. Son aperçu dit « L'équipe est attendue ce matin. », sans heure.
- Écran-journal des passe-outre, distinct du fil : non cherché.
- Prise d'une photo réelle, coupure de réseau et mode hors ligne.

## Écritures laissées sur l'instrument

- 73 : note du Directeur ; 12 consignes cochées et signature des consignes de sécurité (intervention 4) ; n° de série `REJEU-FINAL-0001` ; mot pour demain ; retour au dépôt 19:54, journée terminée ; positions GPS de test ; « Nettoyage du site » coché puis décoché ; trois photos choisies, une acceptée, puis les trois retirées.
- 75 : une réserve ajoutée puis levée (compte « 1 levée »).
- 78 : Signé, Planifié, Matériel commandé, Signé. Statut d'origine remis, lignes gardées au fil.
- Équipe Karim : indisponibilité du 13 janvier saisie puis retirée.
- Rien d'autre : aucun message envoyé, aucun acte client signé, aucun chantier supprimé, aucun fichier du produit modifié.
