# Demandes écrites du suivi à la session « fiche » — 01/01/2027

Pour quand : dès le prochain lot serveur de « fiche » ; chacune bloque une tâche du suivi.

| # | Quoi | Pourquoi | Tâche |
|---|---|---|---|
| 1 | `views.py` `perform_update` : refuser le passage Signé → Froid | Il dés-accepte le devis et annule le chantier ; le suivi le refuse déjà en 409, la ceinture doit être côté fiche | B1 du contrôle |
| 2 | `leads_views.deleguer` : appeler `resoudre_fiches(user, de, corps)` puis passer `lead_ids=` à `apercu_delegation` et `deleguer_dossiers` | Sans ça la route ignore `lead_ids` et confierait tous les dossiers ; le service est prêt sur `suivi/serveur-suite` | L5S-096, 170 |
| 3 | Liste `crm/leads/` : lire `?owner=` comme `compteurs` | Voir les fiches ouvertes d'une personne, pas seulement ses retards | L5S-170 |
| 4 | `liste_froide` : `nombre` de 5 à 30, publier `dossiers` | Voir la liste avant de prendre | L5S-167 |
| 5 | `CadenceFrise` (workspace) : ne plus envoyer `rappel_heure` 09:00 quand rien n'est saisi (test `CadenceFrise.suivi_blocage.test.jsx:180`) | Le serveur replace un report sans heure à la première heure ouverte | report |
| 6 | Une fonction qui annule un passage au Froid (base : `defaire_parcage_du_froid`, `fiche_ecritures.py`) | Annuler partout | L5S-089 |
| 7 | Libellés `Lead.ParcRaison`, `raisonsFroid.js`, `BadgeParcage.jsx` : « Projet repoussé », « Trop cher pour lui », « Déjà équipé », « Injoignable après plusieurs essais » | Mêmes mots dans l'historique et dans le choix | N2 |
| 8 | `CadenceFrise.jsx` : retirer le mot « moteur » de « Annulée (moteur) » | Aucun mot interne à l'écran | SE26 |
| 9 | Les six phrases touche → étape (`agent_actions.py`, `fiche_ecritures.py`, `leads_socle.py`, `selectors_libelles.py`, `visites_views.py`) | Voir DEMANDES-SERVEUR-3B.md, demande 1 | L5S-273 |
