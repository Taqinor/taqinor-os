# Rejeu lot 3 : droits des cinq profils et parcours P4

Pile de revue `chl5` (front 5261, API 8051), version servie `efd8759f37`, jour de semis jeudi 24/12/2026, horloge du navigateur figée à 10:30. Captures dans ce dossier. Traces : `p4.json`, `resultats.json`.

## Tableau profil x point

| Point | Directeur | Responsable | Technicien | Commercial | Admin Ventes |
|---|---|---|---|---|---|
| 1. Aucun montant sans le droit | a le droit | a le droit | **PASS** | **PASS** sur ce qui s'ouvre ; fiche, onglets et réception NON ESSAYÉ | a le droit |
| 2. Aucun prix d'achat, coût ou marge | **FAIL à la lettre** (P42-06) | PASS | PASS | PASS | PASS |
| 3. Commercial : « Matériel », rail et en-tête | sans objet | sans objet | sans objet | **FAIL** (P42-01, P42-02) | même refus vu (P42-03) |
| 4. Technicien : date, intervention datée, étape | sans objet | sans objet | **PASS** (gêne mineure P42-07) | sans objet | sans objet |
| 5. Directeur jamais bloqué | **FAIL** (P42-04, P42-05) | sans objet | sans objet | sans objet | sans objet |
| 6. Refus clair, une seule fois, sans « Passer outre » | sans objet | **FAIL** sur « une seule fois » (P42-08), PASS sur le reste | sans objet | sans objet | sans objet |
| 7. P4 en entier | sans objet | effet au bureau relu | **PASS** (P42-09, P42-10 mineurs) | sans objet | sans objet |

## Défauts, du plus grave au moins grave

**P42-01, majeur. Commercial, `/chantiers/materiel`.** Renvoyé sur `/403` « Accès refusé (403) », alors que l'API `GET /api/django/installations/chantiers/materiel/` lui répond 200. Attendu (D-CHL5-10) : l'écran s'ouvre. Capture `commercial_materiel.png`.

**P42-02, majeur. Commercial, `/chantiers`.** Ni rail ni en-tête : titre « Chantiers 0 » collé au coin haut gauche, aucun moyen de naviguer. Capture `commercial_chantiers.png`.

**P42-04, majeur. Directeur, recul de plus d'une étape.** `/chantiers`, vue « Par étape », glisser Omar Chraibi (75) d'Installé à Planifié : « Mouvement impossible : un chantier ne peut avancer ou reculer que d'une étape à la fois. », bouton « Fermer » seul, pas de « Passer outre », aucune requête. Par l'API, `PATCH /api/django/installations/chantiers/75/` (statut `planifie`) et `/76/` (statut `en_cours`) : 409 sans `passe_outre`. La phrase est en plus fausse pour lui, puisqu'il peut sauter en avant. Contournement : reculer une étape à la fois. Capture `directeur_recul75.png`.

**P42-05, moyen. Directeur, dialogue « Passer outre en tant que directeur ? ».** Aucun champ de motif (0 champ dans le dialogue). Le passe-outre demandé « avec un motif » est donc impossible ; l'historique garde le saut, l'auteur et l'heure, pas la raison. Capture `directeur_outre80_dialogue.png`.

**P42-03, moyen. Admin Ventes.** `/403` sur Aujourd'hui, Planning, Matériel, Interventions et les trois écrans du terrain ; son rail ne montre que Chantiers et Parc posé. Les routes d'API correspondantes lui répondent 200. Le brief dit « Admin Ventes garde tout » : écran et serveur se contredisent. Capture `adminventes_materiel.png`.

**P42-06, à trancher. Directeur, prix d'achat et coût visibles.** `GET /api/django/stock/produits/` porte `prix_achat` et `marge_pct` ; `GET /api/django/installations/chantiers/<id>/argent/` porte `cout` ; la fiche 80 affiche « Coût prévu 39 780 DH, dépensé à ce jour à renseigner (vous seul le voyez) ». Contraire à la consigne « aucun profil », mais il tient les droits `prix_achat_voir` et `marge_voir` et la phrase montre une intention. Aucun autre profil ne reçoit ces champs. Capture `directeur_outre80_fiche.png`.

**P42-08, mineur. Responsable, refus dit deux fois.** Glisser Villa El Amrani (78) de Signé à Matériel commandé : bandeau rouge en bas ET bulle à droite avec la même phrase ; la bulle recouvre la fin du bandeau et son bouton « Fermer ». Capture `responsable_sansbon78.png`. Le saut de deux étapes (80 vers En cours) n'est dit qu'une fois : `responsable_saut80.png`.

**P42-07, mineur. Technicien, `/calendrier`.** Les événements se laissent glisser, l'écran demande « Déplacer ... du 27/12 au 30/12 ? », et refuse seulement après le clic, en deux messages (« Replanification impossible. » et une bulle claire). Rien n'est modifié. Capture `tech_calendrier_refus.png`.

**P42-09, mineur. Technicien, Sur le toit.** À l'ouverture depuis Ma journée, l'écran montre pendant une à deux secondes « 2 sur 5 aujourd'hui, Sécurité En cours » avec ses douze cases, puis bascule sur « 3 sur 5, Sécurité 12 sur 12 ». Revu trois fois. Capture `p4_3_toit.png`, puis `p4_toit_nom_16s.png`.

