# Relecture adverse — lot25/reprises-l
Tête relue : af204a5fdf · base : origin/dev-lot25 bdcd40f2b9 · 15/12/2026 (relecture précédente à 0bd2332425)
Suite relue : 98eb6f995d (ACAL2078, test du double clic), af204a5fdf (ACAL2075, critique L L3).
La branche est DÉJÀ repliée : af204a5fdf est un ancêtre de dev-lot25 (`git merge-base` = af204a5fdf). dev-lot25 porte
ensuite bdcd40f2b9, HORS branche, qui touche CoqueAtelier.jsx et deux tests de cette branche. Je l'ai relu aussi.
## Exécuté
- vitest à af204a5fdf : ToitureDesign.calepinage.test.jsx + ComparerModules.test.jsx → `Tests 3 failed | 99 passed`.
  Rouges : « T4-B4-009 » (reçu `… · non enregistré : aucun panneau`), « bandeau, rail, carte… », et le NOUVEAU
  « ACAL2078 — deux clics… » (`expected false to be true` : le vrai bouton est déjà actif au premier clic).
- vitest à dev-lot25 bdcd40f2b9 : mêmes fichiers + PanneauProduction.test.jsx → `Tests 220 passed (220)`.
- Mutant ACAL2075 (af204a5fdf) : `modulesDisponibles(calepinageId)` sans `LECTURE_LENTE` → test ACAL2075 ROUGE (tué).
- Mutant B1 (dev-lot25) : `poseVivante = sceneModifiee ? poseLue : null` remis → 2 rouges (T4-B4-009, bandeau) : tué.
- Mutant ACAL2078 (dev-lot25) : garde `if (lancementDevis.current.minuterie) return` commentée → `-t ACAL2078` :
  `2 passed` : le mutant SURVIT.
- eslint sur ComparerModules.jsx/.test.jsx et ToitureDesign.calepinage.test.jsx : code 0.
- Pas de golden, de liste d'exceptions ni de `contract_samples` touchés par la suite (diffstat : 3 fichiers).
## Verdicts sur les bloquants précédents
- B1 (CoqueAtelier, garde des 0 panneau perdue) : NON corrigé sur la branche (la suite ne touche pas CoqueAtelier.jsx ;
  3 rouges à af204a5fdf). CORRIGÉ dans dev-lot25 par bdcd40f2b9 (`poseVivante = sceneModifiee && poseLue &&
  (poseLue.panneaux > 0 || enregistrement?.modifiee === true) ? poseLue : null`) : vert, mutant tué. → ok dans dev-lot25.
- B2 (L3, ACAL2075) : partiel, non bloquant. `ComparerModules.jsx::ComparerModules` (montée seulement en Expert,
  `AtelierPanneaux.jsx` l.260) passe `LECTURE_LENTE` ; test + mutant ok. `resultat/` avait déjà le délai lent (J3,
  `calepinageApi.js` l.177) : le B2 précédent, qui citait PanneauEconomie/PanneauBatterie/AffectationChaines, était
  donc en partie faux. Reste : la route qui expire n'est établie que par une sonde jsdom ; T4-B4-002, cité par le commit,
  décrit des `ERR_ABORTED`, pas un délai de 20 s ; aucune preuve en direct ; en cas d'échec le bouton disparaît en
  silence (le texte de la tâche veut un message qui nomme la lecture).
- ACAL2078, test du double clic (critique L, point 3) : non-fait. Le test de 98eb6f995d était ROUGE à sa tête. bdcd40f2b9
  a retiré sa précondition (« le vrai bouton n'est pas encore prêt ») : le second clic ne tombe plus pendant l'attente,
  et le mutant que le commit dit tuer survit. Voir B3.
- Compte (suite) : ok 1 (B1, hors branche) · partiel 1 · non-fait 1 · régression 0 · faux 0 (B2 précédent en partie faux).
## Bloquant
B3 (mineur, test affaibli). `ToitureDesign.calepinage.test.jsx`, test « ACAL2078 — deux clics de la barre… ».
  À la tête de la branche il est rouge. Dans dev-lot25 (bdcd40f2b9), il est vert mais ne teste plus le cas visé.
  Preuve : garde `minuterie` retirée dans CoqueAtelier.jsx → `2 passed`. Son titre et son commentaire (« tue le mutant
  sans la garde minuterie ») sont donc faux. Le texte d'ACAL2078 n'exige pas ce test. Il est bloquant parce qu'il a été
  affaibli pour passer et qu'il prétend tuer un mutant qui survit.
## Facultatif
- L4 (relecture précédente) : M3 et M4 survivaient ; la suite n'y touche pas.
- ACAL2075 : dire en clair « Comparer d'autres modules indisponible » quand la lecture échoue, au lieu de rien.
## Non vérifié
- Que modules-disponibles soit la seule lecture qui expire à l'ouverture d'Expert : aucune pile, aucune capture.
- Le reste de dev-lot25 (autres branches repliées) : hors périmètre.
A REPRENDRE:
- B3 test ACAL2078 : faire tomber le second clic pendant l'attente (bouton du bloc encore désactivé, par exemple
  `genererDevis` ou la lecture qui l'active retenus par une promesse non résolue), puis vérifier que le mutant
  « sans garde minuterie » rougit. Sinon, retirer la mention « tue le mutant ».
- (B1 est clos seulement dans dev-lot25, par bdcd40f2b9 : ne jamais replier af204a5fdf sans ce commit.)
