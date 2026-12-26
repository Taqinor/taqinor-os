# Synthèse de la recherche « Prise en main »

Écrite le 26/12/2026 à partir des registres `R1/` (12) et `R2/` (7), des contre-vérifications `verif/V1` et `verif/V2` et de `conception.md`.
Quand une contre-vérification contredit un registre, c'est elle qui l'emporte.

**Comment lire les identifiants.** Un identifiant sans préfixe porte déjà la lettre de son registre (A062, C-103, Q-137, RI040). Quand deux registres utilisent le même
identifiant, la lettre du registre est mise devant : `B:P057`, `P:P057`, `P:N05`, `N:N22`, `E:R27`, `F:B022`, `M:M10`. « L, mesure C1 » et « R, tableau de mesures »
renvoient aux comptages faits par ces registres sur leurs propres avis, qui ne sont pas des lignes de preuve.

**Force d'un constat.** FORT : plusieurs sources indépendantes, dont au moins une mesure ou une étude. MOYEN : plusieurs voix concordantes, sans mesure. FAIBLE : une
seule source, un éditeur qui parle de lui, ou un résumé. FORT ne veut pas dire « prouvé chez un installateur solaire marocain » : aucune preuve ne vient de là.

## 1. Ce que valent ces preuves

### Le recompte

Une ligne de tableau de la section « Preuves » compte pour une preuve. Commande, à lancer à la racine du dépôt :

```bash
for f in docs/audits/l5-onboarding/recherche/R[12]/*.md; do awk -v f="$f" '/^## /{p=/^## Preuves/}
  p && /^\|/ && !/^\| *id *\|/ && !/^\|[-: |]+\|$/{n++} END{print n, f}' "$f"
done | awk '{t+=$1; print} END{print t, "TOTAL"}'
```

| Tour 1 | Lignes | Tour 1 (suite) | Lignes | Tour 2 | Lignes |
|---|---|---|---|---|---|
| A, forums de logiciels de gestion | 109 | G, côté dirigeant | 131 | M, accueil, chiffres d'études | 80 |
| B, techniciens de terrain | 160 | H, architecture | 100 | N, produits de référence | 110 |
| C, commerciaux | 163 | I, francophones | 158 | P, Maroc et Maghreb | 157 |
| D, motifs et mesures | 128 | J, ce que les gens détestent | 202 | Q, commercial débutant | 147 |
| E, science de l'apprentissage | 111 | K, métiers et solaire | 118 | R, installateurs et chantier | 466 |
| F, beauté | 148 | L, avis d'applications | 311 | T, beauté dans le détail | 166 |
| | | | | U, aide au bon moment | 172 |

**Tour 1 : 1 839. Tour 2 : 1 298. Total : 3 137 lignes.**

Un premier registre du tour 3 (`R3/V-validation-referent.md`, 118 lignes) est arrivé pendant l'écriture, à 01 h 58 UTC. Il n'est pas dans ce total. Ses motifs et une
vingtaine de ses lignes ont été lus ; ils servent seulement aux points sur le référent, en 4.3 et en section 6. Ses études sont lues en résumé et viennent
surtout du monde médical. Personne ne l'a contre-vérifié.

On peut donc dire « environ trois mille extraits », avec trois réserves :
- **Des doublons.** 110 textes reviennent dans plusieurs lignes (mêmes 60 premiers caractères), soit 136 lignes en trop. Il reste environ 3 000 lignes distinctes. M et E,
  U et E, Q et M, J et D citent souvent les mêmes textes.
- **Des sources peu variées.** 1 276 lignes viennent de l'App Store, 517 du forum technique Hacker News, 440 de Capterra, 179 de GitHub et 162 du cabinet NN/g. Une
  plainte répétée dans un même fil n'est pas une nouvelle preuve.
- **Un public décalé.** Hacker News rassemble des techniciens de l'informatique anglophones, souvent hostiles aux visites guidées. Les avis d'applications
  sur-représentent les gens fâchés ou ravis.

### Les taux mesurés par les contre-vérifications

| | Tirées | Exact | Proche | Introuvable | Faux | Page illisible |
|---|---|---|---|---|---|---|
| V1 (registres A à G) | 179 | 168 | 11 | 0 | 0 | 0 |
| V2 (registres H à L) | 256 | 236 | 2 | 0 | 0 | 18 |
| Ensemble | 435 | 404 | 13 | 0 | 0 | 18 |

- Aucune citation inventée n'a été trouvée sur les 417 lignes réellement relues.
- **Le défaut est dans l'usage des citations, pas dans leur texte.** V1 relève un problème de fond sur 6 lignes de 179 (3,4 %), V2 un usage fautif sur au moins 13 lignes
  de 238 (5,5 %). C'est ce que corrige la section 5.

### Ce qui n'a pas été relu

- **Tout le tour 2** (M, N, P, Q, R, T, U : 1 298 lignes). Ces registres ne valent que le contrôle de leur propre auteur. Beaucoup de constats ci-dessous s'appuient
  dessus : une contre-vérification du tour 2 reste à faire.
