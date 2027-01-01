# Rapport du lot 2, écran

État au 01/01/2027. Branche de travail : `claude/focused-ramanujan-syzdet`, partie de `main` 3586b18780, qui contient `main` 4f1bf4691a
(PR 1818 fusionnée) et `l5-crm-fiche/lot-2-serveur` 3bb1d77803. Rien de visible ne change dans la fiche au repos.

## Les neuf points

| Point | État | Ce qui est fait | Test (rouge avant, vert après) |
|---|---|---|---|
| 1. L5F-299, 165 | Fait | Le nombre de fiches masquées est écrit dès la première page, par toutes les entrées, avec `perdus_ou_opposes`. Un serveur sans cette clé garde l'ancien comportement. | `LeadsPage.vueATraiter.test.jsx` : ouverture normale, `?view=liste`, `?view=kanban`, lien avec filtre ; la page 2 ne répond jamais. 3 des 4 rouges avant (l'ouverture normale allait déjà). |
| 2. Bilan après « Annuler » | Fait | « N mis à jour » part au clic sur « Annuler » (changement d'étape, archivage, restauration). | `LeadsPage.gestes.test.jsx`, trois cas ; rouge prouvé sur les deux cas d'étape |
| 3. Densité à 1366 × 768 | Liste faite ; « Par étape » : impossible sans retirer, voir plus bas | La date passée à la ligne portait la rangée à 46 px. Les deux lignes tiennent maintenant dans 38 px : 12 rangées entières. | `leads-density.spec.js`, « le rappel dépassé ne grandit pas la rangée » ; sur `main` : 46 px, 10 rangées |
| 4. Détail du score | Fait | L'infobulle n'écrivait que trois raisons et mettait « + » devant un nombre négatif. Elle les écrit toutes, avec leur signe (« −4 », jamais « +-4 »). La fenêtre de la fiche les montrait déjà toutes. | `LeadScore.vx221.test.jsx` (rouge avant), `IdentityRail.test.jsx` (verrou : vert avant aussi) |
| 5. L5F-163, 164 | Texte prêt pour la PR, plus bas | | |
| 6. Quatre images de référence | Pas fait, voir plus bas | | |
| 7. L5F-291 | Fait, sans lien vers « Contrôle » | « Attribution des leads » et « Cockpit d'équipe » quittent le menu et le rail du CRM quand `/auth/me/` dit qu'ils sont vides pour ce compte. Les adresses restent ouvertes et la page dit son refus, comme avant. | `ActiveAppContext.test.jsx` (par rôle, et aucune autre entrée perdue), `CoqueSuivi.test.jsx` |
| 8. L5F-142 | Fait | Ouvrir une fiche par son adresse la lit une fois au lieu de deux. Depuis la liste, la relecture complète reste. | `LeadDetailPage.test.jsx`, `LeadWorkspace.skeleton.test.jsx` |
| 8. L5F-143 | Mesuré ici seulement | Tableau plus bas. À mesurer sur la pile de revue avant de cocher. | |

Vérifié contre l'API du lot 2 lancée ici : sur 40 fiches, la somme des raisons est égale au score 40 fois. Le nombre est écrit par les trois adresses.
Cette base n'a ni perdu ni opposé : le cas « perdus et opposés ensemble » n'est prouvé que par les tests.

## « Par étape » à 1366 × 768 : ce qui empêche la quatrième carte

| Mesure | Hauteur |
|---|---|
| En-tête de l'ERP, bandeau, rangée des vues et marges, jusqu'au haut du tableau | 192 px |
| Tête de colonne jusqu'à la première carte | 67 px |
| Place pour les cartes, jusqu'à « Voir les N suivantes » | 431 px (de 259 à 690) |
| Quatre cartes de 100 px et trois écarts de 8 px | 424 px : **tient, 7 px de reste** |

Une carte fait 100 px quand le nom et l'action tiennent chacun sur une ligne : quatre cartes sont alors entières, menu ouvert ou réduit.
Un nom sur deux lignes ajoute 18 px. Un rappel dépassé, qui écrit sa date sous l'action, aussi. Une seule de ces lignes dépasse déjà
la place de 11 px. Avec les deux, la carte fait 136 px et trois tiennent.
La maquette montre quatre cartes, dont une à deux lignes, parce qu'elle n'a pas l'en-tête de 53 px de l'ERP.
La tâche reste ouverte : aucune information n'est coupée et l'en-tête n'est pas touché.

### Deux options, à décider par Reda

Place : 431 px. Carte nue : 100 px. Chaque ligne en plus : 18 px. Quatre cartes et leurs trois écarts demandent 424 px sans ligne en plus.

| Carte | Hauteur | Quatre cartes et trois écarts | Dépasse la place de |
|---|---|---|---|
| Nom et action sur une ligne | 100 px | 424 px | tient (7 px de reste) |
| Une des quatre a une ligne en plus | 100 et 118 px | 442 px | 11 px |
| Les quatre ont une ligne en plus | 118 px | 496 px | 65 px |
| Les quatre ont les deux lignes en plus | 136 px | 568 px | 137 px |

| Option | Ce qu'elle gagne | Ce qu'elle retire |
|---|---|---|
| A. Une seule ligne pour le nom, une seule pour l'action | 36 px par carte : les quatre tiennent toujours | La fin des noms longs (lue au survol ou en ouvrant la fiche) et la date du rappel dépassé (le nombre de jours de retard reste) |
| B. Garder les cartes, gagner la hauteur ailleurs | L'en-tête de l'ERP fait 53 px : le retirer sur cet écran donne 484 px : assez pour trois lignes en plus réparties sur les quatre cartes (478 px), pas pour quatre (496 px) | Sur cet écran : le chemin, la recherche générale, les notifications, la langue et le thème, à remettre ailleurs |

Aucune option ne garde tout : B ne garantit pas quatre cartes quand toutes ont une ligne en plus (il manque 12 px).

## L5F-143 : ouvrir une fiche par son adresse

Pile locale, 1440 × 900, trois fiches, trois fois chacune, en millisecondes. « Visible » : le nom de la fiche est à l'écran ; « posée » : plus aucune requête.

| | Lectures de la fiche | Visible, médiane (min à max) | Posée, médiane (min à max) |
|---|---|---|---|
| Avant (`main` 3586b18780) | 2 | 1 275 (1 224 à 1 807) | 2 369 (2 174 à 2 454) |
| Après | 1 | 1 229 (1 156 à 1 304) | 2 309 (2 110 à 2 439) |

Sous les 3 s, mais le gain de temps est dans le bruit : ce qui est prouvé, c'est une lecture de moins. Requête la plus lente, presque toujours : `stock/produits/` (278 à 469 ms).

## Point 5 : texte pour la PR

**L5F-163, les quatre places.** « Rappels », « Chauds », « Touche due » et « ≥ 7 tentatives » sont des puces du panneau « Filtres »,
sous « Plus de filtres » (`QuickFilterChips.jsx`, posé par `BarreLeads.jsx`). Au téléphone, le même bouton les porte.

**L5F-164, les tris gardés.** « Plus ancien d'abord », « Priorité haute d'abord » et « Score (chauds d'abord) » restent dans le menu « Tri », après « Nom ».
Les deux tests qui figeaient l'ancien défaut, dans `features/crm/stages.test.mjs` :
« « tri » est un ORDRE, pas un filtre : défaut « recent », ignoré par filterLeads, options complètes » et
« L5F-085 : tris exportés — clés, libellés, et sortLeads ne mute pas son entrée ».

## Point 6 : les quatre images

Elles sont fabriquées par la CI : le travail `e2e-full` de `release-verify.yml` joue `npx playwright test --grep @visual`, écrit les images absentes
et les dépose dans l'artefact `visual-baselines`. Deux obstacles ici :
- la seule passe récente (53083881230) a tourné sur 8f7bf9c210, avant la fusion de la PR 1817 : ses images sont périmées ;
- cet environnement refuse l'hôte qui sert les artefacts (`productionresultssa2.blob.core.windows.net`). Je n'ai pas contourné.

Depuis un poste qui a accès, sur `main` ou après la fusion du lot :

```bash
gh workflow run release-verify.yml --ref main
```

```bash
gh run download <numéro du run> -n visual-baselines -D images
```

Relire puis garder seulement les quatre images `leads-kanban` (clair, sombre) et `apx-leads-board` (light, dark), dans `frontend/e2e/visual.spec.js-snapshots/`.

## Point 7 : l'entrée « Contrôle »

L'écran n'est pas sur `main` : il n'y a que le bloc `ControleSuiviPanel.jsx` du cockpit. Aucune entrée n'est donc ajoutée, pour ne pas poser de lien mort.
La campagne suivi ajoute avec son écran une ligne dans `nav.items` et la même garde sur la route, dans `features/crm/module.config.jsx` :

```jsx
{ to: '/crm/controle', label: 'Contrôle', icon: navIcon(Users), roles: ['responsable', 'admin'] },
{ path: '/crm/controle', element: <ControleSuiviPage />, roles: ['responsable', 'admin'] },
```

L'adresse, le nom du composant et les rôles sont une proposition. `RailCrm.jsx` est à la campagne suivi ; je n'y ai touché que pour la règle de L5F-291.

## Contrôles

| Contrôle | Résultat |
|---|---|
| vitest (CRM, devis) | 333 fichiers, 4 898 tests : 4 897 verts au passage complet ; le dernier, adapté (`serveurLent`, saisie express), rejoué seul avec son fichier : 19 verts |
| `node --test` (feuilles de style) | 4 586 verts, 0 rouge |
| `leads-density`, `leads-board`, `leads.spec`, `ux-bulk-edit-undo` | 32 verts, 1 sauté |
| `mobile.spec` | 12 verts |
| `ci_guards.py stage-names` | 202 gardes, 2 rouges : `test_nightly_qa_scripts` (PowerShell absent ici) et `test_ci_guards` (deux cas). Mêmes rouges que lors du lot 1, où la CI les avait jugés verts. |

`ux-bulk-edit-undo` cherchait « Sélectionner la ligne 1 » sans exiger le libellé exact : dès dix tickets, « ligne 10 » répondait aussi.
Les quatre sélecteurs exigent maintenant le libellé exact ; ce que le script vérifie ne change pas.

Ces scripts ont tourné sur une base locale de plus de 460 leads.

## L5F-069 : « Discussion ouverte »

- **Branché.** « WhatsApp en masse » dans la liste : ouvrir un lien de la file appelle `POST leads/<id>/discussion-ouverte/` une fois, avec
  le modèle choisi. L'appel part après l'ouverture ; son échec ne bloque rien et n'affiche rien. Sans numéro visible, aucun appel.
- **Essai réel en local.** Un clic, un appel (201), et l'historique de la fiche montre « Discussion ouverte, message préparé « … » ».
- **Test.** `LeadsPage.gestes.test.jsx`, « L5F-069 » : rouge avant, vert après.
- **Pas branché sur la fiche, exprès.** La fiche n'a pas encore de liste de modèles à choisir : c'est L5F-235. Ses messages d'étape et
  de visite ont déjà leur propre trace ; les envoyer aussi ici écrirait deux lignes pour une ouverture.

## Un lead créé n'apparaissait pas dans une longue liste

- **Cause.** Le lead créé entrait bien dans la liste en mémoire, mais l'écran ne montre que les 200 premières lignes (par étape : 4 cartes
  par colonne, 20 au doigt). Trié par urgence, un lead neuf se range après les retards : au-delà du plafond, il n'était pas affiché.
  Le défaut touchait aussi l'ordinateur. En saisie express, le lead attendait en plus sa relecture par le serveur.
- **Correction.** Un lead créé depuis l'ouverture de la page entre dans la liste dès la réponse du serveur, est toujours affiché, à sa place dans
  l'ordre, et l'écran défile jusqu'à lui. Le plafond reste : une ligne de plus, pas toutes.
- **Test.** `LeadsPage.vueATraiter.test.jsx`, « plus de 300 leads » : 320 leads, liste et « Par étape », création et saisie express, sans aucune
  relecture du serveur. Quatre cas rouges avant, verts après.
- **En vrai.** `mobile.spec` (« a freshly-created lead card… »), rouge sur une grosse base avant la correction, passe avec plus de 460 leads.
- **Limite.** Une vue qui exclut le lead (« En retard », une recherche, un filtre) ne le montre toujours pas.

## Pas fait

- Les libellés des raisons du Froid et les six phrases « touche » → « étape » proposés par la session serveur : décision à prendre d'abord.
- Le contrôle E (captures à côté de la maquette) des tâches 163 et 165.
