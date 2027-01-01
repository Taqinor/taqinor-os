import { useCallback, useEffect, useState } from 'react'
import PageHeader from '../../components/layout/PageHeader'
import { Button, Card, CardContent, EmptyState, Switch, Spinner, toast } from '../../ui'
import notificationsApi from '../../api/notificationsApi'
import {
  pushSupported, subscribeToPush, unsubscribeFromPush, noterChoixPush,
} from '../../features/pwa/pushSubscribe'

// N75 — Préférences de notifications par événement et par canal.
// Chaque ligne = un événement métier ; chaque colonne = un canal (in-app,
// WhatsApp, email, push). In-app est toujours disponible ; WhatsApp/email ne
// diffusent que si le canal correspondant est réellement configuré côté serveur
// (sinon no-op silencieux). Les préférences sont propres à l'utilisateur.
// NTMOB8 — la colonne « Push » étend N92 (opt-in device global, ci-dessous
// PushToggle) d'un opt-in PAR CATÉGORIE d'événement sur cet appareil : décocher
// une ligne (ex. tous les évènements SAV) arrête le push pour cette catégorie
// sans affecter les autres, sans dupliquer l'opt-in device.
// APAR19 — `indisponible` : canal SANS transport serveur (aucun envoi
// WhatsApp automatique tant que le fournisseur n'est pas branché). La colonne
// est grisée, aucune case cochable ; la préférence stockée n'est pas effacée.
const WHATSAPP_INDISPONIBLE = 'Non disponible : aucun envoi WhatsApp automatique n’est configuré.'
const CHANNELS = [
  { key: 'in_app', label: 'In-app' },
  { key: 'whatsapp', label: 'WhatsApp', indisponible: WHATSAPP_INDISPONIBLE },
  { key: 'email', label: 'Email' },
  { key: 'push', label: 'Push sur cet appareil' },
]

