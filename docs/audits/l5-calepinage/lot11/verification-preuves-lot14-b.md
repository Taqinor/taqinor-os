# Vérification des preuves du lot 14 (partie B) : trace RJc (rejeu des refus du lot 13-c)

Vérificateur adverse, lecture seule, 2026-12-05, worktree `calepinage-l5-lot-11-22be67` (branche `dev-lot14`), code servi lu à `c5ea98c4e` (`git show c5ea98c4e:<fichier>`), observations lues à HEAD (`ff0d58642`).
Sources lues : les lignes entières du plan `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (l.1474 ACAL1321, l.1563 ACAL1417, l.1564 ACAL1418, l.1565 ACAL1419, l.1586 ACAL1610, l.1626 ACAL1909, l.1833 ACAL1913, l.1937 ACAL2022) ; le refus précédent `verification-preuves-lot13-c.md` ; la trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-RJc.md`.
Captures ouvertes et regardées dans `C:/dev/taqinor-pile-revue/tmp/preuves/RJc/` : `s1321_carte.png`, `s1321neg_carte.png`, `s1321neg_total.png`, `s1418_total.png`, `s1418_bande.png`, `1418_avant_total.png`, `1418_avant_carte.png`, `g1610_1saisi_lignes.png`, `g1610_2relu3_lignes.png`, `g1610_2relu3_barres.png`, `g1610_3relu4_lignes.png`, `g1909_2relu3_lignes.png`, `g1909_3relu4_lignes.png`, `1913_avant.png`, `1913_apres_msg.png`, `1913_apres.png`, `1419_main_design.png`, `1419_auto_menu.png`, `1419_auto_design_1.png`, `1419_auto_design_2.png`, `a1417b_refus.png`, `a1417b_confirme.png`, `a1417m_refus.png`.
Sorties lues : `s1321.json`, `s1321neg.json`, `s1418.json`, `a1418b.json`, `dup_1321neg.json`, `dup_1610.json`, `dup_1909.json`, `dup_1913.json`, `g1610.json`, `g1909.json`, `a1913.json`, `a1419.json`, `a1419b.json`, `a1417b.json`, `a1417m.json`. Scripts lus : `lib.mjs`, `dup.mjs`, `shot.mjs`, `a1321.mjs`, `g1610.mjs`, `a1913.mjs`, `a1419.mjs`, `a1419b.mjs`, `a1419c.mjs`, `a1417.mjs`.
Non fait : aucune pile, aucun test lancé ; aucun montant ni nom de client recopié ici.

Règle appliquée (celle du lot 13-c) : une clause n'est prouvée que si une capture regardée la montre ; une clause serveur par nature peut l'être par une sortie API ÉCRITE dans un fichier ; une lecture restée en console ne compte pas.

## Traçabilité des fichiers (remarque, non bloquante)
- La trace cite `a1321.json` et `dup_1321.json` : ces fichiers n'existent pas (`ls` : « No such file or directory »). Le lien calepinage 346 → lead 1615 → factures hiver ≠ été est quand même écrit, par `shot.mjs`, dans `s1321.json` et `s1418.json` (`lead_api.ete_differente: true`).
- `s1321.json` (05:14:24) a été écrit par une version de `shot.mjs` antérieure à celle du dossier (05:14:35) : la clé `inconnue` y manque. `s1418.json` (même calepinage 346, 05:15:03) la porte : `"inconnue": null`.
- `a1419b.json` a été écrit par `a1419c.mjs` (même nom de sortie que `a1419b.mjs`) : le compte du bouton « Devis automatique » (`nauto`) n'est pas dans le fichier. Voir ACAL1419.

## ACAL1321 : COCHABLE (Given « 6 panneaux » périmé, lu « à la taille de la conception du lead »)

