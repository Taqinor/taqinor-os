# Matériel — verdict du tour 8 (relecteur neuf)

Écran `/chantiers/materiel`, pile 5261/8051, sha servi `af9c55eb5`, jeudi 24/12/2026.
Captures : `../preuve-8/Materiel-*.png`. « Rejeu » = réponse du serveur modifiée ou retardée dans le navigateur, écran réel, base intacte.

## Verdict : PROCHE

À 1440×900 la forme est celle de la maquette : rejouée avec les données de la maquette, chaque texte retrouvé est à 4 px près,
même taille, même graisse ; page sans défilement (`cote-a-cote-rejeu`, `reel`). Aucun écart majeur.
Les deux écarts moyens anciens (T6-1, T6-2) sont réglés. Un seul écart moyen reste : « Fixer la date » est offert sur Villa Idrissi,
mais sans l'avertissement du dossier réseau.

## Points à rejouer en premier
- (a) Bande des jours : « Dim 27 ! manque », « 6 jours de pose, 3 prêts et 3 avec un manque ». Le Planning du 27 dit « Riad Fassi, Raccordement, 2 manquent ». D'accord (`reel`, `planning-dim27`). Le lundi 28 ne dit pas la même chose des deux côtés : T8-2.
- (b) « Ma journée » : aucun article à stock 0 sous « À charger » (`ma-journee-1440`, `ma-journee-390`).
- (c) Villa Idrissi : « Fixer la date » offert, le dialogue s'ouvre ; avertissement ABSENT (`idrissi`, `fixer-date`) : T8-1.
- (d) Les 11 lignes mènent à `/chantiers?id=<id>`. Clic réel sur 70 et 71 : la bonne fiche s'ouvre (`lien-fiche`, `lien-fiche-idrissi`).

## Sort des points du tour 7 : 7 RÉGLÉ ou tenu, 1 PARTIEL, 1 NON FAIT, 1 NON ESSAYÉ, 0 RÉGRESSION

| Id | Sort | Vu à l'écran | Preuve |
|---|---|---|---|
| T6-1 « Dim 27 » (moyen) | RÉGLÉ | Voir (a). | `reel`, `planning-dim27` |
| T6-2 « Ma journée » (moyen) | RÉGLÉ | « À charger : 12 panneaux mono 550W, 1 onduleur hybride 5kW et 1 autre », puis « Manquant : 1 coffret AC 25 A, 20 câbles solaire 6 mm² (au mètre) — prévenez le bureau ». | `ma-journee-1440`, `ma-journee-390` |
| T7-2 Villa Idrissi (moyen) | **PARTIEL** | Le bouton est là et s'ouvre sur « Planifier la pose · Villa Idrissi » (annulé). Aucun avertissement, ni sur la ligne (« Complet, déjà sorti du stock »), ni dans le dialogue. | `idrissi`, `fixer-date` |
| T6-3 recherche (mineur) | **NON FAIT** | « installation » rend les 11 chantiers, quand « À commander » dit « Aucun article ne correspond à la recherche » ; « transport » rend Omar Tazi. | `recherche-installation` |
| T6-4 imprimé | tient | « Manquant, pas en stock » aligné à gauche. | `impression-a-charger` |
| T6-5 Riad Fassi demain | tient | Sa ligne « Demain » est là. | `ma-journee-1440` |
| T7-1 serveur lent (mineur) | RÉGLÉ | Réponse retardée de 25 s : « Le serveur met du temps à répondre. Nouvel essai automatique dans quelques secondes. », bouton « Réessayer », deuxième appel parti seul. Plus de « Hors ligne ». | `rejeu-serveur-lent` |
| r3 électricité | RÉGLÉ | « Équipe Hamza · électricité dim. 27 » pour administrateur, directeur et responsable. Absent pour l'Admin Ventes. | `reel` |
| r4 nouvelles, r5 à 1024 | tiennent | Message avec la date de livraison (rien envoyé) ; lignes de 107 à 144 px à 1024. | `nouvelles`, `1024` |
| r6 « Voir la demande » | NON ESSAYÉ | Aucune demande sur la base ; en créer une ne se retire pas. | |

## Contre-vérifications
- Commercial : page ouverte, bloc « À charger demain matin » seul, aucun montant. OK.
- Article à stock 0 jamais « à charger » : bureau, Technicien (1440 et 390), imprimé, « Ma journée ». OK.
- Prestations non comptées : Fassi 3/5, Omar Tazi 8/8, Bennani et Idrissi 5/5, El Amrani 3/3, Nour 4/4, Ferme 2/4. OK.
- Chantiers 81 et 82 : « Nomenclature vide : à renseigner », absents de « En attente de livraison ». OK.

## Ce qui sépare de FIDÈLE

