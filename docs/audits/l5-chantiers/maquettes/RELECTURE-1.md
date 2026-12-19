# Relecture 1 des maquettes Chantiers (relecteur neuf, 19/12/2026)

Matière : les dix PNG de `captures/` regardés un par un (tailles vérifiées : 5 × 1440 × 900, Reception 1180 × 820,
4 × 390 × 844), sources `*.dc.html` consultées par grep pour les textes, `BRIEF-MAQUETTES.md`, `LANGAGE.md` (v2 du
calepinage), R7 « 15 conséquences ». Contrôles mécaniques faits : aucune taille de police sous 12 px dans les dix
sources (`grep font-size` : plus petite valeur 12 px) ; un seul bouton doré plein par écran (les seconds aplats
`#e2b54a` de Main, TelClient et TelIntervention sont un segment de barre, une pastille d'étape et un point d'état).

## Défaut transversal (S1, vient du brief, touche les dix écrans)

**Les jours de la semaine sont tous décalés d'un jour.** Le 19 décembre 2026 est un SAMEDI, pas un vendredi
(`python3 -c "datetime.date(2026,12,19).strftime('%A')"` → `Saturday` ; 22 → Tuesday, 24 → Thursday, 25 → Friday,
17 → Thursday, 16 → Wednesday, 2 → Wednesday). Le brief (`BRIEF-MAQUETTES.md`, « Jour affiché : vendredi 19 décembre
2026 ») a propagé l'erreur : « Vendredi 19 décembre » (bandeaux), « Sam. 20 », « Lun. 22 », « Mer. 24 », « Jeu. 25 »
(Main, Materiel, Planning), « Mer. 17 », « Mar. 16 », « Ven. 12 », « Lun. 8 », « Jeu. 4 », « Mar. 2 » (fil de la
Fiche), « Ven. 19 déc. » (TelPhotos) et surtout, côté client, « Votre pose est prévue **mercredi 24 décembre** »
(TelClient) alors que le 24/12/2026 est un jeudi. Un client qui lit « mercredi 24 » se trompe de jour.
Correction : garder les jours nommés et reculer toutes les dates d'un jour (jour affiché = vendredi 18 décembre,
pose mer. 23 et jeu. 24, semaine du lun. 21…), et corriger le tableau du brief en même temps.

---

## 1. Main (« Aujourd'hui », 1440 × 900) — À RETOUCHER

Réussi : les quatre blocs vont bien du plus urgent au moins urgent ; une seule action dorée, chaque ligne « À régler »
dit le chantier, le problème et le geste ; le bandeau « 12 » avec sa répartition 2/1/3/2/2/2 (= 12) est juste.

- **S1** — Colonne « Les 7 prochains jours », ligne « Jeu. 25 » : « Rien de prévu : 2 chantiers prêts à poser ».
  Faux : la Villa Bennani est posée les 24 ET 25 (Fiche « Pose planifiée : mercredi 24 et jeudi 25 », Planning bloc
  Mer 24-Jeu 25, Materiel « Jeu. 25 prêt », TelClient « Comptez deux jours »). Correction : « Jeu. 25 · Villa Bennani,
  pose jour 2 ».
- **S1** — Carte « Prêts à poser 2 chantiers · Matériel complet, acompte reçu, date à fixer » : le Planning (« À
  placer, prêts à poser, sans date ») n'en montre qu'UN (Villa Idrissi) ; la Villa Bennani a une date. Correction :
  « 1 chantier · date à fixer » (Villa Idrissi), ou garder 2 et retirer « date à fixer ».
- **S1** — Bandeau « dont 10 à l'heure et **2 en retard** » : un seul chantier en retard existe dans les données et
  dans les écrans (Hôtel Al Kasbah ; source Chantiers, une seule occurrence de « En retard de 2 jours »). Correction :
  « 11 à l'heure et 1 en retard », et le même chiffre dans le filtre de Chantiers.
