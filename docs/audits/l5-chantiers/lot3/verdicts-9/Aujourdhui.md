# Tour 9 : « Aujourd'hui » (accueil du module Chantiers, 1440 x 900)

Instrument local, base neuve semée au jeudi 24/12/2026, séance de 16:01 à 16:16. Tête servie : a564847dcd.
Profils : rev_directeur, rev_responsable, rev_adminventes, rev_technicien, rev_technicien2, rev_commercial.
Captures : `lot3/preuve-9/Aujourdhui-*.png`. Maquette au-dessus, réel dessous : `Aujourdhui-cote-a-cote.png`.
Verdict repris : `verdicts-7/Aujourdhui.md` (il n'existe pas de verdict du tour 8 pour cet écran).
D'autres relecteurs agissaient en même temps : photos de l'Équipe Hamza de 6 à 7, « 8 points à faire » apparu sous Hamza Chef.

## Verdict : PROCHE

Pour le bureau (Directeur, Responsable, Admin Ventes), il ne reste que des détails mineurs. Aucun majeur.
Un seul point moyen empêche FIDÈLE : chez le Technicien, une date est masquée comme si c'était un montant. Il se ferme par le code.

## Sort des neuf points du tour 7 : 8 RÉGLÉ, 1 non vérifié sur données réelles

| Point | Sort | Ce qui a été vu |
|---|---|---|
| 1. AU6-1 Bennani sans ligne | RÉGLÉ | « Pose du 28 déc. : le client n'a pas encore confirmé. », « Confirmer la pose » ouvre la fiche 69, dont la prochaine action est « Confirmer la pose avec Youssef Bennani ». Admin Ventes : « Ouvrir la fiche ». Carte : 15 = 11 à l'heure + 3 à régler + 1 en retard, et les 3 « à régler » ont leur ligne |
| 2. AU6-2 programme du technicien | RÉGLÉ | 4 chantiers ; Omar Tazi et Usine Atlas aujourd'hui, puis du vendredi 25 au mardi 29, comme son Planning |
| 3. AU4-10 « prêt » | RÉGLÉ | Accueil « Villa Idrissi : prêt, dossier réseau à renseigner » ; Planning « Prête : matériel et acompte en règle », « Dossier réseau à renseigner » |
| 4. AU5-1 Admin Ventes au Planning | RÉGLÉ | Trois ouvertures de 7 s, aucun « Accès réservé », aucune lecture refusée |
| 5. AU7-1 équipe rentrée | **Non vérifié sur données réelles** | Aucune équipe rentrée dans la base, et en faire rentrer une ne se défait pas. Simulé dans mon seul navigateur (réponse modifiée, rien d'écrit) : carte « Karim : sans chantier · Youssef : rentrée » et panneau « Rentrée à 15:40 », sans contradiction (`simule-rentre.png`) |
| 6. AU6-3 client opposé (81) | RÉGLÉ | « Vérification… » inactif dès l'ouverture, puis « Demander l'acompte » inactif avec « Contact refusé : la personne a demandé à ne plus être contactée ». Jamais actif. Reste la ligne qui grandit (mineur 2) |
| 7. AU7-2 boutons qui changent de nom | RÉGLÉ | Ils attendent en « Vérification… », puis prennent leur seul nom final (1,1 à 3,5 s) |
| 8. AU7-3 heure passée | RÉGLÉ | « En route depuis 08:40, attendue à 09:00, pas d'arrivée notée » |
| 9. Pieds de cartes | RÉGLÉ | Deux lignes au plus |

Aucune régression vue parmi les points déjà réglés que j'ai rejoués (réception ouverte puis retour à l'accueil compris).

## Ce qui sépare de FIDÈLE, liste exacte

### Majeur
Aucun.

### Moyen
1. **AU9-1 (nouveau, hors régression). Technicien : une date est masquée comme un montant.** **Fermable par le code.**
   Gestes : ouvrir l'accueil avec rev_technicien, ligne Youssef Bennani. Lu : « Pose du [montant réservé au bureau] déc. : le client n'a pas encore confirmé. » Vu à 16:02 et 16:15 (`reel-rev_technicien.png`, `reel-fin-rev_technicien.png`) et sur la fiche 69 (`fiche69-rev_technicien.png`).
   Attendu : « Pose du 28 déc. », comme au bureau. La règle du 24/12 ne remplace que l'expression d'un montant. Le technicien perd ici le jour de sa pose, et lit qu'un montant lui est caché alors qu'il n'y en a pas.

### Mineurs, tous fermables par le code
1. **Admin Ventes, « Donner des nouvelles »** (Maison Sans Nouvelle) mène à la fiche 82, dont la prochaine action est « Demander l'acompte », « Ouvrir la vente » : rien n'y propose de donner des nouvelles, sinon le bouton WhatsApp général (`fiche82-rev_adminventes.png`). Attendu : « Ouvrir la fiche ».
2. **Villa Opposée** : la ligne passe de 65 à 120 px quand le motif arrive, et pousse les suivantes.
3. **Hamza Chef et Solo Poseur**, des personnes : « Pas encore partie » au féminin.
4. « Omar Tazi — Casablanca · pose, jour 1 sur 1 » : un « 1 » seul sur sa ligne. « Jour 1 sur 1 » n'apprend rien, « pose » suffit.
5. Équipe Youssef : l'état « En route depuis… » tient sur trois lignes étroites.
6. Dialogue de l'Hôtel Al Kasbah : « Date de pose » devient « Reprise de la pose » et des lignes s'ajoutent après l'ouverture.

## Tâche ACHT1402 : tenue pour le bureau, pas encore pour le technicien

Les écarts qu'elle nomme sont fermés, les blocs sont à leur place et aucun n'est déplacé sur le côte à côte.
Prise au mot (« PROCHE sans écart nommé »), elle attend le point moyen AU9-1.

## Contre-vérifications demandées

**« Prêts à poser », accueil / Tous les chantiers : TENU.**

| Profil | Accueil | Tous les chantiers |
|---|---|---|
| Directeur | 1 | 1 |
| Responsable | 1 | 1 |
| Admin Ventes | 1 | 1 |
| Technicien, Technicien 2 | 0 | 0 |

Pour le bureau, c'est Villa Idrissi des deux côtés.

**Dossier 82-21 « non concerné », jamais dit en manque : NON VÉRIFIÉ sur cet écran.**
Aucun des 15 chantiers ne porte cette réponse. La donner serait une écriture, et l'écran ne permet pas de revenir à « sans réponse » : je ne l'ai pas faite.
Vu seulement : fiches 69 et 71, « Tout le détail », champ Régime « Non concerné » (suggéré : Déclaration) et Statut du dossier « À renseigner » (lu dans le texte de la page, hors du cadre des captures `reseau-*`). L'accueil dit « dossier réseau à renseigner », ce qui suit le Statut. Mais quelqu'un qui lit « Non concerné » au Régime peut croire que la page se trompe : à signaler à l'écran Fiche.

**Reste de la mission**
- La page s'ouvre pour l'Admin Ventes. Aucune erreur à l'ouverture.
- WhatsApp : chantiers 68, 70, 80 et 82, le lien porte un destinataire. Lien lu, jamais ouvert, rien d'envoyé.
- 18 étapes, somme 1 384 420 DH, égale à la carte, pour les trois profils du bureau.
- Maison Sans Nouvelle : « sans nouvelle depuis 9 jours ».

## À vérifier (non compté)
- « Commander les manques » : première ouverture en 20,5 s, avec « Le serveur met plus de temps que prévu à répondre » et sans le détail des articles. Deux reprises en 2,4 et 3,4 s avec les deux articles (`dlg-Manques-2-rev_directeur.png`). L'instrument était partagé.
- « Aucun numéro de contact » : aucun client sans numéro dans la base.
- Écran Réception, chantier 75 : « pose le jeudi 24 déc. » alors que l'accueil dit « Installé depuis 8 jours ».
- Tous les chantiers : la phrase de la carte est coupée, « dossier réseau à… ».

Non comptés (décisions connues) : « Nouveau chantier » absent (D-CHL5-12), « Livraison du matériel » due dès « Matériel commandé » (D-CHL5-23), « payées » au lieu de « facturées », Commercial « Accès refusé ».

## À ne pas casser
Somme des étapes égale à la carte ; compte de la carte noire et une ligne pour chaque « à régler » ; même « prêt » partout ; aucun montant chez le technicien ; rouges avant ambres ; « Commander les manques » ne crée que des brouillons ; dialogues qui disent que rien ne part sans vous ; client opposé bloqué dès l'ouverture, motif écrit ; page sans défilement.

## Non essayé
Équipe réellement rentrée, réponse 82-21 « non concerné », client sans numéro, bandeau pluie (pas de météo), validation d'un dialogue (il écrit ou envoie).

## Laissé dans la base
Aucune donnée de chantier, de client ou de vente. Seulement les écritures automatiques de l'application : connexions, compteur d'usage et appareil du profil Commercial, deux rapports de lenteur du profil Directeur. Tous les dialogues fermés sans valider.
