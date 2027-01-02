# Verdict des maquettes Reporting (vérificateur neuf, lecture seule)

Méthode : § 6 et § 7 de `SYNTHESE.md`, les 20 captures regardées, code HTML/JS des 5 maquettes lu, puis mesure Chromium
(5 écrans × 1440 × 900 et 390 × 844 × clair et sombre) : tailles calculées, contraste du texte, cibles, débordement, menu
visible, et les chiffres en changeant de période. Aucune exigence n'est jugée sur le produit : ce sont des maquettes.
Captures : `captures/NN-{bureau-clair-page,bureau-sombre,telephone-clair-page,telephone-sombre}.png` (NN = écran).

**Comptes (34 exigences gardées)** : tenue 18, en partie 9, non tenue 1, hors maquette 6.

## Exigences

| id | verdict | écran / capture | preuve |
|---|---|---|---|
| F1 | tenue | 01 bureau-clair | Les 7 chiffres, « À traiter » et le verdict « à surveiller » sur une page (chiffres au-dessus de 430 px) ; la portée par rôle ne se voit pas. |
| F2 | en partie | 01, 02 | « Voir les N … » ouvre un volet avec même période et total (`volet()`) ; « 3 relances en retard » n'ouvre rien (`data-noop`) ; le retard ouvre un volet, pas la Balance âgée, qui donne d'autres montants. |
| F3 | non tenue | 01, 03, 04 | « À encaisser, TTC » au 10/01 : 665 880 (01) contre 689 836 (04) ; au 31/12 : 734 200 (01), 704 084 (04), 399 460 (03). |
| F4 | hors maquette | aucun | Libellés transitoires, remplacés par F5 ; « Factures payées » absent des 5 fichiers (grep). |
| F5 | tenue | 01 | Définition « Argent reçu sur la période, rangé au jour du paiement », « TTC, du 1er au 10 janvier ». |
| F6 | hors maquette | 01, 02 | Calcul serveur ; seules les définitions disent « version en vigueur ». Aucun cas « signé puis nouvelle version » montré. |
| F7 | tenue | 03 bureau-clair | Un écran, menu puis un bouton ; 4 pièces, mois clos proposé, ICE et mode dans le volet Encaissements. TVA « à confirmer » ; contradiction de montants comptée en F3. |
| F8 | hors maquette | 03, 04 | Contenu des fichiers non produit ; seule la période dans le nom se voit. La coupure annoncée (« 5 000 sur 7 200 ») n'est montrée nulle part. |
| F9 | tenue | 04 | « Arrêté au … » ; filtre 31-60 → `balance-agee_2027-01-10_31-60-jours.xlsx · résumé et détail par facture, avec ICE` (mesuré). |
| F10 | en partie | 02 | Périodes et liste présentes, « Mois dernier » en 2 clics ; l'objectif reste « Toujours le mois en cours » (pas de cible/reste pour la période choisie) ; « trimestre » = seulement le dernier. |
| F11 | tenue | 05 bureau-clair | « heure du Maroc », période couverte, « Rien à envoyer », « Échec … Vous avez été prévenu », « Programmer un envoi ». Voir défaut 05-1 (portée). |
| F12 | tenue | 01 | « Du 1er au 10 janvier 2027, comparé du 1er au 10 décembre 2026 » ; choix « an dernier ». |
| F13 | hors maquette | 04 | Défaut serveur (la liste de 04 est bien triée en nombres). |
| F14 | hors maquette | aucun | Droits serveur. |
| F15 | hors maquette | aucun | Droits serveur. |
| S1 | en partie | 01-05 | 01/02 : taxe, période, bulle ⓘ. 03 et 04 : aucune ⓘ (`info()` défini en 04, jamais appelé) ; « en retard : 105 600 MAD » (03) et « Fichier : 272 440 MAD » sans TTC. |
| S2 | tenue | 01, 02 | Une période en haut, effet immédiat, gardée dans l'adresse ; les blocs qui ne la suivent pas l'écrivent. |
| S3 | tenue | 01-05 « États » | Chargement, vide expliqué, erreur avec « Réessayer », rempli, sans 0 ; montrés en échantillons, pas sur chaque bloc. |
| S4 | tenue | 03, 04 | « L'export n'a pas pu être fait. Réessayez. » |
| S5 | en partie | 5 téléphones | Une colonne, 0 débordement, 0 cible sous 24 px, tableaux empilés ; mais AUCUNE navigation (voir défaut T-1). |
| S6 | tenue | menu des 5 | Aucune entrée « Configuration des tableaux de bord » ; le retrait de la route n'est pas prouvable ici. |
| S7 | en partie | 01, 03, 04, 05 | Créances et « Depuis quand attend-on l'argent ? » sur 01 et 04 avec des données différentes, plus la balance dans 03 ; menu sans icônes ; « Rapports » / « Mes rapports ». |
| S8 | tenue | 05 | Libellés français, dialogue « Supprimer cet envoi ? », destinataires cochés par nom. |
| S9 | tenue | 01, 02 | Écart en valeur, %, « favorable/défavorable » ; « contre 2 » sans % sur petite base ; chantiers neutres. |
| S10 | tenue | 5 bureaux | « À jour au 10/01 à 08:12 » ; le formulaire d'envoi dit que l'e-mail écrit l'heure du calcul. |
| S12 | tenue | 03, 04 « Sans droit » | Bouton grisé avec la raison. |
| S13 | tenue | 5 | Lien « Ancien écran » (inactif dans la maquette). |
| B1 | en partie | 01, 02, 04 | Carte commune sur 01/02 ; 04 a un total en ligne (`.rg-total`), 02 un troisième format (`.rg-goal-nums`), 03 des totaux en cellules. |
| B2 | tenue | 5 | « MAD » partout (0 « DH »), 0 décimale, montants à droite ; le détail balance de 03 écrit des nombres sans MAD et « 0 », 04 écrit « — ». |
| B3 | en partie | 01, 04 | Fond neutre, état toujours accompagné d'un mot ; les deux courbes de 01 ne se distinguent que par la teinte (contraste entre elles 1,17 clair, 1,33 sombre) ; or utilisé sur barres d'âge et objectif, hors des 3 usages de `LANGAGE.md`. |
| B4 | tenue | 01, 02, 04 | Titres en questions, barres depuis zéro, courbe pour l'évolution, 2 séries au plus. |
| B5 | en partie | 5 | En-tête différent (segments, liste déroulante, bouton primaire) ; 4 variantes de tableau (`rg-todo`, `rg-stack-m`, `rg-bal`, `rg-list`) ; lignes visibles comparées à l'ancien : non mesurées. |
| B6 | tenue | 5 | Tailles calculées mesurées : 12, 14, 24 px seulement. |
| B7 | en partie | 5 | Texte : 0 élément sous 4,5:1. Bords de boutons et champs (`--input`) à environ 1,3:1 ; les séries du graphique, voir B3. |

