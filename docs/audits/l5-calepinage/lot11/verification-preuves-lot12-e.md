# Vérification des preuves du lot 12 (e) : trace T5, ACAL1815, ACAL1925, ACAL1643, ACAL1828, mot coupé

Relecteur neuf, lecture seule, 04/12/2026. Sources lues : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-T5.md`, lignes entières de `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (l. 1732, 1805, 1818, 1843), captures et sorties de `C:/dev/taqinor-pile-revue/tmp/preuves/T5/` (h1_a/b/c.png, h1.mjs, h1.json, e1_pan_light/dark.png, e1.mjs, e1.json, f3.mjs, f3_1440.json, f3_375.json, f3_barres_1440.png, f3_barres_375.png, d1.json, d1_toit_sombre_expert.png), code de la tête de `dev-lot12`. Aucune capture refaite, aucune pile lancée.

## Verdicts

| id | verdict de la trace | verdict ici |
|---|---|---|
| ACAL1815 | PROUVEE (avec réserve) | **faux : NON COCHABLE** : le geste joué n'est pas celui de la tâche (voir A.1) |
| ACAL1925 | PROUVEE | **NON COCHABLE** : deux clauses non vues (voir A.2) |
| ACAL1643 | NON-JOUEE | confirmé non jouée à 375 ; jouable sur la pile, geste ci-dessous (B.1) |
| ACAL1828 | NON-JOUEE (« infaisable sans imagerie ») | **en partie faux** : le fond neutre teinté nuit se voit déjà ; le reste est jouable par montage (B.2) ; un trou de code est à trancher (B.2, constat) |

## A.1 — ACAL1815 (l. 1805) : NON COCHABLE

Titre et « fini quand » : à 390 × 664, la pastille « Caler le fond » ne flotte pas sur la barre du bas, le message d'enregistrement passe sous le bouton sans l'écraser, les champs mesurent 44 px, aucun de ces éléments ne se chevauche. Given : calepinage, WebKit iPhone 13, **capteurs simulés**, `?onglet=horizon&mode=expert`, **10 visées puis « Enregistrer le profil »**.

