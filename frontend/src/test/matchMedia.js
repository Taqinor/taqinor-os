/* `window.matchMedia` factice PARTAGÉ des tests (jsdom ne l'implémente pas) :
   `matches` vaut la valeur passée (faux par défaut = écran « bureau »),
   ou ce qu'une fonction répond à la requête (un grand écran n'est pas aussi un téléphone). */
export function mockMatchMedia(matches = false) {
  window.matchMedia = (query) => ({
    matches: typeof matches === 'function' ? matches(query) : matches, media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })
}
