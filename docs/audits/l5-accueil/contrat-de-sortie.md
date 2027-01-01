# Contrat de sortie — accueil + boîte d'approbations (go-deep L5) — BROUILLON du 01/01/2027

Brouillon écrit par la session cloud, AVANT tout relecteur. Les seuils sont des valeurs de départ. Ce contrat ne
devient ferme qu'après (1) les décisions H1-H11 du fondateur et (2) la ligne de base mesurée à l'écran par le poste
(K6, K7 : les chiffres « aujourd'hui » viennent d'une lecture du code, pas d'un écran).

En-tête
- Demande, d'après le brief de la campagne : rendre l'accueil et la boîte d'approbations les meilleurs sur trois axes
  jugés séparément — fonctions, facilité, beauté.
- Régime : EXISTANT (étrangleur pour la refonte de l'accueil), lu sur `origin/main@6376250dd` ; niveau : L5.
- Écrans dans le périmètre (liste fermée) : (1) accueil `/apps` (`pages/home/HomeMenu.jsx`) ; (2) boîte
  `/approbations` (`pages/approbations/ApprobationsPage.jsx`), onglets File, Demandes libres, Délégations.
  Écrans CENTRAUX : l'accueil du Directeur ; la File au téléphone.
- Hors périmètre (signalé, jamais touché) : les écrans des modules qu'ouvrent les tuiles ; `/dashboard` ; la cloche ;
  la barre latérale ; `ged/ApprobationPage.jsx` ; `/publicite/approbations` ; les fournisseurs de chiffres des autres
  modules (une ligne de tâche chez leur propriétaire).
- Références nommées : fonctions — page d'accueil par rôle de Business Central, page « demandes à approuver » de
  Business Central, liste d'activités d'Odoo, liste « à faire » de Jobber ; facilité — WCAG 2.2 ; beauté — proposées,
  **au choix de Reda, captures à faire au poste** : Things 3 « Today » (accueil), Linear « Inbox » (boîte au bureau),
  Spendesk ou Microsoft Dynamics (boîte au téléphone) + les maquettes de `maquettes/` une fois approuvées.
- Exigences qui font foi : `recherche/SYNTHESE-RECHERCHE.md` § 5 (38 : 28 retenues, 2 différenciateurs, 2 à poser, 6 rejetées).
- Appareils et vues : iPhone 390 × 844 tactile, bureau 1440 × 900 ; l'accueil est un écran nuit dans les deux thèmes
  (ODY33) ; la boîte en clair et en sombre.

## 1. Critères
| id | Axe | Critère | Seuil de sortie | Mesure (qui, comment) |
|---|---|---|---|---|
| K1 | tous | constats S1-S2 ouverts | 0 | registre |
| K2 | tous | constats S3 ouverts par écran | ≤ 3 par écran | registre |
| K3 | tous | corrections contre-vérifiées par un neuf | ≥ 85 % `ok`, 0 `regression` | registre |
| K4 | tous | rendement du tour par relecteur | ≤ 1/3 de celui du tour 1 | registre |
| K5 | fonction | parcours critiques de bout en bout (les 3 métiers : commerciale le matin, directeur à l'ouverture, directeur qui solde 6 approbations au téléphone) | 100 % verts, k = 3 | `frontend/e2e/acceptation/<g>.spec.js`, écrits après le premier rejeu prouvé |
| K6a | simplicité | Directeur : savoir ce qui l'attend (approbations, retards, visites, tâches) | 0 clic, 1 écran (aujourd'hui ≈ 7 clics, 6 écrans, lu dans le code) | relecteur, gestes comptés |
| K6b | simplicité | Commerciale : arriver sur ses relances dues | 1 clic depuis l'accueil (aujourd'hui 2) | idem |
| K6c | simplicité | Directeur, téléphone : solder 6 approbations (4 oui, 1 refus motivé, 1 examinée puis acceptée) | ≤ 9 touchers + le motif, 0 rechargement de page, 0 changement d'écran (aujourd'hui 12 touchers, 8 rechargements, 1 changement) | idem |
| K7a | beauté | tailles de texte par écran | ≤ 3 | script de mesure DOM (à écrire par le poste ; d'ici là : paires) |
| K7b | facilité | cibles tactiles des gestes de décision à 390 px | ≥ 44 × 44 px, 48 visés, séparées de 8 px ; toute autre cible ≥ 24 × 24 (A10) | idem |
| K7c | beauté | espacements | multiples de 4 px | idem |
| K7d | facilité | première ligne utile de la bande « À traiter » | visible sans défilement à 390 × 844 et 1440 × 900 | idem |
| K8 | beauté | paires contre la référence nommée | ≥ 6 sur 10 préférées ou à égalité | 2 relecteurs aveugles |
| K9 | accessibilité | violations automatiques (axe de la CI) ; contraste 4,5:1 texte, 3:1 contrôles ; focus visible ; aucun geste de glissement obligatoire | 0 | spec a11y + liste clavier |
| K10 | données | chiffres servis : `kpi-federes/?vue=badges`, `approbations-en-attente/`, `attention-summary/` | goldens inchangés, sauf corrections voulues NOMMÉES ci-dessous | goldens à enregistrer par une lane de figeage sur `6376250dd` (pas encore fait : ni Django ni base dans le cloud) |
| K11 | serveur | critique adverse du diff | 0 bloquant (sécurité, cloisonnement société / compte, perte de données) | une critique neuve par lot fusionné + la finale |
| K12 | L5 | reste estimé | rapporté seulement | — |
| K13 | justesse | tout nombre de l'accueil = la longueur de la liste qu'il ouvre, pour la personne connectée | écart 0 sur chaque rôle semé | test serveur + spec |
| K14 | justesse | toute ligne servie dans la File à un compte est décidable par ce compte | 0 réponse 403 au toucher | test serveur paramétré par rôle |
| K15 | fonction | la grille d'applications reste entière (E9) | par rôle : mêmes tuiles, même ordre, avant et après la refonte | test d'écran par rôle |
| K16 | justesse | l'accueil et la boîte distinguent « rien à traiter », « chargement » et « non chargé » (E6, E12) | 4 états différents ; une source en panne ne vide jamais l'écran | tests des états, chaque source en erreur à son tour |
| K17 | fonction | toute décision se défait, ou se confirme en nommant son effet (A4, A12, A18) | liste écrite par source, un test par cas | après H8 |

Corrections voulues de K10 (nommées) : lot 1 — le chiffre « Calepinages » passe de la clé `reporting` à la clé
`calepinage` ; `demandeur` d'une réquisition = son auteur ; `demandeur` d'une étape de circuit = l'initiateur ;
un fournisseur en erreur n'annule plus la réponse. Après H2/H3 : les chiffres non entiers et à l'échelle société
sortent des pastilles.

## 2. Plafonds
Formule de `L4.md` « Cost and stop ». Le quota n'est pas lisible depuis le cloud : k est fixé par le poste.
Budget de départ : 40 $ par écran, orchestrateur compris. Disjoncteur : 3 tentatives par constat.

## 3. Décisions de produit
Le lot posé au fondateur : `decisions-a-poser.md` (H1 à H11), à poser avec les maquettes.

## 4. Journal du contrat (ajout seulement)
- 01/01/2027, soir — recherche lue et contre-vérifiée intégrée : références proposées, K7b porté à 48 px visés, K15 à K17 ajoutés.
- 01/01/2027 — brouillon écrit ; K6 chiffré d'après `inventaire/I1` § 9 et `I2` § 8 (lecture du code).
