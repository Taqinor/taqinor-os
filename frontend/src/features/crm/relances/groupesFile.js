// L5S-135 — ranger sous leurs titres les lignes de la file, telles que le serveur les a ordonnées : des suites de
// lignes du même `groupe`, jamais un tri.
/** `titres` : `file.groupes`. Une ligne sans groupe servi (fiche d'exemple) reste à sa place, sans titre. */
export function suitesDeGroupes(lignes, titres = []) {
  const suites = []
  for (const ligne of lignes) {
    const groupe = titres.find((g) => g.cle === ligne.groupe)
    const derniere = suites.at(-1)
    if (derniere && derniere.cle === groupe?.cle) derniere.lignes.push(ligne)
    else suites.push({ cle: groupe?.cle, titre: groupe?.titre, compte: groupe?.compte, lignes: [ligne] })
  }
  return suites
}

/** Ce qui se dessine : les groupes repliés gardent leur titre, et `limite` lignes se partagent entre les autres.
    `compte` : le nombre servi du groupe (null : inconnu ici) ; à défaut, celui de ses lignes. */
export function aDessiner(suites, limite, replies) {
  let reste = limite
  const vues = []
  for (const suite of suites) {
    const replie = replies.includes(suite.cle)
    if (!replie && reste <= 0) break
    const lignes = replie ? [] : suite.lignes.slice(0, reste)
    reste -= lignes.length
    vues.push({ ...suite, replie, compte: suite.compte === undefined ? suite.lignes.length : suite.compte, chargees: suite.lignes.length, lignes })
  }
  return vues
}
