# Critique du commit 0aa5ff36d (origin/lot24/ecran-devis) : écran de détail d'un devis à `/ventes/devis/:id`

Vérificateur en lecture seule, 15/12/2026. Lu : `git show 0aa5ff36d` (5 fichiers), le code réel de l'appelant
(`DevisList.jsx`, `DevisRow.jsx`, `ventesSlice.js`, `moduleRoutes.jsx`, `moduleGating.js`, `index.jsx`), et côté serveur
`apps/ventes/views/devis.py`, `serializers.py`, `models.py`, `domain/argent.py`, `selectors_calepinage.py`.
**Aucun test n'a été exécuté** : le `node_modules` partagé est cassé au moment de la critique (vitest :
`Cannot find module '@asamuzakjp/css-color'` depuis `jsdom`, deux `npm ci` en cours, pid 11008 et 19792).
Ce qui suit vient de la lecture du code et de deux scripts Node qui comparent le rendu des icônes (point 3).

## 1. Sécurité et rôles : ok
- **Même garde que la liste, à l'identique.** Liste : `module.config.jsx:153` `{ path: '/ventes/devis', roles: ROLES_VENTES, ...LECTURE_VENTES }`
  avec `ROLES_VENTES = ['normal','responsable','admin']` et `LECTURE_VENTES = { perm: 'ventes_voir', permRepliPalier: REPLI_ROLES }` (l.52-53),
  passée par `moduleRoutes.jsx:97-98` : `moduleLoader('ventes', roleLoader(roles, perm, permRepliPalier, permModule=undefined))` (clé `key: 'ventes'`, l.88).
  Nouvelle route (`index.jsx:685`) : `moduleLoader('ventes', roleLoader(['normal','responsable','admin'], 'ventes_voir', REPLI_ROLES))`.
  Mêmes arguments et même enveloppe. Le seul écart est textuel : la liste des rôles est recopiée au lieu de réutiliser la constante (FACULTATIF).
- **Technicien** (rôle fin, permissions servies, sans `ventes_voir`) : `estAutoriseEntree` (moduleGating.js:91-100) renvoie `perms.includes('ventes_voir')`, donc faux, donc `/403`.
  **Compte sans le module ventes** : `moduleLoader` (index.jsx:367-375) redirige vers `/app-non-activee?app=ventes`.
- **Autre société** : `getDevisById` appelle `GET /ventes/devis/<id>/` (ventesApi.js:64), traité par `DevisViewSet`. Celui-ci hérite de `CompanyScopedModelViewSet`
  (views/devis.py:224-234, `get_queryset` l.297), donc un devis d'une autre société répond 404. La fiche traite 404 et 403 comme « introuvable »
  (FicheDevisParId.jsx:200).
