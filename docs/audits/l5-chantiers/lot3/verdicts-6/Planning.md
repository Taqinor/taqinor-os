# Planning — relecture du tour 6 (écran réel, 1440×900)

Pile locale 5261/8051, tête 3d3e6c5a89 (version servie vérifiée), base neuve, horloge figée au jeudi 24/12/2026 10:30.
Profils : rev_responsable, rev_directeur, rev_adminventes, rev_technicien, rev_technicien2, rev_commercial.
Captures : `docs/audits/l5-chantiers/lot3/preuve-6/Planning-*.png` (nom court entre parenthèses) ; côte à côte avec la maquette : `cote-a-cote`.

## Verdict : PROCHE

Plus aucun majeur. Hôtel Al Kasbah se reporte et n'est plus « En retard » ; les propositions restent après un enregistrement.
Il reste **trois moyens** (météo, cartes « À placer » toutes bloquées, remède qui se contredit) et de la forme.
ACHT1404 : **NON TENUE** (section 5).

## 1. Points du tour 5

| Point | Sort | Vu à l'écran |
|---|---|---|
| PLA5-J1 report d'Hôtel Al Kasbah refusé (majeur) | RÉGLÉ | Glissé du lundi 28 au mercredi 30 : « Déjà commencé, ne bouge pas : dimanche 20 décembre. Les 2 jours restants se déplacent : mercredi 30 décembre, jeudi 31 décembre. » Enregistré ; après rechargement, plus de « En retard », et « En retard 0 » dans Chantiers (`kasbah-dialogue`, `kasbah-apres-recharge`). Remis aux 27 et 28 (`kasbah-remise`) |
| M5 pose de plusieurs jours | RÉGLÉ | Même preuve. Bennani non reglissé ce tour |
| PLA5-M1 « Proposé ici » perdus après enregistrement | RÉGLÉ | Omar Tazi et Riad Fassi restent proposés après les deux enregistrements |
| M3 météo par jour | **PARTIEL** | Une case par jour et une bande qui s'explique : oui. Restent trois défauts, voir PLA6-M1 |
| F1 l'essentiel sous le pli | PARTIEL | La page tient en 900 px et « Charge de la semaine » est entière (`reel`). En échange, semaine du 21 : une seule carte « À placer » visible sur cinq, ligne Solo Poseur sous le défilement de la grille |
| F2 titre de « Passer outre » collé | **NON FAIT** | Titre mesuré à 1 px du bord haut de sa fenêtre, 21 px dans les autres (`passer-outre`) |
| F3 texte de « Passer outre » | PARTIEL | La trace n'est plus dite qu'une fois. Encore contradictoire : « Choisissez une autre date ou une autre personne. La pose sera placée ce jour-là malgré l'absence de l'équipe » ; et c'est une personne qui est absente, pas l'équipe |
| E15 le remède dit pourquoi | RÉGLÉ | « Pourquoi : Karim Poseur n'a ni chantier ni absence ce jour-là, et figure parmi les moins chargés. Le matériel est complet. » (`reel`) |
| PLA5-F1 texte coupé en vue Mois | RÉGLÉ | Rien de coupé sur les données semées (`mois`). Mois avec une absence en conflit : non essayé |
| PLA5-F2 bord rouge de la carte en retard | RÉGLÉ | (`reel`) |
| PLA5-F3 même date redonnée | RÉGLÉ | « cette pose est déjà du lundi 28 décembre au mardi 29 décembre, rien n'a été changé. » Rien n'est parti (`meme-date-bennani`) |
| P45-02 « Accès réservé aux rôles du module. » (Admin Ventes) | RÉGLÉ | Aucun message ni refus du serveur, semaines du 21 et du 28 (`rev_adminventes-21`, `rev_adminventes-28`) |
| P45-07 « Ouvrir le planning » sans issue | PARTIEL | Le chantier 71 ne propose plus ce bouton. Le Planning ne dit toujours pas à l'Admin Ventes qu'il lit sans pouvoir placer. Bouton du Technicien sur Aujourd'hui : non rejoué |

Compte : 8 RÉGLÉ, 4 PARTIEL, 1 NON FAIT, 0 RÉGRESSION sur ces points. Une régression ailleurs : PLA6-M2.

## 2. Contre-vérifications demandées

