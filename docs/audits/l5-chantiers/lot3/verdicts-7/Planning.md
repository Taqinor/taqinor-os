# Planning — relecture du tour 7 (écran réel, 1440×900)

Pile locale 5261/8051, tête ff56ad77f1, base neuve, horloge figée au jeudi 24/12/2026 10:30.
Profils : rev_responsable, rev_directeur, rev_adminventes, rev_technicien, rev_technicien2, rev_commercial.
Captures : `docs/audits/l5-chantiers/lot3/preuve-7/Planning-*.png` (nom court entre parenthèses).

## Verdict : PROCHE

Aucun majeur. Deux des trois moyens du tour 6 sont levés : une carte « À placer » se pose pour de vrai, et la proposition Riad Fassi n'est plus contredite par sa fenêtre.
Il reste **deux moyens**, fermables par le code : la position qu'on demande de renseigner sans endroit où le faire, et le message « Accès réservé » revenu chez l'Admin Ventes (**régression**).
ACHT1404 : **NON TENUE À L'ÉCRAN**, uniquement parce que le verdict n'est pas FIDÈLE ; ses quatre gestes sont tenus (section 5).

## 1. Points du tour 6

| Point | Sort | Vu à l'écran |
|---|---|---|
| PLA6-M1 a « Aucun risque annoncé » à tort | RÉGLÉ | La phrase n'apparaît plus. « Météo inconnue pour 4 chantiers : position à renseigner » semaine du 21, 3 puis 4 semaine du 28 (`reel`, `semaine-28`, `final-28`) |
| PLA6-M1 b position impossible à saisir | **PARTIEL — moyen** | Le lien vers l'impasse a disparu, mais la consigne « position à renseigner » reste et aucun champ n'existe (fiches 70, 71, 73). La vue Carte le dit aussi (`carte`) |
| PLA6-M1 c ni ciel ni température | NON FAIT | Attend une décision de Reda |
| PLA6-M2 aucune carte ne se place | RÉGLÉ | Villa Idrissi « Prête : matériel et acompte en règle », glissée sur Équipe Karim mer. 30, enregistrée, toujours là après rechargement (`idrissi-glisse`, `idrissi-dialogue`, `idrissi-apres-recharge`). Les quatre autres disent « Attend l'acompte. Se place dès que l'acompte est en règle. » |
| PLA6-M2 chemin jusqu'au dossier 82-21 | RÉGLÉ | Sur la fiche, « Ouvrir le dossier réseau » mène au champ, déjà sélectionné (`fiche-71-placee`, `fiche-71-dossier`) |
| PLA6-M2 champ trompeur | **NON FAIT — forme** | La fiche dit « dossier réseau à renseigner », le champ affiche « Non concerné » (`fiche-71-dossier`) |
| PLA6-M3 remède contredit par sa fenêtre | RÉGLÉ (jusqu'à l'envoi) | « Proposé ici : Riad Fassi, déplace aussi son raccordement du dim. 27 ». « Valider » : case déjà cochée « Déplacer aussi son raccordement au mercredi 30 décembre » (`valider-fassi`, `valider-fassi-decoche`). Non envoyé, voir section 7 |
| F1 l'essentiel sous le pli | PARTIEL — forme | Page de 900 px, charge entière, semaine du 28 entière. Semaine du 21 : deux cartes « À placer » et un bout de la troisième ; Solo Poseur presque entier sous le défilement pour le responsable (`reel`) |
| F2 titre de « Passer outre » collé | RÉGLÉ | 21 px de marge, comme les autres fenêtres (`passer-outre`) |
| F3 texte de « Passer outre » | **NON FAIT — forme** | « Choisissez une autre date ou une autre personne. La pose sera placée ce jour-là malgré l'absence de l'équipe » : deux consignes opposées, et c'est une personne qui est absente (`passer-outre`) |
| P45-07 l'Admin Ventes ignore qu'il ne peut que lire | RÉGLÉ | « Lecture seule avec votre compte : un responsable des chantiers règle ce conflit. » et « … fixe les dates. » (`rev_adminventes-21`). Le bouton du Technicien sur Aujourd'hui mène au même écran expliqué |
| PLA6-F1 grille périmée si l'on ferme vite | PARTIEL — forme | Fermé par Échap : près de 3 s après, le bandeau dit « déplacée au mer. 30 » et la grille montre encore jeu. 31 (`idrissi-ferme-vite2`). Fermé par « Fermer » : grille juste 8 s après (`ferme-bouton-8s`) ; le rechargement n'est donc plus nécessaire dans ce cas |
| PLA6-F2 enregistrement muet | PARTIEL — forme | « Enregistrement en cours… » tout de suite, puis « Pose enregistrée. Le message au client se prépare… ». L'avis « Pose planifiée… » couvre toujours le bas de « Charge de la semaine » (`idrissi-ferme-vite2`) |
| PLA6-F3 technicien sans équipe | RÉGLÉ | « Votre compte n'est rattaché à aucune équipe… Votre responsable peut vous ajouter à la vôtre. » Plus de congé d'un collègue (`rev_technicien2-21`, `rev_technicien2-28`) |
| PLA6-F4 bande météo sur les titres | RÉGLÉ | (`semaine-28`) |

