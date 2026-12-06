# Preuves R83 — Réglages société (seul relecteur qui écrit, D-ACAL-182)

- Code servi : `702c2e3f5` (main, lot 21 compris) — front http://127.0.0.1:5251, API :8041, compte `anon_admin`.
- Date : 06/12/2026 (heures UTC dans la trace).
- Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/R83/` (toutes REGARDÉES avant verdict).
- Sauvegarde intégrale des réglages avant toute écriture : `SAUVEGARDE_0.json` (GET `calepinage/parametres/`, 200, 14 sections).
- Objets créés : leads 1808 et 1809, calepinages 536 et 537 (détail en fin de trace).
- Aucune simulation lancée, aucun devis envoyé.

## ACAL1434 — refus d'un gabarit dit une seule fois, sous le champ

Script `j1.mjs` (+ `j2.mjs` pour Lestage), sortie `j1.out`, `j2.out`.

| clause | geste | vu | verdict |
|---|---|---|---|
| Gabarit sans source : un seul message, sous Source, ni toast ni bandeau | Réglages › Gabarits d'obstacle › « Ajouter un gabarit », Nom « Preuve-R83 souche », Rectangle, Cheminée, 0,5 × 0,5, hauteur 1, Source vide › « Enregistrer le gabarit » | PUT 400 `zones_types.preuve_r83_souche.source`. Sous Source, seul : « Le gabarit « preuve_r83_souche » ne peut pas être enregistré sans SOURCE : indiquez le texte, l'article ou la note qui impose cette zone (…) ». Aucun `[data-sonner-toast]` à 400 ms ni à 2 s, aucun `acal494-bandeau`. `zones_types` relu `{}` (rien écrit). Captures `1434_02_apres_400ms.png`, `1434_03_apres_2s.png`, `1434_04_section.png` | vue |
| Sous Retraits le toast est gardé | Retraits par type d'arête : Égout 0.4, Source vide › « Enregistrer les retraits » | PUT 400 ; message SOUS la ligne Égout « Retrait d'arête n° 1 : indiquez la source du retrait (notice, norme ou décision), il ne se défend pas sans sa provenance. », AUCUN toast (400 ms et 2 s). Ce n'est pas un défaut : le jumeau a été corrigé exprès (`a3b51c45a` « ACAL1434 (jumeau) : retraits par arête — refus dit une seule fois sous la ligne, sans toast »). La phrase de mission est périmée. Captures `1434_06_retraits_400ms.png`, `1434_07_retraits_2s.png` | périmée (promesse tenue autrement) |
| Les autres écrans (sans message sous le champ à l'origine) gardent leur toast | Lestage : Coefficient de frottement 0.5, Source vide › « Enregistrer le lestage » | Toast sonner gardé : « Coefficient frottement : « Coefficient de frottement » doit porter la RÉFÉRENCE du texte d'où elle vient : aucun coefficient n'est admis sans sa source. » Capture `1434_09_lestage_500ms.png` | vue |

Verdict ACAL1434 : **PROUVEE** (clause principale vue ; la clause « Retraits garde le toast » est périmée par la correction voulue du jumeau ; un écran sans correction, Lestage, garde bien son toast). Réglages relus identiques après (`degagements`, `lestage`, `zones_types`).

Avis de relecteur neuf : sur Gabarits d'obstacle, le refus se lit une fois, au bon endroit ; clair. Le message nomme encore la clé fabriquée « preuve_r83_souche » au lieu du nom saisi « Preuve-R83 souche » (voir Autres observations).

## ACAL495 — entrée de genre `polygone` en lecture seule, supprimable

Script `j2.mjs`, sortie `j2.out`.

| clause | geste | vu | verdict |
|---|---|---|---|
| L'entrée `polygone` s'affiche en lecture seule « contour tracé dans l'atelier » | `zones_types` avant : `{}` (copié de `GET parametres/`). PUT `zones_types` = `{r83_servitude: {libelle « Preuve-R83 servitude », nature INTERDITE, genre polygone, 3 sommets, source « Preuve R83 (essai de relecture) »}}` → 200 (01:56:50Z) ; recharger `/calepinage/reglages` | Ligne `acal495-ligne-r83_servitude` : « Preuve-R83 servitude — contour tracé dans l’atelier » ; un seul contrôle dans la ligne : bouton « Supprimer » (pas de « Modifier », aucun champ). Captures `495_01_polygone_section.png`, `495_02_polygone_viewport.png` | vue |
| Supprimable | clic « Supprimer » sur la ligne | PUT `{"zones_types":{}}` → 200 ; la section dit « Aucune zone enregistrée. » ; `zones_types` relu `{}` = valeur d'avant (01:57:03Z). Capture `495_03_apres_supprimer.png` | vue |

Verdict ACAL495 : **PROUVEE** (clause de la mission). Les autres clauses du plan (bande aller-retour, refus sans source / sans largeur, pose depuis l'atelier) ont été prouvées par R24 et R27.

## ACAL1736 — valeurs structurées en clair, source préremplie

Scripts `j3.mjs`, `j3b.mjs`, `j3c.mjs` ; sorties `j3.out`, `j3b.out`, `j3c.out`. Valeur d'avant : clé `simulation.indisponibilite_fenetres` ABSENTE (`SAUVEGARDE_0.json`).

| clause | geste | vu | verdict |
|---|---|---|---|
| Source préremplie « Saisie » | Simulation › « Fenêtres d'arrêt de l'installation (début, fin, motif) » : avant ajout la Source dit « — aucune — » ; clic « Ajouter une fenêtre » | Source passe à « Saisie » (select relu `Saisie`). `e3.out`, `1736_01_saisie.png` | vue |
| Ligne ENREGISTRÉE sans JSON brut | Début 2026-07-01, Fin 2026-07-03, Motif « Preuve R83 maintenance » › « Enregistrer les réglages » (PUT 200, 01:59:22Z) › recharger la page | La ligne se relit en champs nommés : « Fenêtre d’arrêt 1 — Début (AAAA-MM-JJ) 2026-07-01 — Fin (AAAA-MM-JJ) 2026-07-03 — Motif Preuve R83 maintenance — Retirer cette ligne », Source « Saisie ». Aucune zone de texte, aucun `{`/`[` dans la ligne (mesure DOM `textareas: 0, json: false`). Capture `1736_03_ligne_enregistree.png` | vue |
| Uc/Uv : source dite en clair | même page, ligne « Échauffement selon la pose » | « Pose libre — Uc (W/m²K) 29 — Uv (W/m³sK) 0 — Source Texte cité — Référence … » ; « Dos isolé — Uc 15 — Uv 0 — Source Texte cité » ; source de la clé « Texte cité » (plus le mot brut « texte »). Pas de JSON. Capture `1736_05_ucuv.png` | vue |
| Document relu juste `{valeur, source, reference}` | `GET parametres/` après l'enregistrement | `indisponibilite_fenetres` = `{"source":"saisie","valeur":[{"fin":"2026-07-03","debut":"2026-07-01","motif":"Preuve R83 maintenance"}],"reference":""}` ; seule cette clé a changé dans `simulation`, aucune autre section changée (`j3.out`) | vue |
| Retirer la ligne | « Retirer cette ligne » › « Enregistrer les réglages » | 1er essai : AUCUN PUT, bandeau « Réglages incomplets — à corriger : Fenêtres d'arrêt … doit porter une valeur : une clé entamée sans valeur ne règle rien. Videz aussi sa source pour revenir au comportement d’aujourd’hui. » (rejoué deux fois : `j3.out`, `j3b.out`, capture `1736_09_rejeu_apres_clic.png`) ; la fenêtre reste enregistrée. 2e essai (`j3c`) : Retirer + Source « — aucune — » › Enregistrer : PUT 200, clé relue ABSENTE | vue (voir Autres observations, O1) |

Verdict ACAL1736 : **PROUVEE** (les trois clauses du « VOIR » vues). Remise : après chaque essai, `PUT parametres/` de la section `simulation` entière (sauvegarde, clés ajoutées mises à `null`) → 200 ; relu : aucune section différente de `SAUVEGARDE_0.json`, `indisponibilite_fenetres` absente (j3 01:59:39Z, j3b 02:01:04Z, j3c 02:02:17Z).

## ACAL979 — poste de pertes saisi d'abord, réglage société dit en clair ailleurs

Scripts `j4.mjs` (saisie), `j5.mjs` (modèle IAM) ; sorties `j4.out`, `j5.out`, `979_pertes_536_saisi.json`. Calepinage 536 (le mien, copie de 404, `postes` vide au départ), calepinage 537 (le mien, copie de 404, `postes` vide) comme témoin d'un poste NON saisi.

| clause | geste | vu | verdict |
|---|---|---|---|
| `postes` non vide après saisie | 536 › Expert › Résultats › onglet « Postes de pertes » › Incidence (IAM) : avant, la ligne dit « Réglage société : Fresnel, b0 = 0,05 » (`979_01_avant_saisie.png`) ; Pourcentage 2.5, Source « Saisie », Référence « Preuve R83 incidence » › « Enregistrer les postes de pertes » | Message « Postes de pertes enregistrés. », « TOTAL DES POSTES SAISIS 2.50 % » (`979_03_apres_enregistrer.png`). `GET pertes/` : `postes` = 1 entrée `{poste:"iam", pct:2.5, source:"saisie", reference:"Preuve R83 incidence", statut:"non_simule"}`. Rechargé : champs relus 2.5 / Saisie / Preuve R83 incidence (`979_04_rechargement.png`) | vue |
| Aucune ligne « Réglage société » sur le poste saisi | même écran, après enregistrement et après rechargement | Sous « INCIDENCE (IAM) » : « PVsyst — array and system losses » puis « Pas encore simulé. Aucune simulation fraîche : … » ; plus de ligne « Réglage société » (elle reste sur Salissure non saisi : « Réglage société : 3 % »). Captures `979_04_rechargement.png`, et avec ASHRAE posé `979_05_536_ashrae.png` (toujours aucune ligne société sur IAM) | vue |
| « Réglage société : ASHRAE, b0 = 0,05 » | `simulation.modele_iam` avant : `{source "texte", valeur "fresnel", référence « Profil de départ — PVsyst, Array incidence loss (IAM) … »}` (= `SAUVEGARDE_0.json`). PUT `{simulation:{modele_iam:{même source, même référence, valeur "ashrae"}}}` → 200 (02:08:18Z) ; ouvrir 537 › Postes de pertes | 537, Incidence (IAM) non saisi : « Réglage société : ASHRAE, b0 = 0,05 » (`979_06_537_ashrae.png`). `GET pertes/` (536 et 537) : `catalogue[iam].societe.resume` = « ASHRAE, b0 = 0,05 ». Remis : PUT `modele_iam` = valeur de `SAUVEGARDE_0` → 200 (02:09:13Z), relu fresnel/texte/même référence, aucune section différente de la sauvegarde | vue |

Verdict ACAL979 : **PROUVEE**. Aucune simulation lancée (le statut « non simulé » est le constat attendu sans calcul).

## ACAL562 — retrait de la table société posé d'office, y compris sur une arête retypée

Scripts `j6.mjs`, `j6b.mjs` (arrêté : clics hors arête après rechargement, carte recadrée autrement), `j6c.mjs` (idem, inconclusif), `j6d.mjs`, `j6e.mjs`, `j6f.mjs` ; sorties `j6*.out`, `562_layout_apres_enreg.json`, `562_layout_j6d.json`, `562_layout_j6e.json`, `562_layout_j6f.json`, `562_brouillon_j6f.json`. Calepinage 537 (le mien). Valeur d'avant : `degagements` = `{"retraits_par_arete":[]}` (= `SAUVEGARDE_0.json`), relue avant chaque écriture.

Table société saisie à l'écran (Réglages › « Retraits par type d’arête » : Faîtage 0.2, Égout 0.4, Rive 0.3, Source « Preuve R83 ACAL562 » › « Enregistrer les retraits » ; « Retraits par type d’arête enregistrés. », relue par `GET parametres/` faitage 0.2 / egout 0.4 / rive 0.3). Capture `562_30_table.png`.

| clause | geste | vu | verdict |
|---|---|---|---|
| Fermer un pan en pente : la table est posée d'office | 537 › Expert › « + Ajouter une zone » › « Tracé libre » › 4 clics › double-clic (pan en pente) | Aviso sur la carte « 3 arêtes de type inconnu : aucun retrait de la société posé » (`562_03_typees_avant_enreg.png`). Layout enregistré (j6, zone area-5) : `inconnue, inconnue, egout 0.4 societe, inconnue` | vue |
| Typer 2 rives et 1 faîtage → 0,3 / 0,3 / 0,2 / 0,4 « société » APRÈS enregistrement | j6d : « Corriger le type d’une arête », arête nº1 › Faîtage, nº2 › Rive, nº4 › Rive (panneau : « Arête nº1 — Faîtage (corrigé à la main). », « Arête nº2 — Rive (corrigé à la main). », « Arête nº4 — Rive (corrigé à la main). ») › « Enregistrer le calepinage » | `GET layout/` zone area-6 : `faitage 0.2 societe (manuel)`, `rive 0.3 societe (manuel)`, `egout 0.4 societe`, `rive 0.3 societe (manuel)`. Captures `562_33_types.png`, `562_34_apres_enreg.png`. Le défaut du lot 20 (retypage sans retrait) n'est plus servi | vue |
| … et AVANT enregistrement | j6f : même geste, puis lecture du brouillon de l'atelier AVANT « Enregistrer le calepinage » (rien n'est encore dans `GET layout/`) | Brouillon (non enregistré), zone area-8 : `rive 0.3 societe (manuel)`, `egout 0.4 societe`, `rive 0.3 societe (manuel)` ; identique au layout relu après l'enregistrement. Le faîtage « avant » n'a pas été lu (mes deux clics sur l'arête du haut, j6e/j6f, sont tombés hors arête : « Cliquez un segment du contour… ») ; il est vu après (j6d). L'écran, lui, n'affiche aucune valeur de retrait par arête avant l'enregistrement | vue pour rive/rive/égout ; faîtage vu après seulement |

Verdict ACAL562 : **PROUVEE** (réserve : le faîtage n'a été lu qu'après enregistrement ; même chemin que les rives). Remises : `PUT {"degagements":{"retraits_par_arete":[]}}` → 200 après chaque essai, relu `[]`, aucune section différente de la sauvegarde (j6 02:12:13Z, j6b relu 02:15:35Z, j6c 02:17:55Z, j6d 02:22:20Z, j6e 02:25:53Z, j6f 02:28:30Z). Voir O5 sur l'affichage des types avant enregistrement.

## Autres observations (sans verdict)

- **O1 — ACAL1736, impossible de retirer la seule fenêtre d'arrêt sans vider la source à la main.** Réglages › Simulation › fenêtre enregistrée › « Retirer cette ligne » › « Enregistrer les réglages » : aucun PUT, bandeau « Réglages incomplets — à corriger : Fenêtres d'arrêt … doit porter une valeur : une clé entamée sans valeur ne règle rien. Videz aussi sa source pour revenir au comportement d’aujourd’hui. » La source « Saisie » a été posée par le produit lui-même à l'ajout ; l'utilisateur qui retire sa ligne est bloqué et doit deviner de remettre « — aucune — ». Rejoué deux fois (`j3.out`, `j3b.out`, `1736_09_rejeu_apres_clic.png`) ; avec la source remise à la main, le retrait passe (`j3c.out`).
- **O2 — Lestage : refus dit deux fois et libellé interne.** Même geste que la ligne 3 d'ACAL1434 : le message est sous le champ ET en toast ; le toast commence par « Coefficient frottement : », un libellé qui n'est pas celui du champ (« Coefficient de frottement »). Capture `1434_09_lestage_500ms.png`. Aucune correction trouvée sur la branche du lot 22.
- **O3 — Gabarit d'obstacle : le refus cite la clé fabriquée** « preuve_r83_souche » au lieu du nom saisi « Preuve-R83 souche » (`1434_03_apres_2s.png`).
- **O4 — Après « Supprimer » d'une zone de genre polygone**, le message dit « Gabarits d’obstacle enregistrés. » alors que l'utilisateur vient de supprimer une zone réglementaire (`495_03_apres_supprimer.png`).
- **O5 — Atelier, « Corriger le type d’une arête » : le panneau dit « Rive (déduit du tracé) » pour des arêtes que le produit a enregistrées « inconnue » ou « égout ».** Juste après la fermeture d'un pan en pente, `562_03_typees_avant_enreg.png` montre en même temps « Arête nº1 — Rive (déduit du tracé). » et l'aviso « 3 arêtes de type inconnu : aucun retrait de la société posé » ; le layout enregistré de cette zone dit `inconnue` pour l'arête nº1 (j6, area-5). Sur j6e (area-7), l'arête nº3 se lit « Rive (déduit du tracé). » alors qu'elle est enregistrée `egout 0.4 societe`. L'utilisateur ne peut donc pas voir quelles arêtes sont « inconnues » pour les typer, et lit « Rive » sur l'égout. Le panneau recalcule l'affichage (`apps/web/src/scripts/roofPro11/edgesUi.ts::typeArete` → `deduits()` → `deduceEdgeDetails`) au lieu de lire le type enregistré de l'arête non manuelle. Après rechargement (`x1_1.png`) l'arête se lit bien « Inconnue (déduit du tracé) ». Aucun commit du lot 22 sur `edgesUi.ts` / `edges.ts`.
- **O6 — Postes de pertes : la ligne « Pas encore simulé. … » est en jaune pâle sur blanc**, peu lisible (`979_04_rechargement.png`).

## Objets créés (à nettoyer)

- Leads d'essai 1808 et 1809 (« Preuve-R83 … »).
- Calepinage 536 (copie de 404, lead 1808) : un poste de pertes `iam` saisi (2,5 %, source saisie).
- Calepinage 537 (copie de 404, lead 1809) : zones ajoutées area-5, area-6, area-7, area-8 (pans en pente d'essai).
- Aucun réglage société laissé modifié (tableau ci-dessous).

## Réglages société écrits (D-ACAL-182)

| réglage | avant | pendant | remis (relu) |
|---|---|---|---|
| `zones_types` | `{}` | entrée `r83_servitude` (polygone) 01:56:50Z → 01:57:03Z | `{}` relu 01:57:03Z |
| `zones_types` (refus ACAL1434) | `{}` | rien écrit (PUT 400) | `{}` relu |
| `lestage` (refus ACAL1434) | `{}` | rien écrit (refus) | `{}` relu |
| `degagements` (refus ACAL1434) | `{"retraits_par_arete":[]}` | rien écrit (PUT 400) | inchangé, relu |
| `simulation.indisponibilite_fenetres` | absente | une fenêtre « Preuve R83 maintenance » : 01:59:22Z → 01:59:39Z, puis j3b et j3c jusqu'à 02:02:17Z | absente, relue 02:02:17Z, aucune section différente de la sauvegarde |
| `simulation.modele_iam` | fresnel / source texte / référence PVsyst (cf. `SAUVEGARDE_0.json`) | ashrae (même source, même référence) 02:08:18Z → 02:09:13Z | fresnel / texte / même référence, relu 02:09:13Z, aucune section différente |
| `degagements` (ACAL562) | `{"retraits_par_arete":[]}` | faîtage 0.2 / égout 0.4 / rive 0.3, source « Preuve R83 ACAL562 », six fenêtres de 02:10:53Z à 02:28:30Z (≈ 1 min 30 chacune) | `{"retraits_par_arete":[]}` relu après chaque essai, dernier 02:28:30Z, aucune section différente |

Contrôle final 02:30:48Z : `GET parametres/` comparé section par section à `SAUVEGARDE_0.json` → aucune différence (`chk_final.out`).
