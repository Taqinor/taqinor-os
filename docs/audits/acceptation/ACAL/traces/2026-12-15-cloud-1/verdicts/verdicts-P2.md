# Verdicts P2 — vérificateur neuf (lecture seule), 2026-12-15

Sources lues dans cette session : `/tmp/claude-0/s/209372078617/scratchpad/in/taches/<ID>.md` (en entier), traces `2026-12-15-cloud-1/<ID>.md` + `.json`, toutes les captures citées (outil Read), planches `maq/*`, code `/home/user/pile` (HEAD 2909ce1b) pour les tests nommés.
Contexte pile : 500 intermittents (boucle qui ferme les connexions) = artefact ; carte sur fond de repli (réseau fermé) ; FAUX PVGIS (aucun chiffre de production jugé) ; Chromium seul.

| ID | Verdict | En une phrase |
|---|---|---|
| ACAL1275 | AVEC TEST NOMMÉ | Question « Confirmer et générer » entière à 390 px sans toast ; « conception inchangée » et « Enregistrer garde son toast » portés par le test `ToitureDesign.calepinage.test.jsx::ACAL1275` |
| ACAL1301 | DÉFAUT | Le lien servi « Le côté réseau n'est pas encore dimensionné : … » passe sous la carte Onduleur et sa fin est coupée (clair et sombre) |
| ACAL1336 | AVEC TEST NOMMÉ | Contours dessinés et « Aucun aperçu » montrés en clair et en sombre ; le cas image servie est porté par `CalepinageList.test.jsx::ACAL1336` |
| ACAL1801 | NON COCHABLE | Mesures de la coque tenues, mais l'état B2 n'a pas été rejoué, la planche Main est dans un état d'erreur et les captures clair Toit et Électrique sont polluées |
| ACAL1804 | NON COCHABLE | Pièces tenues à Toit et Panneaux ; à Électrique la barre d'outils n'est pas mesurée, la capture claire est polluée, et la planche est à rejouer |
| ACAL1806 | NON COCHABLE | 14 planches à la taille native ; Main et ToitSombre ont été prises sur un écran non chargé (à rejouer) ; le test utilisateur reste à faire |
| ACAL1807 | POSTE | WebKit iPhone 13 exigé ; en Chromium, carte 366 px et poignée tenues, mais il manque l'état 2004, la bande sur une ligne et le menu de 44 px |
| ACAL1809 | POSTE | WebKit iPhone 13 exigé ; en Chromium, le bon bouton est rendu pour chaque type de pointeur, mais le compte de contrôles n'a pas été rejoué contre la base |

## DÉFAUT

**ACAL1301**
- Entrée : calepinage 21 (11 panneaux, norme électrique non choisie, donc côté réseau `a_calculer`), `?onglet=schema`, 1440 × 900, clair puis sombre.
- Attendu (texte) : « le schéma occupe le centre (jamais coupé, zoom +/−) ».
- Vu : `captures/ACAL1301-clair-schema.png` et `-sombre-schema.png`. Le lien bleu souligné « Le côté réseau n'est pas encore dimensionné : choisissez la norme électrique dans les régla… » (y≈524) court de x≈343 jusque sous la carte Onduleur (x≈825-984), puis ressort coupé au bord du cadre (x≈985). La phrase complète (« …dans les réglages, puis lancez la simulation. ») figure dans le texte du DOM (`ACAL1801-clair.json` → `schema.texte`), mais on ne peut pas la lire.
- Cause lue : `frontend/src/features/calepinage/SchemaUnifilairePanel.jsx::SchemaEnBlocs` l.379, `<text x="212" …>{coteReseau.texte}</text>`, sans retour à la ligne ni borne. Le texte vient de `backend/django_core/apps/calepinage/services/sld.py::MOTIF_COTE_RESEAU_A_CALCULER` (l.786-788), via `EtapeSchema.jsx` l.125/148.
- Le reste d'ACAL1301 est montré : schéma en blocs au centre avec + et −, légende des lignes servies (« Chaîne 1 · entrée 1 », « Liaison à la terre » ; le côté réseau n'est pas servi, donc omis), cartouche Projet, Date 15/12/2026, Version « Enregistrée à 18:47 » et Auteur demo_resp servis, note bleue, « Télécharger (PDF) » en or et « DXF ». Les fichiers livrés sont portés par `atelier/coque/etapes/EtapeSchema.test.jsx` « ACAL1508 — … » (l.230), dont j'ai vérifié l'existence.
- Correction du joueur : « la partie droite du schéma n'est pas visible sans zoom » est faux. Dans la maquette (`maq/Schema-v2.png`), l'onduleur est déjà l'extrémité droite ; rien n'est caché au-delà.

