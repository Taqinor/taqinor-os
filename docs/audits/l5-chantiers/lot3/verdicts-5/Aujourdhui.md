# Tour 5 : « Aujourd'hui » (accueil du module Chantiers, 1440 x 900)

Pile chl5, le 24/12/2026 de 09:18 à 09:36. Code servi : 5ff2fc037 (marque de la pile et fichiers de l'écran identiques à la construction ; le serveur est déduit de son journal de construction).
Profils : demo_admin, rev_directeur, rev_responsable, rev_adminventes, rev_technicien, rev_commercial.
Captures : `lot3/preuve-5/Aujourdhui-*.png`. Maquette et réel l'un au-dessus de l'autre : `Aujourdhui-cote-a-cote.png`.
D'autres relecteurs déplaçaient des poses (Riad Fassi, Youssef Bennani) pendant la relecture : chaque comparaison est faite dans le même état.

## Verdict : PROCHE

La forme est celle de la maquette : cartes, panneaux, boutons et rail tombent au même endroit, sans écart de plus de 4 px mesuré.
12 des 17 points du tour 4 sont réglés, aucun n'a régressé.
Ce qui empêche FIDÈLE : « Demander l'acompte » ouvre toujours WhatsApp sans destinataire alors que la fiche a le numéro du client, et ce bouton occupe maintenant trois lignes rouges de la liste.

## Sort des points du tour 4 : 12 RÉGLÉ, 0 PARTIEL, 5 NON FAIT, 0 RÉGRESSION

| Point | Sort | Ce qui a été vu |
|---|---|---|
| AU4-1 Admin Ventes refusé | RÉGLÉ | L'accueil et le Planning s'ouvrent, avec les montants, rail complet (`av.png`). Reste un message de refus sur le Planning : AU5-1 |
| AU4-2 numéro du client | **NON FAIT** | Omar Tazi, Riad Fassi, Ferme Aït Lahcen ; admin, responsable et directeur : lien servi sans numéro. Le texte a changé (« numéro de contact de site »), pas le résultat. Sur la fiche du même chantier, « Appeler » et « WhatsApp » portent …613 (`dlg-OmarTazi-demo_admin.png`, `fiche-68.png`) |
| AU4-3 « pas encore facturées » | RÉGLÉ | « 15 étapes atteintes, pas encore payées », vrai qu'il y ait facture ou non. Non rejoué avec une facture émise |
| AU4-4 Coopérative Agdal | RÉGLÉ | Plus de ligne contradictoire ; carte et accueil disent la même mise en service (`ch-chantiers.png`) |
| AU4-5 carte rouge absente | RÉGLÉ | Omar Tazi, Riad Fassi et Ferme Aït Lahcen ont leur ligne « acompte non reçu », en rouge |
| AU4-6 « Voir le détail » sans effet | RÉGLÉ | Le détail remonte en haut de la liste (`argent-rev_directeur.png`) |
| AU4-7 suite de la liste cachée | RÉGLÉ | Ombre au bord bas, puis en haut quand on descend (`argent-referme.png`) |
| AU4-8 le compte des 13 | **NON FAIT** | « 13 dont 9 à l'heure et 1 en retard » : trois chantiers non dits. Attend Reda |
| AU4-9 ordre d'urgence | RÉGLÉ | Tous les rouges avant les ambres |
| AU4-10 « Prêts à poser : 0 » | **NON FAIT** | Le Planning dit au même moment « Villa Idrissi, Prête : matériel, acompte et dossier 82-21 en règle » (`planning.png`). Attend Reda |
| AU4-11 « déc.. » | RÉGLÉ | Un seul point. (Il en reste un dans le fil de la fiche : voir « Hors de cet écran ») |
| AU4-12 « Fixer la réception » | RÉGLÉ | Libellé de la maquette |
| AU4-13 bouton trop large | RÉGLÉ | « Confirmer la pose », lignes de 73 ou 83 px |
| AU4-14 « Tout est à jour » | RÉGLÉ | x = 1093 sur l'accueil et sur Chantiers |
| AU4-15 pied de liste | RÉGLÉ | Phrase complète |
| AU4-16 « Commander les manques » muet | **NON FAIT** | 4,7 s puis 5,7 s avant le dialogue ; bouton inchangé à chaque relevé (toutes les 280 ms) : ni texte, ni grisé, ni attente (`commander-attente.png`) |
| AU4-17 sortie de la réception | **NON FAIT** | Ouverte depuis l'accueil : Échap ne fait rien, la flèche mène à la fiche. Seul le retour du navigateur ramène à l'accueil (`reception.png`) |

## Ce qui sépare de FIDÈLE, liste exacte

### Majeur
1. **AU4-2.** « Demander l'acompte » sans destinataire. **Fermable par le code** (serveur : le lien ne regarde que le contact de site, la fiche connaît aussi le numéro du client).
   Gestes : ligne Omar Tazi, « Demander l'acompte ». Attendu : WhatsApp ouvert sur le client. Obtenu : « Ce chantier n'a pas de numéro de contact de site : WhatsApp s'ouvre sans destinataire, choisissez le client », avec un montant (33 120 DH) à envoyer à une personne cherchée à la main.

### Moyens
2. **AU4-8.** Trois chantiers sans explication sur la carte noire. **Demande une décision de Reda** : le mot pour ces chantiers.
3. **AU4-10.** « 0 prêt » ici, « Prête » au Planning. **Demande une décision de Reda** : un chantier complet mais sans date est-il prêt ? La maquette dit oui (« 1 chantier. Villa Idrissi : matériel complet, acompte reçu, date à fixer »).
4. **AU4-16.** Aucun signe pendant l'attente de « Commander les manques ». **Fermable par le code.**
5. **AU4-17.** Sortie de la réception qui ne revient pas à l'accueil. **Fermable par le code.**
6. **AU5-1 (nouveau).** Admin Ventes, « Ouvrir le planning » depuis l'accueil : un message « Accès réservé aux rôles du module. » s'affiche sur une page qui s'ouvre pourtant entièrement. **Fermable par le code.**
   Vu deux fois (09:32 et 09:35 ; `av-planning.png`). Cause visible : la liste des équipes est refusée (403) à ce profil. On croit que le Planning est interdit.

### Forme
7. **AU5-2 (nouveau).** Admin Ventes : la ligne « Youssef Bennani, Pose du 28 déc. : le client n'a pas encore confirmé » n'a aucun bouton ; c'est la seule de la liste. **Fermable par le code** (« Ouvrir la fiche », comme les autres). Vu trois fois ; le titre reste un lien.
8. **AU5-3 (nouveau).** Riad Fassi occupe trois lignes sur dix, et « 2 articles manquent » y est dit deux fois de suite, une fois avec « Commander les manques », une fois avec « Demander l'acompte ». **Fermable par le code.** La maquette dit tout en une ligne (« 2 articles manquent, et l'Équipe Hamza est déjà prise lundi »). Preuve : `reel-rev_directeur.png`.
9. **AU5-4 (nouveau).** « Sur le terrain » : avec cinq cartes et « 8 points à faire », la dernière (Équipe Karim) est coupée en bas, 535 px de contenu dans 524 px. **Fermable par le code.** Preuve : `reel-rev_responsable.png`.

