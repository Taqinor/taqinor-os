# Preuves dues en direct — Documents, liste, démarrage, page client, téléphone, PDF (lot 62, 2026-12-20)

Pile locale de démonstration (données inventées : seed_demo, seed_catalogue, seed_demo_company) montée dans une session cloud sur `origin/lot62/assemblage` (71a50dca8a) : Django + Celery + MinIO + vite preview, base créée par `migrate --run-syncdb` (sans migrations de données), série météo synthétique (PVGIS injoignable d'ici), Chromium seulement (WebKit non installable ici : clauses WebKit NON JOUÉES). Deux passes indépendantes par clause. Les chemins `scripts/` et `data/` cités renvoient aux fichiers de travail du relecteur, hors dépôt. Rien n'est coché ici.

Groupes : G1 étape Documents · G2 documents produits · G3 liste, démarrage, performance · G4 relevé de visite et Montrer au client · G5 gestes et téléphone · G6 contrôle permanent des maquettes.

## G1 — étape Documents (relecteur A, lot 62, 2026-12-20)

Pile locale http://localhost:4173 (wt62, tête 71a50dca8a), Chromium headless shell **1243** lancé par `executablePath` (le 1254 attendu est absent : écart au « sans option » du brief), 1440 × 900, deviceScaleFactor 1, compte demo_admin.
Données : chaque passe pose son propre calepinage par l'API (`scripts/lib.cjs::poserBanc` : lead « L62A … », 12 modules, série météo synthétique, simulation forcée). Calepinages créés : 3, 4, 6 (Documents), 10/11 et leurs jumeaux p2 (devis), 18, 21, 24, 26, 28 et jumeaux (carte de chaleur). Devis créés (brouillons, jamais envoyés ni acceptés) : DEV-202612-0001 (id 32), DEV-202612-0002 (id 34).
Scripts : `scripts/g1-docs.cjs`, `scripts/planche-docs.cjs`, `scripts/grille.cjs`, `scripts/g1-devis.cjs`, `scripts/d726.cjs`, `scripts/g1-726.cjs`. Mesures : `data/g1-docs-p{1,2}.json`, `data/g1-p12-resume.txt`, `data/grille.json`, `maq/v2-Documents-fin.json`, `data/g1-devis-p{1,2}.json`, `data/g1-726-p1.json` (+ `-sansombre`), `data/g1-726-p2.json`.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1307 | c1 trois colonnes (v2, D-ACAL-233) : contrôles / aperçu / liste | PASS | PASS | captures/ACAL1307-c1-p{1,2}.png |
| ACAL1307 | c2 cinq cartes dans l'ordre plan_pose, schema, note_calcul, rapport_etude, dxf ; vignette SVG, titre, description, ⤓ | PASS | PASS | ACAL1307-c2-p{1,2}.png |
| ACAL1307 | c3 DXF aussi en mode guidé | PASS | PASS | ACAL1307-c3-p{1,2}.png |
| ACAL1307 | c4 « Documents du projet » 20 px | REMPLACÉE (24 px, D-ACAL-233) | REMPLACÉE | data/g1-docs-p*.json |
| ACAL1307 | c4b vignette ≈ 100 px | REMPLACÉE (v2 : 66 × 89 ; réel 66 × 89) | REMPLACÉE | idem |
| ACAL1307 | c5 « Empreinte » absente du guidé, présente en expert | PASS | PASS | ACAL1307-c5-p{1,2}.png |
| ACAL1307 | c6 rail « 1 à régler » sous Toit | PASS | PASS | ACAL1307-c6-p{1,2}.png |
| ACAL1307 | c7 bouton or « Générer le devis → » | PASS | PASS | ACAL1726-c3-p{1,2}.png |
| ACAL1307 | c8 « Faits à partir de la version enregistrée à HH:MM » = heure de la barre | PASS (15:12 = 15:12) | PASS (15:11 = 15:11) | ACAL1307-c1 |
| ACAL1307 | c9 FIDÈLE à la maquette | non jugé ici (juge neuf) | — | captures/ACAL1834-planche-v1-v2-reel.png |
| ACAL1726 | c1 colonne d'aperçu : 1re page réelle du document choisi, Aperçu + Télécharger dedans | PASS | PASS | ACAL1726-c1-p*, ACAL1834-c2-p* (schéma), ACAL1726-c1b-p* (DXF) |
| ACAL1726 | c2 pastille par carte « Prêt · PDF » / « Il manque … » | PASS | PASS | ACAL1726-c2-p*, ACAL1439-c1-p1 (« Simulation à relancer », « Il manque : … ») |
| ACAL1726 | c3 flèche → du bouton or | PASS | PASS | ACAL1726-c3-p* |
| ACAL1726 | c4 carte bleue au-dessus de la ligne de flottaison | PASS (bas 884 < 900) | PASS (884) | ACAL1726-c4-p* |
| ACAL1726 | c5 persistance : rouvrir ⇒ même mise en page | PASS (colonnes et cartes identiques après rechargement) | PASS | data/g1-p12-resume.txt (« reloc ») |
| ACAL1834 | écart 1 : colonnes 580 / 320 / 386 | **FAIL** (700 / 320 / 262) | **FAIL** (700 / 320 / 262) | ACAL1834-planche-v1-v2-reel.png, data/grille.json |
| ACAL1834 | écart 2 : cartes 386 × 146, rayon 16, pictogramme ⤓, carte ouverte à filet bleu nuit | **FAIL** (262 × 154–191, DXF sous la ligne de flottaison) ; ⤓ 44 × 44 et filet 2 px rgb(12,19,53) PASS | **FAIL** idem | ACAL1834-c2-p*, ACAL1307-c3-p* |
| ACAL1834 | écart 3 : titres 24 px Archivo | PASS | PASS | data/g1-docs-p*.json |
| ACAL1834 | écart 4 : anneau 40 × 40 à côté de la pastille | PASS | PASS | ACAL1834-c4-p* |
| ACAL1834 | écart 6 : carte bleu clair sous l'aperçu | PASS (824,778 320 × 106, r 16) | PASS | ACAL1726-c4-p* |
| ACAL1834 | aucune donnée fabriquée | PASS | PASS | ACAL1307-c1-p* |
| ACAL1834 | téléchargements ne modifient rien (modifie_le identique, aucun appel non-GET) | PASS | PASS | data/g1-docs-p*.json |
| ACAL1705 | c1 après 201 : carte « Devis DEV-… créé » visible, « Voir le devis » + « Revenir à la conception », boîtes ≥ 44 px | PASS (396 × 286 ; boutons 114 × 44, 148 × 44) | PASS (idem) | ACAL1705-c1-p*, c1z-p* |
| ACAL1705 | c2 après rechargement « Devis lié : DEV-… » est un lien | PASS (A, /ventes/devis/32) | PASS (/ventes/devis/34) | ACAL1705-c2-p*, c2z-p* |
| ACAL1705 | c2b cible `/ventes/devis?devis=<id>` | REMPLACÉE (D-ACAL-247 : `/ventes/devis/<id>`) | REMPLACÉE | — |
| ACAL1705 | c3 lien lu sur Calepinage.devis (serveur) | PASS (devis 32 = lien) | PASS (34) | data/g1-devis-p*.json |
| ACAL1705 | c4 le lien ouvre la fiche du devis, client = lead | PASS (DEV-202612-0001, 85 200,00 TTC) | PASS (DEV-202612-0002) | ACAL1705-c3-p* |
| ACAL1439 | c1 409 confirmation_taille : refus dit une fois, dans l'encadré, aucun toast | PASS (0 toast sur 5 s, 1 encadré) | PASS | ACAL1439-c1-p*, c1z-p* |
| ACAL1439 | c2 erreur réseau (sans réponse) garde son toast | PASS (1 toast « Connexion perdue… ») | PASS | ACAL1439-c2t-p*, ACAL1439-c2tz-p1.png |
| ACAL1439 | c3 409 module_substitue | NON JOUÉE (banc : aucun module substitué à produire) | — | — |
| ACAL726 | c1 carte éteinte → « Joindre » dépose une image genre ombrage (201) | PASS (2,1 s, 201) | PASS (1,9 s) | ACAL726-c1-p*, data/g1-726-p*.json |
| ACAL726 | c2 l'image porte les couleurs d'accès même carte éteinte | PASS (modules teintés, ≠ vue ordinaire bleu/orange des chaînes) | PASS | ACAL726-c2-image-deposee-p1.png vs ACAL726-c3-p1.png |
| ACAL726 | c2b teinte = `solarAccessColorRGB` (rouge → jaune → vert, ACAL1621) | **FAIL** (rampe bleu → or de l'atelier) | **FAIL** | ACAL726-c2-rapport-p{1,2}-4.png |
| ACAL726 | c3 la carte reste éteinte après | PASS (aria-pressed false → false) | PASS | ACAL726-c3-p* |
| ACAL726 | c4 carte déjà allumée reste allumée | PASS (true → true) | PASS | ACAL726-c4on-p*, c4apres-p* |
| ACAL726 | c5 rapport d'ombrage imprime l'image déposée et sa date | PASS (page 4, « Carte de chaleur déposée le 20/12/2026 ») | PASS | ACAL726-c2-rapport-p*-4.png |
| ACAL726 | c6 scène sans ombre : aucun dépôt, motif dit | PASS (0 POST, motif affiché) | PASS | ACAL726-c5-p*, ACAL726-c5scene-p2.png |
| ACAL726 | c6b texte exact « Aucune ombre saisie : rien à teinter — … » | REMPLACÉE (ACAL1621, 5050fa4f7a 26/11 et cea171ffeb 06/12) | REMPLACÉE | ACAL726-c5-p* |

### ACAL1307 — Documents sur deux colonnes (→ trois, v2)
Verdict : PASS ×2 sur toutes les clauses jouables, REMPLACÉE 3 (deux colonnes, 20 px, vignette ≈ 100 px), FIDÈLE laissé au juge neuf.
- Ouverture de l'étape (clic rail → bouton or visible et page stable) : 13,7 s (p1), 12,0 s (p2).
- Téléchargements (p1/p2) : plan de pose 54 Ko en 1,8/1,9 s ; schéma 15 Ko en 1,0/1,1 s ; note de calcul 31 Ko en 2,7/2,8 s ; rapport d'étude 1,78 Mo en 16,8/16,2 s ; DXF 61 362 o en 1,0/0,5 s. Tous commencent par `%PDF-` ou par l'en-tête DXF.
- Amendement proposé (daté 2026-12-20, source decisions.yml:7331 D-ACAL-233) : « Then trois colonnes comme `maquettes-v2/Documents.dc.html` : contrôles, aperçu 320 px, liste de cinq cartes 386 px ; titre 24 px ; vignettes 66 × 89 ».

### ACAL1726 — aperçu, pastilles, flèche, carte bleue
Verdict : PASS ×2 sur c1–c5. FIDÈLE laissé au juge neuf (planche ACAL1834).
- Aperçu : IMG data:image/png (1re page) dans la feuille, légende « Aperçu de la première page ». Choisir « Schéma » met la 1re page du schéma et `cal-docs-apercu-schema`. Choisir « DXF » donne « Modèle de page de ce document » et Télécharger seul (cohérent : un DXF n'a pas de page).

### ACAL1834 — écran Documents à la maquette v2 (écarts chiffrés)
Verdict : FAIL 2 (écarts 1 et 2), PASS sur les écarts 3, 4 et 6 et sur les gardes.
Planche : `captures/ACAL1834-planche-v1-v2-reel.png` (v1 | v2 | réel, 1440 × 900 chacune, réduite à 0,42). Pas de verdict FIDÈLE / PROCHE / ÉLOIGNÉ ici.

| mesure | v2 (maq/v2-Documents-fin.json) | réel (p1 = p2) | écart |
|---|---|---|---|
| colonne contrôles | 108,88 580 × 796, r 22 | 108,88 700 × 796 | +120 px |
| carte d'aperçu | 704,138 320 × 626, r 22 | 824,138 320 × 746 | +120 en x, +120 en hauteur |
| carte bleue | 704,778 320 × 106, r 16, rgb(238,242,253) | 824,778 320 × 106, bas 884 | x +120 |
| liste des cartes | x 1038, largeur 386 | x 1158, largeur 266 (cartes 262) | −124 px |
| cartes | 386 × 146 puis 386 × 142, y 138 / 292 / 442 / 592 / 742, toutes ≤ 884 | 262 × 174 / 162 / 154 / 191 / 191, y 140 / 322 / 492 / 654 / **853** (bas **1044**) | titres sur 2 lignes ; 5ᵉ carte (DXF) sous la ligne de flottaison, visible seulement en faisant défiler la liste (scrollHeight 908 > 746) |
| vignettes | SVG 66 × 89 | SVG 66 × 89 | 0 |
| titre « Documents du projet » | 24 px Archivo | 24 px Archivo | 0 (position décalée avec la colonne) |
| anneau | 40 × 40 | 40 × 40 | 0 |
| bouton or | flèche → | 188 × 52, « Générer le devis » + flèche SVG | 0 |
| aperçu : boutons | Aperçu + Télécharger bleu nuit | Aperçu + Télécharger bleu nuit (vus sur ACAL1726-c1-p*) | tailles non mesurées |

- **FAIL écarts 1 et 2 — valeur vue** : grille calculée de `.cdoc-ecran` = `700px 600px`. Valeur attendue : 580 px pour les contrôles, 386 px pour la liste. **Cause probable** : `frontend/src/styles/calepinage/56-coque-responsive.css:192`, `@media (min-width: 1301px) and (max-height: 960px) { .cdoc-ecran { grid-template-columns: minmax(0, 700px) minmax(0, 1fr); } }` (commits a7899c4ce8 et 7dd4034169 du 19/12, « Rejeu 20 … ACAL1725 »). Cette règle écrase `55-etape-documents.css:7` (`minmax(0, 580px)`) précisément à 1440 × 900. **Régression** : le commentaire `55-etape-documents.css:191` (R52) disait déjà que la 5ᵉ carte passait sous la ligne de flottaison, et c'est revenu.
- Correction chiffrée (pour le juge, sans rien corriger ici) : contrôles 700 → 580 px (−120) ; la liste passe de 262 à 386 px (+124), ce qui ramène les titres sur une ligne et les cinq cartes dans 884 px. `captures/ACAL1726-c5-p1.png` montre la liste qu'il faut faire défiler pour voir la carte DXF (la carte Plan de pose sort par le haut).

### ACAL1705 — carte « Devis … créé » et lien « Devis lié »
Verdict : PASS ×2, REMPLACÉE 1 (lien `?devis=` → fiche, D-ACAL-247, decisions.yml:7489).
- Temps du clic au 201 : 26,0 s (p1) et 25,6 s (p2). Le premier appel répond 409 `simulation_en_cours`, puis l'écran relance seul (« le devis sera généré … dès qu'elle est finie ») ; aucun toast pendant ce temps (p1 et p2). Simulation du banc : 15,1 s.
- Avertissements montrés dans la carte : « Pose affleurante : aucun kit de fixation tarifé… », « Le devis passe en « avec batterie »… », « Pan « Zone 1 » : la pente (22°) n'a jamais été confirmée… ».

### ACAL1439 — refus dit une fois
Verdict : PASS ×2 sur c1 et c2 ; c3 (module_substitue) NON JOUÉE.
- 409 `confirmation_taille` (lead sans facture) : encadré `cal-devis-confirmation-taille` 392,650 396 × 186 : « Aucune facture ni taille souhaitée sur le lead : le devis remplit le toit (8,52 kWc, 85 200,00 MAD TTC). Confirmez, ou renseignez la facture du lead. » avec « Confirmer et générer » et « Renseigner la facture du lead ». 0 toast sur 5 s de scrutation. Temps du clic à l'encadré : 20,7 s (p1) et 20,9 s (p2), dont l'attente de la simulation.
- Réseau coupé (route abandonnée `internetdisconnected`) : toast « Connexion perdue. Vos saisies sont conservées et repartiront dès le retour du réseau. » (668,731 356 × 73), plus l'encadré « Le serveur n'a pas confirmé la génération du devis… ».

### ACAL726 — « Joindre la carte de chaleur »
Verdict : PASS ×2 sur 6 clauses, **FAIL 1** (c2b teinte), REMPLACÉE 1 (texte du motif).
- Banc : le layout posé par l'API n'a pas de matrice `shading12x24`, et le rapport d'ombrage la refuse (409 « Aucune matrice d'ombrage 12 × 24 … »). Geste d'utilisateur pour la produire : en Expert, clic « ~22° » puis « Enregistrer le calepinage » ; la matrice est alors servie (12 lignes) ; puis simulation forcée par l'API (done en 15,2 s p1, 15,1 s p2). Dépôt de l'image : 201. Rapport d'ombrage : 158 270 o en 1,9 s (p1), 158 331 o en 1,4 s (p2).
- **FAIL c2b — valeur vue** : sur l'image déposée, les modules sont orange/or, avec la légende intégrée bleu → turquoise → or « à l'ombre (0 %) … plein soleil (100 %) ». **Valeur attendue** (ACAL726 : « la teinte vient de `solarAccessColorRGB` » ; ACAL1621 : « rampe rouge-jaune-vert ») : rouge → jaune → vert. **Conséquence visible par le client** : la page 4 du rapport d'ombrage porte DEUX échelles contraires, celle de l'image (bleu → or) et celle du rapport (rouge → jaune → vert, « Échelle fixe : la couleur se lit en valeur absolue »). Un module orange lu sur l'échelle du rapport vaut environ 25 % d'accès (fortement ombré), alors qu'il est en plein soleil sur l'échelle de l'image. **Cause probable** : le rendu hors écran teinte avec `couleurAccesActive` (`apps/web/src/scripts/roofPro11/shadingUi.ts:1198`), qui suit la palette active « atelier » (`apps/web/src/lib/shadingEngine.ts:884-886`, `RAMPE_ATELIER` :853, posée au démarrage par ACAL1340 / D-ACAL-78). Le rapport imprime `STOPS_LEGENDE` rouge → vert (`backend/django_core/apps/calepinage/services/rapport_ombrage.py:376`).
- Image déposée : PNG 1832 × 1185, 217 818 o, identique octet pour octet en p1 et p2 et entre « carte éteinte » et « carte allumée ». Le serveur rend le même attachement : déduplication.
- Scène sans ombre (horizon, obstacles, shadeObstructions et environment vidés, 0 POST) : « Aucune ombre ni aucun obstacle n'est saisi : la carte de chaleur n'a rien à teinter. Dans l'étape « Toit », ajoutez-en un avec sa hauteur, puis joignez la carte. (Elle reste aussi vide tant qu'aucun panneau n'est posé.) ». Le texte a été remplacé par ACAL1621 (PLAN:1597, commits 5050fa4f7a et cea171ffeb ; `frontend/src/features/calepinage/documents/deposerImage.js:83`). Premier essai en p1 avec l'arbre d'`environment` laissé : la scène a une ombre, le dépôt part, c'est normal (`captures/ACAL726-c5-p1-avecarbre.png`).
- Amendement proposé (2026-12-20) pour ACAL726 c2b : soit l'image déposée pour le rapport est teinte en palette « site » (rouge → vert, comme STOPS_LEGENDE), soit le rapport imprime la rampe de l'image. Une seule échelle par page (à trancher par décision : D-ACAL-78 garde rouge → vert au rapport).

## Constats nouveaux (prouvés)
- **L62A-G1-01 (S2)** : rapport d'ombrage, page 4. La carte de chaleur et la légende du rapport ont deux rampes contraires (bleu → or et rouge → vert), donc la lecture de l'ombrage est fausse pour le client. Gestes : Expert → Documents → « Joindre la carte de chaleur » → « Rapport d'ombrage » Télécharger. Preuve : `captures/ACAL726-c2-rapport-p1-4.png` et `-p2-4.png`. Cause : voir ACAL726 c2b.
- **L62A-G1-02 (S2, régression)** : à 1440 × 900, la 5ᵉ carte de la liste Documents (DXF) est sous la ligne de flottaison et les titres des cartes passent sur deux lignes. Cause : `56-coque-responsive.css:192` (voir ACAL1834).
- **L62A-G1-03 (S3)** : « Carte de chaleur jointe (2026-12-20T15:33:52.653337Z). » L'horodatage ISO brut, en UTC, est montré à l'utilisateur, juste au-dessus de la même date bien écrite (« 20/12/2026 15:33 »). Preuve : `captures/ACAL726-c1-p1.png`, `-p2.png`. Cause : `frontend/src/features/calepinage/documents/PanneauDocuments.jsx:490`.
- **L62A-G1-04 (S3)** : juste après le 201, le même devis est nommé quatre fois, avec trois libellés de lien différents : barre « Devis à jour · DEV-… », « Devis à jour · DEV-… Ouvrir le devis », « Resynchroniser le devis », « Devis lié : DEV-… », carte « Voir le devis ». La commerciale doit chercher lequel cliquer. Preuve : `captures/ACAL1705-c1-p1.png`.
- **L62A-G1-05 (S3)** : en Expert, panneau Documents à 1440 × 900, la grille « Aperçu | Contexte géographique | Contraintes » est trop étroite : « Casablanca · provenance : coordonnées GPS du lead » est cassé sur 6 lignes et les onglets du bloc Documents sont dispersés avec leurs « ? ». Preuve : `captures/d726-docs.png`. Hors des tâches du groupe.

## À vérifier (vu partiellement ou pas sur l'écran réel)
- Sur `ACAL1439-c2tz-p1.png`, le toast réseau recouvre la fin du texte de l'encadré d'erreur (« …mé la génération du devis. Rechargez la page… »). Le toast est voulu (clause c2) ; il faudrait vérifier qu'il ne masque pas le lien « Voir le détail ».
- `ACAL1439-c2-p1.png` : après le rechargement, un bandeau haut « Aucune facture d'électricité sur la fiche du lead… » apparaît. Ce n'est pas un toast et il ne vient pas du clic, mais il redit le refus dans un deuxième endroit. Reste à savoir s'il apparaît dès le rechargement.
- À l'ouverture de l'étape Documents d'un calepinage déjà simulé par l'API, la note de calcul et le rapport d'étude passent à « Simulation à relancer » et le premier « Générer » répond 409 `simulation_en_cours` (`ACAL1439-c1-p1.png`). C'est probablement l'atelier qui réenregistre un layout posé sans empreinte (banc) ; à confirmer sur un calepinage tracé à la main.

## Manques du banc
- Layout posé par l'API depuis l'exemple du contrat : `pmaxWc` 720 et `result.kwc` 14,4 contre un module « 710W ». Le plan de pose dit honnêtement « Module posé — orientation non enregistrée (figuré par son centre) ». La puissance annoncée 14,40 kWc ne vaut pas 8,64 kWc ; c'est un artefact du banc, pas un constat.
- Pas de matrice `shading12x24` tant que l'atelier n'a pas enregistré ; produite par le geste « Enregistrer le calepinage ».
- 409 `module_substitue` impossible à produire sur cette base (aucun produit substitué) : ACAL1439 c3 non jouée.
- PVGIS injoignable (403 du proxy vers re.jrc.ec.europa.eu, appels du serveur) : série météo synthétique. Les réglages météo de la société sont posés par mes scripts (mode_meteo pluriannuel, fenêtre 2020-2020) et seront remis en fin de mission.
- Console : seuls les 403 attendus de api.maptiler.com (clé factice), les 409 voulus et `ERR_INTERNET_DISCONNECTED` (coupure voulue).
## G4 — relevé de visite et « Montrer au client » (relecteur B, lot 62)

Pile : http://localhost:4173 (vite preview → Django :8000), compte demo_admin. Navigateur : Chromium headless (Playwright 1.65, `/opt/pw-browsers/chromium_headless_shell`), profil iPhone 13 à 390 × 844 dsf 1 (téléphone), 1440 × 900 souris (bureau).
**WebKit iPhone 13 : NON JOUÉE pour toutes les clauses** (WebKit non installable sur la pile, note du coordinateur) ; les verdicts téléphone ci-dessous sont ceux de Chromium iPhone 13 (indicatifs pour WebKit).
Capteurs (pente, boussole) : simulés comme `e2e/calepinage-horizon-telephone.spec.js` (`DeviceOrientationEvent.requestPermission → granted`, alpha 22,5 / beta 24).
Bancs (tous Casablanca, panneau Canadian Solar 710 W, `scripts/banc.mjs`) : relevé p1 = cal 15, p2 = cal 19 ; client 4 panneaux p1 = cal 17, p2 = cal 20 ; scène 30 panneaux p1 = cal 22, p2 = cal 23. Chaque passe = nouveau contexte navigateur + nouveau calepinage.
Scripts : `scripts/releve.mjs`, `scripts/client.mjs`, `scripts/atelier3d.mjs`, `scripts/maquette.mjs`, `scripts/banc.mjs` ; mesures JSON dans `run/`.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1313 | c0 Given : réseau coupé, relevé ouvert (joué : ouvert en ligne depuis l'atelier `cal-barre-releve` 44×44, puis `setOffline(true)`) | PASS (joué ainsi) | PASS (joué ainsi) | ACAL1313-c8-atelier-p1/p2, run/releve-p1/p2.json |
| ACAL1313 | c1 pastille « Hors ligne » dans l'en-tête | PASS (96×30, r15) | PASS | ACAL1313-c1-horsligne-p1/p2 |
| ACAL1313 | c2 « Photos N sur M » + barre à M traits (amendement 15/12/2026, D-ACAL-68) | PASS « 2 sur 3 », 3 traits dont 2 or | PASS idem | ACAL1313-c1-horsligne-p1/p2 |
| ACAL1313 | c3 vignettes prises (« en attente d'envoi ») + pointillé pour les manquantes | PASS | PASS | ACAL1313-c1-horsligne-p1/p2 |
| ACAL1313 | c4 Longueur / Largeur saisies (12,6 / 8,4) | PASS | PASS | idem |
| ACAL1313 | c5 « 24° · mesurée » après « Mesurer encore » | PASS (capteur simulé) | PASS | idem |
| ACAL1313 | c6 « Sud-sud-est » après « Boussole » | PASS (capteur simulé) | PASS | idem |
| ACAL1313 | c7 la note lit les vrais comptes (file + mesures locales) | PASS texte « 2 photos gardées… / 4 mesures gardées… » — mais hors de l'écran (B62-G4-F2) | PASS idem, note à y 808 sous le pied (758) | ACAL1313-c5-note-p2 (après défilement), ACAL1313-c1-horsligne-p1 (note invisible) |
| ACAL1313 | c8 chaque cible ≥ 44 px | PASS (seuls des `input[type=file]` 1×1 cachés dans des vignettes 114×64) | PASS | run/releve-p1/p2.json `cibles` |
| ACAL1313 | c9 retour du réseau : photos envoyées par la file existante | PASS (2 POST photos à +0,85 s / +0,94 s) | PASS | ACAL1313-c6-retour-reseau-p1/p2 |
| ACAL1313 | c10 rouvrir ⇒ mêmes valeurs | PASS (12,6 / 8,4 / 24° / Sud-sud-est / 2 photos) | PASS | ACAL1313-c6-rouvert-p1/p2 |
| ACAL1313 | c11 rien n'est écrit hors gestes (5 s sans geste) | PASS 0 écriture | PASS 0 écriture | run/releve-p1/p2.json `ecritures` (2 = les 2 photos) |
| ACAL1836 | c1 planche v2 ↔ réel 390×844, écarts mesurés des deux côtés | FAIT (liste ci-dessous, sans verdict de fidélité) | FAIT | run/maq-v2/Telephone-v2.png + .json, ACAL1836-c0-enligne-p1/p2, ACAL1313-c1-horsligne-p1/p2 |
| ACAL1836 | c2 donnée non servie ⇒ absente ou « à renseigner », jamais fabriquée | PASS (cotes reprises du dessin + « ? » qui le dit ; pas de 6 vignettes inventées : 3 catégories servies) | PASS | ACAL1836-c0-enligne-p1/p2 |
| ACAL1836 | c3 rien n'est écrit au document | PASS | PASS | run/releve-p*.json |
| ACAL1314 | c1a la 3D occupe l'écran (canvas 390×392 sous la pastille, feuille en bas) | PASS — maison petite, voir B62-G4-F1 | PASS — idem | ACAL1314-pret-p1/p2 |
| ACAL1314 | c1b tourne au doigt (un doigt, CDP touch, 168 px) | PASS (vue tournée ≈ 20°) | PASS | ACAL1837-pret/tourne-p2 (agrandi : run/rot-1837-p2-zoom.png), ACAL1314-tourne-p1/p2 |
| ACAL1314 | c2 le curseur et Hiver/Été pilotent le soleil | PASS (5 h…19 h ; Hiver « 21 décembre », 8–16 h ; rendu change) | PASS | ACAL1314-soleil-min/max-p*, -saison-hiver/ete-p* |
| ACAL1314 | c3 les tuiles lisent les valeurs ENREGISTRÉES | REMPLACÉE (D-ACAL-88, 23/11/2026 : « estimation de la pose ») | REMPLACÉE | « 4 465 kWh par an · Estimation de la pose », « 4 panneaux » |
| ACAL1314 | c3b une valeur absente est omise (% de facture non servi) | PASS | PASS | ACAL1314-pret-p1/p2 |
| ACAL1314 | c4 « Retour au relevé » ramène au relevé | PASS → /calepinage/17/releve | PASS → /calepinage/20/releve | run/ACAL1314-p1/p2.json |
| ACAL1314 | c5 « Envoyer le lien » : devis absent ⇒ bouton non proposé | REMPLACÉE (D-ACAL-69, 22/11/2026 : « bouton désactivé avec son motif sinon ») — vu : désactivé + « Aucun devis n'est lié à ce calepinage : le lien de la page client se crée avec le devis. » ; non cliqué (interdit) | REMPLACÉE idem | ACAL1314-pret-p1/p2 |
| ACAL1314 | c6 rien n'est écrit, aucun lien créé | PASS 0 écriture, 0 popup | PASS | run/ACAL1314-p*.json |
| ACAL1837 | c1 planche v2 ↔ réel 390×844, écarts mesurés | FAIT (liste ci-dessous) | FAIT | run/maq-v2/TelephoneClient-v2.png + .json, ACAL1837-pret-p1/p2 |
| ACAL1837 | c2 donnée non servie absente, jamais fabriquée (% facture omis) | PASS | PASS | ACAL1837-pret-p1/p2 |
| ACAL1837 | c3 rien n'est écrit ; aucun prix | PASS | PASS | run/ACAL1837-p*.json |
| ACAL1838 | c1 planche v2 ↔ réel 1440×900 souris, écarts mesurés | FAIT (liste ci-dessous) | FAIT | run/maq-v2/Presentation-v2.png + .json, ACAL1838-pret-p1/p2 |
| ACAL1838 | c2 donnée non servie absente (% facture omis) | PASS | PASS | ACAL1838-pret-p1/p2 |
| ACAL1838 | c3 rien n'est écrit ; aucun prix ; glisser à la souris tourne | PASS (vue tournée, captures différentes) | PASS | ACAL1838-tourne-p1/p2 |
| ACAL1839 | c1 murs clairs (tél. puis 1440×900) | PASS | PASS | ACAL1839-tel-pret-p1/p2, ACAL1839-bureau-pret-p1/p2 |
| ACAL1839 | c2 toit coloré selon le type servi (`roofType: pitched` ⇒ tuile) | PASS (tuile) | PASS | idem |
| ACAL1839 | c3 panneaux bleu nuit à cellules visibles, cadre clair | PASS | PASS | idem |
| ACAL1839 | c4 ciel dégradé | PASS (haut rgb 188,202,243 → rgb 230,228,223 à y 300) | PASS | idem |
| ACAL1839 | c5 l'atelier garde ses matériaux de travail | PASS (murs bleu-gris, toit gris, cotes, poignées) | PASS | ACAL1839-atelier-toit3d-p1/p2 |
| ACAL1839 | c6 teinte d'ensoleillement (ACAL1408) avec la légende allumée | PASS (panneaux teintés or, légende « accès solaire 93 % · plein soleil 100 % ») | PASS | ACAL1839-atelier-panneaux-p1/p2 |
| toutes | WebKit iPhone 13 | NON JOUÉE | NON JOUÉE | WebKit non installable |

## Verdicts par tâche
- ACAL1313 : toutes clauses PASS deux fois (Chromium) ; 1 constat B62-G4-F2 (note hors de l'écran) ; WebKit NON JOUÉE.
- ACAL1314 : PASS deux fois sauf 2 REMPLACÉES (c3 par D-ACAL-88, c5 par D-ACAL-69) ; 1 constat B62-G4-F1 ; WebKit NON JOUÉE.
- ACAL1836 / ACAL1837 / ACAL1838 : planches faites deux fois, écarts listés en chiffres, pas de verdict de fidélité (brief) ; clauses « jamais fabriqué » et « rien écrit » PASS deux fois.
- ACAL1839 : toutes clauses PASS deux fois ; WebKit NON JOUÉE.

## Constats prouvés
### B62-G4-F1 (moyen) — « Montrer au client » : la maison est petite au milieu d'un grand fond vide
Gestes : ouvrir `/calepinage/20/client` à 390×844 (ou via « Voir en 3D » du relevé), attendre la 3D ; ouvrir `/calepinage/17/client` à 1440×900.
Vu : téléphone, la maison tient dans ≈ 121 × 135 px d'un canvas de 390 × 392 (≈ 31 % de la largeur ; boîte de différence entre deux vues tournées : x 137–258, y 148–283) ; bureau, ≈ 362 × 394 px sur 1440 × 900 (≈ 25 % de la largeur, zone libre à gauche de la carte 0–1040 px). Même chose avec 30 panneaux (ACAL1839-tel/bureau-pret).
Attendu : maquettes v2 — la maison remplit la scène (TelephoneClient : maison sur presque toute la largeur ; Presentation : maison ≈ 690 × 480 px), et le code dit lui-même viser cela (`frontend/src/features/calepinage/client/HabillageClient.jsx:45-51`, « la maison remplit la scène comme sur la maquette », part 0,8 téléphone / 0,62 bureau). Le client voit une petite boîte ; c'est l'écran qu'on lui montre.
Cause probable (non vérifiée dans le code) : le cadrage `cadrageClient` (`HabillageClient.jsx:49-51`, `zoomMax: 22`) plafonne le zoom pour un toit de 12,4 × 8,6 m.
Preuves : captures/ACAL1837-pret-p1/p2, ACAL1838-pret-p1/p2, ACAL1839-tel-pret-p1/p2, ACAL1839-bureau-pret-p1/p2 ; run/maq-v2/Presentation-v2.png, TelephoneClient-v2.png.

### B62-G4-F2 (mineur) — relevé hors ligne : la note « … gardées sur ce téléphone » est sous le pied, invisible sans défiler
Gestes : ouvrir le relevé à 390×844, couper le réseau, déposer 2 photos, « Mesurer encore », « Boussole ».
Vu (p1 et p2) : premier écran = Photos, Mesures, Pente, Boussole, Précision, « Notes de terrain » ; la note `releve-note-hors-ligne` (358×99) commence à y 808, sous le haut du pied (y 758) : il faut faire défiler la feuille pour lire « 2 photos gardées sur ce téléphone. Elles partiront dès le retour du réseau. 4 mesures gardées… ».
Attendu : maquette v2 Telephone, note à y 694, visible au-dessus du pied sans défiler ; c'est l'information qui rassure l'installateur hors ligne.
Preuves : captures/ACAL1313-c1-horsligne-p1.png, ACAL1313-c1-horsligne-p2.png (note absente de l'écran), ACAL1313-c5-note-p2.png (après défilement) ; run/releve-p2.json `etapes.noteVisible` (y 617 une fois la feuille défilée).

## Écarts des planches (chiffres, maquette v2 → réel ; aucun verdict de fidélité)
### ACAL1836 — Telephone (390×844)
- En-tête : 366×58 r18, fond blanc 0,88 / ombre 0 10 30 0,18 → 366×58 r18, 0,86 / 0 10 … 0,16. Titre 16/600, sous-titre 12 : identiques ; sous-titre tronqué « … — C… » hors ligne.
- Pastille « Hors ligne » : 101×30 @268 fond rgb(243,227,168) texte rgb(111,84,7) → 96×30 @273 fond rgb(251,246,230) texte rgb(91,74,18).
- Carte : svg 390×270 → plan neutre (clé MapTiler factice, pas de photo aérienne : banc). Cotes 59×26 / 52×26 r13 → identiques (fond 0,92 → 0,90).
- Feuille : 390×614 @230 r26 fond rgb(245,244,240) → identique.
- Photos : « 4 sur 6 », 6 traits 57×5 → « N sur 3 », 3 traits (D-ACAL-68 : catégories servies). Vignettes 114×64 r12 : identiques (3 au lieu de 6, pointillé pour les manquantes).
- Champs 175×50 r12 valeur 20/600 → identiques. Carte pente 358×131 r14 → 358×119 en ligne, 358×195 hors ligne après « Boussole » (ajout du champ « Précision de la boussole (±) » absent de la maquette).
- « mesurée » 13/600 rgb(30,122,87) + icône → identique. « Mesurer encore » 134×44 r11 → 130×44 ; « Boussole » 113×44 → 107×44.
- En ligne : « ? » des cotes reprises seul à droite (explication repliée) — ajout, la maquette n'en a pas.
- Note : 358×81 @694 fond rgb(238,242,253) 13 px → 358×99 @808 (sous le pied, voir F2).
- Pied 390×86 @758 : « Voir en 3D » 111×56 → 108×54 r15 ; « Terminer le relevé » 239×54 r15 16/700 or, ombre 0 8 20 0,38 → 242×54 identique.
### ACAL1837 — TelephoneClient (390×844)
- Pastille projet 190×53 r16 → 307–313×54 r16 (titre réel plus long) ; icône 34×34 r10 bleu nuit : identique.
- Aide « Glissez un doigt pour tourner autour » 252×32 @16,80 → 241×32 @16,80.
- Scène : svg 390×470, grande maison, halo de soleil, collines → canvas 390×392, petite maison (F1), pas de soleil visible ni de collines.
- Feuille 390×418 @426 → @366 (390×344 de contenu). Carte soleil 358×66 @442 → 358×75 @382 ; lecture 48×48 r14 ; Hiver 55×44, Été 44×44 : identiques ; curseur 166×6 → 165 (zone 44).
- Carte bleu nuit 358×177 @520 r22 → 358×181 @469 r22. Gros chiffre 46/700 : identique (« 11 480 » maquette → « 4 465 » / « 33 485 » réels du banc). Pastille « ● Estimation » 93×24 → « ● Estimation de la pose » 148×24 (D-ACAL-88). « 82 % de votre facture » : absent (non servi, PASS).
- Mention 12 px @709 « Estimation pour une année moyenne à Casablanca… » → @662 « Estimation de la pose : pertes par défaut. Les montants figurent dans le devis. »
- Pied @758 → boutons @722 + ligne de motif 390×48 @796 (« Aucun devis n'est lié… »). « Retour au relevé » 172×56 (entrée par le relevé) / « Retour à l'atelier » 167×54 (entrée directe). « Envoyer le lien » 178×54 or ombre 0,38 → 183–184×54 désactivé, sans ombre.
### ACAL1838 — Presentation (1440×900 souris)
- Pastille projet 220×66 @28 r18 → 357–360×66 r18 ; icône 40×40 r12 : identique.
- Aide 222×36 @600,34 → 212×36 @614,34 centrée.
- « Retour à l'atelier » 173×48 @1063 → 169×48 @1073 ; « Envoyer le lien » 166×48 @1246 ombre 0 10 26 0,42 → 160×48 @1252 désactivé sans ombre ; + carte de motif 372×54 @1040,88 (ajout).
- Carte héros 372×379 @1040,196 r24 bleu nuit 0,9 → 372×386 identique ; « 11 480 » 72/700 → « 4 465 » 72/700 ; « kWh par an » 18/500 ; pastille 95×26 → 150×26 « Estimation de la pose ». Bloc « 82 % de votre facture » absent (non servi).
- Barre soleil 1384×76 @28,796 r22 fond 0,88 → 0,90 ; lecture 50×50 r16 ; « 21 juin · 12 h » 17/600 ; repères 6 h…21 h → 5 h / 9 h / 12 h / 16 h / 19 h (lever → coucher, D-ACAL-280) ; Hiver 69×42 / Été.
- Scène : grande villa, arbres, collines, soleil → maison ≈ 362×394 sur fond uni (F1), ciel dégradé en haut seulement.

## À vérifier (vu, non prouvé comme défaut)
- Trait violet au pied de la maison dans la vue client (bureau x 572–617, y 597–622) : c'est la zone « Bande technique — INTERDITE » (#8b5cf6, `apps/web/src/scripts/roofPro11/zones.ts:1381`), placée HORS du contour du toit dans mon document de banc ; probablement artefact du banc. À rejouer avec une zone posée dans l'atelier.
- Ouvrir le relevé alors que le réseau est DÉJÀ coupé (Given littéral de ACAL1313) : un rechargement hors ligne donne la page d'erreur du navigateur (net::ERR_INTERNET_DISCONNECTED) sur la pile `vite preview` ; joué dans G5 (ACAL1810).

## Notes hors périmètre
- Atelier des calepinages 22/23 (30 panneaux enregistrés) : à l'ouverture, sans geste, l'en-tête dit « non enregistré : 25 panneaux » et « Modifications non enregistrées » ; aucune écriture. Peut venir de mon document de banc (panneaux posés sans tenir les retraits) ; la vue client, elle, lit l'enregistré (30).

## Manques du banc
- Pas de clé MapTiler (factice, tuiles 403) : carte neutre au lieu de la photo aérienne ; seules erreurs console vues = ces 403.
- PVGIS injoignable : simulation de banc sur série synthétique (« borne haute », résultat incomplet) ⇒ la vue client passe toujours par « Estimation de la pose » ; le chemin « simulation complète » n'a pas pu être joué.
- Aucun devis lié aux bancs : « Envoyer le lien » toujours désactivé ; son ouverture n'est pas jouable (et interdite).

## Temps mesurés (ms depuis le début du script)
- Relevé : atelier chargé 2 621 / 1 641 ; relevé prêt 0,9 s / 1,0 s après le tap ; retour du réseau → photos envoyées < 1 s.
- Client téléphone : 3D prête 2,9 s (1837 p1), 3,2 s (1837 p2), 3,9 s / 3,5 s (1314 via relevé), 3,4 s / 3,4 s (1839).
- Client bureau : 3D prête 3,2 s / 5,3 s (1838), 3,4 s / 3,1 s (1839).

## G5 — gestes et téléphone (relecteur B, lot 62)

Pile : http://localhost:4173 (vite preview → Django :8000), compte demo_admin. Chromium headless (Playwright 1.65, `/opt/pw-browsers/chromium_headless_shell`), profil iPhone 13 (pointeur grossier, tactile) forcé à dsf 1.
**WebKit iPhone 13 : NON JOUÉE pour toutes les clauses** (WebKit non installable sur la pile, note du coordinateur) ; les verdicts « téléphone » sont ceux de Chromium iPhone 13 (indicatifs pour WebKit). La clause d'ACAL521 « le premier cas affirme `browserName === 'webkit'` » est NON JOUÉE (test sauté ×2).
Chaque passe = nouveau contexte + nouveau calepinage (bancs : `scripts/lib.mjs::documentDuBanc`, Casablanca 33.5731 / -7.5898).
Scripts : `scripts/g5.mjs <passe>` (1807, 1809, 1906, 1810 → `run/g5-p1.json`, `run/g5-p2.json`), `scripts/g5-1272.mjs` (1272, deux passes → `run/g5-1272.json`), `scripts/lire-pente.mjs`, specs copiées dans `run/frontend/e2e/b62-*.spec.js` (captures en plus, aucune assertion changée).

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1272 | c1 390 × 664 : « Terminer le tracé » une ligne, entier dans la carte, ≥ 44 × 44 | PASS 139×44 (31,345), une ligne | PASS idem | ACAL1272-c1-trace-390x664-p1/p2, run/g5-1272.json |
| ACAL1272 | c1b 390 × 664 : « Annuler le dernier point » idem | PASS 181×44 (178,345) | PASS | idem |
| ACAL1272 | c2 820 × 1180 : les deux boutons une ligne, entiers, ≥ 44 | PASS 139×44 / 181×44 (y 541) | PASS | ACAL1272-c1-trace-820x1180-p1/p2 |
| ACAL1272 | c3 un tap dans le bas de la carte pose un coin (390 : y 490, bas carte 504 ; 820 : y 735) | PASS (canvas changé, coin posé) | PASS | ACAL1272-c2-coin-bas-*-p1/p2 |
| ACAL1272 | c4 aucune puce d'aide n'est sur la carte | **FAIL** : consigne #rp9-etat-vide SUR la carte aux deux tailles ; à 390 couverte par les deux boutons (B62-G5-F1) | **FAIL** idem | ACAL1272-c1-trace-390x664-p1/p2, ACAL1272-c1-trace-820x1180-p1/p2 |
| ACAL1272 | spec tactile (copie b62-tactile) | 5 passed | (même run, --repeat-each non utilisé ; rejouée 2×) | run/g5-1272.log, ACAL1272-spec-390/820-p1/p2 |
| ACAL1807 | c1 390 × 664 étape Toit : carte visible, toit entier | PASS 304 px | PASS 304 px | ACAL1807-c1-toit-664-p1/p2 |
| ACAL1807 | c2 390 × 664 étape Panneaux : carte visible ≥ 299 px, toit entier, rien au centre du toit | PASS 320 px | PASS 320 px | ACAL1807-c1-panneaux-664-p1/p2, run/g5-p*.json |
| ACAL1807 | c2b 390 × 844 | PASS 415 (Toit) / 431 (Panneaux) | PASS | ACAL1807-c1-*-844-p1/p2 |
| ACAL1807 | c3 tiroir réduit : poignée, « Étape n sur 5 · titre », bouton or | PASS data-deplie 0, h 96, poignée ≥ 44 de haut, « Étape 2 sur 5 / Les panneaux », bouton rgb(226,181,74) h 48 « Raccorder les panneaux » | PASS | idem |
| ACAL1807 | c4 bande de chiffres sur une ligne | PASS h 16 « 4 panneaux · 2,84 kWc · au prochain enregistrement » | PASS | idem |
| ACAL1807 | c5 la poignée bascule réduit ↔ pleine hauteur | PASS 0 → 1 (y 172, h 428) → 0 | PASS | ACAL1807-c4-deplie-664/844-p1/p2 |
| ACAL1807 | c6 `#cal-pan-module` 64 px de haut (D-ACAL-281, 18/12/2026) | PASS 358×64 | PASS | run/g5-p*.json |
| ACAL1807 | spec calepinage-atelier-telephone (copie b62) | 11 passed | idem (2 passes) | run/g5-tel.log, ACAL1807-spec-*-p1/p2 |
| ACAL1809 | c1 au doigt 390 × 844 : « Relevé » ≥ 44 × 44 dans le premier écran | PASS 44×44 en haut à droite | PASS | ACAL1809-c1-tel-p1/p2 |
| ACAL1809 | c2 un toucher depuis l'étape Panneaux ouvre /calepinage/id/releve | PASS (46 ms) | PASS (54 ms) | ACAL1809-c2-ouvert-tel-p1/p2 |
| ACAL1809 | c3 tablette 1180 × 820 tactile : « Relevé » ouvre le relevé | PASS 100×44 | PASS | ACAL1809-c1/c2-*-tablette-p1/p2 |
| ACAL1809 | c4 bureau 1440 × 900 souris : « Montrer au client » ouvre /client | PASS 167×44 | PASS | ACAL1809-c1/c2-*-bureau-p1/p2 |
| ACAL1809 | c5 compte de contrôles du premier écran ≤ base | PASS (spec ACAL478 : 34 = base 34) | PASS | run/g5-mesures.log |
| ACAL1809 | c6 les liens d'« Avancé » restent | PASS « Relevé de visite » + « Montrer au client » | PASS | ACAL1809-c4-avance-*-p1/p2 |
| ACAL1810 | c1 hors ligne, « Terminer » ⇒ « Relevé gardé sur ce téléphone : il partira au retour du réseau » en vue | PASS (y 661–760, pied à 760) | PASS | ACAL1810-c1-garde-p1/p2 |
| ACAL1810 | c2 retour réseau, 6 s sans geste ⇒ `GET releve/` le rend, « Relevé envoyé » | PASS (message ≈ 0,5 s ; GET 0 → 1 à 6 s ; azimut 160, précision 10, source boussole) | PASS | ACAL1810-c2-envoye-p1/p2, run/g5-p*.json |
| ACAL1810 | c3 un rechargement hors ligne garde le relevé en attente | NON JOUABLE sur ce banc (pas de service worker : ERR_INTERNET_DISCONNECTED) ; joué à la place : page fermée hors ligne, réseau rendu SANS page 6 s ⇒ GET 0 ; réouverture ⇒ envoi seul ≈ 1,1 s, écran restauré 22° / Sud-sud-est / 10 | idem | ACAL1810-c3-recharge-horsligne-p1/p2 (page d'erreur), ACAL1810-c4-reouvert-p1/p2 |
| ACAL1810 | c4 part une seule fois | PASS (1 POST, GET 1, encore 1 après rechargement) | PASS | run/g5-p*.json |
| ACAL1810 | spec ACAL1810 (pile) | passed | passed | ACAL1810-spec-*-p1/p2 |
| ACAL1906 | c1 atelier 390 × 844 : zone qui reçoit le doigt ≥ 44 px, piste 6 px | PASS 45 px (elementFromPoint y 585→629), boîte 116×44, piste 6 px (padding 19/19, content-box) | PASS | ACAL1906-c1-atelier-p1/p2 |
| ACAL1906 | c2 vue client `.cal-client-soleil` : idem | PASS 45 px, boîte 165×44, piste 6 px | PASS | ACAL1906-c2-client-p1/p2 |
| ACAL1906 | c2b un tap au bord haut de la zone agit | PASS (12 → 19) | PASS | run/g5-p*.json |
| ACAL521 | c1 `browserName === 'webkit'` | NON JOUÉE (sauté) | NON JOUÉE | run/g5-521.log |
| ACAL521 | c2 12 visées ⇒ profil relu par l'API : 12 points, source saisie, releve.mode telephone, precisionDeg 10 | PASS {n:12, source:"saisie", mode:"telephone", precisionDeg:10} | PASS idem | ACAL521-c2-profil-p1/p2, run/g5-521b.log |
| ACAL521 | c3 permission refusée ⇒ « saisissez l'azimut et la hauteur à la main », ajout manuel utilisable | PASS (point 45 ajouté) | PASS | ACAL521-c3-refus-p1/p2 |
| ACAL521 | c4 aucun défilement horizontal | PASS (débord 0) | PASS | run/g5-521b.log |

## Verdicts par tâche
- ACAL1272 : **FAIL 1** (c4, deux passes, deux tailles) — B62-G5-F1. Autres clauses PASS ×2.
- ACAL1807 : toutes clauses PASS ×2 (Chromium) ; WebKit NON JOUÉE.
- ACAL1809 : toutes clauses PASS ×2 (Chromium) ; WebKit NON JOUÉE.
- ACAL1810 : PASS ×2 sauf c3 « rechargement hors ligne » NON JOUABLE sur ce banc (pas de SW) — remplacée par fermeture/réouverture, PASS ×2.
- ACAL1906 : toutes clauses PASS ×2 (Chromium 390 × 844 ; pas WebKit).
- ACAL521 : PASS ×2 sous Chromium ; c1 (affirmation WebKit) NON JOUÉE.

## Constats prouvés
**B62-G5-F1 (moyen) — ACAL1272, consigne de tracé sur la carte, cachée par les boutons à 390.**
Gestes : lead localisé (33.5731 / -7.5898) + calepinage vierge, atelier `?mode=expert` à 390 × 664 tactile, deux coins posés au doigt. Vu : « Terminer le tracé » (31,345 139×44) et « Annuler le dernier point » (178,345 181×44) se posent SUR la consigne « 2 · Touchez la carte pour poser chaque coin, puis touchez le premier coin pour fermer » (#rp9-etat-vide, 98,289 195×96, 4 lignes) : recouvrements 2 880 + 4 600 px², la fin de la consigne (« touchez le premier coin pour fermer ») est cachée ; « Terminer » couvre aussi le bouton carré de la carte à gauche. À 820 × 1180 la consigne est sur la carte (276,401 352×56) sans recouvrement. Attendu (clause) : aucune puce d'aide sur la carte ; au minimum, boutons et consigne ne se couvrent pas. La palette du bas (« Coin 2 placé… ») est, elle, bien rangée sous la carte à 820.
Pièces en cause : `apps/web/src/scripts/roofPro11/etatVide.ts:86` (consigne `position:absolute; top:12px`, max-width 90 %) et `frontend/src/features/calepinage/atelier/BuilderCarte.jsx:118` (bandeau `absolute bottom-10 left-1/2 … w-max`). Preuves : captures/ACAL1272-c1-trace-390x664-p1/p2.png, ACAL1272-c2-coin-bas-390x664-p1/p2.png, ACAL1272-c1-trace-820x1180-p1/p2.png, run/g5-1272.json. Aussi dans G5-constats.txt.

## Amendements appliqués
- ACAL1807 c6 : D-ACAL-281 (18/12/2026, reste d'ACAL423) — `#cal-pan-module` 64 px, inscrit dans la clause même.
- ACAL1810 c3 : pas d'amendement ; clause non jouable sur ce banc (voir Manques du banc).

## À vérifier (vu, non prouvé comme défaut)
- Spec ACAL478 (`calepinage-mesures-ecran.spec.js:723`) : étape « electrique », `controles_panneau` 19 contre base 18 — hors clause 1809 (qui mesure le premier écran, 34 = 34) ; peut tenir au banc (base sans migrations).
- ACAL1810 : `pitchDeg` du layout = 21.999999999999996 après envoi ; le banc portait peut-être déjà 22, donc l'écriture de la pente mesurée n'est pas distinguée.
- ACAL1807 : la lecture du soleil flottante et le bouton « Soleil » couvrent le bas de la carte (≈ y 388→495 à 664) ; à 844 la carte des indicateurs couvre aussi le haut. Le toit reste découvert (cohérent avec le test « centre du toit » de la spec), mais « sans pièce qui la couvre » est lu au sens du toit.
- ACAL1272 : en mode guidé à l'arrivée, la consigne « 1 · Localisez le toit… » est aussi sur la carte à 390 (y 260–316) (ACAL1272-c0-guide-390x664-p1/p2).
- Captures ACAL521-c2-profil : le bandeau « Site non localisé » prend une grande part de l'écran (lead de spec sans GPS — banc).

## Manques du banc
- Build VITE_E2E sans service worker (`vite.config.js:112-133`) : aucun rechargement hors ligne possible (ACAL1810 c3).
- WebKit non installable : toutes les clauses WebKit NON JOUÉES.
- PVGIS injoignable (403 proxy, attendu) : « Calcul de la conception du lead en cours » ; pas de photo aérienne (clé MapTiler factice).
- Leads des specs sans GPS (« Site non localisé »).

## Commandes des specs (depuis `out-B/run/frontend`, liens vers le dépôt + config pointée sur la pile)
- `E2E_BASE_URL=http://localhost:4173 node node_modules/@playwright/test/cli.js test e2e/<spec> --project=chromium --workers=1 --reporter=line`
- ACAL521 : `E2E_MOTEUR_TELEPHONE=chromium E2E_BASE_URL=http://localhost:4173 node node_modules/@playwright/test/cli.js test e2e/calepinage-horizon-telephone.spec.js --project=chromium --workers=1 --repeat-each=2 --reporter=line` ⇒ 7 passed, 2 skipped (run/g5-521.log). Sans `E2E_MOTEUR_TELEPHONE`, la spec réclame WebKit (non installé). Copie à captures `e2e/b62-horizon.spec.js -g ACAL521` ⇒ 5 passed, 2 skipped (run/g5-521b.log).

## Temps mesurés
- `scripts/g5.mjs` : ≈ 2 min 40 s par passe (1807 + 1809 + 1906 + 1810).
- `scripts/g5-1272.mjs` : ≈ 1 min 05 s pour les deux passes.
- Specs : 1,1 à 1,6 min par lancement.
- Taps mesurés : Relevé → /releve 46 / 54 ms ; « Relevé envoyé » ≈ 0,5 s après retour réseau ; envoi à la réouverture ≈ 1,1 s.

## G6 — contrôle permanent des maquettes (relecteur B, lot 62)

Pile : http://localhost:4173, compte du projet `setup` de la spec (auth.setup.js). Chromium headless (`/opt/pw-browsers/chromium_headless_shell`). WebKit sans objet (spec 1440 × 900 / 1180 × 820 / 390 × 844 sous Chromium).
Commande (depuis `out-B/run/frontend`, liens vers le dépôt + config pointée sur la pile) :
`CAL_MAQUETTES_SORTIE=<out-B>/run/maq-pN E2E_BASE_URL=http://localhost:4173 node node_modules/@playwright/test/cli.js test e2e/calepinage-maquettes.spec.js --project=chromium --workers=1 --reporter=line`
Passe 1 → `run/maq-p1/` + `run/maq-p1.log` (banc : calepinage 2 « complet », relevé 12) ; passe 2 → `run/maq-p2/` + `run/g6-maq-p2.log` (banc neuf : calepinage 77, relevé 87).
Mutant (copie `run/frontend/e2e/b62-maquettes-mutant.spec.js` lisant `b62-mutant.libelles.json` : « Ventes », présent dans la maquette Liste et absent de l'écran réel, passé d'`acceptes_absents` à `attendus` ; aucun fichier du produit touché) : `-g Liste` → `run/g6-mutant.log`, `run/g6-mutant-p2.log`.

Réponse à la question du lot : **la spec existe (`frontend/e2e/calepinage-maquettes.spec.js`) et tourne sur la pile ; elle est ROUGE : 11 failed / 5 passed aux deux passes, mêmes listes de libellés manquants à l'identique.** Ce rouge est le contrôle qui fait son travail (il nomme les écarts maquette v2 → réel), pas une panne de la spec.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1315 | c0 la spec de comparaison existe et se lance contre la pile | PASS (16 tests, 12,4 min) | PASS (12,9 min) | run/maq-p1.log, run/g6-maq-p2.log |
| ACAL1315 | c1 rendre chaque maquette en `file://` à sa taille et l'écran réel à la même taille — REMPLACÉE (D-ACAL-233, 15/12/2026, amendement dans la tâche : 14 maquettes v2 de `maquettes-v2/`, `<Nom>-v2.png`, `-reel.png`, `-planche.png`) | PASS 14 × (v2, réel, planche) + 13 v1 + trio | PASS idem | ACAL1315-c2-Main-planche-p1/p2, -TelephoneClient-planche-p1/p2, -Liste-planche-p1/p2 |
| ACAL1315 | c2 `paires.json` (taille, écran, libellés trouvés / manquants) | PASS 14 paires | PASS 14 paires | run/maq-p1/paires.json, run/maq-p2/paires.json |
| ACAL1315 | c3 la spec échoue en nommant chaque libellé fixe manquant | PASS (11 écrans rouges, chacun avec sa liste, `calepinage-maquettes.spec.js:403`) | PASS (mêmes 11 listes) | run/maq-p1.log, run/g6-maq-p2.log, run/g6-p1-resume.txt |
| ACAL1315 | c4 elle passe quand tous les libellés fixes sont présents | PASS (Liste 7/7, Telephone 13/13 verts) | PASS | ACAL1315-c2-Liste-planche-p1/p2 |
| ACAL1315 | c5 un libellé retiré du produit fait échouer la spec (mutant) | PASS échec nommé « Ventes » | PASS idem | ACAL1315-c4-mutant-Liste, run/g6-mutant*.log |
| ACAL1315 | c6 état non atteignable écrit « NON ATTEINT » avec sa raison, sans échec | PASS (Resultats : « Du soleil au réseau » absent, réglages de la société de la pile) | PASS | run/maq-p*/Resultats.rapport.json |

Verdict ACAL1315 : toutes clauses PASS ×2 (c1 REMPLACÉE par D-ACAL-233, jouée dans sa forme amendée). Aucun FAIL d'ACAL1315.

## Écarts relevés par le contrôle (chiffres, aucune note de fidélité)
Libellés fixes manquants par écran (identiques p1/p2) : Main 15/46, ToitSombre 15/46, Panneaux 11/40, Electrique 15/41, Schema 16/50, Documents 15/47, ResultatsIncomplet 3/34, DemarrageRapide 5/24, Tablette 9/29, Presentation 7/13, TelephoneClient 7/13 ; Liste 0/7, Telephone 0/13 ; Resultats NON ATTEINT (27 non évalués). Liste complète et rattachement au code : `run/g6-p1-resume.txt`, `run/g6-classement.txt`.
Classement (lecture du texte réel + `git grep` du libellé dans `frontend/src` et `apps/web/src`, hors tests) :
- **Banc** (pile sans clé MapTiler, sans PVGIS, rendu 3D headless) : « Zoomer » / « Dézoomer » (5 écrans) et « Remettre le nord en haut » (Electrique) — carte indisponible, « clé MapTiler manquante » ; Presentation / TelephoneClient : « Votre toit produirait », « kWh par an », « Estimation », « de votre facture », « Les montants figurent dans le devis » (le réel dit « Production : calculée à la mise à jour de la conception. ») et « Glissez … pour tourner autour » (le réel montre « La vue 3D se prépare… ») ; Resultats NON ATTEINT.
- **Absents du code** (écart produit ↔ maquette v2, à juger par le relecteur des planches) : « Retour aux calepinages » (9 écrans ; le réel a un retour « Calepinages »), « Outils de dessin », « Tracer un pan », Documents 13/15 (« Télécharger le plan de pose », « … le schéma électrique », « … la note de calcul », « … le rapport d'étude », « … le plan DXF », « Calcul à jour », « Taille adaptée à la facture », « Ombres chiffrées », « Câbles et protections », « Production vérifiée avec PVGIS »…), Schema (« Chaîne 1 · entrée A », « Chaîne 2 · entrée B », « entrée B », « Terre : coffrets, onduleur et structure »), DemarrageRapide 4/5 noms de pertes, « Production · estimation », « dépasse la consommation », « Pente du toit à confirmer », « Panneaux pour l'onduleur », « Estimation pour une année moyenne à ».
- **Dans le code mais absents de l'écran** (cause non établie → à vérifier) : « Enregistré à », « Surface du toit », « Pans », « Besoin d'après la facture », tuiles de forme « Plat / 2 pans / 4 pans / En L / En T / Tracé libre » (sur la planche Main, la rubrique « Forme » du réel est vide — vue sur ACAL1315-c2-Main-planche-p1/p2), « Chaîne 1/2 », « Déplacer l'onduleur », « Tension par temps froid », « Parafoudre », « Sectionneur », « Disjoncteur ».

## À vérifier
- « Contrôle permanent » : sans `CAL_MAQUETTES_SORTIE` les 14 planches sont sautées (`frontend/e2e/calepinage-maquettes.spec.js:270`, garde-fou expliqué l.26-31, daté du 24/11/2026) et rien dans `.github/` ne pose cette variable (`grep -rn CAL_MAQUETTES_SORTIE` : 0 hors spec) : le nocturne `release-verify` ne compare donc pas. La tâche dit « spec lancée par e2e-full de release-verify.yml » ; aucun amendement trouvé pour ce mode « à la demande ».
- Rubrique « Forme » vide sur l'étape Toit (Main / ToitSombre) : effet de la carte indisponible (banc) ou défaut — non tranché.
- Documents (banc des maquettes) : « le document annonce 14,40 kWc, la fiche des modules donne 8,64 kWc » — incohérence du banc posé par `calepinage-maquettes.banc.js`, hors périmètre.

## Manques du banc
- Clé MapTiler factice (carte indisponible), PVGIS injoignable (403 proxy, attendu), base sans migrations ; réglages de la société de la pile ⇒ Resultats NON ATTEINT ; 3D « se prépare » en headless.

## Temps
Passe 1 : 12,4 min ; passe 2 : 12,9 min (775 s horloge) ; mutant : 30,7 s puis 19,3 s.

## G2 — documents produits (relecteur A, lot 62, 2026-12-20)

Même pile, même navigateur (Chromium headless shell 1243 par `executablePath`), 1440 × 900, demo_admin. Lecture des DXF par ezdxf 1.4.5 (venv62), des PDF par pdftotext / PyMuPDF.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1721 | c1 chaque module = bloc `MODULE_POSE` (D-ACAL-234) avec `PAN`, `N`, `CHAINE` | PASS (cal 36 : 12 INSERT, PAN « Zone 1 », N 15–18/22–29, CHAINE 1 ×6 et 2 ×6) | PASS (cal 47 : idem) | data/g2-1721-p{1,2}-chaine-1.dxf, `scripts/lire-dxf.py` |
| ACAL1721 | c1b nom du bloc `MODULE` | REMPLACÉE (D-ACAL-234, decisions.yml:7340 : `MODULE_POSE`) | REMPLACÉE | — |
| ACAL1721 | c2 sans chaîne affectée : `CHAINE` vide | NON JOUÉE (banc : voir plus bas) | NON JOUÉE | data/g2-1721-p*-sansChaine-1.dxf |
| ACAL1721 | c2b la carte dit « avec son pan et sa chaîne » si le DXF porte les chaînes, « avec son pan » sinon | **FAIL** (DXF : CHAINE 1/2 ; carte : « …chaque panneau numéroté, avec son pan. ») | **FAIL** idem | captures/ACAL1721-c1-p{1,2}.png |
| ACAL1721 | c3 le calque MODULES garde ses polylignes | PASS (12 LWPOLYLINE) | PASS (12) | lire-dxf |
| ACAL1721 | c4 export pur : relire ⇒ identique, rien n'est écrit | PASS (2 téléchargements : même géométrie et mêmes attributs ; seuls les GUID et l'horodatage d'en-tête d'ezdxf changent ; modifie_le inchangé) | PASS | data/g2-1721-p*.json |
| ACAL1721 | c5 carte DXF à 1440 × 900 | PASS (capturée, 262 × 174) | PASS | captures/ACAL1721-c{1,2}-p{1,2}.png |
| ACAL1713 | c1 bandeau replié sur ≤ 3 lignes, lu entier | PASS (cal 56 : 3 `<text>` y 740/753/766, fins à x 602/550/473 sur 1 122 ; « …compteur du réseau) : il dépend de la norme. » lu dans la vue agrandie) | PASS (cal 61 : idem) | captures/ACAL1713-c2-planche-p{1,2}.png, ACAL1713-c1-agrandi-p{1,2}.png |
| ACAL1713 | c2 nomenclature : panneaux, onduleur, coffrets, protections avec quantité | **FAIL** (4 lignes : Panneau 12 u, **Coffret DC sans quantité**, Onduleur 1 u, Barrette de terre 1 u ; **aucune protection** ; colonne Repère vide) | **FAIL** idem | data/g2-1713-p{1,2}.svg, mêmes captures |
| ACAL1713 | c3 « Client » = nom du lead | PASS (« L62A Schema p1 mxw0u4880 » = lead 101, planche SVG et PDF) | PASS (« L62A Schema p2 mxw0z1860 » = lead 106) | data/g2-1713-p{1,2}.json, pdftotext |
| ACAL1713 | c4 la planche reste dans sa feuille | PASS (49 textes, 0 hors de 1 122 × 794, 0 chevauchement, `getBBox`) | PASS (idem) | data/g2-1713b-p{1,2}.json |
| ACAL1713 | c5 rendu pur : relire / rouvrir ⇒ identique | PASS (2 GET : SVG identique, 7 145 o ; « Télécharger le SVG » de l'écran = SVG serveur à l'octet) | PASS | data/g2-1713-p{1,2}-ecran.svg |
| ACAL1713 | c6 l'écran Schéma ne rogne plus la planche | PASS (Expert : vignette 256 × 181 + « cliquez sur le schéma pour l'ouvrir » ; vue agrandie 1 408 × 814, planche entière) | PASS | captures/ACAL1713-c1-expert-p{1,2}.png, -agrandi- |
| ACAL1713 | c7 la planche PDF téléchargée porte bandeau et nomenclature | REMPLACÉE (ACAL1507, plan:1573 : le PDF reprend les blocs, la légende et le cartouche) | REMPLACÉE | data/g2-1713-p{1,2}-schema.pdf, captures/ACAL1713-c0-pdf-p1-1.png |
| ACAL1322 | c1 rapport rangé à jour : `POST pack-technique/` 201 en < 60 s | PASS (cal 69 : 201 en 14,2 s puis 16,0 s ; 19,1 s au rejeu) | PASS (cal 79 : 201 en 16,3 s puis 16,6 s) | data/g2-1322-p{1,2}.json, data/g2-remise-cal69.json |
| ACAL1322 | c2 « Composer le dossier technique » à l'écran : fichier reçu en < 2 min | PASS (16,0 s, « Dossier technique — L62A Pack A p1 … — Ouvrir dans la GED ») | PASS (16,0 s) | captures/ACAL1322-c2-p{1,2}.png |
| ACAL1322 | c3 mêmes pièces, avec ou sans rapport rangé | PASS (planche 1, note 3, toiture 1, pose 2, rapport 24, câblage 1 dans les deux cas ; 32 p. attendues) | PASS (idem) | idem |
| ACAL1322 | c4 sans rapport rangé : comportement d'avant (le rapport est rendu) | PASS (cal 68 : 201 en 41,1 s et 49,7 s) | PASS (cal 78 : 38,4 s et 34,7 s) | idem |
| ACAL1322 | c5 persistance : rangé en GED, recomposer / rouvrir ⇒ même document | PASS (cal 68 : document 1 deux fois ; cal 69 : document 2, écran, API et après rechargement) | PASS (documents 3 et 4) | idem |
| ACAL2025 | c1 `_produits_du_devis` et `cible_de_l_option_retenue` supprimés d'apps/calepinage | PASS (grep : 0 occurrence ; seul reste `ventes/horaire/productible_pose.py:46,233`, autre module) | PASS (même grep sur HEAD 9d3b5c23d9) | grep, section ACAL2025 |
| ACAL2025 | c2 la conception n'est lue dans le devis que par les lecteurs conservés (amendement 06/12, D-ACAL-235) | PASS (ecart_devis.py:59-69, devis_retenu.py:431/527/551/568, pret_a_envoyer.py:753) | PASS | grep ; deux lecteurs hors liste en « à vérifier » |
| ACAL2025 | c3 générer le devis ne change ni la cible ni le matériel de l'atelier | PASS cal 81 / DEV-202612-0003 (27,96 s) : cible panneaux 7, 4,97 kWc, 710 W, source factures, option avec — identique ; matériel identique | PASS cal 83 / DEV-202612-0004 (27,37 s) : idem | captures/ACAL2025-c3-avant-p1.png, -apres-p1.png, -avant-p2.png, -apres-p2.png ; data/g2-2025-p{1,2}.json |
| ACAL2025 | c4 suites calepinage vertes | NON JOUÉE (tests sur base, hors banc navigateur) | NON JOUÉE | — |
| ACAL1755 | c1 le dossier client (devis + rapport d'étude) n'imprime qu'un chiffre de production (D-ACAL-86 `un_seul_chiffre`) | **FAIL** (cal 88, DEV-202612-0005 brouillon : devis PDF « 13 394 kWh/an Production estimée », rapport « Production annuelle P50 7 093,9 kWh ») | **FAIL** (cal 90, DEV-202612-0006 : mêmes valeurs) | captures/ACAL1755-c1-devis-page1-p2.png, ACAL1755-c2-rapport-synthese-p2-03.png ; data/g2-1755-p{1,2}-devis.txt, -rapport.txt |
| ACAL1755 | c2 le rapport nomme le chiffre du devis (mention D-ACAL-96 / ACAL2092) | PASS (page 13 : « Production inscrite au devis DEV-202612-0005, encore en brouillon (kWh/an) 13 393,84 », « Écart simulation / devis −47,0 % », mention « Deux chiffres … le plus réaliste. ») | PASS (idem, DEV-202612-0006) | captures/ACAL1755-c2-rapport-production-p2-13.png |
| ACAL1755 | c3 le devis nomme l'autre chiffre et la raison de l'écart | **FAIL** (aucune mention de l'étude ni de la simulation dans le texte du devis PDF) | **FAIL** (idem) | data/g2-1755-p{1,2}-devis.txt (grep « étude|simulation » : 0) |
| ACAL1755 | c4 rendu pur : relire le rapport ⇒ identique | PASS (cal 88 : 2 GET, 1 133 lignes, 0 différence hors horodatage) | PASS (cal 90 : idem) | data/g2-relire-rapport-cal88.json, data/g2-1755-p2.json `rapport.relecture` |

### ACAL1721 — numéro, pan et chaîne par panneau dans le DXF
Verdict : PASS ×2 sur c1, c3, c4 et c5 ; **FAIL 1** (c2b) ; REMPLACÉE 1 ; c2 NON JOUÉE (banc).
- Données : chaque passe crée deux calepinages par l'API (« chaîne » avec l'entrée électrique, « sans chaîne » sans elle : cal 36 et 41 en p1, 47 et 50 en p2). Chacun est ensuite enregistré dans l'atelier par l'utilisateur (Expert → « ~22° » → « Enregistrer le calepinage »), sans quoi les modules n'ont pas d'emprise. Téléchargement `GET …/export.dxf` : 200, 72 195 o, 0,1–0,3 s.
- **FAIL c2b — valeur vue** : le DXF porte `CHAINE` = 1 ou 2 sur les 12 modules, mais la carte de l'étape Documents dit « Pour AutoCAD ou un autre logiciel de dessin : chaque panneau numéroté, avec son pan. » (texte « sans chaîne »). **Attendu** : la carte promet ce que porte le fichier. **Cause probable** : deux sources différentes. La carte teste la pièce `plan_cablage` disponible (`frontend/src/features/calepinage/documents/cartesGuide.js:45-46`) ; le DXF lit l'affectation PUBLIÉE (`backend/django_core/apps/calepinage/views/sorties.py:402-403` → `services/export_dxf.py:488 affectation_pour_dxf`). Sur un calepinage non simulé, le câblage est publié mais la pièce plan de câblage n'est pas prête. Le cas inverse se voit sur le banc G1 (cal 3 et 6, modules posés par l'API sans emprise) : carte « …avec son pan et sa chaîne. » (`captures/ACAL1726-c5-p1.png`) et un DXF sans aucune chaîne (12 TEXT « N1 Pan Sud »… au calque NUMEROS, `export_dxf.py:337-342`). Ce second cas est à classer banc, faute d'emprise.
- c2 non jouée : même sans entrée électrique, l'enregistrement de l'atelier publie les chaînes 1 et 2 du document d'exemple. Le banc n'a donc pas su produire un calepinage dessiné sans affectation publiée.
- Remarque : 12 modules numérotés 15–18 et 22–29. Le plan de pose du même calepinage (cal 36, `data/g2-pose-cal36.pdf`) imprime les mêmes numéros, donc les deux documents concordent ; la numérotation n'est pas 1–12 (à vérifier sur un calepinage dessiné à la main).

### ACAL1713 — bandeau, nomenclature et cartouche du schéma unifilaire sans norme
Verdict : PASS ×2 sur c1, c3, c4, c5 et c6 ; **FAIL 1** (c2) ; REMPLACÉE 1 (c7).
- Données : un banc par passe (cal 56 / lead 101 en p1, cal 61 / lead 106 en p2), poserBanc simulé et aucune norme électrique : `entree-electrique` n'a aucune clé `norme`, et `schema_electrique.cote_reseau.etat` = `a_calculer`. Planche lue par `GET …/schema-unifilaire/` (champ `svg`, 1 122 × 794), affichée dans une page Chromium puis mesurée avec `getBBox`. À l'écran : onglet Schéma en Expert (`?mode=expert&onglet=schema`), clic sur la vignette, puis « Télécharger le SVG ».
- **FAIL c2 — valeur vue** : la « Nomenclature des équipements » a 4 lignes : « Panneau Canadian Solar 710W 12 u », « Coffret DC » **sans quantité**, « Onduleur hybride Deye 10kW Monoph… 1 u », « Barrette de terre 1 u ». Elle ne liste **aucune protection** (fusible, parafoudre, sectionneur) et sa colonne Repère reste vide. **Attendu** : panneaux, onduleur, coffrets **et protections**, chacun avec sa quantité, sans calibre. **Cause probable** : sans norme, `backend/django_core/core/electrique/schema.py:563-567` ne garde que les équipements dessinés (`lignes_equipements`, :514-538). Le coffret DC y reçoit une quantité vide (`schema.py:532-533`, `(bloc.titre, "")`) alors que la planche en dessine un. Les protections ne viennent que de `resultat.protections` (:569), qui est vide tant qu'aucune norme n'est choisie.
- c7 REMPLACÉE : ACAL1507 (`docs/plans/PLAN_AUDIT_CALEPINAGE.md:1573`, commit 7af7cb3744 du 2026-11-26) fait du PDF le « schéma dessiné », avec ses blocs, sa légende et son cartouche. Le PDF téléchargé (`schema-unifilaire.pdf`, carte « Schéma électrique » de Documents et bouton « Télécharger (PDF) » de l'étape guidée) n'a donc ni bandeau ni nomenclature. Son en-tête porte bien « Client : L62A Schema p2 mxw0z1860 ».
- Temps : JSON du schéma 317 / 284 ms ; PDF 672 / 1 027 ms ; SVG téléchargé à l'écran < 1 s.

### Constats nouveaux (G2)
- **L62A-G2-01 (S3)** — Le PDF du schéma électrique dit trois fois « à calculer » (Réseau du distributeur, Compteur de production, Coffret côté réseau) sans dire pourquoi. Gestes : cal 61, étape guidée Schéma, « Télécharger (PDF) » (même route que `GET …/schema-unifilaire.pdf`), lecture par `pdftotext`. L'écran guidé donne pourtant la raison sous les blocs : « Le côté réseau n'est pas encore dimensionné : choisissez la norme électrique dans les réglages, puis lancez la simulation. » (`captures/ACAL1713-c1-guide-p1.png`). La planche SVG, elle, porte le bandeau. **Attendu** : le document imprimé garde la raison, comme l'écran. Celui qui reçoit le PDF ne sait pas si c'est un oubli ou une étape. Cause probable : `views/schema.py:200-230` (ACAL1507) rend les blocs sans `cote_reseau.motif`.
- **L62A-G2-02 (S3)** — La désignation de l'onduleur est coupée alors que la place existe. La nomenclature écrit « Onduleur hybride Deye 10kW Monoph… », alors que sa colonne Désignation va de x 812 à x 1 050 (238 px en corps 8, assez pour le nom entier de 36 caractères). Le cartouche écrit « Onduleur hybride Deye 10kW Mo… ». Le mot qui distingue mono et triphasé est justement celui qui saute. Gestes et preuves : `captures/ACAL1713-c2-planche-p{1,2}.png`, `data/g2-1713-p{1,2}.svg`.

### ACAL1322 — le dossier technique réutilise le rapport d'étude rangé
Verdict : PASS ×2 sur les 5 clauses.
- Données : chaque passe crée deux bancs simulés. Cas B, sans rapport remis : cal 68 en p1, 78 en p2. Cas A : cal 69 en p1, 79 en p2. Dans le cas A, l'utilisateur ouvre Expert → Documents, clique « Remettre » sur « Rapport d'étude », puis « Composer le dossier technique » (`cal-doc-bouton-pack_technique`). Le calepinage 9 du constat n'existe pas sur ce banc ; ses 21 pages sont ici 24, la même valeur avec ou sans réutilisation.
- Temps : sans rapport rangé, 41,1 / 49,7 s (p1) et 38,4 / 34,7 s (p2). Avec rapport rangé, 14,2 / 16,0 / 19,1 s (p1) et 16,3 / 16,6 s (p2), à l'écran 16,0 s dans les deux passes. Le rapport rangé économise donc environ 20 à 30 s, ce qui correspond à un rendu évité. Tous les temps restent sous 60 s.
- Deux signalements identiques dans les deux cas, propres au banc : pas de parcelle (plan de masse) et pas de matrice d'ombrage (rapport d'ombrage).

- **L62A-G2-03 (S2) — « Remettre » le rapport d'étude affiche « Le serveur est resté injoignable. » alors que la remise a bien été enregistrée.**
  - Gestes (p1, cal 69) : Expert → Documents → carte « Rapport d'étude » → « Remettre ».
  - Valeur vue : sous la carte, en rouge, « Le serveur est resté injoignable. » (`captures/ACAL1322-c0-remise-p1.png`). Aucune réponse `remettre-document` n'arrive à la page.
  - Rejeu : relancé une fois par l'API (`scripts/g2-remise.cjs`, `data/g2-remise-cal69.json`), il répond 200 `deja_remise: true` avec `produit_le` 15:58:40, c'est-à-dire l'heure du clic. La remise avait donc réussi. Chaque appel, même « déjà remise », prend 33,8 s et 31,3 s.
  - En p2, la même remise a pris 17,2 s, et l'écran a affiché « Document remis : v1 est enregistrée. »
  - Attendu : la remise aboutit à l'écran, ou l'écran dit qu'elle est encore en cours. Il ne doit jamais dire que le serveur est injoignable pour une remise faite. Sinon l'utilisateur recommence, ou croit le rapport non remis.
  - Cause probable : `frontend/src/api/calepinageApi.js:317`. `remettreDocument` part avec le délai par défaut de 20 s (`frontend/src/api/axios.js:40`, `REQUEST_TIMEOUT_MS = 20000`), et non avec `OPTIONS_TELECHARGEMENT` (120 s) comme le pack. Cela s'ajoute à un rendu complet du rapport à chaque remise, même quand l'empreinte est déjà remise (`views/remise_document.py:91`, `rendre_document`). Le message vient de `features/calepinage/documents/telechargement.js:63`.

### ACAL2025 — la conception ne vient plus du devis

Verdict : c1, c2, c3 PASS ×2 ; c4 NON JOUÉE.

- c1 (statique, rejoué deux fois sur HEAD 9d3b5c23d9) : `grep -rn "_produits_du_devis\|cible_de_l_option_retenue" backend/django_core/apps/calepinage` ne rend rien. Le seul `_produits_du_devis` restant est `apps/ventes/horaire/productible_pose.py:46,233` (module de vente, hors périmètre).
- c2 : les lectures du devis restantes sont celles conservées par l'amendement du 06/12 (D-ACAL-235) : `ecart_devis.py:59-69`, `devis_retenu.bloc_devis_retenu:431`, les lecteurs du devis reçu `_devis_recu_*` (:527/551/568, `bloc_production_devis`) et l'état « reçu » de `pret_a_envoyer.py:753`. Deux lecteurs ne sont pas dans la liste énumérée (voir « à vérifier »).
- c3 (en direct, deux passes, banc neuf à chaque passe) : poserBanc, lecture de `design-context` et `entree-electrique`, ouverture de l'atelier (capture « avant »), clic « Générer le devis » puis confirmation de la taille (aucun « Accepter », aucun envoi), nouveau contexte, réouverture de l'atelier (capture « après »), puis seconde lecture et diff.
  - p1 : cal 81, DEV-202612-0003, 27,96 s.
  - p2 : cal 83, DEV-202612-0004, 27,37 s.
  - La cible est identique avant et après (panneaux 7, kwc 4,97, panel_watt 710, source factures, option avec). Seuls changent la version (1→2) et l'horodatage de la « raison ».
  - Le matériel d'`entree-electrique` est identique, au libellé du pan près.
  - L'écran après montre « Devis à jour · DEV-202612-000x » et « Repris du devis DEV-202612-000x (option avec batterie) : Onduleur hybride Deye 10kW Monophasé · 1 onduleur · chaînes de 6 modules. » L'onduleur est inchangé.
  - Les changements de pose (8,64 → 8,52 kWc, « Pan Sud » → « Zone 1 », panneaux renumérotés 13–24) sont attribués à l'enregistrement automatique de l'atelier à l'ouverture, pas au devis : la capture « avant » montre encore 8,64 kWc, la capture « après » 8,52 kWc, et le même réétiquetage a été vu sans aucun devis en ACAL1713 et ACAL1721. Le diff ne sépare pas les deux causes (à vérifier). `zones[0].result.annualKwh` passe de 11 935 à 13 393,84.
- c4 : les suites `apps/calepinage/tests` demandent la base de tests ; non lancées ici.

### ACAL1755 — un seul chiffre de production dans le dossier client (D-ACAL-86)
Verdict : **FAIL 2** (c1, c3) ; PASS ×2 sur c2 et c4.
- Gestes (une passe = un banc neuf, `scripts/g2-1755.cjs`) :
  - poserBanc simulé, puis atelier guidé → Résultats (capture), puis Documents → « Générer le devis » → confirmation de taille (jamais « Accepter » ni aucun envoi).
  - Rechargement → Résultats (capture), puis fiche `/ventes/devis/<id>` (capture).
  - Rendu interne du PDF du devis (`POST generer-pdf` → `etat-pdf` « pret » → `GET telecharger-pdf`), puis `GET rapport-etude.pdf` deux fois ; lecture par pdftotext.
  - Données : p1 cal 88 / DEV-202612-0005 (devis 37) ; p2 cal 90 / DEV-202612-0006 (devis 38). Génération du devis 31,8 / 27,8 s ; PDF du devis 13,1 / 11,4 s ; rapport 18,0 / 17,6 s.
- **FAIL c1 — valeurs vues, identiques dans les deux passes** :
  - Le devis PDF (page 1) imprime « 13 394 kWh/an — Production estimée », « 99 % de votre consommation annuelle assurée par le solaire » et « facture réduite d'environ 95 % ».
  - Le rapport d'étude imprime, en Synthèse (page 3), « Production annuelle P50 7 093,9 kWh — borne haute — 7 pertes non renseignées », « Couverture des besoins 52,5 % » et « Autoconsommation 21,67 % ». En page 13, il imprime aussi « Production inscrite au devis … 13 393,84 ».
  - Le client lit donc deux productions (13 394 contre 7 094, +89 %) et deux couvertures (99 % contre 52,5 %). Le chiffre du devis dépasse même ce que l'écran Résultats appelle un plafond : « 7 094 kWh · au plus … C'est un plafond … Le chiffre réel sera plus bas. »
  - Attendu (D-ACAL-86, decisions.yml:5599-5613) : « Un seul moteur calcule chaque valeur : un seul chiffre partout, le plus réaliste. »
  - Cause probable : la simulation est incomplète (7 pertes non renseignées), donc `selectors_devis.py:88-91` la marque `perime` avec le motif « résultat incomplet ». Le devis retombe alors sur le standard de la ville (`design-context.chiffrage.production_annuelle_kwh.source` = `standard_ville`, valeur 13 393,84). Pendant ce temps, le rapport imprime la simulation.
  - L'outil le sait : `GET pret-a-envoyer/` rend `un_seul_chiffre` « à régler », « Le devis retombera sur le standard de la ville », cause « résultat incomplet : 7 pertes non renseignées » (`data/g2-pret-cal88.json`). Rien n'empêche pourtant de produire le PDF du devis.
  - Hors périmètre déclaré de la tâche (« le PDF `/proposal` et le moteur de devis sont HORS PÉRIMÈTRE du L5 ») : c'est bien le résultat que la décision vise qui n'est pas tenu.
- **FAIL c3** : le texte du devis PDF ne contient ni « étude » ni « simulation ». Le devis ne nomme pas l'autre chiffre.
- c2 : le rapport nomme bien le chiffre du devis et l'écart en page 13, mais pas la raison de méthode (standard de la ville contre simulation heure par heure). Le texte vient de `ecart_devis.py:21-23` (`MENTION_ECART_DEVIS_BROUILLON`). La Synthèse (page 3), première page de chiffres, ne cite que 7 093,9.
- Réserve du banc : la série météo est synthétique (832,6 kWh/kWc, bas pour Casablanca), donc l'ampleur de l'écart est exagérée. L'existence de deux chiffres issus de deux moteurs ne dépend pas de la série.
- Le cas « pertes renseignées ⇒ le devis porte la production de la pose ⇒ un seul chiffre » n'est pas joué : il demande de modifier les réglages de la société et la fiche du module (partagés) ; il relève d'ACAL2035 (plan:1971) (à vérifier).

### Constats nouveaux (G2, suite)
- **L62A-G2-04 (S2) — un devis brouillon prêt à partir et son rapport d'étude impriment deux productions et deux couvertures pour la même pose.**
  - Ce constat reprend le FAIL c1 d'ACAL1755 (gestes, valeurs et captures ci-dessus) ; il n'est pas restreint au périmètre du L5.
  - Côté client : 13 394 kWh/an et 99 % sur le devis, contre 7 093,9 kWh et 52,5 % dans le rapport.
  - Côté écran, l'étape Résultats affiche « Production de la conception : 13 394 kWh par an » au-dessus de « 7 094 kWh · au plus » (`captures/ACAL1755-c1-resultats-apres-p1.png`). Elle appelle « de la conception » un chiffre qui vient du standard de la ville.
- **L62A-G2-05 (S3) — le nombre de pertes manquantes change selon l'endroit, pour un même résultat.**
  - Gestes : cal 88 puis cal 90, étape Résultats.
  - Valeurs vues : la carte dit « C'est un plafond : 19 pertes ne sont pas encore comptées » et l'en-tête de la liste « Pour un résultat complet » dit « 8 à renseigner » (`captures/ACAL1755-c1-resultats-apres-p1.png`). Le rapport remis au client dit « borne haute — 7 pertes non renseignées », et « Prêt à envoyer ? » dit « Renseigner les 7 pertes manquantes ».
  - 19, 8 et 7 : l'utilisateur ne sait pas combien il lui reste à faire.
  - Cause probable : `production/ResultatIncomplet.jsx:47-49` compte `compte.pertes` (étapes de la cascade non comptées), alors que `selectors_devis.py:90` compte `socle_manquant`.

## Manques du banc
- Base `erp_sync` sans migrations, PVGIS injoignable : météo par série synthétique (poserBanc). Les productions simulées sont donc basses (≈ 830 kWh/kWc).
- poserBanc pose le document d'exemple à 720 Wc : l'en-tête montre 8,64 kWc jusqu'au premier enregistrement de l'atelier (module 710 W, 8,52 kWc). Ce même enregistrement réétiquette « Pan Sud » en « Zone 1 » et renumérote les panneaux (13–24, 15–29).
- Pas de parcelle (plan de masse) ni de matrice d'ombrage (rapport d'ombrage) : deux signalements constants dans le dossier technique.
- ACAL1721 c2 non jouée : le banc ne sait pas produire un calepinage dessiné sans chaînes publiées.
- Aucun calepinage 9, 1945 ni 2040 de la production sur ce banc ; leurs cas sont rejoués sur des bancs neufs.

## À vérifier
- ACAL2025 c2 : deux lecteurs du devis hors de la liste énumérée — `documents/presentation_compacte.py:234-237` (la taille du devis voyage avec sa production imprimée) et `selectors.py:1378-1385` `_module_du_devis` (← `entree_electrique_du_devis`, :1416/1449). Ils lisent le devis pour décrire le devis, ce qui semble conforme à D-ACAL-235 ; à confirmer par l'auteur de l'amendement.
- ACAL2025 : `candidats.batterie_du_devis` (Batterie Dyness 5 kWh × 2) apparaît dans `entree-electrique` après le devis : c'est une proposition ou une source ?
- ACAL2025 : le diff de pose (8,64 → 8,52 kWc, `annualKwh` 11 935 → 13 393,84) mêle l'enregistrement de l'atelier et le devis ; il est attribué à l'atelier par analogie avec ACAL1713/1721.
- ACAL2025 c4 et ACAL1713 : les suites de tests du calepinage n'ont pas été lancées (base de tests).
- ACAL1755 : le cas « productions égales ⇒ un seul chiffre » (ACAL2035) et le comportement après envoi réel (D-ACAL-96 « Réviser le devis ») ne sont pas joués ; aucun envoi n'est permis ici.
- Numérotation 13–24 / 15–29 pour 12 panneaux sur un calepinage dessiné à la main.

## G3 — liste, démarrage rapide, performance, mémoire (relecteur A, lot 62, 2026-12-20)

Même pile, même navigateur (Chromium headless shell 1243 par `executablePath`, l'exécutable 1254 attendu est absent), 1440 × 900, deviceScaleFactor 1, demo_admin. D'autres relecteurs créent des calepinages sur la même pile : les comptes bougent entre les passes (90 → 93).

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1310 | c1 en-tête : titre « Calepinages », compteur « N projets », recherche, bouton or « + Nouveau calepinage » | PASS (h1 34 px, « 90 projets », recherche, bouton or) | PASS (« 93 projets ») | captures/ACAL1310-c1-liste-p{1,2}.png, data/g3-liste-p{1,2}.json |
| ACAL1310 | c2 pastilles d'état avec leurs comptes + « Mes calepinages » | PASS (Tous 90, Brouillon 90, Validé 0, Périmé 0, Refusé 0 = `compteurs_statut` ; « Mes calepinages » ⇒ `?responsable=1`, 47 projets) | PASS (idem à 93) | mêmes captures, JSON |
| ACAL1310 | c3 grille de 3 colonnes à 1440 | PASS (x 288 / 663 / 1037, largeur 355 px) | PASS | JSON `ecran.colonnes` |
| ACAL1310 | c4 carte : vignette, nom, ville, kWc, « 12 panneaux · 7 094 kWh/an », pied « Modifié … » + initiales du responsable | PASS sur le contenu ; **mise en page fautive, voir L62A-G3-01** | PASS sur le contenu ; **37 cartes sur 50 portant « N points à régler » renvoient les initiales seules sur une ligne, à gauche** | captures/ACAL1310-c4-pieds-p2.png, c1-liste-p{1,2}.png, JSON `pieds` |
| ACAL1310 | c5 valeurs nulles masquées (pas de « — kWc », pas de « 0 kWh ») | PASS (carte K2 sans production : « 12 panneaux » seul) | PASS | JSON `ecran.cartes` |
| ACAL1310 | c6 « Filtres » replié ; déplié ⇒ Statut, Modifié depuis le, Lead, Client, Responsable, Tri + étiquettes ; pastille ⇒ URL ⇒ rechargement garde le filtre | PASS (7 contrôles ; Brouillon ⇒ `?statut=brouillon`, actif après rechargement) | PASS | captures/ACAL1310-c6-filtres-p{1,2}.png, c6-pastille-p{1,2}.png |
| ACAL1310 | c7 fidèle à la maquette `maquettes-v2/Liste.dc.html` | **FAIL** (PROCHE : initiales en bas à gauche sur leur propre ligne au lieu d'en bas à droite ; ligne supplémentaire du nom « propre » sous le nom, en partie due au banc) | **FAIL** idem | captures/ACAL1310-c7-maquette.png vs c1-liste-p{1,2}.png |
| ACAL1343 | c1 l'API liste répond en < 5 s | PASS sur le banc (page_size=300, 90 lignes : 761 / 754 / 855 ms) | PASS sur le banc (93 lignes : 724 / 674 / 695 ms) | JSON `temps` |
| ACAL1343 | c2 même contenu qu'avant | PASS (les 50 id de la page par défaut = les 50 premiers de page_size=300) | PASS | JSON `pageDefaut` |
| ACAL1343 | c3 l'écran affiche ses cartes en < 8 s | PASS (premières cartes 1 844 ms ; réseau au repos 4,2 s) | PASS (1 936 ms ; 4,8 s) | JSON `temps`, `requetes` |
| ACAL1343 | c4 bas de liste : toutes les fiches atteignables | PASS (« 50 calepinage(s) affiché(s) sur 93 », Précédent / Suivant ; le front ne demande plus `page_size=300`, il pagine par 50) | PASS | captures/ACAL1343-c2-bas-p2.png |
| ACAL1343 | c5 profil de requêtes : nombre fixe, jamais une par ligne | PASS (`CaptureQueriesContext`, base erp_sync en lecture : page_size 1 ⇒ 4 requêtes, 10 ⇒ 4, 50 ⇒ 6, 300 (103 lignes) ⇒ 6, deuxième lecture ⇒ 6) | PASS (même script, deux lectures à 300 : 6 et 6) | scripts/acal1343_requetes.py, data/acal1343-requetes.json |
| ACAL1311 | c1 page propre `/calepinage/reglages/demarrage-rapide`, fil d'Ariane, lien depuis Réglages | PASS (lien « Démarrage rapide » de /calepinage/reglages ⇒ la page ; fil « Réglages / Calepinage / Démarrage rapide » ; tableau lu en 596 ms) | PASS (681 ms) | captures/ACAL1311-c1-page-p{1,2}.png, data/g3-1311-p{1,2}.json |
| ACAL1311 | c2 tableau « Remplir · Réglage · Valeur proposée · Source · État » | PASS (en-tête lu : les 5 colonnes) | PASS | idem |
| ACAL1311 | c3 cases cochées pour les vides, décochées et grisées pour les déjà saisis | PASS (14 cochées ; mismatch_fabricant_pct 1,7 % et ohmique_ac 0,8 % saisis par l'API : décochées, désactivées, bord gris soutenu, « Déjà renseigné par vous (1,7 %) — conservé ») ; voir L62A-G3-02 | PASS (salissure 2,5 % et indisponibilité 1,2 % : idem) | captures/ACAL1311-c3-case-saisie-p2.png, c3-case-active-decochee-p2.png |
| ACAL1311 | c4 noms en clair, aucune clé ni JSON brut | PASS dans le tableau (16 noms français, 0 clé, 0 accolade) ; **FAIL** dans la liste dépliable « 60 réglages sans valeur publiée » : `indisponibilite_forfait_pct` lu à l'écran (L62A-G3-04) | **FAIL** idem | captures/ACAL1311-c4-cle-brute-p{1,2}.png, data/g3-1311-details.json |
| ACAL1311 | c5 source courte cliquable (« PVsyst · ouvrir ») | PASS (PVsyst / PVGIS / PV*SOL / « Valeur supposée » + lien « ouvrir » vers la page, nouvel onglet ; citation entière en infobulle) | PASS | c1-page |
| ACAL1311 | c6 « Saisir » sur la ligne sans valeur publiée | PASS (« 60 autres réglages — Aucune valeur publiée — à saisir par vous — À saisir — Saisir ») ; destination : L62A-G3-03 | PASS | captures/ACAL1311-c4-bas-p2.png |
| ACAL1311 | c7 pied « Tout saisir à la main » + « Remplir les N réglages vides » (N lu) | PASS (« Remplir les 14 réglages vides » ; décocher une case ⇒ « Remplir les 13 réglages cochés », recocher ⇒ 14) | PASS | captures/ACAL1311-c5-decoche-p1.png |
| ACAL1311 | c8 « Remplir » applique les N sans toucher aux saisis | PASS (POST `cles` = les 14, « 14 valeurs appliquées » en 100 ms ; les 2 saisis restent « conservé ») | PASS (93 ms) | captures/ACAL1311-c6-rempli-p{1,2}.png |
| ACAL1311 | c9 persistance : rouvrir ⇒ valeurs appliquées, saisis intacts | PASS (rechargement : 14 « Posée par le profil (retirable) » ; API : 1,7 / 0,8 avec ma référence) | PASS (2,5 / 1,2) | captures/ACAL1311-c7-rouvert-p{1,2}.png |
| ACAL890 | c1 l'atelier s'ouvre et se manipule à 2 000, 5 000 et 10 000 modules (méthode de la spec jouée jusqu'au bout) | PASS (9 passes valides sur 9, aucun échec ; ouverture plus glissé en 14,2 à 17,3 s à 2 000, 15,7 à 20,9 s à 5 000, 33,0 à 39,6 s à 10 000) | PASS (9 sur 9 ; 14,7 à 16,4 s, 21,2 à 22,0 s, 35,6 à 41,1 s) | captures/ACAL890-c2-{2000,5000,10000}-p{1,2}.png, data/ACAL890-mesures-p{1,2}.json |
| ACAL890 | c2 pour chaque taille, la pire interaction mesurée (Event Timing, 3 passes, médiane) | PASS (500 : 272 ; 2 000 : 312 ; 5 000 : 496 ; 10 000 : 584 ms) | PASS (500 : 280 ; 2 000 : 400 ; 5 000 : 384 ; 10 000 : 760 ms) | ACAL890-limite.json |
| ACAL890 | c3 limite = la plus grande taille sous le seuil, mesurée, datée, dans un fichier | **FAIL** : le fichier committé `frontend/e2e/calepinage-perf.limite.json` ne trace que 500 (`limite_modules` 500, l. 21) et affirme que 2 000 et plus « ne répond plus » (l. 8) ; sur le banc, la limite mesurée est 5 000 au seuil de 500 ms du fichier | **FAIL** (même fichier ; seconde série : 5 000 aussi) | ACAL890-limite.json (écrit hors du dépôt, sans CAL_PERF_ECRIRE) |
| ACAL890 | c4 la spec d'ACAL440 (500 modules) reste verte : plafond local 200 ms (`vitals.js` INP[0], spec l. 24) | **FAIL sur ce banc** (médiane 272 ms : 272 / 216 / 304) | **FAIL sur ce banc** (280 ms : 408 / 240 / 280) | data/ACAL890-mesures-p{1,2}.json |
| ACAL890 | c5 hors CAL_PERF_ECRIRE, une taille tracée qui ralentit fait échouer la spec (mutant) | NON JOUÉE (le mutant demande de modifier le dépôt) | NON JOUÉE | — |
| ACAL2044 | c1 vingt simulations de plans différents (20 points, 20 inclinaisons, 10 à 29 modules) dans UN processus : écart de mémoire résidente 1re → 20e sous le plafond du test (300 Mo) | PASS (+231 Mo : 494 → 725 Mo, sans tracemalloc) | PASS (+229 Mo : 496 → 725 Mo) | data/acal2044-p2.json, data/acal2044-p3.json |
| ACAL2044 | c2 la croissance s'arrête (borne) | PASS (cache 438 360 lignes ≤ CACHE_LIGNES_MAX 439 200, 5 entrées dès la 2e ; RSS 718 → 725 Mo de la 7e à la 20e) | PASS (438 360 lignes, 5 entrées ; 718 → 725 Mo de la 7e à la 20e) | data/acal2044-p{2,3}.log |
| ACAL2044 | c3 cause nommée (fichier et ligne) dans le message de commit | PASS (dd4486800 : `pvgis_serie.py` `_CACHE_PARTAGE` l. 385, `_Cache.poser` l. 375-378, borne en nombre seule) | PASS (même lecture) | `git log -1 dd4486800` |
| ACAL2044 | c4 aucun résultat de simulation ne change (goldens verts sans retouche) | NON JOUÉE (lancer les tests créerait une base de test sur le serveur de la pile) | NON JOUÉE | — |
| ACAL2044 | c5 preuve en direct : `remplir_conceptions --ecarts-sans-toit --limite 60` dans un conteneur de 1 500 Mo | NON JOUÉE (pas de `docker` permis ; la commande écrit des conceptions) | NON JOUÉE | — |

Aucune erreur console sur les deux passes (JSON `consoleErreurs` vide).

### ACAL1310 — liste des calepinages

Script : `scripts/g3-liste.cjs <passe>`, passes 1 et 2 dans des contextes neufs.

- Le titre mesure 34 px alors que la tâche dit 28 px ; la maquette v2 a le même rendu que l'écran, je ne le compte pas comme un écart.
- La référence et le responsable sont présents en `sr-only` : ils sont lus par un lecteur d'écran sans encombrer la carte.

### Constat L62A-G3-01 (S3) — les initiales du responsable tombent seules sur une ligne dès qu'une carte porte « N points à régler »

Gestes : /calepinage à 1440 × 900, faire défiler la grille. Vu : sur les cartes au pied « Modifié il y a … · 7 points à régler », la pastille d'initiales « D » passe sous le pied, seule, à gauche ; les cartes sans signal ou avec « À relire » la gardent sur la ligne, à droite. 37 cartes sur 50 en passe 2. Ces cartes mesurent 355 px de haut contre 316 pour les autres, si bien que la grille est en dents de scie (capture ACAL1310-c4-pieds-p2.png). Attendu (maquette Liste.dc.html) : une seule ligne de pied, initiales en bas à droite.
Cause probable : `frontend/src/styles/calepinage/57-liste.css:82`. `.cliste-pied { display:flex; flex-wrap:wrap; gap:6px 10px }` : à 355 px de large, « Modifié … » + le signal + l'espaceur flex-1 + l'avatar ne tiennent pas, et l'avatar passe à la ligne (CalepinageList.jsx:240-280).

### Ligne « propre » sous le nom

`helpers.js:72-77` affiche le nom propre du calepinage quand il diffère du nom du lead. Sur le banc, chaque nom porte un suffixe, donc la ligne apparaît partout. En exploitation réelle, elle ne s'afficherait que pour les noms modifiés : à vérifier sur des données réelles, ce n'est pas un constat.

### ACAL1343 — temps de la liste

Script : `scripts/g3-liste.cjs` (même script ; trois lectures API chronométrées par passe).

- **Réserve du banc** : la tâche parle de 238 calepinages, le banc en a 90 à 93. Les temps sont donc mesurés sur un volume de 38 %.
- Depuis la tâche, le front ne charge plus `page_size=300` : il demande `/calepinage/calepinages/` sans page_size (50 par page, Précédent / Suivant). L'écran ne paie donc plus le coût de la liste entière.
- Requêtes SQL, mesurées en processus par `scripts/acal1343_requetes.py` (APIClient authentifié demo_admin, base erp_sync, GET seulement) :
  - de 1 à 103 lignes, le nombre reste 4 à 6 ; les 2 requêtes de plus (`ventes_lignedevis`, `stock_produit`) arrivent dès qu'une ligne de la page porte un devis, pas une par ligne ;
  - le temps n'est pas linéaire : 26 ms pour 10 lignes, puis 756 ms pour 50 et 766 ms pour 103. Le coût vient d'un calcul en Python lié aux lignes de devis, pas du nombre de requêtes ; il reste sous 5 s.

### ACAL1311 — démarrage rapide

Script : `scripts/g3-1311.cjs <passe>`. Chaque passe pose deux réglages « déjà saisis » par `PUT parametres/` (référence « banc relecteur A lot 62 — passe n (à retirer) »), lit la page, décoche puis recoche une case, clique « Remplir », recharge, puis suit « Tout saisir à la main ». **Restauration** dans un `finally` : `DELETE profil-depart/` (retire les 14 valeurs posées, et seulement elles), puis `PUT` à `null` des deux réglages saisis. Relu après coup : sections `simulation` et `electrique_societe` identiques à l'instantané d'avant (`restauration.identique: true`) et 16 lignes revenues à `a_appliquer`, aux deux passes.

Le banc publie 16 valeurs, pas 6 : N vaut 14 (16 moins les 2 saisis) au lieu des « 6 » de l'exemple de la tâche.

À 390 px (indication, la tâche ne le demande pas) : capture ACAL1311-c9-390-p1.png. Le tableau tient dans une fenêtre d'environ 180 px de haut, soit 2 lignes sur 16, et il défile aussi en largeur (`min-w-[760px]`). Aucun débordement de page (scrollWidth 390).

### Constat L62A-G3-02 (S3) — une case « Remplir » active et décochée est presque invisible, plus pâle que la case désactivée d'un réglage déjà saisi

Gestes : sur la page, décocher « Reflets du verre », puis éloigner la souris. Vu : la case active décochée a un bord rgb(221,227,240) sur fond blanc, soit un contraste d'environ 1,3:1 ; elle se lit à peine. Juste en dessous, la case désactivée d'un réglage déjà saisi garde un bord gris soutenu, bien visible. La case qu'on peut cliquer paraît donc éteinte, et celle qu'on ne peut pas cliquer paraît active (captures ACAL1311-c3-case-active-decochee-p2.png et c3-case-saisie-p2.png, c5-decoche-p1.png). Attendu : une case active au moins aussi lisible qu'une case éteinte (3:1 pour le bord d'un contrôle).
Cause : `frontend/src/features/calepinage/reglages/DemarrageRapide.jsx:117`. `actif ? 'border-border' : BORD_CASE_EN_PLACE` donne le jeton le plus pâle au cas actif (BORD_CASE_EN_PLACE défini à :97).

### Constat L62A-G3-03 (S3) — « Tout saisir à la main » (et « Saisir ») ouvrent les réglages 3 200 px plus bas que le début de la section Simulation

Gestes : cliquer « Tout saisir à la main ». Vu : l'URL `/calepinage/reglages#calx69-section-simulation` s'ouvre sur « Atténuation appliquée au profil d'horizon / Salissure, mois par mois… », au milieu du formulaire. Le haut de la section (« Simulation », « Fenêtre d'années météo ») est à −3 198 px, et la position ne bouge pas après 0,5, 2 et 5 s, aux deux passes (capture ACAL1311-c8-saisir-main-p1.png). Pour commencer sa saisie, l'utilisateur doit remonter de plusieurs écrans. « Saisir » porte le même lien : vu par son `href`, non cliqué. Attendu : arriver en haut de la section.
Cause : `frontend/src/features/calepinage/atelier/ouvrirChamp.js:17-18`. `amenerDansLaVue` fait `scrollIntoView({ block: 'center' })`, ce qui centre une carte de 7 348 px de haut ; appelé par ReglagesSimulation.jsx:616 avec le id de la section.

### Constat L62A-G3-04 (S3) — la liste « 60 réglages sans valeur publiée » montre une clé technique, un numéro de tâche interne et des citations anglaises

Gestes : en bas du tableau, déplier « 60 réglages sans valeur publiée (à saisir par vous) ». Vu, aux deux passes :
- « Le forfait de 2 % (`indisponibilite_forfait_pct`) tient la place… » : clé brute entre accents graves ;
- « Décision fondateur 21/09/2026 (mesurée par CALX389) » : numéro de tâche interne ;
- « la fenêtre par défaut va de « the first year of the DB » à « the last year of the DB » » : citation en anglais.

Capture : ACAL1311-c4-cle-brute-p{1,2}.png. Attendu par la tâche : « aucune clé brute n'est affichée », et pas de longues citations anglaises.
Cause : les motifs sont servis tels quels par `backend/django_core/apps/calepinage/data/profil_depart.json:202, :247 et :287`, puis affichés bruts par `DemarrageRapide.jsx:388` (`{s.motif}`).

### ACAL2044 — mémoire d'un processus qui simule vingt poses

Banc : `scripts/acal2044_memoire.py`, lancé dans venv62 avec env62.sh, `sync_settings` et la base erp_sync. Il fait vingt appels à `simuler_calepinage(..., enregistrer=False)`, donc la base est lue et jamais écrite. Les vingt plans sont à des points différents. Il passe par le VRAI cache du processus (`pvgis_serie._CACHE_PARTAGE`, un `ClientPvgis` neuf par simulation, sans cache injecté). PVGIS étant injoignable, le transport rejoue la série 2020 sur 2011–2020 : la fenêtre plafond de 10 ans, 87 672 lignes par réponse, 80 appels seriescalc. Mémoire résidente lue dans /proc/self/statm après `gc.collect()`.

| passe | tracemalloc | avant | après la 1re | après la 20e | écart 1re → 20e | pic | durée / simulation |
|---|---|---|---|---|---|---|---|
| 1 | actif | 219 Mo | 974 Mo | 1 319 Mo | +345 Mo | — (tracemalloc 167 → 207 Mo, pic 524) | 26 à 33 s |
| 2 | non | 214 Mo | 494 Mo | 725 Mo | **+231 Mo** | 767 Mo | 3,1 à 5,1 s |
| 3 | non | — | 496 Mo | 725 Mo | **+229 Mo** | 767 Mo | 70,7 s en tout |

- La passe 1 ne compte pas pour le verdict. tracemalloc garde une trace par allocation et gonfle la mémoire résidente, mais il montre que les objets Python ne grossissent plus de la 2e à la 20e simulation : 207 Mo à chaque relevé.
- Les passes 2 et 3 sont stables : +231 et +229 Mo, sous le plafond de 300 Mo du test, avec un palier dès la 7e simulation. Le commit annonçait 404 → 670 Mo et un palier à la 9e. Le banc mesure 494 → 725 Mo, du même ordre, sur une autre machine.
- Le pic de 767 Mo est la moitié du conteneur de 1 500 Mo de la preuve en direct. C'est une indication seulement : la preuve elle-même n'est pas jouée (c5).

### ACAL890 — limite de taille de l'atelier

Le script `scripts/g3-890.cjs` recopie hors du dépôt la méthode de `frontend/e2e/calepinage-perf.spec.js` (`mesurerGlisse`) :
- grille `documentA500(nb)` : 25 colonnes à 500 modules, `ceil(√nb)` au-delà ;
- calepinage créé par l'API, sur un lead « L62A Perf890 » ;
- 1600 × 1000, Expert, mode disposition ;
- carte immobile vue de dessus, `fitBounds` ;
- glissé de 20 px sur le dernier module ;
- pire durée Event Timing (seuil 16 ms) ;
- une passe compte seulement si la note dit « Relâchez pour poser » ou « Ici : » et si la carte n'a pas bougé.

Deux séries indépendantes ont été jouées (nouveau navigateur, nouveaux calepinages), de 3 passes chacune par taille. CAL_PERF_ECRIRE n'a pas été utilisé. Le résultat est dans `/tmp/claude-0/s/247262319513/scratchpad/l62/out-A/ACAL890-limite.json`, avec la date, le commit 9d3b5c23d9, la machine (4 cœurs, 15 Go, Chromium headless shell 1243, pas de GPU) et la charge relevée à chaque passe.

| modules | série 1 (ms) | médiane | série 2 (ms) | médiane | retenu (la pire des deux) |
|---|---|---|---|---|---|
| 500 | 272 / 216 / 304 | 272 | 408 / 240 / 280 | 280 | 280 |
| 2 000 | 264 / 312 / 352 | 312 | 384 / 464 / 400 | 400 | 400 |
| 5 000 | 408 / 496 / 544 | 496 | 448 / 384 / 376 | 384 | 496 |
| 10 000 | 584 / 664 / 584 | 584 | 760 / 792 / 736 | 760 | 760 |

- Avec le seuil local de 200 ms (`vitals.js` INP[0]), aucune taille ne tient, pas même 500 modules.
- Avec le seuil de 500 ms du fichier committé (INP[1]), la limite est **5 000 modules**. Elle tient de justesse (496 ms en série 1). 10 000 modules échouent dans les deux séries.
- Le bruit est fort : charge de 1,7 à 4,0 sur 4 cœurs, car d'autres relecteurs partagent la machine. En série 2, 5 000 mesure moins que 2 000.
- Ce que le fichier committé contredit sur ce banc : à 2 000 modules et plus, la page répond. Les 2 000, 5 000 et 10 000 modules sont posés (« N posés » lu) et le glissé est mesuré à chaque passe.
- À 10 000 modules, le glissé donne « Ici : le panneau sortirait du toit. ». C'est une note valide selon la règle de la spec.

Cause probable du FAIL c3 : `frontend/e2e/calepinage-perf.limite.json` a été écrit sur le runner GitHub, où 2 000 modules ne se mesuraient pas (note l. 8). Les trois tailles n'y sont donc pas tracées, et la limite publiée (l. 21) reste à 500. Le FAIL c4 est une mesure du banc (rendu WebGL logiciel, machine chargée), pas une preuve sur un poste réel.

## Manques du banc

- La base erp_sync n'a pas de migrations, et il y a 90 à 103 calepinages au lieu des 238 de la tâche ACAL1343 : les temps de liste sont pris à cette taille.
- PVGIS est injoignable, d'où les choix suivants :
  - ACAL2044 rejoue la série 2020 sur 10 ans ;
  - l'atelier tourne avec poserBanc et des réglages météo de banc (mode pluriannuel, fenêtre 2020–2020, référence « banc relecteur A lot 62 ») ;
  - ces réglages ont été retirés en fin de lot (voir la fin du rapport) ;
  - le message « Plan optimal PVGIS omis » du banc 2044 vient du transport simulé : il répond 404 à tout ce qui n'est pas seriescalc.
- Il n'y a pas de GPU : le rendu WebGL est logiciel, et les INP d'ACAL890 sont plus hauts qu'un poste réel. La machine est aussi partagée avec d'autres relecteurs (charge de 1,4 à 4,0).
- WebKit ne s'installe pas : la vue 390 px d'ACAL1311 est faite dans Chromium, à titre d'indication.

## À vérifier

- L'atelier de perf affiche « Composition imposée : 200 panneaux au plus » alors que 2 000 à 10 000 modules sont posés. Aucune alerte n'est visible sur la capture (captures/ACAL890-c2-5000-p2.png). Le plan vient de l'API, ce qui n'est pas un geste d'utilisateur. Il reste à voir si un utilisateur qui pose au-delà de la composition est averti.
- Après le glissé, l'infobulle d'un module commence par une minuscule : « câblage à refaire · Ombrage : aucune heure masquée pour ce module. » (captures/ACAL890-c2-2000-p1.png et 5000-p2). On dirait un début de phrase perdu. Je ne l'ai pas rejoué en geste d'utilisateur.
- Console de l'atelier de perf : des 403 (tuiles refusées par `carteRefusee`, attendu) et des 409 (Conflict) à chaque ouverture. Je n'ai pas cherché l'URL du 409.
- ACAL2044 c4 : les goldens de simulation n'ont pas été lancés (voir le tableau).

## Restauration des réglages météo de la société

Fin du lot, le 2026-12-20 :
- envoi de `PUT /api/django/calepinage/parametres/ {simulation: {mode_meteo: null, fenetre_annees: null}}` ;
- avant l'envoi, les deux clés avaient la valeur que j'avais posée, avec ma référence « banc relecteur A lot 62 » ;
- après, `GET` ne renvoie plus aucune des deux clés, comme avant mes réglages.

Preuve : `data/g3-meteo-restauree.json`.

Les objets que j'ai créés restent en place :
- calepinages et leads « L62A … », dont les 8 calepinages « L62A Perf 500/2000/5000/10000 » ;
- devis 35 à 38, en brouillon.