## CONSTATS liés à l'état « carte indisponible » (pastille « Fond non affiché… / Jeu de réglages… », qui n'existe que dans cet état)
- C1, téléphone 390 × 664 : la pastille (≈366 × 85 css) recouvre la bande de chiffres (« Total du site 148 panneaux · 106,52 kWc », « Production et économie… », illisible) et les boutons + et − de la pile de zoom (`ACAL1807-2-panneaux-390x664.png`, `ACAL1807-4-panneaux-390x844.png`, `ACAL1809-tel-1-panneaux.png`). À l'étape Toit, elle couvre aussi le haut du contour et les cotes « 12,4 m » et « 8,6 m » (`ACAL1807-1-toit-390x664.png`). Attendu (ACAL1807) : « la carte visible … et le toit y est entier » ; vu : le toit est partiellement masqué par la pastille.
- C2, bureau 1440 × 900 : la deuxième colonne de la pastille (« toiture béton appliqué ») touche le bord arrondi droit de la capsule (`ACAL1801-sombre-2-panneaux.png`, `ACAL1801-clair-2-panneaux.png`, `ACAL1809-bureau-1-panneaux.png`). Dans `ACAL1801-clair-1-toit.png`, elle est en plus cachée sous un toast « Erreur serveur » (artefact).

---

## ACAL1275 — AVEC TEST NOMMÉ
- « Générer le devis » ⇒ aucun toast « Aucun changement » : `captures/ACAL1275-2-apres-generer-390.png` (390 × 844) ne montre aucun toast. `ACAL1275.json` donne `aucunChangementApresGenerer: false`, puis `POST layout 200` et `generer-devis 409 confirmation_taille`. `ACAL1275-4-2e-clic-390.png` (second clic) montre la même chose.
- Question `cal-devis-confirmation-taille` à 390 px : boîte x32 y406 326 × 214, `scrollWidth = clientWidth = 390`, bouton « Confirmer et générer » 168 × 44. Le texte, servi par le 409, est entier sur la capture.
- Reste sur l'état « conception inchangée » : la réponse du `POST layout` est tronquée à 500 caractères dans le JSON, donc `inchange: true` n'est pas montré à l'écran. Le comportement est porté par `frontend/src/pages/ventes/ToitureDesign.calepinage.test.jsx::ACAL1275 — « Générer le devis » sur une conception inchangée : aucun toast « Aucun changement » ; « Enregistrer » le garde` (l.207, assertion l.222), retrouvé par Grep.
- « Enregistrer » garde son toast : non joué à l'écran (trace : `enrVisible=false`). Porté par le même test, l.226-229. `ACAL1275-3-enregistrer-390.png` montre un état de conflit « modifié ailleurs » propre aux rejeux répétés : il n'est pas jugé.

## ACAL1301 — DÉFAUT (voir plus haut)

## ACAL1336 — AVEC TEST NOMMÉ
- Contours dessinés depuis `apercu_toit` : `ACAL1336-clair-liste.png` et `-sombre-liste.png` (1440 × 900), cartes « toit… » avec le pan en contour or.
- « Aucun aperçu » sans tracé : cartes « vide… » en clair et en sombre.
- `currentColor` et jetons : `frontend/src/styles/calepinage/57-liste.css` l.98-109, lu (`color: var(--primary-text)`, `stroke: currentColor`, aucune couleur littérale).
- Image servie gardée et image en erreur : pas de cas dans la démo. Portés par `frontend/src/features/calepinage/CalepinageList.test.jsx::ACAL1336 — sans image, la carte dessine les pans servis ; sans tracé, « Aucun aperçu »` (l.597), retrouvé.
- Fidélité, `Liste-v2.png` comparée à la même taille : « un toit dessiné sur les cartes » est tenu. La maquette illustre aussi le toit (tuiles, panneaux, arbres, rue) : c'est hors périmètre (« la photo de la carte »).

