# TelPhotos (Fin de journée) — tour 1 : NON JUGÉ sur la pile réelle ; PROCHE à titre indicatif, sur rendu SIMULÉ

Pile 3d90cf6e44, `rev_technicien`, 390×844, horloge figée au jeudi 24/12/2026 10:30 Africa/Casablanca.

## Pourquoi il n'y a pas de verdict réel
1. **L'intervention 7 n'est pas celle de cet écran.** `DONNEES.md` donne `/ma-journee/fin-de-journee/4` à `rev_technicien` ; la 7 (Agdal) y sert la page publique du client. Serveur réel, `rev_technicien` : `GET interventions/7/`, `/7/photos-client/` et `/7/photos/` répondent 404. `ma-tournee` du 24/12 sert les arrêts 4 et 2, pas le 7.
2. **Conditions GPS à accepter.** Statut `a_accepter` ; elles remplacent l'écran (`TelPhotos-reel.png`, `-reel-entier.png`). Je ne les ai pas acceptées : c'est un accord enregistré, hors des écritures permises de ma mission.

Je n'ai ouvert ni l'intervention 4, ni la 2. Aucune photo ajoutée, aucun choix, aucun mot écrit sur le serveur.

**Pour juger pour de vrai** : autorisation d'accepter les conditions GPS pour `rev_technicien`, et l'intervention 4 une fois libre (ou une intervention du jour à lui réservée à cet écran).

## Rendu SIMULÉ (captures `TelPhotos-SIMULE-*`)
Écran réel de la pile, mais réponses fabriquées dans mon navigateur : conditions GPS supposées acceptées, tournée, photos, choix, mot et retour au dépôt. Aucune de ces écritures n'a atteint le serveur. Il prouve la forme et la logique de l'écran, PAS le serveur.

### Écarts, avec les valeurs de la maquette (`SIMULE-etat-maquette.png`)
| n° | type | mesure | où |
|---|---|---|---|
| 1 | a | La page fait 856 px pour 844. La carte d'état (y 668 à 724) passe de 4 px sous le pied (y 720) : son bord bas est coupé. Maquette : tout tient, fin du contenu à 704. | bas |
| 2 | a | Carte « Un mot pour demain » : 132 px au lieu de 112. C'est la cause principale de l'écart 1. | mot |
| 3 | a | « Dicter » : rond blanc cerclé de 56 px, libellé dessous. Maquette : rond beige de 60 px, libellé dedans. | mot |
| 4 | a | Pied : « Jour 2 sur 4 : l'intervention reste ouverte ; elle passe à « Terminée » le dernier jour de pose. » au lieu de « Le client reçoit : étape, 3 photos, heure de retour demain. » Omission de la phrase voulue par la lane (D-CHL5-4, aucun envoi automatique), mais absente de la liste des écarts gardés. Le guillemet ouvrant reste seul en fin de ligne. | pied |
| 5 | a | « Check-list : 11 sur 11 · 11 cochés aujourd'hui » (maquette « Check-list du jour : 11 sur 11 ») ; « 148 sur 216 numéros relevés » (maquette « posés, séries relevées »). | lignes |
| 6 | a | « sur site » est visiblement plus bas que « panneaux posés » et « photos » (vu sur la capture, non mesuré). | chiffres |
| 7 | a | Consigne : « Le bureau les relit avant de les montrer au client. » au lieu de « avant l'envoi. » Plus juste au regard de D-CHL5-4 ; à garder. | Pour le client |

Conformes : en-tête « Usine Atlas Plast · jour 2 sur 4 » et date, carte « Pour le client » 238 px, grille de tuiles 103×66, cadre et rang 1-2-3, bouton doré 358×56.

### Avec les valeurs que le serveur sert avant la fin (`SIMULE-valeurs-servies.png`)
Valeurs lues dans la réponse réelle de `ma-tournee` pour l'arrêt 4 (jamais ouvert) ; liste de sept photos fabriquée.
| n° | type | mesure | où |
|---|---|---|---|
| 8 | c | `duree_sur_site_min` vaut null tant que le retour n'est pas noté, alors que l'arrivée (08:12Z) est servie : « 8 h 10 sur site » n'existe pas avant « Terminer ». Deux chiffres au lieu de trois. | Aujourd'hui |
| 9 | a | Chantier pas encore nettoyé : la ligne devient « photo à prendre » avec un bouton ; le tiret tombe entre le texte et le bouton. Page à 958 px : le mot pour demain passe en partie sous le pied. | lignes |

## Points demandés
| point | simulé | serveur réel |
|---|---|---|
| Jamais plus de trois | 4e photo refusée : « Au plus 3 photos pour le client : retirez-en une d'abord. », aucune requête partie | non vérifié |
| Choisir, retirer, remettre | oui ; choix relu après rechargement | non vérifié |
| Aucun envoi automatique | seules requêtes d'écriture de l'écran pendant les gestes : choix, note, retour au dépôt | non vérifié |
| Relecture du bureau | consigne affichée | non vérifié |
| Mot pour demain | affiché après « Terminer » (« Votre mot pour demain : … »), puis à la réouverture (« Mot laissé pour demain : … ») | non vérifié |
| Photo en 404 | sans objet : images fabriquées | **non vérifié** |

## Défauts de geste (simulé)
- **G1. Hors ligne, le message se contredit.** Choisir une photo sans réseau : « Choix non enregistré : Connexion perdue. Vos saisies sont conservées et repartiront dès le retour du réseau. » Or le compte revient à « 0 sur 3 » et l'état dit « Hors ligne : rien en attente. » : le choix est perdu, le technicien croit l'inverse. `SIMULE-hors-ligne.png`. Coupure simulée côté navigateur.
- **G2.** « Voir les 1 autres photos » quand il y en a sept.
- **G3.** Le refus de la 4e photo pousse la page à 932 px : l'état d'envoi passe sous le pied.

## À vérifier
- Le mot ne s'enregistre qu'avec « Terminer la journée » : pas de bouton à lui, et un mot tapé puis rechargé est perdu (simulé). On ne peut donc pas l'écrire sans terminer la journée.
- Ordre du choix : après rechargement, les rangs 2 et 3 se sont échangés. Mes réponses simulées rendent les photos dans un ordre fixe ; le contrat ne porte pas de rang. À rejouer sur le vrai serveur.

## Sort des écarts du lot 2
| écart | sort |
|---|---|
| 1 « Pour le client » absent | présent en simulé ; réel non vérifié |
| 2 « jour N sur M » dans l'en-tête | clé servie (2 sur 4) ; affichage vu en simulé |
| 3 panneaux posés « à renseigner » | clé servie (96) ; affichage vu en simulé |
| 4 « Chantier nettoyé, photo prise » | clé servie (`false`) ; les deux états vus en simulé |
| 5 rond vide | plus de ligne à part ni de rond vide, vu en simulé |
| 6 données | non jugé |