// N92 — Opt-in Web Push par appareil. Additif : si le navigateur ne supporte
// pas le push, ou si le serveur n'a pas de clés VAPID configurées, le toggle
// reste un NO-OP (un message explique pourquoi). N'altère aucune préférence
// d'événement existante.
function PushToggle() {
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(false)
  const supported = pushSupported()
  // Le choix est mémorisé sur cet appareil pour l'utilisateur connecté :
  // couper le push ici empêche le réabonnement automatique à la prochaine
  // connexion (pushSubscribe.js).

  // Reflète l'état réel de l'abonnement de cet appareil au montage.
  useEffect(() => {
    let active = true
    if (!supported) return undefined
    navigator.serviceWorker?.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => { if (active) setEnabled(Boolean(sub)) })
      .catch(() => { /* best-effort : reste désactivé */ })
    return () => { active = false }
  }, [supported])

  const onToggle = async (value) => {
    setBusy(true)
    try {
      if (value) {
        const res = await subscribeToPush()
        if (res.ok) {
          noterChoixPush(true)
          setEnabled(true)
          toast.success('Notifications push activées sur cet appareil.')
        } else if (res.reason === 'unconfigured') {
          toast.error('Le push n’est pas encore configuré côté serveur.')
        } else if (res.reason === 'denied') {
          toast.error('Permission de notifications refusée.')
        } else if (res.reason === 'unsupported') {
          toast.error('Cet appareil ne prend pas en charge le push.')
        } else {
          toast.error('Activation du push impossible.')
        }
      } else {
        await unsubscribeFromPush()
        noterChoixPush(false)
        setEnabled(false)
        toast.success('Notifications push désactivées sur cet appareil.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardContent>
        <div className="np-push-row">
          <div>
            <strong>Activer les notifications push sur cet appareil</strong>
            <p className="np-note">
              {supported
                ? 'Recevez les alertes même quand l’app est fermée. Réglage propre à cet appareil.'
                : 'Cet appareil ou ce navigateur ne prend pas en charge les notifications push.'}
            </p>
          </div>
          <Switch
            checked={enabled}
            disabled={!supported || busy}
            onCheckedChange={onToggle}
            aria-label="Activer les notifications push sur cet appareil" />
        </div>
      </CardContent>
    </Card>
  )
}

export default function NotificationsPreferences() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState('')
  // VX212(a) — deep-link « Régler » depuis une notif (cloche) :
  // `/parametres/notifications#<event_type>` doit ouvrir DIRECTEMENT la
  // bonne ligne. `highlighted` = event_type mis en évidence temporairement.
  const [highlighted, setHighlighted] = useState('')

  const [panne, setPanne] = useState(false)

  const lire = useCallback(() => notificationsApi.getPreferences()
    .then((r) => { setRows(Array.isArray(r.data) ? r.data : []); setPanne(false) })
    .catch(() => setPanne(true))
    .finally(() => setLoading(false)), [])
  useEffect(() => { lire() }, [lire])

  useEffect(() => {
    if (loading || rows.length === 0) return
    const hash = (window.location.hash || '').replace(/^#/, '')
    if (!hash) return
    const el = document.getElementById(`np-row-${hash}`)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    // eslint-disable-next-line react-hooks/set-state-in-effect -- deep-link row highlight from hash (D-ENF22)
    setHighlighted(hash)
    const t = setTimeout(() => setHighlighted(''), 3000)
    return () => clearTimeout(t)
  }, [loading, rows])

  const toggle = (eventType, channel, value) => {
    // Optimiste : on applique localement, puis on persiste l'unique champ.
    setRows((prev) => prev.map((r) =>
      r.event_type === eventType ? { ...r, [channel]: value } : r))
    setSavingKey(`${eventType}:${channel}`)
    notificationsApi.savePreference(eventType, { [channel]: value })
      .catch(() => {
        toast.error('Échec de l’enregistrement.')
        // Revert en cas d'échec.
        setRows((prev) => prev.map((r) =>
          r.event_type === eventType ? { ...r, [channel]: !value } : r))
      })
      .finally(() => setSavingKey(''))
  }

  return (
    <div className="page">
      <PageHeader
        title="Préférences de notifications"
        subtitle="Choisissez comment être prévenu pour chaque événement." />
      <Card>
        <CardContent>
          {loading ? (
            <div className="np-loading"><Spinner /> Chargement…</div>
          ) : panne ? (
            <EmptyState
              role="alert" tone="error" title="Vos réglages n’ont pas pu être chargés."
              description="Ils ne sont pas perdus."
              action={(
                <Button onClick={() => { setLoading(true); lire() }}>Réessayer</Button>
              )} />
          ) : (
            <table className="np-table">
              <thead>
                <tr>
                  <th scope="col">Événement</th>
                  {CHANNELS.map((c) => (
                    <th key={c.key} scope="col" className="np-channel-head"
                        title={c.indisponible || undefined}
                        style={c.indisponible ? { opacity: 0.55 } : undefined}>
                      {c.label}
                      {c.indisponible && (
                        <span className="block text-[11px] font-normal">non disponible</span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.event_type} id={`np-row-${r.event_type}`}
                      style={highlighted === r.event_type
                        ? { outline: '2px solid var(--primary, #2563eb)', outlineOffset: '-2px' }
                        : undefined}>
                    <td>{r.event_label}</td>
                    {CHANNELS.map((c) => (
                      <td key={c.key} className="np-channel-cell"
                          title={c.indisponible || undefined}>
                        <Switch
                          checked={c.indisponible ? false : Boolean(r[c.key])}
                          disabled={Boolean(c.indisponible)
                            || savingKey === `${r.event_type}:${c.key}`}
                          onCheckedChange={(v) => toggle(r.event_type, c.key, v)}
                          aria-label={`${r.event_label} — ${c.label}${c.indisponible ? ' (non disponible)' : ''}`} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="np-note">
            Les notifications in-app sont toujours disponibles. L’email n’est
            envoyé que si le canal est configuré. WhatsApp n’est pas encore
            disponible (aucun envoi automatique).
          </p>
        </CardContent>
      </Card>
      <PushToggle />
    </div>
  )
}