- **S1** — Bloc « À régler maintenant » (4 lignes) : rien sur l'Équipe Hamza réservée deux fois le lundi 22, que le
  Planning traite comme LE conflit de la semaine (son bouton doré « Régler le conflit de lundi »). Le gérant croit sa
  liste complète. Correction : ajouter la ligne « Équipe Hamza : deux chantiers lundi 22 · Régler le conflit ».
- **S2** — Bandeau, mots d'étape : « Commandé » au lieu de « Matériel commandé » (règle 4 du brief : mêmes mots
  partout). Correction : « Mat. commandé » sur deux lignes ou « Matériel commandé » en 12 px.
- **S2** — « 2 en retard » et le segment « En cours » sont en or (`#f0d48a` / `#e2b54a`) alors que le retard est
  rouge brique partout ailleurs (Chantiers, triangle « En retard de 2 jours ») et que l'or est réservé à l'action
  suivante. Correction : retard en `#f26b5b` (rouge du thème sombre), segment En cours dans la couleur des autres.
- **S2** — Encadré bas « Pluie annoncée mardi à Fès : la pose du Riad Fassi est à revoir » : mardi 23 est le jour de
  l'électricité, la pose est lundi (brief, Planning « Pose lundi · électricité mardi »). Correction : « l'électricité
  du Riad Fassi (mardi) est à revoir ».
- **S3** — Titre « Sur le terrain aujourd'hui » répété (carte chiffre en haut + panneau du milieu). Correction :
  carte du haut « Équipes sorties ».
- **S3** — « Les 7 prochains jours » s'arrête au Jeu. 25 (5 lignes, pas de Ven. 26 « Équipe Youssef en congé »).
  Correction : ajouter le vendredi ou titrer « Jusqu'à jeudi ».
- **S3** — Bouton doré « Replanifier et prévenir » haut de 44 px (source l. 132) ; LANGAGE fixe 52 px pour le bouton
  d'action. Correction : 48-52 px ou assumer un bouton de ligne gris + action dorée unique ailleurs.
- **S3** — Bandeau à 6 étapes, sans « Clôturé » (Chantiers en montre 7 avec la colonne repliée « Clôturé 23 ») ; R7
  n° 5 « même nombre d'étapes tout au long ». Correction : 7e segment fin « Clôturé 23 » grisé.

## 2. Fiche (Villa Bennani, 1440 × 900) — PRÊT (après la correction transversale des jours)

Réussi : se lit d'un coup d'œil (étape en mot + forme « Vous êtes ici », une prochaine action dorée, « Prêt à poser ?
4 sur 5 » qui dit ce qui manque) ; chiffres justes et cohérents (62 000 / 18 600 / 43 400, matériel 14/14, photos 9).

- **S3** — Fil du chantier : l'étape « Matériel commandé 5 déc. » de la barre n'a pas sa ligne dans le fil (on passe de
  « Lun. 8 Acompte » à « Jeu. 4 Visite »), alors que le fil se veut l'historique daté. Correction : ajouter « 5 déc.
  Matériel commandé · 14 lignes ».
- **S3** — Carte « M. Youssef Bennani » : homonyme de « Équipe Youssef » ; ici sans gêne car « M. » le précède, rien à
  changer, seulement à garder en tête pour les listes courtes (avatars « Y »).

## 3. Chantiers (tableau par étape, 1440 × 900) — À RETOUCHER

Réussi : les sept colonnes avec les mots exacts, « Clôturé 23 » replié, une seule ligne d'état par carte avec forme
(triangle / cercle / point) et légende en bas ; les montants par colonne (24 800 + 36 800 + 24 800 = 86 400) tombent
juste avec Main.

- **S1** — Carte « Riad Fassi », pastille d'équipe **Y** (source l. 166 `aria-label="Équipe Youssef"`) alors que
  Planning et Materiel mettent le Riad Fassi sur l'**Équipe Hamza** (c'est même la cause du conflit de lundi).
  Correction : pastille « H ».
