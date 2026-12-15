# Relecture adverse — lot25/documents-schema
Tête relue : b11981b15a (première relecture à 3318c88304, puis suite 3318c88304..b11981b15a) · base : origin/dev-lot25 2909ce1b8b · 15/12/2026.
Tâches visées : ACAL1193 (186b4f373a, plis fermés de « Prêt à envoyer ? »), ACAL1831 (3318c88304, câbles du Schéma), ACAL1808 (b11981b15a, consigne au doigt).
## Exécuté
- Tête 3318c88304 : vitest `EtapeSchema.test.jsx` + `PretAEnvoyer.test.jsx`, 56/56. Six autres fichiers qui montent ces écrans : 474/474. eslint sur les 3 .jsx : code 0.
- Mutants sur 3318c88304 : ACAL1193 `useState(true)` dans `Repliable`, 1 rouge (tué). ACAL1831, phrase vidée et `doc &&` retiré, 5 rouges (tué).
- Pli à 3318c88304 : `git merge-tree` sans conflit avec la base et avec lot25/reprises-l. Aucun golden ni `contract_samples` touché.
- Suite b11981b15a (3 fichiers apps/web : etatVide.ts, etatVide.test.ts, formesToit.ts) : vitest `etatVide.test.ts` + `mapDraw.test.ts`, `Tests 77 passed (77)`.
- Mutant suite 1 : `clicSurLePremierCoin` renvoie toujours `false` (mapDraw.ts). 1 rouge, le test « toucher le premier coin ferme » (tué).
- Mutant suite 2 : l'ancienne consigne au doigt « Touchez « Terminer le tracé »… » remise dans `consigneFermeture`. 2 rouges (tué).
- eslint : apps/web n'a pas d'eslint (aucun binaire, aucun script). `tsc -p tsconfig.check.json` : code 0, mais ce gabarit exclut `src/scripts` (il le dit lui-même), donc il ne prouve rien ici.
## Suite relue (b11981b15a, ACAL1808)
- La consigne est vraie dans le code de production. Au doigt, un toucher sans glissé donne un `click` MapLibre (`roof-tool-pro11.ts`, `map.on('click')`). Après 240 ms, il appelle `addVertex(v, pt)` avec le point écran.
  Dès 3 coins, `mapDraw.ts::clicSurLePremierCoin` (rayon `VERTEX_GRAB_PX` = 14 px) déclenche `finishBtn.click()` → `terminerLeTrace` → `close()`.
  `touchstart` ne saisit un sommet que si le contour est FERMÉ (`obstaclesUi.ts::tryBeginVertexMove`, `if (!ctx.closed …) return false`) : le toucher n'est pas avalé.
  Les sommets sont des couches, pas des marqueurs DOM. `captureBoot.ts` (site public) passe aussi `e.point` à `addVertex` : même fermeture.
- La consigne ne s'affiche qu'au doigt : `consigneFermeture`, `consigneTrace` et `texteEtatVide` lisent `pointeurTactile`. À la souris, les textes d'hier restent (test « à la souris » vert).
- Le test joue le vrai `createMapDraw.addVertex` avec des points écran, mais PAS le gestionnaire `map.on('click')` et son délai de 240 ms (lus dans le code, pas exécutés).
- Le B1 ci-dessous n'est PAS corrigé : la suite ne touche aucun fichier du frontend (`git diff --stat 3318c88304 origin/lot25/documents-schema` : 3 fichiers apps/web).
## Bloquant
B1. (toujours vrai à b11981b15a) `EtapeSchema.jsx::Cables` (ACAL1831) donne une cause fausse dans le cas le plus courant hors de France.
  - La phrase « Sections et longueurs de câble : non calculées… liaisons tracées dans « Cheminement & câbles » » et le bouton « Tracer les liaisons » s'affichent dès que `liaisons.dc` et `liaisons.ac` sont nuls.
  - Le serveur les met à `None` d'office quand le gabarit est « standard » : `core/electrique/schema_electrique.py::_liaison` (`if masque or not du_cote`) et `apps/calepinage/services/sld.py::_document_electrique`.
    C'est le cas d'une société marocaine sans norme choisie (`services/norme.py::norme_applicable` → `applicable: False`, `sld.py:212` `'standard': True`).
  - La vraie cause est celle de `BANDEAU_NEUTRE` (sld.py:126) : la norme électrique n'est pas choisie. Même phrase fausse quand un côté a plusieurs tronçons de sections différentes.
  - Le document sert déjà `calibres_masques` (schema_electrique.py:70 et 386). Aucun test sur un document `calibres_masques: true`.
