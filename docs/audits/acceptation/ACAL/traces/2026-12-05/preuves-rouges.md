# Preuves rouges ACAL1670 et ACAL984 (lane lot12/preuves-ci)

Méthode : un `git worktree` complet sur l'ancien commit n'a pas pu être extrait (Windows,
extraction de plus de 20 min sans fin). À la place, dans le worktree de la lane, les SEULS
fichiers de production sous test ont été ramenés à l'ancien commit avec `git checkout <ancien> -- <fichiers>`,
le test ACTUEL a été lancé, puis les fichiers ont été restaurés (`git checkout HEAD -- <fichiers>` ; arbre propre).
Lanceur : `py -3.13 lancer.py <module>` depuis `backend/django_core` (lancer.py : `manage.py test` avec un faux `weasyprint`).

## ACAL1670 — f2f2348ec (annee_moyenne.py + courbe_charge.py de f2f2348ec)

Commande : `git checkout f2f2348ec -- backend/django_core/apps/calepinage/services/annee_moyenne.py backend/django_core/apps/calepinage/services/courbe_charge.py`
puis `py -3.13 lancer.py apps.calepinage.tests.test_acal_annee_moyenne.GardeAnneeMoyenneTest`.
(Les trois étapes `etapes/autoconsommation|batterie|hors_reseau` de f2f2348ec ne sont pas rejouables sous le test actuel :
`ImportError: CLE_TAUX_CONCEPTION` ; elles sont restées à l'état actuel.)

```
FAIL: test_deux_annees_identiques_publient_les_nombres_d_une_annee
AssertionError: 17520.0 != 8760.0 within 87.60000000000001 delta (8760.0 difference) : consommation : total_kwh
AssertionError: 21024.0 != 10512.0 within 105.12 delta (10512.0 difference) : charge à venir : total_kwh
AssertionError: 3028.0 != 1514.0 within 15.14 delta (1514.0 difference) : énergie écrêtée : (energie_ecretee_kwh)
FAIL: test_la_charge_a_venir_et_l_ecretage_sont_bien_compares
AssertionError: 3504.0 != 1752.0 within 35.04 delta (1752.0 difference)   (charges[0].kwh_an)
Ran 3 tests in 2.014s
FAILED (failures=4)
```

Sur HEAD le même test : `Ran 3 tests ... OK`.

## ACAL984 — 684d77f02 (planche.py, export_dxf.py, documents/plan_cablage.py de 684d77f02)

Commande : `git checkout 684d77f02 -- backend/django_core/apps/calepinage/services/planche.py backend/django_core/apps/calepinage/services/export_dxf.py backend/django_core/apps/calepinage/services/documents/plan_cablage.py`
puis `py -3.13 lancer.py apps.calepinage.tests.test_cal171_planche.CroisementDesDocumentsTest apps.calepinage.tests.test_acal_compte_surfaces_pose_partout.UneSurfaceNEstComptee1FoisTest`.

```
ERROR: test_cal171_planche (unittest.loader._FailedTest.test_cal171_planche)
ImportError: Failed to import test module: test_cal171_planche
ImportError: cannot import name 'coins_du_module' from 'apps.calepinage.services.planche'
Ran 2 tests in 0.002s
FAILED (errors=1)
```

Limite : la sortie est rouge par IMPORT (le helper `coins_du_module` d'ACAL601 n'existe pas sur 684d77f02), pas par
une assertion d'emprise. Les mesures d'emprise du défaut d'origine restent celles de `T1/rejeu/mesure_docs.py`.
`UneSurfaceNEstComptee1FoisTest` (compte « une fois »), lancée seule sur les mêmes fichiers anciens, est VERTE (`Ran 1 test OK`) :
le comptage 42 + 176 ne dépend pas de ces trois fichiers ; il n'est pas rouge sur 684d77f02 par ce moyen.