« Nouveau chantier » absent : gardé par décision (D-CHL5-12), non compté. Les écarts dus aux données de la pile ne sont pas comptés.

## Tâche ACHT1402 : NON TENUE À L'ÉCRAN

Les écarts de forme qu'elle nomme sont levés : titre du dialogue décollé (21 px), vrais boutons « Fixer la réception » et « Replanifier », frise sur une ligne, « Voir le planning », libellés courts, plus de « déc.. ».
Mais elle demande « PROCHE sans écart nommé, ou FIDÈLE » : AU4-2 reste, et le compte des 13 n'est ni levé ni « gardé » avec une raison écrite.
« Donner des nouvelles » n'a pas été vu : aucun chantier de la pile n'est dans ce cas.

## Contre-vérifications demandées

| Point | Résultat |
|---|---|
| La page s'ouvre pour l'Admin Ventes | OUI, avec AU5-1 et AU5-2 |
| WhatsApp seulement pour un client contactable, motif sinon | NON VÉRIFIÉ sur un vrai cas : aucun client opposé dans la pile. Avec un refus simulé dans mon navigateur, le dialogue ne s'ouvre pas et le motif s'affiche (`refus-simule.png`) |
| « Aucun numéro de contact » | N'apparaît plus ici ; remplacé par « pas de numéro de contact de site ». Le défaut de fond reste (AU4-2) |
| Aucun message envoyé | « Ouvrir WhatsApp » jamais cliqué, adresse WhatsApp bloquée |

## Ce qui est bon et ne doit pas être cassé

- Total de l'argent = somme des 15 lignes = 1 331 920 DH, pour admin, directeur, responsable et Admin Ventes.
- Technicien : aucun montant à l'écran ni dans les réponses du serveur ; ses titres de ligne ouvrent bien la fiche.
- Deux conflits ici, deux au Planning ; une ligne par conflit ; rouges avant ambres.
- Échap, flèche et retour du navigateur depuis une fiche ramènent à l'accueil.
- « Replanifier » s'ouvre avec la date déjà remplie ; « Commander » montre les articles et ne crée que des brouillons après validation.
- Responsable : « Voir les manques » mène au Matériel et le retour ramène à l'accueil.
- Recherche : Ctrl K, trouve un chantier, propose l'ERP entier.
- Aucune erreur de console sur l'accueil, tous profils.

## À vérifier (non prouvé)

- « En route · arrivée vers 09:00 » encore affiché après 09:30, sans dire que l'heure est passée : peut venir des données de départ.
- Fiche ouverte depuis l'accueil : « Prochaine action : Commander le matériel » lu un instant avant « Demander l'acompte » (Omar Tazi, un seul relevé, pas de capture).

## Hors de cet écran, à transmettre

- Fil de la fiche Riad Fassi : « Le client propose le 26 déc. au lieu du 25 déc.. » (deux points ; `tech-ficheRiadFassi.png`).
- Admin Ventes sur une fiche : la confirmation de date est refusée par le serveur (403), sans effet visible.

## Non essayé

Client opposé réel ; facture émise (AU4-3) ; envoi WhatsApp ; création des bons ; enregistrement d'une nouvelle date ; « client sans nouvelle » ; bandeau météo ; liste vide : aucun cas dans la pile, ou geste interdit ou à trop d'effet pour les autres relecteurs.
Commercial : l'accueil lui répond « Accès refusé (403) », mais son rail ne le lui propose pas ; non compté.

## Ce que j'ai changé dans la base

Rien volontairement : connexions et fermeture du message d'accueil (« Plus tard ») seulement. Ni commande, ni date, ni message, ni signature. Aucun fichier du produit modifié.
