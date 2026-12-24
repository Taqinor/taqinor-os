# Aujourd'hui (/chantiers/aujourdhui) — verdict de fidélité, tour 2

- Pile réelle `chl5` (5261 / 8051), tête f731ea1dc, base re-semée le 24/12/2026, horloge figée au jeudi 24/12/2026 10:30.
- Maquette : `maquettes/captures/Main.png` et `maquettes/Main.dc.html` (il n'existe pas de `captures/Aujourdhui.png` ;
  le titre du HTML est « Chantiers — Aujourd'hui »). Profil `demo_admin`, puis `rev_technicien`. 1440×900 exact.
- Captures : `lot3/preuve-2/Aujourdhui-*.png`, toutes sur l'écran réel, aucune simulation.

## Verdict : PROCHE

Le cadre, les tuiles, les couleurs et les textes fixes tombent sur la maquette à 1 px près. L'écran n'est pas FIDÈLE :
la page déborde de l'écran (1571 px au lieu de 900), « À régler maintenant » porte 12 lignes d'argent que la maquette
n'a pas, et trois informations se contredisent avec la fiche ou le Planning (n° 3, 4 et 5).

## Écarts qui restent

| n° | type | mesure | où |
|---|---|---|---|
| 1 | a | La page n'est plus contenue dans l'écran : hauteur 1571 px, maquette 900. Les trois panneaux vont de y=280 à y=1555 (maquette 884). « Ouvrir le planning » est à y=1489 (maquette 818), le pied « Une ligne disparaît… » à y≈1504 (maquette 821), et la carte Équipe Karim passe sous le bord bas. | `Aujourdhui-reel.png`, `-reel-entier.png` |
| 2 | a | « À régler maintenant » : 15 lignes, dont 12 « À encaisser : … (N DH) » avec « Voir l'argent » ou « Demander l'acompte ». La maquette n'a que 4 lignes d'action et garde l'argent dans la tuile. Riad Fassi et Coopérative Agdal y sont deux fois. C'est la cause du n° 1. ACHT1530 parle de la colonne « À encaisser », pas de ce panneau : à trancher par Reda si ces lignes restent. | `-reel-entier.png` |
| 3 | a | « Prêts à poser : 1 chantier, Youssef Bennani : … date et équipe fixées », alors que sa fiche dit « Prêt à poser ? 4 sur 5 », « Le client a confirmé : en attente », prochaine action « Confirmer la pose ». Le serveur sert `pret_a_poser.ok = true, 4/4`, la fiche ajoute un cinquième point. Rien sur « Aujourd'hui » ne dit qu'une pose attend le client, alors que le Planning écrit « Client à confirmer ». | `-reel.png`, `-geste-fiche-bennani.png`, `-geste-voir-le-planning.png` |
| 4 | a | Villa Idrissi : pose prévue aujourd'hui, sans équipe et non confirmée. L'écran dit seulement « Jeu. 24 : Villa Idrissi, Pose » et, dans « À régler », une ligne d'argent. Nulle part il ne dit que l'équipe manque ; sa fiche dit « Choisir l'équipe de pose ». | `-reel.png`, `-geste-fiche-idrissi.png` |
| 5 | a | Le premier conflit du Planning (« Hamza Chef a deux chantiers le même jour », aujourd'hui) n'est pas signalé ici ; seul celui de samedi l'est (ligne Riad Fassi). Le pied affirme pourtant « Rien d'autre ne demande votre attention ». De même, Karim indisponible : Hôtel Al Kasbah passe « (à déplacer) » les 27 et 28, mais « À régler » n'a aucune ligne pour le déplacer. | `-reel-entier.png`, `-geste-voir-le-planning.png`, `-indispo-entier.png` |
| 6 | a | « Les 7 prochains jours » commence aujourd'hui (Jeu. 24) ; la maquette commence demain (18 → Sam. 19). | `-reel.png` |
| 7 | a | Usine, sam. 26 : « jour 4 (à déplacer) · Riad Fassi, Pose (à déplacer) ». La maquette ne marque que Riad Fassi, le chantier à bouger. Le technicien, lui, lit « Usine Atlas Plast, jour 4 » sans la mention. | `-reel.png`, `-technicien.png` |
| 8 | a | Carte d'équipe sur site : ligne en plus « 5 points à faire », donc 149 px de haut au lieu de 127. | `-reel.png` |
| 9 | a / c | Carte de l'équipe en route : barre, check-list, photos, n° de série et « 2 points à faire », au lieu de « Client prévenu à 08:30 · Essai de débit à faire » (`client_prevenu_a` servi à `null`). « Mise en service » au lieu de « mise en service du pompage ». Hauteur 149 px au lieu de 111. | `-reel.png` |
| 10 | a | « Pas encore parti » est vert, la même couleur que « Sur site depuis 08:12 » : un poseur pas parti se lit comme un poseur arrivé. | `-reel.png` |
| 11 | a | Équipe indisponible : « Équipe Karim indisponible : véhicule au garage » est répété sur les 5 jours de la colonne ; la maquette ne le dit qu'une fois, dans la tuile et la carte. | `-indispo.png` |
| 12 | b | Pas de retard : « 13 à l'heure et 0 en retard ». Hôtel Al Kasbah a une pose en base les 27 et 28, et la règle (`retard_chantier.py`, N3) lit la pose replanifiée. `DONNEES.md` annonce pourtant « en retard 1 ». La ligne « Replanifier et prévenir » et le rouge de la tuile ne sont donc pas jugés. | `-reel.png`, `-geste-fiche-kasbah.png` |
| 13 | b | Pas de météo (`meteo_a_risque` vide) ni de « Client sans nouvelle » (liste vide, seuil 7 jours). Clés servies, blocs non jugés à l'écran. | — |
| 14 | b | Chiffres, noms sans « Villa », « arrivée vers 09:00 » affichée à 10:30, pastille Matériel 1 au lieu de 2. | — |
| 15 | d | « Nouveau chantier » absent (D-CHL5-12). La place reste vide à droite de l'en-tête. | `-reel.png` |

## État de la maquette rejoint

Indisponibilité « véhicule au garage », Équipe Karim, du 24 au 28/12, saisie au Planning puis retirée. La tuile dit
« Équipe Karim : véhicule au garage jusqu'à lundi 28 » et la carte pointillée « Pas de chantier : véhicule au garage
jusqu'à lundi 28 inclus · Voir le planning » : texte, bordure et bleu du lien sont ceux de la maquette
(`-indispo.png`, `-indispo-bas.png`, `-indispo-planning.png`).

## Points à éprouver

- (a) « À encaisser » : 1 331 920 DH, 15 tranches, somme refaite à la main, juste. Les 12 chantiers dont une tranche
  est exigible y sont ; Omar Chraibi (Installé, solde 24 300) n'y est pas, conforme à ACHT1533. Technicien : ni tuile, ni
  « DH », ni prix sur l'écran et sur la fiche ouverte ; `a_encaisser_ttc` servi à `null`, `…/argent/` refusé (403).
- (b) « Sur site depuis 08:12 » : juste, aux deux profils.
- (c) Fond rgb(245, 244, 240) : juste.
- (d) Pose non confirmée : ne dit PAS la même chose ici et sur la fiche (n° 3 et 4).

## Défauts de gestes

1. « Chercher dans tout l'ERP » perd le texte tapé : la fenêtre s'ouvre avec un champ vide, il faut retaper
   (`-geste-tout-erp.png`).
2. Échap et la flèche de retour d'une fiche ouverte depuis « Aujourd'hui » ramène sur `/chantiers`, pas sur « Aujourd'hui ». Le
   bouton Retour du navigateur, lui, y revient.
3. Riad Fassi et Ferme Aït Lahcen doivent leur acompte, mais leur bouton dit « Voir l'argent », là où les trois autres
   chantiers sans acompte ont « Demander l'acompte » (`-reel-entier.png`).

Gestes bons : « Commander les manques » (dialogue, fermé sans commander), « Fixer la réception », les quatre cartes du
terrain, « Voir l'argent », « Voir le planning », « Ouvrir le planning », le rail, « Plus », « Ctrl K », la recherche par
client, ville, référence et équipe, l'état « Rien ne correspond ». Aucune erreur 4xx / 5xx ni erreur de console
sur ces gestes, en `demo_admin` comme en `rev_responsable`.

## Sort des écarts du tour 1 (lu après le verdict ci-dessus)

| n° t1 | sort | constat du tour 2 |
|---|---|---|
| 1 barres d'étape | RÉGLÉ | couleurs calculées = maquette : #7a86c0, #a9b1d6, #8fd3b4, #3dbe8b, #4a5694 (`-reel.png`) |
| 2 « en retard » orange | PARTIEL | « 0 en retard » est blanc, l'alerte sans objet a disparu ; le rouge n'est pas vu, aucun retard en base |
| 3 interligne | RÉGLÉ | 16,9 px ; lignes « À régler » 83 px ; jours 35 à 36 px |
| 4 point « à surveiller » | RÉGLÉ | rgb(201,154,43) = #c99a2b |
| 5 recherche | RÉGLÉ | 380 × 40 à x=699, texte de la maquette, Ctrl K sans bord |
| 6 « Tout est à jour » | NON FAIT | finit à x≈1232 ; environ 190 px vides à droite (suite du n° 15, d) |
| 7 page qui déborde | RÉGRESSION | le bas est repris (16 px sous les panneaux, fond crème partout), mais la page passe de 993 à 1571 px à cause des lignes d'argent (`-reel-entier.png`) |
| 8 heure d'arrivée | RÉGLÉ | « En route · arrivée vers 09:00 » |
| 9 client prévenu | NON FAIT | `client_prevenu_a` = `null` ; aucune donnée semée vue |
| 10 à faire | PARTIEL | « 5 points à faire », « 2 points à faire » : un nombre, pas « Essai de débit à faire » |
| 11 rang du jour | RÉGLÉ | « Usine Atlas Plast, jour 3 » |
| 12 météo | NON FAIT à l'écran | toujours vide |
| 13 équipes sur 5 | RÉGLÉ | « 2 équipes sur 3 » |
| 14 retard (b) | inchangé | 0 en retard ; `DONNEES.md` en annonce toujours 1 |
| 15 absence (b) | RÉGLÉ | état rejoint sur l'écran réel (`-indispo-entier.png`) ; « client sans nouvelle » toujours sans donnée |
| 16 « Nouveau chantier » (d) | inchangé | gardé |
| AUJ-1 recherche | RÉGLÉ | référence, équipe, ville et client trouvent, en `rev_responsable` aussi |
| AUJ-2 « Donner des nouvelles » | PARTIEL | `lien-whatsapp` rend toujours 403 au responsable (80, 72, 74) ; aucun bouton visible à éprouver, la liste est vide |
| AUJ-3 « Fixer la réception » | RÉGLÉ | ouvre `/chantiers/reception?id=74` (`-geste-fixer-reception.png`) |
| AUJ-4 ligne urgente sans bouton | RÉGLÉ | « Voir les manques », en doré, ouvre `/chantiers/materiel` (`-responsable.png`) |
| AUJ-5 fenêtre « Préparer la commande » | RÉGLÉ | titre à 21 px du bord, bouton principal doré (`-geste-commander-manques.png`) |

## Sort des écarts du lot 2 (`lot2/verdicts-2/Main.md`)

1. Panneaux arrêtés à y=800 : RÉGLÉ quand le contenu tient (884, `-technicien.png`) ; ils débordent en `demo_admin` (n° 1).
2. « Voir le planning » bleu nuit : RÉGLÉ, rgb(31,79,216).
3. « Nouveau chantier » : gardé (d).
4. « 0 équipe sortie » : RÉGLÉ (2 sorties). Météo : toujours pas vue.

## Données changées

Une indisponibilité de l'Équipe Karim (24 au 28/12), saisie puis retirée à l'écran, retrait vérifié. Rien d'autre.
Un autre relecteur déplaçait la pose d'Omar Tazi pendant mes passes ; ses données ne sont pas jugées ici.

## À vérifier

- « 1 en retard », « Replanifier et prévenir », bandeau météo, « Client sans nouvelle / Donner des nouvelles » : jamais vus.
- Recherche par numéro de série : aucun numéro semé n'est rattaché à un chantier. « DEMO-SN-0002 », au parc sans
  chantier, répond « Rien ne correspond ».
- Riad Fassi et Ferme Aït Lahcen : la tranche « Livraison du matériel » est comptée exigible alors que l'acompte n'est pas
  payé (et, pour Riad Fassi, le matériel est à 4 / 6). Conforme au jalon « Matériel commandé » (D-CHL5-23) ; leur fiche n'annonce
  que l'acompte.
