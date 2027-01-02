# Demande au bureau : `frontend/vite.config.js` (fichier de personne dans ce lot)

**Constat mesuré** (390 px, 4G lente, processeur ralenti 4 fois, construction de production). La première visite d'un écran montre son contenu à 10,5 s et ses tâches à 12,3 s. Toute page de l'ERP télécharge le morceau `roof-tool` (696 Ko compressés), même sans calepinage : l'aide au préchargement de Vite (`vite/preload-helper`), dont toutes les pages ont besoin, y est rangée.

**Correctif essayé, pas livré.** Remplacer `manualChunks(id) { … }` par :

```js
codeSplitting: { groups: [
  { name: 'vite-preload', test: /vite\/preload-helper/, priority: 10 },
  { name(id) { /* le même corps, `return null` à la fin */ } },
] }
```

| | Avant | Après |
|---|---|---|
| Scripts de démarrage, compressés | 1 228 Ko | 537 Ko |
| Premier contenu | 10,5 s | 7,1 s |
| Tâches visibles | 12,3 s | 9,0 s |

**À contrôler avant de livrer** : `check_bundle_budget.mjs`, l'absence de `roof-tool`, `recharts` et `pdfjs` au démarrage, et les écrans de calepinage. Deuxième visite, déjà correcte sans ce changement : 1,4 s et 2,0 à 2,6 s.
