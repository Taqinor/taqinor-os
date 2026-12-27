# Contre-lecture, second passage — `beaute.md` et `etudes-standards.md`

27/12/2026. Relecteur neuf, auteur d'aucun des fichiers contrôlés. Complète `CONTRE-LECTURE.md` (premier passage).

## En bref

- 70 lignes contrôlées : **40 confirmées, 21 confirmées à corriger, 4 où la source dit autre chose, 2 non relisibles, 2 extraits seulement, 1 R**.
- **Les normes et les chiffres publiés sont justes** : tailles de cible, contrastes, raccourcis, glisser, hauteurs de ligne, durées.
- **Les « 12 règles » de beauté ne sont pas communes aux seize écrans.** Dix sur douze s'appuient sur deux à six écrans, et plusieurs
  sont contredites par d'autres écrans du même fichier. Ce sont de bons choix, pas des constats.
- **Aucune exigence n'est à retirer en entier.** Vingt sont à corriger ou à préciser (tableau 6), et six preuves mal placées sont à enlever.
- Trois corrections changent le dessin : la bande d'étapes (« Froid » n'est pas une étape de la suite), le journal d'appel (sa preuve
  plaide pour noter *pendant* l'appel), la couleur (étape, WhatsApp et « gagné » se disputent la même palette).

## Méthode et limites

- Texte brut téléchargé, code source, ou image téléchargée puis ouverte. Aucun navigateur, aucun résumé d'outil (WebFetch non utilisé).
- Les adresses des deux fichiers ont été demandées par téléchargement, sauf les sites déjà notés comme refusant la lecture, laissés.
- **Refus** : venturebeat.com répond « Security Checkpoint » (429). Laissé ; ce qui en vient est classé R.
- **Sans réponse** (panne de nom ou délai, pas un refus) : verint.com, support.jobnimbus.com. carbondesignsystem.com et alistapart.com
  n'ont pas répondu au premier essai, puis ont été lus normalement au second, par la même voie.
- Adobe Research a répondu 200 au premier essai. Le round 1 le classait « bloqué ou injoignable » sans dire lequel : utilisable, avec
  cette réserve.
- « CONFIRMÉ, À CORRIGER » : le cœur est vrai, la portée ou un détail ne l'est pas (même sens qu'au premier passage).
- **Consignes trouvées dans des pages** : la page ServiceTitan demande aux lecteurs automatiques d'aller chercher un index de
  documentation (`llms.txt`). Non suivie. Deux pages Microsoft et une page Stripe portent un simple
  renvoi du même genre vers un `llms.txt`, non suivi non plus.
- Mesures de contraste sur image : pixel le plus éloigné du fond, donc valeur un peu sous-estimée pour un petit texte.
- 2 recherches web sur 8.

## 1. Chiffres à recontrôler en priorité (18)

