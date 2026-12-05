# Vérification des preuves du lot 13 (partie C) : trace P25

Vérificateur adverse, lecture seule, 2026-12-05, worktree `calepinage-l5-lot-11-22be67`, code de la pile lu à `2a28c75b2` (`git show 2a28c75b2:<fichier>`).
Sources lues : la ligne entière de chaque tâche dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (l.1022 ACAL913, l.1474 ACAL1321, l.1563 ACAL1417, l.1564 ACAL1418, l.1565 ACAL1419, l.1586 ACAL1610, l.1626 ACAL1909, l.1833 ACAL1913, et l.1937 ACAL2022 pour les libellés) ; la trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P25.md` ; les captures ouvertes et regardées dans `C:/dev/taqinor-pile-revue/tmp/preuves/P25/` : `k2_338.png`, `n3_324.png`, `n3_327.png`, `t5_316.png`, `f1_1610_saisi.png`, `f1_1610_relu.png`, `f1_1610_relu4.png`, `f2_1610.png`, `f1_1909_relu.png`, `f1_1909_relu4.png`, `g1_avant.png`, `g2_apres.png`, `r1_apres_devisauto.png`, `r3_design.png`, `q2_327.png` ; les sorties `k2_338.json`, `n3_324.json`, `n4_338.json`, `n1_ete.json`, `t4.json`, `t6.json`, `f1_1610.json`, `f1_1909.json`, `r1.json`, `r3.json`, `m5.json` ; les scripts `f1.mjs`, `f2.mjs`, `g1.mjs`, `g2.mjs`, `h1.mjs`, `k2.mjs`, `n1.mjs`, `n4.mjs`, `r1.mjs`, `r3.mjs`, `r4.mjs`, `m5.mjs`, `m7.mjs`.
Non fait : aucune pile, aucun test lancé ; aucun montant ni nom de client recopié ici.

Règle appliquée : une clause n'est prouvée que si une capture regardée (ou, pour une clause serveur par nature, une sortie API ENREGISTRÉE dans un fichier) la montre. Une lecture DOM ou API restée dans la console (scripts `g1`, `g2`, `h1`, `r2`, `r4` : aucun fichier écrit) ne compte pas.

## ACAL1321 : PAS COCHABLE (traçabilité du montage ; le produit a raison sur « 6 panneaux »)

| clause | vue ? | preuve |
|---|---|---|
| Given « un calepinage de 6 panneaux » | non, et ne peut plus l'être | `n3_324.png` (lead à deux factures, 6 panneaux) : tuile « — » et la phrase « Production et économie calculées pour la conception du lead : 5,72 kWc — votre pose en compte 4,29 kWc. » C'est voulu : `affichageErp.ts::couvertureServie` ne rend la part servie qu'à kWc égal (`memeTaille`) et `raisonSansValeur` rend « — » quand `tailleDifferente` (ACAL2022, réponse du fondateur Q4 « Panels and kWc only » pendant le dessin ; T4-X9-007). Le Given de la tâche est périmé : il faut lire « à la taille de la conception du lead ». |
| 1. la tuile lit un pourcentage et plus « Facture inconnue » | oui, à 8 panneaux | `k2_338.png` : « 68 % DE LA CONSOMMATION », « 8 posés / 8 cible (Factures du lead) », aucune « Facture inconnue » ; `k2_338.json` : même valeur après enregistrement et rechargement, `design-context` couverture 68,1. |
| 2. la cible vient des deux factures (servie, jamais un calcul local) | oui sur l'écran, MAIS montage non tracé | `k2_338.png` affiche la facture mensuelle du lead égale à la moyenne hiver/été et « (Factures du lead) ». Or aucun fichier ne relie le calepinage 338 à un lead dont `ete_differente` est vrai : 338 vient de `m7.mjs` (lead passé en argument, aucune sortie écrite) ; les leads à deux factures sont créés par `n1.mjs` avec des factures passées en argument, elles non plus jamais écrites (`n1_ete.json` ne porte que `lead: 1593, cal: 324`). Un lead témoin à facture unique égale à cette moyenne donnerait le même écran. |
| 3. un lead sans facture garde « Facture inconnue » | oui | `n3_327.png` : « Facture inconnue — saisissez-la pour voir la couverture. » et « — facture inconnue ». |
| Preuve en direct : 257 / 160 → pourcentage ; 258 garde « 538 % » | montage différent | 160 n'existe pas sur la pile. Le cal 258 lit « — » (`t4.json` : « 0 × 715 W », « Configuration non viable », phrase des deux tailles). Le témoin « facture unique → pourcentage » est remplacé par le cal 316 : `t5_316.png`, 6 panneaux à la taille de la conception, « 77 % ». Le remplacement est acceptable. |

Geste à rejouer : sur le calepinage 324 (lead 1593), écrire dans un fichier `GET crm/leads/1593/` (facture d'hiver ≠ facture d'été, `ete_differente: true`) et `GET calepinage/calepinages/324/` (lead 1593). Puis, à l'écran : Expert › Panneaux, « Panneaux à poser » = 8 (la taille de la conception que dit la phrase), Enregistrer, recharger, et faire une capture 1440 × 900 de la carte (pourcentage, « Facture du lead », « (Factures du lead) »). Autre voie : écrire `GET calepinage/calepinages/338/` → lead, puis le lead, et garder `k2_338.png`.

## ACAL1610 : PAS COCHABLE (capture de la grille relue absente)

| clause | vue ? | preuve |
|---|---|---|
| les trois mois et leur unité relus après enregistrement et rechargement | DOM seulement | `f1_1610.json` `relu` : « janv.=520 kwh », « févr.=480 kwh », « mars=450 kwh ». Mais `f1_1610_relu.png` ne montre pas la grille (cadre sur le texte d'en-tête du panneau ; on lit seulement « 9 mois estimés par interpolation entre les mois connus », un indice indirect). |
| les barres réapparaissent | non | Les hauteurs 64 / 59 / 55 px sont une sortie console de `f2.mjs` (aucun fichier) ; `f1_1610.json` ne compte que « 12 DIV.text-center ». Aucune capture ne montre les barres. |
| un 4e mois s'ajoute aux trois | serveur oui, écran indirect | `f1_1610.json` `serveur2` = 4 entrées ; `relu4` = 4 lignes (DOM) ; `f1_1610_relu4.png` : « 8 mois estimés » ; `f2_1610.png` montre « avr. 400 » mais ni janv., ni févr., ni mars. |
| Preuve « capture 1440 × 900 de la grille avant/après » | avant : partiel ; après : non | `f1_1610_saisi.png` : janv. 520, et févr. coupé en bas du cadre ; aucune capture « après ». |
| Given « lead industriel » | oui | `m5.json` `ind1610` : lead 1597, cal 328, type industriel. |

Geste à rejouer : rouvrir le calepinage 328, Expert › Toit › « Affiner ma consommation » › « Mes factures (1 à 12 mois) » ouvert, faire défiler jusqu'à avoir janv.–avr. ET le graphique des barres dans le cadre, puis capture 1440 × 900 (deux captures si les deux ne tiennent pas dans un seul cadre).

## ACAL1909 : PAS COCHABLE (même manque que 1610)

| clause | vue ? | preuve |
|---|---|---|
| la grille relit trois mois au rechargement | DOM seulement | `f1_1909.json` `relu` = 3 lignes ; `f1_1909_relu.png` ne montre pas la grille (seulement « 9 mois estimés… », un indice indirect). |
| le serveur porte quatre `factures_mois` (sans écraser) | oui (clause serveur, sortie enregistrée) | `f1_1909.json` `serveur2` : mois 1 à 4, unité kWh, valeurs saisies. |
| Persistance « la grille aussi » à 4 mois | DOM seulement | `relu4` = 4 lignes ; `f1_1909_relu4.png` : « 8 mois estimés », grille hors cadre. |

Geste à rejouer : calepinage 329, même ouverture que pour 1610, capture 1440 × 900 des lignes janv.–avr. relues.

## ACAL1913 : PAS COCHABLE (aucune capture ni sortie enregistrée des tuiles)

| clause | vue ? | preuve |
|---|---|---|
| « ≈ 18,2 kWh/j » avant l'ajout | non | `g1.mjs` n'écrit rien dans un fichier. `g1_avant.png` montre le panneau sans les tuiles « Conso/jour » (on lit « estimation (barème indicatif) »). |
| la somme avec la charge après la voiture | non | `g2.mjs` : sortie console seulement ; `g2_apres.png` est le même cadre que `g1_avant.png`, sans tuiles. La trace le dit elle-même. |
| Preuve « capture 1440 × 900 » avant / après | non | — |

Le code est cohérent avec ce que la trace rapporte : `consumption.ts::repliLeadDailyKwh` (repli sur `factureCarteDe` quand ni saisie ni kWh servis). Cela ne remplace pas l'écran.
Geste à rejouer : calepinage 330, Expert › Toit › « Affiner ma consommation », faire défiler jusqu'aux tuiles « Conso/jour » et « Autoconsommation », capture 1440 × 900 ; choisir « Recharge voiture électrique », « + Ajouter », nouvelle capture des mêmes tuiles et du message « … ajouté (… kWh/j) ».

## ACAL1418 : PAS COCHABLE (le Total n'est sur aucune capture) ; libellé de la clause 2 : le produit a raison

| clause | vue ? | preuve |
|---|---|---|
| 1. la carte, le Total « Production estimée » et « Année 1 » disent la même production servie | carte et bande : oui ; Total : non | `k2_338.png` : carte « 8 992 kWh/an », bande « Année 1 ~8 992 kWh/an » ; `k2_338.json` : `design-context` 8992.11. Le Total (`#rp9-areas-total-prod`) n'est ni dans le cadre ni lu par `k2.mjs` (ids `rp9-reco-*` seulement). Seul `h1.mjs` le lit, en console, sans fichier. Le chiffre du cal 263 cité par la trace n'est dans aucun fichier non plus. |
| 2. avant enregistrement, le Total dit « estimation » comme la carte | libellé : le produit a raison ; écran : Total non capturé | Code à `2a28c75b2` : `affichageErp.ts::texteTotalProduction` → `raisonSansValeur` → `AU_PROCHAIN_ENREGISTREMENT` = « production au prochain enregistrement », le même texte que la carte et la bande. C'est la décision ACAL2022 (l.1937, réponse du fondateur Q4) : l'ERP ne montre jamais l'estimation du navigateur. Le mot « estimation » de la tâche est donc périmé, et son intention (« comme la carte ») est tenue. Mais `n3_327.png` montre la carte et la bande, pas le Total. |

