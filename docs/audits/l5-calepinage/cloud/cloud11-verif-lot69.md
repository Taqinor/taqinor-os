# Vérification lot 69 — 16 tâches non cochées de PLAN_AUDIT_CALEPINAGE.md

HEAD d67cd96d7d (= origin/main 235d6c3b2a + un rapport). Aucun fichier du dépôt modifié.
C = `backend/django_core/apps/calepinage/`, F = `frontend/src/features/calepinage/`.

## Ce qui a tourné (tout vert, aucun FAIL/ERROR)

| Lot de tests | Dernière ligne | Journal (scratchpad) |
|---|---|---|
| Backend sans base (311) | `Ran 311 tests in 16.415s` / `OK` | verif_nodb.log |
| Backend sans base, complément : `core.tests.test_agr116_conception`, `test_calx314_provenance_exports` | `Ran 60 tests in 2.289s` / `OK` | verif_nodb2.log |
| Backend AVEC base (235) : `SyncDevisEnvoyeCreeUneVersionTest`, `PublierDevisTest`, `EcartDevisTest`, `ProductionPerimeeParUneSaisieTest`, `FraicheurListeEtResultatTest`, `test_calx390_budgets_requetes`, `test_acal_resync_annonce`, `OnduleurRangeDeLaListeTest`, `test_acal_materiel_electrique` | `Ran 235 tests in 305.472s` / `OK` | verif_db.log |
| Front, 6 fichiers | `552 passed` | verif_front.log |
| Front, `atelier/PanneauOptimiser.test.jsx` | `54 passed` | verif_front2.log |
| Front, `SchemaUnifilairePanel`, `BlocCalepinageDevis`, `ToitureDesign.acalResyncRefus` | `163 passed` | sortie de session |

Réserve : le gabarit `test_erp_db` était encore en migration (815 migrations). La base `test_verif` a donc été créée par Django SANS migrations (`MIGRATION_MODULES` neutralisé dans `scratchpad/verif69/settings_verif69.py`, tables créées depuis les modèles, extensions ajoutées à la main). Les tests prouvent le code, pas les migrations.

## Verdicts

