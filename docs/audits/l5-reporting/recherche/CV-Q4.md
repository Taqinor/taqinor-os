# Contre-vérification de la lane Q4 (preuves mesurées sur la facilité)

## En tête

- Fichier contrôlé : `T3-Q4-preuves-mesurees-facilite.md`. Date : 01/01/2027.
- Points « page lue » : **26**. Points « extrait seul » (comptés, non rouverts) : **6** (Q8, Q9, Q22, Q26, Q29, Q30).
- Rouverts : **26 sur 26** : 22 `chiffre`, 3 `principal` sans chiffre (Q2, Q14, Q16), 1 `échantillon` (Q18).
- Outils : `WebFetch`, puis `Read` sur les PDF que l'outil a enregistrés. Aucune recherche `WebSearch`.
- Parties non lues : la fin de trois pages HTML longues (PMC7234950, Frontiers, arXiv 2602.06792). Les faits contrôlés
  figuraient dans la partie lue.

## Tableau

| fichier | n° | type | verdict | ce que dit la page | URL rouverte | écart ou remarque |
|---|---|---|---|---|---|---|
| Q4 | Q1 | chiffre | CONFIRME | « we found a linear decline in accuracy with increasing frames across seven tasks » | https://par.nsf.gov/servlets/purl/10503945 | 141, 360, 5, 2 à 70, pente -2,6 % par 4 courbes : exacts. Portée : courbes d'un réseau électrique, écran d'ordinateur d'au moins 9,4 x 6,6 pouces, recrutés en ligne aux États-Unis ; ni cartes de chiffres, ni téléphone. |
| Q4 | Q2 | principal | CONFIRME | « there was not a threshold at which the number of frames exceeded users' cognitive capacity in our test context » | idem | La lane coupe « in our test context ». La cause « recherche visuelle » est ce que les auteurs suggèrent, pas une mesure directe. |
| Q4 | Q3 | chiffre | PARTIEL | « time constraints significantly reduced accuracy for Identify 1 » et « Identify 3 » | idem | La limite de 40 s touche deux des trois tâches de recherche (pas Identify 2). Première phrase et citation exactes. |
| Q4 | Q4 | chiffre | CONFIRME | « 76.11 (7.61), whereas it is 71.70 (8.80) » ; F = 13,613, p < 0,001 | https://pure.uva.nl/ws/files/18532127/effects_of_performance_report_layout.pdf | 183 étudiants de licence, 8 responsables, 8 mesures : exacts. La mesure est l'indulgence des notes, pas leur justesse. |
| Q4 | Q5 | chiffre | CONFIRME | « The average number of metrics per dashboard display was 28, with a wide range from 7 to 84. » | https://pmc.ncbi.nlm.nih.gov/articles/PMC8599723 | 10 hôpitaux ; aucun effet mesuré. |
| Q4 | Q6 | chiffre | PARTIEL | « The quantity of information is appropriate for performing tasks » (Table 3) | https://pmc.ncbi.nlm.nih.gov/articles/PMC9977530/ | 29 études exact. Aucun seuil ni critère sur le nombre d'indicateurs, mais il existe un critère sur la quantité d'information ; « aucun critère » est un peu trop fort. |
| Q4 | Q7 | chiffre | CONFIRME | « although a what-if analysis leads to higher task performance, it may also reduce SA » | https://pmc.ncbi.nlm.nih.gov/articles/PMC7234950 | 83 étudiants de master. |
| Q4 | Q10 | chiffre | PARTIEL | Table 2 : tableau .754 / graphique .719 ; temps 175.914 / 154.515 | https://www.interruptions.net/literature/Speier-DS03.pdf | Chiffres exacts, mais l'étude ne teste pas cet écart tableau / graphique dans cette case (le p = .900 porte sur l'interaction avec les interruptions). La tâche comprend aussi des additions et soustractions. |
| Q4 | Q11 | chiffre | CONFIRME | « That spatial tasks are always best addressed using spatial formats was also confirmed » | idem | .793 contre .662 : exacts, sans interruption (à écrire). Même réserve : pas de test de la case seule. |
| Q4 | Q12 | chiffre | CONFIRME | « Without interruptions, tables resulted in higher accuracy than graphs » | idem | .829 / .679 et .677 / .729 exacts. La tâche « complexe » est un classement de sites par coût (jusqu'à 30 données, 18 calculs), pas la lecture d'un montant. |
| Q4 | Q13 | chiffre | CONFIRME | « Bar Chart, Table and Pie Chart were significantly more accurate than Line Chart » | https://ar5iv.arxiv.org/html/1709.08546 et https://arxiv.org/pdf/1709.08546 | 180 personnes, 5 à 34 points, préférence pour le tableau : exacts. Les auteurs notent que le camembert a pu être aidé par ses étiquettes chiffrées. |
| Q4 | Q14 | principal | **FAUX** | « Characterize Distribution — Accuracy: No significant main effect was found. » | idem | Vrai pour la corrélation seulement. Pour la répartition, aucune forme n'est plus juste selon le tableau de résultats (le texte de la section 5 cite la courbe, jamais le nuage : l'article se contredit). La consigne « éviter tableau et camembert » (G5) vise la corrélation seule. |
| Q4 | Q15 | chiffre | PARTIEL | « participants in the graph conditions also saw a graphical representation » | https://pure.uva.nl/ws/files/18532127/effects_of_performance_report_layout.pdf | F = 0,488, p = 0,486 exacts. Mais on ne compare pas tableau et barres : le groupe « graphique » avait les mêmes chiffres PLUS des barres, et les auteurs disent leur manipulation peut-être trop faible. La mesure est l'indulgence des notes, pas la lecture. |
| Q4 | Q16 | principal | CONFIRME | « performed with tables as well as or better than with graphs » | https://www.frontiersin.org/articles/10.3389/fpsyg.2013.00980/full | La citation de la lane est coupée avant « as well as or better than with graphs » ; son résumé est juste. |
| Q4 | Q17 | chiffre | CONFIRME | « the bar presentation format is slightly better than the tabular one » | https://jmis-web.org/articles/701 | 24 études, 16 cumulées, 1988. Résumé seul. |
| Q4 | Q18 | échantillon | PARTIEL | « PLA exhibited greater heterogeneity in task performance as well as differences in best-performing visualization types for some tasks. » | https://arxiv.org/pdf/2503.02699 | Plus lents, justesse comparable : exact. « La meilleure forme varie davantage selon la personne » fond deux constats : performances plus dispersées, et meilleure forme différente pour certaines tâches. Âge : 60 ans et plus. |
| Q4 | Q19 | chiffre | CONFIRME | « 51.28% (201/1130) vs. 44.16% (155/1130), P=.05 » | https://pmc.ncbi.nlm.nih.gov/articles/PMC6231727 | 6776 / 6766, 6,2 % : exacts. Écart à la limite du seuil (P = .05). Panel web d'adultes américains, diabétiques suréchantillonnés ; « cible » = une plage cible médicale, pas un objectif chiffré. |
| Q4 | Q20 | chiffre | **FAUX** | « decreased negative reactions to HbA1c=6.2% test results » | idem | La baisse du découragement et de l'urgence est rapportée pour le résultat de **6,2 %**, pas 8,2 %. Pour 8,2 %, aucun effet de la cible sur aucune mesure en tableau (tous P > .07). |
| Q4 | Q21 | chiffre | CONFIRME | « review conversations raise profits by 7%-8% » | https://docs.iza.org/dp12446.pdf | 224 responsables, toutes les deux semaines, effet disparu avec la prime : exacts. Document de travail. |
| Q4 | Q23 | chiffre | PARTIEL | « labels for pie charts were located outside of the graph » / « direct labelling for CCW-tree maps » | https://www.psychologie.uni-wuerzburg.de/fileadmin/06020330/Methoden/Publikationen/Huestegge_Poetzsch_2018.pdf | 15 personnes, 2,36 / 5,03 %, 0 / 11,11 % exacts. Le 0 contre 11,11 % mélange la forme et l'étiquetage (camembert étiqueté à l'extérieur). La forme testée est un rectangle à deux colonnes, pas une barre empilée. |
| Q4 | Q24 | chiffre | CONFIRME | « performance for pie charts was significantly worse » | idem | 20 personnes, 21,9 / 19,2 / 18,5 %, écarts de moins de 5 points, 7 parts. |
| Q4 | Q25 | chiffre | PARTIEL | « much lower than the baseline bar, and also lower than the bar with decile visual cues » | https://arxiv.org/pdf/1908.00630 | 316, 1 415, 1,7665 / 2,3458 exacts. « Les deux barres précédentes » : la lane n'en a cité qu'une. Surtout elle omet que la barre à repères tous les 10 % et la barre à échelle ont une erreur nettement plus basse que le camembert (figure 9 : environ 0,9 et 0,5). |
| Q4 | Q27 | chiffre | CONFIRME | « typically best used on a single module, like a video or a card » | https://nngroup.com/articles/skeleton-screens/ | Seuils 1 s, 2 à 10 s, moins de 10 s, plus de 10 s : exacts. Aucune mesure propre. |
| Q4 | Q28 | chiffre | CONFIRME | « "Looped Animation + Skeleton Screen" is most effective in shortening users' perceived wait time. » | https://researchdiscovery.drexel.edu/esploro/outputs/graduate/991021889414404721 | 134 personnes, mémoire de master, juin 2024, données d'enquête. |
| Q4 | Q31 | chiffre | PARTIEL | « Color-only averaged 72.9% and redundant 76.9% » ; pas de test direct entre les deux | https://arxiv.org/html/2602.06792v1 | 100, 76,9 / 69,4 exacts, mais 69,4 % regroupe couleur seule ET forme seule. Face à la couleur seule, le gain est d'environ 4 points, sans test direct rapporté. Tâche : corrélation sur nuages de points, pas des libellés ni des statuts. |
| Q4 | Q32 | chiffre | CONFIRME | « had a significantly lower mean photo score than CVN subjects » | https://pmc.ncbi.nlm.nih.gov/articles/PMC12643291 | 55, 15, p < 0,001, 4 sur 15 : exacts. Ne teste aucun doublage de la couleur. |

