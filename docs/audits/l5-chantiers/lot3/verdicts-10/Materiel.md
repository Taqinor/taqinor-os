# Matériel — verdict du tour 10 (relecteur neuf)

Écran `/chantiers/materiel`, pile 5261/8051, jeudi 24/12/2026. Tête servie : `306cc47fd7` (dossier `code-306cc47fd` ; `MaterielChantiers.jsx` et `MaJourneePage.jsx` identiques au commit ; le paquet servi ne porte pas de sha lisible).
Captures : `../preuve-10/Materiel-*.png`. « Rejeu » = réponse du serveur modifiée ou retardée dans le navigateur, écran réel, base intacte.

## Verdict : FIDÈLE

À 1440×900, avec les données de la maquette, aucun texte comparé ne bouge de plus de 4 px, mêmes tailles et graisses (`cote-a-cote-rejeu`).
Limite de la mesure : les textes que l'écran coupe en plusieurs morceaux (noms, compteurs) ne se comparent pas seuls ; ils ont été comparés à l'œil.
Le seul écart moyen du tour 8 (T8-1) est réglé. Aucun majeur, aucun moyen.

## ACHT1403 : TENUE À L'ÉCRAN

## Sort des points du tour 8 : 2 RÉGLÉS, 2 NON FAITS (mineurs), 0 RÉGRESSION

| Id | Sort | Vu à l'écran | Preuve |
|---|---|---|---|
| T8-1 dossier réseau (moyen) | **RÉGLÉ** | Villa Idrissi : « Dossier réseau (loi 82-21) à renseigner » sous « Complet, déjà sorti du stock », « Fixer la date » toujours offert. El Amrani (78, à déposer) : « Loi 82-21 : Dossier requis non approuvé (À déposer). » Nour (79, non concerné dit) : rien. Ferme (80, approuvé) : rien. La fiche de chacun dit la même chose, et le Planning ne contredit plus. | `reel`, `lignes-78-79`, `fiche-71`, `fiche-78`, `fiche-79`, `fiche-80`, `planning-suivante` |
| T8-3 « 20 câbles » (mineur) | **RÉGLÉ** (rejeu) | « Ma journée » : « Manquant : 1 coffret AC 25 A, 20 m de câble solaire 6 mm² — prévenez le bureau ». Rejeu nécessaire : rien ne manque demain sur la base. | `rejeu-ma-journee-390` |
| T6-3 recherche (mineur) | **NON FAIT** | « installation » rend les 11 chantiers, quand « À commander » dit « Aucun article ne correspond à la recherche. » ; « transport » rend Omar Tazi. | `recherche-installation` |
| T8-2 lundi 28 (mineur) | **NON FAIT** | Matériel : « Lun 28 ! manque » (Ferme, livraison le 27). Planning du 28 : la Ferme porte seulement « Client à confirmer ». | `reel`, `planning-suivante` |

Points déjà réglés, rejoués, qui tiennent : T6-1 (sam. 26 et dim. 27 « manque », comme le Planning), T6-2, T6-4 (imprimé), T7-1 (serveur lent : message et nouvel essai seul, `rejeu-serveur-lent`), T7-2, r3, r4, r5 (1024).

## Temps de chargement, Admin Ventes (lignes visibles)
4,4 s, 2,6 s, 2,6 s. Administrateur : 4,8 s, 3,1 s, 3,2 s. Aucune page vide.
Une fois, pile partagée, la vue 1024 de l'administrateur n'a pas montré ses lignes en 30 s ; rejouée, 3,7 s (1366 : 3,1 s).

## Mineurs restants (tous fermables par le code)
- T6-3 : ne pas chercher dans les prestations, qu'aucune liste ne montre.
- T8-2 : dire « livraison dim. 27 » sur la carte du Planning du 28.
- T10-1 (nouveau) : Riad Fassi, posé samedi 26, a aussi son dossier à renseigner (fiche 70), mais sa ligne ne montre que le manque ; l'avertissement n'apparaît que sur les lignes complètes (`reel`, `fiche-70`).
- T10-2 (nouveau) : deux tournures pour la même chose, « Dossier réseau (loi 82-21) à renseigner » et « Loi 82-21 : Dossier requis non approuvé (À déposer). », la seconde coupée après « (À » à 1440 (`lignes-78-79`).
- T10-3 (nouveau, écran Fiche) : l'Admin Ventes qui suit « Ouvrir la fiche » déclenche un refus 403 en console sur `chantiers/80/confirmation-date-pose/` ; la page s'affiche (`av-ouvrir-fiche`). C'est le 403 non identifié du tour 8.

« Nouveau chantier » absent : gardé (D-CHL5-12), non compté. Rien n'attend Reda sur cet écran.

## À ne pas casser
Forme à 1440, sept pastilles entières à 1440 et 1024 ; avertissement qui ne bloque pas « Fixer la date » ; silence sur 79 et 80 ;
« Manquant » séparé à l'écran, sur l'imprimé et sur « Ma journée » ; « 20 m de câble » partout ; comptes sans prestations (Fassi 3/5, Ferme 2/4) ;
81 et 82 « Nomenclature vide : à renseigner » ; vues réduites du Technicien et du Commercial ; aucun montant pour les 7 profils ;
0 erreur console et 0 refus à l'ouverture pour les 7 profils.

## À vérifier (non prouvé ou non reproduit)
- « Ma journée » du Technicien à 1440 a affiché « Liste non chargée » deux fois de suite (`ma-journee-reel-1440`) à un moment où la pile était lente. Rejouée trois fois, 45 s chacune : « Rien, tout est déjà sorti ». Cause non prouvée ; je n'ai pas vu si la page réessaie seule.
- r6 « Voir la demande » : aucune demande sur la base, en créer une ne se retire pas.
- Enregistrer une date sur Villa Idrissi : dialogue ouvert puis annulé.
- Impression depuis un vrai téléphone.

## Ce que j'ai changé dans la base
- Conditions GPS acceptées pour `rev_technicien` (bouton « J'ai lu et j'accepte », une fois), comme permis.
- Écritures automatiques des sessions : mesure d'usage, appareil du Technicien, et au moins 23 lignes au journal des problèmes (surtout pendant les vues du Technicien).
- Aucun chantier, commande, message, date, annulation ni suppression.
