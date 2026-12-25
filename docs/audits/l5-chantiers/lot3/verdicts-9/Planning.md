# Planning — relecture du tour 9 (écran réel, 1440×900)

Pile locale 5261/8051, tête a564847dcd (le dossier de code servi porte ce numéro ; version du paquet écran non vérifiée à part), base semée, horloge figée au jeudi 24/12/2026 10:30.
Profils : rev_responsable, rev_directeur, rev_adminventes, rev_technicien, rev_technicien2, rev_commercial.
Captures : `docs/audits/l5-chantiers/lot3/preuve-9/Planning-*.png` (nom court entre parenthèses).

## Verdict : PROCHE

Aucun majeur, aucune régression vue. La fausse phrase « dossier 82-21 en règle » a disparu.
Il reste **un moyen**, fermable par le code : un chantier sans position laisse la météo et la carte vides, et rien ne mène à l'endroit où la saisir (PLA6-M1 b).
ACHT1404 : **NON TENUE À L'ÉCRAN**, uniquement parce que le verdict n'est pas FIDÈLE ; ses gestes sont tenus (section 5).

## 1. Points du tour 8

| Point | Sort | Vu à l'écran |
|---|---|---|
| P45-02 « Accès réservé » chez l'Admin Ventes | RÉGLÉ | Aucun message, semaines du 21 et du 28, Mois (`rev_adminventes-21`, `-28`, `-mois`) |
| PLA7-F2 dossier « en règle » à tort | RÉGLÉ pour « rien de saisi » | Voir 2a (`final-28`, `fiche-71-dossier-clic`) |
| PLA6-M1 a « Aucun risque annoncé » à tort | RÉGLÉ | « Météo inconnue pour 4 chantiers : position du site inconnue » ; 3 la semaine du 28 (`reel`, `semaine-28`) |
| PLA6-M1 b position | **PARTIEL — moyen** | Voir 2b (`carte`, `detail-arrivee`, `voir-client`) |
| PLA6-M1 c ni ciel ni température | NON FAIT | Attend une décision de Reda |
| PLA6-M2 placer une carte | RÉGLÉ (jusqu'à l'envoi) | Villa Idrissi glissée : 30/12, Karim Poseur, Équipe Karim déjà remplis (`idrissi-dialogue`) |
| PLA6-M2 chemin jusqu'au dossier 82-21 | **PARTIEL — forme** | Mieux : la carte porte un lien vers la fiche. Mais sur la fiche, la ligne « Dossier réseau (loi 82-21) — à renseigner » n'est pas cliquable ; il faut deviner « Tout le détail » et descendre (`fiche-71-dossier-clic`, `detail-dossier`) |
| PLA6-M2 champ trompeur | **NON FAIT — forme** | « Régime : Non concerné » à côté de « Statut du dossier : À renseigner » et « Suggéré : Déclaration » (`detail-dossier`) |
| PLA6-M3 remède contredit par sa fenêtre | RÉGLÉ (jusqu'à l'envoi) | Riad Fassi : case cochée « Déplacer aussi son raccordement au mercredi 30 décembre » (`valider-fassi`) |
| F1 l'essentiel sous le pli | PARTIEL — forme | Semaine du 21 : deux cartes « À placer » et un bout de la troisième (`recherche-tazi`, `reel`) |
| F2 titre de « Passer outre » | RÉGLÉ au Planning | (`passer-outre`). Le même défaut subsiste sur `/calendrier` : PLA9-F2 |
| F3 texte de « Passer outre » | **NON FAIT — forme** | « Choisissez une autre date ou une autre personne. La pose sera placée ce jour-là malgré l'absence de l'équipe » (`passer-outre`) |
| P45-07 l'Admin Ventes sait qu'il ne peut que lire | RÉGLÉ | « Lecture seule avec votre compte… », pas de bouton « Indisponibilité » (`rev_adminventes-28`) |
| PLA6-F1 grille en retard sur le bandeau | RÉGLÉ | Bandeau, grille et charge disent tous mer. 30 – jeu. 31 aussitôt la fenêtre fermée (`bennani-ferme-vite`) |
| PLA6-F2 avis qui couvre la charge | RÉGLÉ | (`bennani-ferme-vite`) |
| PLA6-F3 technicien sans équipe | RÉGLÉ | (`rev_technicien2-21`) |
| PLA6-F4 bande météo sur les titres | RÉGLÉ | (`semaine-28`) |
| PLA7-F1 retirer une pose | RÉGLÉ (jusqu'à la confirmation) | « la pose perd sa date, rien n'est supprimé » (`retrait-ferme`). Non confirmé, comme la règle l'exige |
| PLA7-F3 congé nommé montré au Technicien | RÉGLÉ | Aucun congé en semaine ni en mois ; les autres équipes disent « Non visible » (`rev_technicien-28`, `-mois`) |
| PLA8-F1 recherche nom et ville | **NON FAIT — forme** | « kasbah marrakech » : « Aucun résultat cette semaine », alors que Hôtel Al Kasbah est affiché le dimanche 27, grisé (`recherche-kasbah`) |
| PLA8-F2 « Retirer » sur une pose commencée | **NON FAIT — forme** | Le lien est toujours proposé pour Kasbah (`kasbah-dialogue`). Le refus qui suit le clic n'a pas été rejoué ce tour |
| PLA8-F3 poignée chez l'Admin Ventes | **NON FAIT — forme** | Poignée toujours affichée sur Villa Idrissi, en lecture seule (`rev_adminventes-28`) |

Compte sur 22 : **13 RÉGLÉ, 3 PARTIEL, 6 NON FAIT (dont 1 attend Reda), 0 RÉGRESSION**.
Point « à vérifier » du tour 8 levé : « Valider » sur Omar Tazi présélectionne bien Karim Poseur, comme « Régler le conflit de jeudi » (`valider-tazi`, `regler-conflit`).

## 2. Contre-vérifications demandées

**a. PLA7-F2 — réglé pour le cas présent dans la base.**
Villa Idrissi : « Prête : matériel et acompte en règle », puis en ambre « Dossier réseau à renseigner », qui ouvre sa fiche. La fiche dit la même chose : « Prêt à poser ? 2 sur 4 », « à renseigner ». Même lien sur les cartes bloquées.
*À vérifier* : aucun chantier semé « À placer » n'est « non concerné », « requis et non approuvé » ou « approuvé ». Je n'ai donc pas vu ces trois cas. À la lecture du code, un chantier déclaré « Non concerné » afficherait encore « dossier 82-21 en règle », là où rien n'est attendu : à contrôler au prochain tour avec un chantier semé.

**b. PLA6-M1 b — partiel, reste moyen.**
Gestes : Planning, semaine du 28, puis « Carte » ; puis fiche 71, « Tout le détail », « Voir le client ».
- Fait : l'écran ne demande plus de « renseigner » la position ; il dit « position du site inconnue ».
- Non fait : aucun lien, ni dans la météo ni dans la Carte (« 3 chantiers sans position : ils ne sont pas sur la carte. »). La fiche n'offre que « Adresse du site » et « Ville », et la fiche client aucun champ de position.
- Risque : la vue Carte est une page blanche et la météo ne sert jamais, sans que l'utilisateur sache quoi faire.
- Attendu : un lien vers le bloc adresse de la fiche, avec un moyen d'y donner la position. Fermable par le code.

**c. Chantier gelé par son statut — refus tenu ; passe-outre vu jusqu'à sa fenêtre seulement.**
Chantier Omar Chraibi (75, installé), page « Calendrier », pose glissée du 16/12 au 30/12.
- Responsable : refusé, raison lisible en bas à droite, « Ce chantier est déjà posé : rien à planifier. » (`gel-rev_responsable-refus600`). Quelques secondes après, il ne reste que « Replanification impossible. » : PLA9-F1.
- Directeur : « Passer outre en tant que directeur ? », même raison, motif obligatoire, bouton éteint tant qu'il est vide (`gel-rev_directeur-refus3000`).
- **Non confirmé, donc trace au fil NON VÉRIFIÉE** : les chantiers gelés de la base ont tous une pose passée, et une date passée est refusée à tout le monde. Je n'aurais pas pu remettre la pose.
- Le Planning lui-même n'offre aucun geste de date sur ces chantiers.

**d. Technicien : mêmes chantiers sur les deux écrans — tenu.**

| Compte | « Tous les chantiers » | Planning (semaines du 21 et du 28) |
|---|---|---|
| rev_technicien | Omar Tazi, Riad Fassi, Youssef Bennani, Usine Atlas Plast | Les quatre mêmes |
| rev_technicien2 | Aucun (« 0 chantier en cours ») | Aucun |

(`chantiers-liste-rev_technicien`, `chantiers-liste-rev_technicien2`, `rev_technicien-21`, `-28`, `rev_technicien2-21`, `-28`)

**Autres contrôles rejoués**

| Contrôle | Résultat |
|---|---|
| Date passée | « Le mercredi 23 décembre est passé : choisissez aujourd'hui ou un jour à venir. » (`fassi-2026-12-23`) |
| Poseur absent, Responsable | Refusé, raison dans la fenêtre, aucun passe-outre offert (`passer-outre-absence`) |
| Recherche | Juste pour Boulangerie, Omar Tazi et un mot absent (`recherche-boulangerie`, `-tazi`, `-rien`) |
| Commercial | « Accès refusé (403) » avec « Retour à l'accueil » (`rev_commercial-21`) |
| Déplacer puis remettre | Youssef Bennani : les 2 jours suivent, « Remettre au lun. 28 » les ramène (`bennani-avis`, `bennani-prevenir`, `final-28`) |

## 3. Constats nouveaux

- **PLA9-F1 — Mineur — Page « Calendrier » : le message qui reste ne donne pas la raison.**
  Gestes : voir 2c. La raison s'efface après quelques secondes ; « Replanification impossible. » reste seul en rouge (`gel-rev_responsable-refus3000`). Le Directeur qui annule lui-même son passe-outre reçoit le même message d'échec (`gel-directeur-annule`).
  Attendu : garder la raison dans le message qui reste, et rien en rouge après une annulation voulue. Fermable par le code.
- **PLA9-F2 — Mineur — Page « Calendrier » : le titre de « Passer outre » est collé au bord haut de la fenêtre.**
  Même geste, en Directeur (`gel-rev_directeur-refus3000`), alors que la même fenêtre ouverte depuis le Planning a sa marge (`passer-outre`). Attendu : la même marge. Fermable par le code.

Ces deux constats sont sur la page « Calendrier », hors de l'écran Planning proprement dit.

À vérifier, hors constats :
- « Tout est à jour · 09:30 » alors que l'horloge est figée à 10:30 : probablement le fuseau de l'instrument.
- Fiche 74 : « pose le jeudi 24 décembre » alors que « Calendrier » montre une pose le 21/12.
- Une lecture du matériel a dépassé 20 s une fois pour l'Admin Ventes ; pile partagée, non reproduit.

## 4. Liste exacte de ce qui sépare de FIDÈLE

1. PLA6-M1 b, mener de « position inconnue » (météo et Carte) à l'endroit où la donner — moyen — **fermable par le code**.

C'est le seul point qui empêche FIDÈLE. Le reste n'y fait pas obstacle :

2. PLA6-M1 c, que montrer pour un chantier sans position (météo de la ville, ou rien) ; ciel et température pour les autres — **attend Reda**.
3. Un dossier 82-21 non renseigné doit-il bloquer la date, ou seulement avertir ? Aujourd'hui il avertit — **attend Reda**.
4. PLA6-M2 (ligne du dossier non cliquable, champ « Non concerné »), F1, F3, PLA8-F1, PLA8-F2, PLA8-F3 — formes — **fermables par le code**.
5. PLA9-F1, PLA9-F2 — mineurs — **fermables par le code**.

## 5. ACHT1404 : NON TENUE À L'ÉCRAN

| Contrôle | Résultat |
|---|---|
| « Charge de la semaine » visible à 1440×900 | Oui, semaines du 21 et du 28, même quand un avis s'affiche |
| Cadre de conflit non caché par une carte étirée | Oui, texte lisible |
| Glisser une carte sur un jour | Oui : enregistré pour une pose datée ; jusqu'à la fenêtre pour « À placer » |
| Titre des fenêtres du Planning | Oui |
| Verdict FIDÈLE | Non : PROCHE |

## 6. À ne pas casser
- « Prête : matériel et acompte en règle » avec, à part, « Dossier réseau à renseigner » qui ouvre la fiche.
- La pose par glisser, date et poseur déjà remplis ; les cartes bloquées qui disent ce qu'elles attendent.
- La case « Déplacer aussi son raccordement », et les alertes avant l'envoi : absence, date passée, équipe déjà prise.
- « Remettre au… », et la fenêtre « Prévenir » où rien ne part tout seul.
- La mise à jour immédiate de la grille, du bandeau et de la charge.
- « Lecture seule » expliquée à l'Admin Ventes, l'écran du technicien sans équipe, « Non visible » pour les autres équipes, le refus clair du Commercial.

## 7. Non essayé
- Confirmer un passe-outre (statut gelé ou absence) et lire sa trace au fil : la pose n'aurait pas pu être remise pour le statut gelé. **À vérifier avec un chantier gelé semé à une date future.**
- Envoyer « Valider » pour Riad Fassi : remettre aussi son raccordement n'était pas garanti.
- Poser Villa Idrissi pour de vrai, confirmer « Retirer du planning » : la remise en place aurait exigé un retrait.
- Redater Kasbah (date de départ passée), créer une absence, ouvrir WhatsApp.
- Les cartes « non concerné », « requis non approuvé » et « approuvé » : il aurait fallu modifier une fiche.

## 8. Ce que j'ai changé dans la base
- Youssef Bennani (69) : pose déplacée du 28–29 au 30–31 décembre, **puis remise au 28–29**. Restent des lignes d'historique et le compteur de reports.
- Omar Tazi (68) et Omar Chraibi (75) : essais refusés par le serveur, dates inchangées.
- Dates, statut et technicien relus à la fin sur les chantiers 68 à 77 et 80 à 82 : identiques au départ. Rien d'annulé, de supprimé, de signé ni d'envoyé.