## Décompte

| verdict | `chiffre` (22) | `principal` (3) | `échantillon` (1) | total (26) |
|---|---|---|---|---|
| CONFIRME | 14 | 2 | 0 | **16** |
| PARTIEL | 7 | 0 | 1 | **8** |
| FAUX | 1 | 1 | 0 | **2** |
| ILLISIBLE | 0 | 0 | 0 | **0** |
| SANS-SOURCE | 0 | 0 | 0 | **0** |

## Points à corriger dans la lane

### FAUX
- **Q20** : « Pour le résultat de 8,2 %, la cible ne change rien. Pour le résultat de 6,2 %, la cible réduit découragement et
  sentiment d'urgence en tableau (face à l'absence de cible). »
- **Q14** : « Pour la corrélation, courbe et nuage plus justes, tableau et camembert à éviter. Pour la répartition, le
  tableau de résultats ne trouve aucun écart de justesse significatif. »

### PARTIEL importants
- **Q15** : « Ajouter des barres aux chiffres cible / réel n'a pas changé l'indulgence des notes. La lecture n'a pas été
  mesurée. » La ligne « sur un rapport cible / réel, aucun effet (Q15) » du § 7 est à corriger de même.
- **Q31** : « Couleur + forme : 76,9 % contre 72,9 % pour la couleur seule (pas de test direct), sur des nuages de
  points. »