### Moyen
| Id | Écart | Attendu | Preuve | Fermable |
|---|---|---|---|---|
| T8-1 (suite de T7-2) | **« Fixer la date » sur Villa Idrissi sans un mot du dossier réseau, et trois réponses pour le même chantier le même jour.** Fiche 71 : « Fixer la date de pose. Attention : dossier réseau à renseigner. » ; Chantiers : « Matériel complet, date de pose à fixer, dossier réseau à renseigner » ; Planning : « Prête : matériel, acompte et dossier 82-21 en règle » ; Matériel : rien. De plus, l'avertissement que le serveur sait envoyer n'est jamais affiché : injecté en rejeu sur Idrissi, l'écran ne change pas. | La phrase d'avertissement sur la ligne quand le dossier est requis et non approuvé, sans bloquer ; une seule réponse partout pour un dossier « Non concerné ». | `idrissi`, `lien-fiche-idrissi`, `av-idrissi`, `rejeu-avertissement` | affichage : par le code ; sens de « Non concerné » : **décision de Reda** |

### Mineurs (n'empêcheraient pas FIDÈLE seuls)
| Id | Écart | Attendu | Fermable |
|---|---|---|---|
| T6-3 | Voir le tableau du sort. | Ne pas chercher dans les prestations, qu'aucune liste ne montre. | par le code |
| T8-2 (nouveau) | **« Lun 28 ! manque » à cause de la Ferme Aït Lahcen** (livraison prévue le 27). Le Planning du 28 ne dit rien du matériel sur la Ferme, seulement « Client à confirmer » (`planning-suivante`). | La même chose des deux côtés, par exemple « livraison dim. 27 » sur la carte du Planning. | par le code |
| T8-3 (nouveau) | **« 20 câbles solaire 6 mm² (au mètre) » sur « Ma journée »**, quand Matériel et l'imprimé disent « 20 m de câble solaire 6 mm² ». Se lit comme 20 câbles (`ma-journee-390`). | « 20 m de câble solaire 6 mm² ». | par le code |

« Nouveau chantier » absent : gardé (D-CHL5-12), non compté.

## Décision demandée à Reda
Un dossier 82-21 « Non concerné » (valeur par défaut) est-il « en règle », comme le dit le Planning, ou « à renseigner », comme le disent la fiche et Chantiers ?
La consigne donnée aux relecteurs est « Non concerné n'est jamais un manque » : elle donne raison au Planning.

## ACHT1403 : NON TENUE À L'ÉCRAN
« Fini quand » demande FIDÈLE, ou PROCHE sans écart nommé. Il ne reste qu'un écart moyen, T8-1.

## À ne pas casser
Forme à 1440 ; sept pastilles entières à 1440 et 1024 ; « Manquant » séparé à l'écran, sur l'imprimé et sur « Ma journée » ;
reprise seule quand le serveur est lent ; message de nouvelles avec la date de livraison ; comptes sans prestations ;
vues réduites du Technicien et du Commercial, sans montant ; fenêtre de commande qui s'annule sans rien créer ; Ctrl K ;
0 erreur console et 0 refus à l'ouverture pour les 7 profils.

## À vérifier (non prouvé)
- r6 et le circuit complet de demande.
- Enregistrer vraiment une date sur Villa Idrissi (dialogue ouvert puis annulé : une date posée ne se retire pas sans annuler).
- Un vrai chantier dont le dossier est requis et non approuvé : aucun parmi les lignes de Matériel, vu en rejeu seulement.
- Impression depuis un vrai téléphone.
- Lenteur : l'appel de la page prend 2,7 à 4,7 s. À 15:09, chez l'Admin Ventes, la page ne s'est pas affichée en 60 s, deux fois de suite, pile chargée ; rejouée trois fois ensuite, 3,8 à 5,8 s.
- Un refus 403 vu une fois en console chez l'Admin Ventes en suivant « Ouvrir la fiche » puis « Ouvrir le planning » ; route non identifiée, les deux écrans s'affichent (`av-ferme`, `av-idrissi`).
- `1024` montre « Ven. 25 Riad Fassi » avec « Sam 26 manque » : prise pendant qu'un autre relecteur déplaçait cette pose. Relu ensuite, ligne et bande sont d'accord.

## Ce que j'ai changé dans la base
- **Aucun chantier.** Ni commande, ni message, ni date, ni annulation, ni suppression.
- Un autre relecteur déplaçait la pose de Riad Fassi entre le 25 et le 26 pendant ma visite ; mes vues « Ma journée » et « à charger demain » ont été prises quand elle était au 25. À 15:15 elle est au 26.
- Écritures automatiques des sessions : mesure d'usage, et enregistrement de l'appareil du Technicien.
