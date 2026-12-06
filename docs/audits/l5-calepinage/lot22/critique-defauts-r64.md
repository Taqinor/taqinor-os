# Critique du pli `defauts-r64` (lot 22) — 06/12/2026

Critique en lecture seule, branche `dev-lot22`, contre le code réel (diffs `git show <sha>` + appelants relus).
Ce qui a tourné : `npx vitest run src/features/calepinage/SchemaUnifilairePanel.test.jsx src/features/calepinage/electrique/VerdictElectrique.test.jsx`
-> `Test Files 2 passed (2) / Tests 181 passed (181)` ; `npx vitest run src/features/calepinage/electrique/Raccordement.test.jsx`
-> `Tests 36 passed (36)` ; `python -m flake8` sur les 6 fichiers Python touchés -> uniquement des E501 (aucune
config flake8 trouvée dans le worktree, donc longueur 79 par défaut ; aucune autre classe d'erreur).
Django absent (`python -c "import django"` -> `ModuleNotFoundError: No module named 'django'`) : AUCUN test Python n'a tourné.

## Verdicts

| commit | verdict | résumé |
|---|---|---|
| 5ba094734 | partiel | le 500 est fermé dans tous les chemins ; l'écran titre le motif « Conception non conforme » (constat 1) |
| 7580a10d3 | ok | libellés servis au lieu des clefs ; vitest vert |
| 123db61eb | ok (réserve déclarée) | le refus sous le champ nomme le champ ; le toast global reste dérivé de la clef (déclaré non corrigé) |
| fc23b233a | ok | « Déséquilibre entre les phases » = libellé du contrat ; vitest vert |
| fe0f54603 | ok | vignette = bouton qui ouvre `PlancheSchema` en grand ; vitest vert |

## Constats

1. **ÉCART (5ba094734) — « aucun panneau posé » affiché sous le titre « Conception non conforme ».**
   Le nouveau motif est rangé dans `bloquants` (`backend/django_core/apps/calepinage/services/sld.py:1049-1054`,
   `schema_du_calepinage`). Le front titre TOUT `bloquants` « Conception non conforme »
   (`frontend/src/features/calepinage/SchemaUnifilairePanel.jsx:26`, `LISTES`), et `MotifsSchema` sert aussi
   l'étape Schéma de l'atelier (`frontend/src/features/calepinage/atelier/coque/etapes/EtapeSchema.jsx:157`).
   Résultat à l'écran : « Conception non conforme / aucun panneau n'est posé sur ce calepinage… ». Rien n'est
   non conforme : rien n'est posé. Même patron déjà traité pour les manquantes (`titreManquantes`,
   `SchemaUnifilairePanel.jsx:20-22`, « Onduleur à désigner ») mais pas pour ce motif.
   Preuve : `grep -n "non conforme" frontend/src/features/calepinage/SchemaUnifilairePanel.jsx` ->
   `26:  { cle: 'bloquants', titre: 'Conception non conforme' },` ; `grep -n MotifsSchema .../EtapeSchema.jsx` -> `157`.
   Attendu : un titre qui dit le fait (« Aucun panneau posé » / « Rien à dessiner ») pour `MOTIF_SCHEMA_SANS_PANNEAU`
   et `MOTIF_SCHEMA_SANS_CHAINE`.

2. **ÉCART mineur (5ba094734) — la phrase du refus DXF/PDF accuse une « caractéristique devinée ».**
   `services/sld_export.py:146-151` (`_refuser_si_empeche`) colle à tout motif : « Aucun fichier n'est produit — un
   DXF d'aspect officiel bâti sur une caractéristique devinée est un défaut invisible. » Pour « aucun panneau
   posé », rien n'est deviné : la seconde moitié du 409 explique une autre faute. Le champ (`schema`) et le motif
   sont justes (pas de « : » dans le motif, `sld.py:592-595`). Preuve : `sed -n 110,151p .../sld_export.py`.

3. **Vérifié — 5ba094734 ferme le 500 dans tous les appelants.** `grep` des appelants de `schema_du_calepinage`,
   `_dessin_du_calepinage`, `document_electrique_du_calepinage`, `_refuser_si_empeche` :
   GET/POST `views/schema.py:153` (POST -> `enregistrer_edition_sld` -> `_dessin_du_calepinage`, porte `sld.py:522`) ;
   DXF `sld_export.py:177` ; PDF `sld_export.py:386-387` ; annexe/dossier `rapport/electrique.py:255-262` ;
   rapport `rapport/__init__.py:747-760` (avant : l'exception était attrapée et `str(erreur)` —
   « 'NoneType' object has no attribute 'chaines' » — partait comme motif DANS le rapport ; désormais motif nommé) ;
   `selectors.py:1051-1066::schema_electrique_du_calepinage` (try/except -> `None`, désormais `None` sans exception),
   lu par `apps/ventes/electrical_service.py:1796::_chaines_du_calepinage` (le devis garde alors ses chaînes : pas
   de PDF de devis cassé). `bordereau_calepinage.py:58` (jumeau `resultat_electrique_complet`) est gardé par
   `if not noyau` (l.38). La porte ne bloque aucun dessin légitime : toutes les `Conception` dessinables ont
   `resultat` ET `entree` (`chaines.py:1079-1080`), le régime micro est filtré avant (`micro_seul`).

