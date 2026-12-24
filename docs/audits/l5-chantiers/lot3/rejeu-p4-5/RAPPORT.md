# Rejeu P4 (droits), tour 5 — cinq profils, dix écrans

Version servie : `5ff2fc0376`. Écran http://127.0.0.1:5261, serveur http://127.0.0.1:8051. Jour simulé : jeudi 24/12/2026. Captures dans ce dossier.

## Verdict

- Les refus du serveur tiennent pour les cinq profils ; aucun « [object Object] », aucun JSON brut, aucune page blanche.
- **La règle « le Technicien ne voit aucun montant » n'est pas tenue** : un montant écrit dans une réserve lui est montré partout, sauf dans l'acte PDF.
- Le Directeur saute et recule avec motif, mais l'écran ne lui offre nulle part la suppression d'une intervention.

## Sort des points du rejeu précédent

| Point | Sort | Preuve |
|---|---|---|
| P43-01 Directeur, recul de deux étapes | RÉGLÉ | Chantier 80, En cours vers Matériel commandé : « Passer outre en tant que directeur ? », bouton inactif sans motif, recul fait, motif au fil. `directeur_recul-deux_3-motif.png`, `_4-resultat.png`, `directeur_fil-apres-recul.png` |
| P43-02 Technicien et équipes | RÉGLÉ | POST, PATCH, PUT et DELETE sur `equipes/` : 403 « Seul le bureau crée, modifie ou supprime une équipe de pose. » |
| P43-03 Admin Ventes, « Indisponibilité » | RÉGLÉ | Bouton absent, plus de « [object Object] ». `adminventes_planning-isole.png`. Un autre refus subsiste à l'ouverture du même écran : P45-02 |
| P43-04 date de pose de l'acte de livraison (73) | RÉGLÉ | « Pose commencée le 23 décembre 2026 », lu dans les PDF servis au Directeur, à l'Admin Ventes et au Technicien. Une autre phrase du même acte la contredit : P45-04 |
| P43-05 `prix_achat`, `marge_pct` (constat) | INCHANGÉ | La fiche du Directeur charge toujours `stock/produits/` avec les deux champs remplis (20 lignes). Rien à l'écran ; aucun autre profil ne les reçoit |

Aussi revu : P43-07 (mineur) est toujours là, « Installation et mise en service, 1 » figure sous « Le matériel livré ».

## Constats nouveaux

**P45-01, majeur. Le Technicien lit un montant écrit dans une réserve.** Gestes : Responsable, Réception du chantier 73, réserve « Onduleur rayé, retenue de 900 DH », Ajouter ; puis connexion du Technicien. Il lit « 900 DH » dans la Réception, dans le fil de la fiche et dans « Documents & historique ». Quatre réponses le lui servent : `reception/`, `reserves/`, `historique/`, `fil/`. Une fois la réserve retirée, le chiffre reste dans le fil et l'historique. Seul le procès-verbal est propre : « Mention portant un montant : non reproduite dans cette version. » Attendu : la même protection sur l'écran et dans les réponses. Prouvé deux fois. `technicien_reserve-montant_reception.png`, `technicien_reserve-montant_fiche.png`, `technicien_reserve-montant_historique.png`.

**P45-02, moyen. L'Admin Ventes reçoit un refus à chaque ouverture du Planning.** Sans aucun geste, « Accès réservé aux rôles du module. » s'affiche en bas à droite, puis l'écran marche normalement. Cause vue : `GET installations/equipes/?actif=true` rend 403. La phrase ne dit ni ce qui est refusé ni quoi faire. Deux ouvertures isolées sur deux. `adminventes_planning-toast-1.png`, `adminventes_planning-toast-2.png`. Attendu : pas d'appel sans le droit, donc pas de message.

**P45-03, moyen. Le Directeur ne trouve nulle part « Supprimer » une intervention.** Cherché dans l'onglet Interventions des chantiers 73 et 72, sur l'écran Interventions et dans le panneau ouvert. Il n'a que « Éditer » et « Annuler l'intervention ». `directeur_terminee_1-ligne.png`, `directeur_ecran-interventions.png`, `directeur_ecran-intervention-ouverte.png`. Attendu : le geste offert, avec confirmation.

**P45-04, moyen. L'acte de livraison se contredit (document client).** Chantier 73 : page 1 « Pose commencée le 23 décembre 2026 » ; article 4 « La pose est programmée dès l'encaissement de cette somme ». Lu dans le PDF servi au Directeur ; la version sans montant n'a pas cette phrase. Attendu : pas de condition d'encaissement avant une pose déjà commencée.

**P45-05, moyen. Annuler une intervention sans savoir laquelle.** L'onglet Interventions n'a pas de colonne d'état : une pose annulée a la même ligne qu'une pose active (deux « Pose 26/12/2026 » identiques, la seule différence est un bouton en moins). La confirmation dit seulement « Pose — elle quittera le planning », sans date, ni équipe, ni « déjà terminée ». `directeur_terminee_1-ligne.png`, `directeur_terminee_2-confirmation.png`. Attendu : l'état sur la ligne, la date et l'état dans la confirmation.

**P45-06, mineur. Photo cassée pour l'Admin Ventes.** Fiche du chantier 75, ligne « 1 photo ajoutée » : vignette cassée (404). Le Directeur et le Responsable voient la photo. `adminventes_fiche75-photo.png`, `directeur_fiche75-photo.png`.

