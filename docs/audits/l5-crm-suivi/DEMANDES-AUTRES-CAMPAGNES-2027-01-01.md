# Demandes écrites du suivi aux autres campagnes — 01/01/2027

Ces fichiers sont tenus par d'autres campagnes (baux `plan_claims` actifs) : le suivi n'y touche pas.

| Pour | Quoi | Pourquoi | Tâches du suivi bloquées |
|---|---|---|---|
| Ventes (`l5-ventes`) | Sélecteur groupé `montants_ttc_devis(devis_ids, company)` | Le montant du devis sur chaque ligne de la file, sans une requête par ligne | L5S-072, 140, 293 |
| Ventes (`l5-ventes`) | `domain/recouvrement.py:1127` : passer `ligne_controle=True` à `parquer_lead` ; raison écrite quand un devis expiré envoie au Froid (D16) | Toute mise au Froid écrit sa raison | L5S-090, 166, 263 |
| Paramètres (`l5-pp`) | D17 : heure des appels d'après devis ; questions du script réglables | Réglages décidés (D-SUIVI-1) | L5S-095, 196, 204 |
| Import de données | `dataimport/services.py` : `ligne_controle=True` à l'import en masse | Même règle | L5S-263 |
| Propriétaire de `dsr_provider.py` | La fonction attendue par L5S-266 | Voir DEMANDES-SERVEUR-3B.md, demande 3 | L5S-266 |
| Fiche | `leads_creation.py`, `import_odoo_leads.py` : `journaliser_mise_au_froid` après une création directe au Froid — OU confirmer l'accord L5S-270 / L5F-296 (aucune ligne à la création) ; retirer `_serie_jours_sans_retard` de `selectors.py` (D4) ; D9, D10, D11 | Voir DEMANDES-A-FICHE-2027-01-01.md | L5S-089 à 094, 100, 263 |
| Reda | Le geste réel de délégation (la liste à blanc est prête : commande `liste_a_blanc_delegation`) | Action sur les vraies données | L5S-214 |
