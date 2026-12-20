# Preuves en direct — coque, toit et 41-A (lot 64, session cloud, 20/12/2026)

Base rejouée : origin/lot64/assemblage. Une base de démonstration par voie, données inventées, météo de société préparée dans chaque base. Les verdicts de fidélité viennent d’un relecteur neuf (maquettes v2).

## ACAL1282 — Coque plein écran de l'atelier — SHA 0dd23ff31

SHA rejoué : 0dd23ff3141ff976e8466c8986e63b61fb24aed5 (worktree /home/user/wt/l64v1, branche lot64/preuves-coque-v1). Pile voie 1 : base pile64_1 (profil de départ société appliqué : 16 clés), API 8210, front 4210. Données inventées : calepinage 1 (banc « complet » : 12 panneaux, 8,52 kWc, pente 22° non confirmée) = passe 1 ; calepinage 2 (banc « relevé » : pente 24° mesurée, sans matériel) = passe 2. Mesures par `getBoundingClientRect` à 1440 × 900, thème clair, Guidé. Bandeau système « Le tri quotidien des problèmes n'a jamais tourné. » (Celery beat absent de la pile) masqué dans les captures seulement.

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| C1 `/calepinage/:id` : aucun menu latéral ni en-tête de l'ERP | PASS : enfants de `#root` = `.cal-coque` seul (+ sr-only, bandeau système) ; seuls `nav` = « Étapes » (x16, 76 px) et le panneau | PASS : idem sur le calepinage 2 | mesure m2.mjs ; `/calepinage` (liste) garde le menu de 240 px, `/crm/leads/1` aussi |
| C2 carte « ≈ x 100 à 970 » | REMPLACÉE (D-ACAL-281) : `#rp9-studio-scene` x 108 → 1024 (largeur 916, y 156, h 728) | idem | le panneau de 384 px (D-ACAL-281) + marge 16 rend 970 impossible : 1440 − 16 − 384 = 1040, moins 16 d'écart = 1024 |
| C3 panneau d'étape 384 px à droite | PASS : `#rp9-studio-inspecteur` = `cal-panneau-etape` (1040, 156, 384 × 728) | PASS : identique | mesure |
| C4 bandeau (16, 16), haut de 56 px | PASS : (16, 16, 1408 × 56) | PASS : (16, 16, 1408 × 56) | mesure |
| C5 ids `#rp9-studio-scene` au centre, `#rp9-studio-inspecteur` à droite | PASS (valeurs C2, C3) | PASS | mesure |
| C6 mode lead rend son écran d'avant, à l'octet près | PASS par test : `ToitureDesign.golden.test.jsx::« mode lead : DOM + journal du builder »` (assertion lue : `figer('toitureDesign.lead.html', dom)` compare au golden commité) ; relancé : 2 fichiers, 4 passés | n/a | vitest du 20/12 ; ne se joue pas à l'écran (la fiche `/crm/leads/1` est la page du lead, pas le mode lead de l'atelier) |
| C7 conception d'un devis (`/ventes/devis/:id/design`) même coque | PASS : bandeau (16,16,1408×56), scène 108→1024, panneau 384 (devis DEV-DEMO-0001) | n/a | mesure m2.mjs sur `/ventes/devis/1/design` |
| C8 atteignable depuis la liste | PASS : clic sur la carte du calepinage 1 dans `/calepinage` → `/calepinage/1`, coque rendue (la carte-lien remplace le lien « Ouvrir » : aucun texte « Ouvrir » dans la liste, 0 lien trouvé) | n/a | liste2.mjs |
| C9 la carte remplit le centre (affichage de la carte elle-même) | non jouable ici : « Carte indisponible : la clé MapTiler n'est pas configurée » (pas de clé ni de tuiles) | idem | à jouer sur le poste |
| C10 test rouge + mutant « coque en mode lead » | test lu : `ToitureDesign.calepinage.test.jsx` « bandeau, rail, carte et panneau dans l'ordre de la maquette… » (`findByTestId('cal-coque')`) ; `module.config.test.jsx::ACAL1282` relancé : passé ; mutant non rejoué | n/a | assertions lues, mutant NON vérifié |

### À jouer sur le poste
C9 : carte réelle (clé MapTiler) remplissant le centre ; simulation (Celery absent : « queued » sans fin, voir ACAL1312/1285 pour l'étape Résultats).

### Amendements proposés
- 20/12/2026 (D-ACAL-281 consacré) : remplacer « la carte remplit le centre (≈ x 100 à 970) » par « la carte remplit le centre (x 108 à 1024, 916 px de large à 1440 × 900) » et « atteignable depuis la liste (lien « Ouvrir ») » par « atteignable depuis la liste (clic sur la carte du calepinage) ».

### Correction
Aucune.

### Planches à juger
- `captures/coque/ACAL1282-planche-p1.png` : gauche = maquettes-v2/Main.dc.html (1440 × 900) ; droite = écran réel `/calepinage/1` Guidé, étape Toit (1440 × 900). Planche entière 2892 × 920.
- `captures/coque/ACAL1282-planche-p2.png` : idem avec `/calepinage/2`.
Carte vide dans l'écran réel (MapTiler absent) : écart d'environnement, à ne pas juger.