B2. ACAL1808 ne peut pas être cochée. Son « fini quand » exige qu'« aucune consigne ne dise « cliquez » ni « double-clic » sur un écran tactile ». Trois consignes de tracé de toit restent des consignes de souris au doigt (déjà présentes dans la base, non traitées par la suite) :
  - `apps/web/src/scripts/roofPro11/mapDraw.ts::flyToCenter` (l. 1618) : après le choix d'une adresse, sans toit, elle affiche `t.clickCornersToClose` (« Cliquez les coins de votre toit. Double-cliquez pour fermer… »). C'est l'étape 1 de l'état vide.
  - `mapDraw.ts::undoLastPoint` (l. 1410) : revenu à 0 coin, même `t.clickCornersToClose`.
  - `frontend/src/features/calepinage/atelier/coque/etapes/EtapeToit.jsx::ASTUCE_AJOUT` : la bulle « Nouveau pan » de l'atelier dit « Cliquez … double-cliquez pour le fermer ». Elle ignore `auDoigt()`, pourtant défini dans le même fichier (l. 31-34).
  Comment le voir : au doigt, taper une adresse dans l'atelier, puis lire la pilule d'état. Ou bien « Ajouter un pan ».
## Facultatif
- ACAL1808 : le rayon de 14 px (28 px de diamètre) est juste pour un doigt. Un toucher un peu à côté pose un 5ᵉ coin collé au premier au lieu de fermer. « Terminer le tracé » reste dit en secours, c'est bien.
- Jumeaux hors périmètre ACAL1808 : les consignes d'obstacle (`obstaclesUi.ts::LIBELLE_MODE`, « Cliquez les sommets… double-clic pour fermer ») et `captureBoot.ts` (`t.traceOutline`, « Double-cliquez pour fermer ») au doigt. `roof-tool-pro.ts` est hors périmètre par le texte de la tâche.
- ACAL1831, « longueur non calculée » quand un côté a plusieurs tronçons : le serveur les mesure un par un mais ne sert pas de total. Mieux vaudrait « à renseigner » (texte de la tâche).
- ACAL1193 : le commit compte 24 contrôles visibles pour une clause de 22 au plus. La tâche reste NON FINIE ; le texte doit être amendé par décision, pas par la lane.
- ACAL1193 : un pli fermé n'a plus ses lignes dans le DOM, donc Ctrl+F ne les trouve plus. `Repliable` sert aussi au mode Expert.
- ACAL1831 : le PDF et la planche SVG écrivent déjà la section servie (`_section_txt`, schema_electrique.py:760 et 897). Écran et planche concordent quand les valeurs sont servies.
## Non vérifié
- Preuve en direct : planche v1 | v2 | réel, `mesurerEtapeOuverte`. Pour ACAL1808 : Chromium iPhone 13 au toucher natif (PA4) et `frontend/e2e/calepinage_tactile.spec.js` (Playwright, non lancé).
- Le délai de 240 ms et le double-tap (`touchend`) de `roof-tool-pro11.ts` en exécution réelle (lus seulement).
A REPRENDRE:
- B1 `EtapeSchema.jsx::Cables` : si `doc.calibres_masques` est vrai, dire la vraie cause (norme électrique non choisie, avec un lien vers les réglages). Ne dire « tracez les liaisons » que si rien n'est tracé. Ajouter un test sur ce document.
- B2 ACAL1808 : consignes au doigt dans `mapDraw.ts::flyToCenter` et `::undoLastPoint` (passer par `consigneTrace(…, pointeurTactile(window))`) et dans `EtapeToit.jsx::ASTUCE_AJOUT` (lire `auDoigt()`). Un test « au doigt » par consigne.