- **Q25** : « Le camembert bat la barre nue ; la barre à repères tous les 10 % ou à échelle fait nettement mieux que le
  camembert. » Le § 7 (« pour deux parts, le camembert a battu la barre sans repère ») doit ajouter cette seconde
  moitié.
- **Q23** : préciser que l'écart 0 / 11,11 % compare aussi deux étiquetages différents.
- **Q10** : « écart non testé », à reprendre au § 7 (« l'écart sur les valeurs est faible et le graphique est plus
  rapide »).
- **Q3, Q6, Q18** : précisions mineures (voir tableau).

### Affirmations hors points numérotés (§ 5 à § 7) qui dépassent les études
- § 5.1 : « 5 sources » est faux. Q10 à Q14, Q16 et Q17 viennent de **4** sources (S6, S10, S7, S8).
- § 5.2 et § 3.1 : Q4 ne teste pas « chaque élément de plus coûte » (8 mesures dans tous les groupes). Seule l'étude
  des petites courbes (Q1 à Q3) porte sur la quantité ; Q4 porte sur le rangement.
- § 6, « juger juste » (Q4) : l'étude mesure l'indulgence des notes, pas la justesse.
- § 6, « Peu de cartes, celle à traiter mise en évidence » (Q1 à Q3) : testé sur des courbes, avec mise en évidence des
  deux courbes à comparer, pas sur des cartes ni sur « celle à traiter ».
- § 6, « Montants exacts en liste ou tableau » : Q12 est un classement avec calculs ; Q13 trouve barres et camembert
  aussi justes que le tableau. Seule la courbe est moins bonne (Q13).
- § 6, « Courbe ou barres pour la tendance » (Q11, Q14) : Q14 ne teste pas la tendance.
- § 6, « Un seul repère, le plus utile (la cible) » (Q19) : l'étude compare une plage cible médicale à la place de la
  plage standard ou ajoutée à elle, sur un résultat fictif. Elle ne dit rien d'un objectif commercial.
- § 6, « Couleur doublée d'un mot ou d'une forme » (Q31, Q32) : aucun des deux n'a testé un mot.
- § 6, camembert (Q23 à Q25) : aucune des trois études ne compare le camembert à des barres ordinaires séparées. Avec
  5 parts, l'expérience 1 de Huestegge donne même le camembert meilleur en écart relatif (11,5 contre 19,3 %, p = .004).
- § 7, « 70 petites courbes restent utilisables » (Q2) : la page dit qu'il n'y a pas de seuil d'effondrement, pas que
  70 courbes sont utilisables ; les auteurs disent qu'un excès de vignettes peut les rendre illisibles.
- § 7, pente -0,007 pour la tendance : chiffre exact, mais la justesse de départ de cette tâche à deux réponses
  (monte / descend) est déjà basse (moyenne 0,61).

## Échantillon

Après les points `chiffre` et `principal`, il ne reste qu'un point (Q18), et il n'est pas CONFIRME (1 sur 1).
**ÉCHANTILLON EN ÉCHEC : le reste du fichier est à relire.** En pratique, il ne reste aucun point « page lue » non
rouvert : les 26 l'ont été. Restent non contrôlés les dates et la colonne « résultat » du tableau des pages (§ 2), les
refus R1 à R6 et les 6 points « extrait seul ».

## Sources refusées

Aucune parmi les pages rouvertes. Les sites refusés par la lane n'ont pas été retentés.

## Textes adressés aux agents

Aucun vu sur les pages lues.