Geste à rejouer : calepinage 338 (enregistré, 8 panneaux), Expert › Panneaux, faire défiler jusqu'au Total « Production estimée », capture 1440 × 900 (la carte dans le même passage). Puis, sur un calepinage neuf jamais enregistré, après « Créer le toit » : capture du Total et de la carte.

## ACAL1419 : PAS COCHABLE (clause 2 non jouée sur le bon chemin)

| clause | vue ? | preuve |
|---|---|---|
| Given : lead sans calepinage, « Devis automatique » depuis la fiche | oui | `r1.mjs` crée un lead neuf (1609), clique « Devis automatique » ; `r1_apres_devisauto.png` : « Création du devis automatique… » ; `r3.json` : devis 687 brouillon. |
| 1. « Concevoir en 3D » → `etat_conception = rapide` + bandeau | oui (route équivalente) | `r1.json` : `btn3d: 0`, donc le menu n'a pas été cliqué ; `r3.mjs` ouvre `/ventes/devis/687/design` en direct. Or c'est exactement la cible du menu (`DevisRow.jsx` : `navigate(\`/ventes/devis/${d.id}/design\`)`, libellé « Concevoir en 3D »). `r3_design.png` : « Conception rapide — à vérifier sur place (ouvert depuis un devis automatique : … » et « J'ai vérifié le toit » ; `r3.json` : cal 340, `rapide`, motif. |
| 2. un calepinage dessiné à la main reste `complet` | non | Lu en API seulement (`r4.mjs`, console). Surtout, les calepinages 338 et 327 ont été créés par `POST calepinage/calepinages/ {lead}` (`m7.mjs`, `n1.mjs`), sans devis : `creation.py::_etat_de_depart` n'est appelée qu'à la création DEPUIS un devis (l.397) et à l'adoption. Le chemin changé par la tâche n'est donc pas exercé. L'absence du bandeau sur `k2_338.png` ne prouve rien pour la même raison. |
| Persistance : rouvrir ⇒ `rapide` jusqu'à « J'ai vérifié le toit » | non | `r3` = une seule ouverture. |

Geste à rejouer : (a) créer un devis À LA MAIN (pas « Devis automatique ») pour un lead sans calepinage, puis liste des devis › menu de la ligne › « Concevoir en 3D » : capture sans bandeau « Conception rapide », et `GET calepinage/calepinages/<id>/` → `complet` écrit dans un fichier. (b) Recharger `/ventes/devis/687/design` : capture du bandeau toujours présent.

## ACAL1417 : NON-JOUÉE, confirmé, et la trace se contredit

Vu : clause 1 à l'écran. `q2_327.png` montre la phrase du 409 avec « 4,29 kWc » et le TTC, l'en-tête « 6 panneaux · 4,29 kWc », et les boutons « Confirmer et générer » / « Renseigner la facture du lead ». `q2_327.json` : `kwc` est un nombre.
Manque 1 : la Preuve en direct dit « 409 puis « Confirmer et générer » ». Le clic n'a pas été fait.
Manque 2 : la clause 2 (409 `module_substitue` si le kWc composé ≠ le kWc dessiné). Le tableau de la trace (« un lead avec facture ET taille souhaitée, calepinage de même kWc ») est faux pour cette clause. Dans `services/devis.py::_generer`, `_garde_module_substitue` passe AVANT `_garde_taille` (l.852-853) : sur un lead sans facture dont le dessin porte un module que le catalogue ne compose pas, le premier clic doit rendre `module_substitue`, pas `confirmation_taille`.
Montage et geste : un lead sans facture ni taille souhaitée ; un calepinage dont le document porte des pans d'un module absent du catalogue (par exemple `modules[]` à 720 Wc sans `produitId`, écrit par `PUT …/layout/`, le cas du test ACAL914). Aucune écriture au catalogue n'est nécessaire. Dans l'atelier, « Générer le devis » : capture du refus qui nomme les deux puissances ; la liste des devis du lead, avant et après, ne change pas (écrite dans un fichier). Puis, sur le cal 327, « Confirmer et générer » : capture, et `kwc` du devis créé = 4,29.

## ACAL913 : NON-JOUÉE, confirmé (toujours [BLOCKED], preuve due à ACAL1031)

Vu : rien à l'écran. La lecture API `moduleId` / `modules[]` du cal 338 / 327 vient de `r4.mjs`, en console, sans fichier.
Montage et geste (Preuve « REV-COUTURE, rejeu T1-S1-018 ») :
1. Lead avec facture, calepinage neuf, tracer un pan sans toucher à la liste des modules. Capture du bloc « Module du pan » : « <libellé> — module de départ, à confirmer » (`rp9-pan-module-select`).
2. Enregistrer ; écrire `GET …/layout/` dans un fichier : `zones[0].geometry.moduleId` non vide, `modules[0].produitId` présent.
3. Résultats › Simuler : pas de 409, capture.
4. « Générer le devis » (confirmer si on le demande) : le module et le kWc des lignes du devis et du PDF = ceux de l'écran, capture.
5. Choisir un autre module, enregistrer, recharger : le choix n'est pas remplacé.

Le cas « catalogue vide → 720 Wc nommé » ne se joue pas sans toucher au catalogue : il faut une société de test sans module.

## Tableau récapitulatif

| id | déclaré | verdict | ce qui manque |
|---|---|---|---|
| ACAL1321 | PROUVÉE | PAS COCHABLE | Aucun fichier ne relie le cal 338 (seul écran à pourcentage) à un lead à deux factures ; re-capture sur le cal 324 à 8 panneaux et lead écrit dans un fichier. Le Given « 6 panneaux » est périmé par ACAL2022 / T4-X9-007 : à amender. |
| ACAL1610 | PROUVÉE | PAS COCHABLE | Capture de la grille relue (janv.–mars, puis avr.) et des barres. |
| ACAL1909 | PROUVÉE | PAS COCHABLE | Capture de la grille relue (3, puis 4 mois) ; le serveur à 4 mois est prouvé. |
| ACAL1913 | PROUVÉE | PAS COCHABLE | Aucune capture ni fichier des tuiles « Conso/jour » avant et après la voiture. |
| ACAL1418 | PROUVÉE | PAS COCHABLE | Le Total « Production estimée » n'est sur aucune capture (ni après, ni avant enregistrement). Libellé : le produit a raison (ACAL2022). |
| ACAL1419 | PROUVÉE | PAS COCHABLE | Clause 2 jouée sur des calepinages sans devis (`_etat_de_depart` non exercé) et en API seulement ; réouverture non jouée. |
| ACAL1417 | NON-JOUÉE | NON-JOUÉE | « Confirmer et générer », et `module_substitue` (montage ci-dessus). |
| ACAL913 | NON-JOUÉE | NON-JOUÉE | Tout le rejeu T1-S1-018 (ci-dessus). |

Défaut produit confirmé dans le périmètre de ces tâches : aucun.

Hors périmètre, à trier (cause lue) : `calepinage/services/pret_a_envoyer.py::controle_taille_sans_facture` (l.980) écrit « le toit est rempli : %s kWc » avec `fr(kwc, 0)`. L'écran affiche donc « 4 kWc » (`q2_327.png`), à côté de « 4,29 kWc » dans l'en-tête et dans la phrase du 409.

## Remarques facultatives
- La docstring de `affichageErp.ts::texteTotalProduction` dit encore « sinon l'estimation du navigateur, DITE « estimation » dans l'ERP », alors que le code rend « production au prochain enregistrement » (ACAL2022). C'est un commentaire périmé.
- Le panneau « Affiner ma consommation » passe à « Modifications non enregistrées » dès son ouverture (`f1_1909_relu.png`, `f2_1610.png`), et la liste d'unité passe à la ligne sous le champ (`f2_1610.png`). Ce sont des observations du relecteur, que j'ai vues sur les captures.
