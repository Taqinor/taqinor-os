// NT-34 à NT-36 — « Toutes les notifications » : la cloche en entier, avec les
// filtres, la recherche, la suite, et la lecture au clavier.
import { useCallback, useEffect, useRef, useState } from 'react'
import notificationsApi from '../../api/notificationsApi'
import reportingApi from '../../api/reportingApi'
import Arrivees from '../../components/layout/Arrivees'
import EcheancesCloche from '../../components/layout/EcheancesCloche'
import EtatCloche from '../../components/layout/EtatCloche'
import GestesNotification from '../../components/layout/GestesNotification'
import LigneNotification from '../../components/layout/LigneNotification'
import VuesNotification from '../../components/layout/VuesNotification'
import {
  BULLE, avecNom, messageReporte, messageTermine, regrouperParFiche, uneTapeUneCarte,
} from '../../components/layout/clocheVues'
import { contenuDeVue } from '../../components/layout/vuesAria'
import { compterEcheances } from '../../components/layout/echeances'
import { useApprobationsCount } from '../../hooks/useApprobationsCount'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import { useAppVisibility, useCrossAppNavigate } from '../../lib/apps/ActiveAppContext'
import { ecouterNotificationsTraitees } from '../../lib/evenementsNotification'
import { toast, toastSuccess, toastWithUndo } from '../../lib/toast'
import { Input } from '../../ui/Input'
import { PageHeader } from '../../ui/PageHeader'
import { Segmented } from '../../ui/Segmented'
import { densiteGardee, garderDensite } from './liste/densite'
import useClavier from './liste/useClavier'
import useListe from './liste/useListe'
import useFocusGarde from './useFocusGarde'