## ACAL1801 — NON COCHABLE
Clauses montrées :
- Carte `#rp9-map` 1440 × 900 aux étapes Toit, Panneaux et Électrique, en clair et en sombre (`ACAL1801-clair.json` et `-sombre.json`, `etapes.*.carte`).
- Bandeau 16,16 1408 × 56, rayon 16, blanc 86 % flouté ; rail 76 × 796, rayon 20 ; panneau 1040,88 384 × 796, rayon 20, ombre `0 18px 48px rgba(12,19,53,.22)` : ce sont les valeurs du texte.
- Résultats et Documents : hôte `rgb(245,244,240)` = `#f5f4f0`, bandeau et rail opaques (`rgb(255,255,255)`, flou `none`), `cadre: plein`, en clair et en sombre.
- Contour dans la zone libre : sur `clair-1-toit` et `sombre-1-toit`, le contour (≈409-723 × 335-552) est hors des boîtes du bandeau, du rail, du panneau et de la barre. C'est jugé à l'œil : aucun sommet n'est mesuré.
- Marges de cadrage portées par `ToitureDesign.calepinage.test.jsx::ACAL1801 — la carte est le décor…` (l.1794), retrouvé.
- Côte à côte à la même taille, `sombre-1-toit` contre `ToitSombre-v2` et `clair-1-toit` contre `Main-v2` : la géométrie de la coque est la même (pilule à 420,88, bulle à 108,88, pile de zoom, barre basse, Soleil).

Clauses qui manquent :
1. L'état du Given (B2 : 2 pans, 2 obstacles, 11 panneaux) n'est pas rejoué : le calepinage 21 a 1 pan plat et 0 obstacle.
2. Les captures clair Toit et Électrique sont polluées par des toasts « Erreur serveur ». En clair Électrique, l'écran affiche « Onduleur à désigner » et n'a pas de pilule (`pilule: null`) : à rejouer.
3. La planche v1 | v2 | réel jugée FIDÈLE ou PROCHE par un relecteur neuf (Main, ToitSombre, Panneaux, Électrique) n'est pas jugeable : `maq/Main-reel.png` affiche « Impossible de charger le calepinage », et `maq/ToitSombre-reel.png` affiche « Carte indisponible… » avec des dimensions vides et « Chargement… ». Reprise de Main prévue.

## ACAL1804 — NON COCHABLE
Clauses montrées (mesures `ACAL1801-*.json`, étape Toit, clair et sombre) :
- Barre d'outils 431 × 56, rayon 18, à 28 px du bas (816 + 56 = 872).
- Pile de zoom rayon 14 (côté haut), blanc 90 %, flou 16 ; sombre `rgba(12,19,53,.82)`.
- Pilule rayon 16, h 62, fond `rgba(255,255,255,.9)` (sombre `.82`), flou 16. À Panneaux, elle est à 108,88, soit 16 px du rail (92) et du bandeau (72).
- Bulle `rgba(12,19,53,.9)`, texte clair. D-ACAL-233 : `--cal-bulle` et `--cal-ombre-outils` font foi.
- Test retrouvé : `ToitureDesign.calepinage.test.jsx::ACAL1804 : barre d'outils, pile de zoom, pilule de chiffres et bulle de consigne au langage v2 (étape Toit)` (l.1929).

Clauses qui manquent :
1. Boutons 44 × 44 : non mesurés (rien dans le JSON).
2. Étape Électrique : la barre d'outils (« Raccorder automatiquement… ») n'est pas mesurée (`outils: null`) ; en clair, la pilule est absente et l'écran est pollué (« Erreur serveur », onduleur non désigné). En sombre, la pilule mesure 681 × 77 (deux lignes de contenu, ACAL1805, hors périmètre).
3. Planche Main : état d'erreur, à rejouer.

## ACAL1806 — NON COCHABLE
Clauses montrées :
- 14 trios écrits dans `maq/`. Tailles relevées dans cette session : 11 écrans en 1440 × 900, Tablette en 1180 × 820, Telephone et TelephoneClient en 390 × 844 (v1, v2 et réel).
- `Presentation-trio.png` : la colonne v1 porte « pas de maquette v1 pour « Presentation » ».
- « Non atteint » avec sa raison : 9 écrans dans `rapport.json` (`raison_non_atteint` : simulation refusée, HTTP 409).
- Échec sur libellé v2 absent : Main (15/46 manquants), ToitSombre (15/46), DemarrageRapide (5/24).