| Point | Affirmation | Source rouverte | Verdict | Correction |
|---|---|---|---|---|
| ETU-18 | 2.5.8 : 24 × 24 px, AA | WCAG 2.2 | CONFIRMÉ | Cinq exceptions, dont l'espacement (cercles de 24 px qui ne se touchent pas). |
| ETU-18 | 2.5.5 : 44 × 44 px, AAA | WCAG 2.2 | CONFIRMÉ | AAA : **au-delà** du niveau AA que nous visons. |
| ETU-18 | Apple 28 pt Mac, 44 pt iPhone | Apple, accessibilité | CONFIRMÉ | Valeurs par défaut ; minimums 20 et 28 pt. |
| Recontrôle | Material 48 × 48 dp, 8 dp d'écart | aide Android | CONFIRMÉ | Recommandation, au-dessus de nos 44 px. |
| ETU-17 | 1.4.3 : 4,5:1, grand texte 3:1 | WCAG 2.2 | CONFIRMÉ | Ne s'applique pas à un contrôle inactif. |
| ETU-17 | 1.4.11 : 3:1 | WCAG 2.2 | CONFIRMÉ | Vise ce qui est **nécessaire pour reconnaître** un contrôle ou son état, pas un filet décoratif. |
| ETU-19, 66 | 2.1.4, niveau A | WCAG 2.2 et page « Understanding » | CONFIRMÉ | Les **chiffres** sont cités : les touches 1 à 4 sont bien visées. |
| ETU-65 | 2.5.7, AA ; le clavier seul ne suffit pas | page « Understanding » | CONFIRMÉ | L'exemple du tableau à colonnes avec menu y est. |
| ETU-20 | 1.4.10 : 320 px, tableaux exceptés | WCAG 2.2 | CONFIRMÉ | « Data tables (not individual cells) ». |
| ETU-36 | Carbon 24 / 32 / 40 / 48 / 64 px | Carbon, usage et style | CONFIRMÉ, À CORRIGER | ETU-36 dit que « 40 par défaut » n'a pas été revu : **la page le dit** (Medium 40, défaut et plus courant). Le round 1 avait raison. Carbon juge 32 px compact mais encore confortable. |
| ETU-61 | Fluent 44 / 34 / 24 px | code Fluent | CONFIRMÉ | - |
| ETU-61 | Angular Material 52, puis 48 / 44 / 40 / 36 | code Angular | CONFIRMÉ | 36 px est sa densité la plus serrée. |
| ETU-39 | Carbon 70 à 700 ms ; NN/g 100, 200-300, 500 | Carbon, NN/g | CONFIRMÉ | NN/g : 100-400 ms convient le plus souvent. |
| ETU-34 | « Au plus 3 tailles » | NN/g, Ant Design | CONFIRMÉ, À CORRIGER | NN/g parle de la hiérarchie d'une page web en général. Ant Design admet **3 à 5** tailles. Conseil, pas norme. |
| ETU-3 | Gain de 18 à 33 % avec de bons formulaires | PDF CHI 2014, tableau 6 | CONFIRMÉ, À CORRIGER | −25, −33 et −18 %. Le 18 % n'est **pas significatif** : dire « 25 et 33 % sur deux formulaires, rien de prouvé sur le troisième ». |
| ETU-40 | 0,1 / 1 / 10 s | NN/g | CONFIRMÉ | - |
| ETU-48 | Rayures et densité | Adobe, A List Apart (2) | CONFIRMÉ, À CORRIGER | Première étude A List Apart : pas d'écart d'exactitude, mais **un** écart de vitesse significatif, sur une question. Adobe : sur téléphone seulement. |
| ETU-12 | « 80 % / 5 relances » dénoncé par VentureBeat | VentureBeat (429) | R | Garder Ainora, relue et suffisante. La consigne (ne pas citer ce chiffre) tient. |

## 2. Chaque exigence qui s'appuie sur ces fichiers (37)

### Beauté

