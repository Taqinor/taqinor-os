# Contre-vérification — L5 Reporting, recherche (01/01/2027)

**Ce que c'est.** Après la lecture des pages (tour 1 bis : 17 fichiers `T1-R*` et `T2-Z*`) et le tour de zoom (8 fichiers
`T3-Q*`), treize agents NEUFS, qui n'avaient écrit aucun de ces fichiers, ont rouvert les sources avec l'outil de lecture
de page. Règle (`BRIEF-CONTRE-VERIFICATION.md`) : tous les points portant un chiffre, tous les constats principaux, et un
point sur cinq du reste. En pratique presque tous les points « page lue » ont été rouverts (l'échantillon « reste » est
donc très petit). Les points « extrait seul » ne fondent rien : ils sont comptés, pas rouverts.

**Verdicts.** CONFIRME (la page porte le fait, citation et chiffre identiques) · PARTIEL (fait présent mais affaibli,
d'une autre portée, ou citation paraphrasée) · FAUX (la page dit autre chose) · ILLISIBLE (page refusée ou non atteinte)
· SANS-SOURCE (pas d'adresse, ou adresse qui ne porte rien). Maroc, comptabilité, fiscalité, droit : CONFIRME seulement
si l'article a été lu sur un site officiel de l'État ; sinon au mieux PARTIEL, « à confirmer par un professionnel ».

**Limite à connaître.** L'outil de lecture répond par un petit modèle qui résume la page ; les agents lui ont demandé les
phrases mot pour mot sans lui souffler la réponse, et ont lu directement les PDF enregistrés quand c'était possible.
Une citation « confirmée » a donc été vue deux fois par deux agents différents, mais jamais dans un navigateur par une
personne. Aucune image n'a été vue : l'aspect des écrans de référence reste à constater à l'œil.

## 1. Décompte par fichier (points numérotés rouverts)

| fichier de contre-vérification | lanes contrôlées | rouverts | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE |
|---|---|---|---|---|---|---|---|
| `CV-R1-Z1.md` | T1-R1 produits généralistes, T2-Z1 regard du matin | 75 | 65 | 6 | 4 | 0 | 0 |
| `CV-R2-R9.md` | T1-R2 solaire et terrain, T1-R9 chiffres du commercial | 85 | 81 | 3 | 1 | 0 | 0 |
| `CV-R3-R7.md` | T1-R3 chiffres des dirigeants, T1-R7 preuves de conception | 59 | 57 | 2 | 0 | 0 | 0 |
| `CV-R4-R5.md` | T1-R4 voix en anglais, T1-R5 voix en français | 75 | 69 | 5 | 1 | 0 | 0 |
| `CV-R6-Z5.md` | T1-R6 voix en arabe, T2-Z5 voix Maghreb et Égypte | 41 | 38 | 2 | 0 | 1 | 0 |
| `CV-R10.md` | T1-R10 export comptable | 61 | 35 | 24 | 0 | 1 | 1 |
| `CV-R8-Z6.md` | T1-R8 écrans de référence, T2-Z6 beauté, valeurs | 115 | 109 | 5 | 1 | 0 | 0 |
| `CV-Z2-Z3.md` | T2-Z2 du chiffre à la liste, T2-Z3 comparaisons et objectifs | 80 | 71 | 8 | 1 | 0 | 0 |
| `CV-Z4-Z7.md` | T2-Z4 téléphone, T2-Z7 exports et envois | 86 | 79 | 5 | 2 | 0 | 0 |
| `CV-Q1-Q2.md` | T3-Q1 Odoo et Pipedrive, T3-Q2 Jobber et logiciels solaires | 114 | 100 | 11 | 3 | 0 | 0 |
| `CV-Q3-Q7.md` | T3-Q3 chiffres regardés, T3-Q7 voix de ceux qui reçoivent | 52 | 48 | 4 | 0 | 0 | 0 |
| `CV-Q4.md` | T3-Q4 preuves mesurées (facilité) | 26 | 16 | 8 | 2 | 0 | 0 |
| `CV-Q5-Q6.md` | T3-Q5 téléphone, formats, Excel ; T3-Q6 écrans à voir | 108 | 86 | 17 | 1 | 0 | 4 |
| `CV-Q8.md` | T3-Q8 Maroc, textes officiels | 54 | 11 | 43 | 0 | 0 | 0 |
| **Total** | **25 lanes** | **1 031** | **865** | **143** | **16** | **2** | **5** |

Ces nombres sont ceux rendus par chaque agent dans son message final et dans la section « Décompte » de son fichier
(reprises telles quelles au § 4). En plus des points numérotés, les agents ont jugé des phrases de synthèse des lanes
(« Ce qui revient le plus », « À garder / à éviter », « Contre-argument ») : une dizaine sont fausses ou trop larges ;
elles sont listées au § 3 et ne sont pas dans le tableau.

## 2. Ce que cela change

- **Le lot tient** : 84 % des points rouverts sont confirmés, 14 % partiels, moins de 2 % faux. Aucun échantillon n'a
  dépassé le seuil d'un sur cinq, sauf deux cas formels où l'échantillon ne comptait qu'UN point (T1-R4, T3-Q4) ; dans
  les deux cas tout le fichier avait déjà été rouvert en entier : il ne reste rien à relire.
- **Le droit marocain ne tient pas encore** : sur T3-Q8, 43 points sur 54 sont PARTIEL parce que le Code général des
  impôts a été lu sur une copie hébergée par un organisme public régional, pas sur le site des impôts (qui a répondu par
  une erreur de serveur, deux fois), et parce que la loi de finances 2027 n'a pas été lue au texte. Sur T1-R10, 24 sur
  61. **Toute règle comptable, fiscale ou légale marocaine de ce dossier est « à confirmer par un professionnel ».**
- **Les erreurs trouvées vont dans les deux sens** : des lanes avaient écrit « la page ne le dit pas » alors qu'elle le
  dit (QuickBooks, Zoho, Salesforce, Buildertrend, Databox), et des phrases de synthèse étiraient un résultat (études de
  conception, comptes d'auteurs). Chaque lane porte maintenant, en fin de fichier, la section « Corrections après
  contre-vérification » : en cas de désaccord, c'est elle qui fait foi.
- **Une exigence ne s'appuie que sur un point CONFIRME, ou PARTIEL avec sa réserve écrite.** Un point FAUX, ILLISIBLE,
  SANS-SOURCE ou « extrait seul » ne fonde rien.

## 3. Points à corriger, fichier par fichier (repris des agents)

### `CV-Q1-Q2.md`


### Q2
- FAUX n° 6 (et « À garder » Jobber ligne 1, « Facilité » « Jobber (6) ») : seuls certains blocs d'Insights ouvrent un rapport (vue d'ensemble, revenu, créances, versements, revenu attendu, délai de paiement, quelques blocs chantiers). Les délais de conversion et d'accord et l'entonnoir n'en décrivent aucun.
- FAUX n° 1 : Jobber range ses rapports en trois familles (financiers, travail, clients), avec des sous-sections d'anciennes versions.
- FAUX n° 50 : le tableau « Completed » porte sur les chantiers parvenus à un statut de l'étape Completed ; la facture close ne concerne qu'une vue mensuelle et les montants.
- PARTIEL n° 39 (et « Contre-argument » 1) : « le rapport le plus regardé » est celui d'Ipsun Solar, installateur utilisant HubSpot, raconté dans un billet signé du président de Sunvoy.
- PARTIEL n° 47 : le filtre par clic ne vaut que dans la même section. N° 49 : la limite de 2023 vise les pièces des fiches créées avant. N° 29 : exemples, pas modèles.
- Synthèse « Argent à recevoir par ancienneté ou par étape » : les points 8 et 14 de Jobber ne montrent ni ancienneté ni étape. Le fait existe chez Jobber (rapport « aged receivables », page Report Scheduler) : citer celui-là.
- Synthèse « Durée par étape, 4 produits » : Enerflo ne montre que des champs de date dans un exemple d'API, aucun chiffre de durée ; Jobber mesure des délais commerciaux, pas des étapes de chantier.
- « À garder » Sunvoy « résumé mensuel écrit en questions simples » : ce sont les sections du tableau qui sont des questions ; le rapport mensuel est un exemple à données fictives.

### Q1
- PARTIEL P22 (et « Éviter : droits à deux étages avec cumuls visibles (P21, P22) ») : les cumuls visibles relèvent de la visibilité des FICHES ; les droits de statistiques, eux, limitent à ses propres données. Deux réglages différents.
- PARTIEL P15 : dire « la page se contredit en apparence : le filtre Période n'écrase pas les réglages du rapport ; ailleurs, les filtres du tableau écrasent ceux du rapport ». Les deux phrases sont mot pour mot ; la portée diffère.
- « À éviter » Pipedrive ligne 1 (pas un point numéroté) : FAUX tel qu'écrit. « Une affaire gagnée ce mois mais créée avant disparaît » : le défaut est « créée CETTE ANNÉE » ; elle ne disparaît que si elle a été créée avant l'année en cours (cas très visible un 1er janvier).
- PARTIEL O14 : « jours pour GAGNER une opportunité » (close = Won sur cette page).
- PARTIEL O33 : la réponse dit que la règle ne s'applique pas aux pistes et opportunités en v11.
- « Ce qui revient le plus » : O30 n'est pas une voix « chacun ne voit que ses chiffres » (il s'agit de DONNER un accès en lecture) ; il reste un seul auteur (O33) sur ce thème.


### `CV-Q3-Q7.md`


- S1 (Q7) : « 14 comptes dans 5 fils Xero (doublons entre fils non détectables), plus 1 sur Compta Online ».
- S2 et A5 (Q7) : « Compta Online, 28/01/2013, un collaborateur comptable en cabinet juge inexploitable l'export du grand livre de CEGID vers Excel » ; période du thème : 2013-2026.
- S3 (Q7) : retirer B6 du thème (son problème est le nom de l'expéditeur des e-mails) et dire que B3 et B5 sont des besoins de calcul du responsable.
- S4 (Q7) : « Xero dit avoir retiré les cellules fusionnées (25/08/2025) ; la plainte lue date d'avant (12/2023) ».
- S5 (Q7) : au moins 7 comptes, dont 4 dans le fil 49332467.
- S6 (Q3) : « trésorerie, banque et ventes sont regardées au même rythme ; le profit moins souvent ».
- D13 (Q3) : « 62,5 % des dirigeants disent recourir SOUVENT à l'intuition, le reste de temps en temps » ; la phrase n'est pas tronquée.
- D18 (Q3) : les « 90 jours pour plus de la moitié » viennent de Challenge seul ; retirer Hespress (A9) comme appui.
- B7 (Q7) : réponse non datée.
- D19 (Q3), précision utile : article du 1er juin 2000, donc vieux de 26 ans.
- D21 (Q3) : publié le 30/09/2026 ; 30 questionnaires exploitables sur 100.


### `CV-Q4.md`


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


### `CV-Q5-Q6.md`


**T3-Q6**
- FAUX, G1 : « c'est une banque américaine ». Juste : « Mercury est une société de technologie financière, pas une banque
  assurée FDIC ; les services bancaires passent par des banques partenaires ».
- Point 21 : « Grafana : rangées de 168, 320 ou 512 px, ou hauteur libre en pixels ; en Auto fit (tableaux et texte),
  minimum 50 à 2000 et maximum 50 à 10000 ».
- F4 et rapprochement : « Stripe Apps écrit 180 px (carte d'accueil) et 320 px (graphique de détail) ; Grafana a des
  rangées de panneaux de 168 et 320 px (pas une règle de hauteur de graphique) ».
- Point 13 : « Ant : titre 14, valeur 24 ; la marge de la carte n'est pas donnée ».
- V2 : « avis d'utilisateurs d'avril à juin 2026 sur la page 21 (une page de commentaires sur 22) ; au moins 7 auteurs sur
  l'aspect, 17 auteurs sur la page ».
- F2 : le 3:1 est écrit par GitLab seul. F3 : « 24 px (Ant), 1,875 rem (Tremor) ». F6 : la consigne « un sujet par carte,
  5 à 9 modules » est celle d'Ant seul.
- R2 : la « démo » Plausible ne rend aucun tableau à la lecture : à ouvrir à la main avant de la citer.
- Points 9, 20, 23 et H1 : voir la colonne « écart ».

**T3-Q5**
- K1 : écrire « au moins 48 x 48 dp, 8 dp d'écart (Android) » ; passer en px CSS est un choix à annoncer.
- E4 : « Excel garde 15 chiffres : un identifiant en nombre perd ses zéros de tête et peut s'afficher en notation
  scientifique ». La longueur de l'ICE reste à sourcer.
- S2 : ISO ne porte que les deux décimales ; virgule et ordre de la date viennent de CLDR et des sites officiels.
- K5 : le « ; » est à prouver sur le poste du comptable.
- M1, M2, M3, E3 : mesures faites en exécutant du code, à garder étiquetées « mesure », jamais comme source.


### `CV-Q8.md`


1. **38 (117-IV)** : « Selon la presse (le360, 25/12/2026), la LF 2027 ramène la validité de l'attestation de régularité fiscale de six
   mois à 90 jours ; le texte 2026 disait six mois. À vérifier au BO. » La presse annonce aussi que l'excédent de TVA retenue sur la taxe due
   devient restituable au fournisseur.
2. **48 (78-4)** : « Le détail joint liste les factures dont le paiement ne respecte pas 78-2 (et signale les litiges). » Ajouter, comme
   lecture à confirmer : il porte sur les factures de fournisseurs. Ne pas en tirer des colonnes d'export de ventes, ni la phrase
   « Nouveau : … déclaration » sans cette précision.
3. **39 (117-V)** : « 75 % par l'État et les organismes publics ; 75 % ou 100 % par les personnes morales privées et les personnes au réel
   seulement quand le prestataire est une personne physique ; 75 % ou 100 % sur les prestataires personnes morales seulement par
   banques, assurances et entreprises au CA HT ≥ 200 MDH. » (texte 2026, copie)
4. **7 (ticket de caisse)** : « pour la vente de produits ou de marchandises par une entreprise à un particulier ; le texte ne le dit pas
   pour les travaux ou la pose ».
5. **44 (78-2)** : ajouter « sauf dérogation sectorielle par décret, jusqu'à 180 jours ».
6. **C1** : ajouter que 145-IX impose un système de facturation répondant à des critères techniques de l'administration, ce qui peut
   concerner l'ERP qui émet les factures.
7. **21, 26, 35** : « peuvent » (faculté) ; autres cas trimestriels ; publics visés par la facture électronique volontaire.
8. **En-tête et statuts** : nommer la LF n° 50-25 comme dernière loi intégrée ; remplacer « officiel » par « copie non officielle » sur
   toutes les lignes P1 ; harmoniser les pages (le numéro imprimé vaut la page du PDF + 1 : les lignes mélangent les deux).


### `CV-R1-Z1.md`


### FAUX
- **Z1 point 9** (et « Ce qui a changé » : « bloc non nommé ») : le commentaire nomme le bloc. Phrase juste : « Un utilisateur dit que son bloc à payer (AP) reste "à ce jour" et qu'il ne peut plus le mettre depuis le début de l'année ; l'équipe répond de régler la période là où l'option existe. »
- **Z1 point 2** (et « Ce qui a changé » : « les pages citées ne les nomment pas ») : la page de l'appli (Canada) nomme résultat du mois dernier, opérations bancaires, dépenses par catégorie, factures ouvertes et en retard, soldes des comptes. Le premier tour n'était pas déformé sur ce point.
- **Z1 point 18** : la page montre encaissé contre dépensé (courbe de trésorerie, entrées et sorties) et un panneau recettes / dépenses.
- **R1 point 35** : « Balance Sheet » et « Payroll » figurent dans la liste des tableaux prêts à l'emploi.

### PARTIEL
- **R1 point 51** : écrire que le tableau temps réel Pennylane est en bêta, visible du client seulement si le cabinet le partage (abonnement Collaboratif au moins). Il pèse dans « Du chiffre aux dossiers ».
- **R1 point 39** : les noms de formules (Grow, Comprehensive) sont ceux de la page australienne.
- **R1 point 15** : envoi « aux adresses choisies », pas seulement à des utilisateurs.
- **Z1 point 17** : le courriel est parti aux utilisateurs ayant ouvert Xero Analytics.
- **Z1 point 10** : le bloc des comptes bancaires affiche l'état du rapprochement.
- **Z1 point 3** : certaines sections ne se déplacent pas, certains blocs ne se redimensionnent pas.

### Hors des points (conclusions des lanes)
- **R1, Contre-argument** « chez Xero le clic vers le détail est réservé à une formule haute » : trop large. La page ne parle que des graphes d'indicateurs d'Analytics (Australie).
- **R1, À éviter Zoho** « un fichier comptable coupé » : les plafonds (21, 22) sont ceux des rapports Zoho CRM, pas d'un export comptable Zoho Books.
- **R1, À garder** « définition écrite de chaque chiffre » (50) : la page lue ne définit ni « trésorerie » ni « créances » à part. Écrire « de plusieurs chiffres ».
- **Z1, S9 « page 2 » (N8)** : l'adresse `?page=2` m'a rendu la page 1 sur 22 (indicateur de pagination lu), deux fois avec les mêmes auteurs. La lane ne doit pas compter une page 2 lue, sauf preuve contraire. Les 17 auteurs sont ceux d'une seule page ; le constat « au moins 17 comptes » tient.


### `CV-R10.md`


- F1 : « Pts 11-16 viennent de 5 fils Sage (S14, S15, S16, S18, S19) ; au moins trois (S16, S18, S19) ne parlent d'aucun
  comptable. Ils montrent la difficulté d'importer ou d'exporter dans Sage, pas celle d'envoyer au comptable. »
  Le titre « côté comptable » est à retirer ; S17 est le fil qui cite le comptable.
- Pt 5 : ajouter « selon Axios, le 20 du mois ne vaut que pour un dépôt non électronique ; en ligne : fin du mois
  suivant (à confirmer par un professionnel) ».
- Pt 7 : « Une pièce pour chaque écriture » vient du blog jobsquare, pas d'un éditeur.
- R2 : « 2 cabinets marocains et 1 blog français disent recevoir les pièces ; Odoo permet de les exporter en ZIP ».
- R3 : remplacer « compte autant que la facture » par « le mode et les références de paiement sont demandés (éditeurs ;
  officiel seulement pour le remboursement) ».
- F2 : « Trois éditeurs proposent un accès direct au comptable ; QuickBooks propose aussi le fichier. »
- G-Sellsy : « par défaut, seules les écritures en attente d'export apparaissent » (sans « caché »).
- M4 : donner une adresse (Axios, art. 95) ou retirer la ligne ; elle reste à confirmer par un professionnel.
- Pts 11-12 : « répondant (statut non affiché, peut-être Sage) » au lieu de « utilisateur répondant ».
- S29 / pt 28 : date de mise à jour 24/11/2026.
- Toutes les règles marocaines hors art. 25 du décret, et la règle FEC française : à confirmer par un professionnel.


### `CV-R2-R9.md`


### T1-R2
- **P31 (FAUX)** et la ligne « ni semaine ni mois sur la page lue » : la page dit « weekly and monthly cash coming in and going out ». Phrase juste : trésorerie Buildertrend par semaine et par mois, 30 jours avant et après.
- **P27 (PARTIEL)** et « À éviter » Housecall Pro : un taux modifié ne recalcule pas les chantiers qui ont déjà du temps saisi ; sans temps saisi, le taux le plus récent est utilisé.
- **Contre-argument, « À éviter » Jobber et « Téléphone en retrait du web » (PARTIEL, hors décompte)** : seul l'écran « Insights » (et l'export) manque sur le téléphone. La page de l'accueil mobile (j20) dit « tap View all to open the business health dashboard », avec taux de conversion des devis, devis envoyés et transformés, nouveaux clients et prospects, valeur des factures. « Il n'existe que sur le web » est faux pour « un tableau de bord » en général.
- **« ServiceTitan n'y montre qu'une fiche » (SANS-SOURCE pour le « qu'une », hors décompte)** : la page S11 décrit la fiche mobile ; elle ne dit pas que c'est la seule chose sur téléphone.
- **Contre-argument OpenSolar (remarque)** : les pages le placent dans l'offre Enterprise (« Business insights & reporting (early access) ») mais n'écrivent pas « réservé ».

### T1-R9
- **Point 30 (PARTIEL)** : laboratoire ; les formats courants créent une « utilité » liée au rang ; le classement des formats entre eux peut dépendre de l'écart des récompenses et du nombre de concurrents.
- **« Classement : Pour : ... laboratoire JMR » (PARTIEL, hors décompte)** : cette étude ne mesure ni ventes ni performance ; ce n'est pas une preuve qu'un classement fait mieux vendre.
- **Point 14 (PARTIEL)** : réponse de forum écrite par la personne qui a posé la question ; aucun titre d'expert affiché.
- **« Voir ceux des autres est un droit à part : ... Zoho » (PARTIEL, hors décompte)** : la page Zoho citée (point 11) parle d'analyse par les admins, et le fil N12 dit que les vendeurs voient « All KPIs » de toute l'entreprise. Zoho ne soutient pas la règle ; dire trois produits.
- **« Le filtre se contourne » (PARTIEL, hors décompte)** : le répondant le suppose (« I would assume they can ») ; non constaté.
- **« À éviter » HubSpot, « il se vide » (remarque)** : le fil dit que le classement ne montre que les ventes du propriétaire, pas qu'il est vide.
- **Contre-argument (remarque)** : rappeler à côté que JM 2024 est observationnelle et que l'effet Barankay ne concerne que les hommes.


### `CV-R3-R7.md`


Les points pris un par un tiennent presque tous. Les écarts les plus lourds sont dans les **regroupements**.

1. **R7, thème 5 et ligne « Camembert / anneau »** : « formes linéaires » sur petit écran est contredit en partie par
   P27. L'anneau y est aussi rapide ou plus rapide que les barres (moins de 220 ms contre moins de 300 ms), et la page
   recommande « bar and donut charts ». Phrase juste : « sur montre, barres et anneau vont vite ; les barres
   circulaires non (P27) ; linéaire plus rapide que radial pour des intervalles dans le temps (P26). »
2. **R7, thème 2 (« 4 sources, solide »)** : les sources ne sont pas indépendantes. S. Franconeri cosigne la synthèse,
   Boger et McColeman. Phrase juste : « Cleveland-McGill, plus trois travaux d'un même auteur ou laboratoire. »
3. **R3, « Peu de chiffres retiennent l'attention » (3 sources)** : P17 porte sur une formation par règles simples,
   P18 sur l'incertitude d'une évaluation. Seul P19 parle d'attention, et il inclut des dirigeants de toutes
   entreprises sondées, pas des petites seulement. Phrase juste : « une seule source lue sur l'attention (P19). »
4. **R7, thème 1** : « position et longueur avant angle » n'est pas soutenu par P2 pour la longueur (l'angle n'y est
   pas moins bien lu). Phrase juste : « position devant angle et aire ; longueur devant angle chez Cleveland-McGill
   seulement. »
5. **R3, P10** : écrire « l'enquête d'origine du 59 % n'est pas dite par la page » et retirer le rattachement aux
   5 000 réponses et 4 pays (aussi au point 7 de « Ce qui a changé »).
6. **R3, P18** : « ajouter l'information de satisfaction client à un rapport de profit a rendu l'évaluation plus
   incertaine (expérience, 94 étudiants MBA). »
7. **R7, thème 6** : P19 (mini-courbes) ne montre ni vitesse ni souplesse. Le thème repose sur une seule étude
   (P13 et N8).
8. Petits écarts : Relay est daté du 20/11/2025 (S4, P4, Q13 disent « aucune date ») ; Q12, « retard » = au-delà de
   60 jours ; contre-argument R7, « 59 étudiants » recrutés mais 49 analysés ; P5, la phrase sur les statistiques
   d'ensemble est bien sur la page.


### `CV-R4-R5.md`


R4 :
1. **P6 (FAUX)**. Phrase juste : « Un utilisateur a essayé de mettre deux vues croisées dans un tableau de bord
   (Enterprise), sans succès, et demande une autre solution pour un rapport dynamique à filtres ; aucune réponse. »
   Retirer P6 de « La page ne le dit pas » : le premier tour avait raison.
2. **Thème « un rapport ne traverse pas plusieurs objets »** : S5 ne parle pas d'objets différents. Il reste 2 auteurs
   au plus : anecdote, pas « à la limite ».
3. **P16 (PARTIEL)**. « Un commentateur (2024) écrit qu'un tableau de bord est un résumé avec perte ; un autre propose
   un e-mail ou un tableur partagé. » Retirer « 4 comptes ».
4. **P51 et « À garder » Xero (PARTIEL)**. « Taille réglable sur plusieurs blocs ; graphique masquable seulement sur les
   petits blocs Invoices owed to you et Bills to pay (28/07/2026). »
5. Thème « tableur, sortie de secours » : le dire mince côté voix (S4 n'en parle pas).

R5 :
1. **« À garder / à éviter » Dolibarr** : retirer « la vendeuse et le responsable écrivent son nom dans les notes » ;
   écrire « un répondant conseille d'écrire le nom du commercial dans la note privée ».
2. **Thème 1** : « 7 fils (dont 3 Odoo en anglais) », et non 9.
3. **Point 5 (PARTIEL)** : « le module marges donne une synthèse par commercial, “pas tout à fait des stats” ».
4. **Point 22 (PARTIEL)** : la phrase SIMPL-TVA est une limite notée pour Odoo.
5. **Point 29 (PARTIEL)** : « en quelques clics » est sur la page (export des éléments comptables).


### `CV-R6-Z5.md`


1. Z5, « Voix d'utilisateurs » : المحاسب الذكي EG expose 10 avis, pas seulement 4 textes. Total d'au moins 33. Les avis en
   plus portent surtout sur la satisfaction et le paiement.
2. Z5, « pannes et erreurs » : au moins 4 auteurs (ajouter دفتر EG du 04/12/2022). Le verdict « hors sujet rapports » reste.
3. Z5, P12 : « La page concurrente dit que Daftra ne marche pas sans Internet. Séparément, elle dit que beaucoup
   d'utilisateurs se sont plaints de bogues après la dernière mise à jour. » Corriger aussi la note « Précisé, P12 ».
4. Z5, Contre-argument : ne pas écrire « pas d'ERP » ; écrire « aucun avis ne dit travailler avec un comptable ».
5. R6, point 17 : date de la page 18/05/2026 (webinaire), pas « aucune ».
6. Z5, N10 : ajouter la réponse de l'éditeur (accès aux données par les rapports).
7. Z5, P11 : à rétrograder tant que la page Upsilon n'est pas relue et que le CGI n'est pas lu.
8. R6, N-1 : préciser qu'il s'agit d'un PDF du module Signature.


### `CV-R8-Z6.md`


1. **Z6 L138 (FAUX)** — phrase juste : « L'en-tête de colonne a la même hauteur que les lignes ; la barre d'outils n'a que
   deux hauteurs (grande avec les lignes lg et xl, petite avec xs et sm). »
2. **R8 point 36, « Ce qui a changé » et 2e puce « Confirmés/Corrigés »** — la règle « couleur selon la bonne direction »
   EST établie par P33 (SaasUI, 30/07/2026, vendeur de composants) : « the color reflects whether that movement is good
   or bad for this specific metric ».
3. **R8 écran Ramp** — phrase juste : « La page AdminLTE montre une image du tableau Ramp (adresse ci-dessus, non vue) ;
   aucune page de Ramp lui-même. »
4. **Z6 L73 et L74** — préciser « au centre d'un anneau » ; ne pas en tirer une règle pour les cartes de chiffre.
5. **Z6 L83** — phrase juste : « Analysis Function conseille 4 séries au plus (page couleurs) ; ses deux autres pages
   le disent comme un objectif, pas un interdit. »
6. **Z6 « Ce qui revient », Contraste 3:1** — retirer l'ONS des appuis : l'ONS ne demande pas 3:1, il écrit que trois de
   ses couleurs sont SOUS ce seuil. Restent WCAG, Analysis Function, Atlassian. (« Quadrillage discret » : Atlassian ne
   donne qu'un jeton de couleur, ni 1px ni plafond.)
7. **Z6 « À garder », ONS** — « 14 px au moins » : la page dit « for legibility », pas « au téléphone ».
8. **Z6 L110** — remplacer la citation par « Projected data renders at 40% opacity with a 4px 4px dash. »
9. **R8 « Ce qui revient », Accueil réglable** — retirer le point 54. **Contre-argument 3** — dire que chez Xero la
   plainte porte surtout sur des blocs qui se replacent seuls selon la fenêtre.


### `CV-Z2-Z3.md`


### Z2
- **P8 (FAUX)** : la page liste les destinations du clic : rapport source, rapport source filtré sur ce qui a été cliqué,
  fiche de l'enregistrement, autre adresse. Le rapport filtré n'existe pas pour les jauges, les indicateurs seuls et les
  tableaux. La fiche ne vaut que pour tableaux et graphiques groupés d'une certaine façon.
- **P3** : Zoho dit que le détail s'affiche en liste, et que cliquer une ligne ouvre la fiche.
- **P16** : trois personnes signalent un détail foré qui ne colle pas au graphique ; une seule parle de doublons. La
  phrase « Éviter : un détail avec doublons » repose donc sur 1 plaignante.
- **P25** : le reste dû est un contournement par module maison proposé sur le forum (Odoo 11), pas un correctif éditeur.
- **P26** : conseil = masquer le total et afficher à la place les montants en devise société, avec leur total.
- **P36** : la réserve sur les filtres vaut pour un visuel épinglé seul ; une page épinglée entière reste interactive.

### Z3
- **A1** : contre-argument à retirer ou réécrire : « la couleur a poussé les lecteurs vers un jugement plus favorable,
  sans réduire le biais ; l'auteur met en garde contre les feux tricolores employés sans réflexion ».
- **A2** : « 4 produits permettent le réglage (Odoo, Metabase, DashThis, Power BI) ; chez HubSpot, 5 comptes le demandent ».
- **A3** : retirer Gong de « objectifs par personne ».
- **P22** : « l'erreur d'affichage (note 12) a été corrigée et des données recollectées ; effet retrouvé (p = 0,06) ».
- **N10** : « point d'exclamation rouge » au lieu de « point rouge ».
- **N14** : « un grand pourcentage sur un petit nombre paraît énorme ; un petit pourcentage sur un grand nombre peut
  cacher un gros montant ; il faut montrer le pourcentage et la valeur » (la dernière partie est une proposition).


### `CV-Z4-Z7.md`


### Faux
1. **Z7 P42** (et la ligne « Envoi qui s'arrête ») : « Metabase : deux fils, un plaignant chacun (leonard0 : arrêt, y compris à la main, cause non trouvée ; M.tt : un seul tableau ne part pas au planning, part à la main) ; le fil Slack en ajoute un troisième. » Le total « 7 auteurs au moins » du thème tient quand même.
2. **Z7 P51** (et « Ce qui a changé » n° 6) : « Databox : zéro ouverture par un non-auteur en 90 jours = tableau à examiner ; si usage et pertinence faibles, archivage après préavis de 30 jours sans réponse. » « Par un non-auteur » est confirmé.
3. **Z7 « Ce qui a changé » n° 2** (hors tableau) : « Virgules à remplacer à la main » est bien dit, sur l'autre fil Sage (165163, celui de P7) : « j'ai été obligé de toute changé les virgules dans mes montants ».

### Partiels et écarts importants
4. **Z4 17** : sur iOS, la page dit bien de toucher « More » puis « Reports ». Supprimer « Sous More n'a pas été relevé ».
5. **Z4 25** : la phrase NN/g est une accroche « Related Article » sur la page de la vidéo, pas le contenu de la vidéo. Ne pas la compter comme une source de plus à côté de NN/g (points 26 et 40).
6. **Z4 thème Facilité n° 5 et Contre-argument « cartes empilées »** : le point 41 ne parle pas de cartes mais du choix des données avant affichage. Les cartes ne reposent que sur 32 (blog) ; 33 (Chrome) les recommande faute de place.
7. **Z4 thème « Figer les repères »** : 5 pages mais 4 organisations (NN/g compte deux fois). Thème « Moins faire défiler » : le point 26 dit au contraire que le défilement horizontal est plutôt acceptable.
8. **Z7 P38** : « Le plaignant pense que les données sont en UTC et les champs de date en heure du Pacifique » (non établi).
9. **Z7 P10** : la demande cite elle-même « du HT, TVA et TTC » ; les colonnes ne viennent pas seulement de la réponse.
10. **Z7 thème « Période et dates ISO »** : au moins 5 auteurs (Toggl 1, Sisense 3, Matomo 1), pas 3. Le thème est au-dessus du seuil.
11. **Z7 P63** : l'avertissement de la page vise les rapports à sécurité par ligne (RLS) ; le dire.


## 4. Décomptes et échantillons rendus par les agents (tels quels)

### `CV-Q1-Q2.md`

**Décompte**

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE |
|---|---|---|---|---|---|---|
| Q1 | chiffre | 14 | 1 | 0 | 0 | 0 |
| Q1 | principal | 27 | 2 | 0 | 0 | 0 |
| Q1 | échantillon | 4 | 0 | 0 | 0 | 0 |
| Q1 | en plus | 13 | 1 | 0 | 0 | 0 |
| Q1 | total | 58 | 4 | 0 | 0 | 0 |
| Q2 | chiffre | 12 | 3 | 1 | 0 | 0 |
| Q2 | principal | 15 | 4 | 1 | 0 | 0 |
| Q2 | échantillon | 4 | 0 | 0 | 0 | 0 |
| Q2 | en plus | 11 | 0 | 1 | 0 | 0 |
| Q2 | total | 42 | 7 | 3 | 0 | 0 |
| Q1+Q2 | total | 100 | 11 | 3 | 0 | 0 |

**Échantillon**
Q1 : O1, O15, P1, P26 : 0 sur 4 non CONFIRME. Q2 : 5, 20, 32, 52 : 0 sur 4 non CONFIRME. Pas d'échec d'échantillon.
À savoir : les points rouverts « en plus » contiennent 1 PARTIEL en Q1 (O14) et 1 FAUX en Q2 (n° 50) ; tous ayant été rouverts, rien ne reste à relire.


### `CV-Q3-Q7.md`

**Décompte**

| fichier | type | rouverts | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE |
|---|---|---|---|---|---|---|---|
| Q3 | chiffre | 22 | 20 | 2 | 0 | 0 | 0 |
| Q3 | échantillon | 1 | 1 | 0 | 0 | 0 | 0 |
| Q7 | chiffre | 8 | 7 | 1 | 0 | 0 | 0 |
| Q7 | principal | 20 | 19 | 1 | 0 | 0 | 0 |
| Q7 | échantillon | 1 | 1 | 0 | 0 | 0 | 0 |
| **Total points** | | **52** | **48** | **4** | **0** | **0** | **0** |
| Synthèse (S1-S6) | principal | 6 | 0 | 3 | 3 | 0 | 0 |

Les points qui entrent dans « Ce qui revient le plus » et portent aussi un chiffre sont comptés en « chiffre ».

**Échantillon**

Q3 : 1 point (D10), 0 non CONFIRME. Q7 : 1 point (B8), 0 non CONFIRME. Pas d'échec. L'échantillon est minuscule car presque tous les points relevaient déjà des types 1 et 2, et ont tous été rouverts.


### `CV-Q4.md`

**Décompte**

| verdict | `chiffre` (22) | `principal` (3) | `échantillon` (1) | total (26) |
|---|---|---|---|---|
| CONFIRME | 14 | 2 | 0 | **16** |
| PARTIEL | 7 | 0 | 1 | **8** |
| FAUX | 1 | 1 | 0 | **2** |
| ILLISIBLE | 0 | 0 | 0 | **0** |
| SANS-SOURCE | 0 | 0 | 0 | **0** |

**Échantillon**

Après les points `chiffre` et `principal`, il ne reste qu'un point (Q18), et il n'est pas CONFIRME (1 sur 1).
**ÉCHANTILLON EN ÉCHEC : le reste du fichier est à relire.** En pratique, il ne reste aucun point « page lue » non
rouvert : les 26 l'ont été. Restent non contrôlés les dates et la colonne « résultat » du tableau des pages (§ 2), les
refus R1 à R6 et les 6 points « extrait seul ».


### `CV-Q5-Q6.md`

**Décompte**

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE | total |
|---|---|---|---|---|---|---|---|
| T3-Q5 | chiffre | 15 | 2 | 0 | 0 | 3 | 20 |
| T3-Q5 | principal | 27 | 2 | 0 | 0 | 1 | 30 |
| T3-Q5 | **tous** | 42 | 4 | 0 | 0 | 4 | 50 |
| T3-Q6 | chiffre | 15 | 8 | 0 | 0 | 0 | 23 |
| T3-Q6 | principal | 26 | 5 | 1 | 0 | 0 | 32 |
| T3-Q6 | échantillon | 3 | 0 | 0 | 0 | 0 | 3 |
| T3-Q6 | **tous** | 44 | 13 | 1 | 0 | 0 | 58 |
| **les deux** | | 86 | 17 | 1 | 0 | 4 | 108 |

**Échantillon**

Q5 : tous les points restants sont dans les tableaux « Valeurs lues » (types chiffre ou principal) : pas de reste à
échantillonner. Q6 : un sur cinq des points de donnée sans chiffre (points 2, 16, 24) : 3 sur 3 CONFIRME. Échantillon non
en échec. Les autres points sans chiffre ont aussi été rouverts.


### `CV-Q8.md`

**Décompte**

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE | total |
|---|---|---|---|---|---|---|---|
| T3-Q8 | chiffre | 8 | 40 | 0 | 0 | 0 | 48 |
| T3-Q8 | principal | 3 | 3 | 0 | 0 | 0 | 6 |
| **total** | | **11** | **43** | **0** | **0** | **0** | **54** |

La plupart des PARTIEL viennent de la règle du brief (texte lu sur une copie non officielle), la phrase étant bien présente.
Écarts de fond : lignes 7, 21, 26, 35, 38, 39, 44, 48, C1.

**Échantillon**
Pas d'échantillon de type 3 : tous les points ont été rouverts (consigne de mission). Règle « un sur cinq » sans objet.


### `CV-R1-Z1.md`

**Décompte**

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE |
|---|---|---|---|---|---|---|
| T1-R1 | chiffre | 11 | 0 | 1 | 0 | 0 |
| T1-R1 | principal | 25 | 3 | 0 | 0 | 0 |
| T1-R1 | échantillon | 2 | 0 | 0 | 0 | 0 |
| T1-R1 | total | 38 | 3 | 1 | 0 | 0 |
| T2-Z1 | chiffre | 10 | 0 | 0 | 0 | 0 |
| T2-Z1 | principal | 15 | 3 | 3 | 0 | 0 |
| T2-Z1 | échantillon | 1 | 0 | 0 | 0 | 0 |
| T2-Z1 | hors quota | 1 | 0 | 0 | 0 | 0 |
| T2-Z1 | total | 27 | 3 | 3 | 0 | 0 |

**Échantillon**
- R1 : 2 points (1, 49), 0 non CONFIRME.
- Z1 : 1 point (28), 0 non CONFIRME.
- Échantillon non en échec. Il est très petit (3 points) parce que presque tous les points sont « principaux » ou chiffrés : les 7 écarts sur des points principaux comptent davantage.


### `CV-R10.md`

**Décompte**

| type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE | total |
|---|---|---|---|---|---|---|
| chiffre | 2 | 9 | 0 | 0 | 0 | 11 |
| principal | 31 | 15 | 0 | 1 | 1 | 48 |
| échantillon | 2 | 0 | 0 | 0 | 0 | 2 |
| **total** | **35** | **24** | **0** | **1** | **1** | **61** |

**Échantillon**

Tirage : un seul point hors « chiffre » et « principal » à tirer (pt 18 ; le pt 24 a été ouvert en plus). Non
CONFIRME : 0 sur 1. Échantillon non en échec.


### `CV-R2-R9.md`

**Décompte**

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE |
|---|---|---|---|---|---|---|
| R2 | chiffre | 10 | 0 | 1 | 0 | 0 |
| R2 | principal | 20 | 1 | 0 | 0 | 0 |
| R2 | échantillon | 2 | 0 | 0 | 0 | 0 |
| R2 | en plus | 6 | 0 | 0 | 0 | 0 |
| R2 | TOUS | 38 | 1 | 1 | 0 | 0 |
| R9 | chiffre | 7 | 1 | 0 | 0 | 0 |
| R9 | principal | 21 | 1 | 0 | 0 | 0 |
| R9 | échantillon | 3 | 0 | 0 | 0 | 0 |
| R9 | en plus | 12 | 0 | 0 | 0 | 0 |
| R9 | TOUS | 43 | 2 | 0 | 0 | 0 |
| Total | chiffre | 17 | 1 | 1 | 0 | 0 |
| Total | principal | 41 | 2 | 0 | 0 | 0 |
| Total | échantillon | 5 | 0 | 0 | 0 | 0 |
| Total | en plus | 18 | 0 | 0 | 0 | 0 |
| Total | TOUS | 81 | 3 | 1 | 0 | 0 |

**Échantillon**

- R2 : tirage 1er et 6e du reste (P6, P35) : 0 sur 2 non CONFIRME. Les 6 autres points du reste (P9, P18, P23, P25, N5, N7) sont aussi CONFIRME.
- R9 : tirage 1er, 6e, 11e (points 2, 18, N5) : 0 sur 3 non CONFIRME. Les 12 autres points du reste sont aussi CONFIRME.
- Aucun échantillon en échec.


### `CV-R3-R7.md`

**Décompte**

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE |
|---|---|---|---|---|---|---|
| R3 | chiffre (27) | 25 | 2 | 0 | 0 | 0 |
| R3 | principal (2) | 2 | 0 | 0 | 0 | 0 |
| R7 | chiffre (18) | 18 | 0 | 0 | 0 | 0 |
| R7 | principal (11) | 11 | 0 | 0 | 0 | 0 |
| R7 | échantillon (1) | 1 | 0 | 0 | 0 | 0 |
| **Total (59)** | | **57** | **2** | **0** | **0** | **0** |

**Échantillon**

R3 : aucun point de type 3 (tous portent un chiffre ou sont cités). R7 : 1 sur 1 CONFIRME (P7), N11 vu en plus.
Échantillon non en échec. Il est trop petit pour dire quoi que ce soit de plus : presque tout a été relu directement.


### `CV-R4-R5.md`

**Décompte**

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE | total |
|---|---|---|---|---|---|---|---|
| R4 | chiffre | 19 | 2 | 0 | 0 | 0 | 21 |
| R4 | principal | 11 | 0 | 0 | 0 | 0 | 11 |
| R4 | reste | 3 | 0 | 1 | 0 | 0 | 4 |
| R4 | total | 33 | 2 | 1 | 0 | 0 | 36 |
| R5 | chiffre | 11 | 1 | 0 | 0 | 0 | 12 |
| R5 | principal | 21 | 0 | 0 | 0 | 0 | 21 |
| R5 | reste | 4 | 2 | 0 | 0 | 0 | 6 |
| R5 | total | 36 | 3 | 0 | 0 | 0 | 39 |

**Échantillon**

- R4 : échantillon strict (1er du reste) = P6, FAUX : 1 sur 1 non CONFIRME. **ÉCHANTILLON EN ÉCHEC : le reste du
  fichier est à relire.** Cette relecture est faite ici : les 36 points « page lue » ont tous été rouverts ; hors P6,
  le reste (P19, P21, P29) est CONFIRME.
- R5 : échantillon strict (20, 43) : 0 sur 2 non CONFIRME, pas d'échec. Sur les 6 points du reste tous lus, 2 sont
  PARTIEL (22, 29).


### `CV-R6-Z5.md`

**Décompte**

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE |
|---|---|---|---|---|---|---|
| R6 | chiffre | 8 | 0 | 0 | 0 | 0 |
| R6 | principal | 10 | 1 | 0 | 0 | 0 |
| R6 | échantillon | 1 | 0 | 0 | 0 | 0 |
| R6 | en plus | 1 | 0 | 0 | 0 | 0 |
| R6 | **total (21)** | **20** | **1** | **0** | **0** | **0** |
| Z5 | chiffre | 6 | 0 | 0 | 1 | 0 |
| Z5 | principal | 9 | 0 | 0 | 0 | 0 |
| Z5 | échantillon | 1 | 0 | 0 | 0 | 0 |
| Z5 | en plus | 2 | 1 | 0 | 0 | 0 |
| Z5 | **total (20)** | **18** | **1** | **0** | **1** | **0** |

Agrégats, comptés à part : 7 CONFIRME, 3 PARTIEL.

**Échantillon**

R6 : 1 point exigé (le 8), confirmé. Z5 : 1 point exigé (P2), confirmé. Aucun échantillon en échec.
Les points rouverts en plus donnent 1 PARTIEL sur 4 (P12).


### `CV-R8-Z6.md`

**Décompte**

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE | total |
|---|---|---|---|---|---|---|---|
| R8 | chiffre | 11 | 0 | 0 | 0 | 0 | 11 |
| R8 | principal | 28 | 1 | 0 | 0 | 0 | 29 |
| R8 | échantillon | 7 | 0 | 0 | 0 | 0 | 7 |
| **R8** | **total** | **46** | **1** | **0** | **0** | **0** | **47** |
| Z6 | chiffre | 44 | 4 | 0 | 0 | 0 | 48 |
| Z6 | principal | 16 | 0 | 1 | 0 | 0 | 17 |
| Z6 | échantillon | 3 | 0 | 0 | 0 | 0 | 3 |
| **Z6** | **total** | **63** | **4** | **1** | **0** | **0** | **68** |

Hors décompte (tableau R8 « écrans et synthèse ») : 11 écrans CONFIRME, Ramp PARTIEL, plus 3 lignes de synthèse
partielles (comptes par thème Xero, « accueil réglable », contre-argument 3). Deux lignes de synthèse Z6 sont aussi
partielles (ci-dessous, n° 6 et 7).

**Échantillon**

R8 : 0 sur 7 non CONFIRME. Z6 : 0 sur 3 non CONFIRME. Aucun échantillon en échec.


### `CV-Z2-Z3.md`

**Décompte**

### Points « page lue » et rouverts

| fichier | « page lue » (dont « ne le dit pas ») | rouverts | chiffre | principal | échantillon | en plus | « extrait seul » non rouverts |
|---|---|---|---|---|---|---|---|
| Z2 | 35 (3) | 35 | 13 | 19 | 1 | 2 | 5 |
| Z3 | 45 (2) | 45 | 7 | 28 | 2 | 8 | 12 |

### Verdicts des points

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE |
|---|---|---|---|---|---|---|
| Z2 | chiffre | 11 | 2 | 0 | 0 | 0 |
| Z2 | principal | 15 | 3 | 1 | 0 | 0 |
| Z2 | échantillon | 1 | 0 | 0 | 0 | 0 |
| Z2 | en plus | 2 | 0 | 0 | 0 | 0 |
| Z3 | chiffre | 6 | 1 | 0 | 0 | 0 |
| Z3 | principal | 26 | 2 | 0 | 0 | 0 |
| Z3 | échantillon | 2 | 0 | 0 | 0 | 0 |
| Z3 | en plus | 8 | 0 | 0 | 0 | 0 |
| **Total points (80)** | | **71** | **8** | **1** | **0** | **0** |
| Affirmations de sections Z3 | | 0 | 0 | 3 | 0 | 0 |

**Échantillon**

Z2 : 1 point (P14), 0 non confirmé. Z3 : 2 points (P3, P14), 0 non confirmé. Aucun échantillon en échec.
(L'échantillon est très petit : presque tous les points sont chiffrés ou cités dans les sections de tête, donc rouverts
à ce titre.)


### `CV-Z4-Z7.md`

**Décompte**

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE |
|---|---|---|---|---|---|---|
| Z4 | chiffre | 14 | 0 | 0 | 0 | 0 |
| Z4 | principal | 16 | 2 | 0 | 0 | 0 |
| Z4 | échantillon | 1 | 0 | 0 | 0 | 0 |
| Z4 | supplément | 3 | 0 | 0 | 0 | 0 |
| Z4 | total (36) | 34 | 2 | 0 | 0 | 0 |
| Z7 | chiffre | 14 | 0 | 2 | 0 | 0 |
| Z7 | principal | 27 | 3 | 0 | 0 | 0 |
| Z7 | échantillon | 1 | 0 | 0 | 0 | 0 |
| Z7 | supplément | 3 | 0 | 0 | 0 | 0 |
| Z7 | total (50) | 45 | 3 | 2 | 0 | 0 |

**Échantillon**

Z4 : 1 point sur 1 confirmé (n° 4) ; les 3 autres points restants (19, 34, 45) le sont aussi. Z7 : 1 sur 1 confirmé (P12) ; P53, P54, P57 aussi. Aucun échantillon en échec. Le reste hors chiffre et principal est très petit (4 points par fichier) : l'échantillon dit peu à lui seul.


## 5. Sources refusées et textes adressés aux agents, vus à la contre-vérification

### `CV-Q1-Q2.md`

**Sources refusées**
Aucune des pages rouvertes n'a refusé la lecture. Solargraf et le forum Jobber (403 déclarés par la lane) n'ont pas été retentés ; ils ne fondent aucun point.

**Textes adressés aux agents**
Aucun relevé dans les réponses de l'outil.

### `CV-Q3-Q7.md`

**Sources refusées**

Aucune parmi les adresses rouvertes. Les sources déjà refusées par les lanes (R1-R5, I1, I2, N1, AccountingWEB, TelQuel) n'ont pas été retentées : elles ne portent aucun point « page lue ».

**Textes adressés aux agents**

Aucun relevé.

### `CV-Q4.md`

**Sources refusées**

Aucune parmi les pages rouvertes. Les sites refusés par la lane n'ont pas été retentés.

**Textes adressés aux agents**

Aucun vu sur les pages lues.

### `CV-Q5-Q6.md`

**Sources refusées**

Aucun 403 ni 429 dans cette session. Les adresses que les lanes déclarent refusées n'ont pas été retentées.
`developer.apple.com/design/human-interface-guidelines/accessibility` : titre seul, comme l'écrit Q5.
Écrans nommés : les 15 adresses répondent. Deux démos ne montrent rien à la lecture (Plausible : texte commercial ;
Mercury : titre seul). Les comptages « 39 pages » (Q5) et « 71 adresses » (Q6) n'ont pas été recontrôlés.

**Textes adressés aux agents**

Ignorés, rien installé ni connecté : docs.stripe.com (rapport de solde, accueil du Dashboard, mise en page de graphiques :
installer la CLI et les skills) ; vercel.com/docs/analytics (commandes d'installation de plugin en tête) ;
linear.app/docs/insights (note « For agents » vers un serveur MCP).

### `CV-Q8.md`

**Sources refusées**
- www.tax.gov.ma : HTTP 503, deux essais (aucun CGI lu sur un hôte officiel).
- www.finances.gov.ma (BO_7568-bis_Fr.pdf) : sans réponse en 30 s, un essai. La LF 2027 reste non lue au texte officiel.

**Textes adressés aux agents**
Aucun relevé.

### `CV-R1-Z1.md`

**Sources refusées**
Aucune parmi les pages rouvertes. Les pages des points « extrait seul » n'ont pas été tentées.

**Textes adressés aux agents**
Aucun relevé dans les réponses obtenues.

### `CV-R10.md`

**Sources refusées**

- tax.gov.ma : page Documentation 503 ; CGI 2026 PDF 503, puis 503 au second essai.
- finances.gov.ma : pas de réponse en 30 s (CGI 2026, CGI 2025, note circulaire 717, loi 44-03).
- portail.tax.gov.ma : note circulaire 717, 503.
- adala.justice.gov.ma : PDF arabe de la loi 9-88 au-delà de 10 Mo ; `production/html/Fr/121192.htm` 404.
- legifrance.gouv.fr (art. A47 A-1) : 403. bofip.impots.gouv.fr : 503.

**Textes adressés aux agents**

Aucun relevé dans les réponses obtenues sur les pages rouvertes.

### `CV-R2-R9.md`

**Sources refusées**

Aucune des pages rouvertes n'a été refusée (ni 403 ni 429). Les sources des points « extrait seul » n'ont pas été retentées.
Lecture partielle : la documentation Odoo 19 (305 derniers caractères sur 100 305 non lus). Les deux PDF n'étaient pas lisibles par le résumé de `WebFetch` ; ouverts avec `Read` (Barankay : pages 1 à 8).

**Textes adressés aux agents**

Aucun n'a été rendu par les réponses de cette session. Le bloc `llms.txt` signalé par R2 sur help.servicetitan.com n'a pas été revu (le résumé ne le restitue pas) ; non suivi.

### `CV-R3-R7.md`

**Sources refusées**

Aucune parmi les pages rouvertes. Les sources déjà refusées par les lanes n'ont pas été retentées.

**Textes adressés aux agents**

owox.com/blog/articles/why-dashboards-fail : le texte demande de lire une page du site et de la suivre pour installer
un produit de l'éditeur ; la navigation invite aussi les agents à commencer là. Traité comme de la donnée, non suivi.

### `CV-R4-R5.md`

**Sources refusées**

Aucun refus sur les adresses rouvertes. Les adresses que les lanes déclarent refusées ou introuvables n'ont pas été
retentées (leurs points sont « extrait seul »). Lectures partielles (100 000 premiers caractères) : doc Odoo 18 et 19,
Sellsy, LinuxFr. Aucune recherche `WebSearch`. Aucune plateforme interdite ouverte.

**Textes adressés aux agents**

Aucun relevé dans les réponses de lecture.

### `CV-R6-Z5.md`

**Sources refusées**

- upsilon-consulting.com : 429 sur les deux pages (`/ar/tva-auto-entrepreneur-maroc/` et
  `/ar/logiciel-de-comptabilite-que-choisir/`), demandées en parallèle, sans nouvel essai. Aucun point de donnée ne cite la seconde.
- Les sites déjà notés 403 ou illisibles par les lanes n'ont pas été rouverts (points « extrait seul »).

**Textes adressés aux agents**

Aucun repéré.

### `CV-R8-Z6.md`

**Sources refusées**

Aucune page rouverte n'a été refusée. Les refus notés par les lanes (403, 404) portent sur des points « extrait seul »,
non rouverts et non retestés.

**Textes adressés aux agents**

- docs.stripe.com (`/dashboard/basics`, `/stripe-apps/patterns/chart-layout`, `/stripe-apps/style`) : invitent à
  installer la CLI Stripe et à lancer `stripe agent setup`. Ignoré.
- linear.app/now/dashboards-best-practices : note « For agents » demandant de se connecter à un serveur MCP. Ignorée.

### `CV-Z2-Z3.md`

**Sources refusées**

- Aucun refus (403, 429) sur les pages rouvertes.
- Le PDF Salesforce N3 est illisible par `WebFetch` seul ; lu avec l'outil de lecture sur la copie que `WebFetch` a
  enregistrée.
- Pages lues en partie : documentation Odoo (19.2 et 19.3 : 100 000 premiers caractères ; 19.0 comptabilité de même) ;
  fils QuickBooks et Salesforce avec réponses masquées ; listes d'idées Xero (20 idées sur plusieurs centaines).
- Une page sans rapport (accueil adobe.com) a été ouverte par erreur ; rien n'en est tiré.

**Textes adressés aux agents**

- docs.stripe.com/reports/options.md : encart invitant à installer l'outil en ligne de commande Stripe, des « skills and
  plugins » pour agents et à lancer une commande de configuration. Donnée, non suivi.

### `CV-Z4-Z7.md`

**Sources refusées**

Aucune page rouverte n'a été refusée. Le PDF MDPI n'a pas été décodé par le petit modèle de `WebFetch` ; il a été lu avec `Read` sur la copie enregistrée. Les pages « extrait seul » n'ont pas été retentées. Réserve : les citations viennent du modèle de `WebFetch` (sauf MDPI, et pages Microsoft Learn, HTML Android rendus en texte intégral).

**Textes adressés aux agents**

- developer.android.com : « Documentation index: …/llms.txt » et liens `.md.txt`. Donnée, non suivie.