- **S1** — Filtre « En retard **2** » : une seule carte en retard (Hôtel Al Kasbah). Correction : « 1 », aligné sur Main.
- **S2** — Filtre « Matériel manquant 2 » : seul le Riad Fassi manque de matériel ; le 2 compte des articles dans une
  rangée de filtres qui compte des chantiers. Correction : « Matériel manquant 1 ».
- **S2** — Carte « Villa Bennani » : point VERT « Pose mer. 24 · Équipe Hamza » (= « tout va bien » selon la légende)
  alors que le client n'a pas confirmé (Fiche « en attente » ambre, Planning contour pointillé « Client à confirmer »).
  Correction : cercle ambre « Pose mer. 24, client à confirmer ».
- **S2** — Carte « Usine Atlas Plast » : « Matériel complet » alors que Materiel montre une demande ouverte de 3
  crochets de toit, en stock : 0. Correction : « Matériel : 3 crochets demandés » en ambre.
- **S2** — Carte « Hôtel Al Kasbah », pastille **K** (Équipe Karim) : Main dit Karim « Pas de chantier » aujourd'hui et
  le Planning ne remet pas Karim sur l'hôtel à son retour (voir Planning). Si l'équipe est bien Karim, il faut que les
  deux autres écrans le disent ; sinon changer la pastille. Correction : choisir et aligner les trois écrans.
- **S3** — Colonne « En cours » : un filet doré en haut sans explication (état porté par la couleur seule, et or hors
  de son rôle). Correction : retirer le filet ou écrire « cette semaine sur le toit » suffit déjà.
- **S3** — Filtre « Prêts à poser 2 » : voir l'incohérence Main / Planning (1 seul sans date).

## 4. Planning (semaine, 1440 × 900) — À RETOUCHER

Réussi : grille équipes × jours très claire, légende plein / pointillé / hachuré, charge de la semaine juste
(Hamza 4/6, Youssef 2/6 « congé ven. », Karim 0/6), un seul bouton doré pour le seul conflit.

- **S1** — Carte du conflit : « Passer le Riad Fassi à l'Équipe Karim dès son retour, **mardi 23** » ; la ligne météo
  du même écran annonce « Pluie · Fès 12° » ce mardi-là, et Main dit que le Riad Fassi « est à revoir » à cause de
  cette pluie. La solution proposée pose sous la pluie. Correction : proposer un jour sec (mer. 24 ou jeu. 25 pour
  Karim, libre) ou dire en clair « pluie annoncée ce jour-là ».
- **S1** — L'Hôtel Al Kasbah (En cours, en retard de 2 jours, première ligne de Main « Replanifier et prévenir »)
  n'apparaît nulle part : ni dans la grille, ni dans « À placer ». Le gérant qui vient replanifier ne le trouve pas.
  Correction : le mettre dans « À placer » (« en retard, à replanifier ») ou dans la ligne de son équipe.
- **S2** — Lun. 22, ligne Hamza : la carte « Riad Fassi — Fès » recouvre la carte « Usine Atlas Plast » et déborde
  du cadre rouge du conflit vers mardi ; « Jour 4 sur 4 » est à moitié caché (vu sur recadrage agrandi). Correction :
  empiler les deux cartes dans la case de lundi à l'intérieur du cadre rouge, le mardi en bande séparée.
- **S2** — Lun. 22, ligne Youssef : « Coopérative Agdal · Essai de débit », alors que Main met cet essai aujourd'hui
  (« mise en service du pompage · Essai de débit à faire ») et Chantiers « Mise en service aujourd'hui ». On ne sait
  pas quand l'essai a lieu. Correction : « Agdal · retour pour le contrôle » ou retirer si l'essai est d'aujourd'hui.
