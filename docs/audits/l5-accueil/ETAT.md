# L5 Accueil + Approbations — état du chantier (à lire EN PREMIER)

Dernière écriture : 01/01/2027 par la session cloud « accueil » · branche `l5-accueil/campagne`.

## Reprendre ici
- Tour 0 en cours : inventaire, tri, recherche (tour 1) lancés.
- **Claims : NON prises depuis le cloud.** `scripts/plan_claims.py claim` échoue ici : ce conteneur ne peut pousser
  que des branches (HTTP 403 sur `refs/plan-claims/*`, essai du 01/01/2027). À prendre par le poste pour cette
  campagne : `file:frontend/src/pages/home/HomeMenu.jsx`, `file:frontend/src/pages/approbations/ApprobationsPage.jsx`,
  `file:docs/audits/l5-accueil`, avec `--owner cloud-accueil/l5-accueil/campagne`.