Compte : 8 RÉGLÉ, 4 PARTIEL, 3 NON FAIT. Une régression ailleurs : P45-02, réglé au tour 6 (section 3).

## 2. Contre-vérifications du tour 7

| Demande | Résultat |
|---|---|
| Une carte « À placer » se prend et se pose, puis remets-la | Se prend et se pose : OK. **Non remise** : le Planning n'offre aucun retour (PLA7-F1). Le seul chemin trouvé est « Annuler l'intervention » sur la fiche ; je me suis arrêté à la confirmation, comme la règle l'exige (`fiche-71-annuler-confirmation`) |
| « Aucun risque annoncé » seulement si tous les chantiers du jour ont une position | OK pour le cas visible : jamais affiché quand il manque une position. Le cas où toutes sont connues n'existe pas dans les données |
| Aucune proposition que « Valider » contredit | OK : Riad Fassi, Omar Tazi, et « Régler le conflit de jeudi » s'ouvrent sans avertissement contraire |

## 3. Constats nouveaux

- **P45-02 — MOYEN, RÉGRESSION — L'Admin Ventes reçoit « Accès réservé aux rôles du module. » en ouvrant le Planning.**
  Gestes : se connecter en rev_adminventes, ouvrir Planning, ne rien toucher. Le message sort à chaque ouverture (rejoué deux fois), semaines du 21 et du 28, et couvre le bas de « Charge de la semaine » (`rev_adminventes-acces-reserve`, `rev_adminventes-28`). Le serveur refuse (403) les interventions des chantiers proposés (68, 70), que l'écran demande pour tous les profils.
  Attendu : aucun message, l'écran étant déjà annoncé « Lecture seule ». Fermable par le code.
- **PLA7-F1 — Forme — Une pose placée par erreur ne se retire pas depuis le Planning.**
  Après une première pose, le bandeau n'offre que « Changer la date » et « Masquer ». Reglisser la carte vers « À placer » ne fait rien et ne dit rien (`idrissi-retour-glisse`). Il faut aller sur la fiche, « Tout le détail », « Interventions », « Annuler l'intervention », avec un motif. Attendu : « Retirer du planning » dans le bandeau. Fermable par le code.
- **PLA7-F2 — Forme — « Prête » au Planning, pas prête ailleurs.**
  La carte Villa Idrissi disait « Prête » sans un mot du dossier 82-21. Sitôt posée, la fiche affiche en rouge « Pose mer. 30 déc., dossier réseau à renseigner » et « Prêt à poser ? 3 sur 5 » (`fiche-71-placee`). Attendu : la carte le signale aussi. Fermable par le code, selon la réponse à la ligne 4 ci-dessous.
- **PLA7-F3 — Forme — Le Technicien voit le congé nommé d'un collègue d'une autre équipe.**
  Semaine du 28, rev_technicien : « Congé — Hamza Ouazzani » dans la grille et sous « Charge », au milieu de cases « Non visible » (`rev_technicien-28`). Corrigé pour le technicien sans équipe, pas pour lui. Fermable par le code.

