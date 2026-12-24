# Aujourd'hui (/chantiers/aujourdhui) — verdict de fidélité, tour 3

- Pile réelle `chl5` (5261 / 8051), tête 8a8f175c96, horloge figée au jeudi 24/12/2026 10:30, 1440×900.
- Maquette : `maquettes/captures/Main.png`, `maquettes/Main.dc.html`.
- Profils : `demo_admin`, `rev_responsable`, `rev_technicien`. Captures : `lot3/preuve-3/Aujourdhui-*.png`.
- Ordre suivi : mesures et captures de l'écran d'abord, jugement court écrit (verdict PROCHE et ses causes principales),
  puis lecture du tour 2. Après cette lecture : mise en forme complète ci-dessous et rejeu de cinq gestes.

## Verdict : PROCHE

La page tient enfin dans 900 px, au pixel de la maquette, et l'argent tient en une ligne. L'écran n'est pas FIDÈLE : la ligne
la plus urgente est rangée la dernière, un même conflit compte deux fois, deux gestes promis ne marchent pas (retour
ici, texte gardé dans « tout l'ERP ») et quatre libellés de boutons ne disent pas ce que le bouton fait.

## Ce qui sépare de FIDÈLE

### (a) à corriger dans l'écran

| n° | gravité | constat | preuve |
|---|---|---|---|
| 1 | majeur | Échap et la flèche d'une fiche ouverte d'ici vont sur `/chantiers`, pas sur « Aujourd'hui ». 10 essais sur 10 : titre d'une ligne (74, 70), carte du terrain (73), « Voir l'argent » (69), tranche du détail (68), avec Échap puis avec la flèche « Retour aux chantiers ». Le Retour du navigateur, lui, revient ici. | `-retour-titreRegler-Escape.png`, `-retour-terrain-fleche.png` |
| 2 | majeur | « Villa Idrissi : Pose aujourd'hui sans équipe » est la DERNIÈRE ligne, point jaune, sous « À encaisser », alors que l'en-tête dit « du plus urgent au moins urgent » et que le serveur la rend en PREMIER. Avec 8 lignes elle est sous le pli : seules 6 se voient (501 px visibles sur 644), sans autre indice que le « 8 ». | `-reel.png`, `-bas-des-listes.png`, `-rev_responsable.png` |
| 3 | majeur | Un même conflit fait deux lignes : « Usine Atlas Plast : Conflit aujourd'hui, Hamza Chef aussi sur Omar Tazi » et « Hamza Chef : En double jeudi 24, Omar Tazi et Usine Atlas Plast ». Pareil pour le technicien (Riad Fassi / Équipe Hamza, samedi 26) : ses 2 lignes sont le même fait. Le compte est gonflé (8 au lieu de 7, 2 au lieu de 1). | `-reel.png`, `-rev_technicien.png` |
| 4 | majeur | « Relancer l'acompte » pour des acomptes jamais facturés (68, 70, 78, 79, 80). La carte du haut dit « pas encore facturées », la fiche 80 dit « à facturer » et « Demander l'acompte », le serveur sert « Demander l'acompte » pour 68. Le message prêt dit au client que l'acompte « reste à régler ». Le mot « Relancer » a été demandé : soit l'écran distingue « demander » (non facturé) et « relancer » (facturé), soit Reda confirme le mot unique. | `-geste-relancer.png`, `-detail-encaisser-bas.png`, `-fiche80.png` |
| 5 | moyen | « Chercher dans tout l'ERP » perd le texte tapé : « Bennani » est dans le champ, la fenêtre s'ouvre vide (rejoué, champ lu avant et après). | `-recherche-suggestion.png`, `-geste-tout-erp-rejeu.png` |
| 6 | moyen | « Choisir l'équipe de pose » ouvre « Planifier la pose » : date VIDE alors que la pose est fixée au 24, et une liste « Technicien » (« Garder le technicien actuel », alors qu'il n'y en a pas). Aucun choix d'équipe. | `-geste-equipe.png` |
| 7 | moyen | « Fixer la réception » n'offre aucune date : il ouvre l'écran de signature sur place (`/chantiers/reception?id=74`). | `-geste-reception.png` |
| 8 | moyen | « Voir l'argent » (tranches autres que l'acompte) ne nomme pas le geste, « facturer », et ouvre la fiche sans aller à « L'argent ». | `-geste-argent.png` |
| 9 | moyen | Pose « (à déplacer) » sans ligne dans « À régler » : Hôtel Al Kasbah lun. 28 (Équipe Karim au garage) et Youssef Bennani mar. 29 (Équipe Hamza en formation) sont en rouge dans les 7 jours, rien à gauche ne propose de les déplacer. | `-recherche-suggestion.png`, `-rev_responsable.png` |
| 10 | moyen | Aucune ligne pour une pose qui attend la confirmation du client (Bennani, lun. 28), alors que sa fiche en fait la prochaine action et que le Planning écrit « Client à confirmer ». | `-reel.png`, `-fiche69.png` |
| 11 | forme | Cartes du terrain trop hautes : 149,8 px au lieu de 127 (Hamza) et 111 (Youssef), car « 5 points à faire » / « 2 points à faire » passe sur une seconde ligne. Conséquence : la carte Équipe Karim est coupée en bas (524 px visibles sur 657 avec 5 cartes). | `-reel.png`, `-rev_responsable.png` |
| 12 | forme | Carte en route : check-list, photos et séries au lieu de « Client prévenu à 08:30 · Essai de débit à faire » ; « Mise en service » au lieu de « mise en service du pompage » (voir aussi c). | `-reel.png` |
| 13 | forme | Majuscule en milieu de phrase : « Pose, jour 2 sur 4 » (maquette « pose, jour 2 sur 4 »). | `-reel.png` |
| 14 | forme | « Les 7 prochains jours » commence par « Auj. » ; la maquette commence demain. | `-reel.png` |
| 15 | forme | Tuiles « Équipes sorties » et « Prêts à poser » : la phrase du bas est vide (la maquette y nomme l'équipe et les chantiers). À 0 prêt, rien ne dit ce qui manque. | `-reel.png` |
| 16 | forme | Le pied a perdu « Rien d'autre ne demande votre attention », même quand toutes les lignes se voient. C'est juste tant que des points manquent (9, 10) ; à remettre ensuite. | `-rev_responsable.png` |
| 17 | forme | Dialogue « Relancer l'acompte » : le titre est collé au bord haut (centre à 12 px du bord, 32 px dans « Donner des nouvelles », même dialogue). Vu une fois. | `-geste-relancer.png`, `-geste-nouvelles-rev_responsable.png` |

### (b) donnée du semis

- 0 en retard (la maquette en a 1) : `DONNEES.md` annonce Hôtel Al Kasbah en retard de 2 jours, l'écran et le serveur
  disent 0. Le rouge de la tuile et « Replanifier et prévenir » restent NON JUGÉS.
- « Prêts à poser » 0, noms sans « Villa », « arrivée vers 09:00 » encore affichée à 10:30, pastille Matériel 1.
- « Client sans nouvelle » : liste servie, vide (seuil de 7 jours). Bloc NON JUGÉ ici.

### (c) non servi par le serveur

- `client_prevenu_a` = `null` ; le libellé du point à faire n'est pas servi, seulement un nombre.
- `meteo_a_risque` vide : bandeau météo NON JUGÉ.

### (d) décision de Reda

- « Nouveau chantier » absent (D-CHL5-12) : l'heure « Tout est à jour » finit au bord droit. Ne compte pas.
- À trancher : l'argent en une ligne est un choix de l'orchestrateur du 24/12, la maquette n'a pas cette ligne.

## Points à vérifier demandés

| point | résultat |
|---|---|
| Tient dans 900 px | OUI : document 900 px, panneaux 280 à 884, « Ouvrir le planning » 818 à 862, comme la maquette ; aussi avec le détail ouvert. Les deux listes défilent dans leur panneau. |
| « À encaisser » en une ligne | OUI : « 15 tranches dues, 1 331 920 DH ». Un clic ouvre les 15 tranches. Somme refaite sur la réponse du serveur : 1 331 920, égale à la tuile, à la ligne et au détail. |
| « Prêt à poser » comme la fiche | OUI : 0 ici ; Bennani (69) 4 sur 5, client en attente ; Idrissi (71) 3 sur 5. |
| Pose du jour sans équipe | DITE, mais au dernier rang et avec le mauvais dialogue (n° 2 et 6). |
| Conflit du Planning | DIT (jeudi et samedi), mais en double (n° 3). « Rien d'autre » a disparu du pied. |
| Recherche garde le texte | dans le champ OUI ; vers « tout l'ERP » NON (n° 5). |
| Échap et flèche reviennent ici | NON (n° 1). |
| Boutons nomment le geste | EN PARTIE : « Relancer l'acompte » partout, mais mot faux ; n° 4, 6, 7, 8. |
| « Donner des nouvelles », responsable | Plus de 403 : `lien-whatsapp` du chantier 80 rend 200 et le dialogue s'ouvre, joué depuis Matériel (la liste d'« Aujourd'hui » est vide). WhatsApp non ouvert, rien envoyé (`-geste-nouvelles-rev_responsable.png`). |
| Technicien sans montant | OUI : ni tuile, ni « DH » ; dans les réponses, `a_encaisser_ttc` vaut `null` partout, aucune clé d'achat, de prix ou de coût. |

## Sort des écarts du tour 2

| n° t2 | sort | constat du tour 3 |
|---|---|---|
| 1 page de 1571 px | RÉGLÉ | 900 px (`-reel-entier.png`) |
| 2 douze lignes d'argent | RÉGLÉ | une ligne, détail à un clic |
| 3 Bennani « prêt » | PARTIEL | le faux « prêt » a disparu ; rien ne dit qu'une pose attend le client (n° 10) |
| 4 Villa Idrissi sans équipe | PARTIEL | dit, au dernier rang (n° 2, 6) |
| 5 conflit d'aujourd'hui, pose à déplacer | PARTIEL | conflit dit (en double), pied corrigé ; pose « (à déplacer) » toujours sans ligne (n° 9) |
| 6 commence aujourd'hui | PARTIEL | seule la pose sans équipe reste sous « Auj. » (n° 14) |
| 7 Usine « (à déplacer) » samedi | RÉGLÉ | seul Riad Fassi est marqué |
| 8 carte de 149 px | NON FAIT | 149,8 px (n° 11) |
| 9 carte en route | NON FAIT | n° 12 ; `client_prevenu_a` toujours `null` |
| 10 « Pas encore parti » vert | RÉGLÉ | gris, distinct du vert « Sur site » |
| 11 indisponibilité répétée | RÉGLÉ | dite une fois, lun. 28, « jusqu'à mercredi 30 » (`-rev_responsable.png`) |
| 12 pas de retard | NON FAIT (b) | 0 en retard |
| 13 météo, client sans nouvelle | NON FAIT (b) | listes vides |
| 14 chiffres et noms | inchangé (b) | |
| 15 « Nouveau chantier » | inchangé (d) | |
| geste 1, « tout l'ERP » vide | NON FAIT | n° 5 |
| geste 2, Échap et flèche | NON FAIT | n° 1 |
| geste 3, Fassi et Aït Lahcen | PARTIEL | même bouton que les autres acomptes, mais « Relancer » au lieu de « Demander » : contradiction nouvelle (n° 4) |
| AUJ-2 « Donner des nouvelles » | RÉGLÉ | 200 au responsable (joué depuis Matériel) |

Régressions : aucune sur un point tenu au tour 2. Deux défauts nouveaux viennent des corrections : conflit en double, « Relancer ».

## À garder

Géométrie, une seule ligne d'argent et son détail, « Commander les manques » (dialogue « Préparer la commande », fermé sans
commander), « Voir les manques » du responsable (ouvre Matériel), Ctrl K et ses suggestions, vue du technicien.
Aucune erreur de console, aucune réponse 4xx ou 5xx dans mes sessions.

## Données changées

Aucune : les écritures étaient bloquées dans les scripts qui cliquaient des gestes, et aucun n'a validé de dialogue. D'autres relecteurs
ont changé la base pendant mes passes (pose d'Omar Tazi, indisponibilités de Karim et de Hamza, note sur le chantier 80) :
c'est pourquoi « À régler » compte 8 lignes sur `-reel.png` et 6 ensuite.

## À vérifier

- « En retard », « Replanifier et prévenir », météo, « Client sans nouvelle » sur cet écran. Écriture permise qui devrait mener au
  premier : déplacer la pose d'Hôtel Al Kasbah à une date passée puis la remettre ; non essayée, la base étant partagée.
- Ligne « Omar Tazi, pose et acompte non reçu » : signalée en rouge sur `/chantiers`, pas ici ; effet du regroupement
  de l'argent, à décider.