**P42-10, mineur. Technicien, « Il me manque du matériel ».** La liste « Choisir dans le matériel du chantier » propose « Installation et mise en service », qui est une prestation. Capture `p4_volet_manque.png`.

## Preuves des PASS

- **Point 1, technicien.** Aucun « DH » à l'écran sur les écrans balayés ni sur les écrans de P4 ; les champs de montant des réponses JSON sont vides ; `GET .../chantiers/69/argent/` : 403 clair. **Commercial** : aucun « DH » ; `/api/django/stock/produits/`, appelée depuis `/chantiers`, porte `prix_vente` (il tient le droit `prix_vente_voir`).
- **Page publique du client** : ouverte sous les cinq sessions, sans prix pour le technicien et le commercial.
- **Point 4, 403 et données relues inchangées.** `PATCH chantiers/69` et `/73` (date, statut), `planifier-pose`, `avancer-etape`, `mise-en-service` : « Seul le bureau modifie la fiche du chantier. » `PATCH interventions/11`, `confirmer-rdv`, `replanifier-en-masse`, `POST interventions` daté : « ... réservé au bureau : demandez à votre responsable ou au Directeur ... ». `reporting/calendar/reschedule/` : « ... réservé au bureau ... Vous gardez la lecture de l'agenda. » Écrans : fiche « Lecture seule : ces informations se modifient au bureau. » (`tech_detail_err.png`), planning non déplaçable. `/agenda` n'existe pas ; le vrai écran est `/calendrier`.
- **Point 5, ce qui marche.** « Passer outre » proposé pour 80 vers En cours et 78 vers Matériel commandé ; annulé, rien ne bouge. API marquée aussi pour 80 vers installe et cloture, 78 vers planifie, 75 vers cloture, 69 vers installe, et l'émission du procès-verbal de 80. **Un seul confirmé, chantier 80** : 409 puis 200, statut En cours, historique « Matériel commandé vers Planifié », « Planifié vers En cours », et une note « Passe-outre du directeur : Saut du chantier ... (étapes traversées dans l'ordre : Planifié, En cours) » (`directeur_outre80_fiche.png`).
- **Point 6.** API : 409, phrase claire, jamais de `passe_outre` pour le Responsable (80, 78, 75, 76, 69 et émission du procès-verbal de 80).
- **Point 7, P4 à 390x844.** Nom de l'arrêt vers Sur le toit ; case « Câblage AC » 7 vers 8 sur 11, tenue après rechargement, décochée depuis le volet ; photo 18 vers 19 ; numéro de série 98 vers 99, tenu après rechargement, retiré ; « Il me manque » vide refusé en clair puis envoyé, visible au bureau sur la ligne Usine Atlas de « Matériel » (« demande de l'équipe ce matin ») ; Fin de journée, confirmation, « Journée terminée, envoyée. L'intervention reste ouverte. », tenue après rechargement ; Ma journée passe à « Prochaine intervention : Omar Tazi » ; Sur le toit dit « Journée terminée ». Aucune réponse 4xx ou 5xx, aucune erreur de console, aucun débordement à 390, aucun montant.

## À vérifier (non prouvé)

- Directeur : refus d'une étape voisine par un verrou de recette (chantier industriel) ou saut arrêté en chemin. Lu dans le code, non joué : il aurait fallu un second passe-outre.
- La demande du terrain n'est pas dans « À commander maintenant » ni dans « Manques à commander » de `/chantiers/materiel` ; ACHT1403, qui en parle, n'est pas dans la version servie.
- Chantier 80 : la fiche dit « pose le lundi 28 décembre » et « Installé, prévu 29 déc. », la base dit pose prévue le 29/12. Un autre relecteur déplaçait cette pose au même moment.
- Aujourd'hui (Responsable) dit encore « Équipe Hamza, sur site depuis 08:12 » après la fin de journée. Probable artefact : l'heure réelle du serveur (05:17) précède l'arrivée semée (08:12). Même cause pour la durée « sur site » qui disparaît du bilan.

## NON ESSAYÉ

- Commercial : fiche, onglets, réception. Il ne possède aucun chantier dans ces données (« Chantier introuvable »).
- Dictée, scanner par caméra, position GPS, hors réseau : non joués.
- Signature d'un acte, envoi externe, suppression : interdits.

## Ce que j'ai changé sur l'instrument

- Chantier 80 : Matériel commandé, En cours (passe-outre), puis Planifié et Matériel commandé. Statut d'origine remis ; restent les lignes d'historique.
- Chantier 73, intervention 4 : photo `rejeu-p42.png` ajoutée (laissée) ; demande d'achat id 30 soumise (« Vis inox M8 (essai rejeu P4-2) », laissée) ; note « Un mot pour demain : Essai rejeu P4-2 ... » (laissée) ; journée terminée (retour au dépôt noté, laissé). Case et numéro de série remis comme avant.
- Refus provoqués (403, 409) : sans effet sur les données relues.
