import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useInRouterContext, useSearchParams } from 'react-router-dom'
import { MessageCircle, Zap } from 'lucide-react'
import { Button } from '../../../ui'
import ActivitiesPanel from '../../../components/ActivitiesPanel'
import VoletPieces from '../../../components/VoletPieces'
import gedApi from '../../../api/gedApi'
import recordsApi from '../../../api/recordsApi'
import fetchAllPages from '../../../utils/fetchAllPages'
import PlaybookChecklistPanel from './PlaybookChecklistPanel'
import TimelineTab from './TimelineTab'
import NonCharge from './NonCharge'
import DevisTab from './DevisTab'
import VisiteTab from './VisiteTab'
import CarteConception from './CarteConception'
import PucesIdentite from './PucesIdentite'
import FaitsIdentite from './FaitsIdentite'
import { LiensContact, ScoreExplique } from './PiecesIdentite'
import SectionsPane from './SectionsPane'
import useGroupesOuverts from './useGroupesOuverts'
import etatDevisAuto from './etatDevisAuto'
import useRegleReglages from './useRegleReglages'
import lireConception, { optionAcceptee } from './lectureConception'
import { ResumeDevis } from './ChiffresDossier'
import ApercuFil from './ApercuFil'
import LigneFiche from './LigneFiche'
import { compterFiltre } from './timelineFiltres'
import { compteEnergie } from './reglesEnergie'
import { chipsAComplete } from './missingFields'
import { groupeDuChamp } from './groupesFiche'
import { EVENEMENT_MONTRER } from './jumpToField'
import { getField } from './draftCore'
import { devisActifs } from './groupesFiche'

const COMPTES = ['nombre d’activités', 'nombre de pièces']
// L5F-240 — 'energie' et 'fil' sont les deux lignes que la carte « La fiche » ajoute au téléphone.
const TOUS = ['contact', 'toit', 'origine', 'documents', 'devis', 'visite', 'type', 'energie', 'fil']
// T2-02 — un lien de notification ouvre un endroit précis (`?onglet=visite`). Les noms des
// anciens onglets sont gardés : ce sont eux que portent les liens déjà envoyés.
const GROUPE_DU_LIEN = {
  historique: 'fil', devis: 'devis', visite: 'visite', activites: 'origine', pieces: 'documents',
}
const lireLien = () => new URLSearchParams(window.location.search).get('onglet')

const montrer = (selecteur) => requestAnimationFrame(() => {
  const el = document.querySelector(selecteur)
  el?.scrollIntoView?.({ block: 'center' })
  el?.focus()
})
const ZONE_NOTE = '.lw-context-timeline .chatter-note-box textarea.chatter-note-input'
const PLURIEL = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

// « 2 notes, 2 appels, 1 message » : seulement sur l'historique entier, jamais sur l'extrait du lead.
function resumeDuFil(historique, historiqueNonLu) {
  if (historiqueNonLu || !historique?.length) return null
  const messages = historique.filter((a) => a.kind === 'whatsapp' || a.kind === 'email').length
  return [
    [compterFiltre(historique, 'notes'), 'note'], [compterFiltre(historique, 'appels'), 'appel'], [messages, 'message'],
  ].filter(([n]) => n > 0).map(([n, mot]) => PLURIEL(n, mot)).join(', ') || null
}

// « 7 sur 10 · 2 manquent » : les cases de la carte Énergie, puis ce que le devis attend encore.
function resumeEnergie(state) {
  const { remplis, total } = compteEnergie(state)
  const manquent = chipsAComplete(state).filter((c) => String(c.id).startsWith('devis:')).length
  return [total ? `${remplis} sur ${total}` : null, manquent ? `${manquent} ${manquent > 1 ? 'manquent' : 'manque'}` : null]
    .filter(Boolean).join(' · ')
}

// F2 (revue r4) — retire `?onglet=` par le routeur, une seule fois au montage.
function RetirerOngletDuLien() {
  const [params, setParams] = useSearchParams()
  const aOnglet = params.has('onglet')
  const fait = useRef(false)
  useEffect(() => {
    if (fait.current) return
    fait.current = true
    if (!aOnglet) return
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('onglet')
      return next
    }, { replace: true })
  }, [aOnglet, setParams])
  return null
}

