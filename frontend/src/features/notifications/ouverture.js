// Une notification ouverte depuis le téléphone ou un e-mail : l'adresse porte
// `notif=12.push` (ou `12.email`, écrite par `liens.lien_suivi` côté serveur).
// L'application la marque lue, puis retire la marque de l'adresse.
const MARQUE = /^(\d+(?:-\d+)*)\.(push|email)$/
// Une alerte groupée en réunit rarement plus ; au-delà, la cloche s'en charge.
const MAX = 20

/** `link` avec la marque des notifications `ids`, ouvertes par le push. */
export function lienOuvert(link, ids) {
  if (!ids?.length) return link
  const [page, ancre] = link.split('#')
  const marque = `${page.includes('?') ? '&' : '?'}notif=${ids.slice(0, MAX).join('-')}.push`
  return page + marque + (ancre ? `#${ancre}` : '')
}

/** `{ ids, canal, reste }` lus dans l'adresse, ou `null`. `reste` : l'adresse sans la marque. */
export function lireOuverture(search) {
  const params = new URLSearchParams(search)
  const lue = MARQUE.exec(params.get('notif') || '')
  if (!lue) return null
  params.delete('notif')
  const reste = params.toString()
  return { ids: lue[1].split('-').slice(0, MAX), canal: lue[2], reste: reste ? `?${reste}` : '' }
}