Clauses qui manquent :
1. Les planches Main et ToitSombre ont été prises sur un écran non chargé (Main : « Impossible de charger le calepinage », matériel refusé en HTTP 500 ; ToitSombre : « Carte indisponible… » avec des dimensions vides). Ces 15 libellés sont pourtant visibles dans `ACAL1801-clair-1-toit.png` : à rejouer sur une pile stable.
2. Le texte demande ensuite un « test utilisateur de la partie 2 », qui n'est pas un geste d'écran.

## ACAL1807 — POSTE
- Geste au poste : Safari, iPhone 13, 390 × 664 puis 390 × 844, calepinage T2 2004 (toit plat 12,4 × 8,6, 4 panneaux), étapes Toit puis Panneaux sans toucher la poignée. Vérifier : carte visible ≥ 299 px et toit entier ; tiroir avec poignée, « Étape n sur 5 · titre » et bouton or ; bande de chiffres sur une ligne ; poignée réduit ↔ plein ; menu déroulant du tiroir à 44 px.
- Vu en Chromium (`ACAL1807.json`, captures 1 à 4) :
  - carte visible 366 px à 664 et 546 px à 844 ; centre = `maplibregl-canvas` ;
  - tiroir réduit de 96 px avec poignée, « Étape 2 sur 5 / Les panneaux » et bouton or ;
  - poignée : 446 px (`deplie=1`), puis retour à 96 px.
  - Ce comportement est porté par `ToitureDesign.calepinage.test.jsx::ACAL1807 — téléphone (< 640 px)…` (l.1697), retrouvé.
- Non montré, même en Chromium :
  - état 2004 : le calepinage 27 a 148 panneaux sur le site ;
  - bande sur une ligne : elle mesure 366 × 118, sur plusieurs rangées, dans cet état multi-pans ;
  - menu de 44 px : `select.h = 0`, non mesuré ;
  - toit entier à l'étape Toit : masqué par la pastille (constat C1).

## ACAL1809 — POSTE
- Geste au poste : Safari, iPhone 13, 390 × 844, calepinage 2004, étape Panneaux. Vérifier : « Relevé » 44 × 44 dans le premier écran, et un toucher ouvre `/calepinage/2004/releve`. Rejouer aussi `frontend/e2e/calepinage-mesures-ecran.spec.js` contre la pile : `controles_premier_ecran` doit rester ≤ 36 (base `calepinage-mesures-ecran.baseline.json`).
- Vu en Chromium (`ACAL1809-{tel,tablette,bureau}.json`) :
  - téléphone tactile : « Relevé » 44 × 44, dans le bandeau, ouvre `/releve` (`tel-2-ouvert`). Sur `tel-1-panneaux`, le bouton est caché sous un toast « Erreur serveur » (artefact) ;
  - tablette 1180 × 820 tactile : « Relevé » 99,75 × 44, visible (`tablette-1`), ouvre le relevé (`tablette-2`) ;
  - bureau souris : « Montrer au client » 167 × 44, visible (`bureau-1`), ouvre `/client` (`bureau-2`) ; « Relevé » absent.
  - Test retrouvé : `ToitureDesign.calepinage.test.jsx::ACAL1809 — le bandeau porte l'entrée de la visite…` (l.1773). Liens d'« Avancé » : `T4-X8-006` (l.1735), retrouvé.
- Non montré : compte de contrôles ≤ base. Le joueur compte 26, 37 et 37 avec sa propre méthode, qui n'est pas celle de la spec : ce n'est pas comparable à la base de 36.

## OPTIONNEL (hors verdict)
- ACAL1806 : `rapport.json` marque `etat_atteint: true` pour Main et ToitSombre alors que l'écran réel n'est pas chargé. Seule la vérification des libellés a fait échouer la spec.
- ACAL1336 : en clair, deux teintes de fond sur la même grille (cartes tracées rosées, « Aucun aperçu » bleuté).
- ACAL1801 clair Électrique : la carte « Prêt à envoyer ? » coupe sa 4e ligne en bas (défilement interne, probablement voulu).
