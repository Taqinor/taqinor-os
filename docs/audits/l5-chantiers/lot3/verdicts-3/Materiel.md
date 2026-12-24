# Matériel : verdict du tour 3

**Verdict : PROCHE.** La forme est celle de la maquette (tous les blocs communs à 4 px près, mêmes polices, corps et couleurs). Trois choses empêchent FIDÈLE : « À charger demain matin » arrive sans lignes, donc sans le bouton d'impression ; le Commercial tombe sur « Accès refusé (403) » ; la demande du chantier s'affiche « Besoin non prévu — intervention #4 ».

Écran jugé : `/chantiers/materiel`, 1440 × 900, pile de revue, jeudi 24 décembre 2026, 04 h. Profils : Directeur, Responsable, Technicien, Commercial, Administrateur des ventes. Le jugement ci-dessous a été écrit avant d'ouvrir `verdicts-2/Materiel.md`.

Captures (`preuve-3/`) : `Materiel-reel.png`, `-reel-bas.png` (Responsable), `-directeur.png`, `-demande.png` (Directeur, avec la demande), `-voir-demande.png`, `-impression.png`, `-choisir-equipe.png`, `-donner-nouvelles.png`, `-technicien.png`, `-commercial.png`.

## Géométrie

Identiques à la maquette : en-tête 1408 × 56 ; rail 76 × 796 ; bandeau 500 × 176 ; trois tuiles 256 × 176 ; carte liste 900 × 604 ; pastilles de jour 83 × 42 ; dates 56 × 52 ; statuts 112 × 28 ; gestes 184 × 44 ; jauges 150 × 6 ; lignes « À commander » 63 px. Écarts de 1 à 2 px seulement (libellés du rail, date de l'en-tête, texte de la recherche).
Seul écart de plus de 4 px : la colonne de droite (n° 1).

## Ce qui sépare de FIDÈLE (liste complète)

| N° | Type | Constat | Mesure ou preuve |
|---|---|---|---|
| 1 | c (et a pour le mot) | « À charger demain matin » n'a aucune ligne : « Pose, jour 3 sur 4 · liste à préparer » au lieu de « 60 panneaux · 4 rails », et le bouton « Imprimer la liste de chargement » manque. | Réponse : `a_charger.equipes[0].lignes = []`, `source: nomenclature`. Carte 132 px au lieu de 188, posée à y 752 au lieu de 696 ; « Préparer la commande » 56 px plus bas. |
| 2 | a | « liste à préparer » se contredit : un clic sur la ligne ouvre une liste complète (216 panneaux, 216 structures, 60 crochets…), déjà sortie du stock et imprimable. C'est tout le chantier, pas le chargement de demain, et le titre dit « pose jeudi 24 » pour un chargement du vendredi 25. | Responsable, clic sur « Équipe Hamza — Usine Atlas Plast ». |
| 3 | a | Le Commercial ne lit pas l'écran : `/chantiers/materiel` renvoie à `/403`, « Accès refusé (403) ». La page est fermée par le navigateur, aucune requête « matériel » ne part. Rejoué deux fois. Même chose pour l'Administrateur des ventes. D-CHL5-10 prévoit que le Commercial voit « à charger ». | `Materiel-commercial.png` |
| 4 | a (texte écrit par « Ma journée ») et c (libellé servi tel quel) | La demande du chantier se lit « Besoin non prévu — intervention #4 » au lieu de « 3 crochets demandés par l'équipe ce matin » : ni l'article, ni la quantité, ni qui, et un numéro interne. | État atteint par le geste permis « Il me manque » (3 crochets). `Materiel-demande.png` ; `demande.libelle`. |
| 5 | a | « Voir la demande » ouvre le haut de la fiche, où la demande n'est pas. Il faut encore ouvrir « Matériel 7 / 7 » et descendre à « Demandes d'achat » (DA-202612-0001), où l'on relit « Besoin non prévu — intervention #4 ». | `Materiel-voir-demande.png` ; lien `/chantiers?id=73`. |
| 6 | c | Les 3 crochets demandés n'entrent ni dans « À commander maintenant » ni dans « Manques à commander » (2 articles, maquette 3 avec « 1 Usine Atlas »). La demande part en texte libre (`produit: null`). | Responsable et Directeur, juste après la demande. |
| 7 | c | Le bandeau oublie les jours de pose des chantiers en cours : Usine Atlas est posée ven. 25 (jour 3) et sam. 26 (jour 4), Al Kasbah dim. 27. Le 25 et le 27 ne sont pas comptés, alors que le 25 est écrit plus bas sur le même écran. La maquette, elle, compte « Sam. 19 prêt » (Usine). | `poses_7_jours.par_jour` : 24, 26, 28, 30. |
| 8 | c | Riad Fassi : « Équipe Hamza » sans « · électricité mar. 22 ». | `note: null` |
| 9 | a | Deux icônes diffèrent dans « À commander » : le coffret a l'icône d'un serveur, le câble celle d'une prise ; la maquette dessine un coffret et une bobine. | `Materiel-reel.png` |
| 10 | a | Tuile de date « pose 27 déc. » trop pleine : le texte va de x 134 à 182 dans une tuile de 130 à 186, sur deux corps différents. | Hôtel Al Kasbah |
| 11 | b | Sept chantiers à venir au lieu de quatre : la liste défile et « Déjà sur le chantier » n'est pas visible à l'ouverture. La pastille « Déjà sur le chantier : 2 » y mène bien, mais elle couvre la ligne coupée. | |
| 12 | b | Noms, dates, quantités et comptes : « Youssef Bennani » pour « Villa Bennani » ; Villa Idrissi datée du 24, donc « Choisir l'équipe » au lieu de « Fixer la date » ; 5 complets ; 96 / 222 au lieu de 96 / 216. | |
| 13 | d | « Nouveau chantier » n'est pas affiché. | D-CHL5-12 |
| 14 | c | La recherche « Article » ne connaît que les articles manquants : « onduleur » ne trouve aucun chantier, alors que la liste de Bennani en contient un. Ajouté après lecture du tour 2, puis rejoué. | `Materiel-recherche-onduleur.png` |

Les n° 11 à 13 ne comptent pas contre le verdict.

## Points demandés

- **Phrase du bandeau** : accords justes (« 1 prêt », puis « 2 prêts et 2 avec un manque » après qu'une pose a bougé). Les nombres suivent les pastilles ; il manque les jours du n° 7.
- **Feuille imprimée** : bonne. Une page A4, titre, client, référence, date, équipe, tableau d'une seule colonne d'articles avec la quantité ; aucun élément de l'écran. Réserves : « Installation × 1 », une prestation, figure parmi les articles à charger ; chaque ligne est « déjà sorti » en totalité.
- **« Ouvrir WhatsApp »** : la nouvelle donnée est notée. `POST …/chantiers/80/nouvelle-donnee/` → 201 ; la fiche affiche « Nouvelles données au client. par Responsable ». Le lien WhatsApp n'a pas été ouvert. Le message proposé est général : il ne dit rien de la livraison du 27.
- **« Choisir l'équipe »** : bon. Trois équipes (Hamza, Karim, Youssef), leurs membres dessous, la date de pose. Non enregistré.
- **« À charger demain matin » a des lignes** : NON (n° 1).
- **Même pastille ici et sur la fiche** : oui sur les neuf chantiers comparés (10/10, 6/6, 4/6, 6/6, 6/6, 7/7, 4/4, 5/5, 3/5). Sur la fiche, 4 / 6 et 3 / 5 sont écrits en vert comme un compte complet (écran « Fiche »).
- **Commercial sans 403** : NON (n° 3).
- **Aucun montant pour le Technicien** : bon. À l'écran, rien. Dans les réponses de Matériel et de la fiche Usine : `a_encaisser_ttc: null`, aucun prix d'achat, de vente ni marge. Il reste `prix_connu: true` et `politique_facturation_achat`, sans montant.

## Autres gestes

- Recherche : bonne (« câble » filtre et recompte ; « zzz » donne un message clair).
- « Préparer la commande » (Directeur) : la fenêtre s'ouvre avec les 2 articles, sans prix. « Créer les bons en brouillon » non cliqué.
- Technicien : « Voir la liste » de « Ma journée » mène à « liste à préparer », que ce profil ne peut pas ouvrir. C'est une impasse, suite du n° 1.
- Aucune erreur 4xx ou 5xx sur l'écran pour Directeur, Responsable et Technicien.
- Signalé hors écran : pour le Commercial, `/chantiers` s'affiche sans aucune marge ni menu, collé en haut à gauche.

## Données changées sur la pile

- Chantier 80, Ferme Aït Lahcen : nouvelle donnée au client le 24/12 à 04:01 (Responsable).
- Chantier 73, Usine Atlas : demande d'achat DA-202612-0001 envoyée, 3 « Crochets de toit » (Technicien, 04:08).
- Technicien : conditions de géolocalisation acceptées.
- Pendant la revue, la pose d'Omar Tazi est passée du 31 au 30 et celle d'Aït Lahcen du 29 au 28 : ce n'est pas moi.

## Sort des écarts du tour 2 (lu après avoir écrit ce qui précède)

| Tour 2 | Sort | Constat du tour 3 |
|---|---|---|
| F1 phrase du bandeau | RÉGLÉ | « 4 jours de pose, 2 prêts et 2 avec un manque ». Le compte des jours reste incomplet (n° 7). |
| F2 liste de demain vide, colonne décalée | NON FAIT | Toujours `lignes: []`, mêmes 56 px (n° 1). |
| F3 jauge « En route » | RÉGLÉ | rgb(201,154,43) mesuré. |
| F4 graisse des articles | RÉGLÉ | 600 mesuré. |
| F5 icônes du coffret et du câble | NON FAIT | n° 9. |
| F6 « rangé pour l'Équipe Hamza » | RÉGLÉ | Lu sur la ligne Bennani. |
| F7 « équipe à choisir » en double | RÉGLÉ | Une seule fois sur Villa Idrissi. |
| F8 liste plus longue que la carte | INCHANGÉ (b) | Pastille et fondu toujours là (n° 11). |
| F9 `demande` et `note` | PARTIEL | Avec une vraie demande, « Demande » et « Voir la demande » s'affichent ; le texte et la destination sont mauvais (n° 4 et 5). `note` toujours nulle (n° 8). |
| F10 « Nouveau chantier » | GARDÉ (d) | D-CHL5-12. |
| Largeur 1024 px | RÉGLÉ | Noms lisibles, pas de débordement (`Materiel-1024.png`). |
| G1 impression de la liste | RÉGLÉ | Une page A4 lisible. « Imprimer la liste de chargement » n'a pas pu être essayé : le bouton n'apparaît pas. |
| G2 « Donner des nouvelles » | RÉGLÉ | 201 et ligne au fil. |
| G3 « Choisir l'équipe » | RÉGLÉ | Trois équipes et leurs membres. |
| G4 titre collé | RÉGLÉ | 21 px en haut et à gauche. |
| G5 recherche d'article | NON FAIT | n° 14. |
| G6 « Installation × 1 » à charger | NON FAIT | Toujours sur la feuille imprimée. |
| G7 « liste à préparer » sans geste | PARTIEL | Ligne cliquable pour Responsable et Directeur, pas pour le Technicien ; la liste ouverte contredit le mot (n° 2). |
| MAT-6 Commercial en 403 | NON FAIT | n° 3. |

Compte sur 19 : 10 réglés, 2 partiels, 5 non faits, 1 inchangé (donnée), 1 gardé. Aucune régression vue.

## Non vérifié

- L'enregistrement de « Choisir l'équipe » et de « Créer les bons en brouillon » (non cliqués).
- Un simple membre d'équipe : `rev_technicien` est chef de l'Équipe Hamza.
- Pourquoi `lignes` est vide : peut-être parce que tout est déjà sorti du stock ; c'est une supposition.