- **S3** — Ligne « Météo sur les sites » : une seule valeur par jour pour quatre villes ; seul mardi nomme Fès.
  Correction : « Météo à Fès, Casablanca… » au survol, ou n'afficher que les jours où un site est concerné.

## 5. Materiel (1440 × 900) — À RETOUCHER

Réussi : ordre des poses lisible, barre de progression + mot d'état (« À commander », « Complet », « En route »,
« Demande ») ; un seul bouton doré « Préparer la commande » avec « Vous relisez la commande avant tout envoi ».

- **S1** — Carte « À charger demain matin · sam. 20 : 60 panneaux · 4 rails » contre TelJournee « **À charger ce
  soir** : 60 panneaux, 4 rails ». Même chargement, deux moments. Correction : choisir un moment (le soir, si le
  départ du dépôt est à 07:30) et le dire pareil sur les deux écrans.
- **S2** — Carte chiffre « Manques à commander **2** articles » et bouton « Préparer la commande (**3** articles) » sur
  le même écran (le 3e est la demande de crochets d'Usine Atlas). Correction : carte « 3 articles à commander · 2 pour
  Riad Fassi, 1 pour Usine Atlas ».
- **S2** — Bandeau « 4 jours de pose » (Sam. 20, Lun. 22, Mer. 24, Jeu. 25) : il manque Mar. 23 (électricité du Riad
  Fassi, listée par Main et le Planning, avec les 2 articles manquants justement). Correction : ajouter « Mar. 23
  manque » ou titrer « jours de pose (hors électricité) ».
- **S3** — Ligne « Ferme Aït Lahcen », repère de date « après le 23 » dans une case pointillée identique à celle de
  « date à fixer » (Villa Idrissi) : deux sens, une seule forme. Correction : « liv. 23 » en case pleine ambre.

## 6. Reception (Villa Chraibi, tablette 1180 × 820) — À RETOUCHER

Réussi : quatre temps clairs (« Fait 6 sur 6 », « En cours · 1 notée », « 6 sur 7 · 1 manque », « À faire »), la
phrase « Une réserve n'empêche pas de signer », « 2 à envoyer » visible, un seul bouton doré.

- **S2** — Aucune date à l'écran (« Remis au client aujourd'hui », heures 11:40-11:52). Or Main, à 08:41 aujourd'hui,
  demande encore de « Fixer la réception » et le Planning la propose mer. 24 « client à confirmer » avec l'Équipe
  Youssef, qui est à Meknès aujourd'hui. On ne sait pas si cet écran se passe aujourd'hui ou le 24. Correction : date
  au bandeau (« mer. 24 déc. · Équipe Youssef »).
- **S3** — Deux gestes de signature : la case pointillée « Signer ici » et le bouton doré « Faire signer la
  réception » juste dessous. Correction : la case s'ouvre par le bouton, ou le bouton devient « Valider la signature »
  une fois la case remplie.

## 7. TelJournee (Hamza, 390 × 844) — À RETOUCHER

Réussi : « Maintenant » en grand avec 6/11, trois lignes à faire chiffrées (14, 5 restants, 96 sur 216 = Main),
« 3 à envoyer » en haut, action dorée dans la zone du pouce, « Il me manque du matériel » à part.

- **S1** — « À charger ce soir : 60 panneaux, 4 rails » contre Materiel « À charger demain matin » (voir Materiel).
- **S3** — « Demain · Usine Atlas Plast, jour 3 » : demain est un samedi (dimanche avec le calendrier réel) ; sans le
  jour nommé, le poseur ne voit pas qu'il travaille ce jour-là. Correction : « Samedi · Usine Atlas, jour 3 ».

## 8. TelIntervention (390 × 844) — À RETOUCHER

Réussi : déroulé en cinq temps avec l'étape courante ouverte, photos demandées en tuiles avec coche, « 1 à envoyer »,
cases de check-list de 48 px, numéros de série + « Scanner », phrase hors ligne en pied.

