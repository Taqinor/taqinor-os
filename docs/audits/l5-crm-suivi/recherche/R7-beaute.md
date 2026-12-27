# R7 — La beauté d'un outil de travail quotidien

Lane de recherche web, lecture le 27/12/2026. 16 recherches sur 30. Aucun fichier de code touché.

**Comment lire les preuves.** « vérifié » = la citation a été retrouvée dans le texte brut de la page par un script de cette
session. « page lue » = page ouverte par l'outil de lecture, qui restitue un résumé avec citations (non revérifiées).
« extrait » = résultat de recherche seulement : ne fonde rien. « mesuré » = valeur publiée ou calculée. « goût » = choix
d'esthétique, défendable mais non prouvé.

## 0. L'essentiel en huit lignes
- Les références ne sont pas belles par la décoration : elles font **reculer** ce qui sert à se repérer, gardent peu de
  couleurs et laissent les actions visibles (R7-30, R7-31, R7-20).
- Le contre-exemple le plus net : Front a livré en juillet 2025 une boîte « plus propre » ; dans les fils publics, la plainte
  dominante est **les actions cachées**, devant le contraste et le vide (R7-20).
- Nos jetons sombres passent déjà AA (texte 15,5:1, secondaire 9:1 sur carte). Le problème n'est pas la couleur du texte.
- Défaut trouvé dans `tokens.css` : en sombre, `--warning` et `--primary` sont **le même or** (R7-36).
- Pour un usage long en vue normale, les études citées par NN/g favorisent le **clair** en performance ; aucune différence de
  fatigue établie (R7-33). Le sombre se propose, il ne s'impose pas.
