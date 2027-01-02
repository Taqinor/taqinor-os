# L5 accueil + approbations — inventaire du tour 0 (01/01/2027)

**Régime : EXISTANT · L5 · origin/main@6376250dd** — les deux écrans existent et servent leurs promesses
(`pages/home/HomeMenu.jsx` 633 lignes, 65 tests ; `pages/approbations/ApprobationsPage.jsx` 1 052 lignes, 21 tests ;
agrégateur `reporting/approbations.py`). La demande (« le meilleur sur fonctions, facilité, beauté ») change le fond
de l'accueil : EXISTANT en mode étrangleur pour toute refonte (le neuf derrière un interrupteur, l'ancien gardé).

## Tour 0 — ce qui est mesuré
| Point | Résultat |
|---|---|
| Poste (conteneur cloud) | 4 cœurs, 15 Go, 58 Go libres ; ni Docker ni base : aucun test serveur ici, la CI juge |
| Claims | **non prises** : ce conteneur ne pousse que des branches (403 sur `refs/plan-claims/*`) — voir `ETAT.md` |
| CI de `main` | verte sur 6376250dd (run 53146017935) |
| WebKit | absent ici (Chromium seul) : parcours iPhone sous WebKit = poste |
| Quota | illisible depuis le cloud (outil du poste) |
| Réseau | `WebFetch` ne lit que `github.com` et `www.microsoft.com` — voir `ETAT.md` et `recherche/` |
| Autres campagnes | `l5-pp/*` (paramètres, portail, documents), `l5-reporting/campagne`, `l5-sav/campagne` : aucune ne touche les fichiers de ce périmètre au 01/01 (diff contre `main` lu) |

## La carte (détail, faits sourcés `fichier::symbole`)
- **Accueil** : `inventaire/I1-accueil.md` — atterrissage par rôle (§1), 14 éléments de l'écran (§2), 20 tuiles et
  la matrice par rôle (§3), 9 sources de badge (§4), états/téléphone/clavier (§5), tests (§6), décisions (§7),
  propriétaires (§8), coût d'interaction des métiers 1 et 2 (§9), 10 défauts (§10).
- **Approbations** : `inventaire/I2-approbations.md` — 11 accès (§1), 4 sources + demandes ad hoc + délégations
  avec qui décide côté serveur (§2), 15 gestes (§3), états/téléphone (§4), 13 routes et propriétaires (§5), tests
  (§6), décisions (§7), métier 3 (§8), 17 défauts (§9).

## Ce que l'inventaire établit, en clair
1. **L'accueil est un lanceur d'applications, pas un « aujourd'hui ».** Il ne dit à personne ce qui l'attend :
   ni approbations, ni relances en retard, ni argent. Seules exceptions : la visite du jour à démarrer (bandeau),
   « Tâches du jour » (Directeur et Administrateur seulement), la carte de prise en main (téléphone seulement).
2. **Métier 1 (commerciale, le matin)** : 2 clics, 2 écrans pour arriver à ses relances ; l'accueil ne dit pas
   quoi faire d'abord ; le chiffre de la tuile CRM est le total des leads actifs de la société, pas les siens.
3. **Métier 2 (directeur)** : environ 7 clics et 6 écrans pour savoir ce qui a besoin de lui (approbations par la
   cloche, retards par CRM, argent par le tableau de bord), avec retour à l'accueil entre chaque.
4. **Métier 3 (directeur, téléphone, 6 approbations)** : 12 touchers + le motif, 6 envois et 8 rechargements ;
   après chaque décision l'écran se recharge et remonte en haut ; il ne peut voir l'objet que pour une réquisition
   liée à un chantier (et arrive sur le chantier, pas sur la demande) ; aucune annulation d'un toucher par erreur.
5. **Les chiffres des tuiles ne sont pas des compteurs de choses à faire** : le serveur prend « la première tuile
   numérique positive » de chaque app — des kWc décimaux (Ventes), une dépense en MAD (Publicité), une note sur 100
   (Administration avancée) — affichés sans unité. Ils sont à l'échelle de la société pour tout rôle qui les reçoit,
   commerciale comprise (contraire à D-ALEC-2).
6. **La boîte d'approbations promet plus qu'elle ne fait** : la suppléance n'a aucun effet sur la file ; les
   demandes ad hoc ne sont ni dans la file ni dans les compteurs ; tout compte interne voit toutes les lignes et
   les boutons, puis reçoit un refus au toucher ; deux liens de relance mènent à « page introuvable ».

## Propriétaires des fichiers (registre `docs/ownership.yml`)
`pages/home/**`, `lib/apps/**` → plan `deploy` · `pages/approbations/**`, `apps/automation`, `apps/notifications` →
plan `parametres` · `reporting/approbations.py`, `reporting/reports.py`, `reportingApi.js` → plan `analyse` ·
fournisseurs de badges → `lead` (crm, visites), `devis` (ventes), `acquisition` (publicité), `securite` (adminops,
`core/platform.py`), `taches`. Un changement chez un fournisseur de badge = une ligne de tâche chez son
propriétaire, jamais une édition depuis cette campagne.