| Demande | Résultat |
|---|---|
| « Plus » devant la grille | OK, 11 entrées sur 11 (`plus`) |
| Admin Ventes et « Indisponibilité » | OK : bouton absent, aucun 403, aucun « [object Object] », aucun montant |
| Recherche | OK : « Lahcen » mène à la semaine du 28, une référence, une ville, une équipe, « zzzz » (`recherche-*`). Au-delà de la première page : non jugeable, une quinzaine de chantiers |
| Chantier glissé, plus « en retard » | OK |
| Hôtel Al Kasbah replanifié puis remis | OK (voir données changées) |
| Commercial | Refus clair, retour possible (`rev_commercial-21`) |
| Technicien | Lecture seule, sa ligne et son équipe, « Non visible » ailleurs, aucun montant (`rev_technicien-21`) |
| Technicien sans équipe (`rev_technicien2`) | L'écran s'ouvre, mais ne dit rien : PLA6-F3 |
| 81 « Villa Opposée » | Au Planning : aucun contact offert, aucun motif non plus. Sur la fiche ouverte depuis sa carte : « Appeler » et « WhatsApp » sont des liens actifs, sans un mot de l'opposition (`fiche-81`). Écran voisin, déjà C6-1 majeur dans `Chantiers.md` ; non compté ici |
| 82 « Maison Sans Nouvelle » | « Client sans nouvelle depuis 9 jours » est dit dans Chantiers, pas au Planning (la maquette ne le demande pas) |

## 3. Constats nouveaux

- **PLA6-M1 — MOYEN (reste de M3) — La météo rassure à tort et renvoie dans une impasse.**
  a) Jeudi 24 dit « Aucun risque annoncé » alors qu'un seul des chantiers du jour a une position : les autres n'ont pas été regardés (`reel`). Attendu : nommer ceux qui n'ont pas pu l'être. Fermable par le code.
  b) « Position du chantier à renseigner : Usine Atlas Plast » mène à la fiche, où aucun champ ne permet de la saisir (cherché dans les sept onglets de « Tout le détail » du chantier 71 et sur la fiche 73) (`lien-position-fiche`, `fiche-detail`). La vue Carte fait la même promesse (`carte`). Fermable par le code.
  c) Ni ciel ni température (maquette : « Soleil · 19° ») : le serveur ne les donne pas. Fermable par le code pour les chantiers avec position. Que montrer pour les autres (météo de la ville, ou rien) : décision de Reda.
- **PLA6-M2 — MOYEN, RÉGRESSION — Plus aucune carte « À placer » ne se place.**
  Les cinq cartes, titrées « prêts à poser, sans date », sont cadenassées ; toutes attendent « le dossier 82-21 ». Villa Idrissi (acompte reçu, matériel 5/5), qui se glissait au tour 5 et que la maquette montre « Prête : matériel complet, acompte reçu », attend maintenant ce dossier (`reel`, `aplacer-bas`). La carte ne dit pas où le régler. La fiche dit « Renseigner le dossier réseau — À faire par le responsable du chantier. » sans bouton, même au responsable (`fiche-71`). Le champ existe : « Tout le détail », bas de l'onglet Aperçu ; mais il affiche déjà « Non concerné » alors que l'écran le dit « à renseigner » (`fiche-regime`).
  Attendu : un geste depuis la carte jusqu'au champ, et un champ vide qui se lit vide. Fermable par le code. Le dossier doit-il empêcher de fixer une date ? Décision de Reda.
- **PLA6-M3 — MOYEN — Le remède proposé est déconseillé par sa propre fenêtre.**
  Semaine du 28 : « Proposé ici : Riad Fassi, après son raccordement du dim. 27 ». « Valider » ouvre une fenêtre qui avertit : « Raccordement prévu le dimanche 27 décembre, avant la fin de cette pose : choisissez un jour plus tôt, ou changez aussi cette date sur la fiche du chantier. » (`valider-fassi`). Le raccordement n'a pas de « Changer la date » au Planning ; la maquette déplace pose et électricité ensemble. Fermable par le code.