## 4. Liste exacte de ce qui sépare de FIDÈLE

1. P45-02, message « Accès réservé » chez l'Admin Ventes — moyen — **fermable par le code**.
2. PLA6-M1 b, donner un endroit où saisir la position d'un chantier, ou ne plus la demander — moyen — **fermable par le code**.
3. PLA6-M1 c, que montrer d'un chantier sans position (météo de la ville, ou rien) ; ciel et température pour les autres — **demande une décision de Reda**.
4. PLA6-M2, le dossier 82-21 non renseigné doit-il se voir, ou bloquer, au moment de fixer la date ? Aujourd'hui il ne bloque pas, comme la maquette — **demande une décision de Reda** pour confirmer.
5. PLA6-M2, champ « Non concerné » quand rien n'est renseigné ; PLA7-F2 — forme — **fermables par le code**.
6. PLA7-F1, retirer une pose depuis le Planning — forme — **fermable par le code**.
7. F3, texte de « Passer outre » — forme — **fermable par le code**.
8. PLA6-F1, grille en retard de quelques secondes sur le bandeau — forme — **fermable par le code**.
9. PLA6-F2, avis qui couvre la charge — forme — **fermable par le code**.
10. F1, cartes et Solo Poseur sous le défilement, semaine du 21 — forme — **fermable par le code** (dû aussi aux deux conflits semés).
11. PLA7-F3, congé d'un collègue montré au Technicien — forme — **fermable par le code**.

Les lignes 1 et 2, avec la réponse aux lignes 3 et 4, suffisent pour FIDÈLE.

## 5. ACHT1404 : NON TENUE À L'ÉCRAN

| Contrôle | Résultat |
|---|---|
| « Charge de la semaine » visible à 1440×900 | Oui, semaines du 21 et du 28 (hors avis qui passe devant) |
| Cadre de conflit non caché par une carte étirée | Oui, texte lisible |
| Glisser une carte sur un jour | Oui, y compris depuis « À placer » (nouveau) |
| Titre des fenêtres | Oui, « Passer outre » compris (nouveau) |
| Verdict FIDÈLE | Non : PROCHE |

## 6. À ne pas casser
- La pose par glisser, avec date et poseur déjà remplis, et les cartes bloquées qui disent ce qu'elles attendent.
- La case « Déplacer aussi son raccordement », et les alertes avant l'envoi : absence, date passée.
- « Remettre au… » et la fenêtre « Prévenir », où rien ne part tout seul.
- Les états d'enregistrement écrits ; l'échec partiel qui dit ce qui est enregistré et ce qui ne l'est pas.
- « Lecture seule » expliquée à l'Admin Ventes, l'écran du technicien sans équipe, le refus clair du Commercial.
- « Passer outre » avec motif obligatoire ; « Plus » devant la grille ; la page tenue en 900 px.

## 7. Non essayé, à vérifier
- Envoyer « Valider » pour Riad Fassi : un autre relecteur déplaçait ce chantier au même moment. **Que le serveur accepte de déplacer pose et raccordement ensemble reste à vérifier.**
- Confirmer l'annulation de la pose de Villa Idrissi, donc savoir si la carte revient dans « À placer ».
- Confirmer « Passer outre », ouvrir WhatsApp, créer une absence, envoyer « Régler le conflit ».
- Fenêtre « Valider » : pendant environ 3 s elle affiche « Garder le technicien actuel » avant de choisir le poseur proposé (`valider-tazi`). Peut venir de la pile chargée.
- « Tout est à jour · 09:30 » alors que l'horloge figée dit 10:30 : peut venir du fuseau de l'instrument.

## 8. Données changées
- **Villa Idrissi (71) reste placée** : pose (intervention 18) le 30/12/2026, Karim Poseur, Équipe Karim. Avant : aucune date, aucune intervention, responsable Nadia Berrada. Déplacée deux fois au 31 puis remise au 30 : lignes d'historique en plus.
- Omar Tazi (68) : deux essais refusés par le serveur (congé), dates relues inchangées.
- Riad Fassi (70) : rien envoyé par moi.
- Aucun message envoyé, rien de signé, annulé ni supprimé.
