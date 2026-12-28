/* ACAL1307 — l'aperçu du DXF. Le navigateur n'ouvre pas ce format : le serveur rend une image SVG depuis les octets du
   fichier lui-même et en sert l'adresse (`sorties/` › `apercu`). Toute autre pièce s'aperçoit par son propre fichier. */

/** Ce qu'« Aperçu » lit pour une pièce de `sorties/`, et le type sous lequel l'onglet l'ouvre. */
export const sourceDeLApercu = (sortie) => (sortie.apercu
  ? { endpoint: sortie.apercu, type: 'image/svg+xml' }
  : { endpoint: sortie.endpoint, type: 'application/pdf' })

/** Le SVG reçu, en adresse `data:` pour une balise `<img>` (rien à révoquer, aucun script ne s'y exécute). */
export const imageSvg = (blob) => new Promise((rendre, refuser) => {
  const lecteur = new FileReader()
  lecteur.onload = () => rendre(lecteur.result)
  lecteur.onerror = () => refuser(lecteur.error)
  lecteur.readAsDataURL(new Blob([blob], { type: 'image/svg+xml' }))
})
