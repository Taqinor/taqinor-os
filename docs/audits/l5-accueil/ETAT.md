# L5 Accueil + Approbations — état du chantier (à lire EN PREMIER)

Dernière écriture : 01/01/2027 par la session cloud « accueil » · branche `l5-accueil/campagne`.

## Reprendre ici
- Tour 0 en cours : inventaire, tri, recherche (tour 1) lancés.
- **Claims : NON prises depuis le cloud.** `scripts/plan_claims.py claim` échoue ici : ce conteneur ne peut pousser
  que des branches (HTTP 403 sur `refs/plan-claims/*`, essai du 01/01/2027). À prendre par le poste pour cette
  campagne : `file:frontend/src/pages/home/HomeMenu.jsx`, `file:frontend/src/pages/approbations/ApprobationsPage.jsx`,
  `file:docs/audits/l5-accueil`, avec `--owner cloud-accueil/l5-accueil/campagne`.
- **Recherche : BLOQUÉE à la lecture des pages (01/01/2027).** L'environnement cloud de cette session (« Default »,
  réseau limité : `*.wikimedia.org`, `www.focusproject.ma`, `taqinor.ma`) refuse tout autre hôte : chaque `WebFetch`
  répond `ENOTFOUND` (essayé : linear.app, www.nngroup.com, www.odoo.com, help.asana.com, learn.microsoft.com,
  www.dolibarr.fr, community.hubspot.com, developer.apple.com…). `WebSearch` marche. Conséquence : les fichiers
  `recherche/R1…R8` du tour 1 ne contiennent que des points « extrait seul » — des PISTES avec leurs adresses,
  qui ne fondent aucune exigence (L5.md § 3 bis). Pas de maquette tant que les pages ne sont pas lues.
  L'environnement « taqinor-os » (liste d'hôtes de recherche déjà autorisés) existe mais la session ne peut pas
  y être déplacée (résumé trop long pour la carte d'accord) ; « Research open web » est sans restriction, donc
  seulement pour une session NEUVE. Pour débloquer : relancer la lecture depuis le poste, ou ouvrir la session
  cloud de cette campagne sur « Research open web », ou autoriser les hôtes dans « Default ».
