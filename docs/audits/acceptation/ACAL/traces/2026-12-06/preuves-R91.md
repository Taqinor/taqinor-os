# Preuves R91 — Réglages société (seul relecteur qui écrit les réglages, D-ACAL-182)

- Code servi : `c1ac88ed8` (tête de `dev-lot22`) — `C:/dev/taqinor-pile-revue/code-courant` lu : `C:/dev/taqinor-pile-revue/code-c1ac88ed8`. Front http://127.0.0.1:5251, API :8041, compte `anon_admin`.
- Date : 06/12/2026 (heures UTC dans la trace).
- Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/R91/` (captures REGARDÉES avant verdict).
- Sauvegarde intégrale des réglages avant toute écriture : `SAUVEGARDE_0.json` (`GET calepinage/parametres/`, 200, 14 sections, 12:45Z). Profil société avant : `PROFIL_0.json` (`GET parametres/`, 200).
- Chaque écriture : une section à la fois, fenêtre courte (écrire → prouver → remettre dans un `finally`), relecture de TOUTES les sections comparée à `SAUVEGARDE_0.json` (`relu_diff`).
- Objets créés : leads 1923 à 1927 (« Preuve-R91 … »), calepinages 651 (neuf, plat), 652 (neuf), 653 (copie de 628), 654 (copie de 478), 655 (copie de 609).
- Aucun devis envoyé.

## ACAL962 — refus d'allée sans clé technique — **PROUVEE**

Scripts `e962.mjs`, `j962.mjs`, `w962.mjs` ; sorties `e962_a.out`, `j962_sans.out`, `j962_ma.out`, `w962.out`. Calepinage 655 (copie de 609), Expert › Toit. `degagements.allees_circulation` ABSENTE (S0 : `{"retraits_par_arete": []}`).

| clause | geste | vu (texte exact) | verdict |
|---|---|---|---|
| Sans pays : « le pays du site n'est pas réglé » | État d'avant, AUCUNE écriture (`imagerie.pays` = null). « Tracer une allée de circulation », largeur vide, 4 clics sur le toit, double-clic | « Allée non tracée : le pays du site n’est pas réglé. Réglez-le dans Réglages simulation › Site & imagerie. » (lien `/calepinage/reglages#site`). Aucun « degagements. », aucun « ? » dans tout le texte de la page. Captures `962_sans_1_avant.png`, `962_sans_2_ferme.png`, `962_sans_3_apres.png` | vue |
| Pays « ma », sans largeur : refus sans clé, nomme le pays | Écriture ci-dessous ; même geste | « Allée non tracée : aucune largeur d’allée n’est réglée pour le pays « ma ». Réglez-la dans Réglages › Allées. » Plus de refus pour pays manquant. Aucun « degagements. », aucun « ? ». Capture `962_ma_2_ferme.png` | vue |
| Une largeur réglée reste préremplie et citée | non joué (exige d'écrire `degagements.allees_circulation`, hors geste de la mission) | — | NON-JOUEE (hors « fini quand ») |

Tests nommés (lus, non lancés) : `apps/web/src/scripts/roofPro11/obstaclesUi.test.ts::ACAL962 — le refus d’allée ne montre aucune clé brute et nomme le pays ou dit qu’il n’est pas réglé` ; `frontend/src/pages/ventes/ToitureDesignCibleAvec.test.mjs::ACAL962 — reglagesAtelierDesParametres garde le pays réglé (imagerie.pays), null sinon, jamais supposé`.

Écriture (section `imagerie`) :
- Avant (`GET`, 12:51Z, identique à S0) : `{"pays": null, "fuseau": null, "altitude_m": null, "attribution": null, "source_altitude": null, "calques_optionnels": [], "fournisseur_imagerie": null, "fournisseurs_autorises": [], "site_effectif": {"fuseau": "Africa/Casablanca", "source": "profil_societe", …}}`.
- Écrit à l'écran (12:51:22Z) : Réglages › Site & imagerie, Pays « ma », « Enregistrer le site » → « Site et imagerie enregistrés. » ; relu `pays: "ma"`, le reste inchangé (`962_site_ecrit.png`).
- Remise (12:51:58Z, 36 s plus tard) : `PUT parametres/ {imagerie: <S0 sans site_effectif>}` → 200. Relu : `pays: null` … `fournisseurs_autorises: []`, `site_effectif` identique ; `relu_diff = []` sur les 14 sections.

## ACAL1504 — le pavage tient compte du retrait de chaque arête — **DEFAUT** (clause « la phrase dit le retrait de rive »)

Scripts `w1504.mjs` (écriture, appelle `plat.mjs`), `plat.mjs` ; sorties `w1504.out`, `plat_a.out` à `plat_d.out`. Geste (comme R68) : calepinage neuf 651 (lead Preuve-R91), Guidé › « Commencer » › Longueur 3, Largeur 1.5 › « Plat » › « Créer le toit » › « Poser les panneaux ». Aucun enregistrement (donc aucune simulation) : le document est lu dans le brouillon local de l'atelier (`localStorage` `calepinage_brouillon:651:…`).

| clause | vu (texte exact) | verdict |
|---|---|---|
| Plat 3 × 1,5 m, table rive 0,80 m : 0 panneau de 2,38 × 1,30 m posé | En-tête « Aucun panneau posé », « Puissance 0,00 kWc », carte « Le plus de panneaux » : « Aucun panneau ne tient sur ce toit avec les réglages actuels. » ; module affiché « Panneau Canadien Solar 715W — 715 Wc · 2,38 × 1,3 m » ; contour vide. Sans la table (après remise, même geste, `plat_d.out`) : « 1 panneau · 0,72 kWc ». Captures `1504_a_2_pose.png` (avec), `1504_d_2_pose.png` (sans) | vue |
| La phrase « Aucun module : le retrait de rive de 0,80 m ne laisse que 1,40 × 0,00 m » | ABSENTE. Seule phrase : « Aucun panneau ne tient sur ce toit avec les réglages actuels. » ; aucun texte contenant « retrait » sur la page (`plat_a.out` › `pose.retrait = []`). L'utilisateur ne lit pas que c'est la table de rive qui vide le toit. Capture `1504_a_2_pose.png` | **DEFAUT** |
| `retraitM` par arête au document, table fermée | Brouillon du pan `area-2` : 4 arêtes `{"type":"rive","retraitM":0.8,"retraitOrigine":"societe"}`, `fermeSousTable: true` (`plat_a.out` › `doc`). Le document ENREGISTRÉ n'a pas été relu : enregistrer lance une simulation, non lancée | vue (brouillon) ; relecture après enregistrement NON-JOUEE |
| Plat 10 × 7 garde ses panneaux, au moins 1 de moins | Avec table : « 12 panneaux · 8,58 kWc » (`1504_b_2_pose.png`), arêtes `retraitM 0.8`. Sans table (calepinage 652, après remise) : « 20 panneaux · 14,30 kWc » (`plat_c.out`). Comparé à « sans table » et non à un « retrait uniforme 0,5 m » (aucun réglage de ce nom trouvé) | vue |
| Garde de `retraitsSociete.ts::poserRetraitsSurPanActif` (lecture demandée) | Ne pose rien si aucun pan actif, moins de 3 sommets ou table vide ; `poserRetraitsSurPansDecoupes` (ajoutée par `387bb3888`, ancêtre de `c1ac88ed8` : vérifié) pose la table sur chaque pan découpé par une forme | lu |

Reproduction du défaut : table rive 0,80 m (Réglages › Retraits par type d'arête), calepinage neuf, Guidé, Plat 3 × 1,5, « Créer le toit », « Poser les panneaux » : la carte dit « Aucun panneau ne tient sur ce toit avec les réglages actuels. » sans nommer le retrait de rive.

Écriture (section `degagements`) :
- Avant (`GET`, = S0) : `{"retraits_par_arete": []}`.
- Écrit à l'écran (12:53:50Z) : Réglages › Retraits par type d'arête, Rive 0.8, Source « Preuve R91 ACAL1504 », « Enregistrer les retraits » → « Retraits par type d’arête enregistrés. » ; relu `{"retraits_par_arete":[{"type":"rive","source":"Preuve R91 ACAL1504","reference":"","retrait_m":0.8}]}` (`1504_0_table_societe.png`).
- Remise (12:55:54Z) : `PUT parametres/ {degagements: {"retraits_par_arete": []}}` → 200 ; relu `{"retraits_par_arete": []}` ; `relu_diff = []` sur les 14 sections.


## ACAL1540 — l'avertissement de norme une fois, sans clé du code (« Modifier une chaîne », « Cheminement & câbles », « Contrôle rapide ») — **PROUVEE**

Scripts `w1540.mjs` (Guidé) et `w1540b.mjs` (Expert) ; sorties `w1540.out`, `w1540b.out`. Objet : 653 (copie de 628 par `dupliquer/`, 20 panneaux, 1 chaîne). Recherche des clés avec l'expression de R66p (`` `…` ``, `mot.mot`, `mot_mot`, « démarrage non publié », « convention onduleuriste »). Sans norme pendant les deux fenêtres (voir « Écriture »). Le calepinage 1969 du plan n'est pas le mien : joué sur 653.

| clause | vu (texte exact) | verdict |
|---|---|---|
| « Modifier une chaîne » (Guidé › Électrique › « Modifier une chaîne ») | Panneau « Affectation des chaînes » : un pli « Choisissez la norme électrique dans les réglages. » (lien « réglages ») qui, ouvert, dit « Aucune norme électrique n'est choisie : les câbles et les protections ne sont pas calculés. Choisissez une norme dans les réglages du calepinage de votre société pour les calculer. » — une fois ; « Aucune norme » compté 1 fois sur tout le panneau plis ouverts ; 0 clé. Captures `1540_2_modifier_chaine.png`, `1540_3_modifier_chaine_plis.png` | vue |
| « Cheminement & câbles » (Expert, onglet) | Aucune phrase de norme ; textes « Chute DC cumulée : — », « Aucun cheminement n’est tracé sur ce plan — tracez les liaisons dans l’atelier 3D, ou saisissez leurs longueurs. », « Ce que le serveur n’a pas pu calculer : le cheminement des câbles — aucun cheminement n'est tracé sur ce plan … » ; 0 clé (ni `electrical.cheminements`). Captures `1540b_1_chem_haut.png`, `1540b_2_chem_plis.png`, `1540b_3_chem_bas.png` | vue |
| « Contrôle rapide d’une chaîne » (Expert, 715 W + Huawei 15 kW, 20 modules, −5 °C, « Contrôler la chaîne ») | « Aucune limite bloquante dépassée. » puis 4 lignes « ✔ Conforme — … », dont « Tension MPP à chaud face au démarrage : 706 V (bas de plage MPPT de l'onduleur, faute de tension de démarrage publiée (200 V)) », « de 6 à 21 modules par chaîne » ; aucune phrase de norme ; 0 clé (ni « convention onduleuriste », ni « démarrage non publié »). Capture `1540b_4_controle.png` | vue |
| Phrase attendue « … : sections et chutes de tension sont omises » | La phrase servie dit « … : les câbles et les protections ne sont pas calculés » (même sens, autres mots) ; la page Réglages dit « Sans norme choisie, les sections de câble, chutes de tension et la check-list de protections sont omises. » | vue (libellé différent, sens tenu) |

Écriture (section `norme_electrique`, deux fenêtres) :
- Avant (`GET`, = S0, les deux fois) : `{"norme": "nf_c_15_100", "reference": null}`.
- Écrit à l'écran (13:01:40Z puis 13:05:16Z) : Réglages › Norme électrique, « Aucune — calculs dépendant d’une norme omis », « Enregistrer la norme » → « Norme électrique enregistrée. » ; relu `{"norme": null, "reference": null}` (`1540_0_norme_ecrite.png`).
- Remise (13:03:17Z puis 13:07:23Z) : `PUT parametres/ {norme_electrique: {"norme": "nf_c_15_100", "reference": null}}` → 200 ; relu identique ; `relu_diff = []` sur les 14 sections, les deux fois.

## ACAL1662 — Affectation : l'avertissement de norme une fois, en haut, grille visible sans défiler — **PROUVEE**

Même fenêtre que ACAL1540 (`w1540.mjs`), 653 `?onglet=affectation`, fenêtre 1440 × 900, sans défiler.

| clause | vu (texte exact) | verdict |
|---|---|---|
| Une phrase courte avec son lien en haut du panneau | Sous le chapeau du panneau : pli fermé « Choisissez la norme électrique dans les réglages. » avec le lien « réglages » (`href=/calepinage/reglages`, y = 334) ; aucune autre mention de norme panneau plié | vue |
| Détails techniques repliés | Second pli fermé « 6 avertissements à lire » (y = 359) ; ouvert, il contient p. ex. « longueur de chaîne calculée 20 contre 6 à la conception (écart 14) — information : le devis n'est pas modifié » (replié par défaut) | vue |
| Grille des modules visible sans défiler à 1440 × 900 | 20 boutons de module, lignes à y = 477, 509, 541, 573 ; 20 sur 20 dans la fenêtre | vue |

Capture `1540_6_affectation.png` (panneau plié, grille entière visible).

## ACAL1985 — un seul bouton doré, le v2, sur Documents, Démarrage rapide et le relevé — **PROUVEE** (avec un écart de jeton au texte sur le relevé, voir dernière ligne)

Scripts `w1985.mjs` (Documents, Expert, relevé ; sa fenêtre d'écriture n'a rien écrit, voir plus bas) et `w1985b.mjs` (Démarrage rapide actif) ; sorties `w1985.out`, `w1985b.out`. Mesures `getComputedStyle` à 1440 × 900. Aucun clic sur les boutons mesurés.

| clause | vu (mesure / texte exact) | verdict |
|---|---|---|
| Démarrage rapide, « Remplir… » actif | Après retrait d'UNE clé (`tolerance_polystring_acceptable_pct`) : bouton « Remplir le réglage vide → », classes `cal-bouton-or cal-bouton-or-grand`, 227 × 52, rayon 14px, 15px / 700, fond rgb(226,181,74), ombre `rgba(201,154,43,0.38) 0 8px 20px` + liseré clair. Inactif (avant écriture) : « Aucun réglage à remplir », mêmes classes, 52 / 14 / 700, ombre none. Captures `1985b_2_demarrage_actif.png`, `1985b_1_demarrage_inactif.png` | vue |
| Documents (Guidé), « Générer le devis » action de l'étape | Pied du panneau « Prêt à envoyer ? » : `cal-bouton-or cal-bouton-or-grand`, 188 × 52, rayon 14px, 15px / 700, même fond, même ombre dorée — mêmes jetons que « Remplir… ». Capture `1985_4_documents_guide.png` | vue |
| En Expert, « Générer le devis » reste un bouton à filet | Bandeau : `cal-bouton-marine` (bleu nuit, 140 × 40, rayon 11) ; second « Générer le devis » (bas du panneau, y = 14297) : fond transparent, `border 1px solid` laiton, rayon 0 — aucun aplat doré. Capture `1985_5_expert.png` | vue |
| Relevé, « Terminer le relevé » | `/calepinage/653/releve` (lien « Relevé de visite ») : classe `cal-tel-pied-or`, fond rgb(226,181,74), 700, même ombre dorée ; mais hauteur 54 px, rayon 15px, 16px — pas 52 / 14 / 15px comme le texte de la tâche. Le test livré (`ReleveVisite.test.jsx` « ACAL2002 … rayon 15, 700, ombre dorée ») fixe lui-même 15 : écart au TEXTE de la tâche, invisible à l'œil (2 px). À trancher par le plan, non compté comme défaut. Capture `1985_6_releve.png` | vue (jetons 54 / 15, écart au texte) |

Écriture (section `electrique_societe`) :
- Avant (`GET`, = S0) : trois clés `seuil_bas_dc_ac` (1), `tolerance_polystring_bloquante_pct` (10), `tolerance_polystring_acceptable_pct` (4), chacune `source: "texte"` + référence PV*SOL.
- 1er essai (13:09:45Z) : `PUT {electrique_societe: <S0 sans la clé>}` → 200 mais la clé est restée (la section se FUSIONNE clé par clé, ACAL132) : rien de changé, bouton resté inactif ; remis à S0 (13:09:53Z), `relu_diff = []`.
- Écrit (13:11:16Z) : `PUT {electrique_societe: {tolerance_polystring_acceptable_pct: null}}` → 200 ; relu : 2 clés (`seuil_bas_dc_ac`, `tolerance_polystring_bloquante_pct`).
- Remise (13:11:22Z, 6 s plus tard) : `PUT {electrique_societe: <S0 entière>}` → 200 ; relu : les 3 clés, valeur 4 et référence d'origine pour la clé remise ; `relu_diff = []` sur les 14 sections.

## ACAL1509 — « Les équiper » marque les modules sans défaire les chaînes — **PROUVEE** sur le mécanisme (deux clauses NON-JOUEES telles qu'écrites, voir tableau)

Script `w1509.mjs` (sorties `w1509.out`, `w1509_txt.txt`), relecture seule `r1509c.mjs` (`r1509c.out`). Calepinage 654 (copie de 478 : 43 modules, Zone 1 + Zone 3, 6 chaînes, onduleur hybride 5 kW), Expert `?onglet=affectation`, 1440 × 900. Aucune simulation lancée.

| clause | geste | vu (texte exact / mesure) | verdict |
|---|---|---|---|
| Société `seuil_acces_optimiseur = 0,7` | écriture ci-dessous ; `evaluer-electrique` | 0,7 → `modules_sous_seuil = []` : sur ce toit aucun module n'est sous 70 % d'accès solaire (le plus mal exposé est à 95,9 %), aucune carte. Seuil rejoué à 0,98 pour obtenir des modules sous seuil → 5 modules (`area-2#13`, `#14`, `#15`, `#9`, `#10`) | 0,7 joué, sans objet sur ce toit ; preuve à 0,98 |
| Carte et bouton | ouvrir Affectation | « 5 modules ombrés pourraient recevoir un optimiseur » + bouton « Les équiper ». Capture `1509_1_carte.png` | vue |
| « Les équiper » enregistre sans défaire les chaînes | clic (13:15:02Z) | Requête `POST entree-electrique/ {affectation_manuelle: […]}` → 200, réponse `simule: false`. À l'écran : « 5 modules équipés d’un optimiseur — enregistré ». Relu `entree.affectation_manuelle` : 43 lignes (avant : `null`, affectation automatique) = toutes les lignes ; chaîne 1 : 9, chaînes 2 à 6 : 6 chacune, 4 lignes sans chaîne (les « Non affecté (4) » de la légende, déjà non affectés avant) ; 5 lignes `optimiseur: true`, exactement les 5 du seuil. Légende après : « Chaîne 1 (9) … Chaîne 6 (6) Non affecté (4) », identique à avant. Capture `1509_2_apres_clic.png` | vue |
| `bloquants` identiques avant / après | `evaluer-electrique` avant écriture, à 0,7, à 0,98, après le clic | les quatre fois les MÊMES 2 bloquants (Isc cumulé entrée MPPT 2 au-dessus de la fiche ; « HORS SPÉCIFICATION ») ; verdict `bloquant`, `publiable: false`. Onglet Verdict : « Bloquant : 2 points du dossier ». Capture `1509_3_verdict.png` | identiques : vu |
| `bloquants = []` | — | non réalisable sur 654 : la copie de 478 porte déjà 2 bloquants Isc avant toute écriture | NON-JOUEE |
| « calepinage dessiné à la main, trois orientations » ; « 20 lignes dont 6 `optimiseur: true` » | — | joué sur une copie (2 pans), 43 lignes / 5 marquées : chiffres propres à ce toit, le principe (toutes les lignes gardées, seuls les modules sous seuil marqués) est vu | NON-JOUEE telle qu'écrite |
| Test `AffectationChaines.test.jsx` | `npx vitest run` sur `code-c1ac88ed8/frontend` (avec `HeureLegale.test.jsx`) | « Test Files 2 passed (2) — Tests 84 passed (84) » (`vitest_1509_719.txt`). Aucun test ne porte le nom exact cité ; les plus proches : « seuil saisi : la phrase du nombre servi, puis « Les équiper » marque ces modules et garde leurs numéros » et « après « Les équiper » : « 3 modules équipés d’un optimiseur — enregistré »… » | vert |

Écriture (section `electrique_societe`) :
- Avant (`GET`, = S0, `avant_egal_S0 = true`) : 3 clés `seuil_bas_dc_ac`, `tolerance_polystring_bloquante_pct`, `tolerance_polystring_acceptable_pct` ; `seuil_acces_optimiseur` ABSENTE.
- Écrit (13:14:13Z) : `PUT {electrique_societe: {seuil_acces_optimiseur: {valeur: 0.7, source: "saisie", reference: "Preuve R91 ACAL1509"}}}` → 200 ; puis (13:14:15Z) même clé `valeur: 0.98` → 200.
- Remise (13:15:43Z) : `PUT {electrique_societe: {…S0, seuil_acces_optimiseur: null}}` → 200 ; relu : les 3 clés d'origine, clé `seuil_acces_optimiseur` de nouveau absente ; `relu_diff = []` sur les 14 sections.
- Reste sur 654 (mon objet) : `affectation_manuelle` enregistrée par « Les équiper » (5 modules marqués) — c'est l'effet prouvé, pas un réglage société.

## ACAL719 — Heure légale à côté de l'heure solaire — **NON-JOUEE** sur la clause « site sans fuseau » (le produit refuse de vider le fuseau) ; ligne normale vue

Script `w719.mjs` (sortie `w719.out`), relecture `r719.mjs` (`r719.out`). Calepinage 655 (copie de 609), Expert › onglet 3D, ligne `#rp9-sun-legal`, 1440 × 900.

| clause | geste | vu (texte exact) | verdict |
|---|---|---|---|
| Date 11/02/2026 | champ date du soleil = 2026-02-11, heure 12 | « 12 h solaire (13 h 45 heure légale) · L’atelier compte en heure solaire vraie · calculé pour le 11 février 2026 (année en cours). » Capture `719_1_fevrier.png` | vue |
| Date 15/07/2027 | champ date = 2027-07-15 | « 12 h solaire (12 h 36 heure légale) · L’atelier compte en heure solaire vraie · calculé pour le 15 juillet 2027. » Capture `719_2_juillet.png`. `GET soleil-legal/?date=` : décalage 60 min le 11/02/2026 et le 15/07/2026, 0 min le 15/07/2027 et le 06/12/2026 — cohérent avec le passage du Maroc à UTC+0 permanent le 20/09/2026 tel que `requirements.txt` le documente (tzdata 2026.6 épinglé). Ma base Node locale (tzdata 2025b) donne encore +1 : elle est antérieure au décret, ce n'est pas un défaut du produit | vue |
| Retirer le fuseau du profil société | fuseau avant = `Africa/Casablanca` (= `PROFIL_0.json`) ; `PATCH parametres/update/ {fuseau_horaire: ""}` (13:22:48Z) puis `{fuseau_horaire: null}` (13:22:49Z) | 400 « Ce champ ne peut être vide. » puis 400 « Ce champ ne peut être nul. » ; relu `Africa/Casablanca` les deux fois : RIEN n'a été écrit. `imagerie.fuseau` est `null` en S0 : le fuseau effectif vient toujours du profil (`fuseau_source: "profil_societe"`), qui a un défaut et ne peut pas être vidé | impossible par le produit |
| Site sans fuseau : la ligne dit pourquoi l'heure légale manque | — | état inaccessible par un geste pour une société qui a un profil (cf. ligne au-dessus). Seule preuve : le test `HeureLegale.test.jsx` « 409 (fuseau non saisi) : le motif et le lien vers les réglages, aucune heure légale » (attend « heure légale non calculée : fuseau du site non renseigné »), lancé sur `code-c1ac88ed8` : vert (`vitest_1509_719.txt`, 84/84) | NON-JOUEE |

Écriture (profil société, champ `fuseau_horaire`) : avant `Africa/Casablanca` ; les deux `PATCH` refusés (400), aucune valeur écrite, donc aucune remise nécessaire ; relu `Africa/Casablanca`, `relu_diff = []` sur tout le profil comparé à `PROFIL_0.json`.

## Autres observations (vues à l'écran, sans verdict de tâche)

- (a) ACAL962 : le même refus d'allée s'affiche 3 fois à la fois : deux lignes identiques sous « Largeur de l’allée (m) » (une grise, une rouge) et une bulle sur le plan — `962_ma_2_ferme.png`, `962_sans_3_apres.png`.
- (b) Sous l'adresse : « Recherche limitée au pays : MA » alors que le refus d'allée dit « le pays du site n’est pas réglé » (même écran, `962_sans_3_apres.png`) : deux affirmations contraires sur le pays.
- (c) Sous l'adresse, deux mentions collées : « Recherche limitée au pays : MAImage : MapTiler — hybride satellite — … » — vu sur `962_ma_2_ferme.png`.
- (d) « Réglages › Allées » (refus avec pays « ma ») n'est pas un lien, alors que le refus sans pays a son lien vers Réglages simulation › Site & imagerie.
- (e) Avertissements d'Affectation (653) : « longueur de chaîne calculée 20 contre 6 à la conception (écart 14) » et « NOCT ; le froid vient du fichier météo » — jargon et sigle sans explication.
- (f) Documents en Guidé : deux « Générer le devis » visibles en même temps (bleu nuit dans le bandeau, doré dans le panneau) — `1985_4_documents_guide.png`.
- (g) Affectation (654) : « Module le plus mal exposé : area-2#13 — accès solaire 95.9 % » — clé interne `area-2#13` au lieu du numéro de module affiché sur la grille, et point décimal anglais (« 95.9 % » au lieu de « 95,9 % »). Vu sur `1509_4_mal_expose.png`.
- (h) Même panneau : « Aucune allée technique n’est réglée pour votre société : le moteur applique son allée par défaut », à côté du refus ACAL962 « aucune largeur d’allée n’est réglée » : l'utilisateur lit « il y a une allée par défaut » et « l'allée est refusée faute de largeur ».
- (i) Verdict de 654 (`1509_3_verdict.png`) : la pastille dit « Bloquant : 2 points du dossier » et la liste « Ce qui l'empêche » montre « entrée MPPT 2 … HORS SPÉCIFICATION » et « prise de terre non fournie au marché… », puis un troisième « Bloquant » sous « Chaînes et entrées MPPT » ; `evaluer-electrique` renvoie 2 `bloquants` dont la ligne « Isc : entrée MPPT 2 — 93,2 A… » qui n'est pas dans la liste. À vérifier : le décompte « 2 points » et la liste ne parlent pas des mêmes deux choses.
- (j) 655 s'ouvre avec le champ date du soleil sur 2028-12-20 (`w719.out`, `date_init`) — à vérifier d'où vient cette année.

## Bilan des écritures (toutes remises)

| section | fenêtre (UTC) | remise relue |
|---|---|---|
| `imagerie` | voir ACAL962 | `relu_diff = []` |
| `degagements` | voir ACAL1504 | `relu_diff = []` |
| `norme_electrique` | 13:01:40 → 13:03:17 ; 13:05:16 → 13:07:23 | `relu_diff = []` (×2) |
| `electrique_societe` | 13:09:45 → 13:09:53 (sans effet) ; 13:11:16 → 13:11:22 ; 13:14:13 → 13:15:43 | `relu_diff = []` (×3) |
| profil `fuseau_horaire` | 13:22:48 / 13:22:49 : refusé 400, rien écrit | `relu_diff = []` |

Aucune simulation lancée, aucun devis généré ni envoyé, catalogue non touché. Objets laissés : leads 1923 à 1927, calepinages 651 à 655 (tous « Preuve-R91 ») ; sur 654, l'`affectation_manuelle` posée par « Les équiper ».

Relecture finale (13:24:37Z, `fin.mjs` → `fin.out`) : `GET calepinage/parametres/` 200, écart à `SAUVEGARDE_0.json` sur les 14 sections = `[]` ; profil société : `fuseau_horaire` = `Africa/Casablanca`, écart à `PROFIL_0.json` = `[]`.
