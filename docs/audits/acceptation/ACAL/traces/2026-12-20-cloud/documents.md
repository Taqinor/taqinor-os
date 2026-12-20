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
