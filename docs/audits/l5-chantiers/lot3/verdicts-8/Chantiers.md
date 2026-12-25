# Tous les chantiers (`/chantiers`) — verdict du tour 8

Relecteur neuf, 24/12/2026, 14 h 59 à 15 h 20 (heure de la pile), pile locale, 1440×900, tête servie `af9c55eb5` (l'écran servi
est identique à la construction de 14 h 30). Les commits plus récents de la branche ne sont pas dans la pile : non jugés.
Profils : rev_directeur, rev_responsable, rev_adminventes, rev_technicien (Hamza), rev_technicien2, rev_commercial.
Captures : `lot3/preuve-8/Chantiers-*.png` (abrégées `-nom.png`).

## Verdict : PROCHE

La forme est celle de la maquette (`-cote-a-cote.png`). Le point majeur du tour 7 est fermé. Aucun majeur. Il reste trois points
moyens, tous fermables par le code.

## Points rejoués en premier

| Demande | Résultat |
|---|---|
| Recherche `SN-ATLAS-0001` | **non tenu** : 0 résultat (C5-1) |
| Nombre de chantiers de Hamza | **non tenu** : 1 affiché, 4 chantiers à son Planning sur deux semaines (C7-1) |
| « Prêts à poser » face à « Aujourd'hui » | **non tenu** : 0 au tableau, 1 à l'accueil, pour le Directeur, le Responsable et l'Administratrice des ventes (C8-1). Hamza : 0 et 0 |

## Ce qui sépare de FIDÈLE

| Id | Gravité | Constat | Preuve | Fermable |
|---|---|---|---|---|
| C5-1 | moyen | **La recherche promet le numéro de série et ne le trouve pas.** `SN-ATLAS-0001` et `sn-atlas-0096` : « 0 affiché sur 15 » (Directeur, Responsable, Administratrice des ventes), « 0 affiché sur 1 » (Hamza). Le numéro existe : je l'ai lu dans l'onglet « N° série » de la pose d'Usine Atlas Plast. Attendu : la carte Atlas | `-recherche-SNATLAS0001-rev_directeur.png`, `-intervention4-series-rev_technicien.png` | fermable par le code |
| C7-1 | moyen | **Le technicien ne voit qu'un de ses chantiers.** Tableau de Hamza : « 1 chantier en cours » ; « Mes chantiers » : « 1 affiché sur 1 » (Atlas). Son Planning lui montre aussi Omar Tazi (jeudi 24), Riad Fassi (samedi 26), puis Youssef Bennani (28 et 29) sur son équipe. « Ma journée » lui annonce Omar Tazi pour aujourd'hui, et les fiches d'Omar Tazi et de Riad Fassi s'ouvrent pour lui | `-filtre-Meschantiers-rev_technicien.png`, `-planning-rev_technicien.png`, `-planning-suivante-rev_technicien.png`, `-majournee-rev_technicien.png`, `-fiche-68-rev_technicien.png` | fermable par le code |
| C8-1 | moyen (nouveau) | **« Prêts à poser » se contredit.** Pastille 0, et filtre « 0 affiché sur 15 ». « Aujourd'hui », même profil, même minute ou presque : « 1 chantier, Villa Idrissi : matériel complet, acompte reçu, date de pose à fixer ». La maquette compte Idrissi (pastille 1). Qui clique la pastille pour placer une pose ne trouve rien | `-filtre-Pretsaposer-rev_directeur.png`, `-accueil-rev_directeur.png` | fermable par le code |
| C5-4 | mineur | **Kasbah** : « En retard de 2 jours », sans jour de reprise ; la maquette le donne (« reprise mar. 22 »). Son fil dit « reprise prévue mardi », « Aujourd'hui » le place dimanche 27 | `-reel-rev_directeur.png`, `-fiche-72-rev_directeur.png`, `-accueil-rev_directeur.png` | fermable par le code |
| C8-2 | mineur (nouveau) | **Phrase coupée** sur Idrissi et Bennani : « … dossier réseau à… ». On ne sait pas ce qu'il faut faire du dossier. La Liste dit la phrase entière. Aucune phrase d'état n'était coupée au tour 7 | `-idrissi-survol.png`, `-vue-Liste.png` | fermable par le code |
| C7-2 (reste) | forme | « Industriel / Com…    · 16 kWc » : mot coupé puis un trou avant le point, sur 4 cartes | `-zoom-cartes.png` | fermable par le code ; disparaît si C5-9 est accepté |
| C5-9 | forme | « Industriel / Commercial » au lieu de « Commerce » ou « Industrie » ; pompage en kWc au lieu de CV | `-cote-a-cote.png` | demande une décision de Reda |
| C5-10 | forme | Lien « Tableau complet » au pied, absent de la maquette | `-cote-a-cote.png` | demande une décision de Reda |
| D8 | forme, déjà connu | Bouton « Nouveau chantier » de la maquette absent, même pour le Directeur (réservé, ACHT1905) | `-cote-a-cote.png` | demande une décision de Reda |