/* Le BAS de la fiche : le fil du client à gauche ; l'énergie et « Le reste de la fiche »
   à droite. Il ouvre le bon groupe pour `?onglet=`, `lw:open-onglet`,
   `lw:show-kwc-cible`, `lw:open-note-composer` et `lw:open-whatsapp-composer`.

   La note en cours et la sélection WhatsApp vivent dans le moteur (`state.composer`,
   `state.wa`) : changer de lead les vide d'un coup.

   Props : state, users, historique, historiqueNonLu, refreshHistorique, onAction, dispatch,
   noteEnFeuille, kwcCible, onKwcCibleChange, kwcRefus, onKwcRefusChange ;
   `sections` = les props de SectionsPane (setField, errors, focusSection, refData…) ;
   poserEmplacementBandeaux : reçoit le nœud, sous Énergie dans la colonne de droite, des
   bandeaux d'identité tardifs. */
export default function CorpsFiche({
  state, users, historique, historiqueNonLu, refreshHistorique, onAction, dispatch,
  kwcCible, onKwcCibleChange, kwcRefus, onKwcRefusChange, noteEnFeuille = false, sections = {},
  telephone = false, placeChiffres,
  poserEmplacementBandeaux,
}) {
  const leadId = state.leadId
  const server = state.server || {}
  const groupes = useGroupesOuverts(leadId, TOUS)
  const { ouvrir, vus, ouverts, basculer } = groupes

  // T3 — le lien ne sert qu'une fois : lu au montage, puis retiré de l'adresse.
  const [lien] = useState(lireLien)
  const dansRouteur = useInRouterContext()
  useEffect(() => {
    const cle = GROUPE_DU_LIEN[lien]
    if (cle) {
      Promise.resolve().then(() => ouvrir(cle)).then(() => montrer(`[data-groupe="${cle}"]`))
    }
  }, [lien, ouvrir])
  useEffect(() => {
    if (dansRouteur) return
    const url = new URL(window.location.href)
    if (!url.searchParams.has('onglet')) return
    url.searchParams.delete('onglet')
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  }, [dansRouteur])

  useEffect(() => {
    const openNote = () => {
      // Au téléphone, `NoteFeuille` répond à cet événement : la page ne bouge pas.
      // Sans le droit d'écrire il n'y a pas de zone de note : on montre le fil.
      if (noteEnFeuille) return
      flushSync(() => ouvrir('fil'))
      montrer(document.querySelector(ZONE_NOTE) ? ZONE_NOTE : '.lw-context-timeline')
    }
    // L5F-240 — un saut vers l'énergie ouvre sa ligne avant de défiler.
    const montrerEnergie = (e) => {
      const { section, field } = e.detail ?? {}
      const champ = field ? document.getElementById(field) : null
      if (section === 'energie' || champ?.closest('.lw-energie-place')) flushSync(() => ouvrir('energie'))
    }
    const openWa = () => {
      ouvrir('devis')
      montrer('.lw-context-devis [role="checkbox"]') // LW44 — bouton Radix, jamais un <input>
    }
    // Devis retenu par une cible refusée : le groupe Devis, sur le champ fautif.
    const montrerCible = () => { ouvrir('devis'); montrer('#lw-devis-kwc') }
    const ouvrirOnglet = (e) => {
      const cle = GROUPE_DU_LIEN[e.detail?.onglet]
      if (!cle) return
      ouvrir(cle)
      if (e.detail.montrer) montrer(`[data-groupe="${cle}"]`)
    }
    window.addEventListener(EVENEMENT_MONTRER, montrerEnergie)
    window.addEventListener('lw:open-onglet', ouvrirOnglet)
    window.addEventListener('lw:show-kwc-cible', montrerCible)
    window.addEventListener('lw:open-note-composer', openNote)
    window.addEventListener('lw:open-whatsapp-composer', openWa)
    return () => {
      window.removeEventListener(EVENEMENT_MONTRER, montrerEnergie)
      window.removeEventListener('lw:open-onglet', ouvrirOnglet)
      window.removeEventListener('lw:show-kwc-cible', montrerCible)
      window.removeEventListener('lw:open-note-composer', openNote)
      window.removeEventListener('lw:open-whatsapp-composer', openWa)
    }
  }, [ouvrir, noteEnFeuille])

  const [openActivites, setOpenActivites] = useState(0)
  const [nbPieces, setNbPieces] = useState(0)
  // Nombres dont la lecture a échoué : nommés sous la table, jamais tus.
  const [nonComptes, setNonComptes] = useState([])
  const noterCompte = useCallback((nom, rate) => setNonComptes((l) => {
    const autres = l.filter((x) => x !== nom)
    return rate ? COMPTES.filter((x) => x === nom || autres.includes(x)) : autres
  }), [])

  // LW43 — les nombres du lead A en vol ne peignent jamais le lead B.
  const leadIdRef = useRef(leadId)
  useEffect(() => { leadIdRef.current = leadId })
  const loadCounts = useCallback(() => {
    if (!leadId) return
    const requestedId = leadId
    const compter = (nom, lire, poser) => {
      fetchAllPages((page, { page_size: pageSize } = {}) =>
        lire('crm.lead', requestedId, { page, page_size: pageSize }).then((r) => r.data))
        .then((rows) => {
          if (leadIdRef.current !== requestedId) return
          poser(Array.isArray(rows) ? rows : (rows?.results ?? []))
          noterCompte(nom, false)
        })
        .catch(() => { if (leadIdRef.current === requestedId) noterCompte(nom, true) })
    }
    compter('nombre d’activités', recordsApi.getActivities, (l) => setOpenActivites(l.filter((a) => !a.done).length))
    gedApi.getPieces({ model: 'crm.lead', id: requestedId })
      .then((r) => {
        if (leadIdRef.current !== requestedId) return
        setNbPieces(r.data.length)
        noterCompte('nombre de pièces', false)
      })
      .catch(() => { if (leadIdRef.current === requestedId) noterCompte('nombre de pièces', true) })
  }, [leadId, noterCompte])
  useEffect(() => { loadCounts() }, [loadCounts])

  // Les nombres du lead précédent ne sont pas ceux de celui-ci.
  const [comptesPour, setComptesPour] = useState(leadId)
  if (comptesPour !== leadId) {
    setComptesPour(leadId)
    setOpenActivites(0)
    setNbPieces(0)
    setNonComptes([])
  }

  const setComposer = useCallback((patch) => dispatch({ type: 'SET_COMPOSER', patch }), [dispatch])
  const resetComposer = useCallback(() => dispatch({ type: 'RESET_COMPOSER' }), [dispatch])

  const nbDevis = devisActifs(server).length
  const lecture = lireConception(server)
  const devisAuto = etatDevisAuto(server, useRegleReglages())

  // Les listes lues au serveur ne se montent qu'à la première ouverture de leur groupe.
  const pieces = {
    contact: { avant: <LiensContact state={state} /> },
    origine: {
      avant: <ScoreExplique server={server} />,
      apres: vus.has('origine') && (
        <>
          <div className="lw-piece-groupe" data-testid="lw-activites">
            <div className="lw-context-activites-head">
              <h4 className="lw-piece-titre">Activités{openActivites ? ` (${openActivites})` : ''}</h4>
              <Button type="button" size="sm" variant="outline" onClick={() => onAction?.('plan')}>
                Appliquer un plan
              </Button>
            </div>
            <ActivitiesPanel model="crm.lead" id={leadId} users={users} onChange={loadCounts} />
          </div>
          <div className="lw-piece-groupe" data-testid="lw-playbook">
            <h4 className="lw-piece-titre">Playbook</h4>
            <PlaybookChecklistPanel leadId={leadId} />
          </div>
        </>
      ),
    },
    documents: {
      // L5F-228 — un nombre non lu se dit, il ne vaut pas « 0 ».
      compte: nonComptes.includes('nombre de pièces') ? { texte: 'Non chargé' } : { nombre: nbPieces },
      apres: vus.has('documents') && <VoletPieces model="crm.lead" id={leadId} onChange={loadCounts} />,
    },
    devis: {
      // L5F-240 — au téléphone, les chiffres du dossier (Devis auto, Calepinage) vivent dans ce groupe.
      avant: telephone && <div ref={placeChiffres} className="lw-fiche-chiffres" />,
      // `.lead-devis-badge` + « N devis » : contrat du spec e2e devis.spec.js E4.
      compte: { texte: telephone ? <ResumeDevis server={server} /> : nbDevis ? `${nbDevis} devis` : 'Aucun', classe: `lead-devis-badge${nbDevis ? '' : ' is-zero'}` },
      apres: vus.has('devis') && (
        <>
          <DevisTab
            state={state} onAction={onAction} wa={state.wa}
            onWaToggle={(id) => dispatch({ type: 'WA_TOGGLE', id })}
            onWaLangue={(langue) => dispatch({ type: 'WA_LANGUE', langue })}
            onWaPreview={(preview) => dispatch({ type: 'WA_PREVIEW', preview })}
            onWaReset={() => dispatch({ type: 'WA_RESET' })}
            kwcCible={kwcCible} onKwcCibleChange={onKwcCibleChange}
            kwcRefus={kwcRefus} onKwcRefusChange={onKwcRefusChange}
          />
          <PucesIdentite
            server={server} pompage={getField(state, 'type_installation') === 'agricole'} lecture={lecture}
            devisReady={devisAuto.pret} devisNotReadyMsg={devisAuto.raison}
          />
          <FaitsIdentite state={state} conceptionCalepinage={lecture.conceptionCalepinage} />
          {/* ALEA71 — la conception RANGÉE du lead, lue, jamais calculée. */}
          <div className="lw-context-conception">
            <CarteConception
              key={leadId} leadId={leadId} creeLe={server.date_creation ?? null}
              calepinage={server.conception?.calepinage ?? null}
              optionAcceptee={optionAcceptee(server)}
            />
          </div>
        </>
      ),
    },
    visite: {
      apres: vus.has('visite') && (
        <VisiteTab
          leadId={leadId} exemple={!!server.exemple} datePrevue={server.visite_prevue_le ?? null}
          onConstat={() => onAction?.('refresh')}
        />
      ),
    },
  }

  // Un champ en erreur sous la ligne fermée serait invisible : elle s'ouvre.
  const type = getField(state, 'type_installation')
  const energieOuverte = ouverts.has('energie')
    || Object.entries(sections.errors ?? {}).some(([c, m]) => m && groupeDuChamp(c, type) === 'energie')
  const filOuvert = ouverts.has('fil')

  return (
    <div
      className="lw-bas" data-testid="lw-context-rail"
      data-energie={telephone && energieOuverte ? 'ouvert' : undefined}
      data-fil={telephone && filOuvert ? 'ouvert' : undefined}
    >
      {dansRouteur && <RetirerOngletDuLien />}
      {telephone && (
        <>
          <ApercuFil
            state={state} historique={historique} refreshHistorique={refreshHistorique}
            onOuvrirFil={() => { flushSync(() => ouvrir('fil')); montrer('[data-groupe="fil"]') }}
          />
          <LigneFiche
            cle="energie" nom="Énergie" icone={Zap} compte={resumeEnergie(state)}
            ouverte={energieOuverte} onBascule={() => basculer('energie')}
          />
          <LigneFiche
            cle="fil" nom="Le fil" icone={MessageCircle} compte={resumeDuFil(historique, historiqueNonLu)}
            ouverte={filOuvert} onBascule={() => basculer('fil')}
          />
        </>
      )}
      <div className="lw-piece lw-bas-gauche">
        <TimelineTab
          state={state} historique={historique} historiqueNonLu={historiqueNonLu}
          refreshHistorique={refreshHistorique} onAction={onAction}
          composer={state.composer} setComposer={setComposer} resetComposer={resetComposer}
          sansEnHaut={telephone}
        />
      </div>
      <SectionsPane {...sections} state={state} mode="edit" groupes={groupes} pieces={pieces}
        sousEnergie={<div ref={poserEmplacementBandeaux} className="lw-bandeaux-tardifs" />}
      >
        {nonComptes.length > 0 && (
          <div className="lw-context-nonlu">
            <NonCharge quoi={nonComptes.join(', ')} onReessayer={loadCounts} />
          </div>
        )}
      </SectionsPane>
    </div>
  )
}
