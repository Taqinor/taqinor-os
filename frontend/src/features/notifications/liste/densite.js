const CLE = 'taqinor.notifications.densite'

/* NT-56 — la densité de la liste, gardée sur cet appareil. */
export function densiteGardee() {
  try {
    return window.localStorage.getItem(CLE) === 'compact' ? 'compact' : 'confort'
  } catch (err) {
    console.warn('densiteGardee : choix illisible', err)
    return 'confort'
  }
}

export function garderDensite(densite) {
  try {
    window.localStorage.setItem(CLE, densite)
  } catch (err) {
    console.warn('garderDensite : choix non gardé', err)
  }
}
