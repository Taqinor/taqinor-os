# Verdict sur la maquette CRM, partie 1

Relecteur neuf, 27/12/2026. La maquette jugée est `maquette.html`, les exigences sont celles de `../recherche/SYNTHESE.md` § 3.

**Comment c'est jugé.** Page ouverte dans un vrai navigateur (Playwright, fenêtre de 1480 × 1000, échelle du cadre = 1, donc
mesures en pixels réels). Playwright refuse les adresses `file:` : la page a été servie telle quelle sur `127.0.0.1`.
Captures hors dépôt, dans `C:/dev/taqinor-pile-revue/preuves-crm-fiche/maquette/` : `fiche`, `liste`, `kanban`, `tfiche`,
`tliste`, `fiche-menu-etape`, `tfiche-nom40`, et trois « coque-reelle » (voir D1).

**Les verdicts.** TENUE ; EN PARTIE ; NON ; NON MONTRÉE (la maquette est fixe). Pour NON MONTRÉE, « possible » veut dire que
rien dans la maquette ne contredit l'exigence. « L. » suivi d'un nombre renvoie à la ligne du HTML.

## Bilan

| Famille | TENUE | EN PARTIE | NON | NON MONTRÉE | Total |
|---|---|---|---|---|---|
| Fonctionnalités | 8 | 7 | 0 | 9 | 24 |
| Facilité d'usage | 5 | 5 | 2 | 13 | 25 |
| Beauté | 9 | 3 | 1 | 1 | 14 |
| **Total** | **22** | **15** | **3** | **23** | **63** |

Compté par script sur les tableaux de ce fichier ; les 7 exigences rejetées sur 70 ne sont pas jugées.
Gestes protégés : 4 « En partie montré », 3 « Pas montré », 2 « Montré » (total 9).
Contradictions : 2 « En partie », 9 « Tranchée », 1 « Non respectée », 1 « Pas tranchée » (total 13).

**Les cinq points à régler avant de montrer la maquette à Reda**

1. **La coque dessinée est trop petite (D1).** Le menu de l'ERP fait 240 px et sa barre du haut 52 px ; la maquette dessine
   56 px et aucune barre. Dans la vraie coque, le tableau ne tient plus.
2. **Le parcours de relance a disparu (D2)** : « Fait », « Reporter », « Sauter », script d'appel. D'autres gestes aussi, sans
   que `CHOIX.md` le dise.
3. **La liste montrée est plus calme que la vraie (D3)** : 41 leads en retard annoncés, 3 affichés alors que le tri les met en premier.
4. **Trois gestes protégés sur neuf ne sont pas montrés**, alors que le § 3.4 demande de montrer chacun.
5. **Cibles trop petites** : 42 cibles sur 60 dans la liste font moins de 24 px de haut.

## Mesures

