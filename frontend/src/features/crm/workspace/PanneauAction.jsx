import { Suspense, useEffect, useId, useRef, useState } from 'react'
import { useInRouterContext, useSearchParams } from 'react-router-dom'
import { MessageCircle, Phone } from 'lucide-react'
import { normalizePhoneE164 } from '../../../lib/format'
import { lireToutesLesPages } from '../../../utils/fetchAllPages'
import { lecturesApi } from './lecturesFiche'
import { Dialog, DialogContent, DialogTitle } from '../../../ui'
import ProchaineAction from '../relances/ProchaineAction'
import RelanceEtapeRow from '../relances/RelanceEtapeRow'
import { ToucheMessageDialogParesseux } from './panneauxParesseux'
import { effacerBrouillon, ecrireBrouillon, lireBrouillon } from '../relances/brouillonTouche'
import { traiterGesteTouche } from '../relances/refusGeste'
import MessagePrepare from './MessagePrepare'
import { etapeDuLien, lireLienSuivi } from '../lienSuivi'
import { etapePrincipale, raisonVerrous, retardAction, verrousEtape } from './prochaineActionFiche'
import { prochaineActionListe } from '../../../pages/crm/leads/views/prochaineActionListe'

// L5F-258 — le panneau « Prochaine action » de la fiche. Il pose le composant du
// suivi (`relances/ProchaineAction`) et lui passe les gestes de la fiche. La mise
// en page propre à la fiche est dans `styles/lead/103-fiche-action.css`.

/* Les étapes du lead, relues quand `jeton` change. Une relecture garde ce qui est
   affiché ; un autre lead repart de zéro. */
function useEtapes(leadId, jeton) {
  const [lu, setLu] = useState({ leadId: null, etapes: [], erreur: false })
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    if (!leadId) return undefined
    let actif = true
    // Demandée tout de suite (partagée avec la frise) ; la liste d'un lead arrive entière.
    const lue = lecturesApi.etapes(leadId)
    lireToutesLesPages(() => lue)
      .then((etapes) => { if (actif) setLu({ leadId, etapes, erreur: false }) })
      .catch(() => {
        if (actif) setLu((p) => ({ leadId, etapes: p.leadId === leadId ? p.etapes : [], erreur: true }))
      })
    return () => { actif = false }
  }, [leadId, jeton, essai])
  const courant = lu.leadId === leadId
  return {
    chargement: !courant,
    etapes: courant ? lu.etapes : [],
    erreur: courant && lu.erreur,
    reessayer: () => setEssai((n) => n + 1),
  }
}

/* Fait, Reporter, Sauter et Script d'appel : la LIGNE DE SUIVI elle-même, dans
   une fenêtre. Mêmes panneaux, mêmes envois, mêmes refus : aucun second chemin.
   `bouton` est le bouton de la ligne à presser au montage (technique de
   `LigneSuivi`) ; `brouillon` est la saisie « Fait » mise de côté le temps de
   ce clic, pour qu'elle ne rouvre pas « Fait » à la place du geste demandé. */
function FenetreGeste({ ouverte, onFermer, onTraite, onEcrit, onLeadEcrit, onOuvrirMessage }) {
  const [noeud, setNoeud] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const { etape, geste, bouton, brouillon } = ouverte

  useEffect(() => {
    if (!noeud) return undefined
    let garde = brouillon
    const rendre = () => {
      if (garde && !lireBrouillon(etape.id)) ecrireBrouillon(etape.id, garde)
      garde = null
    }
    const minuterie = setTimeout(() => {
      if (bouton) {
        [...noeud.querySelectorAll('button')]
          .find((b) => b.textContent.trim().startsWith(bouton))?.click()
      }
      rendre()
    }, 0)
    return () => { clearTimeout(minuterie); rendre() }
  }, [noeud, etape.id, bouton, brouillon])

  // La ligne referme son panneau après la réponse : la fenêtre se ferme juste après.
  const traiter = (id, action, payload) => traiterGesteTouche({
    action, id, payload, setBusyId, surSucces: () => setTimeout(() => onTraite(action), 0),
  })

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFermer() }}>
      <DialogContent className="crm-jetons lw-action-fenetre" aria-describedby={undefined}>
        <DialogTitle>{geste}{etape.lead_nom && <> — <bdi>{etape.lead_nom}</bdi></>}</DialogTitle>
        <ul ref={setNoeud}>
          <RelanceEtapeRow
            etape={etape} busyId={busyId} compact
            enAvance={verrousEtape(etape).enAvance}
            panneauAppelInitial={geste === 'Script d’appel'}
            onFait={(id, payload) => traiter(id, 'fait', payload)}
            onSauter={(id, note) => traiter(id, 'sauter', note)}
            onReporter={(id, dueAt) => traiter(id, 'reporter', dueAt)}
            onOuvrirMessage={onOuvrirMessage}
            onVisiteChanged={onEcrit}
            onPieceRecue={onEcrit}
            onLeadEcrit={onLeadEcrit}
          />
        </ul>
      </DialogContent>
    </Dialog>
  )
}

