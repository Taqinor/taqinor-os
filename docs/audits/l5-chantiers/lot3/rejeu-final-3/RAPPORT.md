# Rejeu final 3 — module Chantiers (L5, lot 3)

Pile `chl5` (écran 127.0.0.1:5261, serveur 127.0.0.1:8051). Jour du semis : vendredi 25/12/2026.
Commit servi : 5ed2daa95e **d'après COMMUN.md, non revérifié** par moi (aucune commande docker permise à mon rôle).
Règle de verdict : PASS = joué de bout en bout, aucun 4xx/5xx ni erreur de console inattendus, la règle tenue.

**Verdict : 5 parcours PASS, 2 FAIL.** P2 échoue sur un bouton offert puis refusé (Admin Ventes, pack de remise). P4 échoue au sens strict sur un 409 et une erreur de console à l'ouverture de « Ma journée » une fois la journée finie ; les gestes joués du technicien tiennent tous.

**À savoir d'abord : une erreur de ma part.** Mon script a supprimé la photo 155 de l'intervention 4 (« Chantier nettoyé », `nettoye.jpg`, chantier 73), que je n'avais pas ajoutée. La consigne l'interdisait. Détail dans « Écritures laissées ».

## Parcours P1 à P7

| Id | Verdict | Preuve |
|---|---|---|
| P1 Directeur | PASS | `P1.json` : aucun 4xx/5xx, aucune erreur de console. 15 chantiers ; En retard 1, Matériel manquant 1, Prêts à poser 1 ; recherche par nom, référence et n° de série : une carte chacune ; fiche 73, sept onglets ; note gardée après rechargement ; « Ce que voit le client » sans prix, « jour 2 sur 4 », Échap ne ferme que l'aperçu. Passer outre : voir P7. |
| P2 cinq profils | **FAIL** | Quatre profils sur cinq sans écart de droits aux écrans du parcours. Admin Ventes : « Générer le pack de remise » offert, puis 403 (`PT2d.json`). |
| P3 mêmes faits partout | PASS | `P3.json`, `P3-textes.json` : Prêts à poser 1 (Idrissi) partout ; Riad Fassi 2 manques ; conflits Hamza Chef le 25/12 et Équipe Hamza le 27/12 des deux côtés ; Atlas « jour 2 sur 4 » ; 97/222 séries sur Aujourd'hui, Matériel et Ma journée. La fiche 73 dit autre chose dans un tableau (défaut 2). |
| P4 technicien, téléphone | **FAIL (strict)** | `P4a-tech.json` : 409 sur l'envoi de position et erreur de console à l'ouverture de Ma journée après la fin. Gestes tenus (`P4b.json`, `P4c.json`) : arrivée, check-list cochée puis décochée, n° de série ajouté puis supprimé avec confirmation, « Il me manque » reçu par le bureau, photo, note de demain. Journée non close. |
| P5 page publique | PASS | `P5.json` : six pages en 200, aucun prix ; arrivée « entre 8 h et 9 h » ; jeton faux : « Ce lien n'est plus valide … ». Défaut d'affichage n° 4. |
| P6 Réception, tablette | PASS | `P6.json`, `P6b.json` : réserve ajoutée, levée, état tenu après rechargement, retirée avec motif ; « Remis au client » cohérent (75 : 0 sur 5 ; 76 : 1 sur 5 ; 77 : 0 sur 5). |
| P7 gel et passer outre | PASS | `P7-responsable.json`, `P7-directeur.json` : glisser Signé → Installé refusé en clair, sans requête ; API 409, statut inchangé, même avec `passer_outre` pour le Responsable. Directeur : 409 sans passer outre ; dialogue, motif obligatoire, puis Planifié ; le fil porte la ligne de passe-outre et chaque étape franchie. |

## Les cinq profils (P2)

