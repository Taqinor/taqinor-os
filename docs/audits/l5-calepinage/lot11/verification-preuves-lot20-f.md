# Vérification des preuves R35 (lot 20-f), 2026-12-05

Vérificateur indépendant, lecture seule. Lu : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R35.md` et ses pièces (`C:/dev/taqinor-pile-revue/tmp/preuves/R35/`). Rouvert pour les clauses déjà vues : R5, R14, R21, R24, R27, R28, R30, R32, R33, R34 (lignes de trace) et les pièces R24/a495.out, R24/a495b.out, R24/495_01_sans_source.png, R27/a572_495.out, R32/578_6_portee_videe.json, R34/901_02_ligne_raison.png. Texte entier relu : PLAN_AUDIT_CALEPINAGE l. 924 (495), 1086 (527), 1132 (578) ; PLAN_AUDIT_TRANSVERSE l. 922 (901). Code lu dans la pile servie (`C:/dev/taqinor-pile-revue/code-555d628df`, nommé par `code-courant`). Décisions : D-ACAL-182, D-ACAL-183. Aucun test lancé. Aucun montant ni nom de client ici.

## Verdicts

| Tâche | R35 annonce | Verdict | Motif court |
|---|---|---|---|
| ACAL527 | PROUVÉE | COCHABLE SANS RÉSERVE | « non relevé » et « Aucun écart mesurable » vus ; le bandeau de 512 est conforme au texte |
| ACAL578 | PROUVÉE | NON COCHABLE | 48 vu (écran = API) ; le motif « portée entre pieds non saisie » n'est toujours pas servi quand aucun pan n'a de portée |
| ACAL901 | cas batterie PROUVÉ | COCHABLE AVEC TEST NOMMÉ | relais du verdict batterie vu à l'écran ; « batterie incompatible » n'est pas une clause distincte ; seule « autre société » reste au test |
| ACAL495 | NON JOUÉE | NON COCHABLE | l'entrée `polygone` en lecture seule n'est jamais vue ; D-ACAL-182 permet de l'écrire |

## ACAL527 : COCHABLE SANS RÉSERVE (trace principale preuves-R35.md ; aussi R34, R32, R30, R5)

Clause par clause :
- Bandeau « n écarts », `role=status`, en tête, s'ouvre au clic : R5 (« 3 écarts », replié, s'ouvre au clic), R30, R34 (408).
- Tableau Visite / Dessin / Écart et légende à deux sources : R30 `a527.out` ; R35 `527_512_tableau.png` (légende « visite validée le … · Pente : saisie en degrés · Longueur : contour tracé … »).
- Orientation côte à côte sans écart : « Orientation sud 180° — » (R35 `527.out`, 511 et 512).
- `ecart: null` ⇒ « non relevé » : R35 512, API `{"mesure":"pente","visite":null,"dessin":15,"ecart":null,"motif":"non relevé"}`, écran « Pente — 15° non relevé » (`527_512_tableau.png`, ouvert par moi).
- Aucune ligne coloriée : `527.out` toutes les lignes `bg rgba(0,0,0,0)`, même couleur de texte.
- Sans écart ⇒ « Aucun écart mesurable avec la visite » : R35 511 (pente 15/15/0°, longueur 10/10/0 m, largeur 6/6/0 m), `527_511_tableau.png` ouvert par moi.
- Texte ≥ 12 px, cible ≥ 44 px : R32 (14 px), R35 `h: 44`.
- Preuve en direct (visite 22°, pan 15°) : R5 / R30 / R34.

Question posée : le bandeau « Aucun écart mesurable » sur 512, avec la pente « non relevé ». **Conforme, pas un défaut.** Le texte dit « sans écart le bandeau dit … » et ne règle pas le cas mixte. Le code servi `frontend/src/features/calepinage/atelier/RepriseVisite.jsx::EcartsAvecVisite` (l. 121-126) ne compte que les écarts numériques non nuls. Il ne réserve « Comparaison à faire à la main » qu'aux lignes qui ont une valeur de visite (`l.visite != null`, ACAL1411). Une mesure absente de la visite n'est donc pas mesurable, et le mot « mesurable » est exact. La ligne « non relevé » reste lisible dans le tableau. (Remarque en option ci-dessous.)

## ACAL578 : NON COCHABLE

Vu :
- **12 tables × 4 = 48.** Les tables sont calculées par le moteur, pas écrites à la main comme en R21 : `g578.mjs` l. 18-19 enregistre par l'écran, puis lit `poseSurfaces[].engine.tables.length` = 12. `578_bom_12.json` : « Pieux » `quantite: 48`, `manquant: null`. L'écran Fixation (`578_11_onglet_fixation_12.png`, ouvert) affiche « Pieux … 48 u ». Écran = API. C'est aussi la preuve en direct PA2.5.
- Entraxe non saisi ⇒ `None`, avec le manquant qui nomme l'entraxe : R28 c3, R32 `578_0`.
- 12 modules, pas de 1,15 m, portée de 2,4 m ⇒ 7 pieds : R32 `578_4`.
- 15 poteaux d'ombrière (entraxe et section saisis) : R32 `578_2` / `578_6`.
- Document à plusieurs pans dont l'un a une portée : « Portée entre pieds non saisie sur le(s) pan(s) « Zone 1 » (porteeEntrePieds) … », d'après la ligne de trace R21. Je n'ai pas ouvert les pièces R21.

**Défaut produit confirmé, toujours servi.** Quand aucun pan n'a de portée, `R32/578_6_portee_videe.json` rend, pour « Pieds chassis » : `quantite: null`, `manquant: "Grandeur « pieds de châssis (portée entre pieds saisie sur le pan) » illisible sur le document."`. Cause, dans le code servi :
- `backend/django_core/apps/calepinage/services/fixation.py::_grandeur_pieds` l. 252-253 rend `None, None` ;
- `::_lignes_de_fixation` l. 496-498 retombe alors sur « illisible sur le document ».

Le Then exige un motif qui NOMME le champ, avec l'exemple « portée entre pieds non saisie ». Le texte servi dit « illisible » et contient « saisie » : il décrit mal la cause, et c'est le cas de tout projet neuf. Le fichier servi et celui de ce worktree sont identiques (même taille, 36861 octets ; diff de `_grandeur_pieds` vide). Le correctif n'est donc servi ni par la pile ni par cette branche. Je n'ai pas vérifié la branche qui le porterait.

Le test `test_calx359_bom_fixation.py::…::test_sans_surface_ni_portee_les_six_bases_inchangees` (l. 373-380) n'affirme que `assertIn('portée entre pieds', ligne['manquant'])`. Le libellé de la grandeur contient déjà cette sous-chaîne : le test passe donc sur le texte fautif. Il est trop faible.

Tranche : la clause se rejoue sur la pile, et ce rejeu échoue sur le code servi. Un test nommé ne peut donc pas la porter (D-ACAL-183 ne vaut que pour une clause qui ne se rejoue pas).

Geste :
1. Faire servir par la pile un code qui contient le correctif.
2. Rejouer `R32/578_6` : vider la portée de tous les pans.
3. Lire « Portée entre pieds non saisie … » dans `bom-fixation/` ET dans l'onglet Fixation.
4. Le correctif doit aussi renforcer l'assertion l. 380 (« non saisie »).

## ACAL901 : COCHABLE AVEC TEST NOMMÉ

Vu :
- **Incompatibilité déclarée ⇒ verdict avec raisons.** `R34/901_02_ligne_raison.png`, ouvert par moi : ligne « Compatibilité du matériel — Incompatible », triangle ambre, bouton « Régler dans Électrique ». La bulle donne la raison : fenêtre de tension, Isc cumulé > maxi de l'entrée MPPT. C'est la preuve en direct PA2.5 via ACAL906.
- **Réserve relayée telle quelle** : R14, « Compatible sous réserve » avec la raison Imp > courant admissible.
- **Matériel inconnu ou fiche manquante ⇒ inconnu, avec le champ nommé** : R14 (matériel non désigné), R30 `a901d` (panneau sans Voc).
- **Batterie donnée ⇒ verdict batterie ↔ onduleur relayé** (R35) :
  - Batterie 1161 : `h4.out` `ctl1161` `info` « Non vérifiable », cause « tension nominale inconnue (fiche technique sans « tension nominale (V) ») — complétez la fiche pour trancher ». Cette phrase ne sort QUE de `apps/ventes/compatibilites.py::verdict_batterie_onduleur` (l. 448-452), relayé par `selectors_calepinage.py::compatibilite_du_materiel` (l. 737-742). À l'écran : `901_hv_ligne_deplie.png` et `901_hv_raison.png`, ouverts, la ligne et sa bulle portent la même cause.
  - Batterie 1072 : `ctl1072` `ok` « Compatible » (API).

Capture `901_ok_ligne.png`, ouverte : la ligne « Compatible » n'y est PAS lisible. Le repli est fermé : « Autres contrôles — 5 bons · 1 pour information ». Le décompte passe de « 4 bons · 2 » (batterie HV) à « 5 bons · 1 », ce qui est cohérent avec l'API, mais ce n'est pas une lecture de la ligne. Aucune clause n'exige de voir « Compatible » à l'écran : la clause est le relais, et il est vu.

Le cas « batterie incompatible » est-il une clause ? **Non.** Ici, je m'écarte de lot20-e.
- Le « fini quand » exige « une incompatibilité déclarée rend un verdict avec ses raisons ». Le cas panneau ↔ onduleur la tient (R34).
- Le Then, pour la batterie, exige que le statut soit « RELAYÉ tel quel … de `verdict_batterie_onduleur` ». Le relais `relayer()` (l. 727-729) ne contient aucune branche propre à un statut, et `pret_a_envoyer.py::controle_compatibilite` (l. 1098-1105) traite les deux verdicts de la même façon.
- Un statut batterie relayé avec une raison propre à la batterie est vu. Un « incompatible » batterie suivrait exactement le même chemin.

Clause qui ne se rejoue pas : « autre société ⇒ inconnu ». La pile n'a qu'une société.

Test nommé, lu et existant (même contenu dans le worktree et la pile) : `backend/django_core/apps/calepinage/tests/test_compatibilite_materiel_servie.py::CompatibiliteDuMaterielTest::test_autre_societe_ou_id_inconnu_inconnu` (l. 58-64). L'onduleur d'une autre société y donne `inconnu`, avec « onduleur introuvable dans le catalogue de la société ».

## ACAL495 : NON COCHABLE

Déjà vu, sur d'autres traces :
- **Refus sans source**, sous le champ « Source » : `R24/495_01_sans_source.png`, ouvert, message rouge sous le champ Source.
- **Refus sans largeur**, sous le champ : R27 `a572_495.out`, testid `acal495-erreur-largeur_m` dans le bloc « Largeur de la bande (m) ».
- **Bande créée avec sa source.** `R24/a495.out` `zt_apres` contient l'entrée `genre: "bande"`, sans clé `forme`, avec `largeur_m 1.2`, `cote nord` et sa source.
- **Proposée par l'atelier et posée** : `options` dans « Gabarit réglementaire », puis `exclusionZones` portant la source (`R24/a495b.out`). Supprimée ensuite par l'écran. C'est la preuve en direct PA2.3.
- **Aller-retour à l'identique de l'échantillon `coupe_feu`** : clause de contrat, invisible à l'écran. Elle est portée par `ReglagesGabaritsObstacle.test.jsx` (l. 51, 60, 139 : `toEqual(SERVI.coupe_feu)`) et par `test_modeles_zones.py` (l. 73).

Jamais vu : « une entrée de genre `polygone` s'affiche en lecture seule (« contour tracé dans l'atelier »), supprimable, jamais éditée ici ». R33 et R35 se sont arrêtées faute d'écriture. Le code servi la rend :
- `ReglagesGabaritsObstacle.jsx` l. 231 : le texte ;
- l. 236 : `acal495-modifier-<clé>` ;
- l. 238 : `acal495-supprimer-<clé>`.

Question posée : écrire `zones_types` est-il permis ? **Oui.** D-ACAL-182 (réponse `modifier_librement`) couvre « le catalogue et les réglages société » sur la pile, avec un instantané pris avant. R24 l'a fait : `zt_avant "{}"`, création, puis suppression. Le refus de R35 vient d'une consigne de passe (un seul relecteur écrit les réglages à la fois, cf. l'en-tête de R24), pas d'une décision. La clause se rejoue, donc aucun test nommé ne la remplace.

Geste :
1. Avec l'autorisation d'écrire de la passe, faire `GET parametres/` et sauvegarder `zones_types` (`{}` en R35 `h7.out`).
2. Faire un `PUT zones_types` avec `{poly_r: {libelle, nature: "INTERDITE", genre: "polygone", sommets: [[0,0],[1,0],[0,1]], source}}`.
3. Ouvrir Réglages › Calepinage › Zones réglementaires et lire « … — contour tracé dans l'atelier ». Constater l'absence de Modifier (pas de `acal495-modifier-poly_r`) et la présence de Supprimer.
4. Supprimer, puis relire : `zones_types` doit valoir `{}`. Capture à chaque étape.

## Non couvert

- Aucun test lancé : les tests nommés sont lus, pas exécutés.
- Pièces R21 non ouvertes : cas à plusieurs pans de 578.
- Captures R24 `495_03` et `495_04` non ouvertes. Je me suis fié à `a495.out` et `a495b.out`.
- Branche portant le correctif de `_grandeur_pieds` non localisée.
- Capture `527_511_bandeau.png` non ouverte (le bandeau est visible sur `527_511_tableau.png`).

## Remarques en option (hors verdict)

- **527 / ACAL526** : sur 512, la visite dit « Toit plat : oui » alors que le pan dessiné est à 15°. La pente sort « non relevé » et le bandeau dit « Aucun écart mesurable ». C'est exact, mais l'utilisateur peut croire la pente comparée. Le calcul relève d'ACAL526, hors périmètre de 527.
- **901** :
  - la ligne « Non vérifiable » est cachée dans le repli « Autres contrôles » ;
  - la cause ne dit pas que la fiche à compléter est celle de la batterie ;
  - pour clore le doute, on pourrait rejouer une batterie incompatible (tension nominale hors plage, catalogue modifiable). Ce rejeu est utile, il n'est pas exigé.
- **578** : les en-têtes de la nomenclature sont coupés en milieu de mot (« COMP OSANTE », « QUAN TITÉ »), visible sur `578_11`.
- **R35** : 513 et 516 restent avec des surfaces parasites (objets de test de R35).

## Listes finales

- COCHABLES SANS RÉSERVE : ACAL527 (trace principale `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R35.md`, avec R34, R32, R30, R5).
- AVEC TEST NOMMÉ : ACAL901 = `backend/django_core/apps/calepinage/tests/test_compatibilite_materiel_servie.py::CompatibiliteDuMaterielTest::test_autre_societe_ou_id_inconnu_inconnu`. Trace principale `preuves-R35.md`, avec R34 (ligne orange), R30 et R14.
- NON COCHABLES :
  - ACAL578 : servir le correctif sur la pile, puis rejouer « portée vidée sur tous les pans » et lire « Portée entre pieds non saisie » dans l'API et l'onglet Fixation ;
  - ACAL495 : écrire une entrée `polygone` dans `zones_types` (avec sauvegarde), puis voir la lecture seule, l'absence de Modifier et la suppression ; restaurer.
- Défauts produit confirmés :
  - `backend/django_core/apps/calepinage/services/fixation.py::_grandeur_pieds` (l. 252-253) et son repli dans `::_lignes_de_fixation` (l. 496-498) : « illisible sur le document » au lieu de « portée entre pieds non saisie » ;
  - test trop faible : `backend/django_core/apps/calepinage/tests/test_calx359_bom_fixation.py::…::test_sans_surface_ni_portee_les_six_bases_inchangees` (l. 380).
