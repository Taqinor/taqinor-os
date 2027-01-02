// NT-22 — ce qui a été traité ailleurs quitte aussi l'écran du téléphone : un
// push affiché ne peut être retiré que par l'application, à son ouverture ou
// quand elle revient au premier plan. Rien d'affiché : aucune requête.
import notificationsApi from '../../api/notificationsApi'

export async function retirerTraitees() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    const affichees = ((await reg?.getNotifications?.()) ?? []).filter((n) => n.data?.id)
    if (!affichees.length) return
    const { data } = await notificationsApi.encoreDues(affichees.map((n) => n.data.id).slice(0, 200))
    affichees.forEach((n) => { if (!data.ids.includes(n.data.id)) n.close() })
  } catch (err) {
    console.warn('retirerTraitees : les notifications restent affichées', err)
  }
}
