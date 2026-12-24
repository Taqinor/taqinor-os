# Tour 4 : « Aujourd'hui » (accueil du module Chantiers, 1440 x 900)

Pile chl5, le 24/12/2026 de 06:13 à 06:38. Profils : demo_admin, rev_responsable, rev_adminventes, rev_technicien.
Captures : `lot3/preuve-4/Aujourdhui-*.png`. D'autres relecteurs déplaçaient des chantiers pendant la relecture ; chaque comparaison ci-dessous a été faite dans le même état.

## Verdict : PROCHE

La forme est fidèle (cartes et panneaux à 2,5 px près au plus) et le contenu est presque partout juste.
Ce qui empêche FIDÈLE : un profil entier est refusé à la porte, l'accueil ne reconnaît pas un téléphone que la fiche connaît, et trois phrases disent autre chose que la carte ou la facture.

## Ce qui sépare de FIDÈLE

### Majeurs
- **AU4-1. L'Admin Ventes reçoit « Accès refusé (403) » sur l'accueil.** Fermable par le code (si la décision est bien de lui ouvrir l'écran, comme le dit la consigne).
  Gestes : rev_adminventes, `/chantiers/aujourdhui`, arrivée sur `/403`. Rejoué 3 fois. Son rail n'a plus « Aujourd'hui » (il ne montre que Chantiers et Parc posé), alors que la tuile Chantiers lui est offerte, que `/chantiers` s'ouvre avec les montants, et que le serveur répond 200 à la demande de l'accueil. `/planification` est refusé de même.
  Preuves : `av-chantiers-aujourdhui.png`, `av-chantiers.png`.
- **AU4-2. « Demander l'acompte » dit qu'il n'y a pas de numéro, alors que la fiche a celui du client.** Fermable par le code.
  Gestes : Voir le détail, Omar Tazi, Demander l'acompte. Le dialogue dit « Aucun numéro de contact sur la fiche du chantier : WhatsApp s'ouvre sans destinataire, choisissez le client ». Sur la fiche du même chantier, « Appeler » et « WhatsApp » portent le numéro du client (…613) ; seul le « contact de site » est vide. Même phrase pour « Relancer l'acompte » (Boulangerie Nour) et pour « Prévenir » après avoir choisi un technicien.
  Attendu : WhatsApp ouvert sur le client. Ici, on cherche le client à la main, au risque d'écrire un montant à la mauvaise personne.
  Preuves : `relancer-dlg.png`, `fiche-68.png`, sortie `s9.txt`.

### Moyens
- **AU4-3. « Pas encore facturées » reste affiché quand une étape est facturée.** Fermable par le code.
  Après avoir émis la facture d'acompte de Boulangerie Nour (37 500 DH), sa ligne dit bien « Relancer l'acompte », mais la carte dit toujours « 15 étapes atteintes, pas encore facturées ». Preuve : `relancer.png` (les deux sur la même capture).
- **AU4-4. Coopérative Agdal : l'accueil et la carte ne disent pas la même chose.** Fermable par le code.
  Accueil : « Installé depuis 3 jours, réception pas encore faite » + « Faire la réception » (ambre). Carte : « Mise en service aujourd'hui », en vert « tout va bien ». Et l'accueil se contredit : à droite, l'Équipe Youssef est en route pour cette mise en service. Omar Chraibi, lui, est cohérent dans le sens. Preuves : `apres-technicien.png`, `av-chantiers.png`.
- **AU4-5. Une carte « à régler » peut manquer dans « À régler maintenant ».** Fermable par le code.
  Omar Tazi : « Pose jeu. 24 déc., acompte non reçu » en rouge sur sa carte et sa fiche, pose AUJOURD'HUI. Ferme Aït Lahcen : « Pose lun. 28 déc., acompte non reçu » en rouge. Aucune ligne pour ce motif dans l'accueil : il faut ouvrir le détail de l'argent, où rien ne dit que la pose est aujourd'hui.
- **AU4-6. « Voir le détail » semble ne rien faire.** Fermable par le code.
  Avec 7 lignes, la ligne de l'argent est tout en bas de la liste. Au clic, le bouton devient « Masquer le détail » mais les 15 lignes s'ouvrent sous le bord, hors de vue (liste de 501 px pour environ 1 500 px de contenu). Preuve : `argent-detail.png`.
- **AU4-7. La ligne de l'argent est cachée et rien n'indique qu'on peut descendre.** Fermable par le code.
  Avec 7 points, contenu de 606 px dans 501 px : la 6e ligne est coupée net, la 7e invisible, sans barre ni dégradé. Dans les données de départ, c'est l'état normal. Preuve : `geste-commander.png`.
- **AU4-8. « 13 dont 10 à l'heure et 0 en retard » : trois chantiers sans explication.** Demande une décision de Reda (quel mot pour ces trois-là).
  Les trois manquants correspondent aux cartes rouges « à régler ». Un quatrième passé au rouge a fait tomber le compte à 9, toujours avec 0 en retard. Dans la maquette, le compte tombe juste (12 = 11 + 1).
- **AU4-9. « Du plus urgent au moins urgent » n'est pas respecté.** Fermable par le code.
  Youssef Bennani (ambre, pose du 28) passe avant Riad Fassi (rouge, 2 articles manquent pour la pose du 26). Vu à chaque ouverture, admin et responsable.
- **AU4-10. « Prêts à poser : 0 » alors que le Planning dit « Villa Idrissi, Prête ».** Demande une décision de Reda (un chantier sans date est-il « prêt » ?).
  Accueil : « 7 à poser, un point manque à chacun : acompte, matériel, date, client… ». Planning, au même moment, sous « À placer, prêts à poser, sans date » : « Prête : matériel, acompte et dossier 82-21 en règle ». La phrase de l'accueil ne dit pas non plus quel point manque à qui. Preuve : `planning.png`.

### Forme et textes (tous fermables par le code)
- **AU4-11.** « … pour la pose du 26 déc.. » : deux points à la fin.
- **AU4-12.** « Faire la réception » là où la maquette, et la réponse du serveur, disent « Fixer la réception ».
- **AU4-13.** « Confirmer la pose avec Youssef Bennani » fait 285 px de large et réduit le texte à 133 px : la ligne fait 118 px au lieu de 83, le nom passe sur deux lignes.
- **AU4-14.** « Tout est à jour » est à x = 1261 au lieu de 1093 (il a glissé à la place de « Nouveau chantier », masqué par décision) ; sur l'écran Chantiers il est resté à 1093 : il saute en passant de l'un à l'autre.
- **AU4-15.** Pied de liste : la maquette dit aussi « Rien d'autre ne demande votre attention. »
- **AU4-16.** « Commander les manques » : 3 s avant le dialogue, sans aucun signe sur le bouton (pile partagée, durée à relativiser ; l'absence de signe, non).
- **AU4-17.** Réception ouverte depuis l'accueil : Échap ne fait rien et la flèche mène à la fiche, pas à l'accueil.

## Points à rejouer exprès
| Point | Résultat | Preuve |
|---|---|---|
| Échap depuis une fiche | OK : titre de liste (70), carte terrain (73, 2 fois), Confirmer la pose (69) | `s5.txt`, `s6.txt` |
| Flèche de retour d'une fiche, et retour du navigateur | OK (70 et 73) | `s5.txt` |
| « Pose aujourd'hui sans équipe » | OK : 1re ligne, rouge, bouton doré « Choisir le technicien », date déjà remplie ; après choix de Karim, la ligne disparaît et l'équipe apparaît sur le terrain | `sans-equipe.png`, `apres-technicien.png` |
| Un conflit = une ligne, même nombre qu'au Planning | OK : 2 et 2 (jeudi 24, samedi 26), semaine suivante 0 et 0 | `planning.png`, `s6.txt` |
| « Demander l'acompte » sans facture | OK pour le mot, défaut AU4-2 pour le numéro | `s6.txt` |
| « Relancer l'acompte » avec facture | OK pour le mot et le message, défauts AU4-2 et AU4-3 | `relancer.png` |
| Total de l'argent = somme des lignes | OK : 15 lignes = 1 331 920 DH = somme des colonnes de Chantiers | `s2.json`, `s11.txt` |
| Chaque carte « à encaisser » a sa ligne | OK : École Al Manar, Villa Tazi | `s11.txt` |
| Installé avec mise en service datée : même phrase que la carte | ÉCHEC : AU4-4 | |
| Admin Ventes sans « Accès refusé » | ÉCHEC : AU4-1 | |
| Technicien sans aucun montant | OK : aucun DH à l'écran ni sur la fiche 73 ; 7 réponses JSON de l'accueil lues, `a_encaisser_ttc` vide partout | `technicien.png`, `s12.txt` |

## À ne pas casser
La mise en page, au pixel près ou presque ; le parcours « sans équipe » de bout en bout ; le retour à l'accueil par Échap, flèche et navigateur ; une ligne par conflit, nommant la personne ou l'équipe ; le total de l'argent exact ; « Voir les manques » pour le Responsable à la place de « Commander » ; la commande en brouillon relue avant envoi ; aucun montant pour le Technicien ; aucune erreur de console ni réponse 4xx sur l'accueil.

## Pas essayé
Envoi WhatsApp (interdit) ; création des bons de commande (dialogue ouvert, puis fermé) ; signature d'une réception ; écran de téléphone ; « Replanifier et prévenir » (vu, pas cliqué) ; état « rien à régler ».

## À vérifier (hors de cet écran)
- Fiche : « Pose prévue le » devient non modifiable après l'enregistrement et renvoie à l'onglet Interventions, qui affichait « Aucune intervention ». On ne peut alors plus corriger la date à cet endroit.
- « Planifier la pose » annonce « l'acompte encaissé est exigé », mais a accepté Boulangerie Nour dont l'acompte n'est pas encaissé (la date était déjà posée).

## Données restées changées (pile de relecture)
Boulangerie Nour (chantier 79, devis DEV-L5-11) : pose le 24/12/2026, technicien Karim Poseur / Équipe Karim (avant : sans date, sans équipe) ; facture d'acompte de 37 500 DH émise. La remise de la date a été tentée et n'est pas possible par l'écran (champ verrouillé) ; une facture émise ne s'efface pas.

## Sort des points du tour 3 (lu après avoir écrit ce qui précède)

Quatre points non couverts par mon jugement libre ont été rejoués après cette lecture (`s13.txt`, 06:40) : n° 5, 8, 17 et le dialogue de l'acompte.

| n° | sort | preuve au tour 4 |
|---|---|---|
| 1 Échap et flèche vont sur Chantiers | RÉGLÉ | fiches 69, 70 et 73 : retour à l'accueil par Échap ; 70 et 73 par la flèche. Reste l'écran Réception (AU4-17) |
| 2 Pose sans équipe en dernier, en jaune | RÉGLÉ | 1re ligne, point rouge, bouton doré (`sans-equipe.png`) |
| 3 Un conflit sur deux lignes | RÉGLÉ | 2 lignes pour 2 conflits, comme au Planning, admin ; une seule ligne par fait |
| 4 « Relancer » sans facture | RÉGLÉ | « Demander » sans facture, « nous vous invitons à régler » ; « Relancer » après facture. Le numéro reste ignoré (AU4-2) |
| 5 « Tout l'ERP » perd le texte | RÉGLÉ | « Bennani » reste dans le champ et les résultats de l'ERP s'ouvrent dessous, 2 essais sur 2 (`tout-erp.png`) |
| 6 « Choisir l'équipe » : date vide, pas d'équipe | RÉGLÉ | bouton « Choisir le technicien », date remplie, liste « nom · équipe ». Reste « Garder le technicien actuel » alors qu'il n'y en a pas |
| 7 « Fixer la réception » sans date | RÉGLÉ | le bouton dit maintenant « Faire la réception », ce qu'il fait. Écart de mot avec la maquette et le serveur (AU4-12), de forme |
| 8 « Voir l'argent » ne nomme pas le geste | PARTIEL | « Ouvrir la fiche » est exact, mais ne dit toujours pas « facturer » ; la fiche montre « L'argent » sans défiler (`tranche-fiche.png`) |
| 9 Pose « à déplacer » sans ligne | RÉGLÉ | Bennani, « Pose mardi à déplacer, Équipe Hamza indisponible », « Replanifier et prévenir » (`apres-technicien.png`) |
| 10 Pose non confirmée sans ligne | RÉGLÉ | « le client n'a pas encore confirmé », « Confirmer la pose avec Youssef Bennani » (forme : AU4-13) |
| 11 Cartes du terrain trop hautes | RÉGLÉ | Équipe Hamza environ 127 px, Équipe Youssef environ 109 px ; 5 cartes entières visibles |
| 12 Carte en route | PARTIEL | plus de check-list ni photos ; « 2 points à faire » et « mise en service » restent génériques, `client_prevenu_a` toujours vide : non servi |
| 13 Majuscule « Pose, jour 2 » | RÉGLÉ | « pose, jour 2 sur 4 » |
| 14 Commence par « Auj. » | RÉGLÉ | commence à « Ven. 25 » |
| 15 Bas des tuiles vide | RÉGLÉ | les deux phrases existent ; celle de « Prêts à poser » reste vague (AU4-10) |
| 16 « Rien d'autre ne demande votre attention » | NON FAIT | absent (AU4-15) |
| 17 Titre du dialogue collé en haut | RÉGLÉ | titre à 21 px du bord, centre à 32 px (`demander-dlg.png`) |
| (b) retard, météo, client sans nouvelle | inchangé, donnée du semis | 0 en retard, deux listes vides : toujours non jugés |
| (c) `client_prevenu_a`, météo | inchangé | `client_prevenu_a` nul, `meteo_a_risque` vide |
| (d) « Nouveau chantier » | inchangé, décision | |
| À vérifier : « Omar Tazi, pose et acompte non reçu » absent d'ici | NON FAIT | toujours absent, avec Aït Lahcen en plus (AU4-5) |

Compte des 17 points : 14 réglés, 2 partiels, 1 non fait. Régression : aucune sur ces 17 points. L'accès refusé à l'Admin Ventes n'avait pas été essayé au tour 3 : je ne peux pas dire s'il est nouveau.
