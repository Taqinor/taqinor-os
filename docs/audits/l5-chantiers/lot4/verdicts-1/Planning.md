# Planning, lot 4 tour 1 : PROCHE

Pile `chl5`, commit 42a4922390, horloge du navigateur figée au vendredi 25/12/2026 (10 h 30, UTC+1). Captures : `../preuve-1/`. Types : a FORME, b DONNÉE, c clé NON SERVIE, d GARDÉ. « Simulé » = réponse du serveur remplacée dans le navigateur, rien n'est écrit dans la base.

Profil rev_responsable, 1440 × 900, semaines du 21 et du 28. Captures : `Planning-reel-21.png`, `Planning-reel-28.png`, `Planning-dessus-dessous.png`, `Planning-simule-3eq-21.png` et `-28.png` (3 équipes comme la maquette), `G1-plan-Mois.png`, `G1-plan-Carte.png`.

Cadres et filets sont ceux de la maquette : titre y 108, trait sous les jours y 212, grille y 249, légende y 836, cartes de droite espacées de 16. Les cartes de la grille sont plus basses et plus serrées, et deux éléments de la semaine du 21 se gênent.

## Sort des écarts

| Id | Sort | Vu | Preuve |
|---|---|---|---|
| T12-PLA-1 cadres | réglé | mesures ci-dessus | `Planning-reel-28-geo.json` |
| T12-PLA-2 décompte « prêt à poser » | réglé | « 1 prêt à poser, daté ou non », une seule carte prête | `Planning-reel-21.png` |
| PLA6-M2 lien du dossier réseau | réglé | sur la fiche 73, ouvre le détail à la section 82-21, « Statut du dossier » sélectionné | `G4-fiche73-8221.png` |
| PLA6-M1 météo | partiel | pluie affichée avec « météo de la ville » ; ni soleil ni température (D-40) | `Planning-reel-21.png` |
| F1 « À placer » coupé | non fait | semaine du 21 : 2 cartes sur 5 visibles, carte de 225 px ; la 3e coupée, y compris à 3 équipes | `Planning-simule-3eq-21.png` |

## Liste exacte de ce qui sépare encore l'écran de la maquette

Se corrige sans le fondateur :
1. (a) Hauteur des cartes : Riad Fassi 71,6 au lieu de 86 ; Bennani 75,6 au lieu de 92 ; Kasbah 71,6 au lieu de 86. Marge du haut environ 9 px au lieu de 14 ; départ à y 254 au lieu de 264.
2. (a) **L4-PLA-1**, semaine du 21 : la barre « Usine Atlas Plast » (y 254, 44 px) recouvre le haut des cadres rouges du vendredi 25 et du dimanche 27. Le cadre du vendredi ne nomme aucun des chantiers en conflit ; la maquette les empile dedans.
3. (a) **L4-PLA-2** : « Proposé mer. 30 » et « Proposé lun. 28 » sont dans la colonne Équipes, collés à l'initiale. Ils repoussent le nom « Équipe Youssef » d'environ 70 px.
4. (a) **L4-PLA-3** : pastille météo coupée, « Pluie · F…* ». La ville ne se lit pas ; maquette « Pluie · Fès 12° ».
5. (a) Carte de conflit 259 px au lieu de 232 ; textes de « À placer » 8 px trop haut.
6. (a) Cartes Congé (environ 103 px) et Proposé (114 px) au lieu de 86.

Attend une décision du fondateur : ciel et température (D-CHL5-40) ; règle 82-21 (D-CHL5-41).

Vient des données semées : 5 équipes au lieu de 3, donc « Omar Tazi » coupé en bas et « Solo Poseur » sous le pli ; 7 colonnes quand le dimanche travaille. À 3 équipes, les rangées tiennent (simulé).

Écarts gardés : boutons « Indisponibilité » et « Autres vues ».

À ne pas casser : semaine du 28 sans défilement ; « Régler le conflit » prérempli, avec sa raison ; conflit expliqué dans Mois et Charge.

À vérifier : Carte à fond gris, un seul point (fond de carte extérieur peut-être injoignable ici). T12-PLA-3 : avec rev_adminventes, page ouverte sans erreur, mais le texte visé n'a pas été comparé.

Non essayé : glisser-déposer ; enregistrement d'une solution de conflit.

Laissé dans la base : rien.
