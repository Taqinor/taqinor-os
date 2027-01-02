**lot suivant liste prêt : 91fc6653b2**

À assembler avec `lot-3-serveur` à d9a403a54b au moins : L5F-115 et 188 lisent ses champs. Restent ouverts : L5F-064 (à mesurer sur l'ERP d'essai) et la moitié « fiche du lead » de L5F-115. L5F-178 et 176 tiennent maintenant ensemble (détail sous la table). Toutes les mesures sont locales, avec des leads inventés ; l'ERP d'essai n'a pas été joué.

| Tâche | Preuve | sha | État |
|---|---|---|---|
| L5F-064 | pause avant la recherche 250 → 150 ms ; rien d'autre à faire à l'écran (mesures sous la table) | d9c6fb9f52 | écran fait ; **temps du serveur à relever sur l'ERP d'essai** |
| L5F-115 | panneau client : les deux totaux tant que le devis n'est pas accepté, puis celui de l'option choisie ; test rouge puis vert, et vu sur le serveur d9a403a54b (36 300 et 54 300 MAD) | 91fc6653b2 | panneau client fait ; **`DevisTab.jsx:433` reste à la session fiche** |
| L5F-156 | `StageMover` : plus qu'un test, qui garde sa suppression, et deux commentaires d'autres modules (`pages/installations`, `pages/interventions`) | d9c6fb9f52 | fait dans la liste |
| L5F-158 | tableau ci-dessous, trois rôles, trois passages | mesuré sur le code de la liste à 22fe6c03f3 | fait |
| L5F-163 | `e2e/leads.spec.js`, « un filtre Responsable refusé par le serveur… » : vrai 400 du serveur, une bulle, filtre retiré, lignes revenues | d9c6fb9f52 | fait |
| L5F-167 | par étape → liste, 1 800 leads : 965, 719, 676, 657, 676 ms avant ; 373, 366, 303, 357, 192 ms après | 768fb35c20 | fait |
| L5F-170 | retard, aujourd'hui, rien de prévu, plus tard : lisibles sans survol, 0 coupé à 1440 et 1366 ; tri en un clic, toujours là après retour | d9c6fb9f52 | fait |
| L5F-176 | `leads-density`, « Carte… rien de coupé » et « Colonne de retards » | d9c6fb9f52 | fait |
| L5F-178 | `leads-density`, « Colonne de retards » : 5 cartes entières à 1440, 4 à 1366, noms de 28 caractères sur deux lignes, devis envoyé, rien de coupé ; rouge avant (4 et 3) | df31934160 | fait |
| L5F-188 | décalage 0 au chargement (1440, 1366, 390), aucune animation si l'appareil le demande ; `ordering=retard` sur le vrai serveur d9a403a54b : 142 retards aux rangs 1 à 142 sur 849 leads, 0 doublon, 5 retards sur 5 cartes dans chaque colonne | 91fc6653b2 | fait |
| L5F-247, première ligne | 3,0 s → 1,6 à 1,8 s (170 ms de réseau) ; 2,9 à 3,0 s → 2,4 à 2,7 s si chaque réponse prend 0,8 s de plus | 22fe6c03f3 | à rejouer sur l'ERP d'essai |

### L5F-064 : mesures, et une correction

**Correction.** J'avais écrit « cible 0,3 s non tenue » pour le trajet de la frappe à l'écran. La tâche fixe 300 ms au plus pour le **serveur**, sur l'ERP d'essai. Le trajet complet n'a pas de cible écrite.

Base locale de 981 leads inventés, serveur cd13a227ce, sans réseau ajouté, pages de 50 :

| Recherche | Réponses du serveur, cinq appels |
|---|---|
| un prénom, 671 réponses | 174, 298, 116, 116, 124 ms |
| une ville, 937 réponses | 288, 379, 243, 150, 188 ms |
| un numéro, 1 réponse | 94, 265, 150, 277, 87 ms |
| rien, tout premier appel | 699 ms, puis 34 à 37 ms |

De la frappe au seul lead cherché à l'écran : 339 à 344 ms quand la liste est lue, 388 à 470 ms quand seule sa première page l'est, 412 à 560 ms pendant la lecture. La pause de 150 ms est comprise.

Deux réponses sur vingt dépassent 300 ms, dont le premier appel. Comme la session serveur, je ne demande pas d'index sur ces chiffres. Il reste à jouer `ANALYZE` puis `manage.py mesurer_lectures_leads --utilisateur <compte>` sur l'ERP d'essai.

### L5F-178 et L5F-176 ensemble

Les deux clauses sont compatibles : aucun « fini quand » à amender. À 1440 × 900, il y a 610 px entre les titres de colonne et le lien « Voir les N suivantes ». Il fallait 5 × 133 + 4 × 8 = 697 px ; il faut maintenant 5 × 116 + 4 × 6 = 604 px. À 1366 × 768 : 4 × 114 + 3 × 6 = 474 px pour 478.

La place vient des marges de la carte et entre les cartes. Le texte, sa taille et la date du rappel n'ont pas changé. Sur carte étroite, le pictogramme du devis passe au bout de la ligne de la date ; un test vérifie qu'il ne chevauche rien à 1440, 1366 et 1920 × 950.

Limites : une ligne en plus (« Devis expiré », « Rappel demandé », « opposé ») rallonge encore la carte. À 1920 × 1080, où ces marges ne s'appliquent pas, la colonne montre 4 cartes entières (144 px) : la tâche n'en parle pas.

### Requêtes de données parties avant la première ligne (L5F-158)

| Compte | Liste | Par étape | Doublées |
|---|---|---|---|
| Directeur | 18 · 17 · 17 | 16 · 17 · 17 | 0 |
| Responsable | 18 · 16 · 17 | 16 · 15 · 15 | 0 |
| Commercial | 17 · 17 · 16 | 17 · 17 · 21 | 0 |

Une seule est celle de la liste : sa première page. `users/` part aussi pour le directeur et le responsable. Le reste est commun à tout l'ERP : session, traductions, cloche (6), entités, thème, maintenance, paramètres, tâches en cours… Ces demandes partent après celle de la liste et ne la retiennent pas ; les réduire revient à leur propriétaire.

**Option chiffrée, non gardée.** Faire partir la première page et `auth/me/` avant le chargement de React gagne encore 0,1 à 0,35 s. Cela change l'ouverture de session de tout l'ERP : à décider, pas à glisser dans ce lot.

### Contrôles à 91fc6653b2, serveur d9a403a54b

Playwright, les quatre suites : 60 passés, 1 ignoré, **1 rouge**. vitest `pages/crm` : 1 614 passés. `node --test` : 4 674 passés. ESLint, build, budget, CODEMAP : 0 erreur. Gardes Python non rejouées.