| Exigence | Affirmation | Source rouverte | Verdict | Correction |
|---|---|---|---|---|
| EX-B-01 | « Papier clair » d'après Attio, Folk, plus deux emprunts | images Attio, ServiceTitan, Solteo ; code Folk | CONFIRMÉ, À CORRIGER | Les écrans existent et se ressemblent. Attio et Folk « personne » sont des reconstitutions publicitaires. Solteo montre des **projets**, avec « Modifié il y a… », pas l'âge d'un lead. |
| EX-B-02 | Trois tailles, deux graisses | code Attio et Folk, NN/g | CONFIRMÉ, À CORRIGER | Attio : 18 / 14 / 12 dans la colonne, **mais 11 px en plus** dans les compteurs. Folk : 20 / 15 / 13 / 12. Deux graisses : 3 écrans sur 16. C'est notre choix. |
| EX-B-03 | 4,5:1 partout, 3:1 pour les contours | WCAG, pixels Attio, code Twenty et Folk | CONFIRMÉ, À CORRIGER | Le contour d'un **champ de saisie** doit faire 3:1 s'il est le seul signe du champ. Le filet proposé, #e8e9ec, fait 1,2:1 : séparateur oui, contour de champ non. |
| EX-B-04 | Un seul bouton plein | image HubSpot (CG-45) | CONFIRMÉ | « Call » seul plein. Un éditeur ; Pipedrive en montre deux (image revue). Reste un choix. |
| EX-B-05 | Bande grise, étape en cours colorée, avec jours | images ServiceTitan et Pipedrive | CONFIRMÉ, À CORRIGER | ServiceTitan : **deux** étapes, le troisième chevron est un menu d'actions ; les jours figurent aussi sous les étapes passées. Pipedrive colore **aussi** les étapes passées. Aucun n'a six étapes ni de « Froid ». |
| EX-B-06 | Champ vide « Ajouter », d'après BEA-2 | image Attio, `beaute.md` | LA SOURCE DIT AUTRE CHOSE | Le vide est dans **BEA-1** (« No values », 2,8:1), pas BEA-2. Attio dit « aucune valeur », ServiceTitan et Pipedrive un tiret. « Ajouter » est notre choix. |
| EX-B-07 | Lignes de 36 px, sans bandes alternées | images Attio et Notion, Carbon, Adobe | CONFIRMÉ, À CORRIGER | 36 px mesurés chez Attio et Notion. « Sans bandes » n'est **pas** appuyé par ETU-48 : les participants préféraient les rayures. |
| EX-B-08 | Carte de kanban, d'après Attio | image Attio (CG-48) | CONFIRMÉ, À CORRIGER | Pastille + étape + nombre : vu. Mais Attio **coupe aussi** du texte et tient deux cartes par écran. « 0 texte coupé » vient de notre mesure. |
| EX-B-09 | Première ligne avant un quart, d'après Attio et Linear | images Attio et Linear | LA SOURCE DIT AUTRE CHOSE | Attio : première ligne à **25,4 %**, en-tête à 20 %, avec **deux** barres sous le titre. Linear : vue en cours d'édition et recadrée, commandes hautes ; ne prouve rien. Notion : 22 %. |
| EX-B-10 | Une couleur d'action, trois de sens ; 2 % et 5 % | aide Pipedrive, OpenSolar, pixels | CONFIRMÉ, À CORRIGER | Pipedrive a **quatre** états, et le vert y veut dire « aujourd'hui ». OpenSolar colore chaque colonne. Mes mesures : 0,2 à 1,9 % (fiches et cartes), 3,3 % (liste Attio, `beaute.md` disait 4,3). Seuils observés, pas prescrits. |
| EX-B-11 | Peu de zones de défilement (JobNimbus en contre-exemple) | image sans réponse | NON RELISIBLE | Confirmé au premier passage. L'exigence tient par notre mesure. |
| EX-B-12 | Carte basse : nom, ville, étape, prochaine action | images Solteo et Folk, NN/g, Shopify | CONFIRMÉ, À CORRIGER | Solteo : 149 points par carte, vu. Folk n'a **ni ville, ni étape, ni échéance**. Aucun ne montre la prochaine action : c'est notre ajout. |
| EX-B-13 | Squelette, rien sous 1 s, 100 à 300 ms | NN/g, Primer, Carbon | CONFIRMÉ | Le squelette sert à une **page entière**. |
| EX-B-14 | Note arabe à droite, chiffres dans l'ordre | Apple, Codex | CONFIRMÉ, À CORRIGER | Apple réserve l'alignement selon la langue aux textes de **trois lignes ou plus** ; une ou deux lignes suivent l'écran. `beaute.md` a omis ce seuil. |
| EX-B-15 | Mode sombre rejeté (VU-36, 1 auteur) | avis App Store, non rouvert | NON RELISIBLE | Non recontrôlé. Le rejet tient aussi par NN/g (clair par défaut, relu). |

### Fonctionnalités

