# Verdicts — reprise C (pile N = 3) : ACAL1606, ACAL1802, ACAL1839

Juge neuf, 2026-12-15. Pile `/home/user/pile` (HEAD 2909ce1b), lecture seule ; rien rejoué. Verdict FINAL de la partie écran = ce que le premier juge a écrit dans `paquet-3.md` (repris sans rien y ajouter) + ce que la reprise ajoute, vérifié capture par capture. Toutes les captures citées ci-dessous ont été OUVERTES par ce juge ; `c/` = `/home/user/sortie/p3/captures/`.

| Tâche | Verdict de tête | Clauses vues (capture ouverte, valeur lue) | Reste : clause manquante / défaut / geste POSTE | Captures utiles (≤4) |
|---|---|---|---|---|
| ACAL1606 | POSTE | **Premier juge (repris tel quel) :** tuile « Écart avec PVGIS +3,2 % · … à pertes système égales » sur un bloc `validation` posé au shell (cal 2, egal_guide) et SANS la mention quand inégal (inegal_guide) ; test nommé `frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.test.jsx` l.407-419.<br>**Reprise (vu par moi) :** cal 17 « PT1606 » (base créée par l'API `creerCal`, toit 12 × 8, 20°, Jinko 710 W, 18 panneaux 12,78 kWc dessinés à l'écran, Recalculer) :<br>• `ACAL1606r_a.json` `tuile: 0`, `note: []` (sélecteur `[data-tuile=ecart-pvgis]` = `TuilesResultat.jsx:210`) : tuile absente, artefact du faux PVGIS (consigne orchestrateur) ; `1_resultats` montre le haut de Résultats, pas la zone des tuiles.<br>• Documents › Aperçu ouvre le rapport (`3_apercu` : « Rapport d'étude », sommaire « Note de validation … 21 ») ; PDF téléchargé, 25 pages (`pdfinfo`).<br>• p.3 Synthèse (`p03-03`) : « Écart avec PVGIS : non calculé — La réponse PVGIS fournie ne porte aucune production : ni une donnée (seriescalc sous pvcalculation=1), ni une donnée (PVcalc). Aucun écart n'est mesuré. »<br>• p.21 (`p21-21`) : tableau des sites puis « Cette étude : » + le même motif.<br>• `pdftotext` sur les 25 pages : « 17,3 », « égales » et « perte totale égale » absents. | **Le geste du premier juge est fait** (Documents › Aperçu › note PVGIS du rapport). Avec ce faux PVGIS, le contenu est le motif « sans production ».<br>**POSTE (vrai PVGIS) :** sur le poste, cal 1898, Résultats › Recalculer. Lire :<br>• la tuile : pas de « +17,3 % », la mention « à pertes système égales » ;<br>• le rapport : p.3 ligne « Écart avec PVGIS » et p.21 « Cette étude : écart de X % contre PVcalc, tolérance … ».<br>**À savoir pour ce geste (lu dans le code) :** quand l'écart est calculé, le rapport n'imprime PAS le motif. `rapport/validation.py::_ligne_etude` l.102-104 sort `val_ligne_etude` (`libelles_document.py:529`), et `synthese.py::_valeur` sort le nombre seul. Donc ni « à pertes système égales », ni « à perte totale égale » dans le PDF : conforme au jumeau (« relire son texte »), rien de périmé.<br>**Phrase « ni une donnée … ni une donnée » :** DÉFAUT S4, mais **hors clause d'ACAL1606** (voir Défauts). Elle ne change pas la tête. | c/ACAL1606r_p03-03.png, c/ACAL1606r_p21-21.png, c/ACAL1606r_3_apercu.png, c/ACAL1606_egal_guide.png |
| ACAL1802 | SANS RÉSERVE | **Premier juge (repris) :**<br>• (1) sombre : étape active or / texte bleu nuit, « Générer » clair, outil « Obstacle polygonal » enfoncé (dark_1, dark_3) ;<br>• (3) pastille verte cochée, pastille or « N à régler » ;<br>• (4) Main contre light_3 : PROCHE.<br>**Reprise (vu par moi), cal 17, pose auto, Guidé › Panneaux, clic « Paysage » :** accepté, 18 → 12 panneaux, 8,52 kWc (en-tête `light_2` / `dark_2`).<br>• **Clair :** Paysage `pressed=true`, fond rgb(255,255,255), texte rgb(12,19,53), ombre rgba(12,19,53,.16) 0 1px 3px (`ACAL1802r_light.json`). C'est le style inline exact de `maquettes-v2/Panneaux.dc.html` l.280.<br>• **Sombre :** fond rgba(255,255,255,.16), texte rgb(243,245,251), ombre rgba(0,0,0,.3) (`ACAL1802r_dark.json`). C'est le segment choisi de `maquettes-v2/ToitSombre.dc.html` et le jeton `49-jetons-v2.css:106`. « Pas blanc » en sombre est donc CONFORME à la v2 (D-ACAL-233, `decisions.yml` l.7331).<br>• Le script mesure bien `getComputedStyle` des boutons du segment avant et après le clic (`zzPT-1802.spec.js`).<br>**Planche v1 \| v2 \| réel (ouverte), relecteur neuf :**<br>• Panneaux clair : **PROCHE**. Tuile choisie à filet bleu nuit sur crème, segment blanc ombré, rail actif bleu nuit, « Générer le devis » bleu nuit, une seule action or (« Raccorder »), comme la v2. La v1 a « Générer » or (#e8b54a) et une tuile crème à liseré or (vérifié dans `maquettes/Panneaux.dc.html`). Écarts : pas de fond de carte ni de maison (repli), pas de bulle « N panneaux à l'ombre », légende sans %, bandeau « Modifications non enregistrées / Enregistrer ».<br>• ToitSombre : **PROCHE**. Tuile choisie « Plat » à filet or (la v2 a « 2 pans », même style), rail « Toit » or, outil sélection or, « Générer » clair, « Poser les panneaux » or. Écarts : toit plat sans carte ni boussole dans la carte « Pente », pas d'obstacles. | Rien ne manque sur la partie écran.<br>Non jugé (hors tâche) : en Paysage, les bandes sombres entre les rangées signalées par le joueur. | c/ACAL1802r_light_2_paysage.png, c/ACAL1802r_dark_2_paysage.png, c/ACAL1802r_planche_clair.png, c/ACAL1802r_planche_sombre.png |
| ACAL1839 | POSTE | **Premier juge (repris) :**<br>• murs clairs, toit terracotta, panneaux bleu nuit à cellules et cadre clair, ciel dégradé, à 390 × 844 et 1440 × 900 (tel_13, bur_13) ;<br>• toit plat béton (bur_14_plat) ;<br>• atelier rouvert aux matériaux de travail (leg_3) ;<br>• test nommé `scene3d.test.ts` l.835-849 ;<br>• fidélité PROCHE.<br>**Reprise : rien de joué, lecture du code, vérifiée par moi.**<br>• La vue client SPA n'a aucun chemin : `grep -il "heat\|teinte\|ensoleill\|solarAccess\|legende"` sur `frontend/src/features/calepinage/client/` (hors tests) ne renvoie aucun fichier.<br>• Le seul chemin est la page publique `apps/web/src/pages/proposition/[...token].astro` :<br>&nbsp;&nbsp;– l.9135 `presentationClient: true` → `jeuPresentation.ts::jeuDeLaScene` l.35 donne le jeu `presentation` ;<br>&nbsp;&nbsp;– l.9147 `attacherSoleil({… avecTeinte})` → `viewerSoleil.ts` l.112-114 : `poignee.teinter(couleur)` ET la légende `[data-soleil-legende]` (`components/proposition/BarreSoleil.astro:38`) rendue visible avec la teinte.<br>&nbsp;&nbsp;– Cette page existe seulement pour un lien « confiance » (`contract_samples/visionneuse_soleil.json`, D-ACAL-132), et seulement si `/api/roof-config` sert une clé d'imagerie (l.9124-9125, sinon visionneuse légère sans teinte). | **Pas un défaut, et la clause a bien un chemin.** Il est sur la page publique, pas dans `/calepinage/N/client`.<br>**POSTE.** Il faut une vraie imagerie (clé MapTiler/Mapbox) et le site Astro servi ; ni l'un ni l'autre n'existe sur cette pile (tuiles en 403, 4175 = SPA seule).<br>**Geste exact :**<br>1. Cal 2004 enregistré, avec l'accès solaire par module calculé (« Lancer le calcul des ombres », CAL248).<br>2. Devis avec « Calepinage 3D » coché, lien de niveau « confiance » (lead de test : le lien peut partir).<br>3. Ouvrir `/proposition/<jeton>` sous WebKit iPhone 13, puis à 1440 × 900.<br>4. Section #roof3d, 3D prête. Lire :<br>&nbsp;&nbsp;– panneaux du jeu présentation (bleu nuit, cellules, cadre clair) TEINTÉS par module ;<br>&nbsp;&nbsp;– légende « soleil » visible ;<br>&nbsp;&nbsp;– Hiver puis Été : la teinte reste.<br>Aucun test ne croise jeu présentation × teinte : c'est ce que l'écran doit montrer. | c/ACAL1839_tel_13_1_prete.png, c/ACAL1839_bur_13_1_prete.png, c/ACAL1839_leg_2_client_apres.png |

Décompte : SANS RÉSERVE 1 (ACAL1802) ; POSTE 2 (ACAL1606, ACAL1839) ; NON COCHABLE 0 ; DÉFAUT de tête 0. Un défaut S4 est relevé hors clause.

## Défauts

**ACAL1606 (hors clause, ne compte pas en tête) — S4**

**Entrée**
- Rapport d'étude d'un calepinage dont la réponse PVGIS ne porte aucune production.
- Ici : cal 17, PDF p.3 et p.21.

**Attendu**
- Un motif lisible, qui dit ce qui manque.

**Vu**
- « ni une donnée (seriescalc sous pvcalculation=1), ni une donnée (PVcalc) ». La phrase est vide de sens, et elle laisse passer le jargon « seriescalc », « pvcalculation=1 », « PVcalc ».

**Où**
- Source : `backend/django_core/apps/calepinage/services/validation.py::MOTIF_PVGIS_SANS_PRODUCTION` l.191-194. Le texte est « ni « outputs.hourly[].P » (…), ni « outputs.monthly.fixed[].E_m » (…) ».
- Ce texte passe par `services/rapport/champs_lisibles.py::motif_lisible`. Les clés techniques entre guillemets (`_ENTRE_GUILLEMETS_TECH` l.163) y deviennent `UNE_DONNEE` (l.170).
- Appelants : `rapport/validation.py::_ligne_etude` l.93 et `rapport/synthese.py::_valeur` l.58.
- Ce texte ne vient pas d'ACAL1606. Sur un vrai PVGIS, il ne paraît que si PVGIS renvoie une réponse sans production.
- Correctif à confier à la lane rapport. Deux voies : écrire le motif en mots dans la constante, ou donner un libellé aux deux chemins.

## Remarques sur les traces

**ACAL1606**
- La trace dit « fabriqué à l'écran … RIEN posé par le shell ». C'est vrai pour le shell, mais la base du cal est créée par l'API (`zzPT-1606.spec.js`, `creerCal(request, …)` qui vide le dessin). Le toit, le module et l'onduleur sont ensuite réglés à l'écran.
- Le script cherche « Huawei 10kW ». L'en-tête et le PDF montrent « Huawei 5kW × 1 ».
- `ACAL1606r_a.json` `entete` dit « 19 307 kWh/an » (table par latitude, étape Panneaux). Le PDF dit P50 7 983 kWh. Ce sont deux sources, et le faux PVGIS rend la seconde sans valeur. Non compté.

**ACAL1802**
- `zzPT-1802c.spec.js` a ses boucles de maquettes vides (`for (const [v, d] of [])`). Les fichiers `ACAL1802r_mq_v1_*` / `mq_v2_*` ne sont donc pas produits par le script tel que livré, et leur provenance n'est pas prouvée.
- J'ai vérifié leur contenu contre les sources :
  - v1 : « Générer » #e8b54a, tuile #fdf6e3 à liseré or, dans `maquettes/Panneaux.dc.html` ;
  - v2 : styles inline du segment dans `maquettes-v2/Panneaux.dc.html` l.280 et dans `ToitSombre.dc.html`.

**ACAL1839**
- Je n'ai pas pu vérifier l'affirmation « GET /proposition/abc rend l'index SPA sans #roof3d (grep count 0) » : aucun fichier de sortie n'est livré.
- L'affirmation « teinte posée d'office, pas une légende que l'on allume » est confirmée par `viewerSoleil.ts` l.112-114 : la légende s'allume avec la teinte.

**Non couvert par ce juge**
- Pages PDF ouvertes en image : 1 (via `3_apercu`), 3, 7, 21.
- Les 21 autres pages ont été passées au crible par `pdftotext` seulement (recherche de PVGIS, « égales », « 17,3 », achat, marge : rien d'autre que les passages cités ; « Marge minimale de tronçon/bande » p.20 est une cote de pose, pas une marge commerciale).
- Pas ouvertes : `ACAL1802r_mq_v1_*` en pleine taille (vues dans les planches seulement) et `ACAL1802r_mq_v2_Main.png`.
