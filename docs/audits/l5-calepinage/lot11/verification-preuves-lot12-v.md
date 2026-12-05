# Vérification des preuves P18 (relecture v, lecture seule)

Objet : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P18.md` (pile au commit 2a28c75b2), captures et scripts de
`C:/dev/taqinor-pile-revue/tmp/preuves/P18/`. Lignes du plan lues en entier : `docs/plans/PLAN_AUDIT_CALEPINAGE.md` l. 1665
(ACAL1441), 1667 (1443), 1668 (1444), 1662 (1438), 1787 (1739), 1896 (1407), 1554 (1408), 1810 (1820). Code lu à la tête de
`dev-lot13` (ce8365cef). Captures ouvertes : c4_light_a, c4_dark_a, d1_light_a, d3_light, s1_light, s1_dark, h1_a, h1_b,
h1_c, i1_Toit, i1_reg, k2_on_late, m2_12, m2_16 ; JSON : c4_light, d1_light, d1_dark, d3_light, s1_light, h1, i1.

## Verdicts PROUVEE relus

| id | verdict | clauses (preuve) | manque / geste à rejouer |
|---|---|---|---|
| ACAL1441 | RÉSERVE | titre en tête : tient (c4_light.json `titleFirst` = « Obstacle sélectionné », vu sur les deux captures) ; − et + 44 × 44 : tient (`btns`) ; × Supprimer 44 px de haut : tient (104 × 44) ; phrase de dégagement 14 px, graisse 400, 1 ligne, sans écraser les boutons : tient (`deg`, capture). | (1) La preuve exigée (PA2.3 « carte obstacle à côté de la maquette Main.dc.html ») n'est pas faite, le relecteur le dit. (2) Sur la MÊME carte, le sélecteur « Provenance » sort du bord droit de la carte, en clair et en sombre (vu, observation d ci-dessous). Geste : corriger (d), puis capture 1440 × 900 clair et sombre de la carte à côté de la maquette. |
| ACAL1443 | RÉSERVE | date de la photo et sa source : bordure 1 px, fond blanc (clair) et rgb(18,26,63) (sombre), 713 × 44 : tient (d1_light.json, d1_dark.json, d1_light_a.png : même rendu que le champ Adresse) ; sélecteur de fichier en français « Choisir un fichier » : tient (d3_light.png ; l'entrée native fait 1 × 1, le libellé tient lieu de bouton) ; titres de section non coupés : tient en clair (d3_light.png, le titre long passe à la ligne sans coupure ; sombre non ouvert par moi). | Le constat visé (« trois champs gris pleins `bg-black/30` en thème clair ») porte sur les champs de calage, qui n'existent qu'avec un plan importé : NON joués. Jumeau `PhotoSiteCalage.jsx` non relu. Geste : onglet Plan importé, thème clair, déposer un DXF ou un PDF vectoriel et lancer « Analyser le plan », puis mesurer les trois champs de calage (bordure, fond non gris, 44 px) en clair et en sombre. |
| ACAL1444 | NON COCHABLE | svg ≥ 200 px de haut : tient (290 × 220) ; libellés à 12 px : tient pour la taille (police 12 px, largeur rendue de « N » ≈ 8 px : échelle ≈ 1) ; axe gradué 0/30/60/90 : le texte « 90° » est présent mais ROGNÉ en haut du graphique sur les DEUX captures (s1_light.png et s1_dark.png, vues : on lit un demi-glyphe). Le relecteur note ce rognage dans ses observations mais coche quand même, et dit n'avoir lu la capture claire que par le DOM : le DOM ne voit pas le rognage. | Cause et correction en (c). Geste : après correction, recapturer l'onglet `?onglet=course-soleil` en clair et en sombre et lire « 90° » entier à l'image. Voir aussi l'étiquette fausse « Bâtiment » (observation f). |
| ACAL1438 | NON COCHABLE (preuve insuffisante) | Guidé, Image HD : 0 « Exporter la 3D (glTF) », 0 « Vidéo 10 s » : tient (h1_b.png : la ligne Image HD n'a que Exporter 2× et 3×). Après clic sur Expert : h1.json donne 1 et 1, mais c'est `page.getByText(...).count()` (h1.mjs l. 14), qui compte aussi les éléments cachés ; la capture h1_c.png prise juste après montre le panneau Avancé FERMÉ et aucun des deux boutons à l'écran. « Sans recharger » n'est prouvé que par l'URL identique, qu'un rechargement garde aussi. | Geste : Guidé, Avancé ouvert sur Image HD ; poser `window.__marque = 1` ; cliquer Expert ; capture où les deux boutons sont visibles (`isVisible()` vrai, pas un comptage) et `window.__marque === 1` ; cliquer Guidé : les deux disparaissent, marque toujours là. |
| ACAL1739 | RÉSERVE | toit en pente 22° : un seul chiffre affiché, « Inclinaison appliquée : 22° » : tient (i1_Toit.png, i1.json : le texte visible de `rp9-flat-controls` ne contient ni « Recommandé 29° » ni le curseur d'inclinaison ; le seul « Recommandé » visible est le badge de pose). | (1) Le Given dit « rail Avancé » ; le relecteur a lu l'étape Toit en mode Expert. Je n'ai pas vérifié que c'est le même nœud `#rp9-config` qui sert les deux. (2) Toit plat (curseur et recommandation offerts) non joué. Geste : sur un duplicata, passer en « Toit plat », ouvrir le rail Avancé, capture : curseur et « Recommandé » visibles ; revenir en pente : un seul chiffre. |