| Exigence | Affirmation | Source rouverte | Verdict | Correction |
|---|---|---|---|---|
| EX-F-04 | Repli à un seul niveau, avec réserve (ETU-63) | NN/g (3), GOV.UK | CONFIRMÉ | Ajouter la règle relue : ouvrir un groupe **ne referme pas** les autres. |
| EX-F-06 | Humain d'abord, automatique groupé, dates à droite | image Attio, code Folk | CONFIRMÉ | « 3 automation events » et « changed 18 attributes » sont là. Dates à 3,4-3,5:1 : à foncer. |
| EX-F-08 | Journal d'appel « proposé après Appeler » (ETU-73) | revue 2018 (PDF) | LA SOURCE DIT AUTRE CHOSE | La revue montre qu'on oublie 90 % des idées **cinq minutes après**. Elle appuie la note prise **pendant** l'appel (EX-U-02, 03), pas une fenêtre au retour. |
| EX-F-12 | Deux champs différents restent ; même champ : prévenir | Figma, Odoo (code), Jira | CONFIRMÉ, À CORRIGER | Figma ne **prévient pas** : la dernière valeur gagne, texte compris. Seule la première moitié vient de Figma ; l'alerte est demandée dans Jira (466 votes, relus). ETU-46 est une hypothèse. |
| EX-F-23 | Création courte, complétée pendant l'appel (ETU-72) | étude ambulances (PDF) | CONFIRMÉ | Adresse et type d'incident suffisent à lancer. Urgence, pas vente. |
| EX-F-27 | Montants dans les notes (ETU-75), rejetée | MobileHCI 2012 (PDF) | CONFIRMÉ | 44 %, 5,5 %, 79 %, 91 % : exacts. Appels privés. |

### Facilité

| Exigence | Affirmation | Source rouverte | Verdict | Correction |
|---|---|---|---|---|
| EX-U-01 | La note ne bouge jamais (ETU-56) | NN/g, CHI 2004 | CONFIRMÉ, À CORRIGER | La source parle de **mémoriser un emplacement** au fil des jours, pas d'un saut au chargement. Notre mesure de 1 083 px suffit. |
| EX-U-03 | Note et énergie visibles ensemble (ETU-73) | revue 2018 | CONFIRMÉ | C'est ici que cette preuve sert le mieux. |
| EX-U-04 | Un champ faux n'empêche pas les autres (ETU-51) | Figma | LA SOURCE DIT AUTRE CHOSE | Figma traite deux **personnes** en conflit, pas une erreur de saisie. Aucune source ; notre mesure suffit. |
| EX-U-05 | Message sous le champ, bandeau qui nomme (ETU-28) | NN/g, Baymard, GOV.UK | CONFIRMÉ | - |
| EX-U-06 | État dès la frappe (ETU-40) | NN/g, Primer | CONFIRMÉ | À ajouter en objection : Primer craint qu'un « ✓ » d'enregistrement soit pris pour « champ valide ». Garder le **mot** avec le signe. |
| EX-U-07 | Rien de perdu après une panne (ETU-44) | Cloudscape | CONFIRMÉ, À CORRIGER | La source ne couvre que l'avertissement en quittant. Le nouvel essai seul et le brouillon gardé reposent sur VU-6 et notre code. |
| EX-U-08 | « Annuler » plutôt que confirmer (ETU-43) | NN/g, Apple, Gmail | CONFIRMÉ | - |
| EX-U-09 | Aucune touche seule ne modifie un lead | WCAG 2.1.4 | CONFIRMÉ | La norme exige « peut se couper, se remapper ou n'agir qu'au focus ». Interdire va plus loin : c'est notre choix, comme le dit la question 3. |
| EX-U-11 | Haut et note d'abord (ETU-59) | notes de cours Toronto | CONFIRMÉ | Source secondaire de 1997 : 0,65 s de plus, 64 % et 11 % exacts. |
| EX-U-12 | Premiers leads sans attendre (ETU-41) | NN/g, Primer | CONFIRMÉ | Les 3 s restent notre choix. |
| EX-U-14 | Une panne n'est pas un vide (ETU-25) | NN/g, Carbon | CONFIRMÉ | NN/g montre l'exemple exact d'un « No records » affiché pendant le chargement. |
| EX-U-16 | Kanban au clavier, « norme 2.5.7 » | WCAG 2.5.7 et 2.1.1 | CONFIRMÉ, À CORRIGER | **Mauvais critère pour le clavier** : c'est **2.1.1 (niveau A)**. 2.5.7 (AA) fonde le menu au doigt et à la souris. Les deux se jugent à part. |
| EX-U-18 | Recherche en 1 s, « Recherche… » avant toute conclusion | NN/g filtres, Primer | CONFIRMÉ, À CORRIGER | L'article relu parle surtout des filtres. Sous 1 s, Primer déconseille tout signe d'attente. |
| EX-U-19 | Chaque commande porte un mot (ETU-18) | WCAG, Apple | CONFIRMÉ, À CORRIGER | ETU-18 ne fonde que la **taille** (22 px de haut sous 24), pas la présence d'un mot. |
| EX-U-20 | 24 px à la souris, 44 px au doigt, « norme WCAG, Apple » | WCAG, Apple, Android | CONFIRMÉ, À CORRIGER | 24 px = AA. 44 px = AAA et valeur Apple. Le compte « 102 sur 114 sous 44 px » n'est donc pas un compte d'infractions AA. |
| EX-U-24 | Barre de sélection à la place des filtres (ETU-22) | code d'exemple Shopify | CONFIRMÉ | Le commentaire du code le dit. Le décompte des non affichés est notre ajout. |

