# Brief des lanes d'AMÉLIORATION — tour 1 (26/12/2026)

Reda veut plusieurs tours de recherche ET d'amélioration AVANT la maquette. Un brouillon de douze écrans existe
(`../maquettes/captures/<Nom>.png`, texte exact dans `../maquettes/sources/<Nom>.html`). Ton travail : confronter TES
écrans du brouillon à la recherche et à l'ERP d'aujourd'hui, et dire précisément comment les rendre meilleurs sur les
trois axes : Fonctions, Facilité, Beauté. Tu ne redessines rien et tu n'édites aucun fichier hors du tien.

À lire
1. `../maquettes/BRIEF-MAQUETTES.md` (règles et données) et la section de tes écrans dans `../maquettes/BRIEF-ECRANS.md`.
2. Tes écrans : la capture (outil Read) ET la source.
3. La recherche (25 fichiers, `ls ../recherche` ; R18 à R25 = tour 3) : `../SYNTHESE.md` s'il existe (il ne couvre que
   R1 à R17), la section « Ce qui ressort » de CHAQUE fichier R*, puis les fichiers `../recherche/R*.md` nommés dans ta mission (en entier),
   et par `grep` les autres fichiers sur les mots de ton sujet. Rappel : tous les points sont des résumés de moteur de
   recherche, pas des citations vérifiées ; dis « point » et donne l'identifiant.
4. L'ERP d'aujourd'hui : `../inventaire/I1-serveur.md` (ce que le serveur sait déjà faire, les formules), `I2-ecrans.md`,
   `I3-parcours-et-decisions.md` (gestes comptés, et §2 la liste « NE PAS CHANGER »), et `../captures/LISEZMOI.md` avec
   l'image « avant » de l'écran correspondant.

À rendre, dans `amelioration/<ton fichier>.md`, par écran :
- **Ce que la recherche confirme** dans le brouillon (5 à 10 lignes, chacune avec ses identifiants de points).
- **Ce qui MANQUE** : fonctions ou informations que les utilisateurs réclament et que l'écran n'a pas (chacune : quoi,
  où sur l'écran, points à l'appui, et si le serveur le sait déjà d'après I1 : « existe », « partiel », « à construire »).
- **Ce qui est EN TROP ou risqué** : éléments sans appui, ou que la recherche déconseille, ou qui contredisent une
  ligne « NE PAS CHANGER ».
- **Facilité** : recompte les gestes des parcours de l'écran (du brouillon) contre ceux d'aujourd'hui (I3) ; propose
  comment en retirer encore ; cas limites non traités (quantité nulle, article inconnu, sans réseau, erreur, annuler,
  deux personnes en même temps, droits : technicien sans prix, prix d'achat réservé).
- **Beauté** : ce qui, d'après les points de R9, R13 et R22 (s'il existe), rendrait l'écran plus beau ou plus lisible ;
  ce qui est déjà bon et ne doit pas bouger.
- **Les dix changements à faire**, classés, chacun en une phrase exécutable par un dessinateur.
- **Questions restées sans réponse** dans la recherche et qui changeraient le dessin (3 à 8) : elles deviennent les
  sujets du tour de recherche suivant ; écris-les comme des requêtes qu'on peut chercher.
Aucune préférence personnelle sans point à l'appui : si c'est ton avis, écris « avis ». Aucun chiffre inventé.
Français simple, pas de sigles. 150 à 300 lignes. Aucune commande git.

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »
Message final : 8 lignes au plus : les 3 changements les plus importants et les questions ouvertes.

La relecture du brouillon (`../maquettes/RELECTURE-1.md`, 20 constats de cohérence) existe déjà : ne la refais pas, cite-la.
