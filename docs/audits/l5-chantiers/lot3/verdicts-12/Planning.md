# Tour 12 : « Planning » (1440 x 900)

Pile locale 5261/8051, tête servie 85267443ff, base semée au jeudi 24/12/2026, séance de 22:33 à 22:52, horloge du navigateur figée au 24/12.
Profils : rev_directeur, rev_responsable, rev_adminventes, rev_technicien. Captures : `lot3/preuve-12/Planning-*.png` ; côte à côte : `Planning-cote-a-cote-21.png` et `-28.png`.
Verdict repris : `verdicts-9/Planning.md`.

## Verdict : PROCHE

Aucun majeur. Le moyen que le code pouvait fermer (la météo sans issue) est fermé.
Deux choses empêchent FIDÈLE : la hauteur des lignes du haut s'écarte de plus de 4 px, et la météo n'affiche ni ciel ni température.
**ACHT1404 : tenue au sens « PROCHE » ; tous les écarts restants sont nommés ci-dessous.**

## Sort des points du tour 9

| Point | Sort | Vu |
|---|---|---|
| PLA6-M1 b, météo sans issue (moyen) | **FERMÉ** | « Météo inconnue pour 4 chantiers : renseigner la position » ouvre « Position des chantiers » (quatre champs) ; la vue Carte ouvre la même fenêtre (`meteo-position`, `vue-carte`). Enregistrement non essayé |
| PLA6-M1 c, ciel et température | **TOUJOURS LÀ** | Attend le fondateur |
| PLA6-M2 ligne « Dossier réseau (loi 82-21) » de la fiche | **TOUJOURS LÀ** | Fiche 71 : le clic ne fait rien (`fiche71-dossier`) |
| PLA6-M2 champ trompeur « Régime : Non concerné » | **FERMÉ** | Régime « À renseigner », comme le statut, « Suggéré : Déclaration » (`detail71-reseau`) |
| F1 l'essentiel sous le pli | **TOUJOURS LÀ** | Semaine du 21 : deux cartes « À placer » sur cinq et un bout de la troisième ; une carte et un bout chez l'Admin Ventes |
| F3 texte de « Passer outre » | NON JUGEABLE | Il faut tenter un placement sur une absence : une écriture |
| PLA8-F1 recherche nom et ville | FERMÉ | « kasbah marrakech » : Hôtel Al Kasbah en avant, le reste grisé (`recherche`) |
| PLA8-F2 « Retirer » sur une pose commencée | FERMÉ | « Cette pose a déjà commencé : elle ne se retire plus du planning. » (`kasbah`) |
| PLA8-F3 poignée chez l'Admin Ventes | FERMÉ | Plus de poignée |
| PLA9-F1, PLA9-F2 (page Calendrier) | NON JUGEABLE | Il faut glisser une pose ; hors de cet écran |

**« Prêts à poser » : Planning 2, Aujourd'hui 2, avec rev_directeur. TENU.** Également 2 et 2 pour le Responsable et l'Admin Ventes. Technicien : 0 contre 1 (connu, correction en cours).

## Mesures (pixels, maquette puis réel)

| Repère | Maquette | Réel | Écart |
|---|---|---|---|
| Flèches, titre, bascules | y 108 | y 102 | -6 |
| Trait sous les jours | y 212 | y 189 | -23 |
| Début de la grille | y 249 | y 234 | -15 |
| Trait de la légende | y 835 | y 844 | +9 |
| Écart entre les cartes de droite | 16 | 10 | -6 |
| Cadres extérieurs | 108-1068, 1084-1424, 88-884 | identiques | 0 |

J'ai ramené la page à trois équipes, comme la maquette, dans mon seul navigateur et sans rien écrire : les écarts restent les mêmes alors que la place ne manque plus (`simule-3-equipes-28`). C'est donc la forme, pas la quantité.
Sur ces deux captures simulées, « 1 chantiers » et « CHT-202612-0001 » viennent de ma coupe, pas du produit.

## Ce qui sépare encore l'écran de la maquette, liste exacte

### Se corrige sans le fondateur
1. **T12-PLA-1, forme (la seule qui dépasse 4 px).** Rendre aux lignes du haut et aux cartes de droite les hauteurs de la maquette, au moins quand il y a quatre équipes ou moins.
2. **T12-PLA-2, mineur.** « À placer · 2 chantiers prêts à poser, avec ou sans date » : le titre passe sur deux lignes (maquette : une) et la liste n'en montre qu'un prêt, Villa Idrissi. Le second, Bennani, est dans la grille de la semaine suivante. On cherche le deuxième.
3. F1, mineur : cartes « À placer » sous le pli la semaine du 21.
4. PLA6-M2, mineur : la ligne du dossier 82-21 de la fiche n'est pas cliquable.
5. **T12-PLA-3, mineur.** Admin Ventes : « position à renseigner par le bureau », alors qu'elle est le bureau. Ailleurs l'écran dit « un responsable des chantiers ».
6. F3 et PLA9-F1, PLA9-F2 : à rejouer avec droit d'écrire.
7. Boutons ajoutés par rapport à la maquette : « Indisponibilité » et « Autres vues ». Utiles ; seule la date de la semaine en est serrée contre le bouton.

### Attend une décision du fondateur
1. **Météo sur les sites.** La maquette montre « Soleil 19° », « Pluie · Fès 12° ». L'écran dit « Météo inconnue » tant qu'aucune position n'est saisie. À décider : prendre la météo de la ville du chantier quand la position manque, et montrer ou non le ciel et la température.
2. **Dossier 82-21 non rempli.** Aujourd'hui l'écran prévient et laisse placer. À décider : bloquer ou prévenir.

Non compté : « Nouveau chantier » absent (D-CHL5-12).

## À ne pas casser
Conflits nommés avec leur remède ; « Régler le conflit de jeudi » arrive rempli (Équipe Karim, Karim Poseur) ; congés et prises hachurés ; deuxième conflit annoncé (« Aussi : ») ; recherche qui grise au lieu de cacher.

## À vérifier (non compté)
- Changer de semaine prend 0,9 à 1,7 s sans aucun signe : un second clic saute deux semaines.
- Météo après la saisie d'une position.
- « Tous les chantiers », vue Carte : « 14 chantiers sans position », sans lien vers la fenêtre de saisie (autre écran).

## Non essayé
Placer, déplacer, retirer, valider un remède, saisir une position : ce sont des écritures.

## Laissé dans la base
Rien, hors connexions et compteurs d'usage écrits par l'application.
