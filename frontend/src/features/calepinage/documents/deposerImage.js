import calepinageApi from '../../../api/calepinageApi'
import { rendreImageHd } from '../rendreImageHd.js'

/* ============================================================================
   CALX302 — DÉPOSER UNE IMAGE PRODUITE PAR LE NAVIGATEUR.
   ----------------------------------------------------------------------------
   Aucun rasteriseur SVG n'est installé côté serveur (weasyprint 62.3 n'a plus
   de sortie PNG) — même limite que `sorties/planche_png` (CAL175). Une carte
   de chaleur d'ombrage, un diagramme de pertes ou un rendu 3D ne peuvent donc
   être imprimés dans une pièce PDF QUE si le NAVIGATEUR les a déjà rendus et
   les dépose ici : `POST calepinages/<pk>/image-document/`
   (`{genre, fichier}` — `services/images_document.py`, genre parmi une
   énumération FERMÉE : `ombrage`, `sankey`, `plan3d`).

   `fichier` voyage en DATA-URL BASE64 (le corps JSON du contrat
   `calepinage_documents.json::publication_image`) — jamais un multipart : le
   serveur décode l'un ou l'autre, mais rester sur UNE seule forme évite deux
   chemins à maintenir côté écran.
   ========================================================================== */

/** Un ``Blob`` -> data-URL base64 (``data:<mime>;base64,...``). */
export function blobEnDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const lecteur = new FileReader()
    lecteur.onload = () => resolve(String(lecteur.result || ''))
    lecteur.onerror = () => reject(lecteur.error || new Error('Lecture du fichier impossible.'))
    lecteur.readAsDataURL(blob)
  })
}

/**
 * Dépose ``blob`` comme image ``genre`` du calepinage. Jamais une exception :
 * l'écran affiche ``motif`` tel quel (même patron que ``exportImage.js``).
 *
 * @returns {Promise<{ok: true, genre: string, attachment: number, deposeLe: string}
 *                  | {ok: false, motif: string, erreurs?: Array<{champ: string, message: string}>}>}
 */
export async function deposerImageDocument(calepinageId, { genre, blob }) {
  if (!calepinageId) {
    return { ok: false, motif: 'Calepinage inconnu — rien à déposer.' }
  }
  if (!blob) {
    return { ok: false, motif: 'Aucune image à déposer.' }
  }
  let fichier
  try {
    fichier = await blobEnDataUrl(blob)
  } catch {
    return { ok: false, motif: 'Encodage de l’image impossible sur ce navigateur.' }
  }
  try {
    const reponse = await calepinageApi.calepinages.deposerImageDocument(calepinageId, { genre, fichier })
    return {
      ok: true,
      genre: reponse.data.genre,
      attachment: reponse.data.attachment,
      deposeLe: reponse.data.depose_le,
    }
  } catch (erreur) {
    const donnees = erreur?.response?.data
    if (donnees && typeof donnees === 'object') {
      const erreurs = Object.entries(donnees).map(([champ, message]) => ({ champ, message: String(message) }))
      return { ok: false, motif: erreurs[0]?.message || 'Le serveur a refusé le dépôt.', erreurs }
    }
    return { ok: false, motif: 'Le serveur est resté injoignable.' }
  }
}

/**
 * Dépose la carte d'accès solaire du pan actif — ACAL726 : ``builderApi.renderCarteAccesHd(2)``
 * l'allume pour la capture puis la remet dans son état ; sans ombre saisie il rend ``null`` et
 * rien n'est déposé. Puis ``deposerImageDocument(..., genre: 'ombrage')``.
 */
export async function deposerCarteDeChaleur(calepinageId, builderApi, { scale = 2 } = {}) {
  const api = builderApi?.current ?? builderApi
  const carte = typeof api?.renderCarteAccesHd === 'function'
    ? { renderImageHd: (s) => api.renderCarteAccesHd(s) } : null
  const { rendu, echec } = await rendreImageHd(carte, scale, {
    motifEchec: 'Le rendu de la carte de chaleur a échoué sur ce navigateur.',
    // ACAL1621 — deux causes possibles (aucune ombre saisie, ou aucun panneau posé à teinter) : le builder rend `null`
    // pour les deux. R52 (ACAL726) — la phrase donne d'abord la cause qui s'est vue (panneaux posés, pas d'ombre) avec son
    // geste, et ne dit plus « posez les panneaux » à qui les a déjà posés ; l'autre cause reste dite, en parenthèse.
    motifVide: 'Aucune ombre ni aucun obstacle n’est saisi : la carte de chaleur n’a rien à teinter. Dans l’étape « Toit », ajoutez-en un avec sa hauteur, puis joignez la carte. (Elle reste aussi vide tant qu’aucun panneau n’est posé.)',
  })
  if (echec) return echec
  return deposerImageDocument(calepinageId, { genre: 'ombrage', blob: rendu.blob })
}

/* ============================================================================
   ACAL225 — plus de dépôt du diagramme de pertes : le rapport embarque déjà le
   SVG serveur, `sankey` n'est plus un genre d'image admis (400). Reste ici le
   rastériseur SVG -> PNG, réutilisé par la planche PNG (ACAL228).
   ========================================================================== */

/**
 * Un texte SVG -> ``Blob`` PNG, rastérisé dans un ``<canvas>`` hors écran
 * (même patron que ``SchemaUnifilairePanel.jsx::exporterSchemaPng``, mais
 * renvoie le Blob au lieu de le télécharger : ce Blob part vers
 * ``deposerImageDocument`` ci-dessus, pas le disque). Un échec de
 * rastérisation revient en REJET avec un motif affichable — jamais une
 * exception qui casserait l'écran.
 */
export function svgTexteEnPng(svgTexte) {
  return new Promise((resolve, reject) => {
    let url
    try {
      url = URL.createObjectURL(new Blob([svgTexte], { type: 'image/svg+xml;charset=utf-8' }))
    } catch (err) {
      reject(err)
      return
    }
    const img = new Image()
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = img.width || 1
        canvas.height = img.height || 1
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Contexte de dessin 2D indisponible sur ce navigateur.')
        ctx.drawImage(img, 0, 0)
        canvas.toBlob((blobPng) => {
          URL.revokeObjectURL(url)
          if (!blobPng) { reject(new Error('Rendu PNG indisponible sur ce navigateur.')); return }
          resolve(blobPng)
        }, 'image/png')
      } catch (err) {
        URL.revokeObjectURL(url)
        reject(err)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Le diagramme n’a pas pu être rastérisé sur ce navigateur.'))
    }
    img.src = url
  })
}
