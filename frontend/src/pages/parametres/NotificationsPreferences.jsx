import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Check, ShieldCheck } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import { Button, CarteContenu, EmptyState, Input, Spinner } from '../../ui'
import { toastErreurNonAffichee } from '../../lib/toast'
import notificationsApi from '../../api/notificationsApi'
import Canaux from '../../features/notifications/reglages/Canaux'
import Heures from '../../features/notifications/reglages/Heures'
import JamaisOuvertes from '../../features/notifications/reglages/JamaisOuvertes'
import RecuSemaine from '../../features/notifications/reglages/RecuSemaine'
import useFocusGarde from '../../features/notifications/useFocusGarde'
import Famille from '../../features/notifications/reglages/Famille'
import {
  annulerPose, chercher, dejaRegle, parFamille, pourAnnuler,
} from '../../features/notifications/reglages/niveaux'

/* « Mes notifications » : l’état de chaque canal, puis un niveau par famille
   (NT-29 à NT-32). Chaque geste s’enregistre seul et s’annule. */
export default function NotificationsPreferences() {
  const [types, setTypes] = useState([])
  const [loading, setLoading] = useState(true)
  const [panne, setPanne] = useState(false)
  const [recherche, setRecherche] = useState('')
  const [ouvertes, setOuvertes] = useState({})
  // `/parametres/notifications#<event_type>` (« Régler » dans la cloche) ouvre
  // la bonne famille et montre la bonne ligne.
  const [vise, setVise] = useState({})
  const { hash, key } = useLocation()
  const traitee = useRef(null)
  const [enregistre, setEnregistre] = useState(null)
  const [canaux, setCanaux] = useState({ push: 'lecture' })
  const dernier = useRef(0)

  const lire = useCallback(() => notificationsApi.getPreferences()
    .then((r) => {
      const liste = Array.isArray(r.data) ? r.data : []
      setTypes(liste)
      setPanne(false)
    })
    .catch(() => setPanne(true))
    .finally(() => setLoading(false)), [])
  useEffect(() => { lire() }, [lire])
  // Une fois par navigation, y compris depuis cette page.
  useEffect(() => {
    const cible = types.find((t) => t.event_type === hash.slice(1))
    if (!cible || traitee.current === key) return
    traitee.current = key
    setRecherche('')
    setOuvertes((o) => ({ ...o, [cible.famille]: true }))
    setVise({ id: cible.event_type })
  }, [hash, key, types])
  useEffect(() => {
    if (vise.id) document.getElementById(`np-row-${vise.id}`)?.scrollIntoView({ block: 'center' })
  }, [vise])

  const regler = (reglages, texte, annulable = true) => {
    // « Garder » un réglage par défaut en fait un choix : celui-là s'enregistre.
    if (annulable && dejaRegle(types.filter((t) => t.personnel), reglages)) return
    const numero = ++dernier.current
    const retour = pourAnnuler(types, reglages)
    const par = new Map(reglages.map((r) => [r.event_type, r]))
    setTypes(types.map((t) => {
      const voulu = par.get(t.event_type)
      return voulu ? { ...t, ...voulu, personnel: !voulu.defaut } : t
    }))
    setEnregistre(null)
    notificationsApi.regler(reglages)
      .then((r) => {
        if (numero !== dernier.current) return
        setTypes(r.data)
        setEnregistre({
          texte,
          annuler: annulerPose(annulable ? () => regler(retour, 'réglage d’avant remis', false) : null),
        })
      })
      .catch((err) => {
        console.warn('NotificationsPreferences.regler : échec', err)
        toastErreurNonAffichee(err, 'Ce réglage n’a pas été enregistré.')
        lire()
      })
  }

  const emailActif = types.some((t) => t.email)
  const basculerEmail = () => regler(
    types.filter((t) => (emailActif ? t.email : t.email_conseille))
      .map((t) => ({ event_type: t.event_type, email: !emailActif })),
    emailActif ? 'e-mails coupés' : 'e-mails actifs')

  const familles = useMemo(
    () => chercher(parFamille(types), recherche), [types, recherche])

  const racine = useRef(null)
  useFocusGarde(racine, 'li')

  return (
    <div className="page space-y-4" ref={racine}>
      <PageHeader title="Mes notifications"
                  subtitle="Les changements s’enregistrent au moment du geste." />
      <div role="status" className={enregistre
        ? 'sticky top-2 z-10 flex flex-wrap items-center gap-x-3 rounded-lg border border-success/40 bg-card px-4 py-1 text-sm shadow-sm'
        : 'sr-only'}>
        {enregistre && (
          <>
            <Check className="size-4 shrink-0 text-success" aria-hidden="true" />
            <span className="min-w-0 flex-1 py-2 font-medium">Enregistré : {enregistre.texte}</span>
            {enregistre.annuler && (
              <Button variant="ghost" className="min-h-11 text-info"
                      aria-label={`Annuler : ${enregistre.texte}`}
                      onClick={enregistre.annuler}>
                Annuler
              </Button>
            )}
          </>
        )}
      </div>
      <Canaux canaux={canaux} setCanaux={setCanaux}
              emailActif={emailActif} basculerEmail={basculerEmail} />
      <Heures noter={(texte, annuler) => setEnregistre(texte && { texte, annuler: annulerPose(annuler) })} />
      <JamaisOuvertes types={types} regler={regler} />
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start [&>:last-child:not(:only-child)]:xl:w-96">
      <CarteContenu classe="min-w-0 flex-1" contenu="pt-4 sm:pt-6">
        {loading ? (
          <p className="flex items-center gap-2"><Spinner /> Chargement…</p>
        ) : panne ? (
          <EmptyState
            role="alert" tone="error" title="Vos réglages n’ont pas pu être chargés."
            description="Ils ne sont pas perdus."
            action={(
              <Button onClick={() => { setLoading(true); lire() }}>Réessayer</Button>
            )} />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-semibold">Ce que vous recevez</h3>
              <Input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)}
                     placeholder="Chercher : stock, relance, devis…" aria-label="Chercher un réglage"
                     className="min-h-11 sm:w-72" />
            </div>
            <p className="py-3 text-sm text-muted-foreground">
              {canaux.email_configure ? 'Sur vos appareils et par e-mail.' : 'Sur vos appareils.'} Tout : les choses à faire et les informations.
              L’important : ce qui attend un geste de vous. Rien : seulement dans la cloche.
            </p>
            <ul>
              {familles.map(({ nom, types: liste }) => (
                <Famille key={nom} nom={nom} avecEmail={Boolean(canaux.email_configure)} types={liste} regler={regler} vise={vise.id}
                         ouverte={Boolean(ouvertes[nom]) || recherche.trim() !== ''}
                         basculer={() => setOuvertes((o) => ({ ...o, [nom]: !o[nom] }))} />
              ))}
            </ul>
            {familles.length === 0 && (
              <p className="py-4">Aucun réglage ne correspond à « {recherche} ».</p>
            )}
            <p className="flex items-center gap-2 border-t border-border pt-4 text-sm text-muted-foreground">
              <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
              Toujours envoyées, sans réglage : sécurité du compte, approbation qui vous
              attend, message qui cite votre nom.
            </p>
          </>
        )}
      </CarteContenu>
      <RecuSemaine types={types} regler={regler} />
      </div>
    </div>
  )
}
