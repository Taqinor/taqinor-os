# Étude commerciale, « un panneau de trop » : mise de côté le 28/12/2026

**Ne pas construire, ne pas mettre dans un lot.** Décision du fondateur du 28/12/2026 : « garder le 1 kWh, retirer le commercial ». D-ACAL-381 (attendre une vraie liste chiffrée) tient toujours. Il faut d'abord la liste des devis touchés, sortie en production par l'orchestrateur.

## Ce que la contre-vérification indépendante a trouvé

Relevé de l'orchestrateur, que je n'ai pas rejoué ici.

- **La formule du comptage est juste** : 0 erreur sur 18 puissances × 3 000 panneaux, contre 5 252 avant.
- **(A) Régression, bloquante.** `ventes/domain/etude_ci.py` (vers les lignes 1927-1928) arrondit le kWc « avec batterie » en panneaux entiers de `catalogue['module']`. Ce module vient de `lire_catalogue_ci(company)`, sans le panneau du devis : c'est le plus puissant de la société, pas celui qui est vendu. Lignes en 585 Wc et catalogue en 715 Wc : 10 panneaux passent de 5,85 à 6,435 kWc (+10 %), 20 panneaux gagnent 3,9 %. Au-delà de 2 % d'écart, la synthèse ne sert plus la production.
- **(B)** `_relire_verdict_toit` compare strictement des contenances rangées à 2 décimales aux nouvelles, à 3 décimales : « Taille limitée par le toit » peut disparaître au recalcul d'un devis existant.
- **(C)** Aucun niveau de règles en commercial et industriel : un devis envoyé que l'on modifie repasse par la nouvelle formule. `VERSION_MOTEUR` n'est pas montée. Le jumeau de `revision_visite_ci.py:149-154` n'est pas corrigé.

## Où est le code

Rien n'est perdu, tout est dans l'historique de `lot93/cloud-a-serveur` : `edff3a385d` et `f59145ee29` (code et tests), `c3abcea112` (test « un devis parti relit son étude rangée »). Le retrait est `dfb8a0b21e`.

Pour les seuls fichiers commerciaux :

```bash
git diff dfb8a0b21e f59145ee29 -- backend/django_core/apps/ventes/domain/etude_ci.py backend/django_core/apps/ventes/domain/pose_dessinee.py backend/django_core/apps/ventes/tests/test_ciq109_production_ci.py backend/django_core/apps/ventes/tests/test_ciq119_rafraichir_ci.py
```
