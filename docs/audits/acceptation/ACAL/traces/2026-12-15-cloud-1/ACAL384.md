# ACAL384 — base visuelle @visual du module (pile 1, Chromium 1280x720 par défaut du projet)
Avis du joueur : NON TENU (la spec livrée ne produit pas ses 8 bases sur la pile ; 2 des 4 écrans produisent une base vide ou aucune base).

## Gestes joués
1. `npx playwright test calepinage-visuel --project=chromium --update-snapshots` (spec livrée, inchangée). Résultat (/tmp/.../p384a.log) : 1 failed, 6 did not run, 2 passed (setup + liste clair). Dossier `calepinage-visuel.spec.js-snapshots` créé : 1 seule image (liste clair).
   - Attendu (texte) : « chaque écran a sa capture de référence ».
   - Vu : `atelier-rail-toit — clair` échoue : `expect(getByTestId('cal-rail-onglets')).toBeVisible()` « Received: hidden » (27 tentatives, élément résolu mais caché). Capture de l'état au moment de l'échec : atelier en mode **Guidé** (défaut), seul le rail d'étapes (Toit/Panneaux/Électrique/Résultats/Documents) est visible ; le rail d'onglets n'existe visuellement qu'en Expert.
2. Copie `zze1-ACAL384.spec.js` (seule modif : attendre `cal-rail-etapes` au lieu de `cal-rail-onglets`) --update-snapshots : liste clair et atelier clair écrits ; `production — clair` échoue :
   `expect(cal-onglet-panneau).toHaveScreenshot` « waiting for element to be stable … Timeout 15000ms ». Rejoué 2 fois : idem.
   - Cause mesurée (`scripts/zze1-ACAL384b.spec.js`, `ACAL384-mesures.json`) : `getBoundingClientRect()` de `[data-testid=cal-onglet-panneau]` = `0,0,0,0` sur les 10 échantillons, en clair et sombre, onglets production et documents. C'est `.cal-coque .cal-coque-ecran-hote { display: contents }` (50-coque-atelier.css:614) : l'élément n'a pas de boîte, donc la capture d'élément du spec ne peut jamais aboutir. Les 4 cas production/documents (clair+sombre) ne peuvent donc pas poser de base.
3. L'image de base `atelier-rail-toit-clair` écrite (captures/ACAL384-3-atelier-clair-base.png) est **un aplat magenta unique** (Pillow : 1280x720, 1 seule couleur) : le masque `#rp9-map` (la carte est plein cadre derrière l'interface) recouvre tout l'écran, la base ne compare donc plus rien de l'atelier.
4. Relance sans `--update-snapshots` des deux bases existantes (liste clair, atelier clair) : 3 passed (setup inclus).

## Ce qui va (vu)
- Liste clair (ACAL384-1) : propre, nette, cartes projets, filtres, pas de défaut de mise en page. Rejouable vert.
- Captures utiles faites par mes soins (spec 384b) : production clair (ACAL384-4), documents sombre (ACAL384-5) : lisibles, thème sombre bien appliqué (classe `dark` sur <html>).
- Observation mineure en sombre (ACAL384-5) : libellé « Documents » du rail actif touche les bords de la pastille jaune.
- Observation : la liste a en haut un petit cadre vide à droite du titre (x≈645, y≈25) sur ACAL384-1.

## Non joué
- Les 8 cas complets et les 4 cas sombres du spec (impossibles tant que les 2 défauts de spec ci-dessus ne sont pas corrigés). Le commit des images reste hors tâche (ACAL490).

## DÉFAUTS (entrée, attendu, vu)
- D1 spec : `calepinage-visuel.spec.js` atelier-rail-toit : entrée = ouvrir /calepinage/<id> (Guidé) ; attendu = écran prêt ; vu = `cal-rail-onglets` caché, cas rouge.
- D2 spec : cas production/documents : attendu = capture du panneau ; vu = `cal-onglet-panneau` en `display:contents`, bbox 0x0, `toHaveScreenshot` expire.
- D3 spec : base atelier = aplat magenta (masque `#rp9-map` couvre tout).
Captures : captures/ACAL384-1-liste-clair.png, -3-atelier-clair-base.png (aplat), -4-production-clair.png, -5-documents-sombre.png.
Scripts : scripts/zze1-ACAL384.spec.js, scripts/zze1-ACAL384b.spec.js.