4. **Vérifié — « `schema_unifilaire_svg` non exposé » est exact.** `apps/ventes/selectors_calepinage.py:275` :
   `if entree is None or resultat is None: return None` ; la voie `devis=` délègue à
   `electrical_service.rendre_schema_du_devis` (conception du devis, indépendante de `sld.py`). Aucun appelant hors
   la ré-exportation `apps/ventes/selectors.py:40,1756` (`grep -rn schema_unifilaire_svg apps core` hors tests).

5. **Tests Python 5ba094734 — lus comme la CI, NON exécutés.**
   `test_acal_dossier_schema_natif.py::SchemaIndisponible::test_aucun_panneau_pose_le_schema_le_dit_sans_500` :
   imports présents (`Calepinage`, `bloc_schema_unifilaire` l.23-26), fixtures réelles de `BaseConceptionReelle`
   (`self.company/lead/module/onduleur/api`, `test_acal_sld_conception_reelle.py:61-83`), champs d'entrée admis
   (`CHAMPS_ENTREE`, `electrique.py:394`), URL = `URL` de `test_api_liste.py:47` + `schema-unifilaire.dxf/`/`.pdf/`
   (cf. `url_dxf`), `company` du calepinage = celle du client de test. Chemin : `concevoir_par_pan` sans pan ->
   `Conception(pans=(), …)` sans manquante (`chaines.py:1054-1057`), `bloquants_nommes` rend `()` sur
   `resultat None` (`electrique.py:2137`), `_nommer_module_pose` rend la conception telle quelle (`entree None`).
   Plausible vert ; non prouvé. `test_calx235_sld_dxf.py::CablageEffectifTest::test_aucun_panneau_pose_refus_nomme_jamais_le_noyau`
   (SimpleTestCase, mêmes fiches que `_conception`, patch de `electrique.conception_du_calepinage` lu à l'appel) :
   plausible vert, non exécuté. Les deux doublures modifiées (l.213-215, l.529-534) ajoutent `resultat`/`entree` :
   c'est le nouvel invariant, pas un affaiblissement (les assertions sont inchangées).

6. **Vérifié — 123db61eb.** `_texte_saisi` est appelé pour les 5 champs avec la clef nue
   (`raccordement.py:1289-1307`), `_titre` lit `INTITULES_SAISIE` qui porte désormais les 5 clefs
   (`raccordement.py:91-110`) : pas de `KeyError`. Libellés = écran (`Raccordement.helpers.js` : « Source de la
   limite », « Source du cos φ », « Justification du plafond », « Justification du soutirage », « Dispositif qui
   limite l’injection »). Test `test_calx205_contrat_raccordement.py::LimitationInjectionTest::test_refus_d_un_texte_nomme_le_champ_de_l_ecran`
   lu : `PREFIXE_CHAMP = 'raccordement.'` (l.1161), apostrophe U+2019 identique, « provenance » absent des deux
   phrases ; plausible vert, NON exécuté. `test_api_raccordement.py:268-281` (NUL -> 400, clé nommée) n'asserte
   pas le texte : reste vert. Réserve déclarée par le commit : le toast global passe par
   `frontend/src/lib/apiError.js:93-96::libelleChamp` (clef reformée, pas le libellé d'écran) — D-ACAL-228
   incomplet sur ce chemin, connu et non traité ici.

7. **Vérifié — 7580a10d3, fc23b233a, fe0f54603.** Diffs relus ; tests vitest verts (ci-dessus).
   `libellesCodesVerdict.json::desequilibre_phases` = `contract_samples/calepinage_raccordement.json:60` =
   `services/raccordement.py:84`. `PlancheSchema` accepte `balisage` (`SchemaUnifilairePanel.jsx:74`) ;
   `Dialog/DialogContent/DialogTitle` exportés par `ui/index.js:49`.

8. **ROUGE CI PROBABLE : aucun trouvé.** `grep` de « Équilibrage entre les phases », « La provenance contient »,
   « La provenance doit être », « Libellé — », « caractère interdit (caractère » dans `frontend/src`, `frontend/e2e`,
   `backend/django_core/{apps,core}`, `apps/web/src` : seules occurrences = les nouveaux tests (négatifs). Aucun
   `.snap`. Aucun test existant ne fait GET/DXF/PDF de schéma sur un calepinage sans pan (seuls les deux nouveaux
   tests ont `'zones': []`) : pas d'ancien 500/200 attendu. Seule spec e2e citant le schéma
   (`ci-site-mt-recette.spec.js:173-178`) vise `/ventes/schema-unifilaire/`, non touché.

## FACULTATIF

- 7580a10d3 : deux blocs de même titre (groupes d'onduleurs identiques `onduleur`/`onduleur#2`, CALX238) donnent
  deux champs « Libellé — <même titre> » ; la clef les distinguait. Ajouter le repère ou un rang en cas de doublon.
- 5ba094734 : dans le rapport d'étude, le motif « … posez les panneaux à l'étape Panneaux, puis enregistrez le
  calepinage » est une consigne d'atelier imprimée dans un document (même patron que les manquantes existantes).
- fe0f54603 : la vignette garde `overflow-x-auto` ; un glisser horizontal au doigt pourrait ouvrir la fenêtre au relâcher (hypothèse, non vérifiée).

A REPRENDRE: 5ba094734
