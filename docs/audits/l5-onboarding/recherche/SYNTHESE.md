# Synthèse de la recherche « Prise en main »

Écrite le 26/12/2026, complétée le même jour, à partir des registres `R1/` (12), `R2/` (7) et `R3/` (3), des contre-vérifications `verif/V1`, `verif/V2` et `verif/V3`, et de
`conception.md`.
Quand une contre-vérification contredit un registre, c'est elle qui l'emporte.

**Comment lire les identifiants.** Un identifiant sans préfixe porte déjà la lettre de son registre (A062, C-103, Q-137, RI040). Quand deux registres utilisent le même
identifiant, la lettre du registre est mise devant : `B:P057`, `P:P057`, `P:N05`, `N:N22`, `E:R27`, `F:B022`, `M:M10`, `X:C7`. « L, mesure C1 » et « R, tableau de mesures »
renvoient aux comptages faits par ces registres sur leurs propres avis, qui ne sont pas des lignes de preuve.

**Force d'un constat.** FORT : plusieurs sources indépendantes, dont au moins une mesure ou une étude. MOYEN : plusieurs voix concordantes, sans mesure. FAIBLE : une
seule source, un éditeur qui parle de lui, ou un résumé. FORT ne veut pas dire « prouvé chez un installateur solaire marocain » : aucune preuve ne vient de là.

## 1. Ce que valent ces preuves

### Le recompte

Une ligne de tableau de la section « Preuves » compte pour une preuve. Commande, à lancer à la racine du dépôt :

