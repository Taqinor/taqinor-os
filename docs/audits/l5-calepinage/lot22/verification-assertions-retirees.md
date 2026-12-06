# Lot 22 : vérification des assertions retirées

SHA figé : `483e07a505ce6e0e2c3a24d7a5a38b2cb7349aa9`, diff `git diff origin/main...SHA`.

Méthode : 164 fichiers de test touchés ont été passés en diff -U0. J'en ai extrait les 171 lignes d'assertion retirées (assert*, expect, toHave*, assert.*), plus 103 autres lignes retirées (tests renommés ou supprimés, aides). Chaque bloc a été relu avec le test au SHA et le code produit.

## Compte par classe (en blocs)

- **ALIGNÉ : tout le reste.** Ces retraits suivent une décision ou une réécriture voulue :
  - messages où une clé technique est remplacée par un libellé, avec `assertNotIn` sur la clé (D-ACAL-228, ACAL1654) ;
  - ACAL700, R81, D-ACAL-194 (le cas « signé avant » garde l'ancien dessin), Q-a et Q-b ;
  - champs passés en texte (`toHaveValue` reçoit une chaîne) ;
  - plusieurs tests sont renforcés :
    - `zones.test.ts` recalcule l'écart au lieu de lire la clé injectée ;
    - `test_acal_verdict_unique` ne compare plus une constante à elle-même ;
    - `test_acal_annee_moyenne` vérifie ligne par ligne ;
    - `optimizer` est vérifié à 400 Wc.
- **DÉPLACÉ : 1.** `frontend/src/features/calepinage/production/PanneauProduction.test.jsx:751-754` : la valeur « pluriannuel » est vérifiée dans `production/BandeauProvenanceProduction.test.jsx:368` (`ligneDe('Mode météo')`), même commit 063695683.
- **AFFAIBLI : 1** (détail ci-dessous).
- **Hors critère, non compté : 1.** `frontend/src/features/calepinage/budget.test.mjs:89` : `MODULE_BUDGET_KB` passe de 202 à 400 par décision D-ACAL-244 (« aucune taille n'est un critère »). C'est une borne relâchée par décision, pas un affaiblissement.

## AFFAIBLIS

1. `backend/django_core/apps/calepinage/tests/test_acal_garde_publication.py:212`
   - Test : `Garde::test_derogation_sans_calepinage_approuver_403`.
   - Commit : 857446b79, « lot22 (refus en clair, D2) ».
   - Avant : `assertEqual` sur la phrase entière du refus 403 de dérogation électrique.
   - Après : `startswith('Dérogation réservée aux approbateurs')`, plus l'absence de la clé `calepinage_approuver` et de tout identifiant en `snake_case`.
   - Ce qui n'est plus vérifié : la fin de la phrase (le geste à faire), qui peut changer ou disparaître sans que le test casse.
   - Produit au SHA (`apps/calepinage/views/calepinages.py:1246`) : la phrase complète est encore servie (« … : demandez à quelqu'un qui a le droit d'approuver un calepinage de la poser. »). Le comportement est donc vrai ; seule l'égalité exacte est devenue un préfixe.

AFFAIBLIS: 1 backend/django_core/apps/calepinage/tests/test_acal_garde_publication.py:212
