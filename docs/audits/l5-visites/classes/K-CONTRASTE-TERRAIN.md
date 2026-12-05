# Fiche d'invariant — classe `K-CONTRASTE-TERRAIN`

- **Invariant** : « Tout texte atteint 4,5:1 sur son fond, partout ; sur un écran tactile (`pointer: coarse`), le texte secondaire atteint 7:1 ; l'or ou l'ambre ne sert jamais de couleur de texte sur fond clair ; un état actif se lit aussi par une forme, pas par la seule couleur. »
- **Née de** (tour 1, partie b) : T1-S1-017, T1-B1-002, T1-B1-003, T1-B1-006, T1-B2-007, T1-B2-008, T1-B2-012.
- **Causes lues** : `frontend/src/design/tokens.css` (`--muted-foreground: #5a6488`, 5,14:1 sur fond clair ; `--warning-text: #96650b` existe mais la pastille ne l'utilise pas), `frontend/src/styles/deploy/12-progression-mobile.css` (`.bottom-tab.active { color: #b8860b }`, 3,25:1), `frontend/src/ui/Badge.jsx::Badge` (`warning: '… text-warning'`), `frontend/src/pages/visites/VisiteClientDevisPanel.jsx::VisiteClientDevisPanel` (liens `text-primary underline`, or sur blanc).
- **Où il peut être violé** — `git grep -c "#b8860b\|#5a6488\|text-warning'\|text-primary underline" -- frontend/src` : 65 occurrences dans 55 fichiers (mesuré dans cette session). Surfaces du module :
  | Endroit | Viole aujourd'hui ? | Couvert par la garde ? |
  |---|---|---|
  | texte secondaire tactile (`text-muted-foreground`) | oui (5,14:1 < 7:1) | à écrire (AVIS337, `theme.test.mjs`) |
  | onglet actif de la barre du bas | oui (3,25:1, couleur seule) | à écrire (AVIS337) |
  | `Badge tone="warning"` (« Planifié », « Chantiers ») | oui (2,34 et 2,47:1) | à écrire (AVIS338) |
  | avatar de l'en-tête | oui (1,89:1) | à écrire (AVIS338) |
  | liens or du bloc contact de la visite | oui | à écrire (AVIS324) |
  | avertissement de la fiche lead (`SectionVisite`) | oui (`text-warning` sur `bg-warning/10`) | à écrire (AVIS334) |
  | case du jour du calendrier (`21-calendrier.css`) | probable (mesuré par B2, cause non lue ligne à ligne) | à écrire (AVIS336) |
- **Matrice** (surface × condition) : clair bureau / clair tactile / sombre / bloc « Plein soleil » EZ9. Le tactile clair est la case qui casse ; le sombre et le plein soleil gardent leurs valeurs (ordre des blocs gardé par `sunlightTokens.test.mjs`).
- **Garde** : `frontend/src/design/theme.test.mjs` calcule les contrastes des jetons (AVIS337) ; les composants gardent leurs classes par leurs tests (`Header.test.jsx`, `Breadcrumbs.test.jsx`, tests de `SectionVisite` et du calendrier).
- **Cible du tour suivant** : oui (relecteur beauté : mesure `mesures.js` sur `/visites`, `/visites/:id`, `/ma-journee`, iPhone). **Propriétaires** : deploy (jetons, coque, Badge) et lead (écrans visites, fiche lead, calendrier).
- **Ce qu'elle ne couvre pas** : le nombre de tailles de texte (AVIS323, AVIS324).