- **S2** — En-tête « Étape **3 sur 5** » : le mot « étape » est réservé aux sept étapes du chantier (brief règle 4 ;
  TelClient et Fiche disent « étape 3 sur 7 »). Pour l'Usine Atlas, qui est à l'étape « En cours » (4 sur 7), le
  poseur lit « Étape 3 sur 5 ». Correction : « Temps 3 sur 5 » ou « 3 / 5 aujourd'hui ».
- **S3** — Tuiles photo « Étiquettes » (pointillé épais, la suivante) et « Vue d'ensemble » (pointillé fin) : la
  différence ne tient qu'à l'épaisseur du trait. Correction : mot « suivante » sous l'icône de la tuile Étiquettes.

## 9. TelPhotos (fin de journée, 390 × 844) — À RETOUCHER

Réussi : bilan rempli par l'appli, choix des 3 photos par numéros 1-2-3 (forme + chiffre, pas seulement la couleur),
« Rien n'est perdu », action dorée unique et ce que reçoit le client écrit sous le bouton.

- **S1** — Bloc « Aujourd'hui » : « **96** panneaux posés ». 96 est le cumul des deux jours (Materiel « 96 / 216
  posés », Main « séries 96/216 » à 08:41) ; le compteur de séries est aussi à 96 au matin (TelJournee) et le soir
  (« Numéros de série : 96 relevés »), donc rien n'a été relevé dans la journée selon ces écrans. Correction :
  « 48 panneaux posés aujourd'hui · 96 sur 216 au total » et un compteur de séries du soir supérieur à celui du matin.

## 10. TelClient (page du client, 390 × 844) — À RETOUCHER

Réussi : une phrase, une date, qui vient et quand, un bouton doré « Confirmer cette date » + un lien de 52 px ;
documents téléchargeables, conseillère joignable par WhatsApp ; aucun prix d'achat ni marge (seul « Reçu de l'acompte,
18 600 DH », juste).

- **S1** — « mercredi 24 décembre » : le 24/12/2026 est un jeudi (défaut transversal ci-dessus), et c'est l'écran que
  voit le client.
- **S2** — Les sept étapes portent d'autres mots que partout ailleurs : « Devis signé · Matériel commandé · Pose
  planifiée · Pose · Mise en service · Réception avec vous · Dossier complet et garanties » au lieu de « Signé ·
  Matériel commandé · Planifié · En cours · Installé · Réceptionné · Clôturé » (règle 4 du brief). Le gérant qui ouvre
  « Ce que voit le client » depuis la Fiche lit d'autres étapes. Correction : garder les sept mots du brief et mettre
  l'explication simple en sous-ligne grise (« Planifié · votre pose est fixée »).

---

## Incohérences entre écrans

