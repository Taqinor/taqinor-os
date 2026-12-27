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
