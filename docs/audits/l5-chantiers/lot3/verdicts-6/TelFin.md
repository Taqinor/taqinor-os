# Fin de journée (téléphone, 390×844) : verdict du tour 6 (relecteur neuf)

Même pile, même profil et même intervention que `TelToit.md`, 24/12/2026, 11:23 à 11:36. Maquette : `maquettes/TelPhotos.dc.html`.
Captures : `lot3/preuve-6/TelToitFin-NN-*.png` (cité « NN »), planche `TelToitFin-fin-cote-a-cote.png`.

## Verdict : PROCHE

La forme est celle de la maquette, à 4 px près. « Terminer » hors ligne ne s'annonce plus comme un échec sur l'écran même, et le mot part seul.
Aucun point majeur. Deux points moyens restent : l'alerte « Connexion perdue » revient dès qu'on quitte l'écran, et un mot qui cite un montant disparaît.

## Ce qui sépare de FIDÈLE

| Id | Gravité | Écart | Fermable |
|---|---|---|---|
| T4-FIN-2, reste | Moyen | **Après une fin de journée hors ligne, « Connexion perdue. Vérifiez le réseau, puis réessayez. » s'affiche encore dès qu'on change d'écran.** Sur « Ma journée », elle cache justement la ligne « Usine Atlas Plast : journée terminée ». Elle y reste environ 9 s et peut encore se voir en rouvrant « Fin de journée ». Rejoué deux fois (11:26:01, 11:35:34). (73, 87) | Par le code |
| T6-FIN-1 | Moyen | **Un mot qui cite un montant disparaît pour le technicien.** « … le gardien a avancé 900 DH pour le sable. » : envoyé, « Tout est envoyé. » À la réouverture, l'écran montre le mot précédent à sa place, et le journal relu avec son compte ne le contient plus (quatre lectures). Rien ne le prévient. Un seul essai. (80, 81, 82) | Par le code : masquer le montant seul, ou le dire. Montrer le montant au technicien **demande une décision de Reda** |
| T5-FIN-1, reste | Forme | Refus du serveur : la phrase est juste et au-dessus du pied, mais elle couvre la carte « Un mot pour demain » (titre coupé, champ et « Dicter » cachés). (66) | Par le code |
| T4-FIN-3, reste | Forme | Journée terminée hors ligne : le bandeau cache la dernière ligne de la carte du mot (« Gardé sur le téléphone, envoyé au retour du réseau. »). Le pied dit la même chose, et 40 px de défilement la montrent. (72, 80) | Par le code |

## Sort des points du tour 5

**4 RÉGLÉ, 2 PARTIEL, 0 NON FAIT, 0 RÉGRESSION.**

| Point | Sort | Constat | Preuve |
|---|---|---|---|
| T4-FIN-2 réussite annoncée comme un échec | PARTIEL | Après « Terminer », aucun message d'échec pendant 9, 12 et 6 s (trois essais). Il revient au changement d'écran. | 71, 72, 73, 80, 87 |
| T4-FIN-3 bandeau sous le pied | RÉGLÉ | Bandeau y 619, h 60, tout entier au-dessus du pied (y 693). Reste de forme ci-dessus. | 72 |
| T4-FIN-4 fenêtre de confirmation | RÉGLÉ | Titre à 21 px du haut et du côté, boutons de 48 px. | 65 |
| T4-FIN-5 décalage à l'ouverture | RÉGLÉ | « Un mot » à y 528 du premier affichage à la fin. Pas revu avec des photos lentes. | 10.log |
| T4-FIN-6 « 2 photos partiront » | RÉGLÉ | « Votre choix de 2 photos partira dès qu'il y a du réseau. » Parti seul en 1 s. | 64 |
| T5-FIN-1 message rouge | PARTIEL | Double point disparu, message entier. Il couvre maintenant la carte du mot. | 66 |

Déjà réglés au tour 5, revus : T4-FIN-1 (mot hors ligne) et T4-FIN-7 (« n'a pas pu être relu » absent à la réouverture) tiennent (74).

## Le mot pour demain écrit hors ligne : il part seul
- Resté sur « Ma journée » (« 2 à envoyer ») : réseau rendu à 11:26:13, mot reçu à 11:26:16, sans rien toucher (73, 75).
- Resté sur « Fin de journée » : réseau rendu à 11:28:58,6, mot reçu à 11:29:01,4 (81).
- Heure enregistrée : celle du geste (11:25:50), pas celle du réseau.
- Réponse du serveur perdue en chemin, deux essais : un seul mot au serveur, pas de doublon ; « 1 envoi en attente » reste affiché, puis « Ma journée » dit « Tout est envoyé » (84, 85, 86).

Limite : la base n'offre qu'une fin de journée à ce technicien. Pour les essais suivants, mon script a masqué à l'écran la fin déjà notée ; les envois, eux, sont réels. Le dernier (11:35) est resté sans réseau exprès : rien n'est parti.

## Ce qui est juste, à ne pas casser
- L'intervention reste « Sur site » après la fin du jour 2 sur 4, date de réalisation vide.
- Quatrième photo refusée sur place : « Au plus 3 photos pour le client : retirez-en une d'abord. » (63)
- Refus 500 sur « Terminer » : rien n'est annoncé comme fait, le texte est gardé (66).
- Les chiffres du bilan suivent ceux du toit : 96, 12 photos, 6 sur 11, 96 sur 222.
- Aucun « DH » affiché par l'application.

## Forme mesurée, trois photos choisies (réel / maquette, en px)
En-tête y 10 / 10, h 56 / 56 ; Aujourd'hui 78 / 78, h 195,5 / 196 ; Pour le client 281,5 / 282, h 238 / 238 ; photos 365,5 et 439,5 / 366 et 440 ; Un mot 527,5 / 528 ; bandeau de deux lignes 646 / 648, h 60 / 60 ; pied 720 / 720, h 124 / 124 ; bouton h 56 / 56. Sans défiler.

## Tâche ACHT1408 : TENUE À L'ÉCRAN
« Pour le client » avec trois photos numérotées et la quatrième refusée ; lignes du bilan en texte, seul « prendre la photo » se touche ; un tiret devant ce qui n'est pas fait ; choix, mot et fin de journée relus au rechargement. Les points ci-dessus ne sont pas dans la liste de la tâche.

## Pas essayé, ou à vérifier
- À vérifier : ce que lisent le bureau et l'équipe du lendemain d'un mot qui cite un montant ; et le cas d'un premier mot de ce genre, où l'écran pourrait dire qu'aucun mot n'est laissé.
- À vérifier sur une version installée : écran ouvert directement puis sans réseau, retour vers « Ma journée » jamais chargée. Ici, page d'erreur en anglais ; la pile n'a pas de service worker. Pas compté.
- « Dicter » avec une vraie voix, fin au dernier jour, signature du client (interdite), `rev_technicien2` (arrêté à l'accord GPS, 92).

## Données
- Remis : zéro photo choisie pour le client, comme au départ (93).
- Reste changé, intervention 4 : retour au dépôt noté, dernière valeur 11:30:53 (statut toujours « Sur site ») ; quatre mots « Relecture T6, essai 1 à 4 » dans le journal du chantier 73.
