# Verdicts R97 / R98 — vérificateur (15/12/2026)

Sources : `preuves-R97.md` (M7, M8), `preuves-R98.md` et leurs captures ; texte des tâches lu par
`git show origin/lot25/documents-2:docs/plans/PLAN_AUDIT_CALEPINAGE.md` ; code et tests lus dans main `19b2535bc`
(PR 1662 : MERGED, toutes les vérifications vertes, `gh pr checks 1662`). Atelier http://127.0.0.1:5251 en LECTURE
(anon_admin). Pour chaque page ouverte, `modifie_le` a été lu avant et après, et aucune requête autre que GET/HEAD
n'a été émise. Les mesures viennent de scripts Playwright de scratchpad (`r.mjs`, `l2.mjs`, `t2.mjs`), sans aucune écriture.
1813, 1982, 1914, 1933 et 1940 ne sont pas jugées ici.

Fait transverse : `frontend/e2e/calepinage-mesures-ecran.spec.js` ne tourne PAS en CI de PR (ci.yml e2e-shard :
fumée, parcours, onglets, devis…). Il ne tourne que dans la nuit `release-verify` e2e-full. Le dernier run lu,
49364204179 sur 014686d35, est un ÉCHEC : `ACAL385` (:296) et `ACAL1286+1293` (:701) échouent, et la suite sérielle
saute donc `ACAL1824` (:627) et `ACAL1819` (:677). Les 6 dernières nuits sont rouges. Aucun test de ce fichier
n'est donc vert à ce jour, sauf :278.

## M8

| Tâche | Verdict | Clause manquante | Geste |
|---|---|---|---|
| ACAL1819 | **sans réserve** | — | Constaté en WebKit 390×664 (trace) et sur la capture `m8_1819_liste.png`. Ligne 1 : titre et « + » 44×44. Ligne 2 : recherche et Filtres. Les puces sont derrière Filtres. Haut de la 1re carte ≈ y203 (≤ 300), nom et client visibles. Facultatif : le test e2e :677 n'a jamais tourné vert (voir plus haut). |
| ACAL1815 | **non cochable** | Après 10 visées et « Enregistrer le profil », aucune mesure : position du message (sous le bouton, pleine largeur) et de la puce « Caler le fond » au-dessus de la barre basse. La sauvegarde n'est pas jouée. La trace dit aussi que le lien profond `?onglet=horizon&mode=expert` ouvre Toit. | Sur 2004 ou un calepinage de test, en WebKit avec capteurs simulés : 10 visées puis Enregistrer. Mesurer le message, la puce et les hauteurs ≥ 44. C'est une écriture, donc pile de test seulement. Expliquer aussi pourquoi le lien profond tombe sur Toit. |
| ACAL1808 | **non cochable** | Le geste n'est joué par aucun test : 4 touchers puis toucher du 1er coin qui ferme, sans plein écran, avec persistance. `apps/web/src/scripts/roofPro11/etatVide.test.ts` ne teste que le TEXTE. Écart : au doigt, la consigne réelle est « Touchez « Terminer le tracé » pour fermer » (`etatVide.ts::consigneFermeture`, `ETAPE_COINS_TACTILE`), pas « touchez le premier coin ». `calepinage_tactile.spec.js::CAL107` trace 3 taps puis clique `#rp9-finish`, et il est sauté sans clé MapTiler. | En e2e `hasTouch` (CDP) sur un calepinage neuf : 4 taps, tap du 1er coin, puis vérifier `outline` à 4 sommets, `data-plein-ecran="0"` et le rechargement. Trancher le libellé : l'aligner sur la clause, ou amender la clause. |
| ACAL1824 | **non cochable** | Aucun test nommé vert ne joue la clause. `calepinage-mesures-ecran.spec.js:627` (« K-COUCHE-FIXE … 1440 × 900, 1180 × 820 et 390 × 664 ») n'a jamais tourné vert : il est sauté dans la nuit et absent de la CI de PR. Il ne mesure pas les SOMMETS du toit cadré (seulement les messages, consignes et boutons). Il clique aussi `releve-terminer`, ce qui est une écriture. Le « rouge sur HEAD » n'est pas prouvé. Seul :278 (garde nommante) passe. `preuves-R98` parcours 2 : NON JOUÉ. | Réparer ACAL385 et la base de mesures pour que la suite sérielle atteigne :627. Ajouter elementFromPoint aux sommets du toit cadré, aux 3 tailles. Lancer `npx playwright test calepinage-mesures-ecran.spec.js -g "ACAL1824"` sur la pile et coller la sortie, plus la sortie rouge sur le HEAD d'avant. |
| ACAL1841 | **non cochable** | Recette du lot E : 14 planches jugées, specs lancées, procès-verbal commité. Rien n'est fait (la trace dit NON JOUÉ). | Faire les 14 planches côte à côte, lancer les specs, commiter le PV. Le présent fichier en couvre 3 (1825, 1828, 1831). |

