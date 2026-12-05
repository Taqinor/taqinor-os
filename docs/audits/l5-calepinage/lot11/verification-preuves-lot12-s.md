# Vérification des preuves P15 (relecture s) — 05/12/2026

Relecteur vérifié : trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P15.md`, captures et scripts sous `C:/dev/taqinor-pile-revue/tmp/preuves/P15/`, pile servant 2a28c75b2. Lecture seule : aucun fichier produit modifié.

Écart de code entre la pile et la tête `dev-lot13` (9c4a53db5), sur les fichiers en jeu : `git diff --stat 2a28c75b2 dev-lot13 -- reglages/ api/ CalepinageList* CalepinageNouveau.jsx serializers.py views/bibliotheque.py lib/` → seuls `CalepinageList.jsx` (une classe CSS, ACAL1819), `DemarrageRapide.jsx` et `ReglagesSimulation.jsx` (ancre ACAL1737) changent. Aucun ne touche les chemins jugés ici : les verdicts valent pour la tête.

Limite commune : les sorties console des scripts (`o.mjs`, `q.mjs`, `z.mjs`, `ab.mjs`, `n.mjs`) ne sont pas archivées. Les nombres « 0 violation », « clés id,nom », « 201/201 même id » reposent sur la trace, recoupée avec le script qui les produit (lu) mais sans sortie conservée.

## Tâches notées PROUVEE

### ACAL1736 — RÉSERVE
Ligne : `docs/plans/PLAN_AUDIT_CALEPINAGE.md:1784`.
- Fini quand « une ligne du tableau "arrêts" ne montre plus du JSON brut dans Valeur ni Table structurée (JSON) » : prouvé pour la ligne VIDE seulement. `arrets_apres.png` : « Fenêtre d'arrêt 1 », Début/Fin (AAAA-MM-JJ), Motif, aide « Une ligne par entrée, un champ par grandeur ». Le constat d'origine portait sur une ligne arrêts ENREGISTRÉE ; aucune n'existe sur la pile, donc ce rendu-là n'a pas été vu. Code : `ReglagesSimulation.jsx::aideDeType` retombe sur « Table structurée (JSON) » et `LigneReglage` sur un champ texte brut chaque fois que `tablesReglages.js::lireTable` rend `null`.
- Then « une ligne lisible par clé, avec unité » : vu pour Uc/Uv (`ucuv_avant.png` : Uc (W/m²K) 29 et 15, Uv (W/m³sK) 0). MAIS le sous-champ « Source du texte » montre le mot brut « texte », qui n'est pas « en clair » (observation c ci-dessous).
- Then « source préremplie Saisie » : prouvé (`arrets_apres.png` : Saisie après « Ajouter une fenêtre »). « Modifiable » : prouvé (`a1736_source_modifiee.png` : Mesure). Code : `ReglagesSimulation.jsx::avecSourceParDefaut`.
- « Le JSON brut n'est plus montré en lecture » : mesure DOM rapportée (0 textarea, 0 pre, aucune valeur `{"`) ; captures cohérentes.
- Persistance (même document `{valeur, source, reference}`) : non jouée, aucune écriture (choix voulu).
- Réserve à lever : soit le fondateur accepte « texte » dans le sous-champ, soit (c) est corrigé ; ET une ligne arrêts enregistrée doit être vue (geste : sur la société d'essai, enregistrer une fenêtre d'arrêt, recharger `/calepinage/reglages`, capturer la ligne, puis la retirer).

### ACAL1434 — RÉSERVE
Ligne : `:1658`.
- Fini quand « le refus d'un gabarit sans source n'ouvre plus de toast à clé interne » : prouvé (`ecranA_toast.png` : aucun toast en bas à droite ; message rouge sous Source). Code : `ReglagesGabaritsObstacle.jsx::envoyer` passe `{ suppressErrorToast: true }` (l. 113, commit 8eb26ddfe).
- Then « le SEUL message est celui sous le champ Source » : CONTREDIT par la capture. `ecranA_toast.png` et `gab3_apres.png` montrent aussi le bandeau `role="alert"` « Gabarit refusé — à corriger : source. » (`ReglagesGabaritsObstacle.jsx`, `data-testid="acal494-bandeau"`, l. 180-183, présent depuis f6ed3ba95, laissé tel quel par 8eb26ddfe). Le refus est donc dit deux fois, et le second porte le nom brut du champ (« source »).
- Then « les autres écrans gardent leur toast » : prouvé (`ecranC_refus_t05.png`, Retraits par type d'arête).
- Persistance (rien d'écrit) : prouvé (`ecranA_toast.png` : « Aucun gabarit d'obstacle enregistré »).
- Réserve : le fondateur doit trancher si le bandeau-sommaire compte comme second message. Sinon, correction de code (bandeau retiré, ou libellé « Source » au lieu de la clé), puis nouveau rejeu.

### ACAL1747 — COCHABLE
Ligne : `:1795`.
- Given/When/Then « liste en clair, chargement en cours, axe sur main, 0 violation color-contrast » : `o.mjs` retient la liste (`page.route` sur `calepinage/calepinages/`), clique « Clair » et lance axe (`include('main')`, règle `color-contrast`) pendant le chargement puis après. `a1747_charge.png` : thème Clair actif, sablier, « Chargement… ». `a1747_fini.png` : « 251 projets ». 0 violation dans les deux cas, selon la trace (sortie non archivée).
- Réserve du relecteur (« Chargement… » au lieu de « 0 projet ») : ce n'est pas une faille de la preuve. La tête rend exprès `data == null ? (loading ? 'Chargement…' : '') : nombreProjets(total)` (`CalepinageList.jsx`, l. 397-400, T4-B4-013 : « jamais un faux 0 projet »). L'élément mesuré à l'origine (le compteur pendant le chargement) est bien celui que axe a jugé. Le « Reproduire » n'a plus d'objet, ce qui relève de l'histoire du test rouge et non de la preuve en direct.
- Capture recadrée 1200 × 400 au lieu de 1440 × 900 : le compteur est entier, écart de forme seulement.

### ACAL1750 — COCHABLE
Ligne : `:1798`.
- Then « `client_apercu` n'a plus de clé ville » : `q.mjs` lit la liste et relève le jeu de clés `id,nom` pour les 9 lignes avec client (selon la trace). Code : `serializers.py::get_client_apercu` rend `{'id': client.pk, 'nom': str(client).strip()}` (l. 599-608). Les deux contrats ne gardent `ville` que sur `lead` : `contract_samples/calepinage_liste.json` l. 18 et 168, `calepinage_modeles.json` l. 19 et 58.
- Then « la carte lit la ville du lead » : `a1750_carte.png` (CAL-2612-0241) affiche « Casablanca ». Code : `CalepinageList.helpers.js::villeDe = (ligne) => ligne?.lead?.ville || null` (l. 68), aucune autre source possible.
- Remarque : dans `q.mjs`, les pages 2 à 4 sont lues sans `page_size` après une page de 300, donc certaines lignes sont relues deux fois. Sans effet sur le jeu de clés.

### ACAL2047 — RÉSERVE
Ligne : `:1974`.
- Fini quand « deux envois de la même création rendent le MÊME calepinage » : prouvé par l'API (`z.mjs` : même `Idempotency-Key`, même corps, 201/201, même id ; liste du lead = 1 ; sans clé 409 ; autre clé et autre lead = nouveau calepinage).
- Then « … et l'écran y mène » : prouvé pour la réponse retardée (`n2_apres20s.png` : « Le serveur a répondu trop tard, mais le calepinage a bien été créé : CAL-2612-0262 », bouton « Ouvrir le calepinage créé »).
- Preuve en direct exigée : « réponse retardée au-delà du délai de l'écran PUIS second envoi : la liste ne montre qu'un calepinage ». Le second envoi PAR L'ÉCRAN n'est pas joué. Le code le rend possible dans un seul cas : `CalepinageNouveau.jsx` masque « Créer le calepinage » dès que `retrouve` est posé (l. 588-593) et garde la même clé tant que le corps ne change pas (`creationRef`, l. 178 et 294-300). Le renvoi n'existe donc que si la recherche de repli échoue.
- Geste exact à rejouer : sur `/calepinage/nouveau`, avec un lead d'essai neuf, retenir la réponse de `depuis-modele/` 26 s ET faire échouer la recherche de repli (`page.route` sur `calepinage/calepinages/?…lead=` → 500), puis recliquer « Créer le calepinage ». Attendu : même en-tête `Idempotency-Key` sur les deux POST, même id rendu, et `GET calepinages/?lead=<id>` → 1.
- Optionnel : `n2_apres20s.png` montre EN PLUS le toast « La réponse n'est pas arrivée : l'action a peut-être abouti. Vérifiez avant de recommencer. ». Cause : `axios.js` l. 193 toaste une écriture expirée avant de lire `silencieuxExpiration` (l. 210).

## ACAL1733 (PERIMEE) — promesse tenue par le remplaçant : oui
Ligne : `:1781` ; remplaçant ACAL1805 (`:1543`, cochée).
- « (non vendue) remplacé » : la bande n'existe plus. `b1733_avant.png` et `b1733_toit.png` : aucun « Cible estimée », aucun « non vendue » ; la pilule dit « Besoin d'après la facture ≈ 2,86 kWc ».
- « En savoir plus déplie l'explication, OU n'est pas offert quand il n'y a rien à déplier » : la cible n'ouvre plus de bande, donc aucun bouton à son sujet (la seconde branche est tenue). La règle générale est en code : `BandeauxCoque.jsx::useADeplier` (l. 41-61) ne rend le bouton qu'avec une seconde alerte ou un texte tronqué. Sur la capture, le bandeau « Brouillon d'un autre poste » est tronqué (« compte d… »), donc son « En savoir plus » est légitime. Le dépliage au clic n'a pas été vu.
- Ce qui est perdu : la phrase d'explication « 900 MAD par mois ≈ … — une estimation, pas une offre » n'apparaît plus nulle part. C'est un choix tranché par ACAL1805, pas un défaut.
- Verdict : PERIMEE acceptée. Le cas « refus de taille » (bande + « Ouvrir la fiche du lead ») relève d'ACAL1805 et n'est pas rejoué ici.

## ACAL1740 (NON-JOUEE) — montage minimal
Ligne : `:1788`. Les libellés existent à la tête : `FichesIncompletes.helpers.js` l. 100 et 105 (« Température nominale de la cellule (°C) », « Bifacialité (%) »). L'écran lit `calepinageApi.js::equipements` (`GET calepinage/<id>/equipements/`), qui suit le devis lié.
1. Lecture d'abord (aucune écriture) : chercher au catalogue un panneau dont `noct_c`, `bifacialite_pct` et `degradation_annuelle_pct` sont vides.
2. Avec un lead d'essai du relecteur : créer un devis portant ce panneau (sinon, un produit d'essai « Preuve-… panneau incomplet » créé avec la puissance seule, à supprimer ensuite). Lier ce devis à une duplication de calepinage d'essai, jamais au devis d'un autre relecteur.
3. Mode Expert : étape Panneaux › « Fiches équipements », bloc « Fiches incomplètes » ; puis étape Électrique › « Matériel électrique ». Capture 1440 × 900 des deux. Attendu : les trois libellés français avec leur unité, aucune clé à underscore (`v.mjs` sait déjà faire la recherche par expression).

## Observations (tête `dev-lot13`)

(a) Toast à clé interne sur Retraits : CONFIRMÉ.
- Cause : `ReglagesRetraitsAretes.jsx` appelle `calepinageApi.parametres.update({ degagements: section })` sans `suppressErrorToast` (l. 67). L'intercepteur d'`axios.js` (l. 201-227) toaste alors `lib/apiError.js::libelleChamp`, qui fabrique « Degagements.retraits par arete[0].source » à partir de la clé (l. 93-96). Le motif du serveur nomme lui-même la clé : `services/degagements.py` l. 346-349, `« {prefixe}.source » doit être renseignée`. Il apparaît donc aussi sous le champ (`ecranC_refus_t05.png`).
- Correction la plus petite : passer `{ suppressErrorToast: true }` à cet appel (l'écran pose déjà le refus sous la ligne, `parType`), comme ACAL1434. Ensuite, côté serveur, un motif qui dit « La source du retrait de faîtage doit être renseignée » au lieu de la clé.
- Note : la ligne ACAL1434 classait les autres écrans comme « sans message sous le champ ». C'est faux pour Retraits : c'est un jumeau non mis à jour.

(b) Vider « auxiliaires » ne retire pas la clé : CONFIRMÉ.
- Ce n'est pas une écriture silencieuse : c'est un refus local. Cause : `ReglagesSimulation.jsx::validerSection` (l. 175-183) n'envoie `null` que si valeur, source ET référence sont toutes vides. Une ligne relue garde sa source « saisie » (non `sourceAuto`), et `avecSourceParDefaut` (l. 76-79) ne la retire pas quand on vide la valeur. La ligne est alors « entamée sans valeur » et refusée avant tout PUT (« Videz aussi sa source… »). Le test `ReglagesSimulation.test.jsx` « ACAL132 » (l. 538-555) vide les trois champs, ce qui confirme que ce comportement est voulu.
- Correction la plus petite (décision d'usage d'abord) : dans `validerSection`, `if (!valeurTexte && ligne.stockee) { section[cle] = null; continue }` avant le refus, plus un cas de test « valeur seule vidée → null ».

(c) « Source du texte » montre « texte » : CONFIRMÉ.
- Cause : `tablesReglages.js::SOURCE_REF` (l. 3-6, repris dans `thermique_par_pose` et `lid_par_techno`, et l. 43 pour `regle_bom_structure`) déclare `source` comme un champ texte libre. `ChampTableLisible.jsx` (`<input>`, l. 40 et 62) affiche donc le code de provenance tel que stocké.
- Correction la plus petite : rendre ce sous-champ comme le choix de provenance existant (`ReglagesSimulation.jsx::SOURCES`, code → « Texte cité »), et l'étiqueter « Source ».

(d) Deux 403 à l'ouverture du mode Expert : CONFIRMÉ, mais c'est la pile et non le produit.
- Rejeu en lecture seule (script `C:\Users\kasri\AppData\Local\Temp\claude\s\764214623776\scratchpad\d403\d.mjs`, toute requête API non-GET bloquée, aucune n'est partie), sortie : `403 ["ouverture GET https://api.maptiler.com/maps/hybrid/style.json?key=factice-l5t","expert GET https://api.maptiler.com/fonts/…pbf?key=factice-l5t"]`.
- Cause : clé MapTiler factice de la pile (`C:/dev/taqinor-pile-revue/l5t.env`, `PUBLIC_MAPTILER_KEY`). L'écran retombe bien sur « Imagerie satellite indisponible — fond neutre ». Aucune correction produit ; sur la pile, laisser la clé vide supprimerait ces deux requêtes.

## Non couvert
Thème sombre (hors périmètre d'ACAL1747) ; dépliage au clic du « En savoir plus » du bandeau Brouillon ; aucun test unitaire lancé ; sorties console des scripts P15 non retrouvées.