**Le rouge, à transmettre au suivi.** `mobile.spec.js:572`, L5S-177, `/crm/cockpit` : avec plusieurs leads en retard, les lignes se touchent au téléphone (0 px d'écart pour 8 demandés). Il apparaît avec 142 retards ajoutés à la base locale et disparaît quand je les retire (2 passés). L'écran est hors de mon périmètre : rien n'y est changé.

### Contrôles à df31934160

Playwright `leads-density`, `leads-board`, `leads`, `mobile` : 61 passés, 1 ignoré, 0 rouge. vitest `pages/crm` et `features/crm` : 4 117 passés. `node --test` : 4 674 passés. ESLint (`e2e`, `pages/crm`), build, budget, CODEMAP : 0 erreur. Les gardes Python n'ont pas été rejouées : seuls une feuille de style et un test ont changé.

### Contrôles à d9c6fb9f52

| Contrôle | Résultat |
|---|---|
| Playwright `leads-density`, `leads-board`, `leads`, `mobile` | 60 passés, 1 ignoré, 0 rouge |
| vitest `pages/crm`, `features/crm`, `api` | 4 299 passés, 0 rouge ; les autres dossiers ne sont pas rejoués |
| `node --test` | 4 674 passés, 0 rouge |
| ESLint, build, budget de taille, CODEMAP, `backend-lint-fast` | 0 erreur |
| `stage-names` | les deux mêmes rouges que plus bas, aucun nouveau |

# Lot 3 de la liste des leads — rapport de la session « écran »

**catch corrigé : 927da6415f** (`urlFilters.js`, compris dans b088707034 ; `check_frontend_errors.py` vert)

**Sans responsable corrigé : dd09abc410**

**prêt pour refusion : d9c6fb9f52** (code jugé ; seul ce rapport le suit). `leads-density` tout vert à 22fe6c03f3 puis à d9c6fb9f52. Aucune fusion depuis 4834c8be8c.

## Les rouges `:838` et `:916` vus par la session fiche

**b088707034, construit à part, est vert ici : 34 passés, 0 rouge, 1 ignoré.** Les mêmes tests joués contre un paquet construit sur le code d'avant 36017f24d4 donnent exactement les deux rouges `:916`. Cause la plus probable : un ancien `dist` servi sur le port 4173. Playwright réutilise le serveur déjà ouvert et ne reconstruit rien. À faire avant de rejouer : arrêter ce serveur, `VITE_E2E=1 npm run build`, relancer.

`:838` n'a pas été reproduit ici, ni sur b088707034, ni sur le paquet ancien. Avant 927da6415f la 8e fiche tenait à 0,2 px près ; elle a maintenant 6,2 px.

| Trouvé en rejouant | Cause | Correction |
|---|---|---|
| `leads-density:954`, cinq gestes au clavier : rouge une fois sur bba0b4bd71, pendant qu'une autre suite tournait ; non reproduit ensuite | déduite du code : le menu déplace son focus un instant après la touche, le test appuyait sans l'attendre et dépassait « Exporter » | test : il attend chaque pas ; la vérification est la même |
| repère d'un lead créé absent de la liste, sous forte charge (vitest, introduit par 768fb35c20) | les 2 s du repère s'écoulaient pendant la pose des lignes restantes | produit : elles ne courent qu'une fois les lignes posées |
| « Casablanca · Résidentiel · 6,5 kWc » tenait à 1,1 px près | largeur de carte | produit : 7,5 px de marge |

### Contrôles à 22fe6c03f3

| Contrôle | Résultat |
|---|---|
| `leads-density`, chromium, un seul processus, paquet neuf | 34 passés, 1 ignoré, 0 rouge |
| `leads-board`, `leads`, `mobile` | 24 passés, 0 rouge |
| vitest `pages/crm` | 1 611 passés, 0 rouge |
| `node --test` | 4 674 passés, 0 rouge |
| ESLint, build, budget de taille, `backend-lint-fast` | 0 erreur |
| vitest `features`, `pages/ventes`, `pages/stock` | verts, mais sur bba0b4bd71 |
| vitest, autres dossiers ; `stage-names` | **non rejoués** |

## Ce que bba0b4bd71 a changé

**L5F-247, première ligne.** Toute page de l'ERP téléchargeait l'atelier 3D des toits (696 Ko) au démarrage : l'utilitaire de chargement de Vite était rangé dans ce morceau. La liste embarquait aussi la fiche, le générateur de devis, les graphiques et la carte. Ils arrivent maintenant après la première ligne. `check_bundle_budget.mjs` refuse leur retour (rouge sur l'ancien paquet, vert sur le nouveau).

Mesures locales, navigateur neuf, 170 ms de réseau, HTTP/2 :

| | Avant | Après |
|---|---|---|
| Première ligne de la liste | 3,0 s | 1,6 à 1,8 s |
| La même, processeur quatre fois plus lent | 6,1 à 8,1 s | 3,7 à 4,0 s |
| Première carte, « Par étape » | 2,7 à 2,9 s | 1,6 à 1,8 s |
| Fichiers de code et de style avant la première ligne | 217 (2 238 Ko) | 146 (933 Ko) |

La cible de 3 s reste à vérifier sur l'ERP d'essai : ces mesures sont locales.

| Tâche | État |
|---|---|
| L5F-167 | par étape vers liste : 657 à 965 ms avant, 192 à 373 ms après (local, 1 800 leads inventés) |
| L5F-176 | aucun texte coupé sur les cartes d'essai à 1440 et 1366 ; lieu sur une ligne |
| L5F-178 | cartes 16 px moins hautes, mais **toujours 4 entières à 1440** quand les noms prennent deux lignes |
| L5F-163 | parcours Playwright déjà dans `leads.spec.js` |
| L5F-156 | `StageMover` ne reste plus que dans le test qui garde sa suppression, et dans deux commentaires d'autres modules |
| L5F-064, 115, 188 | attendent le serveur, demandes plus bas |
| L5F-158, 170 | pas encore repris |

## Essai 5 : « Sans responsable » (L5F-163)

**Cause.** La clé `?owner=` de l'adresse servait deux fois : au filtre Responsable (un nom, ou `__sans__`) et au lien du cockpit (un identifiant). Dès que le filtre s'écrivait dans l'adresse, l'écran le relisait comme un identifiant, ne trouvait personne et vidait tout.

**Plus large que le verdict.** Choisir une personne par son nom, et ouvrir la liste depuis le cockpit d'équipe ou les Rapports, donnait aussi 0 lead. Vu avant correction sur la pile locale.

| Adresse (93 leads inventés) | Avant | Après |
|---|---|---|
| `owner=__sans__` | 0 ligne, toutes les vues à 0 | 3 lignes, « À traiter » garde 91 |
| `owner=<nom>` | 0 ligne | 42 lignes |
| `owner=<identifiant>` | 0 ligne | 42 lignes, l'adresse prend le nom |

**Ce qui a changé**

1. `?owner=` n'est plus lu que par le filtre. Un identifiant y est remplacé par le nom de la personne dès qu'un lead lu le porte. « Sans responsable » n'est jamais envoyé au serveur : la liste n'envoie pas ce filtre, et `compteurs/` n'accepte qu'un identifiant. L'écran compte alors lui-même. **Aucun changement du serveur n'est nécessaire.**
2. Un filtre refusé par le serveur (400) est retiré de l'écran, de l'adresse et de la session, avec « Filtre « Responsable » non reconnu : il a été retiré. ». Le message brut ne s'affiche plus dans ce cas.
3. Tests : quatre cas dans `LeadsPage.vueATraiter.test.jsx` et un parcours dans `e2e/leads.spec.js` (clic sur la vue, puis retour sur la page), tous rouges sur l'ancien code.

Le 400 et son message brut n'ont pas été reproduits en cliquant sur la pile locale ; le retrait du filtre refusé est vérifié par test, avec un refus simulé.

**Pas touchés ce coup-ci, pour le lot d'après** : L5F-176 (« Relance commerci… » sur la carte de 28 caractères), L5F-178 (5e carte coupée à 1440), L5F-167 (par étape vers liste), L5F-064 et L5F-115 (demandes au serveur plus bas). L5F-176 et L5F-178 tirent en sens contraire : un texte entier prend une ligne, donc une carte.