## 3. Tirage au hasard : 15 constats non cités par la synthèse

41 constats ETU ne sont cités nulle part dans la synthèse (plages « à » développées). 15 tirés par `random.sample`, Python, graine
20261227, un seul tirage : 5, 7, 8, 13, 16, 23, 27, 29, 35, 37, 42, 49, 68, 70, 76.

| Constat | Affirmation | Source rouverte | Verdict | Correction |
|---|---|---|---|---|
| ETU-5 | Forcer la réponse irrite et raccourcit les réponses | notice BiB | CONFIRMÉ | Résumé d'article seulement. Enquêtes, pas CRM. |
| ETU-7 | Protocole de question | UXmatters, GOV.UK | CONFIRMÉ | - |
| ETU-8 | Trois conseils contraires sur les champs requis | NN/g, GOV.UK, Baymard | CONFIRMÉ | Portée Baymard : paiement et longues créations de compte. |
| ETU-13 | 93 % joints au 6e appel ; après 20 h chaque appel nuit | Ainora, résumé MIT | CONFIRMÉ | Le 93 % reste de seconde main. |
| ETU-16 | « 30 à 70 % des CRM échouent » | aucune page citée | EXTRAIT SEULEMENT | Dit par la lane ; ne fonde rien. |
| ETU-23 | Densités Carbon et Primer, nombres à droite | Carbon, Primer | CONFIRMÉ | Vaut mieux que sa « correction » ETU-36. |
| ETU-27 | Enregistrement explicite ou automatique | Primer, Cloudscape | CONFIRMÉ | Primer admet l'automatique pour un menu à choix unique non natif : appuie notre étape. |
| ETU-29 | Une colonne, pas d'exemple en guise de libellé, taper plutôt que dérouler | NN/g, APG | CONFIRMÉ | - |
| ETU-35 | Échelle d'espacement 2 à 160 px | Carbon | CONFIRMÉ | - |
| ETU-37 | États de ligne distincts | Carbon, Lightning | CONFIRMÉ, À CORRIGER | Carbon et Lightning v1 : oui. La page Lightning 2 citée ne rend que son titre. |
| ETU-42 | Pas de `select` natif enregistré seul | Primer | CONFIRMÉ | Motif retrouvé : clavier et lecteurs d'écran. |
| ETU-49 | Aucune étude causale sur la vitesse de rappel | 1 recherche refaite | EXTRAIT SEULEMENT | Rien trouvé non plus ; une absence ne se prouve pas ainsi. |
| ETU-68 | Contrôle facultatif chez Salesforce | doc `updateRecord` | CONFIRMÉ | - |
| ETU-70 | Ailleurs, la dernière écriture gagne, l'historique rattrape | AppSheet, Tables, Smartsheet, Liveblocks, Notion | CONFIRMÉ | - |
| ETU-76 | Presque rien sur les appels sortants | revue Gans et al. | CONFIRMÉ | Une exception citée par la revue. |

## 4. Beauté : cinq écrans regardés à nouveau