- Une ligne de file à 56–64 px (contre ~150 px aujourd'hui) est la plus grande amélioration de beauté et de lisibilité.

## 1. Ambiance proposée (goût, rattaché à des références)
| Mot | Ce qu'il veut dire à l'écran | Références nommées |
|---|---|---|
| **Calme** | navigation et repères en retrait ; la file est la seule chose « allumée » | [Linear, rafraîchissement 2026](https://linear.app/now/behind-the-latest-design-refresh) |
| **Net** | trois tailles de texte, chiffres alignés, même poids visuel à même niveau | [Vercel Geist](https://vercel.com/geist/typography), [couleurs Stripe](https://stripe.com/blog/accessible-color-systems) |
| **Franc** | Appeler, WhatsApp, Fait, Reporter se voient sans survol ni menu ; l'état est écrit | [Raycast, barre d'actions](https://www.raycast.com/blog/a-fresh-look-and-feel), Front comme contre-exemple |
| **Compact** | dense mais respirant : deux lignes par prospect, gouttières régulières | [Linear](https://linear.app/now/how-we-redesigned-the-linear-ui), [Carbon, tableaux](https://carbondesignsystem.com/components/data-table/style/) |
| **Encourageant** | états vides chaleureux, retard annoncé sans alarme, « fait » visible | [Things](https://culturedcode.com/things/features/), [états vides Primer](https://primer.style/product/ui-patterns/empty-states/) |

## 2. FONCTIONNALITÉS

- **R7-1 — Fichier « à traiter / fait / à venir ».** Close range sa boîte en Inbox, Done, Future ; tri par défaut du plus
  ancien ([aide Close](https://help.close.com/docs/inbox), vérifié « oldest items first », documenté). Résout : ne plus mêler
  le dû et le planifié. TAQINOR : les onglets existent ; il manque un « Fait aujourd'hui » consultable.
- **R7-2 — « Suivant » sans quitter la file.** Close propose « Next Lead » pour passer d'un élément à l'autre (même page,
  vérifié). TAQINOR : aujourd'hui un clic sur le nom quitte la file.
- **R7-3 — Traiter ou reporter en lot depuis la fiche.** Close permet de marquer faits ou reporter tous les éléments d'une
  fiche (même page, page lue). Utile pour « pièce reçue » qui solde plusieurs étapes ; à éviter pour les appels.
- **R7-4 — Replier le retard.** Todoist a ajouté le repli de la section « Overdue » et l'associe à un retard qui monte à des
  niveaux « panic-inducing » ([nouveautés 2023](https://www.todoist.com/help/articles/whats-new-january-december-2023-PxOOr1WEV),
  vérifié, 31/03/2023). Résout : 393 étapes en tête qui écrasent les 20 du jour. À ne pas confondre avec masquer : le compte
  reste affiché.
- **R7-5 — Une couleur d'inactivité réglable.** Pipedrive colore en rouge la carte d'une affaire sans activité depuis N jours,
  N réglé par étape ([Rotting](https://support.pipedrive.com/en/article/the-rotting-feature), vérifié). À garder : le seuil par
  étape. À éviter : la couleur seule sur la carte (voir R7-40).
- **R7-6 — Annuler plutôt que confirmer.** NN/g demande de fournir l'annulation et avertit qu'à trop confirmer les gens ne
  lisent plus ([boîtes de confirmation](https://www.nngroup.com/articles/confirmation-dialog/), vérifié, 2018, revu 2026).
  TAQINOR : « Fait » et « Sauter » s'annulent ; « Arrêter la cadence » se confirme.
- **R7-7 — Palette de commandes.** Superhuman : une seule palette, toutes les actions, raccourci affiché à côté de chaque
  commande ([billet 2021](https://blog.superhuman.com/how-to-build-a-remarkable-command-palette/), page lue). Pour une équipe
  d'une à trois personnes : les raccourcis affichés sur les boutons suffisent ; la palette est un second temps.

## 3. FACILITÉ D'USAGE

- **R7-20 — La refonte « plus calme » de Front, vue par ses utilisateurs.** Fils publics de juillet-août 2025, en anglais,
  forum de l'éditeur ([annonce, pages 1, 2, 3, 5](https://community.front.com/product-updates/boost-productivity-and-focus-with-a-new-reimagined-inbox-2812),
  [« two steps back »](https://community.front.com/workflows-discussion-47/new-ui-inbox-is-two-steps-back-2906), pages lues).
  Auteurs distincts comptés (classement par le lecteur automatique, ordre de grandeur) :

  | Thème | Auteurs distincts |
  |---|---|
  | actions cachées, gestes en plus | environ 20 |
  | densité / vide mal équilibré | au moins 5 |
  | contraste (dont mode sombre) | au moins 3 |
  | couleur perdue, « tout gris » | au moins 3 |
  | beauté louée (dont deux avec réserve) | 3 |

  Biais : on écrit surtout pour se plaindre ; page 4 et réponses repliées non lues. Ce que ça change : toute simplification
  de notre ligne doit garder les quatre actions fréquentes visibles.
- **R7-21 — Actions au survol : difficiles à découvrir** ([NN/g, tableaux, 2022](https://www.nngroup.com/articles/data-tables/),
  page lue). Le même article : bordures, zébrures et surlignage au survol aident à garder sa ligne (vérifié).
- **R7-22 — Vitesse ressentie des outils admirés.** Sur Linear, des commentaires publics (2020-2025, anglais, Hacker News)
  louent la vitesse : 4 auteurs distincts ; la beauté : 2, donc anecdote
  ([recherche HN](https://hn.algolia.com/api/v1/search?query=Linear%20Jira%20UI&tags=comment&hitsPerPage=60), page lue,
  première moitié seulement). Ce qu'on « trouve beau » est d'abord ce qui répond vite.
- **R7-23 — Avis Close** : interface jugée propre, mais chargée à fort volume ; un avis parle de fatigue des yeux
  (**extrait seulement**, Capterra a refusé la lecture). Ne fonde rien.
- **R7-24 — Attente.** Indicateur retardé de ~150–300 ms et visible au moins ~300–500 ms
  ([consignes Vercel](https://vercel.com/design/guidelines), vérifié « show-delay »). Évite le clignotement après « Fait ».
- **R7-25 — Messages d'erreur et libellés en français.** Le Système de design du Canada : nommer le problème dans son contexte
  et dire l'action pour corriger ; libellé de bouton commençant par un verbe
  ([messages d'erreur, v1.7.0, 11/07/2025](https://systeme-design.canada.ca/fr/composants/message-derreur/design), page lue).
  Vercel dit de même : ne pas seulement dire ce qui a raté, dire comment le corriger (vérifié). Guide de rédaction du DSFR :
  non trouvé.
- **R7-26 — États vides.** Primer : titre accueillant si la fonction est inutilisée, une seule action principale, pas de ton
  joueur pour une erreur ([états vides](https://primer.style/product/ui-patterns/empty-states/), page lue). TAQINOR :
  « Vous ne dirigez aucune équipe commerciale. » sans geste est à refaire.
- **R7-27 — Accusé de réception.** Primer déconseille d'ajouter un message de succès quand le résultat se voit déjà, et renvoie
  vers des alternatives au « toast » pour l'accessibilité
  ([messages](https://primer.style/product/ui-patterns/notification-messaging/), page lue). Contredit en partie R7-6 (voir §6).

## 4. BEAUTÉ

### 4.1 Quatre références étudiées

**Linear** ([2024](https://linear.app/now/how-we-redesigned-the-linear-ui),
[12/03/2026](https://linear.app/now/behind-the-latest-design-refresh), vérifié)
- R7-30 : la navigation est « a few notches dimmer » ; bordures adoucies et moins nombreuses ; gris plus chaud qu'avant ;
  icônes moins nombreuses et plus petites ; densité conservée exprès.
- R7-31 : trois variables par thème (base, accent, contraste) au lieu de 98 ; espace LCH ; texte renforcé ; bleu d'habillage
  réduit ; Inter Display réservé aux titres.
- À garder : le retrait de la navigation, la file en clair-fort, une variable « contraste ». À éviter : la densité conçue
  pour des ingénieurs au clavier, et les bordures si adoucies qu'on perd sa ligne.

**Front** (refonte 2025, forum ci-dessus)
- R7-32 : à garder, des rappels de raccourcis et plus de place au contenu (**extrait** du billet, `front.com` non atteint).
  À éviter : ranger des actions fréquentes dans un menu, couleurs unifiées qui ne distinguent plus interne et externe.

**Superhuman** ([thèmes sombres, 10/10/2019](https://blog.superhuman.com/how-to-design-delightful-dark-themes/), vérifié ;
c'est l'éditeur qui parle de son produit)
- R7-34 : surfaces lointaines plus sombres, cinq gris ; texte blanc à 90 % d'opacité contre le halo ; pas de noir pur ;
  accents assombris à teinte constante et plus saturés ; juger le contraste à l'œil selon taille et graisse.
- À garder : l'échelle de surfaces. À éviter : copier l'opacité (la contraster soi-même).

**Close** ([boîte](https://help.close.com/docs/inbox)) — beau par l'ordre plus que par le style (R7-1 à R7-3). La page ne
publie aucun choix visuel : ni mesures ni capture jugée ici.

### 4.2 Les autres, survolés
| Produit | À garder | À éviter / limite | Preuve |
|---|---|---|---|
| Vercel Geist | rayon enfant ≤ rayon parent ; ombre en deux couches ; chiffres tabulaires | la page typo ne publie pas les tailles | [consignes](https://vercel.com/design/guidelines), vérifié |
| Stripe | échelle de couleurs à écart de contraste garanti (5 niveaux = petit texte), même poids entre teintes | article 2019 ; tableau de bord lui-même non lu | [article](https://stripe.com/blog/accessible-color-systems), page lue |
| Things | liste du jour avec « This Evening » à part ; champs secondaires rangés tant qu'inutiles | aucune valeur publiée ; rien lu sur la couleur du retard | [fonctions](https://culturedcode.com/things/features/), vérifié |
| Todoist | abandon du bandeau rouge, palette simplifiée ; retard repliable | la raison de design n'est pas donnée | vérifié « beloved red » |
| Raycast | actions et raccourcis dans une barre toujours visible (2022) | lanceur, pas une file | [billet](https://www.raycast.com/blog/a-fresh-look-and-feel), vérifié |
| Attio | nom, infos clés et actions groupés en haut à gauche ; événements automatiques repliés (28/05/2026) | densité de tableau : source tierce, extrait | [changelog](https://attio.com/changelog/2026/record-page-redesign), vérifié |
| Pipedrive | seuil d'inactivité par étape | rouge comme seul signal sur la carte | R7-5 |

Non lus ou sans page de design trouvée : Notion, Height, Missive (blog sans billet de design), Folk, Intercom (404),
Notion Calendar, Amie, Arc, Aurora (refonte de 2018, extrait), OpenSolar. Aucune affirmation sur eux.

### 4.3 Clair, sombre, contraste
- **R7-33 — Le clair lit mieux, la fatigue ne tranche pas.** NN/g (02/02/2020, vérifié) rapporte Piepenbrock et al. 2013 :
  le clair l'emporte chez les 18-33 et 60-85 ans, d'autant plus que la police est petite ; pas d'écart significatif de fatigue ;
  le sombre aide certains troubles des milieux oculaires ([article](https://www.nngroup.com/articles/dark-mode/)). Effectifs
  des études principales non donnés par l'article. Une étude 2025 (30 femmes, tablette, effet immédiat) : pas de différence
  significative de fatigue visuelle ([notice](https://ideas.repec.org/a/gam/jijerp/v22y2025i4p609-d1633548.html), page lue).
  Aucune étude « huit heures au poste » trouvée.
- **R7-35 — Seuils.** Texte 4,5:1, grand texte (≥ 24 px, ou ≥ 18,5 px gras) 3:1
  ([1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)) ; composants et graphiques utiles 3:1, une
  bordure seulement si elle est le seul indice du contrôle
  ([1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html), pages lues). APCA (candidat WCAG 3, **pas une
  norme**) : Lc 90 préféré pour le corps, 75 minimum, 60 autre texte utile, 45 gros titres, 30 plancher
  ([en bref](https://github.com/Myndex/SAPC-APCA/blob/master/documentation/APCA_in_a_Nutshell.md), page lue) ; il juge que
  WCAG 2 surestime le contraste des couleurs sombres.
- **R7-36 — Nos jetons** (calcul de cette session sur `frontend/src/design/tokens.css`, ratios WCAG 2) :

  | Paire | Sombre | Clair |
  |---|---|---|
  | texte / carte | 15,52 | 18,10 |
  | texte secondaire / carte | 8,99 | 5,81 |
  | or (`--primary`) / carte | 11,97 | 1,89 (le texte or clair passe par `--primary-text` : 4,96) |
  | rouge / carte | 5,56 | 5,70 |
  | vert / carte | 6,70 | 6,50 (`--success-text`) |
  | bordure / carte | 1,50 | 1,29 |
  | carte / fond | 1,06 | 1,06 |

  Tout le texte passe AA. La séparation des lignes repose sur une bordure faible : acceptable si les boutons restent
  identifiables par eux-mêmes. En sombre, `--warning` = `--primary` = `oklch(85.9% 0.0961 89)` : l'action principale et
  « attention » ont la même couleur. Non mesuré : le rendu réel des écrans (opacités, survols) et APCA.

### 4.4 Couleur et forme pour l'état
- **R7-40 — Jamais la couleur seule** ([1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html), niveau A,
  page lue) : texte ou forme en plus. Environ 8 % des hommes d'ascendance européenne sont daltoniens rouge-vert ; différencier
  par couleur **et** forme ([Color Universal Design](https://jfly.uni-koeln.de/color/), vérifié). Vermillon et vert bleuté
  plutôt que rouge et vert purs ; éviter le texte rouge sur fond sombre.
- **R7-41 — Un seul rouge.** Few (2007) montre un tableau tout en gris avec une petite icône rouge sur la seule mesure urgente,
  et critique jauges et feux tricolores ([Why Most Dashboards Fail](https://blogs.ischool.berkeley.edu/i247s13/files/2013/02/WhyMostDashboardsFail.pdf),
  texte extrait du PDF dans cette session). Il vend livres et conseil sur ce sujet.
- **R7-42 — Combien de rouge sur un écran de retard : aucune valeur mesurée trouvée.** Des études de laboratoire lient le
  rouge à l'évitement en situation d'examen (**extrait seulement**) ; rien sur des listes de tâches. Règle proposée (goût) :
  une section « En retard » titrée avec son compte, l'ancienneté écrite (« 3 j ouvrés ») avec une icône, pas de fond ni de
  pastille rouges par ligne ; le rouge plein réservé à l'erreur. La double pastille « En retard » actuelle disparaît.

### 4.5 Chiffres et tableau de responsable
- **R7-50 — Chiffres tabulaires** pour toute comparaison (Vercel, vérifié) ; `.num` et `.tabular-nums` existent déjà.
- **R7-51 — Un chiffre sans contexte ne dit rien** (Few, 2007) : chaque tuile porte une cible ou la période précédente ;
  petite courbe (« sparkline ») pour l'historique, barre à repère (« bullet graph ») à la place d'une jauge. Tufte : non lu.
- **R7-52 — Calme plutôt qu'alarme** (goût, appuyé sur R7-41) : gris par défaut, couleur seulement sur l'écart à traiter,
  « 6 à reprendre » plutôt que « 364 en retard » en tête, chaque anomalie ouvrant sa liste.

### 4.6 Mouvement et retour
- **R7-60 — Durées** ([NN/g, 2020](https://www.nngroup.com/articles/animation-duration/), vérifié) : retour simple ~100 ms ;
  panneau ou modale 200–300 ms ; la plupart entre 100 et 500 ms ; la sortie plus courte que l'entrée. Nos jetons
  (120 / 180 / 260 ms) sont dans la plage.
- **R7-61 — Mouvement réduit** : les animations déclenchées par un geste doivent pouvoir être coupées
  ([2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html), niveau AAA, page lue). Déjà fait
  dans `tokens.css` (durées à 0).
- **R7-62 — Ligne qui disparaît** (goût) : repli en 180 ms, la suivante prend le focus, bandeau « Fait — Annuler » près de la
  liste. **Durée d'affichage de l'annulation : non vérifiée** (aucune page lue ne la donne) ; ne pas faire du bandeau le seul
  chemin — Material le dit pour ses snackbars ([page](https://m1.material.io/components/snackbars-toasts.html), page lue) :
  garder « Fait aujourd'hui » avec « Rouvrir ».

### 4.7 Ton des textes
Verbe d'abord, peu de mots, voix active, dire comment corriger (R7-25). Libellés proposés : « Appeler », « WhatsApp »,
« Fait », « Reporter » ; état vide de la file : « Tout est fait pour aujourd'hui. Prochaine relance demain à 9 h. » (goût).

### 4.8 Arabe et droite à gauche
- **R7-70 — Isoler chaque nom et chaque note** : `dir="auto"` sur l'élément qui serre le texte, ou `<bdi>` ; pas de `<bdo>`
  ([W3C](https://www.w3.org/International/articles/inline-bidi-markup/), vérifié). Évite que ponctuation et numéros se
  réordonnent dans une ligne française.
- **R7-71 — Pas d'interlettrage sur l'arabe** (les lettres se lient), pas de justification, interligne ≥ 1,5 pour un
  paragraphe, police Noto Kufi Arabic recommandée ([Émirats](https://designsystem.gov.ae/guidelines/typography), page lue ;
  la page cite aussi, pour l'accessibilité, des espacements que l'utilisateur doit pouvoir appliquer). Chez nous
  `.text-eyebrow` impose 0,04em et les titres un interlettrage négatif : à neutraliser sur l'arabe. `Noto Sans Arabic` est
  déjà en tête des polices de marque.
- **R7-72** : l'arabe paraît plus petit à taille égale (**extrait seulement**, sources non officielles) ; à vérifier à l'œil.

## 5. Valeurs cibles (file de relances et tableau)
| Élément | Cible | Nature | Source de la valeur |
|---|---|---|---|
| Niveaux de texte à l'écran | 3 : titre 20–22 px/600, ligne 15 px (nom 600), méta 13 px | goût | brief (3 au plus) ; `--ui-text` 15 px ; Primer titres 16–20/600 |
| Texte de liste | 14–15 px / 400 ; jamais sous 12 px | publié | [Carbon](https://carbondesignsystem.com/components/data-table/style/) 14/400 ; [Primer](https://primer.style/product/primitives/typography/) légende 12 |
| Interligne | 1,45–1,5 (≥ 1,5 paragraphes et arabe) | publié | Primer 1,5 ; Émirats 1,5 ; Codex 1,6 |
| Hauteur de ligne de file | 56–64 px, deux lignes de texte | goût sur échelle publiée | Carbon : 24 / 32 / 40 / 48 / 64 |
| Ligne de tableau responsable | 40 px | publié | Carbon « md » ; en-tête 14/600 |
| Espacement | 4, 8, 12, 16, 24, 32 | publié | [Atlassian](https://atlassian.design/foundations/spacing) base 8 (paliers de 2, 4 et 6 en plus) ; [Stripe Apps](https://docs.stripe.com/stripe-apps/style) |
| Rayons | contrôles 6 px, blocs 10 px | goût | `--radius` 0,625rem = défaut [shadcn](https://ui.shadcn.com/docs/theming) ; enfant ≤ parent (Vercel) |
| Bordures et ombres | 1 px au repos ; ombre réservée à ce qui flotte | publié | [Atlassian élévation](https://atlassian.design/foundations/elevation) |
| Surfaces sombres | 3 niveaux, de plus en plus clairs | publié | Atlassian ; Superhuman (5 gris) ; `tokens.css` F123 |
| Couleurs | 1 accent d'action + rouge, vert, ambre **distinct de l'accent** | goût | Few ; Linear (un accent) |
| Contraste | texte ≥ 4,5:1 ; grand ≥ 3:1 ; contrôles et icônes utiles ≥ 3:1 | norme | WCAG 1.4.3, 1.4.11 |
| Contraste visé pour le corps | APCA Lc 75 à 90 | candidat, pas norme | APCA en bref |
| Mouvement | 100 / 180 / 260 ms ; 0 si mouvement réduit | publié | NN/g ; `tokens.css` |
| Attente | montrer après 150–300 ms, tenir 300–500 ms | publié | Vercel |

**À éviter** : six boutons de même poids par ligne ; actions seulement au survol ou dans « … » ; deux pastilles qui disent la
même chose ; nombre sans libellé ; rouge en aplat sur des centaines de lignes ; or à la fois action et alerte ; jauges et feux
tricolores ; noir pur ; blanc pur à 100 % sur grandes plages de texte ; interlettrage sur l'arabe ; fêter chaque « Fait » (la
fête reste à la signature).

## 6. Ce qui se contredit
- **Adoucir ou contraster** : Linear adoucit bordures et navigation ; les utilisateurs de Front reprochent précisément le
  manque de contraste et le gris. Conciliation : adoucir le décor, jamais le texte ni les actions.
- **APCA / WCAG 2** : Vercel préfère APCA ; la norme exigible reste WCAG 2.
- **Annuler par bandeau / éviter le « toast »** : NN/g pousse l'annulation, Primer déconseille le toast. Conciliation : message
  en place + liste « Fait aujourd'hui ».
- **Sombre confortable / clair plus lisible** : Superhuman (éditeur) contre les études citées par NN/g.
- **Densité admirée / densité subie** : louée chez Linear, reprochée à Close à fort volume (extrait).

## 7. Contre-arguments, par sous-question
- a) Les références sont des outils d'ingénieurs ou de bureau anglophone ; notre utilisatrice vit au téléphone. Leur beauté
  ne prouve rien sur son efficacité. Aucune étude ne relie ces styles à un suivi mieux fait (requêtes : sombre/clair, rouge,
  refontes ; aucune trouvée).
- b) La densité de Linear peut ne pas convenir à une personne non technique : une ligne à 56–64 px avec actions écrites est
  un milieu, à essayer avec elle ; aucune étude sur la densité et les débutants trouvée.
- c) Le sombre actuel est peut-être un choix d'usage : NN/g ne montre pas plus de fatigue, et l'habitude compte. Garder le
  choix, et comparer les deux thèmes avec l'utilisatrice, en journée et le soir.
- d) Trop peu de rouge et le retard devient invisible : le fondateur contrôle justement le retard. Garder un compte fort en
  tête de section.
- e) Retirer les gros chiffres peut ôter au responsable le signal qu'il veut ; Few écrit pour le suivi analytique, pas pour
  une équipe de trois.
- f) Toute animation retarde une personne qui enchaîne 50 « Fait » ; 0 ms serait défendable.
- g) Un ton « encourageant » répété cent fois par jour lasse ; réserver les phrases aux états vides.
- h) Les fils publics surreprésentent le mécontentement et le changement d'habitude : la plainte Front vaut peut-être
  contre tout changement.
- i) Si les noms arabes sont rares dans la base (non mesuré), une police arabe dédiée pèse pour peu ; l'isolation `bdi` coûte
  presque rien et reste.

## 8. Les dix idées les plus utiles, classées
1. Ligne de file à 56–64 px : nom, une phrase d'état, quatre actions écrites et visibles, le reste dans « … » (R7-20, R7-21).
2. Rester dans la file : panneau latéral pour la fiche, « suivante » automatique (R7-2, R7-62).
3. Faire reculer navigation, contrôle et vue d'équipe ; la file seule en contraste fort (R7-30).
4. Séparer la couleur « attention » de l'or d'action (R7-36).
5. Retard = section titrée et comptée, repliable, ancienneté écrite, un seul signal rouge (R7-4, R7-40, R7-42).
6. Annuler au lieu de confirmer, plus « Fait aujourd'hui » avec « Rouvrir » (R7-6, R7-62).
7. Trois tailles de texte, chiffres tabulaires, plus aucun nombre sans libellé (R7-50).
8. Tableau de responsable en gris, chaque chiffre avec sa référence, couleur sur l'écart seulement (R7-41, R7-51).
9. `bdi`/`dir="auto"` sur noms et notes, zéro interlettrage sur l'arabe (R7-70, R7-71).
10. États vides et erreurs qui disent quoi faire, avec un geste (R7-25, R7-26).

## 9. Ce qui a été lu
| Adresse | A servi à établir |
|---|---|
| linear.app/now (2 billets) | retrait, gris, thèmes |
| blog.superhuman.com (2 billets) | sombre, palette de commandes |
| vercel.com/design/guidelines, /geist/colors, /geist/typography | états, attente, rôles des niveaux |
| stripe.com/blog/accessible-color-systems ; docs.stripe.com/stripe-apps/style | couleur, espacements |
| primer.style (typographie 2, couleur, messages, états vides) | échelle, rôles, retours |
| atlassian.design (espacement, élévation) ; carbondesignsystem.com (tableau) | grille, ombres, hauteurs |
| ui.shadcn.com/docs/theming ; codelab Material thème sombre ; fichier Radix sur GitHub | valeurs sombres (Radix : pas 11 et 12 = Lc 60 et 90) |
| w3.org (1.4.3, 1.4.11, 1.4.1, 2.3.3, bidi) ; github Myndex APCA | normes |
| nngroup.com (sombre, animation, confirmation, tableaux) | études et usage |
| ideas.repec.org (étude 2025) ; PDF de Few | sombre ; tableaux de bord |
| help.close.com ; support.pipedrive.com ; todoist.com/help ; culturedcode.com (3) | files et états |
| raycast.com ; attio.com/changelog ; missiveapp.com/blog ; doc.wikimedia.org ; designsystem.gov.ae | survol, arabe |
| systeme-design.canada.ca | rédaction en français |
| community.front.com (5 pages) ; hn.algolia.com (8 requêtes) | voix des utilisateurs |
| jfly.uni-koeln.de/color ; m1.material.io (snackbars) | daltonisme, annulation |

**Ont refusé la lecture (non contournés)** : `pmc.ncbi.nlm.nih.gov` (contrôle anti-robot), `doaj.org` (403), `capterra.com`
(403). **Non atteints ou vides** : `radix-ui.com`, `perceptualedge.com`, `git.apcacontrast.com`, `front.com` (nom non résolu) ;
`m2.material.io` (page vide sans script) ; `intercom.com/blog/redesigned-inbox` (404) ; motion Carbon (valeurs absentes).

**Signalé** : la page de Linear de 2024 porte en tête un texte adressé aux agents IA (connexion à un serveur MCP), relevé par
le lecteur. Il n'a pas été suivi ; son texte exact n'a pas été retrouvé dans le HTML reçu par le script.

## 10. Non couvert et zones encore minces
Non couvert : captures d'écran regardées à l'œil (aucune page image jugée), mesures sur les produits eux-mêmes, Tufte,
Polaris (redirigé), Material 3, mobile.

Questions pour un prochain round :
1. (Beauté) Mesurer sur captures réelles de Linear, Attio, Close et Folk : hauteur de ligne, tailles, nombre de couleurs.
2. (Beauté) Existe-t-il une page publique d'un tableau de responsable commercial jugé beau (Stripe, Close, Attio) ?
3. (Beauté) Comment les Material 3 et Polaris actuels règlent densité et état « en retard » ?
4. (Facilité) Combien de secondes afficher « Annuler » : valeur publiée et justification ?
5. (Facilité) Études sur densité et utilisateurs non techniques en centre d'appels, huit heures.
6. (Facilité) Cibles tactiles (WCAG 2.5.8) et version téléphone de la ligne.
7. (Fonctionnalités) Panneaux d'appel (Close, Aircall, Ringover) : ordre des informations pendant l'appel.
8. (Fonctionnalités) Comment Things, Todoist et Linear enchaînent l'élément suivant après « fait » (documentation).
9. (Beauté, arabe) Couple de polices latine et arabe aux hauteurs compatibles, essayé avec Archivo / Hanken Grotesk.
10. (Beauté) Avis d'utilisatrices francophones sur leurs CRM (forums, vidéos) : rien lu en français à ce stade.
