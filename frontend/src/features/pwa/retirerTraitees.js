// NT-22 — ce qui a été traité ailleurs quitte aussi l'écran du téléphone : un
// push affiché ne peut être retiré que par l'application, à son ouverture ou
// quand elle revient au premier plan. Rien d'affiché : aucune requête.
import notificationsApi from '../../api/notificationsApi'

// SEM-09 — une notification peut en réunir plusieurs : elle part quand plus aucune n'attend.
const idsDe = (n) => n.data?.ids ?? (n.data?.id ? [n.data.id] : [])

export async function retirerTraitees() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    const affichees = ((await reg?.getNotifications?.()) ?? []).filter((n) => idsDe(n).length)
    if (!affichees.length) return
    const { data } = await notificationsApi.encoreDues(affichees.flatMap(idsDe).slice(0, 200))
    affichees.forEach((n) => { if (!idsDe(n).some((id) => data.ids.includes(id))) n.close() })
  } catch (err) {
    console.warn('retirerTraitees : les notifications restent affichées', err)
  }
}
