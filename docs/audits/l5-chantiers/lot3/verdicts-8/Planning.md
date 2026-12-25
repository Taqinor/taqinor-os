# Planning — relecture du tour 8 (écran réel, 1440×900)

Pile locale 5261/8051, tête af9c55eb59 (le dossier de code servi porte ce numéro ; version du paquet écran non vérifiée à part), base neuve, horloge figée au jeudi 24/12/2026 10:30.
Profils : rev_responsable, rev_directeur, rev_adminventes, rev_technicien, rev_technicien2, rev_commercial.
Captures : `docs/audits/l5-chantiers/lot3/preuve-8/Planning-*.png` (nom court entre parenthèses).

## Verdict : PROCHE

Aucun majeur. Le message « Accès réservé » de l'Admin Ventes a disparu, et presque toutes les formes du tour 7 sont levées.
Il reste **deux moyens**, fermables par le code : la carte « Prête » affirme que le dossier 82-21 est en règle alors que la fiche dit le contraire (**régression**), et la position qu'on demande de renseigner sans endroit où le faire.
ACHT1404 : **NON TENUE À L'ÉCRAN**, uniquement parce que le verdict n'est pas FIDÈLE ; ses gestes sont tenus (section 5).

## 1. Points du tour 7

| Point | Sort | Vu à l'écran |
|---|---|---|
| P45-02 « Accès réservé » chez l'Admin Ventes | RÉGLÉ | Trois ouvertures semaine du 21, puis semaine du 28 et Mois : aucun message, aucune réponse refusée. « Lecture seule avec votre compte : un responsable des chantiers règle ce conflit. » (`rev_adminventes-21`, `rev_adminventes-28`, `rev_adminventes-mois`) |
| PLA7-F2 « Prête » au Planning, pas prête ailleurs | **RÉGRESSION — moyen** | La carte omettait le dossier ; elle affirme maintenant qu'il est en règle. Voir section 3 (`semaine-28`, `fiche-71`) |
| PLA6-M1 a « Aucun risque annoncé » à tort | RÉGLÉ | « Météo inconnue pour 4 chantiers : position à renseigner », 3 la semaine du 28 (`reel`, `semaine-28`) |
| PLA6-M1 b position impossible à saisir | **PARTIEL — moyen, inchangé** | La consigne reste, la vue Carte est vide (« 3 chantiers sans position : ils ne sont pas sur la carte »), aucun champ sur les fiches 70, 71 et 73 (`carte`, `fiche-71-detail`, `fiche-71-regime`) |
| PLA6-M1 c ni ciel ni température | NON FAIT | Attend une décision de Reda |
| PLA6-M2 placer une carte | RÉGLÉ (jusqu'à l'envoi) | Villa Idrissi glissée sur Équipe Karim mer. 30 : fenêtre remplie, 30/12 et Karim Poseur (`idrissi-glisse`, `idrissi-dialogue`). Non envoyée, voir section 7 |
| PLA6-M2 chemin jusqu'au dossier 82-21 | Non rejouable dans le même état | Au tour 7 le bouton « Ouvrir le dossier réseau » apparaissait une fois le chantier posé. Sans date, la fiche 71 n'offre que « Ouvrir le planning », et cliquer la ligne « Dossier réseau (loi 82-21) — à renseigner » ne fait rien (`fiche-71-dossier-clic`) |
| PLA6-M2 champ trompeur | **NON FAIT — forme** | « Régime : Non concerné » affiché à côté de « Statut du dossier : À renseigner » et « Suggéré : Déclaration » (`fiche-71-regime`) |
| PLA6-M3 remède contredit par sa fenêtre | RÉGLÉ (jusqu'à l'envoi) | Riad Fassi : case cochée « Déplacer aussi son raccordement au jeudi 31 décembre » ; décochée, elle avertit (`valider-fassi`, `valider-fassi-decoche`) |
| F1 l'essentiel sous le pli | PARTIEL — forme | Page de 900 px, charge et Solo Poseur entiers. Semaine du 21 : deux cartes « À placer » et un bout de la troisième (`reel`) |
| F2 titre de « Passer outre » | RÉGLÉ | 21 px de marge (`passer-outre`) |
| F3 texte de « Passer outre » | **NON FAIT — forme** | Toujours « Choisissez une autre date ou une autre personne. La pose sera placée ce jour-là malgré l'absence de l'équipe » : deux consignes opposées (`passer-outre`) |
| P45-07 l'Admin Ventes sait qu'il ne peut que lire | RÉGLÉ | Voir P45-02 ; pas de bouton « Indisponibilité » |
| PLA6-F1 grille en retard sur le bandeau | RÉGLÉ | Youssef Bennani déplacé, fenêtre fermée aussitôt par Échap : bandeau, grille et charge disent tous mer. 30 – jeu. 31 (`bennani-ferme-vite`) |
| PLA6-F2 avis qui couvre la charge | RÉGLÉ | L'avis est un bandeau au-dessus de la grille ; « Charge de la semaine » reste entière (`bennani-ferme-vite`) |
| PLA6-F3 technicien sans équipe | RÉGLÉ | (`rev_technicien2-21`) |
| PLA6-F4 bande météo sur les titres | RÉGLÉ | (`semaine-28`) |
| PLA7-F1 retirer une pose | RÉGLÉ (jusqu'à la confirmation) | Glisser vers « À placer », ou « Retirer du planning » dans la fenêtre de date : « la pose perd sa date, rien n'est supprimé » (`retirer-confirmation`). Non confirmé, comme la règle l'exige |
| PLA7-F3 congé nommé montré au Technicien | RÉGLÉ | Le congé ne sort plus ni en semaine ni en mois ; les autres équipes disent « Non visible » (`rev_technicien-28`, `rev_technicien-mois`) |

Compte sur 19 : 12 RÉGLÉ, 2 PARTIEL, 3 NON FAIT, 1 RÉGRESSION, 1 non rejouable.

## 2. Contre-vérifications héritées

| Demande | Résultat |
|---|---|
| Menu « Plus » devant la grille | OK (`plus`) |
| Date passée | Avertie avant l'envoi : « Le mercredi 23 décembre est passé… » (`fassi-date-passee`) |
| Commercial | « Accès refusé (403) », avec « Retour à l'accueil » (`rev_commercial-21`) |
| Recherche | OK pour Boulangerie, Omar Tazi, et un mot absent ; un cas faux, PLA8-F1 (`recherche-boulangerie`, `recherche-tazi`, `recherche-rien`) |
| Chantier en retard redaté (Kasbah) | La fenêtre compte juste : « Déjà commencé, ne bouge pas : dimanche 20 décembre. Les 2 jours restants se déplacent » (`kasbah-dialogue`). **Non envoyé** : la date de départ passée ne se remet pas. Le départ de « En retard » n'est donc pas revérifié |
| Déplacer puis remettre une pose | OK : Youssef Bennani, les 2 jours suivent, « Remettre au lun. 28 » la ramène, juste après rechargement (`bennani-ferme-vite`, `final-28`) |
| Cartes 81 et 82 | « Puissance à renseigner », « Attend l'acompte » ; aucun appel ni WhatsApp proposé sur ces cartes (`semaine-28`) |

## 3. Constats nouveaux

- **PLA7-F2 — MOYEN, RÉGRESSION — « Prête : matériel, acompte et dossier 82-21 en règle » est faux.**
  Gestes : ouvrir Planning, lire la carte Villa Idrissi, puis ouvrir sa fiche (71). La fiche dit « Matériel complet, date de pose à fixer, dossier réseau à renseigner », « Attention : dossier réseau à renseigner. », « Prêt à poser ? 2 sur 4 » (`semaine-28`, `fiche-71`). Même phrase pour tous les profils qui voient la carte.
  Le serveur envoie pourtant « Dossier réseau à renseigner » pour cette carte ; l'écran ne l'affiche pas.
  Risque : le bureau fixe la date en croyant la démarche légale faite. La maquette dit seulement « Prête : matériel complet, acompte reçu ».
  Attendu : ne jamais écrire « en règle » pour un dossier non renseigné, et montrer l'avertissement. Fermable par le code.
- **PLA8-F1 — Forme — La recherche rate un chantier affiché quand on tape nom et ville.**
  Semaine du 21, taper « kasbah marrakech » : « Aucun résultat cette semaine », avec un lien vers le dimanche 20, alors que Hôtel Al Kasbah (Marrakech) est affiché le dimanche 27, grisé (`recherche-kasbah`). Attendu : il ressort. Fermable par le code.
- **PLA8-F2 — Forme — « Retirer du planning » proposé pour une pose commencée, puis refusé.**
  Kasbah, « Changer la date » : le lien est là ; au clic, « Cette pose a déjà commencé… elle ne se retire plus du planning » (`kasbah-dialogue`). Attendu : pas de lien. Fermable par le code.
- **PLA8-F3 — Forme — Une poignée à glisser reste affichée à l'Admin Ventes.**
  Carte Villa Idrissi, en lecture seule (`rev_adminventes-21`). Attendu : pas de poignée. Fermable par le code.

À vérifier, hors constats :
- « Tout est à jour · 09:30 » alors que l'horloge est figée à 10:30 : probablement le fuseau de l'instrument.
- « Valider » sur Omar Tazi laisse « Garder le technicien actuel » et demande de choisir Karim Poseur à la main, encore après 3 s (`valider-tazi`), alors que « Régler le conflit de jeudi » le présélectionne. La pile était partagée : à rejouer seul.

## 4. Liste exacte de ce qui sépare de FIDÈLE

1. PLA7-F2, carte « Prête » qui affirme un dossier 82-21 en règle — moyen — **fermable par le code**.
2. PLA6-M1 b, donner un endroit où saisir la position d'un chantier, ou ne plus la demander — moyen — **fermable par le code**.
3. PLA6-M1 c, que montrer d'un chantier sans position (météo de la ville, ou rien) ; ciel et température pour les autres — **demande une décision de Reda**.
4. Un dossier 82-21 non renseigné doit-il se voir seulement, ou bloquer la date ? Aujourd'hui il ne bloque pas — **demande une décision de Reda**.
5. PLA6-M2, champ « Non concerné » quand rien n'est renseigné — forme — **fermable par le code**.
6. F3, texte de « Passer outre » — forme — **fermable par le code**.
7. F1, cartes « À placer » sous le défilement, semaine du 21 — forme — **fermable par le code** (dû aussi aux deux conflits semés).
8. PLA8-F1, PLA8-F2, PLA8-F3 — formes — **fermables par le code**.

Les lignes 1 et 2, avec la réponse aux lignes 3 et 4, suffisent pour FIDÈLE.

## 5. ACHT1404 : NON TENUE À L'ÉCRAN

| Contrôle | Résultat |
|---|---|
| « Charge de la semaine » visible à 1440×900 | Oui, semaines du 21 et du 28, même quand un avis s'affiche |
| Cadre de conflit non caché par une carte étirée | Oui, texte lisible |
| Glisser une carte sur un jour | Oui : enregistré pour une pose datée ; jusqu'à la fenêtre pour « À placer » |
| Titre des fenêtres | Oui |
| Verdict FIDÈLE | Non : PROCHE |

## 6. À ne pas casser
- La pose par glisser, avec date et poseur déjà remplis, et les cartes bloquées qui disent ce qu'elles attendent.
- La case « Déplacer aussi son raccordement », et les alertes avant l'envoi : absence, date passée.
- « Remettre au… », et la fenêtre « Prévenir » où rien ne part tout seul.
- Le bandeau au-dessus de la grille et la mise à jour immédiate de la grille et de la charge.
- « Retirer du planning », qui dit clairement que rien n'est supprimé.
- « Lecture seule » expliquée à l'Admin Ventes, l'écran du technicien sans équipe, le refus clair du Commercial.
- « Plus » devant la grille ; la page tenue en 900 px.

## 7. Non essayé
- Envoyer « Valider » pour Riad Fassi : remettre aussi son raccordement n'était pas garanti. **Que le serveur accepte de déplacer les deux ensemble reste à vérifier.**
- Poser Villa Idrissi pour de vrai, et confirmer « Retirer du planning » : la remise en place aurait exigé un retrait, que la règle interdit.
- Redater Kasbah, confirmer « Passer outre », créer une absence, ouvrir WhatsApp.

## 8. Ce que j'ai changé dans la base
- Youssef Bennani (69) : pose déplacée du 28–29 au 30–31 décembre, **puis remise au 28–29**. Restent des lignes d'historique et le compteur de reports.
- Omar Tazi (68) : un essai refusé par le serveur, rien n'a changé.
- État final des chantiers 68 à 72 identique au départ. Rien d'annulé, de supprimé, de signé ni d'envoyé.
