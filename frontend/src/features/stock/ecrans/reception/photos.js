import { adresses } from '../../commun/api'

/* Les photos partent APRÈS la réception (reception_abimes.json) : une photo ratée ne la bloque jamais. */
export function preparerPhotos(recu, lignes, photosBon, saisieDeLigne, cle) {
  // Le serveur rend les abîmés dans l'ordre des lignes envoyées : seules les lignes qui en ont en prennent un.
  const libres = [...(recu.abimes ?? [])]
  const abimes = lignes.filter((l) => Number(saisieDeLigne(l).abime) > 0).flatMap((l) => {
    const i = libres.findIndex((a) => a.produit_id === l.produit)
    const abime = i >= 0 ? libres.splice(i, 1)[0].id : null
    return saisieDeLigne(l).photos.map((fichier) => ({ fichier, genre: 'abime', abime, cle: cle() }))
  })
  return [...photosBon.map((fichier) => ({ fichier, genre: 'bon', abime: null, cle: cle() })), ...abimes]
}

/** Rend les photos qui ne sont pas parties. */
export async function envoyerPhotos(envoyer, reception, photos) {
  const ratees = []
  for (const p of photos) {
    const corps = new FormData()
    corps.append('photo', p.fichier)
    corps.append('genre', p.genre)
    if (p.abime) corps.append('abime', p.abime)
    try {
      if (p.genre === 'abime' && !p.abime) throw new Error('abîmé inconnu')
      await envoyer({ titre: 'Photo de réception', url: adresses.photosReception(reception), corps, cle: p.cle })
    } catch { ratees.push(p) }
  }
  return ratees
}
