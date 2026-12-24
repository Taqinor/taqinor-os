/**
 * La bande « le panneau posé n'est pas celui du dossier » : son balisage et son câblage. Le texte et les pans
 * à reposer viennent de `avisModuleDesPans` (moduleSelect.ts) ; le geste de repose reste à `zones.ts`.
 */
export const BANDE_ECART_MODULE =
  `<div id="rp9-pan-module-ecart" class="w-full" hidden><span id="rp9-pan-module-ecart-texte"></span> ` +
  `<button type="button" id="rp9-pan-module-reposer" class="underline">Reposer avec le panneau du dossier</button></div>`;

/** Branche le bouton et rend la fonction qui tient la bande à jour. */
export function brancherEcartModule(
  lire: () => { texte: string; ids: string[] },
  reposer: (ids: string[]) => void,
): () => void {
  const ecartEl = document.getElementById('rp9-pan-module-ecart');
  document.getElementById('rp9-pan-module-reposer')?.addEventListener('click', () => {
    const { ids } = lire();
    if (ids.length) reposer(ids);
  });
  return () => {
    if (!ecartEl) return;
    const { texte, ids } = lire();
    const texteEl = document.getElementById('rp9-pan-module-ecart-texte');
    if (texteEl && texteEl.textContent !== texte) texteEl.textContent = texte;
    ecartEl.hidden = !texte;
    ecartEl.dataset.reposable = ids.length ? '1' : '0';
    const bouton = document.getElementById('rp9-pan-module-reposer');
    if (bouton) bouton.hidden = !ids.length;
  };
}
