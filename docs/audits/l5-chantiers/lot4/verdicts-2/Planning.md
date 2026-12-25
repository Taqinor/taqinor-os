# Planning — PROCHE

Relecteur neuf FIDELITE4b, lot 4 tour 2. Pile `chl5` (front 5261), commit b13448bbf3, horloge du navigateur au vendredi 25/12/2026 10:30 (+01:00). Jugement rendu à l'aveugle, avant toute lecture de `verdicts-1/`. Captures dans `docs/audits/l5-chantiers/lot4/preuve-2/`. « simulé » = réponse de lecture remplacée dans le navigateur, toute écriture bloquée.
Colonne « Se ferme sans le fondateur ? » : oui, ou le numéro de la décision ouverte.

Maquette : `maquettes/captures/Planning.png`. Captures : `Planning-reel-dir.png`, `Planning-reel-21.png`, `Planning-reel-21-aplacer.png` (défilé), `Planning-reel-28.png`, `Planning-dir-regler.png`, `duo-Planning-charge.png`.

Même structure : semaine, légende, conflit en bleu nuit avec bouton doré, À placer, Charge.

## Écarts de fidélité

| n° | Où | Maquette | Écran réel | Mesure | Se ferme sans le fondateur ? |
|---|---|---|---|---|---|
| 1 | En-tête des jours | ciel et température chaque jour | seulement les jours à risque (« Pluie · Fès* ») et « 2/4 positions à renseigner » | 6 cases sur 6 sans température | D-CHL5-40 |
| 2 | Charge de la semaine | jours alignés sur le bord droit | les lignes courtes ne touchent pas le bord : « 1 jour · lun. 21 », « 0 jour » | 18 px et 63 px de retrait | oui |
| 3 | À placer | quatre cartes visibles, aide visible | quatrième carte coupée et aide « Glissez une carte… » sous le pli, il faut défiler | zone de 244 px pour 391 px de contenu | oui |
| 4 | À placer, sous-titre | « prêts à poser, sans date » | « 1 prêt à poser, daté ou non » | texte | oui |
| 5 | Proposition dans la grille | raison « Sec à Fès, matériel arrivé » | « Proposé ici… avec Hamza Ouazzani · Valider », sans raison | une ligne | oui |
| 6 | En-tête | trois vues | « Indisponibilité » et « Autres vues » en plus | 2 boutons | oui |
| 7 | Régler le conflit | « Le client sera prévenu. » | « Le client n'est pas prévenu automatiquement » | texte, exact à ce jour | oui |
| 8 | Cartes et légende |  | icône d'agenda sur chaque carte, « Conflit » en légende, « * météo de la ville » | ajouts | oui |

## Déjà tranché par le fondateur (ne compte pas)

Météo de la ville quand la position manque ; pastille à une lettre (D-CHL5-14).

## Écarts de données (ne comptent pas)

Cinq équipes au lieu de trois et sept jours (pose un dimanche) : lignes inégales, la cinquième coupée (668 px visibles pour 730). « Attend l'acompte » au lieu de « Attend le matériel ». Semaine du 28 : aucun conflit.

## À ne pas casser

La carte de conflit explique son choix et ouvre un dialogue déjà rempli (ouvert, jamais validé).

## Pas pu juger

Une semaine à trois équipes et deux conflits comme la maquette ; le glisser-déposer (écriture).

## Sort des écarts du tour 1 (lu après le jugement)

| Écart du tour 1 | Sort | Preuve |
|---|---|---|
| L4-PLA-1 barre qui recouvre les cadres rouges | fermé : chaque chantier est empilé dans son cadre | `Planning-reel-21.png` |
| L4-PLA-2 « Proposé » repousse le nom de l'équipe | fermé : sous le nom | `Planning-reel-21.png` |
| L4-PLA-3 pastille météo coupée | fermé : « Pluie · Fès* » entier | `Planning-reel-21.png` |
| F1 « À placer » coupé | partiel : 3 cartes entières sur 5 au lieu de 2, la suite en défilant | `Planning-reel-21-aplacer.png` |
| 5. Carte de conflit 259 px pour 232 | partiel : 240 px | `Planning-reel-21-geo.json` |
| 1 et 6. Hauteur des cartes | mesuré semaine 28 : Riad et Kasbah 71,6 px (maquette 86), Bennani 75,6 px (maquette 92), départ y 254 (maquette 264) ; Congé 75,9 px et Proposé 95,8 px (maquette 86) | cartes de chantier : encore là ; Congé et Proposé : partiel |
| Ciel et température | encore là, D-CHL5-40 | `Planning-reel-28.png` |

Contrepartie de L4-PLA-1 : la barre continue d'un chantier de quatre jours est devenue quatre cartes séparées ; la rangée de l'Équipe Hamza monte à 238 px et la cinquième équipe passe sous le pli. Régression : aucune autre.
