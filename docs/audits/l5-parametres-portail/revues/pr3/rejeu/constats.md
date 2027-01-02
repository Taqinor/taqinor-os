# Contre-vérification des correctifs, PR 1832 (rejeu à l'écran, 02/01/2027, un samedi)
Écran 127.0.0.1:5261, API 127.0.0.1:8051. Tailles 1280x850 et 390x844. Captures dans `captures/`.

## 1. Corbeille, pièce jointe (C1) : FONCTIONNE
- PC, lead Bouazza Hamid : essai-l5-rejeu-pc.pdf ajouté, supprimé (confirmation), « Annuler » du message : revenu (POST records/attachments/167/restaurer/ 200). Resupprimé, `/parametres/corbeille`, « Restaurer » puis confirmation : POST trash/corbeille/28/restaurer/ 200, « Élément restauré. », pièce de retour sur le lead (vue au téléphone). Après rechargement, la ligne n'est plus dans la corbeille (avant rechargement elle reste, marquée « Restauré »). 1-pc-c-toast, 1-pc-f-restaure, 1-pc-g-fiche-restauree-vue-tel.
- Client essai-l5-etape0 : à 390, suppression et « Annuler » : revenu ; resupprimé puis restauré depuis la corbeille (POST trash/corbeille/30/restaurer/ 200), ligne disparue au rechargement, pièce de retour sur la fiche. 1-tel-6-corbeille, 1-pc-h-client-restaure.
- Console : aucune erreur. Un .txt est refusé en clair (« Type de fichier non autorisé »).