```bash
for f in docs/audits/l5-onboarding/recherche/R[123]/*.md; do awk -v f="$f" '/^## /{p=/^## Preuves/}
  p && /^\|/ && !/^\| *id *\|/ && !/^\|[-: |]+\|$/ && !/^\| *\*\*/{n++} END{print n, f}' "$f"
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

| Tour 3 | Lignes |
|---|---|
| S, données d'exemple | 125 |
| V, validation par le référent | 118 |
| X, quand le logiciel change (203 extraits et 14 comptages faits par script) | 217 |

**Tour 1 : 1 839. Tour 2 : 1 298. Tour 3 : 460. Total : 3 597 lignes.**

La commande a reçu une condition de plus que dans la première version : sans elle, elle compte aussi 9 lignes de sous-titre du registre S et donne 3 606. Les autres registres
n'ont aucune ligne de ce genre, leurs nombres n'ont donc pas bougé.

Un quatrième registre du tour 3, les voix francophones de terrain (`R3/W-avis-terrain-francophones.md`), était absent au moment de l'écriture. Il n'est ni compté ni utilisé.

On peut donc dire « environ trois mille cinq cents extraits », avec trois réserves :
- **Des doublons.** 116 textes reviennent dans plusieurs lignes (mêmes 60 premiers caractères), soit 143 lignes en trop. Il reste environ 3 450 lignes distinctes. M et E,
  U et E, Q et M, J et D, V et M citent souvent les mêmes textes.
- **Des sources peu variées.** 1 367 lignes viennent de l'App Store, 618 du forum technique Hacker News, 453 de Capterra, 250 de GitHub et 182 du cabinet NN/g. Une
  plainte répétée dans un même fil n'est pas une nouvelle preuve.
- **Un public décalé.** Hacker News rassemble des techniciens de l'informatique anglophones, souvent hostiles aux visites guidées. Les avis d'applications
  sur-représentent les gens fâchés ou ravis. Beaucoup de lignes GitHub des registres S et X sont des cahiers des charges de développeurs, parfois écrits par un outil
  automatique : elles disent une intention, pas un résultat.

### Les taux mesurés par les contre-vérifications

| | Tirées | Exact | Proche | Introuvable | Faux | Page illisible |
|---|---|---|---|---|---|---|
| V1 (registres A à G) | 179 | 168 | 11 | 0 | 0 | 0 |
| V2 (registres H à L) | 256 | 236 | 2 | 0 | 0 | 18 |
| V3 (registres M à U, tout le tour 2) | 227 | 217 | 8 | 0 | 1 | 1 |
| Ensemble | 662 | 621 | 21 | 0 | 1 | 19 |

- Aucune citation inventée n'a été trouvée sur les 643 lignes réellement relues. La seule ligne fausse est M69 : les chiffres existent, mais ils ne parlent pas des nouveaux
  salariés (section 5).
- V3, en taux : 95,6 % exact, 3,5 % proche, 0,4 % faux, 0,4 % illisible.
- **Le défaut est dans l'usage des citations, pas dans leur texte.** V1 relève un problème de fond sur 6 lignes de 179 (3,4 %), V2 un usage fautif sur au moins 13 lignes
  de 238 (5,5 %). **V3 en trouve davantage : une erreur de fond sur 21 lignes de 227 (9,3 %), et 37 lignes (16,3 %) si l'on ajoute les réserves légères.** Le tour 2 est donc le
  moins sûr des deux tours vérifiés. C'est ce que corrige la section 5.

### Ce qui n'a pas été relu

- **Tout le tour 3** (S, V et X : 460 lignes). Personne ne l'a contre-vérifié : il ne vaut que le contrôle de ses propres auteurs. Les parties 4.5, 4.6, 4.7 et une bonne part de la
  section 8 reposent dessus.
- **Les lignes jamais tirées** : 1 404 au tour 1 et 1 071 au tour 2, et presque partout la colonne qui tire une leçon de la citation. Vu le taux de V3, il reste sûrement des
  leçons trop fortes parmi elles.
- **Les 18 lignes microsoft.com du registre I que V2 n'a pas pu ouvrir**, ainsi que les 19 autres lignes de ce site, que personne n'a relues. Aucune n'est utilisée ici,
  et aucune ne doit être citée ailleurs.
- **Les traductions de l'arabe et de la darija** du registre P : aucun locuteur natif ne les a vérifiées, et V3 non plus.
- **Les études.** Au moins 110 lignes de M, E, Q et U ne reposent que sur le résumé de l'article. C'est aussi le cas de toutes les études des registres S, V et X.

### Ce qu'un petit modèle est seul à avoir confirmé

Certaines pages n'ont été lues qu'à travers un outil qui résume. V1 en compte 14 (A080, A087, A088, A092, A104, D12 à D16, D18, D21 à D23). V2 en annonce 116, soit les
lignes GitHub du registre H et les 40 avis Trustpilot du registre I (I119 à I158) ; mon recompte de son tableau donne 118. Les constats qui n'ont que cela sont signalés.

## 2. Ce que les gens veulent

### 2.1 Fonctions

1. **On apprend mieux en faisant une vraie tâche, avec une consigne courte, qu'en lisant ou en regardant d'abord.** FORT (petits échantillons, surtout du traitement de
   texte). E23, E:E03, D57, E:R03, E:R27, E:R30, E:R48.
2. **Un débutant va plus vite quand il peut s'exercer sans rien abîmer et quand ses erreurs servent à apprendre.** FORT. E:R01, E:R02, E:R28, U145, U146, U060, A101.
3. **Un contenu d'exemple aide à démarrer s'il est choisi, clairement marqué et retiré sans effort.** MOYEN. C-104, D65, J110, U005 ; contre lui, D62, D63, D64 et J103. Le
   détail est en 4.5.
4. **Une personne réelle reste indispensable : un référent, un appel, une séance ensemble.** FORT (l'essai porte sur un centre d'appels). Q-137, M:M17, E38, E44, J130,
   J150, G117, U166, RI034, RI040.
5. **Les accès, les comptes et les droits doivent être prêts avant la première heure.** MOYEN. J128, J137, G115, RI050, RI058, L033.
6. **L'absence de guide est reprochée quand on est laissé seul avec un outil nouveau.** MOYEN. L001, L002, L003, B:P058, B:P059, RI008, RI019, RI029, RI031.
7. **On veut pouvoir dire « plus tard », puis retrouver l'aide et la relancer soi-même.** MOYEN. E:E12, L060, J011, J054, J055, A050, U054, N:N91, G110.
8. **L'aide sert surtout là où le geste se fait, au moment où il se fait.** MOYEN (une étude pour, une étude ancienne sans gain). U048, U054, U151, D98 ; contre lui,
   E:R11.
9. **Revenir plusieurs fois sur un geste, à intervalles espacés, l'ancre mieux qu'une seule longue séance.** FORT. E:R06, E:R31, E:R33, Q-133.
10. **L'avancement appartient à la personne : il se garde, reprend où elle en était et n'est pas coché par un collègue.** MOYEN. A045, A046, H71, N:N92, N:N93, N:N94,
    N:N22.
11. **Une liste prête, ou un aide-mémoire, aide pour les tâches longues ou à plusieurs étapes.** FORT (l'étude date de 1967). E:R44, U092, U093, B:P102, B:P107, L258,
    RI201, RI204 ; contre elle, D42 et J145.
12. **L'aide doit être dans la langue de celui qui lit, entièrement et correctement traduite.** FORT (la mesure porte sur 72 bilingues arabe-anglais : P:N05). P:P001,
    P:P002, P:P003, B:P128, RI215, RI221, RI226, RI240. Au Maghreb, on réclame selon les cas l'arabe, le français ou l'anglais (P:P001 demande l'anglais).

### 2.2 Facilité

1. **La facilité est le premier motif d'éloge, et la confusion l'un des premiers motifs de mauvaise note.** FORT (comptage de mots dans des avis). L, mesures C2 et C3 ;
   P:C06 ; R, tableau de mesures ; RI271, RI276, RI285. Sur les applications de terrain, 10 % des avis qui disent « facile » sont à une ou deux étoiles, contre 30 % en
   général (R ; V3 précise qu'environ 71 des 875 avis comptés disent en fait « pas facile »). Sur les applications du Maghreb, c'est 16 à 18 % pour « facile » et 73 à 75 % pour
   « compliqué », selon le comptage du registre ou celui de V3 (P:C06).
2. **Une connexion qui échoue ou se répète gâche tout le reste.** FORT (toutes les connexions, pas seulement la première). L, mesure C1 (906 avis, 71 % à une ou deux
   étoiles) ; R, tableau de mesures (76 %) ; P:C05 (81 %, activation, SMS et comptes WhatsApp bloqués compris) ; L034, L040, L044, RI055, RI060, RI062, RI079, RI081, RI083,
   I134. **Ce n'est pas le premier motif de colère au Maghreb** : l'accès pèse 6,5 % des avis négatifs, les pannes 13,4 % et les mises à jour 10,4 % (recompte de V3).
3. **Trop de choses montrées d'un coup submergent : mieux vaut commencer avec peu et ouvrir ensuite.** FORT. E:R47, A007, A008, A062, C-024, C-027, B:P062, L119, L120, L129, P:P065, RI324.
4. **Chaque tâche courante doit avoir un chemin évident et peu de touchers.** MOYEN. B:P055, B:P056, B:P066, A040, I044, L308, P:P066, RI319, RI367, RI372, RI377.
5. **Peu de champs à remplir sur le terrain, et seulement ceux qui servent.** MOYEN. C-069, C-070, C-071, C-072, RI193.
6. **Les boutons et les lettres doivent être grands, surtout au téléphone, en mouvement ou avec des gants.** FORT. T033, T034, T036, T038, T040, T041, B:P063, B:P064,
   B:P065, P:P068, RI445, RI448, RI466.
7. **Des mots simples et des phrases courtes sont mieux compris et mieux retenus.** FORT. E:R28, T153, T154, T155, U121, RI234, RI331.
8. **Une étape doit être courte et ne porter qu'une seule idée.** MOYEN. J024, J117, T123, U012, E:R28.
9. **Des écrans d'explication lus avant d'ouvrir l'outil n'améliorent pas la réussite.** FAIBLE (une étude, 70 personnes, applications simples). D86, D87, D88, T121.
10. **Une bulle au survol ne doit jamais porter une information vitale, et les bulles peuvent mal se placer au téléphone.** MOYEN. U019, U021, U022, H75, H76, H77. Un seul
    produit, Frappe, va jusqu'à couper ses visites sur téléphone (N:N14, N:N15).
11. **Le texte avec image se parcourt vite et se lit sans son ; la vidéo est un complément apprécié.** MOYEN. U016, U024, U025, U031, A063, I080, RI007, RI014 ; en faveur de
    la vidéo, U156. Qu'elle doive être courte ne tient, dans les avis de terrain, qu'à RI009.
12. **On doit retrouver sur le téléphone ce qu'on a appris sur l'ordinateur, dans une présentation faite pour lui.** MOYEN. C-144, C-146, L144, L146, I020, I128, RI321. Un
    formulaire qu'on ne peut pas finir dans l'application oblige à retourner au bureau (RI365).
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
10. **Une animation doit être courte (100 à 500 ms selon un cabinet, T057), utile, et pouvoir être coupée.** MOYEN. T057, T058, T059, T060, T062, T068, T070, F:B030, F:B032, F:B037, L233, L234, N:N84.
11. **Une petite célébration rare fait plaisir ; répétée, elle agace.** MOYEN. F:B026, F:B027, F:B040, F:B042, F:B045, T139, T140, T142, T145, N:N36.
    « Une seule fois » ne vient que d'un commentaire (T142).
12. **Un ton simple, qui inspire confiance, compte plus qu'un ton amical ; l'humour est risqué.** FAIBLE (un cabinet, 50 répondants). T148, T149, T151.
13. **Une image doit montrer quelque chose d'utile : les images décoratives sont ignorées.** FAIBLE (un seul cabinet). T134, T135.
14. **Les vides reposent l'œil, mais trop de vide gêne ceux qui travaillent toute la journée dans l'écran.** MOYEN. T020, T161, T162, T163, A065.

## 3. Ce que les gens détestent

1. **Une visite guidée imposée, qui prend l'écran et ne se laisse pas quitter.** MOYEN (surtout un public technique). C-103, C-113, C-120, J008, J090, A102, A103, L048,
   L050, L051, N:N102.
2. **Une fenêtre qui revient alors qu'on l'a déjà fermée.** MOYEN. A048, A078, D32, H70, L054, L055, N:N89, N:N95, N:N103, RI265, RI266.
3. **Une interruption au milieu du travail.** MOYEN. U069, U070, L284, L286, B:P132, J189, RI189, RI256, RI264.
4. **Une refonte sans prévenir, qui déplace tout ce que l'on savait faire.** MOYEN. RI243, RI244, RI246, RI253, RI257, RI259, RI262, B:P057, B:P068, B:P069, A036, A042,
   C-101, L171, U109. Le détail est en 4.7.
5. **Une aide périmée, qui ne correspond plus à l'écran.** MOYEN. A063, B:P119, U113, G083, G084, RI045, RI046, RI048.
6. **Refaire ce que l'on sait déjà, ou suivre une formation étrangère à son poste.** MOYEN. D33, Q-054, Q-055, J145, J146.
7. **Cliquer pour cocher, sans rien apprendre d'utile à son travail.** MOYEN. Q-070, Q-043, Q-047, G060, J136, J155, J156, H69.
8. **Le ton enfantin, les mascottes et les récompenses sur une tâche obligatoire.** MOYEN. J158, F:B055, F:B056, F:B057, F:B075, L241, L243, L244 ; pour les confettis, une seule voix les dit
   infantiles (T139). Pour certains au contraire, J172 et F:B013.
9. **Perdre sa saisie ou ses photos, ou lire « hors ligne » alors que le réseau est là.** MOYEN. B:P086, B:P087, B:P088, K066, RI138, RI140, RI141, RI142, RI150, RI154.
10. **Se sentir surveillé par l'application que l'employeur impose.** MOYEN. K052, L275, L276, L280, I043, B:P133.

## 4. Par rôle, et pour la suite

### 4.1 Propre au commercial

1. **Voir la prochaine action et ce qui est en retard est la fonction qui change son travail.** MOYEN. C-057, C-058, C-059, C-060, C-063, L192.
2. **Voir ses affaires avancer par étapes, en couleurs, dit tout de suite où agir.** MOYEN. C-080, C-077, C-062, L192.
3. **Écouter les vrais bons appels des collègues fait progresser plus vite.** FAIBLE (tous ces avis portent sur un seul produit, Gong). Q-001, Q-005, Q-006, Q-011, Q-026.
4. **S'entraîner à voix haute à présenter l'offre est utile.** FAIBLE. Q-033, Q-035.
5. **Un mentor obligatoire a augmenté le revenu quotidien de 17 % pendant les deux premiers mois.** FAIBLE (un seul essai, dans un centre d'appels, lu en résumé). Q-137.
   Laissé au volontariat, le mentor n'apporte presque rien à ceux qui le choisissent, et ceux qui le refusent sont nettement moins productifs (M:M11).
6. **La formation seule ne suffit pas : connaître le métier et savoir ce qu'on attend de soi comptent.** FORT (deux synthèses d'études, lues en résumé). Q-128, Q-129.
7. **Le devis est le cœur du métier : l'outil doit le rendre simple et le document doit être beau.** MOYEN. B:P060, Q-094, Q-095, RI422, RI434, RI458 ; K115 rappelle que
   certains peinent au début.
8. **Un client solaire se méfie des chiffres flous, de la peur et du vendeur qui connaît mal le sujet.** FAIBLE (un seul fil de discussion). K113, K114. Le parcours doit
   donc faire apprendre des chiffres justes.
9. **Compter en mois, pas en jours, avant qu'un vendeur soit autonome.** FAIBLE (opinions, aucune dans le solaire). Q-109, Q-111, Q-113, Q-115. Voix contraire :
   une règle qui exige une vente dans les trois premiers mois (Q-116).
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
8. **Les premiers mois sont les plus dangereux : la sécurité a sa place dans les premiers gestes.** FORT pour le risque (études lues en résumé). Premier mois : M:M63 ; moins de
   six mois : M:M65 ; ancienneté courte : M:M67 ; une synthèse trouve ce risque dans quatre études sur six (M:M68). Aucune étude lue ne montre qu'une application d'accueil
   réduit les accidents ; il ne faut pas le promettre.

### 4.3 Côté dirigeant qui accueille

1. **Écrire le contenu prend beaucoup de temps : il faut le livrer déjà fait.** MOYEN. G001, G002, G003, G014.
2. **Donner un parcours par rôle, avec des exceptions possibles à la main.** MOYEN. G020, G027, G030, G032, RI015.
3. **Voir d'un coup d'œil où en est chacun, avec un chiffre juste.** MOYEN. G042, G045, I065 ; G049 et G050 décrivent des pourcentages trompeurs.
4. **Pouvoir attester qu'une personne sait faire le geste en vrai, après l'avoir vue faire.** FAIBLE comme demande : un avis et une consultante (G051, K077). Q-046 est le même
   avis que G051, pas une seconde voix. Ce qui rend cette validation honnête est en 4.6.
5. **Un ajout au parcours ne doit pas annuler ce qui est acquis.** MOYEN. G073, G074, G079, N:N22, N:N23.
6. **Prévenir seulement les personnes concernées quand un contenu change.** FAIBLE. G075, A053.
7. **Des rappels utiles, jamais en rafale.** MOYEN. Pour : G064. Contre : G069, J190. L, mesure C4 : 47 % des avis qui parlent de notifications sont à une ou deux
   étoiles.
8. **Laisser l'employé expérimenté passer ce qu'il sait.** MOYEN. G058, Q-054, D33, G111 ; G112 rappelle qu'il a aussi des habitudes à désapprendre.
9. **Être très présent dès les premiers jours, puis ne pas lâcher.** MOYEN. Le soutien des collègues et des chefs baisse pendant les 90 premiers jours (M:M17), et la même étude
   dit que le soutien du début compte plus que ses variations ensuite (M:M18). E44 et G114 sont deux voix de responsables.
10. **Aucune promesse sur les départs.** L'essai contrôlé lu trouve 14 % de départs sans le programme et 12 % avec, au bout de trois ans (M:M39, enseignants). La baisse
    de 18,2 % à 11,9 % d'un hôpital est sans groupe témoin (M:M30), et celle des petites fermes n'est pas statistiquement sûre (M:M33). Un essai en centre d'appels indien
    trouve plus de maintien à six mois (M:M12) : il porte sur la façon d'accueillir la personne, pas sur une application.

### 4.4 Faire évoluer le parcours avec le produit

Les lignes du registre H tirées de GitHub n'ont été relues qu'à travers un outil qui résume (section 1). Celles du registre N viennent du code source ; V3 en a tiré 20 et les a
toutes trouvées exactes.

1. **La panne à craindre est la visite qui pointe un élément disparu.** Elle est rapportée plusieurs fois (H27, H29, H31, H37, G084) ; sa fréquence n'est pas mesurée.
   MOYEN.
2. **Chaque fonction déclare son propre morceau de parcours, sous forme de données et non de code.** MOYEN (pratique de développeurs). H59, H61, N:N30, N:N41, N:N55.
3. **Le parcours d'une personne se calcule à partir de ses droits.** MOYEN (même réserve). H54, H58, N:N19, N:N21.
4. **Une étape est faite quand le serveur constate le vrai travail, pas quand on clique.** MOYEN (pratique de développeurs, aucun effet mesuré sur les employés). H64,
   H65, H68, N:N02, N:N13, N:N41, N:N58 ; le mauvais exemple est H69. Une étape qui consiste seulement à regarder doit être annoncée comme telle (N:N04, N:N64).
5. **Distinguer « fait », « passé » et « déjà fait autrement ».** MOYEN. N:N03, N:N07, N:N08, N:N59.
6. **Un repère stable dans l'écran, et un test qui refuse la mise en ligne quand il disparaît.** MOYEN. H28, H30, H32, H47, N:N48, N:N49, X142, X165. Un test qui ne vérifie
   rien ne protège pas (H43, N:N20).
7. **Si l'élément manque malgré tout, la visite saute l'étape et le signale.** MOYEN. H51, D84, X154, X164 pour sauter ; H31 et N:N16 montrent le défaut inverse, l'étape perdue en
   silence.
8. **Un guide vieillit et demande un entretien.** MOYEN. G081, G082, G083, G086, U113. Moins un guide décrit l'écran en détail, moins il vieillit : c'est ma déduction,
   aucune preuve ne la mesure.
9. **Au lancement, ne pas remettre les anciens employés à zéro.** FAIBLE (deux produits). N:N33, N:N68.
10. **Annoncer une refonte vaut mieux que la laisser découvrir.** MOYEN. L070, U110, RI257. La manière de l'annoncer est en 4.7.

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

### 4.5 Fiche d'exemple : ce qui la fait réussir ou échouer

Registre S, non contre-vérifié. Ses preuves sont surtout des forums anglophones et des demandes de développeurs sur GitHub ; aucune n'est en français ni ne vient d'un
technicien. Ses fils Hacker News de 2019 sont en partie ceux déjà cités par D, F et J : ce n'est pas une confirmation indépendante.

1. **Elle sert si elle parle du métier et si on peut la manipuler.** MOYEN. S004, S005, S011.
2. **On la propose, on ne la met pas d'office.** MOYEN. S021, S030 ; ce qui agace, c'est de devoir effacer un exemple qu'on n'a pas demandé (S029).
3. **Elle ne compte dans aucun chiffre, parce qu'elle porte un marqueur dans la base.** MOYEN (surtout des cahiers des charges). S043, S044, S045. Les endroits qu'on oublie sont
   les exports (S034), les limites d'abonnement (S046, S047) et le suivi publicitaire (S035, S039).
4. **Elle ne peut rien envoyer, et c'est le code qui l'empêche, pas la prudence de chacun.** MOYEN. S046, S092, S094, S104, S105, S106. Elle ne contient aucune coordonnée réelle
   (S091, S108).
5. **Elle s'enlève en un geste, et cela marche.** MOYEN. S023, S061 ; l'échec est bien raconté chez ERPNext (S049, S050, S051, S059).
6. **La retirer n'efface qu'elle.** MOYEN. S062, S070 ; un effacement par le nom, ou trop large, peut toucher du vrai (S063, S068, S069).
7. **Rien de réel ne s'y accroche.** MOYEN (un seul produit, ERPNext, sur plusieurs années). S052, S053, S054, S055.
8. **Elle ne prend ni vrai numéro ni écriture comptable.** FAIBLE. S056, S067.
9. **Son nom même dit que c'est un exemple, et une pastille le répète.** MOYEN. S041, S074, S077, S078, S079. Le texte doit rester présentable : un jour, un client le voit
   (S090, S098, S109).
10. **Mieux vaut une fiche marquée qu'un mode « test » pour tout le logiciel, qu'on oublie d'éteindre.** FAIBLE. S101, S102 ; une société d'exemple se choisit aussi par erreur (S071).
11. **Dire que l'on a le droit de se tromper améliore l'apprentissage.** FORT (études lues en résumé). S115 (24 études, 2 183 personnes, d = 0,44), S116, S117.

**Contre elle.** Pour certains, seules leurs propres données comptent (S025, S027), ou un message qui dit quoi faire suffit (S026). Une interface bridée pour débutants a déjà fait
moins bien que l'interface normale (S114), et explorer guidé ou librement a donné le même résultat (S121). Aucune étude lue ne teste une fiche d'exemple dans un logiciel commercial.

### 4.6 Validation par le référent : ce qui la rend honnête

Registre V, non contre-vérifié. Presque toutes ses études sont lues en résumé et viennent de l'hôpital ; les autres lignes sont des commentaires isolés.

1. **Signer n'est pas avoir fait.** FORT (hôpital). Un audit observe 3,5 % de conformité là où les dossiers en disent 100 % (V048) ; ailleurs, 46,8 % réellement fait (V050) et 20,7 %
   de « oui » non faits (V052).
2. **Regarder faire change le verdict.** MOYEN (une étude, 16 stagiaires). Le jugement diffère dans 44 % des cas entre l'observation directe et le souvenir (V019, V018). Or beaucoup
   n'ont jamais été observés (V043, V044).
3. **Un référent dit « oui » par gentillesse, par peur ou par manque de temps.** FORT (hôpital). V005, V006, V007, V008, V009, V010, V011 ; le temps : V072, V074.
4. **« Pas encore » doit être une réponse normale, qui ne laisse pas de tache.** MOYEN. V037 (la crainte d'une trace définitive empêche de se servir de l'évaluation), V008.
5. **Deux réponses valent mieux que trois.** FAIBLE (une étude, 23 soignants filmés). V031. Allonger la grille n'améliore pas le jugement (V029), nommer les fautes qui
   disqualifient aide davantage (V032, 18 vidéos).
6. **On valide vite après le geste.** MOYEN (une étude). La qualité du retour baisse à partir de 14 jours (V020, V021, V022).
7. **Celui qui valide met son nom et peut devoir s'expliquer.** FAIBLE. V026 (expérience avec 247 étudiants), V017.
8. **L'avis de la personne sur elle-même ne suffit pas.** FORT (synthèses lues en résumé). V089, V090, V091, V092.
9. **Ne pas viser « 100 % validés ».** FAIBLE. V055 : l'objectif pousse à signer sans regarder ; V033 montre des grilles remplies partout de la même note.
10. **Le référent est nommé, connu du nouveau, disponible et choisi pour cela.** MOYEN. V094, V095, V096, V101 ; bien le choisir compte (V081, V099).

**Contre elle.** Aucune étude lue ne compare « avec » et « sans » validation. La formation change les gestes, sans preuve sûre sur les accidents (V070, V071) : ne pas le promettre. Une
habilitation de sécurité a une date de fin et se suit à part (V110, V113).

### 4.7 Quand une fonction change

Registre X, non contre-vérifié. Ses avis viennent surtout de boutiques anglophones. Il compte 63,4 % de mauvaises notes parmi les avis qui parlent de changement, contre 40,7 % en
général (X:C2), mais son auteur n'a trouvé que 12 vrais changements sur 30 avis relus à la main (X:C14) : ces comptages sont des indices, pas des mesures.

1. **La première plainte est le geste quotidien déplacé ou allongé.** MOYEN. X3, X4, X14, X15, X45, X52, X:C7.
2. **Changer sans prévenir est vécu comme une brutalité, surtout en période chargée.** MOYEN. X17, X64, X66, X67, X103 ; la période : X42, X70 ; devant un client : X9.
3. **Une fonction retirée ou introuvable fait abandonner : il faut dire sur place où elle est partie.** FORT pour la plainte (X24, X27, X:C5 et une enquête auprès de 297
   utilisateurs, X172). Dire où elle est partie est une déduction du registre, à partir de gens qui cherchent (X8, X19).
4. **Réapprendre sans cesse use, même ceux qui aiment l'outil.** MOYEN. X53, X56, X57, X58, X171.
5. **La fenêtre « Nouveautés » agace, et peut bloquer l'application.** MOYEN. X93, X158, X193 ; elle revient (X160, X161) ou ne se ferme plus (X60, X61, X62, X63).
6. **La forme acceptée est discrète, à la demande, au moment où l'on se sert de la fonction.** MOYEN (un cabinet et des praticiens, aucune comparaison mesurée). X107, X108, X195,
   X196, X199, X200.
7. **Il faut quand même un signe, car un changement passe facilement inaperçu.** FAIBLE. X84, X201, X202. Les notes de version sont peu lues (X116, X119 ; contre, X120).
8. **C'est le responsable qui réapprend à l'équipe : il doit savoir avant elle.** MOYEN. X11, X113, X115. « Avant elle » est une déduction.
9. **Les personnes peu à l'aise souffrent davantage.** MOYEN. X97, X112, X170, X180.
10. **Un guide se casse sans bruit quand l'écran change.** MOYEN. X143, X144, X145, X147 (dépôts de développeurs, dont un audit fait par un outil automatique). Mesure voisine : 19 %
    des repères d'écran cassés entre deux versions, dans des tests automatiques et non des guides (X175). Une réparation devinée peut viser le mauvais bouton (X176).
11. **S'il manque un élément, l'étape saute et la page reste debout.** MOYEN. X153, X154, X155, X164.
12. **L'aide vieillit moins quand elle est rangée avec le code de la fonction.** MOYEN. X121, X129, X173 ; contre, X124. Une capture d'écran périmée fait perdre confiance (X132, X138),
    mais une consigne fausse encore plus (X133, X135).

**Contre-preuve.** Une refonte utile et simple est parfois saluée (X85, X86, X88, X91), et une plainte ne suffit pas pour renoncer (X188).

## 5. Corrections imposées par les contre-vérifications

Aucune preuve que cette section dit de retirer ne porte un constat des sections 2 à 4. Quand seul le sens d'une preuve est corrigé, elle peut y rester, avec le bon sens. Sous
chaque titre, un identifiant sans préfixe appartient au registre nommé. Les registres A à L ont été corrigés par V1 et V2, les registres M à U par V3.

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

**Registre M.**
- **M69 est faux : le retirer.** Les 12 % et 16 % portent sur les 59 159 personnes interrogées, pas sur les salariés en première année. Dire à la place ce que montrent M63, M65 et
  M68. **V065 (tour 3) refait la même erreur sur la même étude : ne pas l'utiliser non plus.**
- « Risque au premier mois » : seul M63 parle du premier mois ; M65 parle de moins de six mois.
- M79 parle de documentation absente et d'un poste de développeur à installer, pas des accès : le retirer de ce sujet.
- M10 à M12 : dire « dans un centre d'appels ». M41 : l'aide mesurée est un assistant à intelligence artificielle, au service client.
- M28 (d = 0,87) : dire « la formation sur le poste clarifie le rôle », sans l'attribuer au référent ; avec un tuteur attitré, l'effet lu est bien plus petit (d = 0,13, V3).
- M29 porte sur un cours en ligne **et** un tuteur, pas sur un cours seul. M44 : ses auteurs disent que l'effet peut être surestimé.
- Motif 4 : M17 et M18 sont une seule étude ; dire « le début compte le plus ».
- Motif 19 (« ne pas comparer aux meilleurs ») : M46 montre justement aux nouveaux le parcours des meilleurs. Ne pas en tirer cette règle.
- Motif 6 (« mieux que lire ») : aucune des études citées ne compare avec la lecture. Motif 17 (« petite entreprise ») : M55 est une université. Motif 18 : M70 et M75 ne testent
  pas un accueil.

**Registre N.**
- « Aucune bulle sur téléphone » : dire « Frappe coupe ses visites sur petit écran » (N14, N15).
- « Plus tard » définitif : N66 n'est qu'un texte de bouton. N104 est un souvenir sans date.

**Registre P.**
- « La connexion, premier motif de colère » est faux : dire « un motif fréquent, derrière les pannes et les mises à jour » (section 2.2). C04 n'a pas pu être refait : le retirer.
- Motif 3 : aucun des avis cités ne dit avoir abandonné (P051, P073, P074, P075, P076, P115). Dire « ils se plaignent ».
- Motif 15 et C07 (« une aide, pas un tutoriel ») : P078 demande justement un tutoriel. Dire « certains réclament un tutoriel ».
- Motif 11 : « WhatsApp, réflexe d'entraide » vient de 20 enseignants et de médecins ; aucun installateur.
- Motif 18 (former et associer rend content de l'ERP) : ne tient que sur N18.
- Motif 22 : P026 pose une question, P015 parle de libellés illisibles : rien sur la traduction mot à mot. P068 s'adresse « au DG » d'une banque ; ce n'est pas un directeur qui parle.
- C01 : 32 applications et non 33. C02, C06 et C08 : dire « environ ».

**Registre Q.**
- Q-141 (108 vendeurs de voitures au Japon) parle du savoir-faire de vente, pas des procédures de la maison : le retirer.
- Q-139 est un chiffre rapporté de seconde main : le retirer. Q-097 dit moins que sa leçon.
- Motif 7 (ne pas juger trop tôt) : Q-110 défend le licenciement et Q-116 fixe trois mois. Dire « les avis divergent ».
- Motif 16 : seul Q-098 parle d'un tableau d'avancement ; Q-080, Q-100 et Q-101 n'en parlent pas.
- Motif 1 : un seul produit, Gong. Motif 6 : Q-046 est un seul avis, le même que G051. Q-033 ne dit pas « avant le premier client ».

**Registre R.**
- Motif 10 (« pas de modèle, donc bloqué ») : quatre avis parlent de modèles (RI194, RI201, RI204, RI207), aucun ne se dit bloqué. Dire « les modèles prêts sont appréciés ».
- Motif 11 (vidéos « courtes ») : seul RI009 le dit ; RI003, RI016, RI021, RI022 et RI023 sont hors sujet.
- Motif 22 : RI440 à RI444 parlent des lettres dans des rapports PDF, pas de l'écran.
- RI066 est un propriétaire refusé par une application d'installateurs. RI052 parle d'un employé qui part. Les leçons de RI089, RI191 et RI203 vont plus loin que leur texte.
- « Le hors réseau est vital » : jugement de l'auteur. Dire « 52 avis, soit 0,7 % ».

**Registre T.**
- « De vrais visages » : un seul utilisateur (T136) et un éditeur (T116). Ne pas en faire une règle. T137 est un seul exemple de page : le retirer.
- Confettis : une seule voix les dit infantiles (T139), une seule dit « une fois » (T142). Dire « des goûts partagés, rester sobre ».
- Animations : dire « 100 à 500 ms » (T057), pas « 100 à 300 ».
- « Beau veut dire net et contrasté » : T019 et T158 sont des conseils, pas des constats. T017 et T018 décrivent. Le texte gris (T105) est une critique d'un courriel.

**Registre U.**
- U133 est un résumé écrit par Capterra, pas la voix d'un utilisateur : le retirer.
- U043 et U044 : 70 personnes, applications simples. U147 et U148 : du traitement de texte, en 1984.
- Motif 15 (« chaque aide est déclarée et vérifiée ») : c'est une proposition du registre, pas un constat.

## 6. Contradictions et points ouverts

### Là où les preuves se contredisent

- **La visite guidée est détestée, et le guide absent est reproché.** C-103 et J090 contre L001, B:P058 et RI029. Un praticien affirme que ses chiffres montraient un
  bénéfice (J075), sans les donner. Lecture prudente : c'est l'imposition qui est rejetée, pas l'aide.
- **Ne rien imposer, ou rendre le mentor obligatoire ?** Un guide se propose ; un référent humain se désigne. L'essai du mentor obligatoire (Q-137) ne justifie pas
  d'imposer un guide à l'écran.
- **Les données d'exemple** aident (D65, J110, S011) ou agacent (D62, J103, S027). La différence : les avoir demandées ou non, et devoir ou non les effacer soi-même.
- **La liste de contrôle** plaît (C-104, J148, L258) et lasse (D42, J145, J146), surtout quand elle contient des étapes inutiles au poste ou impossibles pour la personne.
- **Le référent.** La formation sur le poste clarifie fortement le rôle (M:M28), mais très peu quand on y ajoute un tuteur attitré, dans la même synthèse (d = 0,13, relu par V3). Le
  mentor obligatoire, lui, a servi dans un centre d'appels (Q-137). Avoir un référent ne suffit donc pas : il faut qu'il fasse quelque chose.
- **La barre d'avancement.** Donner deux étapes déjà acquises pousse à finir (T083, T084). Mais une synthèse de 32 essais sur des questionnaires ne trouve pas d'effet à une barre
  honnête (T088, T089). Une barre qui avance vite puis lentement retient davantage, et l'inverse fait abandonner (T090, T091) ; mais elle ne
  montre pas le vrai avancement, et ces essais portent sur des questionnaires. Le gain de
  12 % annoncé par D111 vient d'un éditeur d'outils d'accueil.
- **La vidéo** forme mieux que le papier dans une étude (U156), mais elle se parcourt mal (U024), se regarde souvent sans son (U031) et soutient mal la pratique (U159).
- **L'aide intégrée** : sept fois plus de tâches inconnues réussies dans une étude (U151), aucun gain de productivité dans une autre (E:R11). Les tutoriels n'ont servi
  que dans le plus complexe de trois jeux (E:R19).
- **La beauté** : T014 et D105 la font paraître plus facile, T013 (88 personnes) non.
- **Le hors réseau** : vital pour ceux qui en parlent, rare en nombre d'avis (section 4.2).
- **Une refonte** : la plupart la rejettent (RI253, P:P084), quelques-uns en sont contents (P:P085, X85, X88).
- **La nouveauté** : ne rien imposer (X93, X193), mais un changement discret passe inaperçu (X84, X201).
- **La langue.** Des bilingues comprennent mieux un texte en arabe (P:N05) mais trouvent plus vite un rayon dans une interface en anglais (P:N06). Lire et chercher ne
  demandent peut-être pas la même langue.

### Ce qu'aucune preuve ne couvre

- **Un installateur solaire marocain.** Le registre P apporte enfin des voix du Maroc et du Maghreb (14 190 avis lus), mais presque toutes sur des banques, des taxis et
  des services publics, très peu sur un outil de travail (I036 en est une). Le registre R n'a trouvé que 8 avis dans la boutique marocaine et aucun installateur du pays.
- **La langue de l'équipe.** Dans la boutique marocaine, le français domine les avis (environ 1 300 sur 3 269, et environ 560 contiennent de l'arabe, P:C02). Il faut demander à l'équipe si le
  français suffit : la recherche ne peut pas répondre à sa place.
- **Le délai jusqu'à la première vente solaire.** Aucun chiffre. Les opinions lues, hors solaire, vont de 60 jours (Q-115) à six mois (Q-111, Q-113).
- **« Tu » ou « vous ».** Aucune preuve. C'est une décision de maison.
- **L'effet d'un guide dans l'application** sur les départs, les ventes ou les accidents. Aucun essai contrôlé lu.
- **Des chiffres solides sur l'accueil des employés** : ils sont lus en résumé, dans d'autres métiers et d'autres pays.
- **Une entreprise d'une dizaine de personnes.** Les avis de dirigeants viennent surtout de sociétés plus grandes.
- **Une fiche d'exemple dans un logiciel commercial** : l'idée est cohérente avec les études d'entraînement (E:R01, U145, S115), mais aucun essai lu ne l'a testée telle quelle.
- **L'effet de la validation par un référent** : aucune étude lue ne compare « avec » et « sans » (registre V). La demande elle-même tient à un avis et à une consultante (G051, K077).
- **La meilleure façon d'annoncer une nouveauté** : aucune mesure ne compare une pastille, une fenêtre et un message (registre X).
- **Des voix francophones de terrain en nombre** : le registre W, prévu pour cela, n'existait pas encore.
- **Le filtre par rôle** : une seule étude le mesure, dans un ERP, et le résumé lu ne dit pas sur combien de personnes (E:R47).
- **Qui écrit les avis.** Le registre R ne connaît le métier que de 95 auteurs sur 466.
- **Des documentations officielles non lues** (Salesforce, HubSpot, Connecteam, Jobber, ServiceTitan) : accès refusé.

## 7. Verdict sur les 10 règles de conception.md

| Règle | Verdict | Pourquoi, en une ligne |
|---|---|---|
| 1. Jamais imposé, jamais bloquant, rejouable | **À NUANCER** | Bien portée (C-103, L048, J011, J055, RI264), et par des utilisateurs ordinaires pour la fenêtre de nouveautés (X60, X63) ; mais l'humain, lui, gagne à être désigné d'office (Q-137, M:M11). |
| 2. Faire une vraie tâche plutôt que regarder | **TENUE** | Études et voix concordent (E23, E:R27, E:R48, E:R01, D57) ; D86 à D88 ne valent que pour des applications simples. Réserve : s'exercer guidé ou libre a donné le même résultat (S121). |
| 3. Court : 3 ou 4 étapes, paliers de 3 à 5 gestes | **À NUANCER** | La brièveté tient (E:R28, J117, U012) ; les chiffres 72-74 % et 16 % viennent d'un éditeur (D107) et rien ne prouve « 3 à 5 ». |
| 4. Seulement ce que le rôle voit | **À NUANCER** | La surcharge est bien prouvée (A008, A062, B:P062, RI324) ; l'effet d'un filtre par rôle n'a qu'une étude (E:R47). |
| 5. « Fait » est un fait constaté, avancement par personne | **À NUANCER** | Bonne pratique de développeurs (H64, H68, N:N02, N:N92), sans effet mesuré sur les employés ; prévoir les étapes « à regarder » (N:N04). |
| 6. Le premier accès d'abord | **À NUANCER** | La règle tient (L033, L034, RI055, RI060, J137) ; le « 71 % » compte toutes les connexions, L036 est à retirer, et au Maghreb les pannes pèsent deux fois plus que l'accès (V3). |
| 7. Contenu prêt, oui ou non, exceptions, rien d'annulé | **À NUANCER** | « Rien d'annulé » et « contenu prêt » tiennent (G073, G074, G001, G032) ; le refus de configurer est une déduction. |
| 8. Chaque nouveauté porte son petit guide | **À NUANCER** | Le besoin d'être prévenu et la forme discrète sont mieux portés (B:P057, RI253, X17, X107, X200), mais rien ne prouve qu'un guide par nouveauté aide ; la panne est réelle (H27, X144), chiffrée seulement pour des tests automatiques (X175). |
| 9. Terrain : hors réseau, gros boutons, montrer puis faire, WhatsApp, un nom | **À NUANCER** | Réseau, saisie gardée, boutons et humain tiennent (RI111, RI141, T036, T041, RI040) ; WhatsApp est **à peine porté** : un avis (I072) et 20 enseignants marocains, dont une partie s'y noie (P:N22, P:N23). |
| 10. Beau : épuré, rapide, lisible, sobre | **TENUE** | L176, T010, T043, T058, J158 ; à corriger : une animation peut aller de 100 à 500 ms (T057), une fenêtre de 200 à 300 ms (T059), et la couleur est utile pour dire l'état (L190, I046). |

Aucune règle n'est entièrement contredite, et ni V3 ni le tour 3 ne font changer un verdict : ils changent les raisons des règles 1, 2, 6, 8 et 10. La partie « WhatsApp » de la
règle 9 reste la plus faible.

**Sur les décisions déjà prises.** La fiche d'exemple d'abord est cohérente avec les études d'entraînement (S115), à condition d'être proposée, marquée, muette vers l'extérieur et
facile à retirer (D62, J103, S029, S046, S061). Le texte avec image d'abord se défend (U016, U025, U031), en gardant la porte ouverte à la vidéo ; le risque est la capture
périmée (X132, X133). Remplacer les cinq accueils actuels par un seul répond aux plaintes de répétition (D32, A048). La validation par le référent est un choix raisonnable, et
non un résultat de recherche : elle vaut surtout si le référent a vu faire le geste (V019, V048), si « pas encore » est une réponse normale (V008, V037) et si le nouveau connaît
le nom de son référent (V096).

## 8. Ce que cela impose à la construction

Une ligne = une exigence qu'on peut vérifier. « K » renvoie aux critères de `../contrat-de-sortie.md`. « AUCUN K » veut dire que le contrat ne le demande pas encore. Les lignes S, V et
X viennent du tour 3, non contre-vérifié. L'exigence est notre traduction de la preuve, pas la preuve elle-même.

| N° | Exigence | Ids | K |
|---|---|---|---|
| 1 | Depuis la fiche d'exemple, aucun envoi ne part (WhatsApp, courriel, SMS, relance) : le serveur refuse, même si l'écran se trompe. | S046, S094, S104, S106 | AUCUN K (K7 ne parle que de chiffres, de cadences et d'audiences) |
| 2 | L'exemple porte un marqueur en base et sort par construction des tableaux, rapports, exports et audiences. | S034, S035, S043, S044, S045 | K7 |
| 3 | L'exemple ne consomme aucun vrai numéro et ne crée aucune écriture comptable. | S056, S067 | K7 pour le numéro de devis ; AUCUN K pour les autres numéros et la comptabilité |
| 4 | L'exemple se retire en un geste, et l'effacement ne touche que lui, par marqueur et par société, jamais par nom. | S023, S061, S062, S063, S069 | AUCUN K |
| 5 | Rien de réel ne peut être rattaché à l'exemple ni créé à partir de lui. | S052, S053, S054 | AUCUN K |
| 6 | Le mot « Exemple » est dans le nom et sur une pastille, partout où la fiche s'affiche ; aucune coordonnée réelle dedans. | S041, S078, S079, S091, S108 | AUCUN K |
| 7 | L'exemple est proposé et jamais créé d'office ; une fois retiré, il ne revient que si la personne le demande. | S021, S029, S030 | K13 en partie (rien d'imposé) ; AUCUN K pour le reste |
| 8 | Le référent répond à une seule question par « Je l'ai vu faire » ou « Pas encore » ; la réponse est datée et signée. | V019, V031, V048 | K21 |
| 9 | « Pas encore » est neutre et réversible : ni rouge, ni compteur d'échecs, ni alerte. | V008, V037 | AUCUN K (K21 prévoit la réponse, pas sa neutralité) |
| 10 | Le nouveau voit le nom de son référent dès le premier écran, et le Directeur voit quand rien n'a bougé. | V094, V095, V096 | AUCUN K (K5 demande de nommer le référent, pas de le montrer) |
| 11 | Une nouveauté s'annonce par une pastille, sans fenêtre ; « vu » est gardé par le serveur, par personne et par version. | X60, X63, X93, X107, X160 | K11 et K13 ; AUCUN K pour la mémoire du « vu » |
| 12 | Repère absent à l'écran : l'étape est sautée sans erreur, sans halo resté en place et sans page blanche. | H51, X144, X153, X154, X164 | AUCUN K (K9 agit avant la mise en ligne, pas à l'écran) |
| 13 | Le contrôle des repères va dans les deux sens, refuse les doublons et couvre les écrans du téléphone. | X142, X145, X147, X165 | K9 pour l'existence ; AUCUN K pour les doublons, le sens inverse et le téléphone |
| 14 | Une fonction déplacée ou retirée laisse sur place un mot qui dit où elle est partie. | X8, X19, X27, X64 | AUCUN K |
| 15 | Le référent reçoit l'annonce d'un changement avant l'équipe. | X11, X113, X115 | AUCUN K |
