/* ACAL2178 — « le matériel électrique de ce calepinage vient d'être enregistré » (onduleur, batterie, nombre). Publié par
   `calepinageApi.calepinages.enregistrerEntreeElectrique`, seul appel qui l'écrit : la carte qui compare le devis au
   calepinage (`commun/EcartsDevis.jsx`) se relit, quel que soit l'écran qui a enregistré. L'empreinte du dessin, elle,
   ne bouge pas quand seul le matériel change. */
const ecouteurs = new Set()

export function publierMateriel(calepinageId) {
  ecouteurs.forEach((f) => f(String(calepinageId)))
}

/** Écoute les enregistrements du matériel de `calepinageId` ; rend la fonction qui arrête l'écoute. */
export function ecouterMateriel(calepinageId, f) {
  const ecouter = (id) => { if (id === String(calepinageId)) f() }
  ecouteurs.add(ecouter)
  return () => { ecouteurs.delete(ecouter) }
}
