# Réception, tour 12 : PROCHE

Pile `127.0.0.1:5261`, tête annoncée `85267443ff` (aucun écran ne l'affiche), jeudi 24/12/2026, 1180×820 (maquette), 390×844 et 360×640.
Profils : Responsable, Directeur, Technicien. Chantiers : 73, 74, 75, 77. Captures : `../preuve-12/Reception-*.png` (noms abrégés sans ce préfixe), côte à côte `Reception-cote-a-cote.png`.

RC7-4 et RC7-5, les deux points demandés, sont fermés ; RC7-5 l'est avec une limite dite plus bas. Rien ne cache le bas de la liste à 390.
Un seul point moyen empêche FIDÈLE : RC7-3, pas de « Modifier » sur une réserve. Il se corrige sans le fondateur.
La forme tient sur 75 : page de 820 px, signature à y 553, bouton doré à y 661, colonnes et titres à 0 px. Les blocs qui montent (« Réserves » de 126 px) suivent l'absence d'essai saisi.

## Sort des écarts du tour 10
| Id | Sort | Ce que j'ai vu | Preuve |
|---|---|---|---|
| RC7-3 (moyen) | **TOUJOURS LÀ** | 75 : seulement « Lever » et « Retirer » | `cote-a-cote`, `75-390-entier` |
| RC7-4 (moyen) | **FERMÉ** | « Ouvrir la fiche du chantier » ouvre « Jalons, 2 réserves ouvertes », onglet visible à 1180 et à 390. Les adresses `onglet=jalons`, `materiel`, `photos` ouvrent le bon onglet à 390 | `ouvrir-fiche-75-1180`, `-390`, `adresse-*-390` |
| RC7-5 (moyen) | **FERMÉ, avec une limite** | « Annuler » : la page reste à 399 px, de 0,1 à 3 s. « Lever » confirmé : reste à 399 px, « Réserve levée. » visible. **Limite** : pour ne rien changer dans la base, la réponse du serveur était simulée dans mon navigateur ; « Retirer » confirmé n'a pas été rejoué | `dlg-Lever-390`, `dlg-Retirer-390`, `lever-simule-390` |
| RC10-2 | **TOUJOURS LÀ**, mineur | Deux lignes de pièces visibles sur 7 (75) ou 15 (73, 77), trois sur 5 (74) ; six dans la maquette | `75-1180`, `73-1180`, `74-1180` |
| RC10-4 | **TOUJOURS LÀ**, mineur | 73 à 1180×820 : bouton « Faire signer la réception », inactif, coupé par le bas de la carte ; on l'atteint en faisant défiler | `73-1180` |
| RC8-5 | **TOUJOURS LÀ**, mineur | « Dossier réglementaire loi 82-21 », « PV de mise sous tension », « Note de structure » dans la carte tournée vers le client (les deux derniers lus dans le texte de la page 73, plus bas dans la liste) | `75-390-entier` |
| RC7-8 | **TOUJOURS LÀ**, mineur | Fil de 75 : « Réserve ajoutée (Recette) » | `Fiche-adminventes-75-photos-1440` |
| RC7-9 | **TOUJOURS LÀ**, mineur | « Omar Chraibi » sans « M. » | `cote-a-cote` |
| RC10-1, RC10-3 | NON JUGEABLES | Demandent une réserve avec montant ou une photo coupée : cela écrirait dans la base | |
| RC7-10 à RC7-14 | **TOUJOURS LÀ**, mineurs | Voir la liste du fondateur | `cote-a-cote` |

## Bas de la liste à 390 (demandé)
Aucune barre fixe sur cette page. En bas, les 7 pièces sont entières, le bouton doré et la phrase dessous aussi (`75-390-bas`, `75-390-entier`). Même résultat à 360×640 (`75-360`). Aucune cible sous 44 px.

## Liste exacte de ce qui sépare encore l'écran de la maquette
### Se corrige sans le fondateur
1. **RC7-3, moyen** : « Modifier » une réserve (ACHT1972). La tâche ne vise que le texte et la gravité ; la date et le responsable étaient aussi dans le constat.
2. Les pièces « Remis au client » ont un tiret, pas de case à cocher (ACHT1973).
3. RC10-2 : deux ou trois pièces visibles au lieu de six (ACHT1974).
4. RC10-4 : bouton coupé en bas de 73 (ACHT1974).
5. RC8-5 : trois libellés de métier devant le client (ACHT1974).
6. RC7-8 : « (Recette) » au fil (ACHT1974).
7. RC7-9 : pas de « M. » (ACHT1974).
8. RC10-1 (ACHT1959) et RC10-3 (ACHT1974) : à rejouer.
9. RC12-1, nouveau, mineur : à 360, l'étape 1 dit « En cours · aucun es… », texte coupé (`75-360-entier`). À 390 elle est entière.

### Attend une décision du fondateur (mineurs)
1. RC7-10 : « Ajouter » à la place de « Dicter » (D-CHL5-42).
2. RC7-11 : « Le client est prévenu quand elle est levée » absent (D-CHL5-43).
3. RC7-12 : la phrase sous le bouton explique les deux temps de la signature ; la maquette promet le dossier par WhatsApp (D-CHL5-44).
4. RC7-13 : notice d'utilisation et numéros de série absents de la liste (D-CHL5-45).
5. RC7-14 : « La création ne se fait pas depuis cet écran » au lieu de « Créer maintenant » (D-CHL5-46).

### Écarts gardés, pas comptés
« Lever » et « Retirer », « 1 onduleur » et la date de pose en tête, « Tout est enregistré », « Aperçu du procès-verbal (PDF) », « Générer le pack de remise ».

## À ne pas casser
- Positions 553 et 661 sur 74 et 75 ; page qui ne bouge plus à 390 ; confirmations qui citent la réserve.
- 73 : la raison du refus est dite en clair (« le chantier est à l'étape En cours… »).
- Technicien : « Version sans montant », pas de « Reste à régler », « demandez-la au bureau » ; 75, hors de son équipe : « introuvable ou vous n'y avez pas accès » (`technicien-73-1180`, `technicien-75-1180`).

## Pas essayé
- Signature et état signé : interdits. Pack de remise : il écrirait des pièces. PDF du procès-verbal : pas ouvert à ce tour.
- La grille des 6 contrôles de la maquette : aucun chantier regardé n'a d'essai saisi. Sa fidélité n'est donc **pas jugée**.
- Réserve avec photo : aucune dans ces chantiers.

## Données
Rien changé sur cet écran.