## M7 — maquette v2 rendue en file:// à la taille native (1440×900), à côté de l'atelier réel

**ACAL1825 (liste) : PROCHE → sans réserve** (les 5 écarts de la clause sont tenus). Mesures `l2.mjs`, `.cliste-page` :
- (1) Fond papier #f5f4f0, peint par une ombre de 1440 px.
- (2) Jetons : `--cal-ombre-posee` = `0 8px 24px #0c133512, 0 1px 2px #0c13350f` sur la carte, `--cal-actif` = #0c1335 (clair) et #e2b54a (sombre), `--cliste-ombre` vide.
- (3) Bouton 188×46 r13, graisse 700, fond #e2b54a, texte #0c1335, ombre dorée rgba(201,154,43,.38). La maquette donne 190×46.
- (4) Puces 44 px et statuts servis (Tous/Brouillon/Validé/Périmé/Refusé). La maquette donne 38 px.
- (5) Pas de Ctrl K.

Écarts restants, sans chiffre faux :
- En sombre, les vignettes anciennes restent gris clair (capture R97 `m7_1825_reel_sombre`).
- Les boutons Comparer et Filtres ajoutent 2 commandes (10 contre 8).
- Ombre de carte : 0 8px 24px .07 contre 0 10px 28px .08 dans la maquette.
- La pile de polices commence par Noto Sans Arabic (Hanken Grotesk dans la maquette).
- Carte 365 contre 435 de large, à cause de la barre ERP.
- Vignettes : dessin au trait réel contre photo aérienne dans la maquette (donnée non servie).

**ACAL1828 (Toit sombre) : PROCHE → non cochable** (calepinage 601 en mode guidé, `html.dark`, `r.mjs` et `t2.mjs`).
- (2) Étape active 60×64 r14, #e2b54a sur #0c1335 : FIDÈLE.
- (3) « Générer le devis » 140×40 r11, #f3f5fb avec texte #0c1335 : FIDÈLE.
- (4) Panneau 384×796 r20 #121a3f : FIDÈLE. Boîtes et ombres identiques à la maquette.
- (1) Fond neutre de nuit rgb(10,15,42) et pan assombri (≈105 contre ≈179 en clair) : constatés. Capture Plan : `toit_reel_sombre_plan.png` (scratchpad), avec cotes d'arête et poignées présentes.

Clause manquante : la lisibilité sur une PHOTO assombrie (−15 % saturation, −6 % luminosité). La pile n'a pas de vraie clé, donc il n'y a que du code (`underlay.ts::peintureFondSelonTheme`) et le test `underlay.test.ts:321-335`. Écarts : bouton « Montrer au client » en plus, et murs 3D clairs sur thème sombre (vue 3D seulement).

Geste : capture sombre avec une vraie clé MapTiler (Plan, 1440×900) à côté de la maquette.

**ACAL1831 (Schéma) : le chemin guidé EXISTE.** Deux accès : `/calepinage/<id>?onglet=schema` sans `mode=expert` (affiche `csch-ecran`, cadre PLEIN_PANNEAU de `parcoursGuide.js::ECRANS_ETAPE.schema`), ou le bouton « Schéma électrique — Voir » de l'étape Électrique (`EtapeElectrique.jsx`, `data-testid=cal-elec-schema-voir`), qui y mène. Mesuré sur 601.

**PROCHE → non cochable.**
- (1) Carte 916×796 r22 sur fond quadrillé : tenu.
- (2) Titre 18 px/600 : tenu.
- (3) Zone 868×668 r16 #f5f4f0, boîtes arrondies, ombres douces : tenu. Ombre du panneau .22/.08 contre .12/.06 dans la maquette.
- (4) PDF 266×52 r14, graisse 700 (262 dans la maquette) : tenu. Le DXF est en graisse 700 contre 600 dans la maquette.

