// SEM-09 — plusieurs alertes du même type à la suite (cinq prospects qui attendent)
// montraient cinq fois le même texte, puisque le push ne nomme jamais le dossier (NT-15).
// Elles tiennent en une : « Lead non contacté · 5 », qui ouvre la liste. Les approbations
// gardent leurs boutons, donc chacune la sienne.
const RAFALE_MS = 60_000

let file = Promise.resolve()

/** Affiche une notification en la joignant à celles, déjà affichées, qui disent la même chose. */
export function afficherRegroupee(registration, title, options) {
  // L'une après l'autre : deux push reçus ensemble ne se verraient pas.
  file = file.then(() => joindre(registration, title, options))
    .catch((err) => {
      console.warn('afficherRegroupee : affichée seule', err)
      return registration.showNotification(title, options)
    })
  return file
}

async function joindre(registration, title, options) {
  const { link, id, approval } = options.data
  const data = { ...options.data, titre: title, liens: [link], ids: id ? [id] : [], recue: Date.now() }
  const pareilles = approval || !registration.getNotifications ? []
    : (await registration.getNotifications()).filter((n) => (
      n.data?.titre === title && n.body === options.body && !n.data.approval))
  data.liens = [...new Set(pareilles.flatMap((n) => n.data.liens).concat(link))]
  data.ids = [...new Set(pareilles.flatMap((n) => n.data.ids).concat(data.ids))]
  // SEM-20 — quatre citations sur le même dossier : elles se comptent aussi, et ouvrent ce dossier.
  const nombre = Math.max(data.liens.length, data.ids.length)
  if (nombre === 1) return registration.showNotification(title, { ...options, data })

  if (data.liens.length > 1) data.link = '/notifications'
  const rafale = pareilles.some((n) => data.recue - n.data.recue < RAFALE_MS)
  pareilles.forEach((n) => n.close())
  return registration.showNotification(`${title} · ${nombre}`, {
    ...options,
    data,
    tag: `groupe:${title}`,
    // Dans la même minute, le téléphone a déjà sonné pour celles-ci.
    ...(rafale ? { silent: true, renotify: false, vibrate: undefined } : {}),
  })
}