| Mesure | Fiche | Liste | Kanban | Fiche, téléphone | Liste, téléphone |
|---|---|---|---|---|---|
| Tailles de police | 20, 14, 12 | 20, 14, 12 | 20, 14, 12 | 20, 14, 12 | 20, 14, 12 |
| Graisses | 400, 500, 600 | 400, 600, 700 | 400, 600 | 400, 600 | 400, 600 |
| Boutons pleins | 1 | 1 | 1 | 1 | 1 |
| Contraste de texte le plus bas (hors texte d'aide) | 5,69 | 6,20 | 5,44 | 5,69 | 6,20 |
| Cibles sous le minimum (24 px, ou 44 au téléphone) | 14 sur 39 | 42 sur 60 | 0 sur 19 | 2 sur 15 | 0 sur 24 |
| Zones qui peuvent défiler (hors zone de texte) | 2 | 1 | 1 | 1 | 1, plus la rangée de vues |
| Première ligne ou carte | sans objet | 172 px | 139 px | sans objet | 180 px |
| Couleur : minimum sûr / estimation haute | 2,4 % / 5,5 % | 0,1 % / 4,5 % | moins de 0,1 % / 2,4 % | 5,5 % / 8,9 % | 0,6 % / 5,8 % |

- Tableau : 9 colonnes avec la case, lignes de 36 px, 20 lignes entières visibles, 1 364 px de large pour un cadre de 1 440.
- Téléphone, liste : 9 cartes entières de 73 px. Fiche : 584 px de contenu pour 584 visibles, donc aucun défilement.
- Texte d'aide des champs : #757575 sur blanc, environ 4,6. Contour des champs (#8a8f9c) : 3,24 sur blanc, 3,02 sur fond gris.
- Couleur : le minimum compte les pixels exactement aux couleurs de la maquette, bleu nuit exclu. L'estimation haute compte
  aussi le lissage coloré des lettres : elle exagère.
- Pendant l'essai du menu d'étape, « Contacté » est en graisse 700 : une graisse de plus.

## Fonctionnalités

| Id | Verdict | Preuve | Correction proposée |
|---|---|---|---|
| EX-F-01 | TENUE | Capture `fiche` : les 7 informations entre 61 et 165 px ; WhatsApp et Appeler en 1 clic. Au téléphone, le responsable manque | Ajouter le responsable en haut de la fiche téléphone |
| EX-F-02 | EN PARTIE | 1 responsable, 1 relance, date en clair (L. 179-180). Mais « Modifier » n'existe que pour l'action : on ne voit pas où changer le responsable, ni si « Origine et suivi » le répète | Rendre le responsable modifiable là où il est affiché, et écrire qu'il n'est nulle part ailleurs |
| EX-F-03 | TENUE | 10 champs sur 10 affichés, le dernier finit à 436 px, vides compris | Aucune |
| EX-F-04 | EN PARTIE | 8 groupes, un seul niveau, « Tout ouvrir ». Mais « N remplis » sur 4 groupes seulement, et 52 champs annoncés avec l'énergie : le suivi commercial actuel en a 17, le groupe « Origine et suivi » 8 | Dresser la liste « champ actuel, groupe nouveau » et corriger les totaux |
| EX-F-05 | EN PARTIE | 5,7 kWc partout (L. 232, L. 294, kanban). Économie et retour n'apparaissent nulle part | Montrer économie et retour dans Conception ou Devis, une valeur chacun |
| EX-F-06 | TENUE | 5 entrées humaines visibles, automatiques sur 1 ligne, dates toutes alignées à 635 px. Encore 5 dans la vraie coque | Corriger l'ordre des entrées (D7) |
| EX-F-07 | TENUE | Note épinglée entre 339 et 394 px ; au téléphone, bloc entre 206 et 280 px | Même règle sur les deux écrans (D6) |
| EX-F-08 | EN PARTIE | Bouton « Journal d'appel… » et une phrase (L. 197-198). Le panneau n'est pas dessiné ; rien au téléphone | Dessiner le panneau, ordinateur et téléphone : c'est un des trois différenciateurs |
| EX-F-09 | EN PARTIE | Bouton « Message préparé » (L. 172), journal « discussion ouverte » (L. 205). La liste des textes n'est pas dessinée ; rien au téléphone | Dessiner la liste et la relecture ; l'ajouter au téléphone |
| EX-F-11 | NON MONTRÉE | Annoncé dans `CHOIX.md`. Possible, mais aucune place n'est prévue en fiche ni en liste | Un lead opposé dans la liste, et une fiche avec le bandeau |
| EX-F-12 | NON MONTRÉE | Comportement à deux comptes. Possible | Dessiner le message « Modifié par » |
| EX-F-13 | NON MONTRÉE | Comportement du serveur. Le texte d'aide dit nom, téléphone, ville. Possible | Aucune |
| EX-F-14 | EN PARTIE | Ouverture sans Froid ni archivés (L. 248, L. 265). Mais l'ordre n'est pas celui de la question 4 (« à faire et en retard », puis « Mes leads ») et « Mes leads » n'existe pas | Ajouter « Mes leads » ; dire à Reda que l'ordre proposé a changé |
| EX-F-15 | TENUE | Une seule rangée, chaque nombre a son mot, « Mes vues » présent (L. 248-254) | Dire où vont « Rappels », « Chauds », « Touche due » |
| EX-F-16 | EN PARTIE | Bandeau exact en tableau (163 + 1 367 = 1 530). Caché en kanban (L. 121) et absent au téléphone, où la vue « À traiter » filtre aussi | Le montrer sur les trois écrans |
| EX-F-17 | TENUE | 5 filtres nommés (L. 261) et « Sans responsable 9 » | Aucune |
| EX-F-18 | TENUE | Les 4 états se lisent avec un mot et un signe, en ligne et en carte ; tri par défaut affiché | Faire du titre de colonne un vrai bouton ; un texte est coupé de 12 px (« Appeler le gérant ») |
| EX-F-19 | NON MONTRÉE | Comportement. Possible | Aucune |
| EX-F-20 | NON MONTRÉE | Aucun état de chargement. Possible | Dessiner la rangée de vues avant l'arrivée des nombres |
| EX-F-21 | NON MONTRÉE | Seul le bouton « Graphiques » existe. Possible | Aucune |
| EX-F-22 | NON MONTRÉE | Formulaire non dessiné. Possible | Aucune |
| EX-F-23 | NON MONTRÉE | Bouton « Nouveau lead » seul, formulaire annoncé comme absent. Possible | Dessiner la création courte |
| EX-F-24 | NON MONTRÉE | Aucun avertissement de doublon. Possible | Le dessiner avec la création, et en haut de la fiche |
| EX-F-25 | TENUE | « Il manque pour chiffrer : facture d'été, raccordement », juste au-dessus de l'énergie (L. 214), aussi au téléphone. Les liens ne mènent nulle part dans la maquette | Voir EX-B-10 pour sa couleur |

## Facilité d'usage

| Id | Verdict | Preuve | Correction proposée |
|---|---|---|---|
| EX-U-01 | NON MONTRÉE | Rien ne s'insère au-dessus de la note, mais l'en-tête grandit : dans la vraie coque, la prochaine action passe à la ligne et l'en-tête va de 134 à 181 px. Si elle arrive après, la note descend de 47 px | Réserver la hauteur de l'en-tête |
| EX-U-02 | TENUE | Zone ouverte entre 192 et 268 px, hors onglet, Ctrl + Entrée annoncé | Aucune |
| EX-U-03 | TENUE | Note et 10 champs visibles ensemble (dernier champ à 436 px ; 535 dans la vraie coque) | Aucune |
| EX-U-04 | NON MONTRÉE | Comportement. Possible | Aucune |
| EX-U-05 | NON MONTRÉE | Aucun champ en erreur. Possible | Dessiner un champ faux et le bandeau |
| EX-U-06 | EN PARTIE | « ✓ Enregistré » à l'ordinateur (L. 166). « Modifié » et « Enregistrement… » absents ; au téléphone, un « ✓ » sans mot (L. 282) | Montrer les trois états, avec le mot au téléphone |
| EX-U-07 | NON MONTRÉE | Comportement en panne. Possible | Dessiner l'état « hors ligne » |
| EX-U-08 | EN PARTIE | 2 clics à l'ordinateur (capture `fiche-menu-etape`). « Annuler » n'est pas montré ; au téléphone, toucher l'étape n'ouvre rien | Montrer « Annuler » et le menu du téléphone |
| EX-U-09 | NON MONTRÉE | Retrait annoncé (`CHOIX.md` n° 20). Possible ; Reda doit trancher | Montrer le réglage « Raccourcis clavier » |
| EX-U-10 | EN PARTIE | ◀ 12 sur 163 ▶ à l'ordinateur (L. 165). Absent au téléphone, et ce lead est la 1re ligne de la liste, pas la 12e | Écrire « 1 sur 163 » ; prévoir le téléphone |
| EX-U-11 | NON MONTRÉE | Vitesse. Possible | Aucune |
| EX-U-12 | NON MONTRÉE | Vitesse. Possible | Aucune |
| EX-U-13 | NON MONTRÉE | Comportement. Possible | Aucune |
| EX-U-14 | NON MONTRÉE | Annoncé dans `CHOIX.md`. Possible | Dessiner la panne avec « Réessayer » |
| EX-U-15 | NON MONTRÉE | « ← Leads · À traiter » dit d'où l'on vient. Ligne de départ non repérée. Possible | Montrer la ligne repérée |
| EX-U-16 | NON | Kanban : 0 bouton et 0 lien dans les 19 cartes (L. 344-345). Pas de menu « Déplacer vers », et rien pour ouvrir la fiche. `CHOIX.md` ne le signale pas | Nom en lien et menu visible sur la carte |
| EX-U-17 | EN PARTIE | 9 colonnes, 0 débordement dans le cadre dessiné, en-tête figé. Mais 1 276 px pour 1 200 dans la vraie coque : facture coupée, dernier contact invisible. Le nom n'est pas figé | Recalculer les largeurs pour la vraie coque (D1) |
| EX-U-18 | NON MONTRÉE | Vitesse et attente. Possible | Aucune |
| EX-U-19 | TENUE | Vues et modes nommés, recherche de 320 px, texte d'aide entier. Rien ne dit si l'on est en tableau ou en kanban | Marquer le mode actif |
| EX-U-20 | NON | Liste : 21 cases de 16 × 16, 20 noms et « Tout montrer » de 19 px de haut. Fiche : « Modifier » et « Tout ouvrir » de 16 px. Téléphone : 2 liens de 19 px au lieu de 44 | Agrandir la zone cliquable, pas le dessin |
| EX-U-21 | NON MONTRÉE | Comportement. Flèche de retour présente. Possible | Aucune |
| EX-U-22 | TENUE | Nom, étape, prochaine action et note avant 280 px ; 1 écran, groupes fermés | Aucune |
| EX-U-23 | TENUE | 3 boutons de 117 × 44 px, en bas de 777 à 844 px. L'état en saisie n'est pas montré | Aucune |
| EX-U-24 | NON MONTRÉE | Cases visibles, barre de sélection annoncée comme absente. Possible | Dessiner la barre |
| EX-U-25 | EN PARTIE | Dans le tableau, le nom est un lien (L. 341). En kanban c'est un simple texte | Lien partout |

## Beauté

| Id | Verdict | Preuve | Correction proposée |
|---|---|---|---|
| EX-B-01 | TENUE | Direction, bande d'étapes et carte de téléphone dessinées. La décision reste à Reda (question 2) | La lui montrer dans la vraie coque |
| EX-B-02 | EN PARTIE | 3 tailles, mais 3 graisses : 500 pour les valeurs de l'énergie (L. 82), 700 pour le bandeau de la liste et le menu d'étape. `CHOIX.md` n° 4 annonce deux graisses | Valeurs en 600 ou 400 ; `b` en 600 partout |
| EX-B-03 | TENUE | Texte le plus pâle : 5,44 (texte d'aide environ 4,6) ; contour : 3,24, et 3,02 sur ligne survolée. Le repère de focus n'est pas dessiné | Dessiner le focus ; ne plus pâlir le contour, la marge est nulle |
| EX-B-04 | TENUE | 1 bouton plein sur chacun des 5 écrans | Aucune |
| EX-B-05 | TENUE | « Contacté · 3 jours » en or, Froid à part en pointillé, un clic ouvre le menu sans changer l'étape (essayé) | Ouvrir le menu près du clic : il s'ouvre à 484 px de « Nouveau » |
| EX-B-06 | TENUE | « Ajouter » identique sur les 3 champs vides, 6,2 de contraste. « Non chargé » n'est pas montré | Montrer un échec |
| EX-B-07 | TENUE | 36 px, 20 lignes ; 18 dans la vraie coque. Pas de bandes alternées | Aucune |
| EX-B-08 | EN PARTIE | 0 texte coupé (nom de 28 caractères), 6 colonnes visibles, Froid en bande avec 941. Mais la carte montre des kWc, pas un montant | Montant du dernier devis, ou rien ; faire trancher Reda |
| EX-B-09 | EN PARTIE | 172 px et 139 px, sous 225. Mais il y a deux barres et un bandeau, pas une seule barre, et 224 px dans la vraie coque : 1 px de marge | Fondre le bandeau dans la barre des filtres |
| EX-B-10 | NON | « ✓ Enregistré » est en vert « gagné » (L. 88) ; le bleu « aujourd'hui » sert aussi aux liens (L. 44) ; l'or du bandeau « Il manque » s'ajoute à celui de l'étape ; fiche à 2,4 % au moins pour 2 % ; « gagné » n'est montré nulle part | État enregistré en gris, liens en bleu nuit souligné, bandeau sans fond coloré, montrer un « gagné » |
| EX-B-11 | TENUE | 2 zones : journal et champs. Aucun onglet, donc aucun repère faux | Aucune |
| EX-B-12 | TENUE | 9 cartes entières ; nom, ville, étape, action ; boutons de 44 × 44 et 70 × 44 px. La carte ne porte aucun lien vers la fiche | Rendre la carte ouvrable ; un vrai logo WhatsApp, pas un rond vert |
| EX-B-13 | NON MONTRÉE | Aucun squelette ni mouvement. Possible | Dessiner un squelette |
| EX-B-14 | TENUE | Numéro au bon format ; note en arabe d'une ligne, alignée comme l'écran. Nom de 40 caractères essayé : coupé par « … » en liste, sur 2 lignes en kanban et au téléphone, sans casse | Nom complet au survol ; sens automatique dans la zone de note |

## Gestes protégés (§ 3.4)

| Geste | Verdict | Preuve |
|---|---|---|
| Étape en 2 clics avec « Annuler » | En partie montré | Menu montré, « Annuler » absent |
| Enregistrement automatique, « ✓ Enregistré », nouvel essai | En partie montré | L'état final seulement |
| Question avant de quitter avec une erreur | Pas montré | Pas signalé dans `CHOIX.md` |
| Barre du pouce | Montré | Capture `tfiche` |
| ◀ ▶ et recherche conservée au retour | En partie montré | Flèches à l'ordinateur ; ni téléphone, ni recherche conservée |
| Ouverture rapide depuis la liste | En partie montré | Le nom ouvre la fiche, mais en pleine page. Aujourd'hui c'est une fenêtre posée sur la liste : changement non dit dans `CHOIX.md` |
| Bandeau des doublons | Pas montré | Pas signalé dans `CHOIX.md` |
| Bascule de vue | Montré | Tableau et Kanban avec leur mot ; le mode actif n'est pas marqué |
| Recherche des archivés quand rien n'est trouvé | Pas montré | Pas signalé dans `CHOIX.md` |

Aucun geste n'est directement contredit.

## Les 13 contradictions

| N° | Sujet | État | Comment |
|---|---|---|---|
| 1 | 36 px contre 44 px | En partie | Lignes de 36 px, 44 px au téléphone. Mais case de 16 px et nom de 19 px, au lieu de 24 |
| 2 | Masquer sans déplacer | Tranchée | Note et énergie en haut, champs selon le type en dernier |
| 3 | « Tout voir » et un seul repli | Tranchée | « Tout ouvrir », un seul niveau |
| 4 | Couleur rare et étape lisible | Tranchée | Étape neutre en liste, colorée sur la fiche |
| 5 | Vert disputé | Non respectée | Le vert « gagné » colore « ✓ Enregistré » |
| 6 | Un seul bouton plein | Tranchée | « Appeler » plein, « Enregistrer la note » toujours visible |
| 7 | Couleurs de sens et 4,5:1 | Tranchée | Rouge 6,57, bleu 6,70, or foncé 8,13 |
| 8 | Gris trop pâle | Tranchée | #5b6170, au moins 5,44. Le texte d'aide garde #757575, sur blanc seulement |
| 9 | « Ajouter » discret | Tranchée | Même gris que les libellés, souligné en pointillé |
| 10 | Signe d'attente | Pas tranchée | Aucun état d'attente dessiné |
| 11 | Bande de six étapes | Tranchée | Froid à part, étapes passées non remplies, clic sans effet sur l'étape |
| 12 | Libellé à gauche ou au-dessus | En partie | À gauche à l'ordinateur ; au téléphone, aucun champ ouvert n'est montré |
| 13 | Densité | Tranchée | 36 px |

## Défauts de la maquette

**Graves**

- **D1. La coque n'est pas la bonne.** Les captures de l'ERP d'essai montrent un menu de 240 px et une barre du haut de 52 px ;
  la maquette a 56 px et 0 (L. 36). Essai avec les vraies dimensions : tableau de 1 276 px pour 1 200, « Facture d'hiver »
  coupée, « Dernier contact » hors écran, noms des vues sur deux lignes (« Tous 1 / 530 »), 18 lignes au lieu de 20. La fiche et
  le kanban tiennent. L'ERP actuel ajoute encore des marges
  (1 128 px utiles, § 1.2 de la synthèse). Non vérifié : la largeur du menu une fois replié.
- **D2. Des gestes d'aujourd'hui ont disparu sans être annoncés**, alors que `CHOIX.md` n° 9 dit « rien n'est supprimé ».
  Fiche : étapes du parcours de relance (Fait, Reporter, Sauter, Pièce reçue, script d'appel), « Devis auto », « Ouvrir le
  calepinage », menu « … » (archiver, questionnaire, arrêter la cadence), dictée et pièce jointe dans la note, score.
  Liste : « Mes leads », Archivés, Express, Doublons, Importer, Exporter, téléphone et bouton d'appel sur la ligne, vues
  Calendrier, Carte et Prévision. Il faut dire pour chacun : gardé où, ou retiré.
- **D3. La liste ne montre pas la vraie situation.** « En retard 41 » et tri « la plus urgente d'abord » : les 20 lignes
  visibles devraient être en retard. On en voit 3, puis 4 pour aujourd'hui sur 12, puis du plus tard. L'écran réel serait
  rouge du haut en bas ; c'est cet écran-là que Reda doit juger.

**Chiffres et contenus qui ne se recoupent pas**

- **D4.** Le lead est « 12 sur 163 » sur la fiche et 1er dans la liste.
- **D5.** Retard compté en jours de calendrier. Une échéance le vendredi 25 à 18 h 30 et « 2 jours de retard » donnent dimanche
  27. La règle de la maison compte en jours ouvrés (`docs/claude-memory/cockpit-controle-suivi.md`) : ce lead ne serait pas en retard.
- **D6.** Téléphone : « Dernière note » affiche un appel, et la note épinglée est absente, contre `CHOIX.md` n° 12. « 6 notes et
  appels » compte un WhatsApp et la création du lead : il y a 2 notes et 2 appels.
- **D7.** Journal du plus récent au plus ancien, sauf les deux premières lignes : 16:42 est au-dessus de 16:50.
- **D8.** Un devis existe déjà (5,7 kWc), mais la fiche dit « Il manque pour chiffrer ». Préciser que c'est pour finir ce devis.
- **D9.** Kanban : vue « À traiter 163 » active, mais « Signé 14 » et « Froid 941 » sont affichés (163 = les quatre premières
  colonnes). « Contacté 58 » montre 6 cartes, sans moyen de voir la suite. « Colonnes » reste affiché alors qu'il ne sert pas.
- **D10.** Au téléphone, les groupes « Origine et suivi » et « Résidentiel : détails » manquent, ainsi que « Tout ouvrir ».

**Dessin et langue**

- **D11.** « Enregistrer la note » et « Journal d'appel… » dépassent de leur bouton (125 px pour 120, 116 pour 112) : la phrase
  d'explication à côté les écrase. Visible au premier regard sur la capture `fiche`. Retirer cette phrase.
- **D12.** Deux écritures de l'heure : « 18 h 30 » et « 16:42 ».
- **D13.** Les espaces des milliers et de « À traiter » se coupent en fin de ligne : espaces insécables à mettre.
- Aucune faute d'orthographe trouvée dans les textes de l'écran.

**Données qui pourraient être vraies**

- Noms de personnes et de sociétés : tous visiblement inventés. Aucun vrai client repéré.
- « 1 530 » est le vrai total relevé sur l'ERP d'essai, et 941 sur 1 530 (61,5 %) reproduit la vraie part de Froid (62 %).
  `CHOIX.md` dit « aucun vrai chiffre » : c'est inexact. La synthèse cite déjà ces nombres ; en choisir d'autres ici.
- « +212 6 12 34 56 78 » est un numéro d'exemple, mais il peut appartenir à quelqu'un. Ne pas le rendre cliquable.

## Facultatif

- Les valeurs de l'énergie ressemblent à du texte : rien ne dit qu'on peut les modifier, sauf quand elles sont vides.
- « Un clic mène au champ » explique l'écran ; un lien souligné suffit.
- La puce d'étape du téléphone (44 px de haut, fond or) attire plus l'œil que le nom.
- « Message préparé », WhatsApp et Appeler se suivent : placer « Message préparé » dans le bouton WhatsApp ferait un choix de moins.
- La colonne « Type » est presque toujours « Résidentiel » ; le téléphone serait plus utile à cette place.

## Ce qui n'a pas été vérifié

- Tout ce qui est marqué NON MONTRÉE : vitesse, pannes, conflits, recherche, création.
- L'aspect sur un vrai téléphone, au doigt, et le confort sur une journée de travail.
- La correspondance exacte entre les champs actuels et les nouveaux groupes.
- La vraie coque a été simulée en changeant deux dimensions, pas en posant la maquette dans l'ERP.