| Donnée | Écran A dit | Écran B dit |
|---|---|---|
| Jour de la semaine du 19/12/2026 et suivants | Tous : « Vendredi 19 », « Mer. 24 », « mercredi 24 décembre » | Calendrier réel : samedi 19, jeudi 24 (vérifié par Python) |
| Jeudi 25 | Main : « Rien de prévu » | Fiche, Planning, Materiel, TelClient : Villa Bennani, pose jour 2 |
| Chantiers prêts à poser sans date | Main : « 2 chantiers · date à fixer » | Planning « À placer » : 1 (Villa Idrissi) |
| Chantiers en retard | Main : « 2 en retard » ; Chantiers : filtre « En retard 2 » | Chantiers (cartes) : 1 seul (Hôtel Al Kasbah) |
| Équipe du Riad Fassi | Chantiers : pastille « Y » (Youssef) | Planning, Materiel : Équipe Hamza |
| Conflit Hamza lundi 22 | Planning : conflit, bouton doré | Main : absent de « À régler », lundi listé sans alerte |
| Hôtel Al Kasbah | Main : première action « Replanifier » ; Chantiers : équipe Karim | Planning : absent de la grille et de « À placer » ; Main : Karim « Pas de chantier » |
| Moment du chargement d'Usine Atlas | Materiel : « À charger demain matin » | TelJournee : « À charger ce soir » |
| Manques à commander | Materiel carte : 2 articles ; Chantiers filtre : « Matériel manquant 2 » | Materiel bouton : 3 articles ; chantiers concernés : 1 |
| Matériel d'Usine Atlas | Chantiers : « Matériel complet » | Materiel : 3 crochets demandés, en stock 0 |
| État de la Villa Bennani | Chantiers : point vert (« tout va bien ») | Fiche : « en attente » ambre ; Planning : « Client à confirmer » |
| Ce qui est à revoir mardi 23 à Fès | Main : « la pose » | Planning, brief : l'électricité (pose lundi) |
| Remède au conflit | Planning : Riad Fassi à Karim mardi 23 | Planning (météo) et Main : pluie à Fès mardi 23 |
| Essai de débit de la Coopérative Agdal | Main, Chantiers : aujourd'hui | Planning : lundi 22 |
| Panneaux posés « aujourd'hui » à Usine Atlas | TelPhotos : 96 | Materiel, Main : 96 au total sur 2 jours |
| Mot « étape » | Fiche, TelClient : étape 3 sur 7 | TelIntervention : Étape 3 sur 5 |
| Noms des étapes | Fiche, Chantiers : Planifié, En cours, Installé… | Main : « Commandé » ; TelClient : « Pose planifiée », « Mise en service »… |
| Couleur du retard | Chantiers : rouge brique + triangle | Main : or clair |
| Date de la réception Villa Chraibi | Reception : « aujourd'hui » (sans date) | Main : à fixer ; Planning : mer. 24, client à confirmer |

## Les 10 retouches qui comptent le plus (triées)

1. Corriger les jours de la semaine partout, brief compris (19/12/2026 = samedi) : reculer toutes les dates d'un jour
   pour garder « vendredi » comme jour affiché ; la page client dit aujourd'hui un mauvais jour de pose.
2. Main « Jeu. 25 » : remplacer « Rien de prévu » par « Villa Bennani, pose jour 2 ».
3. Planning : proposer au Riad Fassi un jour sans pluie (pas mardi 23) pour l'Équipe Karim.
4. Planning : faire apparaître l'Hôtel Al Kasbah (en retard, à replanifier), dans « À placer » ou sur la ligne de
   son équipe, et aligner l'équipe sur Chantiers et Main.
5. Un seul compte « en retard » : 1 (Main bandeau et filtre de Chantiers).
6. Chantiers : pastille « H » sur le Riad Fassi.
7. Main « À régler » : ajouter le conflit de l'Équipe Hamza lundi 22.
8. « Prêts à poser » : un seul sens et un seul chiffre sur Main, Chantiers et Planning (1 sans date).
9. Chargement d'Usine Atlas : « ce soir » ou « demain matin », le même sur Materiel et TelJournee ; et Materiel
   « 2 articles » / « 3 articles » réconciliés.
10. TelPhotos « 96 panneaux posés » aujourd'hui → chiffre du jour + cumul ; puis les mots d'étape (Main
    « Commandé », TelClient, TelIntervention « Étape 3 sur 5 ») ramenés aux sept mots du brief.

## Non vérifié

- Le rendu des polices (les captures sont prises telles quelles ; je n'ai pas rejoué le rendu des sources).
- Les contrastes n'ont pas été mesurés au pixel ; aucun gris plus clair que `#656b8c` n'a été repéré à l'œil sur fond
  blanc, mais ce n'est pas une mesure.
- Le solde de la Villa Chraibi (24 300 DH, Reception) ne se recoupe avec aucun autre écran (Chantiers donne 36 800 DH
  pour toute la colonne Installé) : ni confirmé ni contredit.