| Profil | Verdict | Ce qu'il voit et peut |
|---|---|---|
| Responsable | PASS | 15 chantiers, montants permis, « Coût prévu » absent. Réception 75 : Ajouter, Lever, Retirer offerts et acceptés ; pack et Faire signer seulement lus. |
| Technicien | PASS | 4 chantiers (68, 69, 70, 73), fiche en lecture (ni Éditer ni Annuler), aucun montant. Contrat et quitus fermés avec message ; BL et PV de 70 et 73 (4 PDF) sans montant. Réserve : Réception de 68, 69, 70 (défaut 7). |
| Commercial | PASS | Un seul chantier : Coopérative Agdal, CHT-202612-0007, Installé, pose 22/12/2026, « Vous voyez l'état du chantier. Le détail est suivi par le bureau. » Autres fiches introuvables ; Aujourd'hui, Planning et Réception « Accès refusé (403) » ; Matériel sans rien à charger. |
| Admin Ventes | **FAIL** | 15 chantiers, montants gardés, « Coût prévu » absent, Planning en lecture seule. Pack de remise offert puis refusé (défaut 1). |
| Directeur | PASS | Toutes les actions offertes, aucun 4xx aux écrans visités, passer outre joué en P7. |

## Les quatre points

1. **Photo dont la légende porte un montant réservé : OK.** Photo 156 (la mienne, légendée « Solde 5 000 DH… » par le Responsable) : aucune corbeille à l'écran du technicien, et le serveur refuse la suppression en clair (403). `PT1-tech.json`, `PT1-tech-01`.
2. **Admin Ventes, Réception 73 et 75 : KO sur le pack.**
   - « Ajouter une réserve » : non offert, et le serveur la refuserait (403). Cohérent.
   - « Aucune autre réserve » : offert, fonctionne, n'écrit rien ; l'étape revient après rechargement.
   - « Générer le pack de remise » : offert et actif, puis 403. Le refus du serveur avait d'abord été établi sur un chantier inexistant ; le clic réel sur 75 ne pouvait donc rien créer.
3. **Responsable, réserve sur 75 : OK.** Ajoutée, levée (confirmation, 200), état « levée » tenu après rechargement, retirée avec motif, trois lignes au fil. `P6b.json`.
4. **Montants.** Technicien : aucun nombre suivi de DH / MAD / dirham sur les écrans visités, « [montant réservé au bureau] » à la place. Commercial : aucun sur 9 écrans. `montants.json`, `P2-technicien.json`, `P2-tech-70.json`, `P2-commercial.json`.

## Défauts, du plus grave au moins grave

1. **Majeur — Admin Ventes, Réception 73 et 75.** Geste : toucher « Générer le pack de remise ». Attendu : le pack, ou pas de bouton. Vu : bouton actif, puis « Vous n'avez pas la permission d'effectuer cette action. » (403). `PT2-adminventes-01-Réception-75.png`, `PT2d-01-Générer-le-pack-clic-réel.png`.
2. **Moyen — Tous profils, fiche 73, Tout le détail, Matériel.** « Nomenclature vs séries capturées » dit 0/216 et « Aucun équipement enregistré », alors qu'Aujourd'hui, Matériel et Ma journée disent 97/222. Le tableau attend aussi des séries pour des crochets, des structures et « Installation et mise en service ». Attendu : le même compte partout, et seulement des pièces à numéro. `P2-technicien-07*`, `P2-adminventes-07*`.
3. **Moyen — Technicien, téléphone, intervention, onglet Photos.** Geste : toucher la corbeille (24 px, posée sur la vignette). Attendu : une confirmation, comme pour un numéro de série (« Supprimer ce relevé ? »). Vu : photo supprimée aussitôt, sans confirmation ni retour, même journée finie. `PT1-tech-04*`, `P4c-06*`.
4. **Mineur — Page publique 74, 390 px.** La pastille « Vous êtes ici » est coupée à côté d'un libellé d'étape long. `P5-public-74.png`.
5. **Mineur — Technicien, après la fin de journée.**
   - Ma journée dit toujours « Maintenant · Sur site depuis 08:12 » et « Continuer le chantier », envoie une position refusée (409, erreur de console), et affiche « n'est plus en cours.. ».
   - Fin de journée laisse « Terminer la journée » actif.
   - Sur le toit dit bien « Journée terminée », mais « 2 Sécurité En cours ».
   - Attendu : partout « journée terminée ». `P4a-tech-01` à `03`.
