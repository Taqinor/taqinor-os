# CRM partie 1, file serveur : journal des tâches faites

Ce journal porte les lignes cochées dont les gardes du dépôt ont besoin ; le cahier des charges est tenu par la session
locale et n'est pas sur `main`. Les preuves sont dans la description de chaque PR.

## Lot S03 : découper `crm/serializers.py`

- [x] L5F-016 — Exception C20 : FACADE backend/django_core/apps/crm/serializers.py::pii_masquee_pour car : cadence_messages.py et cadence_selectors.py, fichiers de la campagne « suivi » (lecture seule ici), l'importent encore par l'ancien chemin ; à retirer quand elle aura réorienté ses imports.

`serializers.py` ré-exporte aussi `LeadSerializer` (lu par `crm/webhooks.py` de la campagne « suivi », `records/tests.py`
et `core/tests/test_acal_same_company_fk_borne.py`). La garde ne le signale pas (symbole déplacé) : aucune exception
n'est posée pour lui. À retirer quand ces trois fichiers auront réorienté leur import.

## Lot S20 : une liste explicite des champs servis

- [x] L5F-065 — `LeadSerializer` sert une liste écrite de champs, identique à celle d'avant. Nouveau fichier car : `backend/django_core/apps/crm/tests_l5f065_champs_explicites.py` prouve la règle sur les deux classes sans base de données, et aucun module de test existant ne porte sur ce contrat.
- [x] L5F-066 — `ClientSerializer` : même liste écrite, même test.

## Lot S10 : contrôles de société écrits à la main (gel seulement)

- [x] L5F-033 (partie gel : la conversion elle-même n'est PAS faite) — le comportement actuel des quatre classes est figé par onze tests. Nouveau fichier car : `backend/django_core/apps/crm/tests_l5f033_portee_validateurs.py` porte un test par classe sur la vraie route, avec deux sociétés, et aucun module existant ne couvre ces quatre classes ensemble.

## Lot S24 : retrait de `TerritoireCommercial`

- [x] L5F-075 — Exception C20 : BASELINE_GROSSIT `scripts/exceptions_permanentes.yml` car : la migration `crm/0168_retire_territoirecommercial.py` ne contient que le retrait d'un modèle sans lecteur, approuvé par le fondateur le 27/12/2026 ; la garde des migrations destructives n'a pas d'autre issue qu'une entrée nominative.

## Lot « finir la liste des leads » (31/12/2026)

- [x] L5F-301 — les libellés des raisons de mise au Froid, serveur et écran, sont comparés en CI par `scripts/check_raisons_froid.py` : aucune garde de la même famille ne lit à la fois `apps/crm/models.py` et `frontend/src/features/crm/raisonsFroid.js`.
- [x] L5F-301 (son test) — Nouveau fichier car : `scripts/tests/test_check_raisons_froid.py` prouve que la garde rougit sur un libellé modifié d'un seul côté, et aucun module de test existant ne porte sur ce script neuf.