## Défauts transversaux (du plus gênant au moins gênant)

- T-1. Sous 1100 px le menu est supprimé (`.rg-nav{display:none}`) sans rien à la place : 0 lien de navigation visible à 390 px sur les 5 écrans.
- T-2. Mêmes mots, mêmes dates, montants différents entre maquettes (F3) : « dont en retard » au 10/01 = 223 440 (01) ou 513 844 (04) ; tranches d'âge sans rapport. Encaissé de décembre : 689 240 (01, « Mois dernier ») ou 272 440 (03). CA facturé HT de décembre : 706 666 (01) ou 412 500 (03). Quatre registres inventés : il en faut un seul.
- T-3. Les mêmes 6 devis envoyés de janvier valent 652 000 HT pour la société (782 400 TTC, 01) et 503 000 HT pour une seule commerciale (02) ; « Devis signés » est en TTC sur 01, son argent en HT sur 02 ; 02 ne dit pas de qui sont les chiffres en tête de page (seulement dans les bulles et volets).
- T-4. Deux vocabulaires : « Pas échu / 1 à 30 j » (03) contre « Pas encore échu / 1 à 30 jours » (04) ; `balance-agee_au-2026-12-31` (03) contre `balance-agee_2027-01-10` (04) ; clients « Agri Démo SARL » (03) contre « Ferme, Berrechid » (01, 02, 04) ; des « Maison/Villa » ont un ICE (04) quand 03 dit les particuliers sans ICE ; « chiffres d'exemple » / « données d'exemple ».

## Défauts par écran

**01 Le regard du matin**
1. La carte « À encaisser » et le bloc d'âge contredisent la Balance âgée vers laquelle le § 7 les envoie (T-2).
2. Courbe : deux séries distinguées par la seule couleur .
3. Téléphone : 7 cartes avant « À traiter » ; le montant en retard se lit dès la 2e carte, le détail des dossiers seulement après les 7.

