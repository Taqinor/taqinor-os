# Les écrans du suivi vus sur l'ERP d'essai — premier regard

Vu le 27/12/2026 sur l'ERP d'essai (code de `main`, société anonymisée), à 1440 × 900, compte Directeur. Les routes ont été
sondées pour quatre rôles. Un regard d'orchestrateur, pas une revue : la revue rôle par rôle reste à faire par un relecteur
neuf (le mot de passe des comptes de revue n'a pas pu être lu par cette session ; le navigateur était déjà connecté en
Directeur).

## Ce que servent les routes, par rôle (sonde du 27/12)
| Route | Commercial responsable | Commercial | Directeur | Technicien |
|---|---|---|---|---|
| `relance-etapes/?scope=today` | 200, 0 ligne | 200, 0 ligne | 200, 0 ligne | 403 |
| `relance-etapes/?scope=all` | 200, 393 lignes, 598 Ko, 3,7 s | 200, 146 lignes, 223 Ko | 200, 393 lignes, 598 Ko | 403 |
| `relance-etapes/controle/?jours=30` | 200, 4 commerciaux | 200, 1 commercial | 200, 4 commerciaux | **200**, vide |
| `cockpit-equipe/` | 200, aucune équipe | 200, aucune équipe | 200, aucune équipe | 200, aucune équipe |
| `leads/mesure-cadence/` | 200 | 200 | 200 | 403 |
| `leads/liste-froide/` | 200 | 200 | 200 | 403 |
| `relance-etapes/chaine-commerciale/` | 200 | 200 | 200 | 403 |
| `relance-etapes/cadences-echues/` | 400 sans `jours` | 400 | 400 | 403 |

À noter : la liste pèse 1,5 Ko par ligne (598 Ko pour 393 étapes) ; le Technicien reçoit 200 sur `controle/` et
`cockpit-equipe/` alors que le reste du suivi lui est fermé (réponse vide, à juger) ; `scope=today` rend 0 ligne alors que
l'écran affiche « Maintenant (393) » (l'écran lit le bloc `file`, pas `results`).

## Cockpit CRM (`/crm/cockpit`)
- Ordre réel à l'écran : en-tête et deux compteurs → « Contrôle du suivi » (bandeau « Action requise », replié) → trois
  cartes (Objectifs, ROI par source, SLA premier contact) → « Où en est la chaîne » (trois colonnes) → **« À faire
  aujourd'hui »**. À 1440 × 900 la file commence au troisième écran : deux défilements avant la première étape à traiter.
- La file : onglets Maintenant / Demain / 7 jours avec leur compte, « 0 traitée aujourd'hui · 393 restantes », un lien
  « 113 cadences échues à clore », filtres Tout / Appels / Messages / Tâches.
- Une ligne d'étape occupe environ 150 px : nom, « Message d'identité · responsable », quatre pastilles (plan, retard,
  canal, langue), six boutons (Appeler, WhatsApp, Reporter, Pièce reçue, Sauter, Fait), puis « Arrêter la cadence » sur une
  ligne à part. Quatre à cinq étapes visibles par écran pour 393 à traiter.
- Un nombre isolé en haut à droite de chaque ligne (65, 51, 48…) sans libellé : c'est vraisemblablement le score.
- Le bandeau du contrôle : « 364 étapes en retard, 5 tâches en attente (la plus ancienne depuis 15 jours ouvrés), 848
  premiers contacts hors délai » — sur la copie d'essai aucune tâche planifiée ne tourne, ces chiffres ne disent rien de la
  production.

## Suivi des relances (`/crm/relances`)
- Le titre de la barre haute dit « Clients » alors que l'écran est « Suivi des relances ».
- En tête, pour un responsable : « Vue d'équipe » (quatre tuiles, une barre par commercial, un graphique jour par jour) ;
  la liste des étapes commence sous la ligne de flottaison.
- Onglets Aujourd'hui + retard / Demain / 7 prochains jours / 7 derniers jours ; cases à cocher À faire, En retard, Faites,
  Sautées, Annulées (moteur) ; étapes groupées par jour d'échéance.
- Même ligne d'étape que le cockpit, avec en plus une pastille « En retard » qui répète « En retard · maintenant ».
- Un clic sur le nom de la fiche QUITTE la file pour `/crm/leads?lead=<id>` (la liste des leads se recharge) : pas de
  retour à l'endroit où l'on était.
- « Appeler » est grisé sans explication visible quand la fiche n'a pas de numéro (le motif n'est qu'en info-bulle).

## Cockpit d'équipe (`/crm/cockpit-equipe`)
- Sans équipe commerciale : une seule phrase, « Vous ne dirigez aucune équipe commerciale. », sans geste proposé. En
  production il n'y a pas d'équipe déclarée non plus si la sonde dit vrai (à vérifier en lecture) : cet écran est alors vide
  pour tout le monde.

## Premières frictions à porter à la maquette (à confirmer par la revue)
1. La file est loin sous le haut de page, sur les deux écrans.
2. Lignes hautes, six boutons répétés par ligne, peu d'étapes visibles ; aucun enchaînement « étape suivante ».
3. Quitter la file pour voir la fiche, sans retour.
4. Le contrôle et la vue d'équipe passent avant le travail du jour.
5. Aucun raccourci clavier visible pour Fait / Reporter / suivante.
