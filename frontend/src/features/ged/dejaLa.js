import gedApi from '../../api/gedApi'

/* DT-55 — le document de la bibliothèque qui a déjà ce contenu, ou `null`.
   L'avis n'arrête jamais un envoi : sans empreinte possible (page non
   sécurisée) ou sans réponse du serveur, le fichier part comme avant. */
export async function documentDejaLa(fichier) {
  if (!globalThis.crypto?.subtle) return null
  try {
    const octets = await globalThis.crypto.subtle.digest('SHA-256', await fichier.arrayBuffer())
    const empreinte = [...new Uint8Array(octets)].map((o) => o.toString(16).padStart(2, '0')).join('')
    return (await gedApi.getDocumentDejaLa(empreinte)).data.document
  } catch { return null }
}
