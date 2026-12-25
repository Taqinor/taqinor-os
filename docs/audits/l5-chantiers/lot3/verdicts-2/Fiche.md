# Fiche du chantier : verdict de fidélité, lot 3, tour 2

Relecteur neuf, 24/12/2026. Pile `127.0.0.1:5261`, tête f731ea1dc, horloge 24/12/2026 10:30. Chantier Bennani (id 69), compte `demo_admin`, 1440 x 900.
Les parties 1 à 6 ont été écrites AVANT d'ouvrir les verdicts des tours précédents ; la partie 7 (sort des écarts) après.
Captures : `lot3/preuve-2/Fiche-*.png`.

## 1. Verdict : PROCHE

Tous les blocs de la maquette sont là, dans le même ordre, aux mêmes mesures. Trois choses empêchent FIDÈLE :
le bouton doré du rappel WhatsApp n'existe pas ; après « Annuler » le refus du Directeur reste affiché ;
la fiche de recette dit « Aucune réserve » alors que deux sont ouvertes.

## 2. Écarts de forme et de texte

Boîtes mesurées : en-tête 1408x56, frise 886x188, prochaine action 430x188, fil 870x592, Prêt à poser 430x199,6, L'argent 202,7 de haut, client 157,8. Écart d'au plus 1 px avec la maquette. Textes à 2 px près.

| N° | Type | Maquette | Écran réel | Preuve |
|---|---|---|---|---|
| F1 | (a)/(c) MAJEUR | bouton doré pleine largeur « Envoyer le rappel par WhatsApp » | aucun bouton ; « À faire par le bureau : il appelle ou écrit au client. », y compris pour `demo_admin`, `rev_responsable` et `rev_directeur`, qui SONT le bureau. L'API sert `geste: null` pour l'action `confirmer_pose` | `Fiche-reel`, `Fiche-responsable`, `Fiche-directeur` |
| F2 | (a) texte | « Tout est prêt de notre côté. Il n'a pas encore répondu au message du 16. » | « Pose du 28 déc. : le client n'a pas encore confirmé. » (il répète la ligne « Le client a confirmé : en attente ») | `Fiche-reel` |
| F3 | (a) texte | « 23 déc. · Hamza » | « 28 déc. · Équipe Hamza » | `Fiche-reel` |
| F4 | (a) mesure | surtitre PROCHAINE ACTION 119,8 px de large, 16 de haut | 128 px (+8), 14 de haut | `Fiche-reel` |
| F5 | (b)/(c) | « 1 onduleur 6 kW » ; « suivi par Salma » ; « M. » ; ligne d'accès | « 1 onduleur » ; pas de suivi, de civilité ni d'accès (clés servies nulles) | `Fiche-reel` |
| F6 | (b) | « Villa Bennani », « déclaration déposée », « reçu le 15 », photos et documents non nuls | « Youssef Bennani », « Non concerné », « 24 déc. », 0 et 0 | `Fiche-reel` |
| F7 | (d) ACHT1902 | rien | lien « Noter l'appel » | `Fiche-geste-noter-appel` |

Le texte et les chiffres de L'argent sont conformes : 62 000 / 18 600 / 43 400 DH, barre à 30 %, coût prévu et dépensé « vous seul le voyez ». Le responsable ne voit pas la ligne du coût.

## 3. Défauts de geste et d'information

**G1, MAJEUR. Après « Annuler », le refus du Directeur reste affiché.**
Gestes : `rev_directeur`, fiche 69, Tout le détail, Aperçu, Statut = Installé, Mettre à jour, dialogue « Passer outre en tant que directeur ? », Annuler. Rejoué trois fois, même résultat.
Vu : un encadré rouge de 1366x126 px reste sous « Notes » : « Étape bloquée par un gate : Passage de Planifié à Installé refusé : un pas à la fois. », avec le champ « Motif de dérogation (Directeur) ». Le champ Statut garde « Installé » et « Fermer » demande « Quitter sans enregistrer ? ».
Attendu : la mission le dit, « aucun refus ne reste affiché ». Le mot « gate » n'est pas du français. En base rien n'a bougé : après rechargement, « étape 3 sur 7 ».
Preuves : `Fiche-directeur-passer-outre-Installe`, `Fiche-directeur-apres-annuler-Installe`, `Fiche-directeur-refus-reste`, `Fiche-directeur-fermer`.