**02 Mes chiffres**
1. « À ce rythme, janvier finirait vers 276 000 MAD HT » : estimation qu'aucune exigence ne demande, tirée de 2 devis sur 10 jours calendaires ; à retirer ou à faire décider.
2. Objectif figé sur janvier même quand la page est sur « Mois dernier ».
3. Téléphone : les libellés « Réalisé / Cible / Reste » sont calés en bas de ligne, loin de gros montants collés les uns aux autres.
4. Bureau : bas des deux blocs non alignés (objectif, relances).

**03 Rapports et paquet comptable**
1. La balance du paquet (399 460, dont 105 600 en retard) ne se retrouve pas sur 04 au même arrêté (704 084, dont 503 684) ; « Ouvrir » Balance âgée mène à 04 sans la date (arrive sur aujourd'hui).
2. Aucune définition au toucher ; taxe absente sur certains contrôles.
3. « Chiffres par commerciale — Qui a envoyé et signé quoi ? » : pas un classement, mais rien ne dit que chacune n'y voit que les siens.
4. Carte « Erreur de lecture » : « Réessayer » ne fait rien.

**04 Balance âgée**
1. Total et tranches incompatibles avec 01 et 03 (T-2).
2. Pas de définition ⓘ ; total présenté autrement que les cartes des autres écrans.
3. L'état « Vide » cite le 31 août 2026, date que le sélecteur refuse (`MIN` = 01/09/2026) ; les états d'export affichent « au 31/12/2026 » sur une page au 10/01.
4. Bureau : le nom du fichier et le bouton d'export flottent au-dessus du tableau, détachés de « Qui doit quoi ».

**05 Envois programmés et mes rapports**
1. DÉCISION FONDATEUR : « Ventes de la semaine » (« Devis envoyés et signés, par commercial ») part à Karim et Salma, tous deux commerciaux : chacun reçoit les chiffres de l'autre. Le formulaire laisse cocher n'importe qui, sans rappel de portée.
2. Le dernier envoi n'écrit la période couverte que dans « Historique » ; la colonne « Rapport et période couverte » ne montre que la prochaine.
3. « À jour au 10/01 à 08:12 » n'a pas d'objet sur une liste d'envois.
4. Bureau : le filet du menu s'arrête à 860 px, avant le bas de page (captures claire et sombre).

## Interdits fondateur

- Classement de personnes : aucun vu. Note unique : aucune (le mot « à surveiller » vient du contrôle du suivi, prévu par F1). Prix d'achat et marge : aucun (grep). Commission : emplacement en commentaire seulement (02).
- Montant d'un collègue : risque réel sur 05 (défaut 05-1) ; 02 est tenu (« Seulement vos dossiers »).

## Mots d'ambiance

- **Calme** : tenu. Fond neutre, peu de couleur, aucune alerte pour une variation ; réserve : grandes barres or sur 04, « défavorable » rouge répété trois fois sur 01.
- **Net** : en partie. Une valeur, une unité, une définition sur 01/02 ; pas de définition sur 03/04.
- **Compact** : tenu au bureau (l'essentiel de 01 en un écran) ; moins au téléphone (01 fait environ 3 150 px). La comparaison avec les écrans actuels n'a pas été mesurée.
- **Fiable** : NON tenu. Les volets recoupent leur carte et l'heure est écrite, mais d'un écran à l'autre le même chiffre change (T-2, T-3).
- **Sobre** : tenu. Ni jauge, ni dégradé, ni illustration, ni ombre.

## Non couvert

Volets de détail et formulaire d'envoi lus dans le code mais non capturés ; périodes « Libre » et « Trimestre » non mesurées ; lecteur d'écran, clavier et captures en niveaux de gris non testés ; aucun fichier d'export réel.

## Corrections du 01/01/2027

Mesures : Chromium par Playwright, 5 écrans, 390 et 1440 px, clair et sombre, 0 erreur JS, 12 / 14 / 24 px seulement hors bandeau,
contraste du texte au moins 5,14:1. Les tableaux ci-dessus décrivent l'état AVANT correction ; aucun relecteur neuf n'est repassé.

| défaut | suite | mesure |
|---|---|---|
| F3, T-2, 01-1, 03-1, 04-1 : montants différents | corrigé : un jeu d'exemple commun (voir `LANGAGE.md`) | À encaisser TTC 689 836 au 10/01 (01, 03 janvier, 04) et 704 084 au 31/12 (01, 03, 04), tranches égales entre 01 et 04 ; retard 513 844 et 503 684 ; encaissé de décembre 236 400 (01, 03) ; CA HT 351 400 (01, 03) ; chaque volet de 01 égale sa carte |
| T-3 : devis société et commerciale | corrigé : 02 est une partie de 01 | janvier : envoyés 11 / 948 000 HT (société), 6 / 503 000 HT (Salma) ; signés 2 / 89 000 HT ; 0 devis absent ou de montant différent ; 02 nomme Salma en tête et donne HT et TTC |
| 05-1, interdit « montant d'un collègue » | corrigé | « Ventes de la semaine » part à Youssef seul ; envoi « Mes chiffres » vers Karim et Salma, chacun les siens ; cases grisées selon le rapport ; règle écrite dans le formulaire |
| T-1, S5 : pas de navigation sous 1100 px | corrigé : barre compacte sur 2 lignes | à 390 px : 5 liens visibles (au moins 24 px de haut) et débordement de page 0 sur les 5 écrans |
| S1, 03-2, 04-2 : HT/TTC et définitions | corrigé (un tableau ou un bloc peut dire « Montants TTC » une fois pour ses colonnes) | bulles ouvertes au clic : 01 (8), 02 (6), 03 (4), 04 (1) |
| T-4 : mots et fichiers | corrigé | tranches et clients identiques ; particuliers sans ICE ; `balance-agee_au-AAAA-MM-JJ.xlsx` en 03 et 04 ; « chiffres d'exemple » |
| F2 : relances et retard | corrigé | « 3 relances en retard » ouvre 3 dossiers ; le volet « À encaisser » mène à la Balance âgée à la même date ; « Ouvrir » de 03 passe la date (704 084) |
| 01-2, B3 : deux courbes par la seule teinte | corrigé | comparaison en tirets, légende en tirets |
| 02-1 : estimation non demandée | retirée | |
| 02-2, F10 : objectif figé | en partie | suit « Ce mois » et « Mois dernier » ; « Trimestre » et « Libre » restent sur le mois en cours |
| 03-3, 03-4, 04-3, 05-2 | corrigé | portée écrite ; « Réessayer » réagit ; état vide possible et dates d'export au 10/01 ; période du dernier envoi écrite |
| 01-3 : « À traiter » après 7 cartes au téléphone | laissé | changerait l'ordre de F1 : à décider |
| 02-3, 02-4, 04-4, 05-3, 05-4 : alignements, heure sur 05, filet du menu | laissés | cosmétique, ou heure demandée par S10 |
| B1, B5, B7 ; or des barres hors des 3 usages | laissés | touchent le langage visuel, non changé dans cette passe |

## Mise à jour d'après les pages lues (01/01/2027)

Mesures : un script Playwright, 5 pages en parallèle, 1440 × 900 et 390 × 844, clair et sombre : 0 échec, 0 erreur JS, débordement 0,
3 tailles de texte hors bandeau, contraste du texte au moins 5,14:1. Aucun relecteur neuf n'est repassé.

| exigence | suite | mesure |
|---|---|---|
| F1, S17, S14 | fait : familles Ventes, Argent, Chantiers, même ordre aux deux largeurs | 7 cartes, bas le plus bas à 510 px sur 900 ; 1280 et 1920 non mesurés |
| F23 | fait sur le mois (ligne de total sur 01 et 02) ; totaux du jour et de la semaine laissés | bas de la ligne à 322 px sur 844 |
| F24 | fait : « Qui relancer ? » remplace le groupe « Impayés en retard » de « À traiter » | 5 plus gros sur 8 clients, total 513 844 ; montants par client égaux à 04 ; numéros fictifs |
| S15 | fait : état « 1er du mois » sur 01 et 02 | « Voir décembre » passe à « Mois dernier » ; horloge au 1er janvier non simulée |
| S16, B11 | fait (déjà en place, vérifié) ; 03 et 05 n'ont pas de graphique | tableaux de 01 (2), 02 (1) et 04 (1) ouverts en un clic, débordement 0 |
| F7 | fait : colonne « Retenue » ; « Octobre 2026 » ajouté au choix du mois | 3 780 MAD visible en octobre ; « — » sur décembre, aucun paiement avec retenue |
| F7, ZIP | fait : 5e pièce « Factures du mois en PDF (ZIP) » | autant de PDF que de lignes au journal sur les 4 mois (10 en décembre) |
| F27 | fait : choix « À lire » / « Données » et sa phrase ; fichiers non produits | le journal passe à une ligne par pièce (bases 10 % et 20 % en colonnes) ; montants inchangés |
| B10 | laissé : hors de cette passe | séries de graphique à 3:1 en sombre non mesurées |