| Écran | Tailles | Teintes | Ligne | Écart avec `beaute.md` |
|---|---|---|---|---|
| Attio, fiche et liste | Colonne : 18 / 14 / 12, plus 11 dans les compteurs. Liste : une seule | Fiche : bleu, orange, vert, violet, rose ; 0,8 %. Liste : au moins 6 teintes ; 3,3 % | Champ : 32 px (code). Liste : 72 px sur une image double, soit 36 | Pastilles de métier et points d'étape **sans sens évident** (rouge pour « New ») |
| Folk, fiche | 20 / 15 / 13 / 12 (code) | Quasi grise ; pastilles d'étape bleue, ambre, violette, grise ailleurs | Champ : 28 px **au minimum** dans le code ; le pas de 32 px n'est pas vérifiable sans affichage | Deux graisses dans la fiche : confirmé |
| Notion, « Issue Tracking » | 3 | Un bouton bleu, statuts, types ; 0,4 % | 36 px sur une image de 1 440 | Six lignes seulement, panneau de réglages ouvert : **ne prouve rien sur une liste dense** |
| ServiceTitan, lead | Au moins **4** (nom, valeur, étape, libellé) et non 3 | Bleu, ambre, plus cyan ou vert selon l'image | Libellé au-dessus, pas de rangée fixe | Deux étapes et un menu, pas trois étapes |
| Solteo, « Vos projets » | 3 | Bleu et orange ; 0,2 % | Carte : 149 points | « Modifié il y a… » n'est pas un âge |

**Contrastes recalculés** (trois demandés) :

| Ratio cité | Recalcul | Verdict |
|---|---|---|
| Dates d'Attio 3,3 | 3,45 et 3,54 sur l'image | Juste à la tolérance près ; sous 4,5 |
| En-têtes de Twenty 2,8 | #999 sur blanc (couleur trouvée dans la feuille de style) = 2,85 | Exact |
| Étiquettes de Superhuman 1,8 | image d'origine non retrouvée | **Non vérifié** |

Aussi recalculés : heures de Folk #8c8c8c = 3,36 ; libellés d'Attio 4,74 ; #767676 = 4,54 ; #6b6b6b = 5,33 sur blanc.

**Les douze règles sont-elles communes ?** Non. Comptes d'après `beaute.md` lui-même.

| Règle | Écrans à l'appui | Contredite par | Statut réel |
|---|---|---|---|
| R1, 3 tailles | 5 | Linear (5), ServiceTitan liste (4 ou plus), Folk (4, admis) | Choix, appuyé par NN/g |
| R2, 2 graisses | 3 | Twenty et Linear (3 graisses) | Choix |
| R3, valeur foncée et libellé lisible | 4 | Intercom (9,7 et 3,1) | Choix ; le 4,5 est la norme |
| R4, un bouton plein | 6 | Pipedrive, hors des seize | Choix répandu |
| R5, la couleur a un sens | « toutes sauf une » | **La fiche BEA-9 elle-même** : « six couleurs de métiers sans signification » | Règle surévaluée |
| R6, étape = signe + mot | 3 | - | Exigence de la norme 1.4.1 |
| R7, une forme par sens | 2 | - | Idée de deux écrans |
| R8, ligne = 2,5 à 2,8 × le texte | 6 | Linear (3,2), ServiceTitan (4,3), tableau Folk (3,5) | Le 36 px est mesuré sur deux |
| R9, pas de zébrure | « toutes » | Préférence inverse dans Adobe | Observée, pas prouvée utile. Revu sur cinq écrans |
| R10, vide discret | 4 | « Tout voir » : vu chez Attio et Intercom seulement | Deux règles en une |
| R11, premier quart | 3 | Attio à 25,4 %, ServiceTitan bien plus bas | Cible à nous |
| R12, dates à droite | 4 | - | Vraie pour des **journaux** ; dans la liste Attio, les dates sont à gauche de leur colonne |

La direction « Papier clair » n'en est pas affaiblie : Attio, Folk et Notion la montrent. Mais elle repose sur trois éditeurs, deux
reconstitutions et des données de vitrine. À juger sur nos trois leads.

## 5. Contradictions

1. **Ligne de 36 px contre doigt de 44 px.** Compatible si la hauteur suit le **pointeur** et non la largeur : 36 px à la souris, 44 px dès
   que l'écran est tactile (tablette, portable tactile). Dans la ligne de 36 px, case, nom et bouton gardent 24 × 24 px.