**G2, MAJEUR. La fiche de recette dit « Aucune réserve. » alors que deux sont ouvertes.**
Gestes : `demo_admin`, fiche 75, Jalons, « Ouvrir la fiche de recette », bas du dialogue.
Vu : « Aucune réserve. Enregistrez d'abord la fiche pour y ajouter des réserves. », encore vrai après 15 s d'attente, sans aucune requête vers les réserves. L'écran Réception du même chantier montre « 2 ouvertes » et « 1 retirée ».
Attendu : les deux réserves ouvertes, ou une phrase qui ne nie pas leur existence. La réserve retirée, elle, n'est bien comptée nulle part.
Preuves : `Fiche-geste-jalons75-reserves`, `Fiche-geste-reserve-retiree` (chiffres lisibles derrière l'accueil).

**G3, moyen. Deux vérités sur l'équipe, fiche 75.** En-tête : « pose le mercredi 16 décembre, Équipe Youssef ». Prêt à poser : « 16 déc. · équipe à choisir », et « 3 sur 4 », sur un chantier déjà installé. Preuve : `Fiche-geste-fiche75`.

**G4, moyen. Le bouton ne fait pas l'action annoncée, fiches 72 et 73.** Action « Terminer la pose », bouton « Écrire sur WhatsApp ». Preuve : `Fiche-technicien-73-1440`.

**G5, mineur. Titre des dialogues collé au bord haut** : rembourrage `0 20 20 20`, titre à 1 px environ du bord contre 20 px sur les côtés. Vu sur « Passer outre », « Quitter sans enregistrer ? », « Le client a confirmé au téléphone ? », « Ce que voit le client ». Aucun assombrissement derrière. Preuves : `Fiche-directeur-fermer`, `Fiche-geste-noter-appel`.

**G6, mineur. Jargon dans Jalons** : « Aucune étape de cycle de vie configurée pour cette société (Paramètres → Chantiers). Le statut classique reste utilisé. » ; « Signé » sans date alors que la frise dit « 24 déc. ». Preuve : `Fiche-geste-onglet-Jalons`.

**G7, mineur. Le fil** : phrases simples et exactes, sauf « Sortie faite par la vente DEV-L5-01 : rien d'autre à sortir du stock pour ces articles ». « Chantier créé » est redit dans la ligne du dessous. Dans l'historique, la dernière ligne nomme deux fois Nadia Berrada. « Pose prévue le jeudi 24 décembre » contredit l'en-tête (28) : journal de la semence (b).

### Gestes qui marchent (à ne pas casser)
Carte vers `/chantiers?id=69` ; retour ; menu « … » (Échap ferme le menu, la fiche reste) ; aperçu client en lecture ; les cinq pastilles et les sept onglets ; note écrite puis visible en tête du fil ; note non enregistrée protégée par « Quitter sans enregistrer ? » ; « Noter l'appel » confirme d'abord et dit qu'aucun message ne part ; « à facturer » vers le devis ; liens Appeler, WhatsApp, Itinéraire bien formés (adresses lues, non suivies). Aucune erreur de console ni 4xx avec `demo_admin`.

### Carte et fiche
Treize chantiers comparés : même action partout. Bennani : « Pose prévue le 28 déc., à confirmer avec le client » et « Confirmer la pose avec Youssef Bennani ». Nuance : la carte de Riad Fassi (70) annonce aussi « 2 articles manquent », la fiche ne parle que de l'acompte. Preuve : `Fiche-geste-carte`.

### Directeur
Toutes les étapes lui sont proposées ; Installé et Clôturé ouvrent « Passer outre » avec la liste des étapes traversées. Jamais confirmé.

## 4. Technicien (`rev_technicien`, fiches 69 et 73, 1440 et 390)

Conforme : aucun montant, aucun DH, aucun prix d'achat sur la fiche ni dans les onglets lus ; « L'argent » absent ; « Acompte reçu » sans somme ; contrat et quitus : « Ce document porte des montants : il n'est pas visible avec votre profil. ». Lignes d'intervention sans Valider, Annuler ni Éditer. Pas de débordement à 390. Une fiche qui n'est pas la sienne (75) : « Chantier introuvable ».

- **T1, moyen.** « Prêt à poser ? 4 sur 4 » pour lui, 4 sur 5 pour le bureau : la ligne « Le client a confirmé » disparaît, alors que l'action au-dessus dit que le client n'a pas confirmé. Preuve : `Fiche-technicien-69-1440`.
- **T2, moyen. Il peut saisir ce qu'il ne pourra jamais enregistrer.** Statut, Adresse, Ville, « Pose réelle le » s'ouvrent à la saisie, mais le pied n'a que « Fermer ». Essai : Ville changée, puis Fermer : « Quitter sans enregistrer ? », alors qu'aucun bouton n'enregistre. Rien n'est parti au serveur. Preuve : `Fiche-technicien-saisie-fermer`.
- **T3, à trancher.** Il garde le formulaire d'ajout d'une intervention (type, date, technicien) alors qu'il ne peut ni la dater ni l'annuler. Preuve : `Fiche-technicien-73-1440-Interventions`.
- **T4, mineur.** À 390, les sept étapes empilées repoussent la prochaine action à y = 716. Preuve : `Fiche-technicien-69-390`.

## 5. Données changées sur la pile
- Chantier 69 : note « Relecture tour 2 : note d'essai » (elle reste).
- Chantier 75 : réserve « Relecture tour 2, réserve d'essai à retirer » (id 4) ajoutée puis retirée avec motif ; deux lignes au fil.
- Changements de statut du 69 tentés pour ouvrir le dialogue : refusés (409), sans effet.

**Écart à la règle, de ma part.** Une commande sur `comptes.txt` a affiché les six mots de passe de la pile locale dans ma sortie d'outil. Aucun fichier du dépôt ne les contient, mais ils sont dans la transcription de la session : à changer si ces comptes servent encore.

## 6. Non vérifié
- Interdits : envoi WhatsApp, « Passer outre » confirmé, émission ou signature d'un acte.
- Non essayés : dépôt d'une photo dans la note, « Annuler ce chantier… », « Toutes les commandes du chantier », « Oui, il a confirmé »; ajout d'une intervention par le technicien.
- À vérifier, autre écran : « En retard 0 » et « Matériel manquant 1 » sur la liste, alors que `DONNEES.md` annonce Kasbah en retard et deux chantiers en manque.
- Technicien : le serveur refuserait-il une écriture (dater, annuler, valider) envoyée sans passer par l'écran ? Non essayé.

## 7. Sort des écarts du tour 1 (écrit après lecture de `verdicts-1/Fiche.md`)

| Écart du tour 1 | Sort | Preuve |
|---|---|---|
| 1. Prochaine action « Poser le 28 déc. / Ouvrir le planning » | PARTIEL : l'action et sa phrase disent maintenant la confirmation ; le bouton doré a disparu au lieu de devenir le rappel WhatsApp | `Fiche-reel` |
| 2. Fil en journal technique | RÉGLÉ : phrases simples ; reste une ligne un peu technique (G7) | `Fiche-reel` |
| 3. Tournure de l'échéance | RÉGLÉ : « 60 % à la livraison du matériel, à facturer. » | `Fiche-reel` |
| 4. Boutons de l'en-tête à 44 px, titre à x = 101 | RÉGLÉ : 40 px ; titre à x = 97 | `Fiche-reel` |
| 5. « Non concerné. » avec un point | RÉGLÉ | `Fiche-reel` |
| Lot 2 n° 1, historique avec les six « Réservation INST-STD » | RÉGLÉ : lu aussi en entier sur le 69 | `Fiche-geste-hist75` |
| Clés vides (puissance, civilité, suivi, accès) | NON FAIT à l'écran : toujours nulles sur le 69 (semence, b) | `Fiche-reel` |
| G1. Technicien : mesure saisie sans bouton, perdue sans avertir | PARTIEL : « Noter mes relevés » ouvre la fiche de recette, qui a « Enregistrer la fiche » (non cliqué) ; l'Aperçu reste saisissable sans enregistrement (T2), mais avertit | `Fiche-technicien-releves`, `Fiche-technicien-saisie-fermer` |
| G2. Technicien : Annuler et Éditer une intervention | RÉGLÉ à l'écran : les boutons ont disparu | `Fiche-technicien-73-1440-Interventions` |
| G3. Technicien : « 4 sur 4 » contre « 4 sur 5 » | NON FAIT (T1) | `Fiche-technicien-69-1440` |
| G4. Technicien : 404 et erreurs de console sur sa fiche | RÉGLÉ : aucun sur les fiches 69 et 73 | journal du parcours |
| G5. Échap ferme toute la fiche, note perdue | RÉGLÉ : Échap ferme le menu ; note protégée | `Fiche-geste-menu`, `Fiche-geste-note-echap` |
| G6. Chantier 75, « Équipe Youssef » et « équipe à choisir » | NON FAIT (G3) | `Fiche-geste-fiche75` |
| G7. Jargon « Jalons & gates » | PARTIEL : l'onglet s'appelle « Jalons » ; « cycle de vie » et « gate » restent (G1, G6) | `Fiche-geste-onglet-Jalons`, `Fiche-directeur-refus-reste` |

Régression : le bouton doré de la prochaine action existait au tour 1 (« Ouvrir le planning »), il n'y en a plus aucun sur le 69.
Total : 8 RÉGLÉS, 3 PARTIELS, 3 NON FAITS sur 14 lignes, et une régression.