| Tâche | (a) test nommé | (b) code | (c) clauses | (d) verdict |
|---|---|---|---|---|
| ACAL2144 | vert | `C/services/etapes/thermique.py::appliquer` l.410 | incomplète + champ nommé, et résultat identique avec coefficient : exécutées | TENUE PAR TEST EXÉCUTÉ |
| ACAL2146 | verts (back avec base, front) | `C/services/devis.py::resynchroniser_devis` l.1749, `_version_creee` l.1939 | envoyé intact, V2 brouillon, calepinage et variante suivent, annonce avant, nom + lien, signé refusé : exécutées. Contrat partagé : voir écart 5 | TENUE PAR TEST EXÉCUTÉ |
| ACAL2149 | vert (base) | `C/management/commands/lister_devis_deux_productions.py::Command` | lecture seule + liste : exécutées. « montrée au fondateur » : non tenue, non testable | PARTIELLE |
| ACAL2150 | vert | `C/services/ecart_devis.py::_ecart_devis_et_motif` l.44 | exécutée | TENUE PAR TEST EXÉCUTÉ |
| ACAL2152 | verts | étapes, `electrique`, `chaines`, `troncons`, `models.py` | exécutée, par `test_calx141_contrat_cascade.py::TextesServisDesEtapesSansMajusculeTest` et `AucuneInsistanceDansLesTextesServisTest` | TENUE PAR TEST EXÉCUTÉ |
| ACAL2153 | vert | `C/data/profil_depart.json` | exécutée (liste fermée) + lue en entier : seuls des titres de source restent en anglais | TENUE PAR TEST EXÉCUTÉ |
| ACAL2154 | back verts ; front vert mais dans un autre fichier | `C/services/export_dxf.py::dxf_porte_les_chaines` | exécutées | TENUE PAR TEST EXÉCUTÉ |
| ACAL2155 | les 4 verts | `C/services/equipements.py::conception_en_recalcul` l.520 | câblage, schéma, DXF : exécutées. « Prêt à envoyer ? » ne dit pas « provisoire ». « sauf le plan de pose » : lu seulement | PARTIELLE |
| ACAL2156 | 3 verts | `C/views/sorties.py::_inventaire_des_sorties` | exécutées | TENUE PAR TEST EXÉCUTÉ |
| ACAL2158 | verts | `core/pompage/conception.py::_fr` l.33 ; `C/services/rapport/pompage.py::_note_point_au_dessus` l.242 | exécutées (virgule : `core/tests/test_agr116_conception.py`) | TENUE PAR TEST EXÉCUTÉ |
| ACAL2160 | verts | renvoi : `core/calepinage/pans_poses.py::_NOM_ECRAN_SURFACE` ; `F/atelier/PanneauOptimiser.jsx::poserSurLeChamp` | devis et champ au sol : exécutées. Autre surface : écart 6 | TENUE PAR TEST EXÉCUTÉ (cas du « Given ») |
| ACAL2161 | back : le nom n'existe pas, remplaçants verts ; front vert | `C/services/rapport_ombrage.py::html_carte_de_chaleur` l.497 | exécutées. `RapportOmbrageApiTest` (stockage d'objets) non lancé | TENUE PAR TEST EXÉCUTÉ |
| ACAL2162 | verts | `C/services/planche_pan.py` | exécutées | TENUE PAR TEST EXÉCUTÉ |
| ACAL2163 | vert | `F/atelier/coque/etapes/EtapePanneaux.jsx` | ouverture et rechargement (simulé) : exécutées | TENUE PAR TEST EXÉCUTÉ |
| ACAL2173 | aucun cas neuf dans `test_api_liste.py` sur les requêtes ou la file ; ils sont dans `test_calx390_budgets_requetes.py`, verts | `C/services/lecture_liste.py::_perimee_sans_jugement`, `C/services/devis_apercu.py::onduleur_retenu_a_ranger` | 50 lignes sans file ni composition : exécutée. « moins de 5 s sur la pile de revue » : non mesurée | PARTIELLE |
| ACAL2170 | exécuté en CI, ROUGE | `frontend/e2e/calepinage-mesures-hauteurs.spec.js:71`, plus en `test.fixme` | aucun passage vert trouvé | PARTIELLE |

Total : 12 TENUE, 4 PARTIELLE, 0 NON FAITE.

## Écarts

1. ACAL2170 — la preuve demandée ne peut pas arriver telle quelle. La tâche exige « vert au job e2e de la PR », mais ce job ne lance pas ce spec : `.github/workflows/ci.yml` l.2469-2513 liste ses fichiers et `calepinage-mesures-hauteurs.spec.js` n'y est pas (0 occurrence dans les journaux des deux shards du run 51642689426, PR 1731). Seul le job nocturne `e2e-full` le joue. Run 51560465653 (24/12, c18d34dc4a) : ✘ sur ce cas, à `amorcerSession` (l.32, titre « Mes applications » introuvable en 30 s), donc avant toute mesure. Les 5 derniers runs nocturnes sont en échec (seul celui du 24/12 a été lu). Cause commune probable à 60 échecs du même run, non cherchée.
2. ACAL2170 — mesure plus faible que la tâche : « garde sa hauteur » est vérifié par « hauteur > 0 » seulement. Le bas des noms de mois est bien comparé à la fenêtre et au pied.
3. ACAL2155 — « Prêt à envoyer ? » dit « Désigné, conception en recalcul » (`C/services/pret_a_envoyer.py` l.995), jamais « provisoire » comme l'écrit le « fini quand ». Le test nommé par la tâche fige pourtant ce libellé : texte de tâche contradictoire, à trancher. Les trois documents portent bien « Provisoire — conception en recalcul ». Le plan de pose (`C/services/planche_pan.py`) ne lit pas la fonction ; aucun test trouvé pour cette exception. Le DXF de pose, lui, porte la mention (test vert).
4. ACAL2173 — deux points du texte ne sont pas ce que fait le code :
   - la liste ne lit pas l'onduleur rangé. `CLE_ONDULEUR_RETENU` n'est lu que par `devis_apercu.py`, `devis_retenu.py`, donc jamais par `lecture_liste.py`. Un onduleur désigné changé périme la ligne (test a3) ; un onduleur qui serait retenu autrement (catalogue, lead, batterie) la laisse « non vérifiée », avec la date du calcul (choix écrit en tête de `lecture_liste.py`, tests a6, a16, a18) ;
   - « les simulations anciennes retombent sur le calcul actuel, une fois » : non, une ancienne version de calcul est dite périmée sans recomposer (test a20).
   Aucun ancien chiffre n'est présenté comme à jour. Le temps « 0,10 à 0,12 s » de `CLOUD7-TRI.md` n'est affirmé par aucun test.
