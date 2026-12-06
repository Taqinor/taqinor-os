# Critique : plis reprise-restes et reprise-chaleur2 (lot 22)

Lecture seule à SHA figé `6c2a9e8ac` (garde de services lancée sur la tête `b923f6e47`). Django n'est pas installé sur ce poste : aucun test Django n'a tourné. Les verdicts reposent sur la lecture du code, sur des scripts Python purs (`thermique.py` chargé avec des imports remplacés par des bouchons) et sur un essai Node v24 de `apps/web/src/lib/enrichment.ts`.

## Verdicts par commit

| Commit | Verdict |
|---|---|
| 0fce82dcb | sans réserve (jumeaux non revérifiés au-delà du diff) |
| 5ed1b6afe | sans réserve |
| ab066d33f | **à reprendre** (1) |
| dc2c00ad8 | sans réserve |
| 9c8dee876 | sans réserve |
| a7c561737 | sans réserve |
| 3244013b5 | **à reprendre** (2 à 6) |
| 05ffb8e8a | sans réserve (le type booléen de `enAttente` n'a pas été vérifié) |

## Constats

1. **ab066d33f : une surface servie par l'outil est jetée sans message par le serveur.**
   - Fichiers : `apps/web/src/scripts/roofToolShared.ts:21` (`ecrireSurfaceDuToit` écrit la surface inclinée), `apps/web/src/lib/enrichment.ts:47` et `:68` (`ROOF_AREA_MAX`, la plafond est appliqué sans avertir).
   - Cas : une projection entre environ 86 600 et 100 000 m² sur un toit à 30°. Le champ affiche alors plus de 100 000 m², et le test du commit l'impose lui-même (`apps/web/tests/contactPrefillW110.test.ts:150` `toBeGreaterThan(100_000)`).
   - Essai Node : « pente 30 : lf-area=109697 -> enrichment={} ».
   - Effet : la demande arrive au CRM sans surface de toit, et personne n'est prévenu. Avant le commit, le champ restait vide et disait pourquoi.
   - À faire : borner la valeur écrite, ou aligner le plafond serveur, puis dire le refus.
2. **3244013b5 : un jumeau oublié.** Le motif rangé dans `cascade.a_renseigner.lignes[].motif` (`services/a_renseigner.py:113-124`, construit à `simulation.py:1377`) ne passe pas par `en_clair`. Pourtant il est affiché tel quel à l'écran (`frontend/src/features/calepinage/production/ResultatIncomplet.jsx:337`). Un ancien résultat montre donc encore « chassis », « facade », « integre ». Même trou pour `entree.couverture.texte` et `pans_omis[].motif` (`services/chaine_pertes.py:798-855`), sur les résultats de l'ère dev.
3. **3244013b5 : le nom de ligne faux de main n'est pas réparé.** Les écarts de origin/main écrivaient `type_pose`, et non la ligne réellement utilisée. `en_clair` les traduit mot à mot, ce qui donne « la ligne « châssis » … écartée » : cette ligne n'existe pas, la vraie est Pose libre. Il peut aussi rester « None ». L'essai sur les formes de main laisse visibles « None », « south », « eastwest » et « flat » (`etapes/thermique.py:130` : `MOTS_POSE` ne les connaît pas).
4. **3244013b5 : le calcul d'aujourd'hui émet encore une clé technique.** `ligne_absente` (`etapes/thermique.py:115` et `:479`) porte la `family` brute. Essai : `mention_dite({'provenance':'fiche','ligne_table':{'code':'ligne_absente','pose':'south'}})` → « … Aucune ligne « south » … ». C'est contraire à la règle « aucune clé technique dans un texte affiché ».
5. **3244013b5 : des livrables deviennent périmés sans que rien n'ait changé (déduit de la lecture, non exécuté).** La réécriture au service (`services/electrique.py:1643-1647`, `_simulation_servie`) touche les blocs `cascade` et `ombrage`. Or ces blocs sont hachés par `services/empreinte_livrable.py:68-80`. Toute version remise dont la mention rangée a l'ancienne forme (le cas courant, avec la correspondance « (D-ACAL-84) ») passe donc `perimee=True` dans `documents/versions_document.py:196-245`, sans aucun changement d'entrée. Même chose pour `DossierReglementaire.genere_empreinte` (`models.py:1375`). Je n'ai pas vérifié si d'autres plis du lot 22 font déjà basculer ces empreintes.
6. **3244013b5 : la garde CI échoue.** Commande : `PYTHONIOENCODING=utf-8 python scripts/check_services_appeles.py`, sur la tête `b923f6e47`. Résultat : « ECHEC : 3 fonction(s) … SANS aucun appelant », pour `etapes/thermique.py:144 dire_la_ligne_table`, `:182 en_clair` et `:196 mention_dite`. Ces trois fonctions sont introduites par 3244013b5 et n'ont d'appelants que dans leur propre module et dans les tests. La garde fait partie de `scripts/ci_guards.py`. À faire : préfixer ces fonctions d'un `_` ou les sortir de `__all__` (`thermique.py:263`), ou bien brancher `en_clair` sur le jumeau du constat 2, ce qui lui donnerait un vrai appelant.

## Points vérifiés sans constat
- 9c8dee876 : `_bloc_ratio_dc_ac` (`electrique.py:3903` et `:3917`) garde la phrase d'alerte tant que la borne n'est pas franchie (nouveau cas 2,0/1,5). Les deux tests resserrés dans `test_elec_ratio_dc_ac.py` ajoutent des assertions (`len==1`, `seuil_alerte==1.5`) et n'en retirent aucune : ils ne sont pas affaiblis. Les messages de ratio ne font pas partie de l'empreinte.
- a7c561737 : le test appelle le vrai `motif_resultat_a_relancer`. Une retenue périmée met `reference_p50` à None, et les écarts suivent. Le chiffre du devis passe par `_simulation_servie`, qui était déjà gardé : aucun chiffre de devis envoyé ne change.
- dc2c00ad8 : seuls les lecteurs de documents passent par `rapport/electrique.py::motif_du_schema`. `sld.motif_sans_dessin` rend un motif unique, et la constante retirée n'a aucun autre importeur.
- 3244013b5 : `en_clair` est idempotent (essai : True). « D-ACAL-84 » disparaît du texte servi. Le `deepcopy` empêche toute écriture en base.

## Facultatif
- a7c561737 : le lecteur `lecture_liste.production_annuelle` reste hors du filtre (signalé par l'auteur).
- `apps/web/src/components/DiagnosticFormEnriched.astro:135` : le champ surface n'a pas d'attribut `max`, ce qui permettrait de dire le plafond dès la saisie.

A REPRENDRE: ab066d33f 3244013b5