- **Les 1 404 lignes du tour 1 qui n'ont pas été tirées**, et presque partout la colonne qui tire une leçon de la citation.
- **Les 18 lignes microsoft.com du registre I que V2 n'a pas pu ouvrir**, ainsi que les 19 autres lignes de ce site, que personne n'a relues. Aucune n'est utilisée ici,
  et aucune ne doit être citée ailleurs.
- **Les traductions de l'arabe et de la darija** du registre P : aucun locuteur natif ne les a vérifiées.
- **Les études.** Au moins 110 lignes de M, E, Q et U ne reposent que sur le résumé de l'article.

### Ce qu'un petit modèle est seul à avoir confirmé

Certaines pages n'ont été lues qu'à travers un outil qui résume. V1 en compte 14 (A080, A087, A088, A092, A104, D12 à D16, D18, D21 à D23). V2 en annonce 116, soit les
lignes GitHub du registre H et les 40 avis Trustpilot du registre I (I119 à I158) ; mon recompte de son tableau donne 118. Les constats qui n'ont que cela sont signalés.

## 2. Ce que les gens veulent

### 2.1 Fonctions

1. **On apprend mieux en faisant une vraie tâche, avec une consigne courte, qu'en lisant ou en regardant d'abord.** FORT (petits échantillons, surtout du traitement de
   texte). E23, E:E03, D57, E:R03, E:R27, E:R30, E:R48.
2. **Un débutant va plus vite quand il peut s'exercer sans rien abîmer et quand ses erreurs servent à apprendre.** FORT. E:R01, E:R02, E:R28, U145, U146, U060, A101.
3. **Un contenu d'exemple aide à démarrer s'il est choisi, clairement marqué et retiré sans effort.** MOYEN. C-104, D65, J110, U005 ; contre lui, D62, D63, D64 et J103.
4. **Une personne réelle reste indispensable : un référent, un appel, une séance ensemble.** FORT (l'essai porte sur un centre d'appels). Q-137, M:M17, E38, E44, J130,
   J150, G117, U166, RI034, RI040.
5. **Les accès, les comptes et les droits doivent être prêts avant la première heure.** MOYEN. J128, J137, G115, M:M79, RI050, RI058, L033.
6. **L'absence de guide est reprochée quand on est laissé seul avec un outil nouveau.** MOYEN. L001, L002, L003, B:P058, B:P059, RI008, RI019, RI029, RI031.
7. **On veut pouvoir dire « plus tard », puis retrouver l'aide et la relancer soi-même.** MOYEN. E:E12, L060, J011, J054, J055, A050, U054, N:N91, G110.
8. **L'aide sert surtout là où le geste se fait, au moment où il se fait.** MOYEN (une étude pour, une étude ancienne sans gain). U048, U054, U151, D98 ; contre lui,
   E:R11.
9. **Revenir plusieurs fois sur un geste, à intervalles espacés, l'ancre mieux qu'une seule longue séance.** FORT. E:R06, E:R31, E:R33, Q-133, Q-139.
10. **L'avancement appartient à la personne : il se garde, reprend où elle en était et n'est pas coché par un collègue.** MOYEN. A045, A046, H71, N:N92, N:N93, N:N94,
    N:N22.
