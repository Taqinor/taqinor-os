# Relecture adverse — lot25/generateur-petits
Tête relue : 32cfaf4b74 · base : origin/dev-lot25 7d89e9b08b (une seule base commune 2909ce1b8b) · 2026-12-15
Tâches visées : ACAL1215 (carte C&I « taille calculée à la création »), ACAL1264 (HMT / débit nuls ou négatifs « impossible »)

## Exécuté
- `node --test src/features/ventes/etudePompagePreview.test.mjs` : 14/14 verts.
- `npx vitest run PanneauAgricole.test.jsx BlocEtudeReseau.test.jsx DevisGenerator.agnrChampsMorts.test.jsx` : 3 fichiers, 94 tests verts.
- `npx eslint` sur les 9 fichiers changés : 0 erreur.
- Lecture de saisie (node) : `lireSaisieDecimale('-5')` → nombre -5, `'0'` → 0 : la valeur négative arrive bien à l'état, rien n'est refusé.
- `texteBlocagePompage` exécuté : HMT -5 + débit 0 → « HMT impossible : … ; Débit impossible : … » ; HMT vide → « à renseigner : … la hauteur … ».
- Mutant M1 `n <= 0` → `n < 0` (etudePompagePreviewPur::saisieNonPositive) : ROUGE (node 1 échec, vitest PanneauAgricole 1 échec).
- Mutant M3 statut ignoré (CarteResultatCi, `&& h.statut === 'calcule'` retiré) : ROUGE (BlocEtudeReseau, cas ACAL1215).
- Mutant M2 ligne « Auto-remplir indisponible » remise à l'ancien texte (CarteParametresTechniques) : RESTÉ VERT
  (`vitest run src/pages/ventes/generator DevisGenerator.agnrChampsMorts` : 18 fichiers, 205 verts).

## Bloquant
aucun.
- ACAL1215 : `CarteResultatCi.jsx::CarteResultatCi` lit l'hypothèse `taille_explicite_kwc` ; le serveur la sert bien
  `statut: 'calcule'` quand la taille vient du verdict de création (`moteur_ci/taille.py::_taille_explicite`, ACAL1226),
  `declare` sinon. Une vraie saisie garde « taille saisie par le vendeur ». Jumeau : le littéral n'existe qu'à cet endroit (grep front et back).
- ACAL1264 : message sous `gen-hmt` / `gen-debit` (PanneauAgricole), texte tapé gardé (test : `value` reste « -5 »),
  aucune borne, `ChampDecimal` garde `step="any"` ; vide = rien. La ligne « Auto-remplir » dit « impossible » à la place de « à renseigner ».
- Règles maison : aucun `prix_achat`, aucun golden ni contract_sample touché, `solar.js` et `quote_engine/builder.py`
  non touchés (diffstat), pas de saisie rejetée ni arrondie.

## Facultatif
- F1 (trou de test) : la clause « la ligne Auto-remplir indisponible nomme « HMT impossible » » n'a aucun test :
  `texteBlocagePompage` n'est appelé par aucun test (grep), et le mutant M2 reste vert. Le comportement est juste (exécuté
  ci-dessus), mais un cas sur `texteBlocagePompage` ou sur `data-testid="pompage-manquants"` le fixerait.
- F2 : HMT -5 avec un niveau d'eau connu : la hauteur n'est plus « manquante », l'aperçu part ; la ligne peut citer
  « HMT impossible » à côté d'un autre manque alors que la HMT ne bloque pas. Exact mais un peu trompeur ; et le corps
  envoie la HMT -5 telle quelle (déjà avant la branche, hors périmètre de la tâche).
- F3 : « (règle des 10 ans) » est écrit en dur côté écran ; le serveur a `HORIZON_MARGINAL_CI = 10` et met la même
  phrase dans `source` de l'hypothèse. Le texte de la tâche impose ce libellé exact, donc conforme.
- F4 : le cas ACAL1215 est dans `BlocEtudeReseau.test.jsx` et pas dans `DevisGeneratorProvenanceDV3.test.mjs` comme dit la tâche (sans effet).
- Signe moins typographique « −5 » (U+2212) : lu « illisible », dit sous le champ, pas « impossible ». Comportement d'avant, hors tâche.

## Non vérifié
- Preuve en direct (rejeu R4-10 devis 90, rejeu R5 lead 156) : pas de pile.

PRÊTE
