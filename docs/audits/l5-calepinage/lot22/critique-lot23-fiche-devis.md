# Critique de la lane `lot23/fiche-devis` (lecture seule, 06/12/2026)

Commits jugés (`git log --oneline --no-merges origin/dev-lot23..origin/lot23/fiche-devis`) : `7df26cced` ACAL866 (a), `ebb808bc1` ACAL1836.
Aucun checkout ni merge ; fonctions pures extraites par `git archive` et jouées dans un harnais Node (scratchpad).

## ACAL866 (a) — `/ventes/devis/:id` (D-ACAL-247)

| Point | Verdict | Preuve |
|---|---|---|
| (a) la liste lit `?devis=<id>&apercu=1` | ok | `pages/ventes/DevisList.jsx:356-359` (`highlightId` = `searchParams.get('devis')`) ; `pages/ventes/devisList/useDevisEnvoi.js:193-211` (`apercu === '1'` ⇒ `setPreviewDevis(highlightedDevis)`, puis paramètre retiré en `replace`) ; aperçu monté `DevisList.jsx:1222-1228` (`PdfPreviewSheet`). Commande : `git grep -n "apercu" origin/lot23/fiche-devis -- 'frontend/src/**/useDevisEnvoi*'`. |
| (a) devis hors première page / filtré / masqué | ok | `DevisList.jsx:636-650` (T4-X4-005 : absent de la page ⇒ `getDevisById` puis `devisInsere`) ; `highlightedDevis` cherché dans `devis` (tous les chargés, pas la vue filtrée, `DevisList.jsx:462` et commentaire l. 915-916) ; l'effet de l'aperçu a `highlightedDevis` en dépendance (`useDevisEnvoi.js:211`). |
| (b) conflit avec `nouveau` / `action-requise` | ok | `matchRoutes` réel de react-router (v7, `frontend/node_modules`) : `/ventes/devis/nouveau -> nouveau`, `/ventes/devis/action-requise -> action`, `/ventes/devis/62 -> fiche`, `/ventes/devis/62/design -> design` (harnais `m.cjs`). Les routes de module sont à plat (`router/moduleRoutes.jsx:100`, `path: r.path`), le classement est global. |
| (c) garde de permission | ok (pas de fuite) | `router/index.jsx:683` : `authLoader` seul, comme la sœur `/ventes/devis/:id/3d` (l. 685). La fiche ne montre rien du devis : elle lit par id (requête serveur scopée société) puis redirige vers `/ventes/devis`, qui porte `roles: ROLES_VENTES, ...LECTURE_VENTES` (`features/ventes/module.config.jsx:153`). 403 et 404 donnent le même message (`FicheDevisParId.jsx:26`) : rien ne révèle l'existence d'un devis. |
| (d) retour arrière | ok | `FicheDevisParId.jsx:31` `<Navigate … replace />` puis `useDevisEnvoi.js:205-209` `setSearchParams(…, { replace: true })` : la pile est [atelier, `/ventes/devis?devis=<id>`] ; Retour ramène à l'atelier, aucune boucle. |
| (e) lien d'`AtelierCoque.jsx:29` | ok (corrigé de fait) | `features/calepinage/atelier/coque/AtelierCoque.jsx:29` `to: /ventes/devis/${devisId}` existe toujours et mène maintenant à la fiche (au lieu de la page introuvable). |
| (f) commentaire de `module.config.test.jsx` | ok | `features/ventes/module.config.test.jsx:14` dit « n'existe pas **dans ce registre** » : toujours vrai (la route est dans `router/index.jsx`, pas dans `module.config.jsx`) ; aucun `expect` n'affirme l'absence (`grep -n "devis/:id\|toBeUndefined"` : seulement l. 14-15 commentaire, l. 49/78/79 sans rapport). |
| Tests | ok, aucun affaibli | `git diff --numstat … -- '*.test.*'` : `BoutonDevis.test.jsx` 7/7 (seul le `href` attendu passe de `?devis=` à `/ventes/devis/<id>`, conforme à D-ACAL-247) ; `router/index.test.jsx` 64/1 (la ligne retirée est l'import vitest élargi). Les tests de la fiche montent le vrai `FicheDevisParId` ; la déclaration de route est vérifiée sur le source du routeur (regex), pas par le routeur monté. |

## ACAL1836 — `releveTelephone.js::cotesDuToit`

Harnais Node sur le code de la lane (`git archive origin/lot23/fiche-devis …/repere.js …/releveTelephone.js`) :

| Cas | Sortie |
|---|---|
| deux pans 12,4 × 4,3 accolés | 12,4 × 8,6 ; pans 12,4 × 4,3 ×2 — ok |
| toit en L | ensemble `null` ; pans 12,4 × 4,3 et 5 × 4,3 — ok |
| jour 5 cm / 10 cm / 20 cm | 12,4 × 8,7 / 12,4 × 8,7 / `null` |
| recouvrement 5 cm / 10 cm | 12,4 × 8,6 / `null` |
| deux pans tournés de 30° accolés | 12,4 × 8,6 ; pans 12,4 × 4,3 — vrais côtés, pas la boîte englobante — ok |
| un pan tourné de 37° | 12,4 × 8,6 — ok |
| un pan (tableau, ou objet seul comme l'ancien appel) | 12,4 × 8,6 — inchangé ; trapèze seul ⇒ `null` comme avant — ok |
| rectangle + trapèze | ensemble `null` ; pan 2 `null` ⇒ « contour non rectangle, à mesurer sur place » (`ReleveVisite.jsx:519-521`) — ok |
| deux bâtiments éloignés | ensemble `null` — ok |

Tolérances (`releveTelephone.js::rectangleDEnsemble`) : alignement 0,03 (≈ 1,7°), recouvrement ≤ 2 % de l'aire du plus petit pan, écart d'aire ≤ 2 % : raisonnables, le cas courant (jour ou recouvrement de quelques cm) donne bien des cotes d'ensemble. Rotation : `rectangleDuPan` mesure les arêtes (`longueurDe`), donc les vrais côtés.
Pente : le texte de la tâche (`PLAN_AUDIT_CALEPINAGE.md:1826`, écart (6)) demande « les cotes du toit déjà créé (12,4 × 8,6), dites reprises du toit », pas le rampant : rien d'exigé n'est manqué.
Tests : `ReleveVisite.test.jsx` +38/-0 (rien de retiré) ; ils appellent le vrai `cotesDuToit` et rendent le vrai écran avec `roof_layout.zones` à deux pans.

## Constats

JUSTESSE : aucun. RÈGLE : aucun.

FACULTATIF
1. Fidélité à D-ACAL-247 à faire confirmer : la « fiche » est la LISTE des devis, ligne surlignée, avec l'aperçu PDF de la proposition par-dessus (`FicheDevisParId.jsx:31`). Une fois l'aperçu fermé, on est exactement sur l'option écartée par le fondateur (« liste des devis, ligne surlignée », `reponses-fondateur-0612-e.md:10`, qui disait « à construire »). Il n'existe aucun écran de détail de devis (`git grep -ln "DevisDetail\|FicheDevis\b"` : vide) ; c'est l'écran existant le plus proche. Les critères de la mission (paramètres lus, aperçu ouvert même hors page) sont tenus.
2. Un jour entre deux pans est compté dans la cote d'ensemble : deux pans de 4,3 séparés de 5 à 10 cm donnent « Largeur 8,7 » à côté de « Pan nord : 12,4 × 4,3 m / Pan sud : 12,4 × 4,3 m » (harnais). C'est l'emprise dessinée, pas une cote inventée, et la reprise ne part jamais avec « Terminer » ; tolérance asymétrique (jour 10 cm accepté, recouvrement 10 cm refusé).
3. Les cotes sont celles du plan vu du dessus ; la liste dit « Cotes du toit dessiné, pan par pan » (`ReleveVisite.jsx:515`) sans dire « vu du dessus ». Sur un pan à 30°, 4,3 m dessinés font environ 4,97 m le long de la pente. Le comportement existait déjà avant la lane (un pan) et la tâche ne demande pas le rampant.
4. Toit dont AUCUN pan n'est un rectangle (toit à quatre pans : trapèzes et triangles) : `cotesDuToit` renvoie `null`, donc aucune liste « à mesurer sur place » (harnais : « un pan trapèze » ⇒ `null`). Rien n'est faux, mais rien n'est dit.
5. Le jumeau `features/ia/cartes/CarteDevisCree.jsx` pointe toujours vers `?devis=<id>` ; hors du périmètre de D-ACAL-247 (calepinage seul).
6. Le devis est lu deux fois (`FicheDevisParId` puis `DevisList.jsx:644` s'il est absent de la page).

A REPRENDRE: AUCUN