### Contrôles à dd09abc410

| Contrôle | Résultat |
|---|---|
| Tests d'écran `pages/crm`, `features/crm`, `api` | 4 299 réussis, 0 échec ; les autres dossiers n'ont pas été rejoués |
| `node --test` | 4 673 réussis, 0 échec |
| Playwright `leads`, `leads-board`, `leads-density`, `mobile` | 57 réussis, 1 ignoré, 0 échec |
| ESLint, build, budget de taille, `backend-lint-fast`, CODEMAP | 0 erreur |
| `stage-names` | les deux mêmes rouges que plus bas |
| ERP d'essai, code fusionné de la fiche | non joués |

## Les trois rouges de `leads-density` (vus sur 552508a6b9)

| Test | Cause | Correction |
|---|---|---|
| `:832`, 7 fiches pour 8 au téléphone | le test a raison : la 8e fiche tenait à **0,2 px** près au-dessus de « Nouveau lead ». Le 7 n'a pas été reproduit ici ; un écart de rendu entre postes suffit à l'expliquer (déduction) | produit : 6,2 px de marge, aucune information retirée |
| `:206`, kanban à 1440 et au téléphone | reproduit avec 192 leads dont 86 en retard. Le test disait « la base tient sur une page », mais lisait la vraie page 2 : un lead en retard y passait devant la première carte | test : sa page 2 est maintenant fournie par lui, dans l'ordre promis par le serveur. La vérification (la première carte ne bouge pas) est inchangée |

**Le défaut réel derrière `:206` reste ouvert, côté serveur (L5F-188).** Au-delà de 50 leads, en « Par étape », la première carte peut encore changer pendant la lecture, et un menu ouvert sur elle se fermer. Le test « Déplacer vers… » attend pour cela la fin de la lecture.

Trouvé en rejouant : avec des leads en retard, la zone de frappe de l'étape mesurait 47×44 px mais le test la comptait sous 44 (arrondi) ; corrigé dans `24-liste.css`.

Joué : `leads-density` seul sur la base de 192 leads, 34 réussis et 1 ignoré ; les quatre suites sur base neuve, 56 réussis et 1 ignoré. Pas joué sur le code fusionné de la fiche.

## Réponses à l'essai 4

L'essai 4 servait 2555fddc4, qui ne contient aucun de mes commits sur L5F-247 : ses 6,5 à 7,7 s sont à remesurer.

| Point | État |
|---|---|
| L5F-121, « Déplacer vers… » au téléphone | corrigé (e40c556042) : les étapes s'ouvrent dans le même menu. Test à 358 et 390 px, rouge sans la correction |
| L5F-247, première ligne | la page 1 part avant la coque et les compteurs (e40c556042), tableau ci-dessous |
| L5F-064, recherche | écran : la demande part 0,32 s après la frappe au lieu de 0,58 s. Serveur : demande ci-dessous |
| L5F-115, devis à deux options | **pas fait**, attend le serveur : demande ci-dessous |
| L5F-176, textes coupés | « Casablanca · Résidentiel · 6,5 kWc » passe à la ligne au lieu d'être coupé. La carte prend 16 px de plus dans ce cas ; toujours 5 cartes à 1440 et 4 à 1366 avec un nom court. La limite de trois lignes est donc dépassée sur ces cartes |
| L5F-168, cinq gestes au clavier | saisie express, import, doublons, export et plein écran joués au clavier seul : tous passent ; nouveau test |
| Message de la fiche, sombre, téléphone | lu sur capture à 390 px : « Passée de Nouveau à Contacté / Annuler », blanc sur bleu nuit, au-dessus de la barre |

### L5F-247 : mesures

Médianes de 5 passages, 1440, pile locale, à e40c556042. **Pas mesuré sur l'ERP d'essai.**

| | Avant 329c489090 | Maintenant |
|---|---|---|
| Liste, réponses du serveur à 800 ms | 2 817 ms | 1 831 ms |
| Par étape, réponses à 800 ms | 2 774 ms | 1 716 ms |
| Requêtes finies avant la première ligne | 23 | 2 |

Sans attente ajoutée, aucun gain (1 153 puis 1 165 ms). Sur un processeur 4 fois plus lent avec 100 ms de réseau : 5 534 ms, au-dessus des 3 s visées.

### L5F-064 : ce qui est à l'écran, ce qui est au serveur