// Le dessin des anneaux de lumière de la maquette : décoration seule.
function Anneaux() {
  return (
    <svg className="lw-action__anneaux" viewBox="0 0 160 160" fill="none" stroke="currentColor" aria-hidden="true" focusable="false">
      <circle cx="80" cy="80" r="34" strokeOpacity=".34" />
      <circle cx="80" cy="80" r="54" strokeOpacity=".2" />
      <circle cx="80" cy="80" r="74" strokeOpacity=".11" />
    </svg>
  )
}

/**
 * @param {number|string|null} leadId  sans lead enregistré, rien n'est rendu.
 * @param {string} [prenom] @param {string} [nom]  le titre nomme le prénom, à défaut le nom.
 * @param {string} [telephone] @param {string} [whatsapp]
 * @param {boolean} [nePlusContacter]
 * @param {object|null} [lead]  la fiche ENREGISTRÉE (`state.server`) : sans étape ouverte, sa prochaine action se lit comme dans la liste.
 * @param {boolean} [signe]  devis accepté : le titre est le libellé du plan, plus « Rappeler ».
 * @param {string|null} [refus]  lead perdu ou archivé (`refusWhatsApp`) : ni WhatsApp ni Message préparé.
 * @param {number|string} [reloadToken]  changé par le parent après tout geste de suivi.
 * @param {boolean} [compact]  téléphone : « Appeler » et « WhatsApp » sont dans la barre du pouce.
 * @param {string} [ville] @param {boolean} [exemple]  pour « Message préparé ».
 * @param {{appeler?: string, whatsapp?: string}} [aides]  repères de la prise en main (fiche d'exemple).
 * @param {(action?: string) => void} [onChanged]  après un geste enregistré : le parent relit la fiche.
 * @param {(leadId: number|string, ouverte: boolean, etapeId: number|null) => void} [onEtape]  une étape de suivi est-elle ouverte, et laquelle.
 */