| clause | vue ? | preuve |
|---|---|---|
| Given lead hiver ≠ été (`ete_differente`) | oui (fichier) | `s1321.json` : cal 346, lead 1615, factures hiver et été différentes, `ete_differente: true`, lus par API depuis le calepinage (`shot.mjs` l.4-5). Le trou du lot 13-c (aucun fichier ne reliait le calepinage au lead) est fermé. |
| Given « un calepinage de 6 panneaux » | périmé, accepté tel que le produit l'affiche | Joué à 8 panneaux, la taille de la conception (5,72 kWc). Voir « Libellés amendés » plus bas. |
| la tuile lit un pourcentage, plus « Facture inconnue » | oui | `s1321_carte.png` : « 68 % DE LA CONSOMMATION », aucune « Facture inconnue » dans le cadre ; `s1418.json` (même cal) `inconnue: null` ; `dc.cov 68.1`. |
| la cible vient des deux factures (servie, jamais un calcul local) | oui | `s1321_carte.png` : « 8 posés / 8 cible (Factures du lead) » et la facture du lead affichée égale à la moyenne hiver/été ; la part 68 % = `design-context` `couverture_pct` 68.1 (`s1321.json`). |
| un lead sans facture garde « Facture inconnue » | oui | `s1321neg_carte.png` (cal 347, lead 1616 sans facture : `dup_1321neg.json`) : « — facture inconnue », « Facture inconnue — saisissez-la pour voir la couverture », tuile « — ». |
| Preuve en direct (257 / 160 ; 258 garde « 538 % ») | montage remplacé, accepté au lot 13-c | Le témoin « facture unique → pourcentage » reste `t5_316.png` (P25). |

## ACAL1610 : COCHABLE

| clause | vue ? | preuve |
|---|---|---|
| saisie janv. 520, févr. 480, mars 450 kWh | oui | `g1610_1saisi_lignes.png`. |
| après enregistrement et rechargement, les trois mois et leur unité sont relus | oui | `g1610_2relu3_lignes.png` : 520 / 480 / 450, unité « kWh » sous chaque champ ; `g1610.json` `serveur1` = 3 mois. |
| les barres réapparaissent | oui | `g1610_2relu3_barres.png` : J, F, M pleines (520, 480, 450, « F »), les neuf autres en pointillé (« E ») ; légende « F : facture · E : estimé (pointillé) ». |
| un 4e mois s'ajoute aux trois | oui | `g1610_3relu4_lignes.png` : 520 / 480 / 450 / 400 relus ; `g1610.json` `serveur2` = 4 mois. |
| Preuve « capture 1440 × 900 de la grille avant/après » | oui | avant : `g1610_1saisi_lignes.png` ; après : `g1610_2relu3_*`, `g1610_3relu4_lignes.png`. |
| Given « lead industriel » à la facture du plan, calepinage 1997 | montage différent, sans effet sur le chemin changé | Lead 1619 à facture hiver = été, autre que celle du plan (`dup_1610.json`), type non relu (la clé `type_client` n'est pas rendue par l'API du lead : absente de `dup_1610.json` et de `g1610.json`). Le chemin changé ne lit pas le type : `git grep -n -i "industri" c5ea98c4e -- consumption.ts consommationMois.ts consommationSerialisee.ts` ne rend rien ; `monterGrilleFactures` ne reçoit que la classe tarifaire (`consumption.ts` l.785). Accepté. |

## ACAL1909 : COCHABLE

| clause | vue ? | preuve |
|---|---|---|
| Given 120 / 130 / 140 kWh saisis et enregistrés | oui (fichier) | `g1909.json` `saisi`, `serveur1` = 3 mois. |
| la grille relit trois mois au rechargement | oui | `g1909_2relu3_lignes.png` : 120 / 130 / 140, « Enregistré à 06:19 ». |
| avril 150 saisi, enregistré : le serveur porte quatre `factures_mois` | oui (clause serveur, sortie écrite) | `g1909.json` `serveur2` : mois 1 à 4, unité kWh (lu par `GET …/layout/`, `g1610.mjs::fm`). |
| Persistance « la grille aussi » | oui | `g1909_3relu4_lignes.png` : 120 / 130 / 140 / 150. |

## ACAL1913 : COCHABLE

| clause | vue ? | preuve |
|---|---|---|
| Given lead à la facture du plan, rien saisi | oui (fichier) | `dup_1913.json` / `a1913.json` : lead 1625, facture hiver = été égale à celle du plan ; `1913_avant.png` : « Mes factures » fermé, « Classe tarifaire — à saisir — », « estimation (barème indicatif) ». |
| « ≈ 18,2 kWh/j » à l'ouverture | oui | `1913_avant.png` : « 18,2 kWh CONSO/JOUR ». |
| après la voiture : la somme avec la charge | oui | `1913_apres_msg.png` : « Recharge voiture électrique ajouté (22,2 kWh/j) » ; `1913_apres.png` : « 40,4 kWh CONSO/JOUR » = 18,2 + 22,2. |
| Preuve « capture 1440 × 900 avant / après » | oui | les trois captures ci-dessus. |

## ACAL1418 : COCHABLE (clause 2 : le mot « estimation » est périmé, le produit dit « production au prochain enregistrement »)