## NON-JOUEE : montage minimal

- ACAL1407 : calepinage avec pan et panneaux ; Toit, Expert, « Mesurer une hauteur par son ombre » : tracer une ombre de 30 m ; « Effacer les ombres » ; « Poser un poteau » à 6 m du toit, hauteur 8 m, diamètre 0,3 m saisi (le champ diamètre est vide à la pose, et sans lui « aucune ombre calculée », d'après la trace l. 23) ; enregistrer ; Résultats : lancer la simulation (environ 2 min) ; relever la note d'ombrage, la ligne « Année 1 » et l'estimation de l'onglet Avancé : les trois concordent, perte de quelques %. Aucun devis envoyé (D-ACAL-83).
- ACAL1408 : cheminée de 3 m collée au bord sud d'UN panneau (ou un arbre proche au sud), enregistrer, simulation à jour ; la note doit donner un panneau « plus ombragé » nettement sous la moyenne. Allumer « Ensoleillement de chaque panneau » en Plan puis en 3D, capture 1440 × 900 avec la légende ; lire la teinte de ce panneau contre ses voisins (échantillon de pixels) ; éteindre : teinte d'origine.
- ACAL1820 : même cheminée de 3 m (hauteur saisie), étape Panneaux, vue 3D 3/4, rendu GPU réel (navigateur avec accélération matérielle ; le rendu logiciel du relecteur ne permettait pas de juger) ; soleil 20 décembre 12 h puis 16 h : deux captures côte à côte, ombre portée sur le toit de direction et longueur différentes ; puis `reducedMotion: 'reduce'` : le changement d'heure se fait sans animation (deux captures à 100 ms identiques).

## Observations confirmées contre le code (tête de dev-lot13)

(a) Deux chiffres de production dans le même bandeau : confirmé, cause probable.
`frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.jsx::PuceResume` choisit entre deux sources : la production
publiée (`panneaux/sources.js::productionPubliee`, libellé « Production la première année ») si le `GET resultat/` lu par
`useServi` est frais et complet ET que `publieePourLaPose` concorde ; sinon la production de conception du constructeur
(« Production · conception » et « De la consommation »). Sur k2_on_late.png, l'étape Résultats est cochée mais la bande montre la
conception, sans phrase « à refaire » ni « incomplète », et sans ligne « Total du site ». Les autres branches sont donc exclues :
le plus probable est que `resultat` n'était pas encore lu (`useResource` renvoie `undefined`, traité comme « rien de publié »). La
bande change ensuite de chiffre sans geste de l'utilisateur. Les deux chiffres ont une source et un libellé (pas un chiffre
inventé), mais le même bandeau en montre un, puis l'autre. La plus petite correction : dans `useServi`, garder l'état de chargement
de `resultat` et ne rien afficher dans la case production (ou « … ») tant que la lecture n'a pas répondu. Aucun correctif des
lots 12 et 13 ne la couvre : `git diff 2a28c75b2 HEAD -- EtapePanneaux.jsx` ne touche que ACAL1331, ACAL1749 et la ligne
« ce pan » d'ACAL2022. À rejouer pour la certitude : même pose, sans reprise de brouillon, relever la bande à 2 s et à 15 s avec le
`GET resultat/` (`simule`, `simulation_perimee`, `pose.total_modules`).

