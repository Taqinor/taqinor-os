# Tous les chantiers (`/chantiers`) — verdict du tour 5

Relecteur neuf, 24/12/2026, pile locale, 1440×900. Tête 5ff2fc0376 : le dossier de code servi porte ce numéro et l'écran servi
est identique au dernier construit ; aucun numéro de version n'est lisible dans la page elle-même.
Profils : demo_admin, rev_directeur, rev_responsable, rev_adminventes, rev_technicien, rev_commercial.
Captures : `lot3/preuve-5/Chantiers-*.png` (abrégées `-nom.png`).

## Verdict : PROCHE

La forme est celle de la maquette (`-cote-a-cote.png`) et aucun défaut majeur ne reste. Deux points moyens fermables par le code
et un point moyen qui attend Reda empêchent FIDÈLE.

## Ce qui sépare de FIDÈLE

| Id | Gravité | Constat | Preuve | Fermable |
|---|---|---|---|---|
| C5-1 (suite de C4-7) | moyen | **La recherche promet le numéro de série et ne trouve pas ceux relevés sur le chantier.** `SN-ATLAS-0001`, relevé sur Usine Atlas Plast (96 sur 222), donne « 0 affiché », pour demo_admin et pour le technicien de ce chantier. Seuls les appareils du parc posé sont cherchés. Aucun ne porte de numéro parmi ceux que j'ai vus : le cas qui devrait marcher n'a pas pu être constaté | `-recherche-serie-fin.png`, `-serie-technicien.png` ; numéro lu dans la réponse de l'écran « Sur le toit » | fermable par le code |
| C5-2 (C4-5) | moyen | **Dialogue « Passer outre »** : toujours un seul bloc (8 lignes pour un pas refusé), la trace dite deux fois (« historique du chantier », « journal d'activité »), le conseil à l'équipe (« Créez le bon… ») mêlé à la question, le titre à 1 px du bord haut contre 20 px sur les côtés | `-un-pas-refus.png`, `-recul-deux-2-motif.png` | fermable par le code |
| C5-3 (C4-6) | moyen | **École Al Manar** : « Livraison du matériel à encaisser » ; maquette « 1 réserve ouverte ». La réserve est dans le fil de la fiche, ni la carte ni l'en-tête ne la disent | `-reel-demo_admin.png`, `-fiche-77.png` | demande une décision de Reda : la réserve passe-t-elle avant l'argent, ou en seconde ligne ? |
| C5-4 | mineur | **Kasbah** : « En retard de 2 jours » ; la maquette ajoute « reprise mar. 22 ». La journée suivante est connue (Aujourd'hui : dim. 27, jour 3) | `-reel-demo_admin.png`, `-aujourdhui.png` | fermable par le code |
| C5-5 | mineur | **Texte de la recherche coupé** : le dernier « e » de « numéro de série » est rogné. Entier dans la maquette et sur Aujourd'hui | `-reel-demo_admin.png` contre `-aujourdhui.png` | fermable par le code |
| C5-6 | mineur | **Faux vide** : « Mes chantiers » puis « Tous » cliqués vite : « 13 chantiers en cours », colonnes 3/1/3/2/2/2, aucune carte et « Aucun chantier pour le moment. » Vu deux fois, 0,6 s mesurée la seconde. Quand « Mes chantiers » est vide, « Tous » efface aussi tout le cadre (pastilles, recherche) de 0,5 à 3,4 s | `-faux-vide.png`, `-refus-pas-rev_adminventes.png`, `-retour-tous-2.png` | fermable par le code |
| C5-7 (reste de C4-3) | mineur | **Commercial** : une pastille « 0 » seule, sans titre, au-dessus de la phrase d'accueil | `-reel-rev_commercial.png` | fermable par le code |
| C5-8 (C4-9) | mineur | La fiche dit « Industriel / Commercial » et « Agricole (pompage) », la carte « Professionnel » et « Pompage agricole » | `-fiche-72.png`, `-fiche-74.png` | fermable par le code |
| C5-9 (C4-9) | forme | « Professionnel » au lieu de « Commerce » ou « Industrie » ; pompage en kWc au lieu de CV | `-cote-a-cote.png` | demande une décision de Reda : ajouter ces deux données au chantier ? |
| C5-10 (C4-8) | forme | Lien « Tableau complet » au pied, absent de la maquette. Il ouvre l'ancien tableau (export, calendrier) | `-tableau-complet.png` | demande une décision de Reda : le garder là ? |

Hors maquette, mineur, par le code : client et ville ensemble (« kasbah marrakech ») ne trouvent rien, alors que chacun marche.

## Points du tour 4

| Point | Sort | Vu à l'écran |
|---|---|---|
| C4-1 Kasbah en retard montré vert | RÉGLÉ | carte rouge « En retard de 2 jours », pastille 1, filtre 1, rouge en Liste et dans la fiche, « 1 en retard » sur Aujourd'hui. Reste C5-4 |
| C4-2 saut du Directeur sans motif | RÉGLÉ | champ « Motif (obligatoire) », bouton inactif sans motif ; Villa El Amrani passée de Signé à Planifié, motif dans le fil |
| C4-3 Commercial sans sortie | RÉGLÉ | en-tête, rail (Chantiers, Matériel, Parc posé, Plus) ; Matériel et Parc posé ouvrent, « Plus » propose « Toutes les applications ». Reste C5-7 |
| C4-4 « À l'heure » vert pendant le chargement | RÉGLÉ | réponse ralentie de 2,5 s exprès : « Chargement… » neutre, puis l'état de la carte (Omar Tazi, Riad Fassi) ; Kasbah juste une fois chargée |
| C4-5 dialogue « Passer outre » | NON FAIT | seul le champ de motif est arrivé : C5-2 |
| C4-6 réserve de l'École Al Manar | NON FAIT | C5-3 |
| C4-7 numéro de série | PARTIEL | le texte est celui de la maquette, mais coupé, et le numéro relevé ne trouve rien : C5-1, C5-5 |
| C4-8 « Tableau complet » | NON FAIT | C5-10 |
| C4-9 type et puissance | NON FAIT | C5-8, C5-9 |
| C4-10 carte sans état après un glisser | RÉGLÉ | « Mise à jour… », puis carte et totaux justes en 0,8 s environ |

Total : 5 RÉGLÉ, 1 PARTIEL, 4 NON FAIT, 0 RÉGRESSION. Le point H2 du tour 3 (fiche 77 réceptionnée, « Prêt à poser ? 3 sur 4 »,
« équipe à choisir ») est toujours là ; il relève de l'écran Fiche.

## Contre-vérifications demandées

| Demande | Résultat |
|---|---|
| Kasbah n'est plus vert | tenu |
| « à régler » dit AUSSI « Sans nouvelle, N jours » | **non vu en réel** : aucun des 13 chantiers n'atteint 7 jours, le semis datant du jour. SIMULE dans mon navigateur seulement (9 jours injectés, `-SIMULE-sans-nouvelle.png`) : la ligne s'ajoute sous le rouge sans coupe ni débordement. Cela ne prouve pas la règle du serveur |
| Le Directeur recule de deux étapes | tenu : Planifié vers Signé, motif exigé, inscrit au fil |
| « Matériel manquant » suit le badge | tenu : pastille 1, liste 1 (Riad Fassi), rail 1 |
| En-tête vu par le Commercial | tenu, sauf la pastille « 0 » |

## Tâche de fidélité ACHT1400 : NON TENUE

Tenu à l'écran : recherche de 40 px, titre et têtes sous filtre et recherche, vue Liste dans le cadre, vue Carte, aucun texte de
carte coupé. Non tenu : la seconde ligne « Sans nouvelle » n'est pas constatable sans une donnée de 7 jours, et le verdict reste
PROCHE avec des écarts nommés.

## Autres gestes vérifiés

- Responsable : un pas refusé, un seul bandeau et « Fermer » ; deux pas en arrière refusés en une phrase, sans requête.
- Administratrice des ventes : le glisser n'a envoyé aucune requête ; la phrase « Glisser une carte » n'est pas affichée.
- Total des colonnes : 1 331 920 DH, le même qu'Aujourd'hui. « Prêts à poser » : 0 des deux côtés.
- « Mes chantiers » : 9 pour demo_admin, 1 pour le technicien, 0 avec une phrase claire pour les trois autres.

## À ne pas casser

La forme des colonnes et des cartes, les phrases courtes, le motif obligatoire, le bandeau unique du Responsable, la recherche sans
accents, « N affichés sur 13 » et « dus sur l'étape », les vues Liste et Carte, « Chargement… » neutre dans la fiche.

## À vérifier

- La page du technicien a planté une fois dans mon navigateur en ouvrant le chantier 73 ; rejouée, elle s'ouvre. Cause inconnue.

## Pas essayé

Dépôt au clavier, mode sombre, téléphone, autres largeurs, tableau du Commercial avec des chantiers (son compte est vide), saut vers
Installé ou plus loin (effets sur le stock et le parc), recherche d'un appareil du parc portant un vrai numéro.

## Données changées

Villa El Amrani (78) : Signé, Planifié, puis Signé, par rev_directeur, motif « Essai de relecture, tour 5 ». Tableau et totaux
identiques avant et après. Restent 7 lignes dans son fil. Les autres essais ont été refusés et n'ont rien changé.