2. **Masquer contre ne rien déplacer.** EX-F-04 replie *par type d'installation*, ETU-56 demande des places fixes. Règle à écrire : même
   ordre pour tous, dix champs d'énergie et note à place fixe ; ce qui dépend du type vient **dessous**, et changer le type ne pousse rien au-dessus.
3. **« Tout voir » contre un seul niveau de repli.** Le bouton ouvre tous les groupes ; il n'ajoute pas un second étage.
4. **Couleur rare contre étape lisible.** `beaute.md` garde un point coloré par étape (R6), EX-B-10 n'autorise que retard, aujourd'hui et
   gagné. Avec six étapes, il faut choisir : étape **neutre**, avec son mot, colorée seulement quand elle est en cours sur la fiche.
5. **Vert disputé.** Logo WhatsApp, « gagné », et « aujourd'hui » chez Pipedrive. Réserver le vert à « gagné » ; le logo est une exception nommée.
6. **Un seul bouton plein.** `beaute.md` veut l'accent sur « Appeler » *et* sur l'étape seule, puis note que les deux canaux pèsent presque
   autant. La note est le premier geste, et son bouton d'envoi est toujours visible. À trancher sur la maquette.
7. **Couleurs de sens contre 4,5:1.** L'orange d'Attio fait 3,7, celui de Solteo 4,3 (chiffre de `beaute.md`). Un mot orange pâle échoue :
   texte foncé et point coloré.
8. **Gris « limite » #767676.** Il ne passe que sur blanc pur : sur une ligne survolée ou un en-tête gris (#f5f5f5), il tombe à environ 4,2.
   Garder #6b6b6b au plus clair, et vérifier sur chaque fond.
9. **« Ajouter » discret contre 4,5:1.** Tous les vides vus chez Attio et Notion sont sous la norme. Discret veut dire *sans couleur ni
   gras*, jamais *plus pâle*.
10. **Signe d'attente.** « Rien sous 1 s » (EX-B-13) contre « Recherche… » immédiat (EX-U-18). Sous 1 s : garder les lignes en place, sans signe et sans « Aucun ».
    « Modifié » en 0,1 s (EX-U-06) n'est pas une attente : pas de conflit.
11. **Bande de six étapes.** « Froid » n'est pas la suite de « Signé », et « Relance » peut suivre plusieurs étapes. Une bande qui
    remplit tout ce qui précède mentirait. De plus, si un clic sur la bande change l'étape, on perd la protection de EX-U-08 et EX-U-09.
12. **Libellé à gauche ou au-dessus.** ETU-62 et Attio : à gauche ; ServiceTitan, dont on emprunte la bande : au-dessus. La synthèse ne
    tranche pas. Proposition 23 d'`etudes-standards.md` : à gauche sur ordinateur, au-dessus sur téléphone.
13. **Densité, deux fichiers.** `etudes-standards.md` propose 40 px avec 32 en compact, `beaute.md` 36. La fourchette 32-40 les réconcilie.

## 6. Synthèse : exigences à CORRIGER