- **`prix_achat` et marge** : `LigneDevis` ne porte aucun champ de prix d'achat (models.py:620-850, recherche `achat|marge|cout` sans résultat).
  `marge_snapshot` est servi seulement à qui a `marge_voir` (serializers.py:1060-1085). Ni la fiche ni `DevisRow.jsx` ne le lisent
  (la recherche `marge|prix_achat` dans DevisRow ne trouve qu'un commentaire, l.917). Le test « jamais le prix d'achat » de la fiche est pertinent.

## 2. Chiffres : aucun chiffre faux, mais le sous-total et la remise ne s'affichent presque jamais
- Le garde-fou tient. Sous-total et Remise n'apparaissent que si `htBrut − remise` retombe au centime sur le `total_ht` servi
  (`chaineTotaux`, FicheDevisParId.jsx:33-46). Quand ils apparaissent, ils valent ceux du PDF : le PDF imprime le même `ht_brut`
  et la même `remise` du noyau (`templates/pdf/_chaine_totaux.html`, `builder._canonical_totaux` l.1209-1267), et le JS est le miroir du noyau
  (`remise.js::totauxCanoniques`). Total HT, TVA et TTC sont toujours ceux du serveur.
  **Je n'ai trouvé aucun cas où l'écran affiche un montant différent du PDF.**
- **En revanche, la dérivation échoue sur presque tous les devis réels**, et l'écran omet alors ces deux lignes :
  - **ARRONDI-100** : la vue NET applique TOUJOURS le palier de 100 MAD (`domain/argent.py:195-201`, `arrondi_pas=PAS_ARRONDI_DEVIS`),
    donc `total_ht = ht_brut − remise − arrondi`. La fiche appelle `totauxCanoniques(lignes, remise)` sans `arrondiPas`, donc dès que l'arrondi
    est non nul (TTC avant arrondi qui n'est pas un multiple de 100 MAD, c'est-à-dire presque toujours), Sous-total et Remise disparaissent.
    Une remise accordée au client n'apparaît alors nulle part sur l'écran, alors que le PDF imprime Sous-total, Remise (x %), Arrondi et Total HT.
    Le test de la lane passe parce que son exemple a été choisi avec un TTC rond : 2 700, multiple de 100, donc arrondi nul
    (FicheDevisParId.test.jsx:37). Ce cas ne représente pas la production.
  - Les mêmes lignes sont aussi omises (sans faux chiffre) dans ces cas :
    - devis multi-villas ×N : `total_ht` est ×N (argent.py:207-208) alors que les lignes sont par villa ;
    - devis à deux options dont l'option effective est « sans batterie » : les lignes servies portent les deux options ;
    - lignes optionnelles activées.
  - **Agricole et TVA par ligne** : sans effet, la TVA n'entre pas dans `htBrut` et la TVA affichée est celle du serveur.
  - **C&I en HT** : je n'ai trouvé aucun mode PDF « HT seul » (recherche `en_ht|afficher_ttc|…` dans builder.py sans résultat).
    Le TTC affiché est celui du serveur.
- **Recommandation** : n'afficher que les totaux servis (Total HT, TVA, Total TTC) et supprimer `chaineTotaux` et son import.
  Une dérivation qui tombe presque toujours ne fait que de la complexité, avec un risque futur de dérive.
  L'autre voie, servir `ht_brut`, `remise` et `arrondi`, serait une fonction nouvelle, ce que la décision du 15/12 exclut.

## 3. Sans la prop `ficheId` : aucune régression
- Diff de `DevisList.jsx`, ligne à ligne : chaque changement est conditionné par `fiche = ficheId != null`.
  - `relire` : branche `fetchDevis(requete)` inchangée.
  - Effet de chargement : `if (fiche) return`. La nouvelle dépendance `fiche` est constante, donc pas de chargement supplémentaire.
  - `filteredDevis` : la branche liste est inchangée.
  - Squelette, erreur, en-tête, Chrome, `highlightMissing`, état vide, board, pagination : tous gardés par `!fiche`.
  - Suppression : `toast` puis `relire()` au lieu de l'inverse, sans effet observable.
  Le seul autre appelant, `devisList.testHelpers.jsx:19`, monte `<DevisList />` sans prop.
- **Golden `DevisList.golden.test.jsx`** : les fichiers `__golden__/*.html` sont identiques entre origin/main et la branche
  (`git diff --stat origin/main 0aa5ff36d -- frontend/src/pages/ventes/` ne liste que DevisList.jsx).
  La version de lucide-react installée est 1.20.0, celle du lockfile est 1.70.0 (`package-lock.json:9012`).
  J'ai rendu les 543 SVG lucide des 5 goldens avec la version installée. Les chemins sont identiques.
  En revanche, `MoreHorizontal` rend `class="lucide lucide-ellipsis"` alors que les goldens attendent
  `lucide lucide-ellipsis lucide-more-horizontal` (la classe d'alias ajoutée en 1.70). Cette classe apparaît dans
  **exactement 4 goldens** : liste (9), menu-plus (16), modales (36), panneaux-ligne (20). Elle est absente de kanban.
  Cela correspond aux 4 rouges de la lane. Ces rouges sont donc **déjà présents** avec ce `node_modules` sur origin/main, et la branche
  n'y est pour rien. La CI, qui installe 1.70, n'est pas concernée.
  Non exécuté : `node_modules` cassé, voir l'en-tête.

## 4. `useServerSavedViews` en mode fiche
- `useServerSavedViews.js:79` (`useEffect(() => { refresh() })`) envoie une requête inutile à chaque ouverture de la fiche.
  Aucun effet sur la justesse : FACULTATIF.

## 5. Liens
- **`?devis=<id>&apercu=1`** : le chemin de la liste n'est pas touché (`useDevisEnvoi.js:198` lit `apercu`, branche `!fiche`). Le lien reste servi. Lu, non exécuté.
- `CarteDevisCree.jsx:43` (« Voir le devis ») et `AtelierCoque.jsx:29` pointent bien vers `/ventes/devis/${id}`.
- **Non fait** : `BoutonDevis.jsx:931-933`, le bouton « **Voir le devis** » après rattachement (`retour.rattache`), pointe encore vers
  `/ventes/devis?devis=<id>`, c'est-à-dire la liste avec la ligne surlignée, pas la nouvelle fiche. C'est un jumeau qui n'a pas été mis à jour.
  Même chose pour les liens « voir le devis » de `EtapeResultats.jsx:98`, `:210` et `:262`.
  Autres ouvertures d'un devis restées sur la liste, à trancher : `BoutonDevis.jsx:670` (Ouvrir <successeur>), `:764` (`cal-devis-lie-lien`),
  `:998` (Ouvrir le devis existant), `OutilPosePompage.jsx:20`.
- **Défaut nouveau en mode fiche** : le bouton VNT80 « Ouvrir <réf> », qui s'affiche quand le serveur refuse un geste en nommant un autre devis
  (`DevisRow.jsx:1040`), appelle `ouvrirDevis` (`DevisList.jsx:376-380`). Celui-ci pose `?devis=<autre>` sur l'URL de la fiche, mais en mode fiche
  `filteredDevis` ne garde que `ficheId` (diff, l.72 de DevisList.jsx). Le clic ne montre donc rien : le bouton est mort.
  Un devis remplacé ouvert depuis le calepinage tombe exactement dans ce cas.
  À faire : en mode fiche, `ouvrirDevis(id)` doit faire `navigate('/ventes/devis/' + id)`. Ce comportement n'a pas été exécuté.

## 6. `router/index.test.jsx`
- Les deux nouveaux tests lisent le texte source : présence de la chaîne du loader, absence de `<Navigate` dans la fiche.
  Ils prouvent seulement que ce texte existe. Ils ne prouvent pas que la garde est équivalente à celle de la liste,
  ni qu'un Technicien est refusé.
- Retirer les anciens tests de redirection est légitime, puisque le comportement a changé, et leurs cas utiles (404, `abc`, réseau)
  ont été déplacés et montés pour de vrai dans `FicheDevisParId.test.jsx`.
- À mettre à la place :
  - importer `moduleConfigs` et vérifier que l'entrée `/ventes/devis` porte les mêmes `roles`, `perm` et `permRepliPalier` que la route de la fiche,
    de préférence via une constante exportée et partagée, plutôt qu'une chaîne recopiée ;
  - appeler `estAutoriseEntree` avec ces arguments pour un Technicien (permissions sans `ventes_voir`, résultat faux),
    un Commercial (vrai) et un compte légacy de palier `normal` (vrai).

## 7. Registres
- `docs/CODEMAP.md`, section « Routes », « Core (`router/index.jsx`) » (vers la l.498) : la liste cite `/ventes/devis/:id/3d`,
  `/ventes/devis/:id/design` et `/devis-design/:id`, mais pas `/ventes/devis/:id`. L'omission date d'ACAL866 ; c'est désormais un vrai écran,
  à déclarer avec `features/ventes/FicheDevisParId.jsx`.
- `features/calepinage/E2E_HOOKS.md` : rien à ajouter. La fiche n'est pas un écran du calepinage, et la ligne `cal-devis-ouvrir` (l.129)
  dit déjà `/ventes/devis/<id>`.

## FACULTATIF (hors justesse)
- `index.jsx:685` : utiliser la constante `ROLES_VENTES` et `LECTURE_VENTES` (à exporter) au lieu de recopier la liste des rôles.
- Si `rafraichirDevis` échoue alors que la liste répond, la tranche relit la page de liste (`ventesSlice.js:86-89`).
  La ligne du store redevient alors légère et sans `lignes` (`DevisListeSerializer.lignes = None`, serializers.py:1135),
  et la fiche affirmerait « Ce devis ne contient aucune ligne ». Cas étroit.
- Multi-villas : Total HT ×N sous des lignes par villa, sans mention « ×N ». Le chiffre est juste, mais la lecture est déroutante.
- L'aperçu du PDF en mode fiche appelle `pdf.handlePreview` sous `peutPdf`, le même geste que le menu (DevisRow.jsx:617). Rien à faire.

## Verdicts
| Point | Verdict |
|---|---|
| 1 Garde, rôles, société, prix d'achat | ok |
| 2 Chiffres | ok (aucun faux) ; partiel (Sous-total et Remise presque toujours omis à cause d'ARRONDI-100) |
| 3 Liste sans prop | ok ; golden : 4 rouges déjà présents (lucide 1.20 contre 1.70, `lucide-more-horizontal`) |
| 4 Vues sauvegardées | facultatif |
| 5 Liens | `?apercu=1` ok ; CarteDevisCree ok ; BoutonDevis:931 non-fait ; « Ouvrir <réf> » en fiche : régression du mode fiche |
| 6 Tests du routeur | partiel (preuve textuelle seulement) |
| 7 CODEMAP | non-fait |

NON VÉRIFIÉ : aucun test exécuté (`node_modules` partagé cassé pendant la critique) ; `FicheDevisParId.test.jsx` et eslint ne sont pas rejoués ici.

A REPRENDRE: 1. frontend/src/pages/ventes/DevisList.jsx:376 — en mode fiche, `ouvrirDevis(id)` doit naviguer vers `/ventes/devis/${id}` (aujourd'hui le bouton « Ouvrir <réf> » ne fait rien), avec un test dans FicheDevisParId.test.jsx. 2. frontend/src/features/calepinage/BoutonDevis.jsx:931 — « Voir le devis » doit pointer vers `/ventes/devis/${retour.rattache}` ; même chose pour les liens « voir le devis » de EtapeResultats.jsx:98/210/262 (BoutonDevis:670/764/998 et OutilPosePompage:20 à trancher). 3. frontend/src/features/ventes/FicheDevisParId.jsx:33-46,150-154 — n'afficher que les totaux servis (Total HT, TVA, TTC) et supprimer la dérivation Sous-total/Remise, qui tombe dès qu'il y a un arrondi ARRONDI-100, c'est-à-dire presque toujours ; le test l.37 ne couvre qu'un TTC rond. 4. docs/CODEMAP.md (Routes, Core, vers la l.498) — déclarer `/ventes/devis/:id` (FicheDevisParId).