11. **Une liste prête, ou un aide-mémoire, aide pour les tâches longues ou à plusieurs étapes.** FORT (l'étude date de 1967). E:R44, U092, U093, B:P102, B:P107, L258,
    RI201, RI204 ; contre elle, D42 et J145.
12. **L'aide doit être dans la langue de celui qui lit, entièrement et correctement traduite.** FORT. P:N05, P:P001, P:P002, P:P003, B:P128, U133, RI215, RI221, RI226,
    RI240.

### 2.2 Facilité

1. **La facilité est le premier motif d'éloge, et la confusion l'un des premiers motifs de mauvaise note.** FORT (comptage de mots dans des avis). L, mesures C2 et C3 ;
   P:C06 ; R, tableau de mesures ; RI271, RI276, RI285. Sur les applications de terrain, 10 % des avis qui disent « facile » sont à une ou deux étoiles, contre 30 % en
   général (R) ; sur les applications du Maghreb, 18 % pour « facile » et 73 % pour « compliqué » (P:C06).
2. **Une connexion qui échoue ou se répète gâche tout le reste.** FORT (toutes les connexions, pas seulement la première). L, mesure C1 (906 avis, 71 % à une ou deux
   étoiles) ; P:C04, P:C05 ; R, tableau de mesures (76 %) ; L034, L040, L044, RI055, RI060, RI062, RI079, RI081, RI083, I134.
3. **Trop de choses montrées d'un coup submergent : mieux vaut commencer avec peu et ouvrir ensuite.** FORT. E:R47, A007, A008, A062, C-024, C-027, B:P062, L119, L120, L129, P:P065, RI324.
4. **Chaque tâche courante doit avoir un chemin évident et peu de touchers.** MOYEN. B:P055, B:P056, B:P066, A040, I044, L308, P:P066, RI319, RI367, RI372, RI377.
5. **Peu de champs à remplir sur le terrain, et seulement ceux qui servent.** MOYEN. C-069, C-070, C-071, C-072, RI193.
6. **Les boutons et les lettres doivent être grands, surtout au téléphone, en mouvement ou avec des gants.** FORT. T033, T034, T036, T038, T040, T041, B:P063, B:P064,
   B:P065, P:P068, RI445, RI448, RI466.
7. **Des mots simples et des phrases courtes sont mieux compris et mieux retenus.** FORT. E:R28, T153, T154, T155, U121, RI234, RI331.
8. **Une étape doit être courte et ne porter qu'une seule idée.** MOYEN. J024, J117, T123, U012, E:R28.
9. **Des écrans d'explication lus avant d'ouvrir l'outil n'améliorent pas la réussite.** FAIBLE (une étude, 70 personnes, applications simples). D86, D87, D88, T121.
10. **Une bulle au survol ne doit jamais porter une information vitale, et les bulles se placent mal au téléphone.** MOYEN. U019, U021, U022, H75, H76, H77, N:N14, N:N15.
11. **Le texte avec image se parcourt vite et se lit sans son ; la vidéo courte est un complément apprécié.** MOYEN. U016, U024, U025, U031, A063, I080, RI007, RI014 ; en
    faveur de la vidéo, U156.
12. **On doit retrouver sur le téléphone ce qu'on a appris sur l'ordinateur, dans une présentation faite pour lui.** MOYEN. C-144, C-146, L144, L146, I020, I128, RI321,
    RI365.
13. **Une application lente ou qui se fige est vécue comme difficile, même si l'écran est bien fait.** MOYEN. I036, P:P096, P:P097, RI137, RI144, RI188.
14. **Un écran encore vide doit dire quoi faire en premier.** MOYEN. U001, U002, D97, J101, RI026.

### 2.3 Beauté

1. **Un écran est jugé en un clin d'œil, et un écran chargé plaît moins.** FORT. T005, T006, T009, T010, T011.
2. **Ce qui est beau paraît plus facile, sans l'être forcément.** FORT. T014, D104, D105, F:B136 ; contre lui, T013 (la facilité y fait la beauté, et non l'inverse).
3. **« Beau » veut dire net, simple, moderne et professionnel.** MOYEN. L176, L177, L179, L181, L183, B:P142, F:B123, C-077, P:P057, RI415, RI424, RI426, RI427.
4. **L'écran vieillot, criard ou en désordre est rejeté avec des mots très durs.** MOYEN. L200, L201, B:P136, I030, RI436, RI437, RI460, RI463.
5. **La beauté ne rachète pas une application qui ne marche pas.** MOYEN. D106, T144, T160, F:B029, F:B145, RI418, RI432, RI465.
6. **La rapidité et la fluidité font partie de ce que les gens trouvent beau et soigné.** MOYEN. F:B022, F:B023, F:B024, F:B028, L177, RI426.
7. **La couleur plaît quand elle dit l'état d'une chose d'un seul regard.** MOYEN. L189, L190, L191, L192, C-080, I046, I047.
8. **Le texte doit être assez grand et bien contrasté.** MOYEN. T025, T028, T029, F:B090, F:B092, B:P064, I050, RI438, RI439, RI445, RI450.
9. **L'écran clair se lit mieux, mais une minorité demande vivement un mode sombre, surtout la nuit.** FORT. T043, T044, T046, T050, F:B115, F:B116, F:B118, L219, L220,
   P:C10, RI453, RI456 ; L, mesure C8.
10. **Une animation doit être courte, utile, et pouvoir être coupée.** MOYEN. T057, T058, T059, T060, T062, T068, T070, F:B030, F:B032, F:B037, L233, L234, N:N84.
11. **Une petite célébration rare fait plaisir ; répétée, elle agace.** MOYEN. F:B026, F:B027, F:B040, F:B042, F:B045, T139, T140, T142, T145, N:N36.
12. **Un ton simple, qui inspire confiance, compte plus qu'un ton amical ; l'humour est risqué.** FAIBLE (un cabinet, 50 répondants). T148, T149, T151.
13. **Une image doit montrer quelque chose d'utile : les images décoratives sont ignorées.** FAIBLE (un seul cabinet). T134, T135, T137.
14. **Les vides reposent l'œil, mais trop de vide gêne ceux qui travaillent toute la journée dans l'écran.** MOYEN. T020, T161, T162, T163, A065.

## 3. Ce que les gens détestent

1. **Une visite guidée imposée, qui prend l'écran et ne se laisse pas quitter.** MOYEN (surtout un public technique). C-103, C-113, C-120, J008, J090, A102, A103, L048,
   L050, L051, N:N102.
2. **Une fenêtre qui revient alors qu'on l'a déjà fermée.** MOYEN. A048, A078, D32, H70, L054, L055, N:N89, N:N95, N:N103, RI265, RI266.
3. **Une interruption au milieu du travail.** MOYEN. U069, U070, L284, L286, B:P132, J189, RI189, RI256, RI264.
4. **Une refonte sans prévenir, qui déplace tout ce que l'on savait faire.** MOYEN. RI243, RI244, RI246, RI253, RI257, RI259, RI262, B:P057, B:P068, B:P069, A036, A042,
   C-101, L171, U109.