(b) Faux bandeau « Brouillon d'un autre poste » après un enregistrement : non confirmé comme faux.
`frontend/src/features/calepinage/brouillonServeur.js::lireBrouillonServeur` ne propose une copie serveur que si son
`base_empreinte` est égal à l'empreinte du document enregistré ET que son contenu en diffère (`memeDocument`, l. 161). Le libellé
« autre poste » (`frontend/src/pages/ventes/ToitureDesign.jsx` l. 1288) vient de ce qu'aucune copie locale n'existe : chaque script
Playwright ouvre un profil neuf. Le brouillon de 03:28 est postérieur à l'enregistrement de 03:23 : les fichiers h1 et i1 sont
datés de 02:24 à 02:30, soit une heure de décalage avec l'écran. Il a donc été écrit pendant ces scripts, qui cliquent tous
« Reprendre le brouillon » puis agissent. Ce qui trompait sur la pile relue : après une reprise, l'atelier affichait « Enregistré à
… » comme si la scène était enregistrée. Le commit 402ce562c du lot 13, absent de la pile relue (`git merge-base --is-ancestor`
rend faux), le couvre avec `useAtelierBoot.js::setRepriseBrouillon` : la scène reprise reste « modifiée » jusqu'à un
enregistrement réussi. Le relecteur dit aussi que poteau et arbre ne reviennent qu'avec « Reprendre ». Je ne l'ai pas vérifié.
Si c'est vrai, c'est une perte de données et non un faux bandeau. À rejouer : enregistrer avec poteau et arbre, rouvrir dans un
profil neuf, « Effacer ce brouillon », puis compter les objets d'environnement servis.

(c) « 90° » rogné : confirmé. `frontend/src/features/calepinage/SunDiagram.jsx::repere` n'a pas de marge haute :
`yDe(90) = 0`, et le libellé est posé à `y = yDe(g) + 4` (l. 150), donc la ligne de base est à 4 px et le haut du glyphe de 12 px
sort du viewBox. La plus petite correction : une marge haute (environ 14 unités) dans `repere`, `hautUtile = hauteur - MARGE_B -
MARGE_H` et `yDe` décalé de `MARGE_H`. Cela libère aussi les étiquettes d'obstruction hautes (`y = yDe - 7`). Non couvert : le
dernier commit sur le fichier est c94e94f51 (ACAL1444 lui-même, déjà dans la pile relue). Le test de 1444 ne vérifie que la taille
de police, pas le rognage.

(d) Le sélecteur Provenance dépasse de la carte obstacle : confirmé (vu sur c4_light_a et c4_dark_a). L'élément créé par
`apps/web/src/scripts/roofPro11/obstaclesUi.ts::ensureProvenancePicker` est un `<select class="rp9-input">` dans une ligne flex
(`frontend/src/styles/calepinage/51-etape-toit.css` l. 278-279, `.rp9-obs-provenance-row`). Le sélecteur n'a ni `min-width: 0`
ni `max-width`. Sa largeur minimale est donc celle de l'option la plus longue (« Depuis un plan (bloque le compte) »). Pour
« Type », le libellé passe à la ligne et la ligne tient de justesse. La plus petite correction : dans la même règle,
`.rp9-obs-type-row > select, .rp9-obs-provenance-row > select { flex: 1 1 auto; min-width: 0; max-width: 100%; }`. Non couvert :
seul 86238e9e7 a touché ces fichiers depuis 2a28c75b2, et il porte sur un autre bandeau.

(e) Panneaux noirs en 3D à 16 h : confirmé à l'image (m2_12 bleu, m2_16 noir), cause non établie. Ce n'est pas une ombre
reçue : `apps/web/src/scripts/roofPro11/scene3d.ts::makeIM` est appelé pour les panneaux avec `receive = false` (l. 2129,
défaut l. 1617). L'intensité du soleil est constante (2,5, l. 1530) : aucun code ne la fait varier avec l'heure. Le verre
(`materiauVerre`, l. 1015) est sans vernis dans l'atelier ERP et sa texture est sombre. Cause probable : à 12 h, le bleu vient
surtout du terme direct et spéculaire ; à 16 h, il ne reste que l'ambiante (0,5) et l'hémisphère (0,5) sur une texture presque
noire. Le rendu logiciel peut aggraver l'effet. À rejouer avec un GPU avant de corriger. La correction la plus petite, si c'est
confirmé : relever la couleur de base du verre de l'atelier (ou un léger `emissive` bleu nuit) dans `materiauVerre`, sans toucher
la carte d'accès solaire (ACAL1408 écrit dans `instanceColor`). Non couvert par les lots 12 et 13 : aucun commit sur `scene3d.ts`
depuis 2a28c75b2.

(f) En plus, non demandé : l'étiquette « Bâtiment » du diagramme de la course du soleil est le poteau de 8 m.
`frontend/src/features/calepinage/obstructionMath.js::obstructionsDeLEnvironnement` (l. 97) nomme « Bâtiment » tout objet
d'environnement qui n'est pas un arbre, alors que les types sont `arbre | batiment | poteau | ligne` (`environment.ts` l. 18). Le
point rouge, à un azimut d'environ 312° sur s1_*.png, correspond au poteau posé au nord-ouest du toit. La plus petite correction :
une table de libellés par type (Poteau, Ligne, Bâtiment, Arbre).

## Non couvert

d3_dark.png, d1_dark_a.png, c1 à c5, e1 à e3, k1, m1 non ouverts ; aucun test lancé ; (a), (b) et (e) sont des lectures de code
sans exécution.