Écarts : sections et longueurs de câble (mm² · m) absentes des liaisons ; ligne de légende « mm² » et tension « par temps froid » absentes ; parafoudre DC absent de la boîte côté panneaux ; « Schéma détaillé » et « Raccordement » en plus dans l'en-tête ; pied sans coche verte.

Clause manquante : la donnée « fiches complètes (Vmp, Voc, Isc, Imp, Pmax) » n'est pas vérifiée sur 601. Les câbles absents peuvent en venir.

Geste : rejouer sur un calepinage aux fiches complètes et dire si les sections s'affichent. Sinon, c'est un écart de contenu à corriger.

## M7 — tests nommés

| Tâche | Verdict | Test / clause manquante | Geste |
|---|---|---|---|
| ACAL450 | **avec test nommé** | `frontend/src/features/calepinage/__tests__/remplissage_prouve.test.jsx::ACAL450 — les conseils du moteur se lisent en phrases`. Cas « chaque suggestion servie se lit : titre, gain, confiance, question » (+N modules, +X kWc, confiance servie, question, « Reprendre » sur ALLEE_GRATUITE seule) et cas « aucune suggestion, aucune carte ». CI vitest de la PR 1662 verte. Réserve : la fixture porte 3 codes sur 5 ; le rendu ne dépend pas du code. « Rien de recalculé » n'est pas asserté explicitement. | Facultatif : un `expect` « aucun appel de recalcul » sur le clic « Reprendre ». |
| ACAL1193 | **non cochable** | `Rail.test.jsx:196` couvre seulement les onglets : 1 onglet en guidé, Approbation par `?onglet=`, Dossiers et Approbation en expert. Mesure LIVE sur 601 (`?onglet=documents`, mode guidé, union des contrôles visibles des zones `cal-panneau-etape` et `cal-onglet-panneau`, méthode `mesurerEtapeOuverte`) : **45 contrôles, alors que la clause exige ≤ 22**. La base `calepinage-mesures-ecran.baseline.json` porte toujours `mode_guide.par_etape.documents.controles_panneau: 38` (mesurée le 22/11, df8ca6266), jamais abaissée. | Réduire le panneau Documents guidé à ≤ 22. L'orchestrateur lance ensuite `CAL_MESURES_ECRIRE=1 npx playwright test calepinage-mesures-ecran.spec.js -g "ACAL478"` sur la pile et commite la base abaissée. |
| ACAL1508 | **avec test nommé** (réserve) | Noms et routes : `frontend/src/features/calepinage/__tests__/EtapeSchema.test.jsx::ACAL1508 — « Télécharger (PDF) » et « DXF » livrent le schéma unifilaire dessiné, jamais le plan de câblage`. Contenu : `backend/django_core/apps/calepinage/tests/test_calx235_sld_dxf.py::SchemaPdfTest.test_le_pdf_porte_l_onduleur_les_coffrets_et_la_terre` (onduleur dans le HTML A3 remis à render_pdf) et `ExportDxfTest.test_un_rectangle_par_bloc_dessine`, `test_un_texte_par_repere`. Réserves : le test PDF n'asserte que l'onduleur, pas les coffrets malgré son nom, et lit le HTML plutôt que le PDF relu. Le cadre pointillé non coupé à 1440×900 n'est couvert par aucun test ; il est vu entier en direct sur 601 (capture scratchpad `schema_reel_guide.png`). | Ajouter des `assertIn` sur les coffrets (sectionneur, disjoncteur, parafoudre) dans le test PDF. Coller une capture 1440×900 du cadre dans la trace. |

## Non couvert par ce verdict
- Photo satellite sombre (1828), faute de clé.
- Fiches complètes de 601 (1831).
- PDF et DXF réels téléchargés et relus (1508) : seuls les tests ont été lus.
- Gestes d'écriture 1815 et 1808, non joués (lecture seule).
- `preuves-R98.md` : ses tâches (1914, 1932-1934, 1939, 1940, 1959) sont hors périmètre, et son parcours 2 (1824) n'est pas joué.