**P45-07, mineur. Bouton principal sans issue.** Admin Ventes, chantier 71 : « Fixer la date de pose », bouton « Ouvrir le planning » ; le Planning ne lui laisse rien placer et ne le dit pas. Technicien, Aujourd'hui : « Ouvrir le planning » pour un conflit que seul le bureau peut régler. `adminventes_planning-a-placer.png`, `adminventes_planning-isole.png`, `technicien_aujourdhui.png`. Attendu : dire qui s'en charge.

## Table profil × écran

Captures : `<profil>_<écran>.png`. Les réponses JSON de chaque page ont été relues (montants, coûts, erreurs).

| Écran | Directeur | Responsable | Technicien | Commercial | Admin Ventes |
|---|---|---|---|---|---|
| Aujourd'hui | PASS | PASS | FAIL mineur P45-07 | PASS (refus clair) | PASS |
| Chantiers | PASS saut et recul avec motif | PASS saut refusé, motif dit | PASS sans montant ni glisser | PASS aucun chantier à lui | PASS lecture, sans glisser |
| Planning | PASS | PASS | PASS lecture | PASS (refus clair) | FAIL P45-02 |
| Matériel | PASS | PASS | PASS réduit au chargement | PASS réduit au chargement | PASS, commande réservée et dite |
| Fiche | FAIL P45-03, P45-04, P45-05 | PASS | FAIL P45-01 | PASS « pas dans vos chantiers » | FAIL P45-06, P45-07 |
| Réception | PASS | PASS | FAIL P45-01 | PASS (refus clair) | PASS |
| Ma journée | PASS vide, dit | PASS vide, dit | PASS | PASS (refus clair) | PASS (refus clair) |
| Sur le toit | PASS (note) | PASS (note) | PASS | PASS (refus clair) | PASS (refus clair) |
| Fin de journée | PASS (note) | PASS (note) | PASS | PASS (refus clair) | PASS (refus clair) |
| Ce que voit le client | PASS | PASS | PASS | non essayé | PASS |

Note : pour le Directeur et le Responsable, « Sur le toit » et « Fin de journée » de l'intervention 4 répondent « Cette intervention n'est pas dans votre journée. », avec un lien vers Ma journée. L'écran lui-même n'a donc pas été vu avec ces deux profils.

Compte : 43 PASS, 6 FAIL, 1 non essayé.

## Montants et coûts

| Profil | À l'écran | Servi |
|---|---|---|
| Directeur | Ventes, et « Coût prévu … (vous seul le voyez) » | `prix_achat`, `marge_pct` (P43-05) |
| Responsable, Admin Ventes | Montants de vente, aucun coût ni marge | `cout/` et contrôle budgétaire : 403 |
| Technicien | Aucun montant, sauf texte libre (P45-01) | Aucun champ de montant ; actes 16 et 20 : 403 « Ce document porte des montants : il n'est pas visible avec votre profil. » ; actes 17, 18, 19 sans montant |
| Commercial | Aucun montant | `prix_vente` du catalogue seulement |
| Client (page publique et aperçu) | Aucun montant | Aucun champ de montant. `public_suivi-client.png` |

## Le Directeur

- Saut avant et recul de deux étapes, motif obligatoire : PASS.
- Annuler une intervention terminée (73, pose du 23/12) : offert ; arrêté à la confirmation, bouton inactif sans motif ; intervention 3 relue « terminée », non annulée. PASS (réserve P45-05).
- Supprimer une intervention signée : geste absent, FAIL P45-03. Aucune intervention signée n'existe dans ces données.

## À ne pas casser

Le masquage du procès-verbal sans montant ; les 403 du serveur au Technicien, qui disent à qui demander ; le passe-outre avec motif écrit au fil ; « vous seul le voyez » ; les refus par page avec retour à l'accueil.

## À vérifier (non prouvé)

- Après la confirmation d'annulation d'une intervention terminée : le code servi prévoit un refus puis « Passer outre » ; non joué à l'écran.
- Une note libre du fil portant un montant suit sans doute P45-01 ; seule la réserve a été essayée.
- Chantier 75 : l'en-tête dit « pose le mercredi 16 décembre », le fil « Date de pose réelle : jeudi 24 décembre ». Peut venir des données de départ.
- 403 génériques du serveur à l'Admin Ventes (« Vous n'avez pas la permission d'effectuer cette action. ») : ne disent pas quoi faire, mais obtenus par appel direct, pas par un bouton.

## Non essayé

Commercial sur un chantier à lui (il n'en a aucun) ; émission, signature, envoi externe, suppression (interdits) ; autres largeurs d'écran pour les pages de bureau.

## Laissé changé dans la base

- **Mon erreur** : en visant la pose terminée du chantier 73, mon script a cliqué la mauvaise ligne et a réellement annulé l'intervention 6 (pose Atlas du 26/12, Équipe Hamza, « Prête »), motif « Essai rejeu P4-5, sans suite ». Il n'existe pas de geste inverse. J'ai recréé la même pose : **intervention 19**, mais « À préparer » et non « Prête » (le serveur exige d'abord « Tout est chargé »). La fiche dit de nouveau 23 au 26/12, jour 2 sur 4. Restent l'intervention 6 annulée et deux lignes au fil. Les captures `directeur_annuler-terminee_1` à `3` montrent cette mauvaise ligne : ne pas s'en servir comme preuve.
- Chantier 73 : réserves 7 et 8 ajoutées puis retirées ; quatre lignes au fil.
- Chantier 80 : avancé puis reculé, revenu à « Matériel commandé » ; lignes de passage et de passe-outre au fil.