5. ACAL2146 — contrat partagé à moitié tenu. Le test backend n'affirme que les CLÉS de `version_creee` (`test_api_sync_devis.py` l.203), pas l'exemple. Le test front nommé (`BoutonDevis.test.jsx` l.1017) écrit sa réponse à la main ; l'exemple est importé par d'autres tests, verts : `BlocCalepinageDevis.test.jsx` l.285, `ToitureDesign.acalResyncRefus.test.jsx` l.330.
6. ACAL2160 — optimisation refusée sur une ombrière ou une façade : « Reportez l'inclinaison et l'azimut dans l'onglet de cette surface » (`PanneauOptimiser.jsx` l.292), sans étape ni mode. Hors du « Given » (surface sans puissance de module), mais le titre dit « ou qu'une optimisation est refusée ».

Textes de tâche à corriger (le code est bon) :
- ACAL2154 : le cas front est dans `F/SchemaUnifilairePanel.test.jsx`, pas dans `PanneauDocuments.test.jsx`.
- ACAL2160 : `constat_module_du_pan_introuvable` ne porte pas le renvoi, c'est `_NOM_ECRAN_SURFACE`.
- ACAL2161 : `test_legende_imprimee_avec_les_stops_de_l_image` n'existe pas ; le remplaçant est `test_une_seule_echelle_celle_imprimee_dans_l_image`.
- ACAL2162 : « PAS ENCORE fusionné » est périmé, code et tests sont sur main.
- ACAL2170 : « en `test.fixme` » est périmé.
- ACAL2173 : les cas neufs sont dans `test_calx390_budgets_requetes.py`.

## Preuves à l'écran encore dues
- 2144 : simulation sans coefficient, lien vers le champ. 2146 : devis envoyé, annonce, V2, ouverture, même réponse de l'assistant.
- 2149 : liste jouée sur une copie des données réelles, montrée au fondateur. 2150 : calepinage à écart nul.
- 2152, 2153 : détail d'une perte, références des réglages. 2154 : carte DXF avec et sans affectation.
- 2155 : documents ouverts pendant un recalcul. 2156 : onglet Documents. 2158 : écran et PDF du pompage.
- 2160 : provoquer chaque refus et suivre le renvoi. 2161 : rapport avec carte récente, puis carte ancienne.
- 2162 : PDF regardé à l'œil. 2163 : ouverture puis vrai rechargement.
- 2170 : Résultats Guidé 1440 × 900. 2173 : page de 50 lignes chronométrée, bureau puis 390 × 844.

## Non couvert
Aucun écran ouvert, aucune pile de revue ; e2e lu, jamais lancé ; `RapportOmbrageApiTest` non lancé ; migrations non jouées ; cause de l'échec nocturne non cherchée ; aucun appel PVGIS lancé volontairement.