function Panneau({
  lien = null, leadId, prenom = '', nom = '', telephone = '', whatsapp = '', nePlusContacter = false, refus = null,
  signe = false, lead = null,
  reloadToken = 0, compact = false, ville = '', exemple = false, aides, onChanged, onEtape,
}) {
  const [relecture, setRelecture] = useState(0)
  const [ouverte, setOuverte] = useState(null)
  const [messageEtape, setMessageEtape] = useState(null)
  const [prepare, setPrepare] = useState(false)
  const { chargement, etapes, erreur, reessayer } = useEtapes(leadId, `${reloadToken}/${relecture}`)
  // L5F-268 — ouverte depuis le suivi, la fiche montre l'étape nommée par l'adresse tant qu'elle est à faire.
  const duLien = etapeDuLien(lien, leadId, etapes)
  const etape = duLien && !duLien.traitee ? duLien.etape : etapePrincipale(etapes)
  // « Déjà traitée » se dit de l'étape trouvée close, pas de celle qu'on vient de traiter sous ses yeux.
  const [vueOuverte, setVueOuverte] = useState(null)
  if (duLien && !duLien.traitee && vueOuverte !== duLien.etape.id) setVueOuverte(duLien.etape.id)
  const dejaTraitee = Boolean(duLien?.traitee) && vueOuverte !== duLien.etape.id
  const pourquoi = raisonVerrous(etape)
  const idPourquoi = useId()
  const cadre = useRef(null)
  // `ProchaineAction` (partagé avec le suivi) ne prend pas de description par geste : on la lie au bouton grisé.
  useEffect(() => {
    cadre.current?.querySelectorAll('button > [data-geste]').forEach((marque) => {
      const bouton = marque.parentElement
      if (bouton.disabled && ['fait', 'sauter'].includes(marque.dataset.geste)) bouton.setAttribute('aria-describedby', idPourquoi)
      else bouton.removeAttribute('aria-describedby')
    })
  })
  const aUneEtape = Boolean(etape)
  const interdit = nePlusContacter || Boolean(etape?.lead_ne_plus_contacter)
  const appelable = Boolean(telephone || whatsapp)
  const waPhone = normalizePhoneE164(whatsapp || telephone)
  const ecritPermis = !interdit && !refus && appelable
  // L5F-069 — TOUT « WhatsApp » de la fiche (panneau, barre du pouce) arrive ici : une étape WhatsApp
  // ouvre SON message, sinon le message préparé, qui seul écrit au journal.
  useEffect(() => {
    if (!leadId) return undefined
    const ecrire = () => {
      if (!ecritPermis || !waPhone) return
      if (etape?.canal === 'whatsapp') setMessageEtape(etape)
      else setPrepare(true)
    }
    window.addEventListener('lw:open-whatsapp', ecrire)
    return () => window.removeEventListener('lw:open-whatsapp', ecrire)
  })
  // L5F-216 — la fiche ne propose « Relance le » que quand « Reporter » n'est pas là.
  const etapeId = etape?.id ?? null
  useEffect(() => { if (!chargement) onEtape?.(leadId, aUneEtape, etapeId) }, [chargement, leadId, aUneEtape, etapeId, onEtape])
  if (!leadId) return null

  const appelDeVoix = etape?.canal === 'appel'

  let titre = null
  if (appelDeVoix && !signe) titre = <>Rappeler <bdi>{prenom || nom}</bdi></>
  else if (etape) titre = etape.libelle

  const quand = retardAction(etape)
  let retard = quand && {
    texte: (
      <>
        {quand.tard && <b className="lw-action__tard">{quand.tard}</b>}
        {quand.tard && quand.prevu && ' · '}
        {quand.prevu}
      </>
    ),
  }

  // Sans étape ouverte, la fiche dit la MÊME prochaine action que la liste (étape, activité planifiée ET date de
  // relance) : un lead « Rappeler · en retard » dans la liste n'est pas « Rien de prévu » ici.
  const commeLaListe = !etape && !chargement && !erreur && lead ? prochaineActionListe(lead) : null
  if (commeLaListe && commeLaListe.etat !== 'rien') {
    titre = commeLaListe.action || 'Relance prévue'
    const { jours, rappel, date } = commeLaListe
    const tard = jours ? `En retard de ${jours} ${jours > 1 ? 'jours ouvrés' : 'jour ouvré'}${rappel ? ` · ${rappel}` : ''}` : date
    retard = { texte: commeLaListe.etat === 'retard' ? <b className="lw-action__tard">{tard}</b> : date }
  }

  let raison = null
  if (etape?.rappel_convenu_le) raison = 'Promis au client'
  if (!appelable && !interdit) raison = 'Aucun numéro sur cette fiche'
  if (dejaTraitee) raison = <>L’étape ouverte depuis le suivi est déjà traitée.{raison && <br />}{raison}</>
  if (pourquoi) raison = <>{raison}{raison && <br />}<span id={idPourquoi}>{pourquoi}</span></>

  const relire = (action) => {
    setRelecture((n) => n + 1)
    onChanged?.(action)
  }
  const terminer = (action) => { setOuverte(null); relire(action) }

  const ouvrirAppel = () => window.dispatchEvent(new CustomEvent('lw:open-appel', { detail: { leadId } }))
  // L5F-217 — sur la fiche, « Ne plus contacter » retire les messages et laisse l'appel. `ProchaineAction`
  // retire tout geste codé « appeler » : ici l'appel prend alors son propre code, pour rester.
  const appeler = !compact && appelable && {
    code: interdit ? 'appel-de-voix' : 'appeler',
    dore: !interdit,
    libelle: aides?.appeler ? <span data-aide={aides.appeler}>Appeler</span> : 'Appeler',
    icone: <Phone size={18} strokeWidth={1.8} aria-hidden="true" focusable="false" />,
    onClick: ouvrirAppel,
  }

  const ecrire = () => window.dispatchEvent(new Event('lw:open-whatsapp'))
  // La saisie « Fait » est écartée AVANT le montage de la ligne, qui la lit une seule fois.
  const ouvrirGeste = (geste, bouton) => {
    const brouillon = bouton && bouton !== 'Fait' ? lireBrouillon(etape.id) : null
    if (brouillon) effacerBrouillon(etape.id)
    setOuverte({ etape, geste, bouton, brouillon })
  }

  // `data-geste` sert à la mise en rangées de la feuille 94.
  const geste = (code, texte, plus) => ({
    code,
    libelle: (
      <span data-geste={code} data-aide={aides?.[code]} data-aide-dore={aides?.[code] ? '' : undefined}>
        {code === 'whatsapp' && <MessageCircle size={16} strokeWidth={1.8} aria-hidden="true" focusable="false" />}
        {texte}
      </span>
    ),
    ...plus,
  })
  const verrous = verrousEtape(etape)
  const contact = ecritPermis
  const whatsApp = contact && geste('whatsapp', 'WhatsApp', { onClick: ecrire, inactif: !waPhone })
  const message = contact && geste('message', 'Message préparé', { onClick: () => setPrepare(true), inactif: !waPhone })
  const script = !interdit && geste('script', 'Script d’appel', {
    onClick: etape ? () => ouvrirGeste('Script d’appel', null) : ouvrirAppel,
  })
  const suivi = etape ? [
    geste('fait', 'Fait', { onClick: () => ouvrirGeste('Fait', 'Fait'), inactif: verrous.fait }),
    geste('reporter', 'Reporter', { onClick: () => ouvrirGeste('Reporter', 'Reporter') }),
    geste('sauter', 'Sauter', { onClick: () => ouvrirGeste('Sauter', 'Sauter'), inactif: verrous.sauter }),
  ] : []
  const gestes = (compact ? [...suivi, script, message] : [whatsApp, message, ...suivi, script])
    .filter(Boolean)

  return (
    // L5F-216 — étape ouverte (ou fiche d'exemple) : « Relance le » n'est pas rendu, le panneau en tient lieu de cible.
    <div
      ref={cadre}
      // Les étapes arrivent après la fiche : leur hauteur est réservée d'avance (feuille 103).
      className={[
        'lw-action', compact && 'lw-action--compact',
        nePlusContacter && 'lw-action--oppose', !appelable && 'lw-action--sans-numero',
      ].filter(Boolean).join(' ')}
      {...((aUneEtape || exemple) && { 'data-field-anchor': 'lf-relance-date', tabIndex: -1 })}
    >
      <ProchaineAction
        titre={titre}
        raison={raison}
        retard={retard}
        gestePrincipal={appeler || null}
        gestesSecondaires={gestes}
        nePlusContacter={interdit}
        chargement={chargement}
        refus={erreur ? (
          <>
            Étapes de suivi illisibles.{' '}
            <button type="button" className="lw-action__reessayer" onClick={reessayer}>Réessayer</button>
          </>
        ) : null}
      />
      <Anneaux />
      {ouverte && (
        <FenetreGeste
          ouverte={ouverte}
          onFermer={() => setOuverte(null)}
          onTraite={terminer}
          onEcrit={() => terminer()}
          onLeadEcrit={() => relire()}
          onOuvrirMessage={setMessageEtape}
        />
      )}
      {messageEtape && (
        <Suspense fallback={null}>
          <ToucheMessageDialogParesseux
            etape={messageEtape} open
            onOpenChange={(o) => { if (!o) setMessageEtape(null) }}
            onSent={() => { setMessageEtape(null); relire() }}
          />
        </Suspense>
      )}
      {prepare && (
        <MessagePrepare
          open onOpenChange={setPrepare}
          leadId={leadId} prenom={prenom} ville={ville} waPhone={waPhone} exemple={exemple}
          refus={refus} onNote={() => relire()}
        />
      )}
    </div>
  )
}

// L'adresse ne se lit que sous un routeur (la fiche est aussi montée sans, dans des tests).
function PanneauDuSuivi(props) {
  const [params] = useSearchParams()
  return <Panneau {...props} lien={lireLienSuivi(params)} />
}

export default function PanneauAction(props) {
  return useInRouterContext() ? <PanneauDuSuivi {...props} /> : <Panneau {...props} />
}