## Points du tour 7

| Point | Sort | Vu à l'écran |
|---|---|---|
| C6-1 contact refusé, Administratrice des ventes (majeur) | PARTIEL | Le danger est fermé : « Appeler » et « WhatsApp » grisés sur la fiche 81. Le reste est une affaire de mots : elle lit « Vérification du contact impossible avec votre profil… », aussi sur la 82, que le Directeur et le Responsable peuvent appeler. Suivi dans `Fiche.md` (T8-1) |
| C5-1 numéro de série | NON FAIT | ci-dessus |
| C6-2 dossier réseau qui cache l'action du jour | RÉGLÉ | Bennani « Pose lun. 28 déc., client à confirmer, … » ; Idrissi « Matériel complet, date de pose à fixer, … ». Il en reste la coupure C8-2 |
| C7-1 chantiers du technicien | NON FAIT | ci-dessus |
| C5-4 reprise de Kasbah | NON FAIT | ci-dessus |
| C5-11 « kasbah marrakech » | RÉGLÉ | 1 résultat, Hôtel Al Kasbah (Directeur, Responsable, Administratrice des ventes) |
| C7-2 type sur deux lignes | PARTIEL | une seule ligne, mais mot coupé |
| C5-9 Commerce, Industrie, CV | NON FAIT | attend Reda |
| C5-10 « Tableau complet » | NON FAIT | attend Reda |

Total : 2 RÉGLÉ, 2 PARTIEL, 5 NON FAIT (dont 2 attendent Reda), 0 RÉGRESSION. Points réglés avant et rejoués, qui tiennent :
réserves sur la carte (Chraibi 2, École Al Manar 1), dialogue court du pas refusé (`-un-pas-dialogue.png`), « Passage à « Planifié »
en cours… » (`-saut-avant-en-cours.png`), cadre qui reste pendant le chargement (`-pendant-chargement.png`).

## Tâche de fidélité ACHT1400 : NON TENUE À L'ÉCRAN

Positions, colonnes et couleurs sont tenues. Le verdict reste PROCHE, avec trois points moyens (C5-1, C7-1, C8-1).

## Autres gestes vérifiés

- Directeur : saut de deux étapes et recul de deux étapes, motif obligatoire, inscrits au fil (`-fiche-78-fil.png`). Annuler laisse la carte à « Signé ».
- Responsable : pas refusé avec la cause et la marche à suivre (`-refus-pas-rev_responsable.png`) ; deux étapes en arrière refusées en une phrase (`-refus-recul-rev_responsable.png`).
- Administratrice des ventes : le glisser n'envoie rien, et la phrase « Glisser une carte » n'est pas affichée.
- « En retard » : Kasbah. « Matériel manquant » : Riad Fassi, 1 comme le badge du menu. Les montants des six colonnes font 1 384 420 DH, le même nombre que « Aujourd'hui ».
- Chantier 82 : « Acompte attendu », puis « Client sans nouvelle depuis 9 jours ». Carte du 81 : aucun contact proposé.
- Second technicien : 0 chantier, et son Planning dit « rattaché à aucune équipe » : cohérent. Commercial : « Aucun chantier issu de vos devis pour l'instant. » Techniciens : aucun montant sur le tableau.

## À ne pas casser

Forme des colonnes et des cartes, seconde ligne (réserves, client sans nouvelle), action du jour en tête de phrase, dialogue avec
motif obligatoire, bandeau unique du Responsable, « N affiché sur 15 », recherche par nom et ville.

## À vérifier

- Onglet « N° série » d'une pose (autre écran) : 2,5 s après le clic il disait encore « 96/222 relevés » et « Aucun relevé. » ; la liste est arrivée ensuite. Vu une fois.
- Vue Carte : fond gris, un seul repère, 14 chantiers sans position (`-vue-Carte.png`). Le fond gris vient peut-être de l'absence d'internet sur la pile.

## Pas essayé

Dépôt au clavier, mode sombre, téléphone, autres largeurs, tableau du Commercial avec des chantiers, saut vers Installé ou plus
loin, liens « Appeler » et « WhatsApp » (non cliqués, exprès).

## Données changées

- Villa El Amrani (78) : Signé, Planifié, puis Signé, par rev_directeur à 15 h 13, motif « Essai de relecture, tour 8 ». Étape,
  nombres et totaux identiques avant et après, relus à 15 h 19. Restent 6 lignes dans son fil.
- L'écran a écrit lui-même une ligne d'usage et l'enregistrement du navigateur pour rev_commercial.
- La réserve d'Atlas apparue puis partie, et la date de Bennani passée au 30 puis revenue au 28, ne viennent pas de moi.