| clause | vue ? | preuve |
|---|---|---|
| 1. enregistré : carte, Total « Production estimée » et « Année 1 » disent la même production servie | oui | cal 346 enregistré, 8 panneaux : `s1418_bande.png` carte « 8 992 kWh/an » et « Année 1 ~8 992 kWh/an » ; `s1418_total.png` Total « 8 992 kWh/an · simulation : 10 107 kWh/an (écart − 11 %) » (la simulation est nommée à part, ACAL1612) ; `s1418.json` `dc.prod` 8992.11. Le Total, absent au lot 13-c, est capturé. |
| 2. avant enregistrement, le Total dit comme la carte | oui, au libellé amendé | cal 348 jamais enregistré (« Modifications non enregistrées ») : `1418_avant_total.png` Total « production au prochain enregistrement » ; `1418_avant_carte.png` carte « production au prochain enregistrement » ; `a1418b.json` `dc_prod.etat: "omis"`. |
| Given calepinage 1953, sans batterie | montage remplacé | cal 346 (« avec batterie ») : la production ne dépend pas de la batterie. Accepté. |

## ACAL1419 : COCHABLE

| clause | vue ? | preuve |
|---|---|---|
| Given lead sans calepinage, « Devis automatique » depuis la fiche | oui, par déduction écrite | `a1419b.json` : lead 1630, `cals_avant: 0`, devis 692 brouillon. Le clic sur « Devis automatique » (`a1419b.mjs` l.6-7) n'est ni capturé ni compté dans le fichier, MAIS le calepinage 358 est né `rapide` (`etat358`), et à la création `creation.py::_etat_de_depart` (c5ea98c4e l.422-426) ne rend `rapide` que si `etude_params.origine_conception == 'rapide'` : le devis 692 est donc bien un devis automatique. |
| 1. « Concevoir en 3D » (menu de la ligne) → `rapide` + bandeau | oui | `1419_auto_menu.png` : menu de la ligne du devis 692, entrée « Concevoir en 3D » ; `1419_auto_design_1.png` : « Conception rapide — à vérifier sur place (ouvert depuis un devis automatique : … » et « J'ai vérifié le toit » ; `a1419b.json` `etat358` = `rapide`. |
| 2. un calepinage d'un devis fait à la main reste `complet` | oui | Devis 691 créé sans « Devis automatique » (`a1419.mjs` l.4), « Concevoir en 3D » par le menu (`menu: 1`, url `/ventes/devis/691/design`) ; `1419_main_design.png` sans bandeau « Conception rapide » ; `a1419.json` `etat357` = `complet`, devis 691. Le chemin `_etat_de_depart` est exercé (création depuis un devis), ce qui manquait au lot 13-c. |
| Persistance : rouvrir ⇒ `rapide` | oui | `1419_auto_design_2.png` après `page.reload` (`a1419c.mjs` l.15) : bandeau et bouton toujours là. |

## ACAL1417 : PAS COCHABLE (clause 2 non lisible à l'écran)

| clause | vue ? | preuve |
|---|---|---|
| 1. 409 `confirmation_taille` dit le kWc et le TTC, `kwc` est un nombre | oui | `a1417b_refus.png` : « … le devis remplit le toit (4,29 kWc, … TTC). Confirmez, ou renseignez la facture du lead. », en-tête « 6 panneaux · 4,29 kWc » ; `a1417b.json` `kwc: 4.29` ; aucun devis après le refus (`devis_apres_refus: []`). |
| Preuve « 409 puis Confirmer et générer » | oui | `a1417b_confirme.png` : « Resynchroniser le devis » (devis lié) ; `a1417b.json` 201, devis créé, `kwc 4.29`. |
| 2. 409 `module_substitue` si kWc composé ≠ dessiné | réponse réseau du clic seulement | `a1417m.json` : 409 `module_substitue`, « Le dessin porte 4,32 kWc ; le catalogue compose 4,29 kWc (…) », aucun devis (`devis_avant` = `devis_apres_refus` = `[]`). Mais `a1417m_refus.png` coupe le cadre du refus au bord bas (y ≈ 875) : le texte n'est pas sur la capture. Le front l'affiche bien : `BoutonDevis.jsx` (c5ea98c4e) range un 409 à `detail` sans `errors` dans `setConflit`. Pas un défaut produit. |

Geste : calepinage 360 (lead 1632), étape Documents, « Générer le devis » ; faire défiler jusqu'au cadre sous le bouton « Générer le devis » et capture 1440 × 900 où se lit « Le dessin porte 4,32 kWc ; le catalogue compose 4,29 kWc ». La liste des devis du lead (vide) est déjà écrite.

## ACAL913 : NON JOUÉE (confirmé, rien à juger)

Aucune capture ni fichier. Le montage et les gestes du lot 13-c restent dus.

## Libellés amendés : ACAL2022
- ACAL2022 (l.1937) n'est PAS cochée : `[BLOCKED: code livré le 2026-11-25 — preuve en direct due (acceptation ACAL2029)]`. Sa ligne porte la décision du fondateur (Q4, 23/11/2026, « Panels and kWc only » pendant le dessin) et le texte exact « « production au prochain enregistrement » à la place de la production ». C'est cette décision qui fait foi pour 1321 et 1418. Sa propre preuve en direct reste due ; elle ne bloque ni 1321 ni 1418.
- Code servi `c5ea98c4e`, `apps/web/src/scripts/roofPro11/affichageErp.ts` : `AU_PROCHAIN_ENREGISTREMENT` (l.11) ; `texteTotalProduction` → `productionSansServie` → `raisonSansValeur` (le Total ne montre jamais l'estimation du navigateur) ; `couvertureServie` / `productionServie` ne rendent la valeur servie qu'à `memeTaille`, sinon « — » (`raisonSansValeur`, `tailleDifferente`).
- ACAL1418, clause 2 : « estimation » est périmé. Le produit affiche « production au prochain enregistrement » sur le Total ET la carte, le même texte, et l'intention de la clause (« comme la carte ») est tenue. ACCEPTÉ.
- ACAL1321, Given « 6 panneaux » : à 6 panneaux sur un lead dont la conception est à 8, la tuile dit « — » (`couvertureServie`, `memeTaille`), comme ACAL2022 et T4-X9-007 le veulent. Le Given se lit « à la taille de la conception du lead ». ACCEPTÉ.

## Observations du relecteur (triées à HEAD `ff0d58642`)

1. « le toit est rempli : 4 kWc » à côté de « 4,29 kWc ». Défaut vrai au code servi : `c5ea98c4e:backend/django_core/apps/calepinage/services/pret_a_envoyer.py::controle_taille_sans_facture` l.983 `fr(kwc, 0)`. **Déjà corrigé à HEAD** : l.983 `fr(kwc, 2)`, commit `460fa8c1d` (« ACAL1905 jumeau … 2 décimales comme le refus 409 »). Il n'est pas dans le code servi (`merge-base --is-ancestor` : non) et il est dans HEAD (oui). Rien à faire, sauf le rejouer sur la prochaine pile.
2. « production au prochain enregistrement » coupé en « enregistreme/nt ». Défaut d'affichage mineur (S3), **seulement dans le Total** : `s1321neg_total.png` et `1418_avant_total.png`. La carte ne coupe pas le mot (`s1321neg_carte.png`, `1418_avant_carte.png` : « enregistrement » entier). La trace attribue la coupure à `s1321neg_carte.png`, à tort. Cause : `frontend/src/styles/calepinage/51-etape-toit.css` l.297 `.cal-coque #rp9-areas-window dl > div { min-width: 0; overflow-wrap: anywhere; }` (ACAL1442, `eea8a4c5e`). Le chiffre est en `.fig text-lg sm:text-xl` (`toiture-3d-pro-11.astro` l.753) dans une colonne `minmax(7.5rem, 1fr)`, et le mot est plus large que la colonne. Plus petite correction : écrire la phrase non chiffrée du Total en corps de texte (une classe posée par `roof-tool-pro11.ts` quand `texteTotalProduction` ne rend pas un nombre), ou remplacer `overflow-wrap: anywhere` par `hyphens: auto` sur ce `dd`.
3. « Modifications non enregistrées » juste après l'ouverture d'« Affiner ma consommation » ou un rechargement. Défaut probable (S3), intermittent, cause exacte non isolée. Les mêmes gestes donnent l'un ou l'autre : `g1610_2relu3_lignes.png` « Modifications non enregistrées » contre `g1909_2relu3_lignes.png` « Enregistré à 06:19 » (même script `g1610.mjs`) ; `g1909_3relu4_lignes.png` modifié contre `g1610_3relu4_lignes.png` enregistré ; `1913_avant.png` enregistré. Mécanisme lu : `frontend/src/pages/ventes/ToitureDesign.jsx::sceneEstModifiee` compare `empreinteSansVue(serializeLayout())` à une référence ; `frontend/src/ui/suivreGestes.js::suivreGestes` fige cette référence au PREMIER `pointerdown`/`change` qui ne vise ni `[role=tab]` ni `nav`. Cliquer « Expert », le rail, `#rp9-cons-toggle` ou le `summary` « Mes factures » fige donc la référence. Toute réécriture que l'outil fait ensuite tout seul et de façon asynchrone (relecture de la consommation proposée, kWh servis…) devient alors une « modification », selon l'ordre d'arrivée. C'est contraire à l'intention écrite d'ACAL1661 (« ce que l'outil réécrit ensuite tout seul … n'est pas une modification »). Plus petite correction : ajouter les contrôles de dépliage (`summary, [aria-expanded]`) à `NAVIGATION_INTRA_PAGE` de `suivreGestes.js`. À reproduire d'abord : rouvrir un calepinage enregistré, ouvrir le panneau, ne rien saisir, et `serializeLayout()` avant / après pour nommer la clé qui change.
4. Bannière « Conception rapide » tronquée par « … ». **Pas un défaut** : `frontend/src/features/calepinage/atelier/coque/BandeauxCoque.jsx::BandeauAlertes` replie la bande à une ligne et `useADeplier` offre « En savoir plus » quand un `p` déborde (ACAL1733). On voit « En savoir plus » sur `1419_auto_design_1.png`. Remarque de texte (facultative) : le motif servi (`serializers.py::MOTIF_ETAT_RAPIDE` « ouvert depuis un devis automatique : à vérifier sur place ») répète « à vérifier sur place » déjà dit par `BandeauConceptionRapide.jsx`. C'est cette répétition qui allonge la ligne (`a1419b.json` `bandeau1`).

## À trier, hors du périmètre de ces tâches (vu sur les captures, cause lue)
- Deux parts de couverture pour la même pose sur le même écran ERP : la carte dit « 68 % » pour 8 panneaux posés (`s1418_bande.png`, servie), la liste des options dit « Aucune pose ne couvre le besoin (estimation) : le toit donne au plus 88 % (8 panneaux) » (`s1418_total.png`). Même chose sur `1418_avant_total.png` (87 %, 6 panneaux) à côté d'une tuile « — ». Cause : `apps/web/src/scripts/roofPro11/optimizer.ts` l.1262 appelle `cibleProduction.ts::phraseCouvertureMax` en mode ERP. Cette phrase calcule la part dans le navigateur et ne se tait que si la tuile vaut ≥ 100 (R3-04). Le principe ACAL2022 (D-ACAL-86/97, un seul chiffre par valeur, rien de calculé par le navigateur en ERP) n'y est pas appliqué. Plus petite correction : en ERP, ne pas rendre cette phrase (ou la taire dès que `couvertureServie` a une valeur).
- `s1321neg_carte.png` : un calepinage ENREGISTRÉ dont le lead n'a ni facture ni taille dit « production au prochain enregistrement ». Un nouvel enregistrement n'y changera rien tant que la fiche n'est pas complétée. Le commentaire de `affichageErp.ts::raisonSansValeur` veut que ce texte ne reste « que là où il est vrai ». À confirmer par le `design-context` de ce calepinage (`etat` du bloc), non écrit dans `s1321neg.json`.

## Tableau récapitulatif

| id | déclaré | verdict | ce qui manque / réserve |
|---|---|---|---|
| ACAL1321 | PROUVÉE | COCHABLE | Given « 6 panneaux » périmé (ACAL2022 / `couvertureServie`), accepté à la taille de la conception. |
| ACAL1610 | PROUVÉE | COCHABLE | Facture autre que celle du Given, type non relu ; le chemin changé ne lit pas le type (grep vide). |
| ACAL1909 | PROUVÉE | COCHABLE | — |
| ACAL1913 | PROUVÉE | COCHABLE | — |
| ACAL1418 | PROUVÉE | COCHABLE | Clause 2 : « estimation » périmé ; le produit dit « production au prochain enregistrement » sur le Total et la carte (ACAL2022). |
| ACAL1419 | PROUVÉE | COCHABLE | Le clic « Devis automatique » n'est pas capturé ; l'origine du devis est prouvée par l'état `rapide` à la création (`_etat_de_depart`). |
| ACAL1417 | clause 1 PROUVÉE, clause 2 PARTIELLE | PAS COCHABLE | Capture du texte du refus `module_substitue` sur le cal 360 (faire défiler jusqu'au cadre sous « Générer le devis »). |
| ACAL913 | NON JOUÉE | NON JOUÉE | Tout le rejeu T1-S1-018 (montage du lot 13-c). |

Défaut produit confirmé dans le périmètre de ces tâches : aucun. Observations : (1) vraie au code servi, déjà corrigée à HEAD (`460fa8c1d`) ; (2) défaut d'affichage S3 du Total ; (3) défaut probable S3, intermittent, cause exacte à isoler ; (4) pas un défaut.