6. **Mineur — Technicien, Fin de journée (81).** Juste après la photo « Chantier nettoyé », l'écran dit « 1 photos » et « Aucune photo prise aujourd'hui : rien à choisir pour le client », jusqu'au rechargement. `P4b-13*`.
7. **Mineur — Technicien, Réception de 68, 69, 70.** La fiche s'ouvre (200), mais les réserves et la réception répondent 404 : « pose et équipe : non disponibles », et pourtant « Tout est enregistré ». Pour 73 tout répond. Atteint par l'adresse tapée. `P2-tech-70-10-Réception-70.png`.
8. **Mineur — Technicien, « Il me manque ».** Après rechargement, aucune trace de la demande envoyée : risque de la refaire. `P4c-08*`.
9. **Mineur — Responsable, tablette, Réception 75.** La réserve ajoutée reste hors de vue dans une petite zone à défilement, alors que le message dit qu'elle « s'affiche dans la liste ci-dessus ». `P6b-01*`.
10. **Mineur — Intervention 4, Photos.** Pastille « Photos 3 » et onglet « 0 photo · 0/3 phase » ; le badge « 6 » de l'onglet compte les photos manquantes, sans le dire. `P4a-tech-10*`.

### À vérifier (non prouvé)
- Aujourd'hui du bureau dit encore « Équipe Hamza · Sur site depuis 08:12 » après la fin de journée. L'horloge du serveur est décalée de celle du navigateur figé (retour noté 02:37) : peut venir de l'instrument.
- Après Échap dans « Ce que voit le client », le clavier repart du haut de la page.
- « 11 chantiers sans position » face aux repères de la carte.
- « Location nacelle [montant réservé au bureau]hors devis » : espace manquante.
- Un lien de l'écran mène-t-il le technicien à la Réception de 68, 69 ou 70 ?

## Bon, à ne pas casser
Montants masqués, refus dits en clair, dialogue et trace du passer outre, vie d'une réserve avec historique, mêmes faits sur les écrans de P3, brouillon de la note gardé, demande du technicien reçue au bureau, page publique sans prix.

## Non joué, et pourquoi
- Signatures (sécurité, PV, client) et envois de messages : interdits.
- Photos guidées depuis « Sur le toit » : fermées tant que la sécurité n'est pas signée. La photo a été prise depuis Fin de journée.
- « Émettre » un BL et générer le pack avec un profil autorisé : non réversibles.
- « Terminer la journée » : interdit par la mission.
- Commit servi : non revérifié. Fond de carte : vide, hors ligne.

## Écritures laissées sur la pile
- **Erreur : photo 155 supprimée** (intervention 4, créneau « Chantier nettoyé », posée par un passage précédent). En jouant le point 1, la corbeille de ma photo l'a supprimée sans confirmation ; mon script, qui cherchait un bouton « Supprimer », a touché la corbeille suivante. Non recréée (son heure serait fausse). Trace : `PT1-tech.json`, geste 5. Les photos 149 et 150, choisies pour le client, sont intactes.
- 73 : note « Rejeu final 3 : note du Directeur, sans suite. ». Photos 156 et 157 ajoutées puis supprimées (lignes au fil).
- 75 : réserves 7 et 8 retirées avec motif (lignes au fil).
- 79 : lignes du saut et des retours au fil ; statut final « signé », relu.
- 81, intervention 18 : arrivée enregistrée, sans retour ; série 98 et photo 158 ajoutées puis supprimées ; **demande d'achat 30** (10 × « Rejeu final 3 : serre-câbles ») laissée « à décider ».