export default function NotificationsPage() {
  useDocumentTitle('Toutes les notifications')
  const [vue, setVue] = useState('a_faire')
  // « Reportées » et « Terminées » : des lignes sorties de la file, à remettre.
  const rangee = vue === 'reportees' || vue === 'terminees'
  const [nonLues, setNonLues] = useState(false)
  const [densite, setDensite] = useState(densiteGardee)
  const [saisie, setSaisie] = useState('')
  const [recherche, setRecherche] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setRecherche(saisie.trim()), 250)
    return () => clearTimeout(t)
  }, [saisie])
  const {
    lignes, reste, etat, arrivees, afficherArrivees, charger, suite, agir, annulerDernier,
  } = useListe({ vue, nonLues: nonLues && !rangee, recherche })
  const naviguer = useCrossAppNavigate()
  const { isPathVisible } = useAppVisibility()
  const racine = useRef(null)
  const [tape] = useState(uneTapeUneCarte)

  // Les mêmes nombres que la cloche : lignes du serveur et échéances calculées.
  const { total: approbations = 0, relire: relireApprobations } = useApprobationsCount()
  const [echeances, setEcheances] = useState(null)
  const [compte, setCompte] = useState({ a_faire: 0, infos: 0 })
  const compter = useCallback(() => notificationsApi.unreadCount()
    .then((r) => setCompte({ a_faire: 0, infos: 0, ...r.data }))
    .catch((err) => console.warn('NotificationsPage.compter : compteurs illisibles', err)), [])
  useEffect(() => { compter() }, [compter, arrivees])
  useEffect(() => ecouterNotificationsTraitees(compter), [compter])
  useEffect(() => {
    reportingApi.getNotifications().then((r) => setEcheances(r.data))
      .catch((err) => console.warn('NotificationsPage : échéances illisibles', err))
  }, [])
  // NT-13 — ce que la page montre est vu : la pastille de la cloche se vide.
  useEffect(() => {
    if (etat !== 'pret' || vue !== 'a_faire') return
    notificationsApi.marquerVues()
      .catch((err) => console.warn('NotificationsPage : « vu » non enregistré', err))
  }, [etat, vue])

  const calculees = compterEcheances(echeances, approbations, isPathVisible)
  const montreCalculees = vue === 'a_faire' && !recherche && !nonLues
  const groupes = regrouperParFiche(lignes)
  const sections = rangee
    ? [[vue === 'reportees' ? 'Reportées' : 'Terminées', groupes]]
    : [['Nouveau', groupes.filter((n) => !n.read)], ['Précédent', groupes.filter((n) => n.read)]]

  const aller = (chemin) => (chemin.startsWith('/api/')
    ? window.location.assign(chemin) : naviguer(chemin))
  const originales = (n) => lignes.filter((l) => n.ids.includes(l.id))
  const faire = (n, geste, message) => {
    garderLaPlace(n.id)
    if (!geste.change) tape.retiree()
    let bulle
    return agir(originales(n), geste, () => toast.dismiss(bulle)).then((annuler) => {
      if (!annuler || !message) return
      if (geste.defaire) bulle = toastWithUndo({ message, onUndo: annuler, presentation: BULLE })
      else toastSuccess(message, BULLE)
    })
  }
  const terminer = (n) => faire(n, {
    envoyer: notificationsApi.terminer, defaire: notificationsApi.rouvrir,
  }, messageTermine(n))
  const reporter = (n, c) => faire(n, {
    envoyer: (id) => notificationsApi.reporter(id, c.report), defaire: notificationsApi.rouvrir,
  }, messageReporte(n, c))
  const rouvrir = (n) => faire(n, {
    envoyer: notificationsApi.rouvrir,
    defaire: vue === 'terminees' ? notificationsApi.terminer : null,
  }, avecNom('Remis dans la liste', n))
  const lire = (n, lu) => faire(n, {
    change: { read: lu },
    envoyer: lu ? notificationsApi.markRead : notificationsApi.markUnread,
    defaire: lu ? notificationsApi.markUnread : notificationsApi.markRead,
  })
  const repondre = (n, lead, texte) => import('../../api/crmApi')
    .then(({ default: crmApi }) => crmApi.noterLead(
      lead, n.auteur_compte ? `@${n.auteur_compte} ${texte}` : texte))
    .then(() => terminer(n))

  const parId = (id) => groupes.find((n) => n.id === id)
  const garderLaPlace = useClavier(racine, {
    e: (id) => { if (vue === 'a_faire') terminer(parId(id)) },
    h: (id, ligne) => ligne.querySelector('[data-geste="reporter"]')?.click(),
    u: (id) => { if (!rangee) lire(parId(id), !parId(id).read) },
    z: annulerDernier,
  })

  useFocusGarde(racine)

  const vide = groupes.length === 0 && !(montreCalculees && calculees > 0)
  return (
    <div className="page">
      <PageHeader title="Toutes les notifications" />
      <div className={`nl-carte${densite === 'compact' ? ' nl-compact' : ''}`} ref={racine}
           onClickCapture={tape.filtrer}>
        <div className="nl-filtres">
          <VuesNotification id="liste" vue={vue} onChoisir={setVue} onglets={[
            ['a_faire', 'À faire', compte.a_faire + calculees],
            ['info', 'Pour information', compte.infos],
            ['reportees', 'Reportées', 0],
            ['terminees', 'Terminées', 0],
          ]} />
          <Input type="search" className="nl-recherche" placeholder="Client ou numéro"
                 aria-label="Chercher un client ou un numéro" value={saisie}
                 onChange={(e) => setSaisie(e.target.value)} />
          {!rangee && (
            <label className="nb-filtre">
              <input type="checkbox" checked={nonLues} onChange={(e) => setNonLues(e.target.checked)} />
              Non lues seulement
            </label>
          )}
          <Segmented size="sm" className="nl-densite" aria-label="Densité de la liste" value={densite}
                     options={[{ value: 'confort', label: 'Confort' }, { value: 'compact', label: 'Compact' }]}
                     onChange={(v) => { setDensite(v); garderDensite(v) }} />
        </div>
        <Arrivees nombre={arrivees.length} onAfficher={afficherArrivees} />
        <div {...contenuDeVue('liste', vue)}>
        {recherche && vide && etat === 'pret'
          ? <div className="nb-empty">Rien ne correspond à « {recherche} » dans cette vue.</div>
          : (
            <EtatCloche lecture={etat === 'lecture'} panne={etat === 'panne'} vide={vide} vue={vue}
                        onReessayer={charger} onVoirInfos={() => setVue('info')} />
          )}
        {sections.filter(([, l]) => l.length > 0).map(([titre, liste]) => (
          <section key={titre} aria-label={titre}>
            {!rangee && <h3 className="nb-section">{titre}</h3>}
            {liste.map((n, i) => (
                <LigneNotification key={n.id} n={n}
                  onOuvrir={(it) => { if (!it.read && !rangee) lire(it, true); if (it.link) aller(it.link) }}
                  onRegler={(it) => naviguer(`/parametres/notifications#${it.event_type}`)}
                  onLu={rangee ? null : (it) => lire(it, true)}
                  onNonLu={rangee ? null : (it) => lire(it, false)}>
                  {vue === 'a_faire' && (
                    <GestesNotification n={n} principale={i === 0 && !n.read} onTerminer={terminer}
                                        onReporter={reporter} onRepondre={repondre} />
                  )}
                  {rangee && (
                    <div className="nb-gestes">
                      <button type="button" className="nb-geste" onClick={() => rouvrir(n)}>
                        {vue === 'reportees' ? 'Annuler le report' : 'Rouvrir'}
                      </button>
                    </div>
                  )}
                </LigneNotification>
            ))}
          </section>
        ))}
        {reste && etat === 'pret' && (
          <button type="button" className="nb-ligne-geste nl-suite" onClick={suite}>Voir les plus anciennes</button>
        )}
        {montreCalculees && (
          <EcheancesCloche data={echeances} approbations={approbations} isPathVisible={isPathVisible}
                           onOuvrir={aller} onDecidee={relireApprobations} />
        )}
        </div>
        <p className="nl-clavier">
          Clavier : J et K changer de ligne, E terminé, H reporter, U lu ou non lu, Z annuler
        </p>
      </div>
    </div>
  )
}