## NOUVEAU, BLOQUANT, trouvé en jouant le point 1
**N1. Fiche client « Éditer » : toucher la corbeille d'une pièce ENREGISTRE la fiche** (Directeur, 1280 et 390).
Gestes : Clients, ligne, « Éditer », saisir « essai-l5 saisie non enregistree » dans Adresse SANS enregistrer, toucher la corbeille de la pièce, puis « Annuler » dans la confirmation.
Vu : PUT crm/clients/2644/ 200 part au toucher de la corbeille (avec l'adresse saisie), bouton « Enregistrement… » derrière la confirmation (PC), toast « Client mis à jour. » et formulaire fermé (390). Après « Annuler », l'adresse saisie est bien enregistrée (relue en rouvrant). Reproduit 4 fois.
Attendu : la corbeille ne fait que demander la suppression ; rien n'est enregistré. Indice : ce bouton n'a pas d'attribut `type` (lu dans le DOM : null).
Captures : 1-pc-i-saisie-avant, 1-pc-j-apres-toucher-corbeille, 1-tel-4a-apres-toucher.

## 2. Cloche, « Reporter » (NT-20)
- Ligne du résumé du jour : NON JOUABLE. Le Directeur n'a aucune ligne issue d'un résumé (« Pour information » et « Terminées » vides, aucune ligne de type résumé) ; les lignes retenues sont masquées par conception et le résumé de 07:30 ne peut pas être déclenché depuis l'écran. Le correctif du blocage n'est donc PAS vérifié ici.
- Ligne ordinaire (alerte de connexion 299), 1280 et 390 : FONCTIONNE. Seul choix offert : « Prochain jour ouvré, lun. 8 h 30 ». POST 299/reporter/ 200 {"retour":"2027-01-04T08:30:00Z"}, toast « Reporté : … Annuler », la ligne quitte la cloche (À faire 7 puis 6), absente de « Pour information » et « Terminées ». La liste de l'API ne la rend plus et GET 299/ donne 404 ; la réponse de liste n'a AUCUN champ `programmee_pour` : on ne peut pas prouver par la liste qu'elle reviendra, seule la réponse `retour` le dit. Aucun écran ne montre les lignes reportées. Ligne remise en place ensuite (rouvrir 200). 2-pc-b-choix, 2-pc-c-apres, 2-tel-c-apres.
- « La semaine prochaine » un samedi : non proposée (bien). Pour jouer le 409, bouton ajouté dans mon navigateur (menu resté ouvert depuis la veille) ; l'appel part au vrai serveur : 409 « Ce report n'est plus possible aujourd'hui. » NE FONCTIONNE PAS À MOITIÉ : le message visible au premier plan est « Le geste n'a pas été enregistré. Réessayez. » ; la phrase claire est empilée derrière. Le conseil « Réessayez » est faux (un nouvel essai échouera). 2-pc-e-semaine-409, 2-tel-e-semaine-409.

## 3. Mes heures et Mes appareils (rev_technicien, 1280 et 390)

VERDICT Mes heures : PARTIEL. Mes appareils : FONCTIONNE.

- Choix valide 9 h - 18 h : PUT notifications/mes-heures/ 200, « Enregistré : prévenu de 9 h à 18 h », relu après rechargement (3-pc-c-valide, 3-tel-c-valide).
- L'écran ne permet pas de choisir des heures hors journée (08:30-20:00) ni début = fin : la liste « à » ne propose que les heures après le début. Les deux cas ont été forcés en ajoutant une option dans le navigateur ; le serveur réel refuse.
- Refus : le serveur répond 400 (et non 409 comme annoncé) : « Choisissez des heures entre 08:30 et 20:00, la fin après le début. » Les heures précédentes sont gardées (relu). MAIS deux bulles s'empilent et seule la bulle générique « Ces heures n'ont pas été enregistrées. » est lisible ; la phrase claire est cachée derrière (3-pc-d-egal, 3-tel-d-egal, 3-tel-f-hors). La bannière verte du choix précédent reste affichée en même temps. Attendu : une seule bulle, avec la phrase qui dit quoi faire.
- Mes appareils (3-pc-g-appareils, 3-tel-g-appareils) : s'ouvre, liste les connexions, « Cet appareil » sur la session courante, pas de défilement horizontal.
- Console : les 400 attendus seulement.

## 4. Rappel de tâche dans le passé (rev_directeur, 1280 et 390)

VERDICT : FONCTIONNE.
Tâche essai-l5-rappel-passe (créée puis supprimée). Plus > Rappel : « Le jour même » 00:05, puis « Choisir » 30/12/2026 00:05, « Poser le rappel » : POST taches/taches/16/rappels/ 409 ; « Ce moment est passé. » en rouge sous le champ ; aucun rappel sur la fiche après rechargement. Captures 4-pc-d-passe-jourmeme, 4-pc-e-passe-date, 4-tel-*. Console : les 409 attendus seulement.

## ATTENTION : la pile ne sert pas la tête de la PR 1832
code-courant = code-fa91353aa (fa91353aa8). La tête de la PR est 9eac73b3dc : elle contient en plus 9a7720b0ab (500 sur ged/pieces des factures) et e824bd4830 (heures impossibles en 409). Ces deux correctifs n'ont donc PAS pu être joués. Le 400 du point 3 s'explique par là ; l'affichage (deux bulles) ne change pas avec la tête (aucun changement d'écran notifications entre les deux).

## 5a. Factures (rev_directeur, 1280 et 390)

VERDICT écran : FONCTIONNE. VERDICT route ged/pieces : NE FONCTIONNE PAS sur la pile servie.
- Facture BROUILLON-106 > Éditer : le panneau « Pièces jointes » se charge vide (GET records/attachments 200), pas de défilement horizontal (5-pc-c-facture-pj, 5-tel-c-facture-pj). Aucun écran de facture n'appelle ged/pieces.
- Appel direct depuis la session connectée : GET ged/pieces/?model=facturation.facture&id=93..106 : 500 sur les 14 factures. Correctif présent dans la branche (9a7720b0ab) mais absent de la pile.

## 5b. « Lier un document existant » (fiche du lead Bouazza Hamid, 1280 et 390)

VERDICT : NON VÉRIFIABLE pour la pagination. La boîte s'ouvre et cherche (GET ged/documents/recherche/?q=essai&page=1&page_size=200 200, « Aucun document trouvé pour « essai » », 5-pc-e-lier, 5-tel-e-lier), mais la bibliothèque contient 0 document ; il en faudrait plus d'une page (200 demandés). Contrôle : ged/pieces 200 sur lead, client et chantier.

## 6. Lien de suivi mort (page publique, 1280 et 390)