| clause | vue ? | preuve lue |
|---|---|---|
| WebKit iPhone 13, 390 × 664, `?onglet=horizon&mode=expert` | oui | `h1.mjs` : `webkit`, `devices['iPhone 13']`, `viewport {390,664}`, URL `?onglet=horizon&mode=expert` ; `h1_a.png` montre « HORIZON LOINTAIN » |
| capteurs simulés, 10 visées | **non** | `h1.mjs` n'ajoute aucun `addInitScript` de `DeviceOrientationEvent` ni de visée ; aucune saisie d'azimut/hauteur |
| « Enregistrer le profil » touché | **non** | `h1.mjs` touche `getByRole('button',{name:'Enregistrer les contraintes'})` (bloc « Contraintes du site », ids `ciq138-*`), PAS « Enregistrer le profil ». `h1.json::after.msgs` situe « Enregistrer le profil » à y = −1405 (hors écran, jamais touché). Le bouton est d'ailleurs `disabled` tant que le tour est incomplet (`frontend/src/features/calepinage/HorizonPanel.jsx::HorizonPanel`, `disabled={doc.etat !== 'ok' \|\| tourIncomplet}`) |
| message « Profil d'horizon enregistré… » sous le bouton, pleine largeur | **non** | `h1_c.png` montre « Contraintes du site enregistrées pour ce projet. » : autre composant, autre message. Le code de la rangée (`HorizonPanel.jsx`, `flex flex-col items-start gap-2`, message `w-full`) n'est donc pas joué |
| pastille « Caler le fond » au-dessus de la barre du bas | **non** | absente des trois captures. `h1.json::m.fields` la place à (16, 1069, 112 × 44) dans le défileur `cal-coque-centre` (0, 260, 390 × 340, donc bas à y 600) : indice DOM qu'elle est rognée par son défileur, pas une capture. Le relevé de lot 6 (plan l. 1989) disait « puce non faite » ; la règle `frontend/src/styles/roofbuilder.css` l. 638-640 (`.rp9-trace-chips { position: relative; z-index: 0 }`) existe maintenant mais n'est pas montrée |
| champs ≥ 44 px | **non** (pour les champs de l'horizon) | seuls les champs `ciq138-*` (44 de haut) et le bouton « Enregistrer le profil » (156 × 44, hors écran) sont mesurés ; aucun champ de visée / précision de l'onglet Horizon |
| aucun chevauchement | **non**, et contredit | la bannière « Installer Taqinor OS » (`h1.json::m.ban` = 81, 578, 224 × 59) couvre la barre du bas (y 600) dans `h1_a/b/c.png` |

Gestes manquants, exacts : (1) `ctx.addInitScript` de `simulerCapteurs` repris de `frontend/e2e/calepinage-horizon-telephone.spec.js` (l. 16-18), « Démarrer les capteurs », précision 5, 10 × `window.__viser(cap)` + « Enregistrer cette visée » sur 10 caps répartis ; (2) défiler `.cal-panneau-etape-corps` jusqu'à « Enregistrer le profil », toucher, attendre 1,5 s, capture + boîtes du bouton et du `[role=status]` (attendu : y_message ≥ y_bouton + 44, largeur message = largeur de la rangée) ; (3) défiler `.cal-coque-centre` jusqu'à « Caler le fond », capture, puis `document.elementFromPoint` au centre de chaque icône de la barre du bas : l'icône elle-même ; (4) boîtes des `input` de visée et de précision ≥ 44 de haut ; (5) pour séparer la réserve, rejouer après `localStorage.setItem('taqinor-pwa-install-dismissed','1')` (`frontend/src/features/pwa/PwaPrompts.jsx`, `DISMISS_KEY`) ET garder une capture premier passage : la bannière sur la barre du bas est un défaut K-COUCHE-FIXE à classer (ACAL1824), pas une réserve sur ACAL1815.

## A.2 — ACAL1925 (l. 1843) : NON COCHABLE

| clause | vue ? | preuve lue |
|---|---|---|
| panneau d'un pan en Expert, 1440 × 900 | oui | `e1_pan_light.png`, `e1_pan_dark.png` (Expert actif) |
| « Largeur » : étiquette au-dessus du champ | **non en capture** | le haut du panneau est rogné : seuls deux bords de champs sont visibles au-dessus de « Appliquer les cotes ». Seul le DOM l'atteste : `e1.json` « Largeur (m) » étiquette (x 1132, y 7056), champ (x 1132, y 7076) ; code `apps/web/src/scripts/roofPro11/zones.ts` l. 735 `flex min-w-0 flex-col gap-1` |
| « Rotation » au-dessus | oui | « Rotation (°) » au-dessus de son champ dans les deux captures |
| « Rotation du site » au-dessus | oui | idem, « Rotation du site (°) » |
| « Décalage de la copie » au-dessus | oui | idem |
| « Module du pan » au-dessus | oui | idem |
| sélecteur contenu, ne dépasse pas à droite | oui | captures : sélecteur entier, chevron visible ; `e1.json::lab2` select 1087 → 1377, bord du panneau 1424 |
| clair et sombre | oui | les deux captures |
| preuve : « calepinage 2063 … à côté de `Panneaux.dc.html` » | **non** | calepinage 141 de la pile (équivalence acceptable, à dire) ; aucune capture de la maquette `Panneaux.dc.html` dans `T5/` (pas de `m1925*`) |

Gestes manquants : défiler le panneau de ~80 px vers le haut pour que « Largeur (m) » et « Rotation (°) » tiennent ensemble dans la même capture, clair et sombre ; rendre `docs/audits/l5-calepinage/maquettes-v2/Panneaux.dc.html` à 1440 × 900 et la poser à côté. Remarque : `e1.json` relève « Largeur de l'allée (m) » et « Largeur de la coupure (m) » en étiquette À GAUCHE (même y que le champ) ; ce sont d'autres blocs (`coupuresPavage.ts` l. 101), hors des cinq libellés de la tâche : ce n'est pas une clause, mais c'est le même motif (K-COLONNE-ETROITE) à signaler.

## B.1 — ACAL1643 (l. 1732) : jouable sur la pile, sans moyen supplémentaire

Pourquoi 375 a échoué (lu, pas supposé) : `f3.mjs` ne clique « Expert » que si `W > 600` ; à 375 l'atelier s'ouvre en Guidé sur l'étape 3 « Le raccordement » (`f3_barres_375.png`). Or le groupe qui porte « Affiner ma consommation » est `hidden={!(expert || cleEtape === 'panneaux')}` (`frontend/src/features/calepinage/atelier/coque/CoqueAtelier.jsx`, `data-groupe="pose"`, monté par `AtelierCoque.jsx` l. 42) : la grille existe dans le DOM (texte lu dans `f3_375.json::det.txt`) mais avec une boîte nulle, d'où les 12 `fill` en échec (`f0`…`f11` : Timeout).

Geste : à 375 × 812, toucher l'étape « Panneaux » de la barre du bas (ou la bascule « Expert », visible en en-tête dans `f3_barres_375.png`), déplier le tiroir, défiler `.cal-panneau-etape-corps` jusqu'à « Affiner ma consommation », l'ouvrir, ouvrir « Mes factures », remplir les mois (la tâche dit 3 mois, `f3` en remplit 12 : garder 3 pour coller au Given, 12 en plus si on veut). Montage plus court et équivalent : remplir à 1440 comme `f3`, puis `page.setViewportSize({width:375,height:812})` dans la même page et faire le même chemin. Mesure : 12 colonnes `J…D` dans la boîte de `details` (`scrollWidth == clientWidth`) + capture. À 1440 la clause est vue (`f3_barres_1440.png`, `f3_1440.json::barsMeasure` : 12 colonnes 1087 → 1377 dans une boîte de 290, `sw = 290`).

Clause « les chiffres clés du panneau ne se chevauchent plus » : à 1440, pas de superposition sur `f3_barres_1440.png`, mais le libellé « AUTOCONSOMMATION » est coupé au milieu du mot (C) : à juger avec la tâche (jumeau déclaré : « les chiffres clés d'Affiner ma consommation : même colonne »).

## B.2 — ACAL1828 (l. 1818) : jouable en partie sur la pile, le reste par montage

Ce que dit la tâche elle-même : « Jumeaux : le fond neutre sans photo (pile de revue) : teinté par le même réglage » et « la pile de revue n'a pas de photo aérienne (clé factice) — la lisibilité sur photo se juge avec une vraie clé ». La clause (1) a donc deux parties.

1. **Fond neutre teinté nuit : jouable, et déjà visible.** Code : `apps/web/src/lib/roofConfig.ts::styleSansImagerie` et `brancherRepliImagerie` posent `FOND_SANS_IMAGERIE_SOMBRE = '#0a0f2a'` en sombre, `'#e7e5df'` en clair, et le repeignent à la bascule de `html.dark` (MutationObserver) ; `mapDraw.ts::peindreFondNeutreSelonTheme` fait de même. Les captures le montrent : fond de carte clair dans `e1_pan_light.png`, nuit dans `e1_pan_dark.png` et `d1_toit_sombre_expert.png`. Il manque seulement la mesure : lire le pixel du canevas dans une zone vide de la carte en clair puis en sombre (attendu ≈ rgb(231,229,223) puis ≈ rgb(10,15,42)). « Infaisable » est faux pour cette partie.
2. **Photo −15 % saturation, −6 % luminosité : jouable par montage, sans vraie clé.** Le réglage ne s'applique qu'aux couches de **fond importé** (`apps/web/src/scripts/roofPro11/underlay.ts::specCoucheFond` et `peintureFondSelonTheme` → `rp9-underlay-photo` / `rp9-underlay-plan`, source `image` locale, « aucune tuile, aucun service tiers »). Geste : importer une photo (JPEG local) comme fond, la caler (« Caler le fond », deux points + distance), puis basculer `html.dark` et comparer le même pixel de la photo clair/sombre (attendu : saturation réduite, luminosité ≤ 94 %). Prérequis à vérifier sur la pile : le stockage des fonds (URL pré-signée, `mapDraw.ts::setFond` / `RessourceFond`) ; non vérifié ici.
3. **Planche v1 | v2 | réel + verdict d'un relecteur neuf : jouable sur la pile.** `frontend/e2e/calepinage-maquettes.spec.js` porte l'écran `ToitSombre` (l. 80) et écrit `<Nom>-trio.png` (l. 17) quand `CAL_MAQUETTES_SORTIE` est posé ; un état non atteignable est légendé sans échec (l. 23-25). Rien n'exige l'imagerie.

**Constat de code (à trancher, pas une preuve) :** la couche satellite de base (`roofConfig.ts`, couche `mapbox-satellite` de type `raster`, ou style hybride MapTiler) ne reçoit AUCUN `raster-saturation` / `raster-brightness-max` : `git grep "raster-saturation"` dans `apps/web/src` et `frontend/src` ne trouve que `underlay.ts` l. 410-413. Avec une vraie clé, la « carte » vue en sombre (la photo satellite) resterait donc à pleine luminosité ; seule une photo importée serait assombrie. Si « photo » dans l'écart (1) désigne l'imagerie satellite (« la carte reste gris clair… → carte assombrie »), la tâche n'est pas faite pour ce cas. Montage pour le trancher sans vraie clé : `page.route('https://api.mapbox.com/v4/mapbox.satellite/**', r => r.fulfill({path: 'tuile.jpg'}))` avec un jeton factice posé, puis `map.getPaintProperty('mapbox-satellite','raster-saturation')` ou comparaison de pixels clair/sombre.

## C — « AUTOCONSOMMAT / ION »

Écran : atelier Expert, 1440 × 900, panneau de droite, « Affiner ma consommation », bandeau de synthèse sous la grille « Mes factures » (vu sur `f3_barres_1440.png` : « AUTOCONSOMMAT » / « ION » sous le chiffre de la 2e colonne).

Balisage : `apps/web/src/scripts/roofPro11/consumptionMarkup.ts` l. 37-39, `<dt class="tech-label …">Autoconsommation</dt>` dans `<dl class="grid grid-cols-2 …">`.

Règle en cause : `frontend/src/styles/roofbuilder.css` l. 78

```css
.rp9-host #rp9-cons-panel > dl dt { letter-spacing: 0.12em; overflow-wrap: anywhere; }
```

avec `.rp9-host .tech-label` (l. 67-73 : 0.75rem, 700, `text-transform: uppercase`) et l. 77 (deux colonnes `minmax(0, 1fr)`). La colonne fait (290 − 24) / 2 ≈ 133 px ; mesuré sur la capture, « AUTOCONSOMMAT » occupe ≈ 130 px pour 13 lettres, soit ≈ 160 px pour le mot entier : il ne tient pas, et `overflow-wrap: anywhere` l'autorise à se couper n'importe où.

Plus petite correction (une ligne, CSS seul, aucun golden touché) : remplacer, sur cette seule règle, `overflow-wrap: anywhere` par `hyphens: auto` (`frontend/index.html` porte `lang="fr"`), ce qui donne « AUTOCONSOM- / MATION » avec un trait d'union. Les deux autres voies sont moins petites : baisser l'espacement des lettres ne suffit pas (≈ 137 px sans espacement, toujours > 133) ; un `&shy;` dans `consumptionMarkup.ts` impose de régénérer trois goldens (`frontend/src/features/calepinage/__golden__/toitureDesign.{calepinage,devis,lead}.html`, qui recopient ce `dt`). Non vérifié en rendu : la césure française de WebKit/Chromium sur ce mot.

## Ce qui n'est PAS couvert

Aucune capture rejouée, aucun test lancé. Les autres lignes de T5 (ACAL1276, 1808, 1819, 1825) ne sont pas vérifiées ici. Le prérequis de stockage des fonds importés (B.2, point 2) et le rendu de `hyphens: auto` (C) ne sont pas vérifiés.
