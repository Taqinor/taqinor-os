# L5 onboarding — état des lieux (lu sur origin/main@8b8099a44, code seulement, rien exécuté)

Régime : **MIXTE** — promesses servies 1, partielles 9, absentes 4 sur 14 → P = 5,5/14 = 39 %.

## Ce qui existe
- `backend/django_core/apps/onboarding/` : `OnboardingChecklistItem` (clé, libellé, `roles_cibles` = NOMS de rôles,
  `event_key`, `masque_pour` société), `OnboardingProgress` (user, fait/ignoré), `ProductTourStep` (tour, sélecteur,
  texte), `TourProgress` (vu, issue). Routes `progress/`, `tours/`, `items-masques/`, export/import des textes CSV.
  8 items par défaut et 6 tours (devis, leads, factures, chantiers, stock, dashboard) écrits EN DUR dans
  `services.py`, re-semés par migrations à la main (0002, 0005, 0006, 0008).
- Événements qui cochent seuls : `devis_sent/accepted`, `facture_payee`, `intervention_completed` (`receivers.py`).
- Front (aucune bibliothèque de tour, tout maison) : `WelcomeMoment.jsx` (une fois, localStorage),
  `OnboardingCoachmarks.jsx` (par niveau normal/responsable/admin, ancres `data-coach` dans la barre latérale),
  `ProductTour.jsx` + `productTours.js`, `PremiersPasWidget.jsx` (tableau de bord), `DemarrageWizard.jsx`
  (`/onboarding/demarrage`), `OnboardingBanner.jsx` (3 étapes société, sans filtre de rôle),
  `offlinesync/OnboardingTerrain.jsx` (3 astuces terrain en dur), réglages `parametres/OnboardingSection.jsx`.
- RH : check-list d'intégration (XRH4, migration 0041) — module `rh` PARQUÉ, sans écran.
- Création d'un employé : `pages/admin/UsersManagement.jsx` → `POST /users/` ; « changer le mot de passe à la
  première connexion » est une case, éteinte par défaut ; aucun choix d'accueil sur cet écran.
- Rôles : `apps/roles/permissions_registre.py` (150 codes déclarés ; Commercial 41, Technicien 34, Directeur 147) ;
  front `useHasPermission`, `module.config.jsx` (`roles` + `perm`).
- Propriétaire : unité « parametres » (`docs/plans/PLAN_AUDIT_PARAMETRES.md`) ; ce plan dit que les écrans d'accueil
  n'ont PAS été couverts par son audit. Groupe NTDMO (PLAN_CRM_VENTES) : 9 cochées, 0 ouverte.

## Défauts lus dans le code (à confirmer à l'écran)
- Les sélecteurs semés des tours (`[data-tour="devis-marche"]`, `leads-kanban`…) n'existent sur AUCUN élément du
  produit (seulement dans `ProductTour.test.jsx`) : les étapes ciblées n'ont rien à éclairer.
- `OnboardingBanner` montrerait « Invitez un membre » à un Commercial (pas de filtre de rôle).
- Le rejeu des tours est sous `/parametres`, fermé aux rôles de base.
- Cinq mécanismes d'accueil distincts, trois mémorisés dans le navigateur seulement (perdus en changeant d'appareil).

## Promesses (14)
| # | Promesse | État | Preuve |
|---|---|---|---|
| 1 | Le Directeur accorde ou non l'accueil à chaque employé | ABSENTE | `onboarding/models.py` (interrupteurs société seulement) |
| 2 | Parcours choisi par le rôle | PARTIELLE | `roles_cibles`, `services.py` |
| 3 | Parcours propre au Commercial | PARTIELLE | 2 items |
| 4 | Parcours propre au Technicien | PARTIELLE | 2 items + 3 astuces `aideTerrain.js` |
| 5 | Accueil à la première connexion | SERVIE | `WelcomeMoment.jsx` (par navigateur, générique) |
| 6 | Changement de mot de passe forcé | PARTIELLE | case à cocher, éteinte par défaut |
| 7 | Visite guidée à l'écran | PARTIELLE, cassée | aucune cible `data-tour` |
| 8 | Les étapes se cochent par le vrai travail | PARTIELLE | 3 événements |
| 9 | Reprise d'un appareil à l'autre | PARTIELLE | progrès serveur ; accueil et bulles en localStorage |
| 10 | Rejouer ou passer à tout moment | PARTIELLE | rejeu sous `/parametres` |
| 11 | Le Directeur voit l'avancement de chacun | ABSENTE | seul un % agrégé |
| 12 | Une fonction nouvelle ajoute seule son étape | ABSENTE | listes en dur, dérive constatée (0008) |
| 13 | Le contenu suit les droits réels de la personne | ABSENTE | nom de rôle / niveau seulement |
| 14 | Marche au téléphone | PARTIELLE | `ProductTour` s'ancre en bas ; `OnboardingTerrain` |

## Patrons à imiter pour « chaque fonction déclare son morceau »
`core/platform.py` + `core/platform_coverage.py` + `core/tests/test_platform_coverage.py` (manifeste par app, test
qui refuse un trou nouveau) ; `module.config.jsx` ramassés par `import.meta.glob` ; `scripts/check_ecrans_atteignables.py`
(garde statique : modèle pour « chaque ancre déclarée existe »).