VERDICT bouton : FONCTIONNE. VERDICT notification : NON JOUABLE aujourd'hui.
- Mise en place : intervention d'essai n° 18 (chantier essai CHT-202701-0001), lien généré puis intervention annulée (par appels API de la session Directeur).
- Page publique : « Ce lien n'est plus valide » > « Demander un nouveau lien » : POST nouveau-lien 200, « Demande envoyée » (6-pc-a, 6-pc-b, 6-tel-*). Console : le 404 attendu de la lecture du lien mort.
- Le responsable du chantier reçoit bien UNE tâche (Directeur : n° 799 ; après changement de responsable, technicien : n° 800). La notification n'apparaît ni dans la cloche du Directeur (résumé de 7 h 30), ni dans celle du technicien : samedi, jour non travaillé, le serveur la garde jusqu'à la prochaine ouverture (lecture du code de notify(), non vu à l'écran). Arrivée de la notification : NON VÉRIFIÉE.

## 7. Passage à 390 px (rev_directeur)

VERDICT : FONCTIONNE. Liste des notifications, panneau de la cloche, Mes notifications, accueil Paramètres, Tâches, Documents et son menu : largeur 390/390, aucun élément hors écran, aucune erreur console. Captures 7-tel-cloche, -cloche-panneau, -reglages-notif, -parametres, -taches, -documents, -documents-menu.

## Vu en passant (non bloquant)
- Alerte de sécurité dans la cloche : le texte affiche la chaîne brute « Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit... » et répète le titre (7-tel-cloche). Déjà relevé par une revue précédente.
- Fiche client rapide au téléphone : un pied de 5 boutons (Export RGPD, Anonymiser, Voir dossier documentaire, Nouveau devis, Fermer) occupe l'essentiel de la feuille, le tableau des devis est coupé (1-tel-2-client).
- Corbeille : la ligne restaurée reste affichée « Restauré » jusqu'au rechargement.
- rev_commercial : /taches/aujourdhui répond « Accès refusé (403) » (droit du rôle ; à confirmer que c'est voulu).

## Remise en état
Heures du technicien revenues à celles de la société ; pièces jointes d'essai mises à la corbeille ; adresse du client essai vidée ; tâche essai supprimée ; tâches 799 et 800 soldées ; responsable du chantier essai remis ; intervention d'essai 18 annulée puis supprimée (DELETE 204). Restent : des lignes de corbeille d'essai, des sessions et alertes « nouvelle connexion » créées par les connexions, la notification 299 reportée puis rouverte.

## Contre-rejeu 90cbbb4ba (02/01/2027, rev_directeur ; code-courant = code-90cbbb4ba ; 1280x850 et 390x844)
1. N1 (client 2644, « Éditer ») : CORRIGÉ aux deux tailles. Bouton corbeille `type="button"`. Marqueur saisi dans Adresse puis corbeille puis « Annuler » : aucune écriture (ni PUT/PATCH crm/clients ni DELETE), formulaire ouvert, saisie conservée à l'écran, pièce présente ; après rechargement adresse vide et date de modification inchangée. Suppression confirmée : seul DELETE records/attachments/169/ (PC) et 170/ (tel) 204, pièce partie, formulaire ouvert, toast « est dans la corbeille » ; fiche relue inchangée. Captures captures/c90-{pc,tel}-{a-corbeille,b-annuler,c-supprime,d-relu}.png.
2. GET ged/pieces/?model=facturation.facture&id=106, 105, 104 : CORRIGÉ, 200 `[]` trois fois.
3. PUT notifications/mes-heures/ {debut 12:00, fin 12:00} : CORRIGÉ, 409 {"detail":"Choisissez des heures entre 08:30 et 20:00, la fin après le début."}. Heures relues identiques (08:30-20:00, personnelles=false) : rien à restaurer. Appel direct depuis la session ; l'affichage du refus à l'écran (deux bulles, point 3 ci-dessus) n'a pas été rejoué.
État laissé : adresse et heures inchangées ; deux pièces d'essai essai-l5-crb-{pc,tel}.pdf restent dans la corbeille (30 jours).
