# Relecture adverse — lot25/documents-schema
Tête relue : 3318c88304 · base : origin/dev-lot25 2909ce1b8b · 15/12/2026.
Pendant la relecture, la branche a AVANCÉ à b11981b15a (ACAL1808, tactile). Ce commit n'est PAS relu.
Tâches visées : ACAL1193 (186b4f373a, plis fermés de « Prêt à envoyer ? »), ACAL1831 (3318c88304, câbles du Schéma).
## Exécuté
- vitest `EtapeSchema.test.jsx` + `PretAEnvoyer.test.jsx`, un seul appel : `Tests 56 passed (56)`.
- vitest, 6 autres fichiers qui montent GroupesPretAEnvoyer/PretAEnvoyer (VerdictElectrique, AffectationChaines, Rail, BandeauxCoque, BoutonDevis, PanneauDocuments) : `Tests 474 passed (474)`.
- eslint sur les 3 fichiers .jsx changés : aucune sortie, code 0.
- Mutant ACAL1193 : `useState(true)` dans `Repliable`. 1 rouge, celui du test ACAL1193 (tué).
- Mutant ACAL1831 : « longueur non calculée » vidée et `doc &&` retiré. 5 rouges dans EtapeSchema.test.jsx (tué).
- Pli : `git merge-tree` passe sans conflit avec la base et avec lot25/reprises-l, qui touche aussi GroupesPretAEnvoyer.jsx.
- Aucun golden ni `contract_samples` touché.
## Bloquant
B1. `EtapeSchema.jsx::Cables` (ACAL1831). La phrase et le bouton donnent une cause fausse dans le cas le plus courant hors de France.
  - La ligne « Sections et longueurs de câble : non calculées. Elles se déduisent des liaisons tracées dans « Cheminement & câbles » » et le bouton « Tracer les liaisons » s'affichent dès que `liaisons.dc` et `liaisons.ac` sont nuls.
  - Or le serveur les met à `None` d'office quand le gabarit est « standard » : `core/electrique/schema_electrique.py::_liaison` (`if masque or not du_cote`) et `apps/calepinage/services/sld.py::_document_electrique` (`standard=gabarit.standard`).
  - Le gabarit est « standard » dès qu'AUCUNE norme n'est choisie et que le pays n'est pas `fr` : `services/norme.py::norme_applicable` → `applicable: False`, puis `sld.py:212` `'standard': True`. C'est le cas d'une société marocaine qui n'a pas réglé sa norme.
  - Dans ce cas, les liaisons tracées ne changent rien. La vraie cause est celle de `BANDEAU_NEUTRE` (sld.py:126) : « aucune norme électrique n'est choisie — choisissez-la dans « Norme électrique » des réglages ». L'écran envoie l'utilisateur tracer des liaisons qui existent déjà.
  - Même phrase fausse quand chaque côté a plusieurs tronçons de sections différentes : `_liaison` renvoie alors section et longueur nulles alors que tout est tracé.
  - Le document sert `calibres_masques` (clé du contrat, schema_electrique.py:70 et 386) : l'écran peut lire la vraie cause sans nouvelle clé.
  - Le test ACAL1831 ne couvre que le cas « rien de tracé » (fixture `servir()`). Un document avec `calibres_masques: true` n'est pas testé.
## Facultatif
- ACAL1831, « longueur non calculée » quand le côté a plusieurs tronçons. Le serveur les a mesurés un par un ; il ne sert simplement pas de total. Il vaudrait mieux dire « non servie (plusieurs tronçons) » ou « à renseigner », comme le dit le texte de la tâche.
- ACAL1193 : le commit lui-même dit 24 contrôles visibles pour une clause de 22 au plus (« texte de la tâche à amender »). La tâche reste donc NON FINIE. La base de mesure doit être relevée par l'orchestrateur, et le texte amendé par décision, pas par la lane.
- ACAL1193 : un pli fermé n'a plus ses lignes dans le DOM. La recherche dans la page (Ctrl+F) ne les trouve plus. Le commit dit « Expert inchangé », mais `Repliable` sert aux deux modes.
- ACAL1831 : le PDF et la planche SVG (ACAL1507) écrivent déjà la section servie (`_section_txt`, schema_electrique.py:760 et 897) : l'écran et la planche concordent quand les valeurs sont servies.
## Non vérifié
- Preuve en direct : planche v1 | v2 | réel, fiches complètes, mesure `mesurerEtapeOuverte` (pas de pile).
- Le commit b11981b15a (ACAL1808), arrivé après la tête demandée.
A REPRENDRE:
- B1 `EtapeSchema.jsx::Cables` : quand `doc.calibres_masques` est vrai, dire la vraie cause (norme électrique non choisie, avec un lien vers les réglages) au lieu de « Tracer les liaisons ». Ne dire « tracez les liaisons » que si aucun cheminement n'est tracé. Ajouter un test sur un document `calibres_masques: true`.