- Écran : deux attentes se suivaient, 250 ms (fin de frappe) puis 300 ms. La seconde passe à 50 ms. Chaque nouvelle frappe annule la demande précédente dans le navigateur ; le serveur, lui, finit son calcul.
- **Demande au serveur** : `GET /api/django/crm/leads/?search=<texte>&page=1&page_size=50` sous 300 ms sur l'ERP d'essai (relevé à l'essai 4 : 226 à 2 351 ms, réseau compris). Jouer `mesurer_lectures_leads` sur cette base, puis indexer ou alléger `q_recherche_leads` ; les textes courts (« Nou ») sont les plus lents.

### L5F-115 : demande au serveur

Dans `lead_devis_payload.py` et les documents de `clients_views.py` (fiche client), servir à côté de `total_ttc` : `nb_options`, et le total TTC de chaque option (sans et avec batterie), calculés comme `DevisSerializer` les donne à la liste des devis. L'écran client s'y branchera ensuite ; l'onglet Devis de la fiche lead revient à la session fiche.

### L5F-188 : demande au serveur

`GET /crm/leads/?ordering=retard` : d'abord les leads « En retard » (même règle que `trier_par_urgence`), puis tous les autres, chaque groupe par `-date_creation, id`. `liste_views.py` ne connaît que `urgence` et ignore `retard`, que l'écran envoie déjà.

### Pour la session fiche

À 390 px, le bouton « Appeler » de la barre du bas de la fiche est rogné à droite (vu en sombre, à 36017f24d4).

### Contrôles

| Contrôle | Résultat |
|---|---|
| ESLint, build, budget de taille | 0 erreur (2 avertissements anciens, hors CRM) ; réussis |
| Tests d'écran, suite entière par dossier | 21 125 réussis, 0 échec, à 36017f24d4 ; `pages/crm/leads` rejoué à 927da6415f : 864 réussis |
| `node --test` | 4 673 réussis, 0 échec |
| `backend-lint-fast`, CODEMAP | 0 échec |
| `stage-names` | deux rouges déjà connus : PowerShell absent ici, et un test aussi rouge sur `main` |
| Safari mobile, vrai téléphone, ERP d'essai | non joués |

## Suite demandée après l'essai 3 (02/01/2027)

État à 637ec8928b ; en cas d'écart, le haut du rapport fait foi.

### Où en est chaque point

| Point | État |
|---|---|
| L5F-247 | première ligne plus tôt d'environ 0,4 s sur un serveur lent ; le reste vient de la coque (tableau plus bas) |
| L5F-253, L5F-168, L5F-076, étape enregistrée au choix, motifs internes retirés | faits à 4834c8be8c, preuves plus bas dans ce rapport |
| L5F-115 | **attend le serveur** : les documents servis (`clients_views.py`) n'ont que `total_ttc`, pas le montant de chaque option. Vu à 765fc562a5 et 1af29f4cb8 |
| L5F-188 | **attend le serveur** : l'écran envoie déjà `ordering=retard`, que le serveur ignore |
| L5F-064 | **attend le serveur** : `mesurer_lectures_leads` à jouer sur l'ERP d'essai |
| L5F-156 | la carte ne reçoit plus `onArchive` ; ce nom reste au tableau, qui s'en sert. `StageMover` ne reste que dans deux fichiers de test, qui notent sa suppression |
| L5F-158 | fait, tableaux « Requêtes à l'ouverture » ; recompté dans L5F-247 |
| L5F-167, 170, 171, 178, 179 | mesures plus bas ; deux cas ne tiennent pas |

### L5F-247 : première ligne

Cause : la page attendait que React montre l'écran (environ 0,65 s) avant de demander les leads. Elle les demande maintenant dès son premier rendu (`store/premiereLecture.js`). Médianes de 5 passages, 1440, pile locale ; **pas remesuré sur l'ERP d'essai**.

| | Avant | Après |
|---|---|---|
| Liste, réponses du serveur à 800 ms | 2 817 ms | 2 416 ms |
| Par étape, réponses à 800 ms | 2 774 ms | 2 421 ms |
| Requêtes avant la première ligne (800 ms) | 23 | 19 |
| Départ de la lecture des leads, sans attente ajoutée | 1 001 ms | 598 ms |
| Liste, sans attente ajoutée | 1 135 ms | 1 074 ms |
| Liste, réponses à 800 ms et processeur 4 fois plus lent | 4 219 ms | 4 149 ms |
| Calcul en tâches longues | 196 ms | 236 ms (pas de gain) |

18 requêtes viennent de la coque (compte, traductions, notifications ×4, produits, utilisateurs, paramètres…) : hors de mon périmètre. Avec un processeur lent, le gain est presque nul.

### Densité : ce qu'on voit sans défiler

Mesuré sur des leads inventés. Aucune information retirée des cartes, aucun seuil baissé.

| Demandé | Avant | Après |
|---|---|---|
| 167, liste, première ligne ≤ 225 px, 1440×900 et 1366×768 | 242 et 234 | 194 ; **224** avec un titre de groupe |
| 167, par étape, première carte ≤ 225 px | 267 et 259 | 215 |
| 171, 16 rangées entières à 1440×900 | 16 | 17 ; 16 avec un titre de groupe |
| 171, 13 rangées à 1366×768 | 12 | 13, titre de groupe compris |
| 178, 5 cartes par colonne à 1440×900 | 4 | 5 si les noms tiennent sur une ligne ; **4 dans une colonne de noms sur deux lignes** |
| 178, à 1366×768 | 3 | 4 ; 3 avec des noms sur deux lignes |
| 179, 8 leads entiers à 390×844 | 5 | 8 ; **avec un titre de groupe, la 8e fiche se voit mais « Nouveau lead » couvre ses boutons (7 utilisables)** |
| 170, action jamais coupée | « Relance commercia… » sur la carte | entière, carte, tableau et téléphone |

Ce qui a bougé à l'écran :

- au bureau (fenêtre de 1 000 px de haut au plus), marges, bandeau, rangée des vues et en-tête du tableau resserrés ;
- au téléphone, recherche, « Filtres », archives et « ⋯ » sur une seule ligne. Le titre « Leads », déjà dans la barre de l'ERP, n'y est plus répété ; il reste lu par les lecteurs d'écran ;
- au téléphone, la liste descend jusqu'à la barre d'onglets, et « Lecture des leads en cours… » se pose à gauche de « Nouveau lead ».

**À faire accepter par Reda** : les deux cas en gras (noms sur deux lignes, titre de groupe au téléphone).

Tests : `leads-density.spec.js`, « Place donnée aux leads » (6 tailles, rouges sans le changement), et 13 rangées au lieu de 12 pour le rappel dépassé. Un test existant a changé : « la mention ne recouvre rien » ne compte plus les fiches défilées hors de la zone de vue, donc invisibles.

### Contrôles de cette étape

| Contrôle | Résultat |
|---|---|
| ESLint, build | 0 erreur (2 avertissements anciens, hors CRM) ; réussi |
| Tests d'écran, suite entière par dossier | 21 120 réussis, 0 échec, avant deux retouches de style ; dossiers des leads rejoués après : 911 réussis |
| `node --test` | 4 673 réussis, 0 échec |
| Playwright `leads`, `leads-board`, `leads-density`, `mobile` | 51 réussis, 1 ignoré, 0 échec |
| `backend-lint-fast` | 0 échec |
| `stage-names` | les deux mêmes rouges que plus bas (PowerShell absent, et un test déjà rouge sur `main`) ; joué avant les deux retouches de style |
| Safari mobile, vrai téléphone | non joués |

## Message à l'orchestrateur (02/01/2027)

**PR liste-serveur prête : 183bcb486c** (code jugé ; la tête de la branche y ajoute seulement ce rapport). Deux gardes restent rouges sur ce poste, aucune à cause de ce lot : voir « Contrôles ».

**Dans la branche** : `main` fc02e14ae5 et `l5-crm-fiche/lot-3-serveur` à 4fa448310c. `main` a avancé depuis (ef56b63f1e, deux fichiers de `core`) : sans conflit, non fusionné.

À décider ou à savoir :

1. **La fiche est dedans, et ne peut pas en sortir par fusion.** La branche du serveur que tu m'as fait fusionner contient `l5-crm-fiche/fiche` jusqu'à 2a2ef56226, et ma tête f1fef96ecc contenait déjà le moteur jusqu'à e0b78ed555. La PR livre donc la nouvelle fiche dans cet état. En plus, un seul commit de la fiche est pris : 9d9cf35b98 (recopié en dae29c5a87), sans lequel `check_fetchallpages_taille_page` est rouge. Les autres gardes que tu cites sont vertes, et `ChiffresDossier.test` passe.
2. **Un commit serveur de plus que prévu** : 45db48e221 (doublons en lot, chantier annulé). Je l'ai pris avant de lire dans `RAPPORT-LOT-3-SERVEUR.md` que cette suite part avec la fiche. Il est poussé ; l'enlever demanderait un `revert` qui le ferait disparaître aussi de la PR de la fiche. La suite du serveur (jusqu'à d61d122ddf) n'y est pas.
3. **Conflits avec la PR 1832, résolus ici** : la nouvelle fiche garde ses fichiers et reçoit ce que `main` venait d'ajouter : « Pièces » dans la barre du téléphone, le volet `VoletPieces`, la citation « @ ». La barre a donc quatre boutons au lieu de trois (L5F-241). `l5-crm-fiche/fiche` aura les mêmes conflits : partir de cette résolution.
4. **Django à rejouer** par la session serveur sur la tête ci-dessus : sa suite verte porte sur 749ab398bb, avant la PR 1832 et 45db48e221.
5. **Attend le serveur** : `?ordering=retard` (L5F-188), et les montants des deux options dans la fiche client (point 9 de l'essai).

### Contrôles

Code jugé : 183bcb486c. Les commits suivants ne touchent que ce rapport.

| Contrôle | Résultat |
|---|---|
| `npm run lint` | 0 erreur |
| build | réussi |
| Tests d'écran, suite entière par dossier | 21 119 réussis, 0 échec |
| `node --test` | 4 673 réussis, 0 échec |
| Playwright `leads`, `leads-board` (LB33 compris), `leads-density`, `mobile` | 45 réussis, 1 ignoré, 0 échec |
| `ci_guards.py backend-lint-fast` | 59 gardes, 0 échec |
| `ci_guards.py stage-names` | **2 gardes rouges**, voir dessous |
| `lint-imports` | 24 contrats tenus, 0 rompu |
| `check_routes_appelees`, `check_raisons_froid`, `check_forme_code`, `check_palier_seul` | OK |
| `check_api_shapes`, `check_liste_page1`, `check_frontend_query_params` | OK |
| Schéma OpenAPI, CODEMAP | régénérés par les scripts |
| `ruff` | non concluant : le dépôt n'a pas de configuration `ruff`, la CI utilise `flake8` (dans `backend-lint-fast`) |
| Safari mobile | non joué, ce navigateur manque ici |

Dernière ligne de `stage-names` : `  - Tests runner de gardes + inverse branchement (ADEP12/21) (ADEP21)  (code 1)  $ python -m unittest scripts.tests.test_ci_guards -v`

Les deux rouges :

- `test_ci_guards`, cas `test_feuille_neuve_jugee_par_les_tests_de_logique_pure` : échoue aussi sur `main` seul, rejoué ici à 3ce938e915 ;
- `test_nightly_qa_scripts`, cas `test_message_suit_le_journal_du_serveur` : a besoin de PowerShell (`pwsh`), absent de ce poste.

## Tâches sans preneur (à distribuer)

Tri du 01/01 sur `TACHES.md` (174 ouvertes, 49 tenues par aucun rapport). Le tri serveur est une lecture du code : les tests serveur n'ont pas été lancés ici.

| Session naturelle | Tâches | État constaté |
|---|---|---|
| Serveur | L5F-047 | à faire : `fiche_ecritures.py:656` et `:761` appellent encore `cadence_plan.reporter_prochaine_touche` ; `report_touche.py:18` n'a pas d'appelant hors tests |
| Serveur | L5F-064 | à faire : mesurer 1 500 leads sur l'ERP d'essai |
| Serveur | L5F-034 | en partie : `serializers.py` porte encore `nom_affichable_lead` et `responsable` |
| Serveur | L5F-035 | preuve à écrire dans la PR |
| Serveur | L5F-044 | en partie : le locataire reste dans `views.py`, raison écrite dans `geo_views.py` |
| Serveur | L5F-054 | `lint-imports` à lancer |
| Serveur | L5F-288 | temps de la route à relever sur l'ERP d'essai |
| Serveur | L5F-266 | bloquée par la session « suivi » (SS33) |
| Serveur, à cocher | L5F-002, 022, 023, 024, 030, 031, 032, 050, 051, 053, 055, 056, 073, 264, 277, 292 | faites dans le code |
| Serveur, à fermer | L5F-036, 072 | périmées |
| Fiche | L5F-191 | en partie |
| Fiche | L5F-238 | contrôle visuel |
| Fiche | L5F-234 | bloquée par une réponse du « suivi » |
| Fiche | L5F-246 | bloquée par L5F-243 à 245 |
| Écran, à cocher | L5F-086, 087, 088, 089, 090, 094, 129, 130 | déjà faites |
| Écran, prises ici | L5F-085, 095, 121, 125, 126, 127, 128, 247 | faites, preuves plus bas |
| Écran, à décider | L5F-111 | la précision de `TACHES.md:1055` permet une relecture au-delà de 25 leads : je la tiens pour faite |
| Écran, reste | L5F-115 | à vérifier sur un devis à deux options ; pas joué |

## Création d'un lead lente, et LB33 au-delà de 180 s (02/01/2027)

**C'est surtout le produit.** Créer prend environ 0,6 s au serveur ; le reste est dans le navigateur, et s'allonge avec un processeur lent comme celui de la CI. La liste, redessinée derrière la fiche, construisait un formateur de date neuf plusieurs fois par lead et à chaque rendu. Les deux tiers du calcul d'une création y passaient.

- Corrigé dans `lib/dateLocale.js` (`formateurDate`) : chaque réglage est construit une fois. Toute la liste en profite, et le gain grandit avec le nombre de leads.
- Test dans `dateLocale.test.mjs` : 200 leads lus, 400 formateurs construits avant, 4 au plus après.

| Un tour : créer, ouvrir la fiche, fermer (une soixantaine de leads) | Avant | Après |
|---|---|---|
| Calcul dans le navigateur, création et ouverture | 1 086 ms | 395 ms |
| Processeur ralenti 4 fois | 8,1 à 10,4 s | 4,6 à 5,1 s |
| Processeur ralenti 8 fois | 24 à 33 s | 10,5 à 11,9 s |
| `leads-board.spec.js` (LB33) | 53 s | 9 s |

LB33 crée ses 20 leads par l'API ; ses vérifications n'ont pas changé. Je n'ai pas reproduit 12 à 20 s sans ralentir le processeur : ici un tour prenait 2 s.
Reste, sans défaut trouvé : le dessin du formulaire complet et de la fiche.

## Réponses au verdict du vérificateur (02/01/2027)

| Point | Ce qui change | Preuve |
|---|---|---|
| Signé → Froid, une fiche | « Froid » est grisé dans la cellule et le menu de la carte, avec la raison ; un dépôt sur « Froid » dit quoi faire, rien n'est envoyé | `LeadsPage.gestes.test.jsx` (dépôt, cellule) |
| Signé → Froid, en masse | les fiches signées ne sont pas envoyées ; le bilan dit combien, pourquoi et quoi faire | `LeadsPage.gestes.test.jsx`, deux cas |
| L5F-076 | le panneau dit « toute l'équipe » ou « vos leads », d'après `portee` | `KpiRelancesPanel.mry21f.test.jsx` |
| L5F-156 | commentaire `StageMover` retiré | `30-board-lb.css` |
| L5F-158 | mesuré en Commercial et en Responsable | « Requêtes à l'ouverture » |
| L5F-170 | l'action passe sur une 2e ligne quand la place manque | 196 rangées à 1366 et à 1440 : 0 action coupée, 38 px partout |
| L5F-188 | « Par étape » demande les retards d'abord | **attend une ligne du serveur**, ci-dessous |
| L5F-143 | mesurée | « Ouverture par adresse » |

Sans ces corrections, 8 de ces tests échouent ; avec, tous passent.

### Demande au serveur : `?ordering=retard` (L5F-188)

« Par étape » met les retards en tête de chaque colonne, mais les pages arrivent par date de création : un retard reçu plus tard s'insère au-dessus. L'écran envoie maintenant `ordering=retard` ; un serveur qui ne le connaît pas répond comme avant. À ajouter dans `crm/liste_views.py::list`, après la branche `TRI_URGENCE` :

```python
        elif request.query_params.get('ordering') == 'retard':
            from django.db.models import Case, IntegerField, Value, When
            from .leads_selectors import trier_par_urgence
            leads, seuil = trier_par_urgence(leads, request.user.company)
            leads = leads.order_by(
                Case(When(_urg_rang=0, then=Value(0)), default=Value(1),
                     output_field=IntegerField()),
                '-date_creation', 'id')
```

Essayé sur ma pile seulement, non poussé, 258 leads : `leads-density.spec.js` passe de 2 échecs (la première carte descend de 267 à 517 px) à 23 réussites sur 23. Vaut pour le tri par défaut ; avec un autre tri (nom, score…), des cartes peuvent encore s'insérer pendant la lecture.

### Demande à la fiche

Dans cette PR, la fiche demande encore confirmation puis raison pour Signé → Froid, et le serveur refuse : la correction (b53e927842) est dans `l5-crm-fiche/fiche`, pas ici. Le badge de la fiche dit encore « Archive » pour un lead rangé sans suite ; la carte dit « Sans suite » (`BadgeParcage`, paramètre `archive`).

### L5F-270 : texte de fermeture

« Fermée sans code neuf. Les lignes du suivi sont déjà au menu et dans les titres de page : « Suivi des relances » (`/crm/relances`) et « Cockpit d'équipe » (`/crm/cockpit-equipe`), dans `module.config.jsx` et `routes.meta.js`. Le cockpit d'équipe n'est au menu que si le serveur le dit (`cockpit_equipe_visible`, L5F-291 ; test `ActiveAppContext.test.jsx:102`). Le suivi n'a transmis aucune autre ligne à cette session. »

## Réponses au troisième essai (02/01/2027)

| Point | État |
|---|---|
| 1. Signé → Froid | fait pour la liste, la carte et la masse ; fiche : voir « Demande à la fiche » |
| 2. Étape choisie non enregistrée | **défaut déjà sur `main`** (`InlineEdit.jsx` y est identique), corrigé : choisir enregistre. Au clavier, parcourir la liste fermée n'enregistre pas ; Entrée ou la sortie du champ, oui. Test rouge sans la correction, vert avec |
| 3. Première ligne | **pas mesurée sur l'ERP d'essai**. Fait : le compte des doublons, 12 à 14 s au serveur, ne part plus qu'une fois la liste entière lue. L5F-064 (recherche) : non traité |
| 4. L5F-253 | « Passée de X à Y » avec « Annuler » ; au téléphone, le message monte à 132 px du bas, au-dessus du bouton flottant (120 px). Pas regardé sur un téléphone |
| 5. L5F-168 | attente portée de 20 à 90 s, une seule demande à la fois, « Réessayer ». Les deux fenêtres ont un bouton « Fermer », Échap les ferme, et la barre du haut ne les couvre plus (vu à l'écran à 1440). Au serveur, 45db48e221 réduit le calcul (2 598 → 201 ms d'après son rapport) ; pas remesuré sur l'ERP d'essai |
| 6. Masse | libellé français de l'étape ; trois raisons internes non proposées ; carte « Sans suite » au lieu d'« Archive ». Le texte « exige 5 appels tracés (0 trouvé) » vient du serveur |
| 7. Retard un jour férié | la date s'écrit. **Noms coupés : pas fait.** À 1366 le nom a 100 px, à 1440 134 px, sans blanc à droite du tableau ; il faut prendre la place à une autre colonne |
| 8. WhatsApp sans modèle | « Aucun modèle… », avec le lien vers Paramètres › Leads ; une lecture ratée n'est pas dite « aucun » |
| 9. L5F-115 | **pas fait, cause au serveur** : `clients_views.py::documents` ne sert que `total_ttc`, sans `nb_options` ni `comparaison_options` |
| 10. « Signé » après un Froid en masse | cause au serveur, **corrigée par 45db48e221**, présent ici : un chantier annulé se dit « Annulé ». Pas rejoué à l'écran |

L5S-286 : l'entrée « Contrôle » est dans `RailCrm.jsx`. Ce rail n'est affiché que par le suivi, le contrôle et l'équipe (`CoqueSuivi`) ; la page des leads n'a pas de rail.

## Ouverture par adresse (L5F-143)

Pile locale, compte administrateur, 1440 × 900, trois passages. Haut de fiche / champ de note, en secondes. « Avant » : l'écran de `main` ; le serveur est le même des deux côtés.

| Lead | Avant | Après |
|---|---|---|
| A, avec devis | 1,28/1,29 · 1,29/1,30 · 1,27/1,28 | 1,24/1,26 · 1,25/1,26 · 1,25/1,26 |
| B, avec devis | 1,25/1,28 · 1,20/1,20 · 1,22/1,23 | 1,23/1,24 · 1,24/1,25 · 1,18/1,19 |
| C, neuf | 1,24/1,30 · 1,19/1,20 · 1,27/1,34 | 1,24/1,25 · 1,27/1,29 · 1,36/1,37 |

Objectif de 3 s tenu, sans gain de temps mesurable ici. La requête la plus lente change d'un passage à l'autre et vient de la coque (`parametres/`, `monitoring/configs/co2-fleet/`, 160 à 240 ms).

### Demandes aux autres sessions

- **Fiche** : `e2e/activities.spec.js:6` cherche un onglet « Activités » que la nouvelle fiche n'a plus. À 1280 × 720, la fiche de création complète est décalée d'environ 20 px vers la gauche, son titre est rogné.
- **Coque** : 17 des 26 requêtes d'avant la première ligne viennent d'elle.

### Demande de la fiche, faite

`raisonCatalogueCi` reçoit son 2e argument dans `LigneLead.jsx` et `LeadCardSouris.jsx` : un administrateur lit « à régler dans Paramètres ou Produits ». Test : `KanbanView.test.jsx`, un cas par rôle.

## Fenêtre « Signé » : puissance fausse, corrigée

Cause confirmée dans `signeOptions.js` : les panneaux des deux options étaient additionnés, à 0,71 kWc chacun. La même valeur partait dans la carte « Affaire signée ».

- Chaque option compte maintenant ses propres panneaux, au watt lu sur la ligne, avec `kwcPanneauxOption` : la fonction du générateur, alignée sur le PDF. Format de la fiche : « 5,68 kWc ».
- Vu dans la vraie fenêtre, devis d'essai de 8 et 15 panneaux : « Sans batterie 5,68 kWc · 18 700 MAD », « Avec batterie 10,65 kWc · 64 900 MAD ». La carte « Affaire signée » n'est vérifiée que par test.
- Test « deux tailles » de `SigneDialogEntreprise.test.jsx` : rouge avant (16,33 kWc sur les deux options), vert après.
- Un panneau dont le watt est illisible ne donne plus de chiffre, au lieu d'une estimation.
- Le serveur ne sert pas la puissance par option (`get_comparaison_options` n'a que les totaux) : elle est donc lue sur les lignes du devis. La fiche montre celle de la conception : les deux peuvent différer si le devis et la conception diffèrent.
- **Non traité, à vérifier** : sur un devis « N villas identiques », la puissance est celle d'une villa alors que le total est celui du projet. C'était déjà le cas avant.

## Contrôle E (01/01/2027, ERP d'essai local, 62 leads inventés dont 32 en retard)

| Tâche | Vu à l'écran | Verdict |
|---|---|---|
| L5F-163 | À traiter 62 = 32 + 10 + 4 + 16 ; Mes leads 25 ; « Autres listes » : Sans responsable 19, Tous, Signés 1, Froid 1, Archivés, Mes vues | tenu |
| L5F-165 | « 3 fiches masquées : Froid, Archivées, Signé », « Tout montrer » puis « Revenir à ma vue » ; au téléphone à côté de « En retard · 32 » | tenu |
| L5F-169 | 0 défilement latéral : 1 054 px sur 1 054 à 1366, 1 128 sur 1 128 à 1440, menu ouvert ou réduit ; « Jamais » sur 7 leads | tenu |
| L5F-170 | pastille et mots, tri en un clic, gardé au retour de la fiche | tenu ; « · Rappeler », coupé ce jour-là (65 px pour 26), corrigé le 02/01 ; les noms longs restent coupés (100 px à 1366, 134 à 1440) |
| L5F-175 | 4 colonnes et 2 bandes de 64 px à 1440 et 1366 ; une bande ouverte finit à 1 404 px sur 1 408 | tenu ; dépôt d'une carte sur une bande non rejoué |
| L5F-176 | carte en trois lignes, aucun texte coupé à 1440, rien ne bouge au survol | tenu |
| L5F-180 | recherche visible au téléphone, 16 px, page de 390 px | tenu |
| L5F-249 | 1 à 4 j sans fond, dès 5 j fond rosé ; du 31/12 au 11/12 : 0, 1, 3, 4, 4, 5, 10, 12 jours ouvrés | tenu |
| L5F-251 | « moi » en bleu nuit et or ; « Sans responsable » en entier | tenu |
| L5F-252 | cinq traits ; Froid en pointillé, 28 px | tenu |
| L5F-254 | pictogrammes sur « brouillon » et « envoyé » seulement | tenu |
| L5F-255 | « En retard · 32 », « Aujourd'hui · 10 », « Rien de prévu · 4 », « Plus tard · 16 » | tenu |
| L5F-256 | téléphone : 4 cartes entières, les 62 atteintes en faisant défiler | tenu |
| L5F-300 | « Dernière activité il y a 6 jours » | vu |

## Les « en partie » et « Depuis »

| Sujet | Mesure | Verdict |
|---|---|---|
| L5F-186 | 0 texte sous 4,5 pour 1, clair et sombre ; ligne survolée 5,51 et 9,34 ; focus 5,46 au moins en clair, 6,4 en sombre ; contour de la recherche 3,19 et 3,52. Remesuré sur le code poussé | fait |
| L5F-187 | couleurs vives : 0,3 à 0,53 % de l'écran (5 % permis), aucun bouton doré | fait |
| L5F-188 | décalage 0 en liste (1440 et 1366), 0,0001 en « Par étape » ; animations coupées si le poste le demande | fait, sauf le cas ci-dessous |
| « Depuis » | entier à 1366 (1 060 px sur 1 060), 1440 et 1920 | fait ; à 1280 il manque 80 px |

**Reste de L5F-188** (écran fait le 02/01, attend le serveur, voir « Réponses au verdict ») : en « Par étape », au-delà de 50 leads, les pages suivantes insèrent des cartes au-dessus de la première, qui descend (267 puis 517 px). `leads-density.spec.js:206` le montre quand la base dépasse une page ; il est rouge de la même façon sur la version d'avant (`7ea7db9a99`).

## Groupe « pendant la lecture » et tests

| Tâche | Ce qui change | Preuve |
|---|---|---|
| L5F-126 | tant que la liste arrive, « À traiter » et les têtes de colonne disent le nombre du serveur ; sans compteurs, aucun nombre | 5 leads lus : « À traiter 189 », soit 133 + 28 + 1 + 27, ordinateur et téléphone ; `LeadsPage.vueATraiter` |
| L5F-127 | « Lecture en cours… » dans une colonne ou un mois sans carte, jamais « Déposer un lead ici » | `ForecastView.test.jsx`, écran |
| L5F-128 | un seul état vide pour toutes les vues : « Aucun lead encore » s'il n'y en a vraiment aucun, sinon la phrase et « Effacer les filtres » | `ForecastView.test.jsx` |
| L5F-247 | pendant la lecture, la recherche demande aussi au serveur, après 300 ms sans frappe, toutes les pages de réponses ; « Recherche… » en attendant | lead pas encore lu, trouvé à 1440 et à 390 ; `LeadsPage.vueATraiter` |
| L5F-085 | un cas par filtre, et un test qui échoue si un filtre nouveau n'a pas le sien | 10 filtres neutralisés un par un : chacun fait échouer son test |
| L5F-095 | `VX95ForgivenessKanbanArchive.test.mjs` retiré, et sa ligne dans `check_tests_source_regex.py` ; les gestes étaient couverts à l'écran, sauf l'archivage d'un produit du stock, ajouté | `StockList.test.jsx`, `LeadsPage.gestes`, `LeadsPage.parcours` |
| L5F-121 | rien de changé | rejoué au doigt : « Déplacer vers… », Contacté, « Annuler » rend Nouveau ; retour d'étape confirmé par `KanbanView.test.jsx` |
| L5F-125 | rien de changé | 40e lead ouvert par son adresse, retour : ligne à l'écran, repère 2 s, même recherche, vue et tri |

## Choix faits en réunissant les branches

- « + Nouveau lead » ouvre la fiche courte (L5F-182) ; la branche de la fiche avait gardé la longue.
- Ouvrir la création ferme le message « Lead créé », qui couvrait le bouton.
- Case de sélection de 44 px au doigt ; la bande rouge de stagnation lui prenait 12 px.
- `CODEMAP.md` : version de `l5-crm-fiche/fiche`, empreinte recalculée.

---

**À la session « moteur » : DÉJÀ FAITES ici, ne pas les réécrire — L5F-144, 145, 146, 148, 149, 152, 153 (déjà sur `main`) ; 154, 155, 156, 158, 159, 160, 161, 184, 186, 187, 188, 189.** Reste à toi, de ta plage : L5F-157 (`src/api/crmApi.js`) et L5F-185.

Branche `claude/focused-ramanujan-syzdet`, repartie de `main` après la fusion de la PR 1819. Aucune PR ouverte.
Mesures : ERP d'essai local, Chromium, 01/01/2027. Les sections du haut sont les plus récentes ; le tableau plus bas est celui du premier passage, mis à jour.

## Tableau

| Tâche | État | Preuve | Reste |
|---|---|---|---|
| L5F-144, 145, 146, 148, 149, 152, 153, 164, 168 | déjà fait sur `main` | tri tâche par tâche du 01/01 ; 152 : `views/LeadCard.rendu.test.jsx:161` | rien |
| L5F-147 | fait | `LeadsPage.jsx` 595 lignes (659 avant) ; `ModalesLeads.jsx`, `useLecturesAnnexes.js` | mêlé au commit « Liste des leads », pas à part |
| L5F-150 | fait | `ListView.jsx` 419 lignes (534 avant) ; `useDefilementTableau.js`, `usePalierTableau.js` ; aucun test changé | rien |
| L5F-154, 155, 156 | fait dans mon périmètre | `nomLeadModale.js` (`nomLead`) | voir « Chez les autres sessions » |
| L5F-157 | pas fait | `src/api/crmApi.js`, fichier de la session « moteur et défauts » | à elle |
| L5F-158 | fait, trois comptes | tableaux plus bas, trois passages | rien |
| L5F-159 | fait, écart écrit | première ligne en 1,4 à 1,9 s (3 s permises) ; 26 requêtes au plus avant elle (20 permises) | la coque, hors CRM |
| L5F-160 | fait | `LeadsPage.parcours.test.jsx`, « la première page d'abord » | rien |
| L5F-161 | fait | `useApprobationsCount.test.jsx`, « L5F-161 » ; relevé : 0 requête doublée, identité lue une fois | la liste de fichiers de la tâche est périmée : la cause était `src/hooks/useApprobationsCount.js` |
| L5F-163 | fait | `groupesUrgence.test.mjs` et `LeadsPage.vueATraiter.test.jsx`, « L5F-163 » | rien, voir « Contrôle E » |
| L5F-165, 169, 175, 176, 180, 251, 252, 254, 255, 256 | fait | tests cités au tri | rien, voir « Contrôle E » |
| L5F-167, 171, 178, 179 | mesuré, seuil non tenu | voir « Densité » | texte à faire accepter par Reda |
| L5F-170, 249 | fait | l'écran lit déjà `jours_ouvres_retard` (`carteLead.js`, `prochaineActionListe.js`) | textes coupés de L5F-170, voir « Contrôle E » |
| L5F-177, 253 | fait pour la liste et le kanban | `LeadsPage.gestes.test.jsx` | la fiche (`useLeadDraft.js`) |
| L5F-184 | fait | `LeadsPage.parcours.test.jsx`, « après une création » : 3 cas ; `e2e/helpers.js` | rien |
| L5F-186 | fait | 0 texte sous 4,5 pour 1 sur liste et kanban (1440, 1366, 390) ; contour de la recherche 3,19 | contour à montrer à Reda |
| L5F-187 | fait | légende de la carte stylée ; « Nouveau lead » bleu nuit au téléphone aussi (il était doré) ; tests dans `LeadsBoardFeuilleStyle.test.mjs` | rien |
| L5F-188 | fait en partie | squelette aux colonnes réelles, rien avant 1 s : `LeadsPage.etats.test.jsx` | `?ordering=retard` au serveur |
| L5F-189 | fait pour la liste, la carte et la file WhatsApp | `ListView.rendu.test.jsx`, `CallNudgeDesktop.ez2.test.jsx` ; numéro entier à 1280, 1366, 1440, 1600 et 1920 | rien dans mon périmètre |
| L5F-205 | fait | un commit par composant ; 1 213 tests passent | les renvois d'une ligne dans `pages/crm/leads` partent quand la fiche importe le nouveau chemin |
| L5F-248 | fait par la session serveur, `2fba1ce86e` sur `l5-crm-fiche/lot-3-serveur` | lu dans son historique, pas rejoué ici | à réunir avec ce lot |
| « 3 devis » en sombre | fait | `LeadsBoardFeuilleStyle.test.mjs`, « pastille « N devis » » ; relevé à l'écran : texte clair sur fond nuit | le clair ne change pas |
| « Depuis » coupé dans Clients | fait à 1366, 1440 et 1920 | `ClientList.test.jsx`, « ne passent pas sous la colonne figée » ; mesuré : 1 134 px de tableau pour 1 134 visibles | à 1280 il manque 80 px. Des noms ou ICE longs élargissent le tableau |
| Bouton « Nouveau lead » du téléphone (78 px) | pas changé | la réserve de 78 px vient de `.layout-content` ; laisser passer les cartes dessous ne montrerait pas une carte entière de plus, le bouton (143 × 52) la couvrirait | le déplacer dans la barre du haut : au choix de Reda |
| Trois cartes à 1366 | pas changé | voir « Densité » | retirer une information de la carte : au choix de Reda |
| L5F-270 | à fermer | texte dans « Réponses au verdict » | rien |
| L5F-291, 299 | livrés au lot 2 | `RAPPORT-LOT-2-ECRAN.md` | rien |

## Requêtes à l'ouverture (L5F-158, L5F-159)

| Page | 1re ligne, trois passages | Requêtes de données avant elle | Doublées |
|---|---|---|---|
| Liste | 1,89 · 1,84 · 1,88 s | 26 · 26 · 26 | 0 |
| Par étape | 1,45 · 1,88 · 1,86 s | 26 · 26 · 26 | 0 |

- 17 viennent de la coque de l'ERP (cloche, thème, entités, maintenance…) : hors de mon périmètre, à donner à leur propriétaire.
- 5 viennent de la liste : première page, compteurs, canaux, vues enregistrées, probabilités.
- 4 ne partent qu'une fois la première page reçue (L5F-160) ; elles tombent pendant son dessin, d'où 26 et non 22.

Par rôle, le 02/01/2027, base de plus de 250 leads :

| Compte | Page | 1re ligne, trois passages | Requêtes avant elle | Doublées |
|---|---|---|---|---|
| Commercial | Liste | 1,33 · 1,30 · 1,26 s | 26 · 21 · 27 | 0 |
| Commercial | Par étape | 1,20 · 1,21 · 1,21 s | 26 · 27 · 26 | 0 |
| Responsable | Liste | 1,35 · 1,31 · 1,26 s | 29 · 29 · 29 | 0 |
| Responsable | Par étape | 1,23 · 1,23 · 1,25 s | 29 · 29 · 29 | 0 |

## Densité (L5F-167, 171, 178, 179)

| Format | Lignes ou cartes entières | Demandé |
|---|---|---|
| Liste 1440 × 900 | 15 | 16 |
| Liste 1366 × 768 | 12 | 13 |
| Par étape 1440 × 900 | 4 | 5 |
| Par étape 1366 × 768 | 3 | non fixé |
| Téléphone 390 × 844 | 5 | 8 |

Texte proposé : « la maquette, moins les 53 px de l'en-tête de l'ERP : 15 et 12 lignes, 4 cartes à 1440, 3 à 1366 ». Pour le téléphone, l'en-tête n'explique pas tout l'écart (5 pour 8) : les barres du haut et du bas comptent aussi.
« Par étape » à 1366 : je garde la carte entière (3 par colonne). En montrer plus demanderait de retirer une information.

## Décisions prises, visibles à l'écran

1. Après une création, la fiche du lead s'ouvre, saisie express comprise. « Créer un autre » n'ouvre rien.
2. Un lead s'écrit partout « nom prénom ». Les fenêtres d'archivage et de suppression et le cockpit écrivaient « prénom nom ».
3. Une vue garde son dernier nombre exact quand « Archivés » est ouvert. Il s'efface dès qu'on écrit sur un lead ou qu'on change un autre filtre. Un changement fait par un collègue n'est vu qu'à la relecture.
4. Pendant la première seconde, seul « Lecture des leads… » s'affiche (L5F-312), puis le squelette.
5. À 1366, la colonne Téléphone perd sa marge droite pour montrer le numéro entier.

## Tests dont l'attente a changé, et pourquoi

- `LeadsPage.etats` « créer un lead relit la liste » devient « ne relit que lui » : demandé par L5F-184.
- `LeadsPage.gestes`, `LeadsPage.serveurLent` (saisie express) : la fiche est maintenant ouverte devant la liste.
- `e2e/helpers.js`, `e2e/parcours-budget.spec.js` : vérifient que la fiche s'ouvre, puis la ferment.
- `VX95ForgivenessKanbanArchive`, `ListView.rendu`, `CallNudgeDesktop.ez2`, `ListView.confirmMaison` : nouveau message d'annulation, format du numéro, ordre du nom.

## Défaut trouvé en route, corrigé

L'envoi WhatsApp en masse ne proposait que la première page des modèles de message. Le défaut existait avant ce lot ; la garde `check_liste_page1` l'a vu quand la lecture a changé de fichier. Toutes les pages sont lues maintenant : `LeadsPage.gestes.test.jsx`, modèles servis page par page.

## Chez les autres sessions

- Nom du lead (L5F-155) ou commentaires morts : `stages.js:144,211,469`, `CadenceFrise.jsx:66`, `relances/datesSuivi.js:8`, `IdentityRail.jsx`, `SectionContact.jsx:119`, `DevisTab.jsx:229`, `LeadWorkspace.jsx:724,799`, `useLeadDraft.js:427`.
- `LeadWorkspace.jsx` : la liste compte sur `onSaved()` sans argument, puis `onClose()`, à la création. Garder cet ordre.

PR liste-serveur prête : 183bcb486c