5. **Une aide périmée, qui ne correspond plus à l'écran.** MOYEN. A063, B:P119, U113, G083, G084, RI045, RI046, RI048.
6. **Refaire ce que l'on sait déjà, ou suivre une formation étrangère à son poste.** MOYEN. D33, Q-054, Q-055, J145, J146.
7. **Cliquer pour cocher, sans rien apprendre d'utile à son travail.** MOYEN. Q-070, Q-043, Q-047, G060, J136, J155, J156, H69.
8. **Le ton enfantin, les mascottes et les récompenses sur une tâche obligatoire.** MOYEN. J158, F:B055, F:B056, F:B057, F:B075, L241, L243, L244, T139 ; pour certains au
   contraire, J172 et F:B013.
9. **Perdre sa saisie ou ses photos, ou lire « hors ligne » alors que le réseau est là.** MOYEN. B:P086, B:P087, B:P088, K066, RI138, RI140, RI141, RI142, RI150, RI154.
10. **Se sentir surveillé par l'application que l'employeur impose.** MOYEN. K052, L275, L276, L280, I043, B:P133.

## 4. Par rôle, et pour la suite

### 4.1 Propre au commercial

1. **Voir la prochaine action et ce qui est en retard est la fonction qui change son travail.** MOYEN. C-057, C-058, C-059, C-060, C-063, L192.
2. **Voir ses affaires avancer par étapes, en couleurs, dit tout de suite où agir.** MOYEN. C-080, C-077, C-062, L192.
3. **Écouter les vrais bons appels des collègues fait progresser plus vite.** MOYEN (avis de clients d'outils d'écoute d'appels). Q-001, Q-005, Q-006, Q-011, Q-026.
4. **S'entraîner à voix haute à présenter l'offre est utile.** FAIBLE. Q-033, Q-035.
5. **Un mentor obligatoire a augmenté le revenu quotidien de 17 % pendant les deux premiers mois.** FAIBLE (un seul essai, dans un centre d'appels, lu en résumé). Q-137.
   Laissé au volontariat, le mentor n'apporte presque rien à ceux qui le choisissent, et ceux qui le refusent sont nettement moins productifs (M:M11).
6. **La formation seule ne suffit pas : connaître le métier et savoir ce qu'on attend de soi comptent.** FORT (deux synthèses d'études, lues en résumé). Q-128, Q-129,
   Q-141.
7. **Le devis est le cœur du métier : l'outil doit le rendre simple et le document doit être beau.** MOYEN. B:P060, Q-094, Q-095, RI422, RI434, RI458 ; K115 rappelle que
   certains peinent au début.
8. **Un client solaire se méfie des chiffres flous, de la peur et du vendeur qui connaît mal le sujet.** FAIBLE (un seul fil de discussion). K113, K114. Le parcours doit
   donc faire apprendre des chiffres justes.
9. **Compter en mois, pas en jours, avant qu'un vendeur soit autonome.** FAIBLE (opinions, aucune dans le solaire). Q-109, Q-111, Q-113, Q-115.
10. **Les classements publics divisent.** MOYEN. Pour : J163. Contre : J162. Une étude trouve que le jeu profite surtout aux vendeurs déjà très expérimentés, donc peu aux
    débutants (Q-145).

### 4.2 Propre au technicien de terrain

1. **Ce qui sert sur le chantier doit rester lisible sans réseau, et rien de saisi ne doit se perdre.** MOYEN. B:P085, B:P090, B:P095, B:P096, I041, I077, I079, K010,
   K011, L266, L268, RI101, RI103, RI111, RI141. Le sujet est crié mais rare : 0,7 % des avis des applications de terrain (R, tableau de mesures), 114 avis (L, mesure
   C7), 6 avis sur 14 190 au Maghreb (P:C09).
2. **La photo prise vite et rangée au bon endroit est la fonction la plus aimée.** MOYEN. K064, K065, B:P104, B:P112, F:B127, RI157, RI159, RI160. Chaque toucher de trop
   s'y paie : B:P108, RI185, RI189.
3. **Une liste d'étapes qui prévient d'un oubli rassure ; la remplir après la journée est une corvée.** MOYEN. B:P102, B:P107, RI195, RI207 ; contre elle, K028, K029,
   RI193.
4. **Au métier, on montre, on fait faire, on observe sur le chantier, puis on valide à deux.** FAIBLE (une consultante en plomberie). K074, K075, K076, K077. Un patron
   parle de quelques mois (K081) et un autre juge le terrain seul lent et moins efficace (K091).
5. **Les personnes peu à l'aise avec le numérique ont besoin d'une aide humaine et explorent peu d'elles-mêmes.** MOYEN (études hors du Maroc). P:N13, P:N15, P:N17,
   RI008, RI040, RI157.
6. **Le technicien sent tout de suite quand l'écran a été pensé pour le bureau et non pour lui.** MOYEN. B:P067, B:P076, B:P077, RI372.
7. **Gants et plein soleil sont de vraies gênes, mais très peu documentées.** FAIBLE. B:P065, T040, RI451, RI466.
8. **Les premiers mois sont les plus dangereux : la sécurité a sa place dans les premiers gestes.** FORT pour le risque. M:M63, M:M65, M:M67, M:M68, M:M69. Aucune étude
   lue ne montre qu'une application d'accueil réduit les accidents ; il ne faut pas le promettre.

### 4.3 Côté dirigeant qui accueille

1. **Écrire le contenu prend beaucoup de temps : il faut le livrer déjà fait.** MOYEN. G001, G002, G003, G014.
2. **Donner un parcours par rôle, avec des exceptions possibles à la main.** MOYEN. G020, G027, G030, G032, RI015.
3. **Voir d'un coup d'œil où en est chacun, avec un chiffre juste.** MOYEN. G042, G045, I065 ; G049 et G050 décrivent des pourcentages trompeurs.
4. **Pouvoir attester qu'une personne sait faire le geste en vrai, après l'avoir vue faire.** FAIBLE comme demande (un avis et une consultante : G051, K077). Les études
   du registre V mettent surtout en garde : une case cochée ne prouve pas que la chose est faite (V048, V050, V052), avoir observé change le verdict dans 44 % des
   cas (V019), et des référents valident par indulgence ou par manque de temps (V006, V008, V010).
5. **Un ajout au parcours ne doit pas annuler ce qui est acquis.** MOYEN. G073, G074, G079, N:N22, N:N23.
6. **Prévenir seulement les personnes concernées quand un contenu change.** FAIBLE. G075, A053.
7. **Des rappels utiles, jamais en rafale.** MOYEN. Pour : G064. Contre : G069, J190. L, mesure C4 : 47 % des avis qui parlent de notifications sont à une ou deux
   étoiles.
8. **Laisser l'employé expérimenté passer ce qu'il sait.** MOYEN. G058, Q-054, D33, G111 ; G112 rappelle qu'il a aussi des habitudes à désapprendre.
9. **Rester présent après les premiers jours : le soutien des collègues et des chefs baisse pendant les 90 premiers.** FORT. M:M17, M:M18, E44, G114.
10. **Aucune promesse sur les départs.** L'essai contrôlé lu trouve 14 % de départs sans le programme et 12 % avec, au bout de trois ans (M:M39, enseignants). La baisse
    de 18,2 % à 11,9 % d'un hôpital est sans groupe témoin (M:M30), et celle des petites fermes n'est pas statistiquement sûre (M:M33). Un essai en centre d'appels indien
    trouve plus de maintien à six mois (M:M12) : il porte sur la façon d'accueillir la personne, pas sur une application.

### 4.4 Faire évoluer le parcours avec le produit

Les lignes du registre H tirées de GitHub n'ont été relues qu'à travers un outil qui résume (section 1). Celles du registre N viennent du code source, lu directement par leur auteur, mais personne ne les a contre-vérifiées.

1. **La panne à craindre est la visite qui pointe un élément disparu.** Elle est rapportée plusieurs fois (H27, H29, H31, H37, G084) ; sa fréquence n'est pas mesurée.
   MOYEN.
2. **Chaque fonction déclare son propre morceau de parcours, sous forme de données et non de code.** MOYEN (pratique de développeurs). H59, H61, N:N30, N:N41, N:N55.
3. **Le parcours d'une personne se calcule à partir de ses droits.** MOYEN (même réserve). H54, H58, N:N19, N:N21.
4. **Une étape est faite quand le serveur constate le vrai travail, pas quand on clique.** MOYEN (pratique de développeurs, aucun effet mesuré sur les employés). H64,
   H65, H68, N:N02, N:N13, N:N41, N:N58 ; le mauvais exemple est H69. Une étape qui consiste seulement à regarder doit être annoncée comme telle (N:N04, N:N64).
5. **Distinguer « fait », « passé » et « déjà fait autrement ».** MOYEN. N:N03, N:N07, N:N08, N:N59.
6. **Un repère stable dans l'écran, et un test qui refuse la mise en ligne quand il disparaît.** MOYEN. H28, H30, H32, H47, N:N48, N:N49. Un test qui ne vérifie rien ne
   protège pas (H43, N:N20).
7. **Si l'élément manque malgré tout, la visite saute l'étape et le signale.** MOYEN. H51, D84 pour sauter ; H31 et N:N16 montrent le défaut inverse, l'étape perdue en
   silence.
8. **Un guide vieillit et demande un entretien.** MOYEN. G081, G082, G083, G086, U113. Moins un guide décrit l'écran en détail, moins il vieillit : c'est ma déduction,
   aucune preuve ne la mesure.
9. **Au lancement, ne pas remettre les anciens employés à zéro.** FAIBLE (deux produits). N:N33, N:N68.
10. **Annoncer une refonte vaut mieux que la laisser découvrir.** MOYEN. L070, U110, RI257. Les preuves parlent de refontes, pas de chaque petite nouveauté.

**Bibliothèques de visite guidée**, telles que V2 les a relues le 26/12/2026 :

| Bibliothèque | Version relue | Licence | Usage possible dans l'ERP | Ids |
|---|---|---|---|---|
| shepherd.js, react-shepherd | 16.0.0 et 8.0.0 (11/11/2026) | AGPL-3.0 ou commerciale | Non sans licence payante | H90, H91, H99 |
| intro.js | 8.8.0 (22/12/2026) | AGPL-3.0 ou commerciale | Non sans licence payante | H92 |
| driver.js | 1.14.0 (13/11/2026) | MIT, aucune dépendance | Oui | H94, N:N105, N:N108 |
| react-joyride | 3.2.0 (09/07/2026) | MIT, React 16.8 à 19 | Oui | H95, N:N106, N:N109 |
| @reactour/tour | 3.8.0 (07/05/2025) | MIT, React 16 à 19 | Oui, mais rien de publié depuis | H98, N:N107 |

En simplifiant, la licence AGPL oblige à ouvrir le code d'un service mis en ligne (ma lecture, à faire confirmer avant tout usage). Le plus simple reste de ne pas en
dépendre : aller à l'écran et faire ressortir l'élément pendant trois secondes, comme PostHog (N:N62, N:N63). Et sur téléphone, Frappe coupe ses propres visites parce
qu'elles y sont pénibles (N:N14, N:N15).

## 5. Corrections imposées par les contre-vérifications

Aucune des preuves retirées ici ne porte un constat des sections 2 à 4. Sous chaque titre, un identifiant sans préfixe appartient au registre nommé.

**Registre A.** Les visites « détestées par-dessus tout » : dire « une plainte fréquente et vive sur les forums lus ».
- Motif 1 : ce sont des utilisateurs de bureau et des marchands, pas des techniciens.
- Motif 5 (s'exercer sur des données d'essai) : A060 et A043 n'en parlent pas, seul A101 le fait.
- Motif 14 (hors réseau) : il repose sur A108, le texte d'un éditeur. S'appuyer sur B, I et R.

**Registre B.**
- Motif 1 : un éloge de l'outil n'est pas une attente. Dire « certains sont à l'aise après une courte démonstration ».
- Motif 4 : dire « trop de fonctions submerge », pas « les techniciens réclament un filtre par rôle ».
- Motif 8 (« un mini-guide à chaque nouveauté ») : dire « une refonte sans guidage est rejetée ».
- P154 mesure la mauvaise note d'une refonte, pas l'absence d'accueil. V1 recompte 218 avis, une moyenne de 1,44 et 170 avis à une étoile, aux États-Unis et au Canada
  seulement.
- Motif 14 (« plutôt qu'un cours ») : P022, P037 et P043 ne comparent rien.
- Motif 16 : P124 parle de refaire une séance de formation, pas de rejouer un guide.
- P018 vient d'une chargée de ressources humaines, pas d'un technicien.

**Registre C.**
- Motif 1 (« sans cours ») : C-004 et C-137 supposent une courte formation, et C-137 ne concerne que Pipedrive.
- Motifs 3 et 11 (afficher selon le rôle ; « LE geste à enseigner en premier ») : ce sont des déductions. Le dire.
- Motif 10 : C-054 et C-055 montrent de la pratique avec des vidéos en appui, pas de la pratique seule.
- Motif 19 : C-051 est une liste destinée à un client. La retirer.
- C-090 est un éloge à l'intérieur d'un avis à une étoile. C-132 cite Gartner sans dire combien de personnes.
- C-160 : V1 recompte 89 et 19 sur 1 181 avis, au lieu de 97 et 19 sur 1 386.

**Registre D.**
- Motif 3 (« courte ») : D21 est un blog d'éditeur lu par résumé automatique. D107 vient aussi d'un éditeur d'outils d'accueil : 72 % des visites de trois étapes finies
  et 16 % à partir de sept. D117 ne lui est pas comparable.
- Motif 4 (« la première étape décide ») : dire « une étape obscure casse le parcours, où qu'elle soit » (D14, un jeu).
- Motif 13 (technicien seul, hors réseau) : D77 ne parle ni de téléphone isolé ni de réseau.
- Motif 16 : une seule étude, 70 personnes, applications iPhone simples. Ne pas l'étendre à tout un ERP.
- D15 est incompréhensible. D16 porte sur 3 à 5 joueurs. D22 est la publicité d'un vendeur. D23 est un résumé de blog.
- D119 n'est pas une longueur conseillée. D123 date de 2019. D124 compte des listes, pas des accueils.

**Registre E.** M02 mesure ceux qui passent la visite, pas ceux qui la détestent. Les deux parcours du motif 8 (débutant et confirmé) sont une déduction. E:R38 concerne
de jeunes infirmières, avec une certitude basse.

**Registre F.** B054 parle de demandes de notation. B088 parle d'un tutoriel de jeu. B120 ne vient pas du terrain. Le motif 6 est une proposition du registre, pas un
constat.

**Registre G.**
- Motif 1 (« le patron ne veut ni écrire ni configurer ») : ces avis viennent d'utilisateurs et de responsables du personnel de sociétés plus grandes. Dire « écrire le
  contenu prend du temps ».
- La validation par le responsable tient à un seul avis (G051). G107 est un seul fondateur.
- G127 est un comptage trop bruité : le retirer. G128 ne montre qu'un mot-clé.

**Registre H.**
- « LA panne type » : dire « une panne signalée plusieurs fois, dont la fréquence n'est pas mesurée ».
- Les bulles « cassent » sur téléphone : dire « peuvent casser ».
- H40 : les 2 589 échecs viennent d'un seul identifiant en deux séances. Leçon : s'arrêter après le premier échec.
- H22 et H23 : les dates et « non géré » sont inexacts. H24 vient d'une modification écrite par un outil automatique.
- H80 est un texte de lancement commercial. H96 n'est pas une citation mot pour mot. H03 est un résumé d'outil.
- Motif 13 : React 19 est maintenant pris en charge par react-joyride et par reactour.

**Registre I.**
- Les motifs 2, 5, 7 à 12 et 21 s'appuient sur des lignes que personne n'a pu ouvrir. Ils ne tiennent que par leurs autres preuves ; « de 6 % vers 100 % » n'est pas
  vérifié et ne doit pas être répété.
- Motif 21 : dire « WhatsApp est un canal familier, un avis le trouve plus commode » (I072), rien de plus. Le suivi par le responsable tient à I065.
- I153 : l'auteur est faux. I155 : la phrase est coupée et critique un ancien fournisseur.

**Registre J.** Motif 14 : J199 (un client jamais rappelé) et J200 (la mise en service d'un client) ne parlent pas d'un nouvel employé. Le motif tient sans eux.

**Registre K.**
- Motif 1 : K036 est une astuce de saisie, ni un guide ni une fonction changée.
- Motif 19 : K056 et K072 parlent de suivi d'activité, pas d'accueil.
- K039 parle du logiciel et non du métier. K060 parle d'inspections. K109 vient d'un support informatique.
- K088 dit de reconnaître les progrès, pas de féliciter à chaque étape. K089 décrit un stage de douze semaines, pas un accueil court.

**Registre L.**
- Motif 9 et mesure C1 (« le premier accès, risque n° 1 ») : dire « la connexion, à tout moment, est le sujet le plus mal noté parmi les mots comptés ». Retirer L036, un
  conducteur qui s'est trompé d'application.
- Motif 5 (« devoir montrer un tutoriel trahit une mauvaise interface ») : seul L057 le dit. L310 parle de lenteur.
- Motif 23 (petites célébrations) : L230 et L231 sont des félicitations entre collègues et des anniversaires.
- L112 dit l'inverse de la leçon tirée. L113 montre qu'un responsable explique, pas qu'on réussit seul.
- L150, L202 et L203 ne parlent pas de confiance. L248, L249 et L250 n'ont pas de rapport avec leur leçon.
- La mesure C3 va « avec » de mauvaises notes ; elle ne prouve pas la cause.

## 6. Contradictions et points ouverts

### Là où les preuves se contredisent

- **La visite guidée est détestée, et le guide absent est reproché.** C-103 et J090 contre L001, B:P058 et RI029. Un praticien affirme que ses chiffres montraient un
  bénéfice (J075), sans les donner. Lecture prudente : c'est l'imposition qui est rejetée, pas l'aide.
- **Ne rien imposer, ou rendre le mentor obligatoire ?** Un guide se propose ; un référent humain se désigne. L'essai du mentor obligatoire (Q-137) ne justifie pas
  d'imposer un guide à l'écran.
- **Les données d'exemple** aident (D65, J110) ou agacent (D62, J103). La différence : les avoir demandées ou non, et devoir ou non les effacer soi-même.
- **La liste de contrôle** plaît (C-104, J148, L258) et lasse (D42, J145, J146), surtout quand elle contient des étapes inutiles au poste ou impossibles pour la personne.
- **La barre d'avancement.** Donner deux étapes déjà acquises pousse à finir (T083, T084). Mais une synthèse de 32 essais sur des questionnaires ne trouve pas d'effet
  général (T088, T089), et une barre qui traîne fait abandonner (T090, T091). Le gain de 12 % annoncé par D111 vient d'un éditeur d'outils d'accueil.
- **La vidéo** forme mieux que le papier dans une étude (U156), mais elle se parcourt mal (U024), se regarde souvent sans son (U031) et soutient mal la pratique (U159).
- **L'aide intégrée** : sept fois plus de tâches inconnues réussies dans une étude (U151), aucun gain de productivité dans une autre (E:R11). Les tutoriels n'ont servi
  que dans le plus complexe de trois jeux (E:R19).
- **La beauté** : T014 et D105 la font paraître plus facile, T013 (88 personnes) non.
- **Le hors réseau** : vital pour ceux qui en parlent, rare en nombre d'avis (section 4.2).
- **Une refonte** : la plupart la rejettent (RI253, P:P084), un avis en est content (P:P085).
- **La langue.** Des bilingues comprennent mieux un texte en arabe (P:N05) mais trouvent plus vite un rayon dans une interface en anglais (P:N06). Lire et chercher ne
  demandent peut-être pas la même langue.

### Ce qu'aucune preuve ne couvre

- **Un installateur solaire marocain.** Le registre P apporte enfin des voix du Maroc et du Maghreb (14 190 avis lus), mais presque toutes sur des banques, des taxis et
  des services publics, très peu sur un outil de travail (I036 en est une). Le registre R n'a trouvé que 8 avis dans la boutique marocaine et aucun installateur du pays.
- **La langue de l'équipe.** Dans la boutique marocaine, le français domine les avis (1 311 sur 3 269, 553 contenant de l'arabe, P:C02). Il faut demander à l'équipe si le
  français suffit : la recherche ne peut pas répondre à sa place.
- **Le délai jusqu'à la première vente solaire.** Aucun chiffre. Les opinions lues, hors solaire, vont de 60 jours (Q-115) à six mois (Q-111, Q-113).
- **« Tu » ou « vous ».** Aucune preuve. C'est une décision de maison.
- **L'effet d'un guide dans l'application** sur les départs, les ventes ou les accidents. Aucun essai contrôlé lu.
- **Des chiffres solides sur l'accueil des employés** : ils sont lus en résumé, dans d'autres métiers et d'autres pays.
- **Une entreprise d'une dizaine de personnes.** Les avis de dirigeants viennent surtout de sociétés plus grandes.
- **Une fiche d'exemple dans un logiciel commercial** : l'idée est cohérente avec les études d'entraînement (E:R01, U145), mais aucun essai lu ne l'a testée telle quelle.
- **L'effet de la validation par un référent** : aucune étude lue ne compare « avec » et « sans » (registre V, contre-preuves). La demande elle-même tient à un avis et à
  une consultante (G051, K077).
- **Le filtre par rôle** : une seule étude le mesure, dans un ERP, et le résumé lu ne dit pas sur combien de personnes (E:R47).
- **Qui écrit les avis.** Le registre R ne connaît le métier que de 95 auteurs sur 466.
- **Des documentations officielles non lues** (Salesforce, HubSpot, Connecteam, Jobber, ServiceTitan) : accès refusé.

## 7. Verdict sur les 10 règles de conception.md

| Règle | Verdict | Pourquoi, en une ligne |
|---|---|---|
| 1. Jamais imposé, jamais bloquant, rejouable | **À NUANCER** | Bien portée (C-103, L048, J011, J055, RI264), mais surtout par un public technique ; et l'humain, lui, gagne à être désigné d'office (Q-137, M:M11). |
| 2. Faire une vraie tâche plutôt que regarder | **TENUE** | Études et voix concordent (E23, E:R27, E:R48, E:R01, D57) ; D86 à D88 ne valent que pour des applications simples. |
| 3. Court : 3 ou 4 étapes, paliers de 3 à 5 gestes | **À NUANCER** | La brièveté tient (E:R28, J117, U012) ; les chiffres 72-74 % et 16 % viennent d'un éditeur (D107) et rien ne prouve « 3 à 5 ». |
| 4. Seulement ce que le rôle voit | **À NUANCER** | La surcharge est bien prouvée (A008, A062, B:P062, RI324) ; l'effet d'un filtre par rôle n'a qu'une étude (E:R47). |
| 5. « Fait » est un fait constaté, avancement par personne | **À NUANCER** | Bonne pratique de développeurs (H64, H68, N:N02, N:N92), sans effet mesuré sur les employés ; prévoir les étapes « à regarder » (N:N04). |
| 6. Le premier accès d'abord | **À NUANCER** | La règle tient (L033, L034, RI055, RI060, J137) ; le « 71 % » compte toutes les connexions, et L036 est à retirer. |
| 7. Contenu prêt, oui ou non, exceptions, rien d'annulé | **À NUANCER** | « Rien d'annulé » et « contenu prêt » tiennent (G073, G074, G001, G032) ; le refus de configurer est une déduction. |
| 8. Chaque nouveauté porte son petit guide | **À NUANCER** | Prouvé pour une refonte (B:P057, RI253, RI257, L070), pas pour chaque nouveauté ; la panne H27 est réelle, sa fréquence inconnue. |
| 9. Terrain : hors réseau, gros boutons, montrer puis faire, WhatsApp, un nom | **À NUANCER** | Réseau, saisie gardée, boutons et humain tiennent (RI111, RI141, T036, T041, RI040) ; WhatsApp est **à peine porté** : un avis (I072) et 20 enseignants marocains, dont une partie s'y noie (P:N22, P:N23). |
| 10. Beau : épuré, rapide, lisible, sobre | **TENUE** | L176, T010, T043, T058, J158, T142 ; à corriger : une fenêtre peut prendre 200 à 300 ms (T059), et la couleur est utile pour dire l'état (L190, I046). |

Aucune règle n'est entièrement contredite. Aucune n'est non portée ; la partie « WhatsApp » de la règle 9 est la plus faible.

**Sur les décisions déjà prises** : la fiche d'exemple d'abord est cohérente avec les études d'entraînement, à condition qu'elle soit marquée et qu'elle disparaisse sans
effort (D62, J103). Le texte avec image d'abord se défend (U016, U025, U031), en gardant la porte ouverte à la vidéo courte. Remplacer les cinq accueils actuels par un
seul répond aux plaintes de répétition (D32, A048). La validation par le référent est un choix raisonnable, et non un résultat de recherche : elle
vaut surtout si le référent a vu faire le geste (V019, V048), si « pas encore » est une réponse normale (V006, V008) et si le nouveau connaît le nom de son référent (V096).
