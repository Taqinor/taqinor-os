import { createElement, Fragment } from 'react'
import { useSelector } from 'react-redux'
import { ArrowLeft, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { IconButton } from '../../../ui'
import { canonicalPhoneMA, formatPhoneMA } from '../../../lib/format'
import AssigneePicker from '../../../components/AssigneePicker'
import useDroitMetier from '../../sav/useDroitMetier'
import { useIsMobile } from '../../../ui/ResponsiveDialog'
import RondPersonne, { Responsable } from '../signes/RondPersonne'
import { TYPE_INSTALLATION_LABELS } from '../stages'
import { getField, leadOppose } from './draftCore'
import { contactDuLead } from './contactLead'
import MenuFiche from './MenuFiche'

const ecrireNumero = (v) => formatPhoneMA(canonicalPhoneMA(v)) || v

// « WhatsApp au même numéro », ou l'autre numéro quand il diffère.
function ligneWhatsApp({ telephone, whatsapp }) {
  if (!telephone && !whatsapp) return null
  if (!whatsapp) return 'WhatsApp au même numéro'
  const numero = ecrireNumero(whatsapp)
  return telephone && numero === ecrireNumero(telephone) ? 'WhatsApp au même numéro' : `WhatsApp ${numero}`
}

/* L5F-215 / 218 / 219 / 261 — le bandeau de la fiche : qui c'est, comment le joindre,
   qui le suit, et à droite l'enregistrement, le rang dans la liste et les gestes rares.
   Props :
   - state, users, contact, onAction, archiveBusy : ceux de la fiche ;
   - TitleComp   balise du titre (h1 en pleine page, DialogTitle en fenêtre) ;
   - file        null sans liste ; sinon { rang, total, precedent, suivant, onAller },
                 `total` null tant que la liste n'est pas lue en entier ;
   - etat        nœud de l'état d'enregistrement ;
   - pleinePage  fiche ouverte par son adresse : pas de liste derrière, « Retour à la liste » à gauche ;
   - onFermer() */
export default function BandeauFiche({
  state, users = [], contact, onAction, archiveBusy = false, TitleComp = 'h2',
  file = null, etat = null, pleinePage = false, onFermer,
}) {
  // L5F-240 — au téléphone l'en-tête est court : « Leads » pour revenir, la ville avec les faits, pas de rond.
  const telephoneEcran = useIsMobile()
  const server = state.server || {}
  const moi = useSelector((s) => s.auth?.user?.username)
  const peutReassigner = useDroitMetier('crm_reassign')
  const peutModifier = useDroitMetier('crm_modifier')
  const { telephone, whatsapp, callPhone, raisonNumero } = contact ?? contactDuLead(state)
  const nom = `${getField(state, 'nom') || ''} ${getField(state, 'prenom') || ''}`.trim()
  const ville = getField(state, 'ville')
  const exemple = !!server.exemple
  const archived = !!server.is_archived
  const owner = getField(state, 'owner')
  const responsable = users.find((u) => String(u.id) === String(owner))?.username
    ?? (owner ? server.owner_nom : null)
  const memeNumero = ligneWhatsApp({ telephone, whatsapp })
  const faits = [
    telephoneEcran && ville,
    getField(state, 'societe'),
    TYPE_INSTALLATION_LABELS[getField(state, 'type_installation')],
    callPhone ? ecrireNumero(callPhone) : 'Aucun numéro sur cette fiche',
    callPhone && raisonNumero,
    !(telephoneEcran && memeNumero === 'WhatsApp au même numéro') && memeNumero,
  ].filter(Boolean)

  return (
    <header className="lw-bandeau" data-testid="lw-bandeau">
      {pleinePage && !telephoneEcran && (
        <IconButton type="button" variant="ghost" size="icon-sm" label="Retour à la liste" className="modal-close lw-retour-liste" onClick={onFermer}>
          <ArrowLeft size={18} strokeWidth={1.8} aria-hidden="true" />
        </IconButton>
      )}
      {!telephoneEcran && <RondPersonne nom={nom} taille={40} />}
      <div className="lw-bandeau-qui">
        <div className="lw-bandeau-ligne1">
          {createElement(
            TitleComp, { className: 'modal-title lw-title lw-bandeau-nom' },
            <span key="lead" className="sr-only">{'Lead — '}</span>, nom,
          )}
          {ville && !telephoneEcran && <span className="lw-bandeau-ville">· {ville}</span>}
          {archived && <span className="lw-archived-badge">Archivé</span>}
        </div>
        <p className="lw-bandeau-ligne2">
          {faits.map((f) => <Fragment key={f}><span className="lw-bandeau-fait">{f}</span><span aria-hidden="true">·</span></Fragment>)}
          <span id="lf-owner" className="lw-bandeau-suivi" data-field-anchor="lf-owner" tabIndex={-1}>
            <span>suivie par</span>
            <AssigneePicker
              users={users} disabled={!peutReassigner || exemple}
              value={owner ?? ''} nomServi={server.owner_nom}
              declencheur={responsable
                ? <Responsable nom={responsable} moi={moi} taille={20} />
                : <span className="lw-vide">+ Ajouter<span className="sr-only"> un responsable</span></span>}
              onChange={(id) => onAction('set-field', { key: 'owner', value: id ?? '' })}
            />
          </span>
          {exemple && <span>Fiche d’exemple : elle reste à votre nom.</span>}
        </p>
      </div>
      <div className="lw-bandeau-droite">
        {etat}
        {file && (
          <span className="lw-nav">
            <IconButton
              label="Lead précédent (touche K)" variant="ghost" size="icon-sm"
              disabled={!file.precedent} onClick={() => file.onAller(file.precedent)}
            >
              <ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />
            </IconButton>
            <span className="lw-nav-pos">{file.rang}{file.total ? ` sur ${file.total}` : ''}</span>
            <IconButton
              label="Lead suivant (touche J)" variant="ghost" size="icon-sm"
              disabled={!file.suivant} onClick={() => file.onAller(file.suivant)}
            >
              <ChevronRight size={18} strokeWidth={1.8} aria-hidden="true" />
            </IconButton>
          </span>
        )}
        <MenuFiche
          leadId={server.id ?? state.leadId ?? null} exemple={exemple} archived={archived}
          alreadyClient={!!server.client} oppose={leadOppose(state)}
          callPhone={callPhone} raisonNumero={raisonNumero}
          peutModifier={peutModifier} archiveBusy={archiveBusy} onAction={onAction}
        />
        {telephoneEcran ? (
          <button type="button" className="modal-close lw-retour" aria-label="Leads, fermer la fiche" onClick={onFermer}>
            <ArrowLeft size={18} strokeWidth={1.8} aria-hidden="true" />
            Leads
          </button>
        ) : !pleinePage && (
          <IconButton type="button" variant="ghost" size="icon-sm" label="Fermer" className="modal-close" onClick={onFermer}>
            <X size={18} strokeWidth={1.8} aria-hidden="true" />
          </IconButton>
        )}
      </div>
    </header>
  )
}