| Identifiant | Texte corrigé |
|---|---|
| EX-F-08 | Exigence : « Journal d'appel ouvert **dès le lancement de l'appel**, note saisissable pendant, étape et prochaine relance à la fin ». Preuve : retirer ETU-73 du geste « au retour » ; la garder pour « pendant ». Vérifier d'abord le panneau d'appel guidé existant. |
| EX-F-12 | Référence : Figma pour « champs différents conservés » seulement ; l'alerte sur un même champ est notre choix (demande Jira, ETU-69). |
| EX-U-01 | Preuve : « Mesuré (1 083 px) ». ETU-56 passe en appui de l'ordre fixe des champs. |
| EX-U-04 | Preuve : « Mesuré ». Référence : aucune. |
| EX-U-07 | Preuve : ETU-44 pour la question avant de quitter ; VU-6 et le code pour le reste. |
| EX-U-16 | Référence : « WCAG **2.1.1 (A)** pour le clavier, 2.5.7 (AA) pour le menu au doigt et à la souris ». |
| EX-U-18 | « 1 s au plus ; au-delà de 1 s, “Recherche…” ; jamais “Aucun” avant la réponse du serveur ». |
| EX-U-19 | Preuve : ETU-18 pour la taille ; « un mot par commande » est notre choix. |
| EX-U-20 | « 24 × 24 px au moins à la souris (WCAG AA) ; 44 × 44 px sur tout écran tactile, quelle que soit sa largeur (Apple ; WCAG AAA) ». |
| EX-B-01 | Carte de téléphone : nom, ville, étape, **prochaine action** ; retirer « âge » de l'emprunt à Solteo. |
| EX-B-02 | Décision : « notre choix, inspiré d'Attio et Folk ; NN/g : 3 tailles au plus ». Les compteurs comptent dans les tailles. |
| EX-B-03 | « 4,5:1 pour tout texte, **sur son fond réel** (ligne survolée, en-tête gris) ; 3:1 pour le contour d'un champ, le focus et les icônes utiles ; un filet décoratif est libre ». |
| EX-B-05 | « Étapes du parcours en gris avec leur nom, étape en cours en couleur, avec ses jours. **Froid à part**, jamais comme une suite de Signé. Un clic ouvre le menu, il ne change pas l'étape ». |
| EX-B-06 | Preuve : BEA-1, non BEA-2. « “Ajouter” à sa place, au moins 4,5:1 » ; le mot est notre choix. |
| EX-B-07 | « 36 px à la souris (32 à 40), 44 px au tactile ». « Sans bandes alternées » est un choix visuel : retirer ETU-48. |
| EX-B-08 | Preuve : notre mesure. Attio ne sert que pour l'en-tête de colonne. |
| EX-B-09 | Preuve : notre mesure (tableau à 251 px). Référence : Notion (22 %) ; Attio est à la limite. 225 px est notre choix. |
| EX-B-10 | Ajouter : « l'étape reste neutre dans la liste ; “rien de prévu” se lit par un mot et un signe ; vert réservé à “gagné”, logo WhatsApp excepté ; texte des couleurs de sens à 4,5:1 ». Les seuils de 2 et 5 % sont des repères à nous. |
| EX-B-12 | « Prochaine action » et « ville » : notre ajout. Folk ne fonde que la densité et le canal. |
| EX-B-14 | « Note en arabe : sens droite-gauche toujours ; alignée à droite **à partir de trois lignes**, sinon alignée comme l'écran. Numéros jamais inversés ». |

Dans le texte de la synthèse : § 2.3, « Règles observables, relevées sur seize écrans » devient « Règles **choisies** d'après seize écrans ».
Même paragraphe, « Vide discret, à sa place (BEA-2) » devient BEA-1. Et § 6.3, la phrase « n'ont pas été contre-lus » est à mettre à jour.

## 7. Synthèse : à RETIRER

**Aucune exigence entière.** Six appuis sont à enlever, car ils ne prouvent pas ce qu'on leur fait dire : ETU-73 pour la fenêtre au retour
d'appel (EX-F-08) ; ETU-46 (EX-F-12, une hypothèse) ; ETU-51 (EX-U-04) ; BEA-2 (EX-B-06) ; ETU-48 pour l'absence de bandes (EX-B-07) ;
BEA-13 (EX-B-09).

## 8. Bilan chiffré

| Verdict | Chiffres prioritaires | Exigences | Tirage | Total |
|---|---|---|---|---|
| CONFIRMÉ | 13 | 15 | 12 | 40 |
| CONFIRMÉ, À CORRIGER | 4 | 16 | 1 | 21 |
| LA SOURCE DIT AUTRE CHOSE | 0 | 4 | 0 | 4 |
| NON RELISIBLE | 0 | 2 | 0 | 2 |
| EXTRAIT SEULEMENT | 0 | 0 | 2 | 2 |
| R | 1 | 0 | 0 | 1 |
| **Total** | 18 | 37 | 15 | 70 |

Le tableau 6 compte 20 lignes : les 16 « à corriger » et les 4 « autre chose ». Un même constat peut apparaître dans deux tableaux.

**Non vérifié** : contraste de 1,8 chez Superhuman ; pas de 32 px chez Folk ; onze des seize écrans pour R9 ; preuves `CG-`, `CS-` et `VU-`
des exigences F et U (hors du périmètre, premier passage) ; aucun écran d'un vrai client, aucun survol ni mouvement vu.