- **PLA6-F1 — Forme — Grille périmée si l'on ferme vite.** Fermer la fenêtre entre « Pose planifiée… » et « Prévenir le client » laisse Hôtel Al Kasbah au 28, « En retard », jusqu'au rechargement (`kasbah-replanifie`). Vu une fois, fenêtre de temps courte. Fermable par le code.
- **PLA6-F2 — Forme — Enregistrement long et muet.** Environ 5 s de bouton grisé sans un mot ; puis l'avis « Pose planifiée… » couvre le bas de « Charge de la semaine » (`kasbah-replanifie`). Fermable par le code.
- **PLA6-F3 — Forme — Technicien sans équipe.** Dix-huit cases « Non visible » et rien d'autre : pas de « Vous n'avez aucune sortie cette semaine ». La semaine du 28 lui montre pourtant le congé nommé d'un collègue (`rev_technicien2-21`, `rev_technicien2-28`). Fermable par le code.
- **PLA6-F4 — Forme — Bande météo, semaine du 28.** Le texte sur trois lignes touche les titres des jours (`semaine-28`). Fermable par le code.

## 4. Liste exacte de ce qui sépare de FIDÈLE

1. PLA6-M1 a et b, météo faussement rassurante et position impossible à saisir — moyen — **fermable par le code**.
2. PLA6-M1 c, que montrer d'un chantier sans position — **demande une décision de Reda** (déjà posée au tour 5).
3. PLA6-M2, chemin jusqu'au dossier 82-21 et champ « Non concerné » trompeur — moyen — **fermable par le code**.
4. PLA6-M2, le dossier 82-21 empêche-t-il de fixer une date de pose ? La maquette dit non — **demande une décision de Reda**.
5. PLA6-M3, Riad Fassi proposé puis déconseillé — moyen — **fermable par le code**.
6. F2, titre de « Passer outre » à 1 px du bord — forme — **fermable par le code**.
7. F3, texte de « Passer outre » contradictoire — forme — **fermable par le code**.
8. F1, une carte « À placer » visible sur cinq et Solo Poseur caché, semaine du 21 — forme — **fermable par le code** (dû aussi aux données : deux conflits).
9. P45-07, dire à l'Admin Ventes qui place les chantiers — forme — **fermable par le code**.
10. PLA6-F1 à F4 — forme — **fermables par le code**.

Les lignes 1, 3 et 5, avec la réponse aux lignes 2 et 4, suffisent pour FIDÈLE.
Ne compte pas : « Autres vues » (D-CHL5-12), « Indisponibilité » (D-CHL5-1), dimanche affiché car occupé, données semées différentes.

## 5. ACHT1404 : NON TENUE

| Contrôle | Résultat |
|---|---|
| « Charge de la semaine » visible à 1440×900 | Oui, semaines du 21 et du 28 |
| Cadre de conflit non caché par une carte étirée | Oui, texte lisible |
| Glisser une carte sur un jour | Oui pour une pose déjà datée (Hôtel Al Kasbah). **Non** pour « À placer » : aucune carte ne se prend |
| Titre des fenêtres | Oui, sauf « Passer outre » (F2) |
| Verdict FIDÈLE | Non : PROCHE |

## 6. À ne pas casser
- « Plus » et « Autres vues » devant la grille ; la recherche avec « y aller ».
- Les alertes avant l'envoi : double chantier, absence, raccordement, date passée ; le refus d'une même date.
- Le report qui garde les jours déjà faits, et « Remettre au… » / « Prévenir ».
- Les propositions gardées après un enregistrement, et leur « Pourquoi ».
- La page tenue en 900 px avec la charge entière ; la vue Mois sans coupure ; le bord rouge du retard.
- « Passer outre » réservé au Directeur ; Admin Ventes et Technicien sans écriture, montant ni message ; Commercial refusé clairement.

## 7. Non essayé
- Créer une absence (je n'aurais pas pu la retirer sous la règle « ne retire rien ») : conflit d'absence en vue Mois non revu.
- Confirmer « Passer outre », envoyer « Régler le conflit » ou « Valider », « Ouvrir WhatsApp ».
- Renseigner le dossier 82-21 de Villa Idrissi puis la glisser : aurait changé une donnée partagée. Que la carte devienne alors « Prête » reste à vérifier.
- Recherche au-delà d'une page.

## 8. Données changées
- Hôtel Al Kasbah (72) : déplacé aux 30 et 31/12, puis **remis aux 27 et 28/12**, même poseur, même responsable. **Reste changé** : début prévu 19/12 devenu 27/12, fin prévue 22/12 devenue 28/12, donc « En retard de 2 jours » a disparu de la base partagée ; lignes d'historique et nombre de reports. Le serveur refuse une date passée : l'écran ne peut pas rendre l'état d'origine.
- Omar Tazi (68) : un essai refusé par le serveur, fiche vérifiée inchangée.
- Aucun message envoyé, rien de signé, annulé ni supprimé.
