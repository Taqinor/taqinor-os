import { useEffect, useId, useState } from 'react'
import { Button, FormField, Input } from '../../../../ui'
import NonCharge from '../NonCharge'
import AssigneePicker from '../../../../components/AssigneePicker'
import useDroitMetier from '../../../sav/useDroitMetier' // ADRG20 — code fin, sinon palier
import crmApi from '../../../../api/crmApi'
import { lecturesApi } from '../lecturesFiche'
import ventesApi from '../../../../api/ventesApi'
import { toast } from '../../../../ui/confirm'
import { todayLocalIso } from '../../../../lib/dateLocale'
import { formatDate } from '../../../../lib/format'
import { getApiError } from '../../../../lib/apiError'
import useCanaux from '../../useCanaux'
import { TYPE_INSTALLATION_LABELS, PRIORITE_LABELS } from '../../stages'
import { getField, isSuggested } from '../draftCore'
import BlocCadence from './BlocCadence'
import { enumOptions } from './enumOptions'
import {
  CIVILITES, CONTACT_PREFERENCES, DECLENCHEURS, FREINS_PRINCIPAUX, LANGUES_PREFEREES,
} from './choixPipeline'
import fetchAllPages from '../../../../utils/fetchAllPages'
import ChampDecimal from './ChampDecimalFiche'
import ValeurLue from '../ValeurLue'
import { dateLue, montantLu, telLu } from '../lectureValeur'

// AGR535 (contrat lead_resume_associe.json) — « Envoyer le résumé à un
// associé » : le client a demandé ou accepté ce partage (case), on choisit le
// devis ENVOYÉ, le serveur PRÉPARE le lien WhatsApp (il n'envoie rien) et
// l'humain l'ouvre au clic. Erreurs 400 sous le champ nommé.
const TAG_DECISION_A_PLUSIEURS = 'Décision à plusieurs'
const sansAccent = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()

function ResumeAssocie({ leadId, devis, erreurs, setErreurs }) {
  const [accord, setAccord] = useState(false)
  const [devisId, setDevisId] = useState('')
  const [busy, setBusy] = useState(false)
  const idAccord = useId()
  const idDevis = useId()
  const choisi = devisId || (devis.length ? String(devis[0].id) : '')

  const envoyer = async () => {
    setBusy(true)
    setErreurs({})
    try {
      const r = await crmApi.resumeAssocie(
        leadId, { devis_id: Number(choisi), accord_client: true }, { suppressErrorToast: true })
      const url = r?.data?.wa_url
      if (url) window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      const data = err?.response?.data
      const statutResume = err?.response?.status
      if ((statutResume === 400 || statutResume === 409) && data && typeof data === 'object') {
        setErreurs(data)
      } else {
        toast.error(getApiError(err, 'Préparation du résumé impossible.').message)
      }
    } finally {
      setBusy(false)
    }
  }

  const premier = (c) => (Array.isArray(erreurs[c]) ? erreurs[c][0] : erreurs[c])
  return (
    <div className="w-full grid gap-2" data-testid="resume-associe">
      <FormField
        label="Le client a demandé ou accepté ce partage" htmlFor={idAccord}
        error={premier('accord_client')}
      >
        <input
          id={idAccord} type="checkbox" checked={accord}
          onChange={(e) => setAccord(e.target.checked)}
        />
      </FormField>
      {devis.length > 0 && (
        <FormField label="Devis envoyé à partager" htmlFor={idDevis} error={premier('devis_id')}>
          <select
            id={idDevis} className="form-select" value={choisi}
            onChange={(e) => setDevisId(e.target.value)}
          >
            {devis.map((d) => (
              <option key={d.id} value={d.id}>{d.reference || `Devis ${d.id}`}</option>
            ))}
          </select>
        </FormField>
      )}
      {premier('detail') && (
        <p role="alert" className="text-sm text-red-600" data-testid="resume-associe-refus">
          {premier('detail')}
        </p>
      )}
      <div>
        <Button type="button" variant="outline" size="sm"
                disabled={!accord || busy || !choisi} onClick={envoyer}>
          Envoyer le résumé à un associé
        </Button>
      </div>
    </div>
  )
}

// LW11 — Suivi commercial SANS le select d'étape (remplacé par StageControl
// LW16, rail identité). Port 1:1 des autres champs pipeline + verrous perdu/motif.
export default function SectionPipeline({ state, setField, errors = {}, refData = {} }) {
  const peutReassigner = useDroitMetier('crm_reassign') // ADRG20 — le PATCH d'owner l'exige
  const v = (k) => getField(state, k) ?? ''
  // F4 — `relanceVersion` (LeadWorkspace, bumpé par les raccourcis « ⋯ » du
  // rail identité — hors de cette section) est COMBINÉ au compteur local
  // `friseReload` ci-dessous (propres boutons Relancer/Arrêter de CETTE
  // section) : les deux sources de rechargement de la frise coexistent sans
  // jamais s'écraser l'une l'autre.
  const { users = [], tagOptions = [], motifOptions = [], relanceVersion = 0, onRelanceChanged } = refData
  const { labels: canalLabels } = useCanaux()
  const perdu = !!getField(state, 'perdu')
  const neplusContacter = !!getField(state, 'ne_plus_contacter')
  // CAD144 — même règle que SectionContact : `pii_masked` vient du serveur.
  const piiMasked = !!(state.server && state.server.pii_masked)
  const ownerSuggested = isSuggested(state, 'owner')
  // MRY15 — bumped après « Relancer »/« Arrêter la cadence » pour forcer
  // CadenceFrise à recharger, sans dupliquer sa logique réseau ici.
  const [friseReload, setFriseReload] = useState(0)
  // MRY32 — la frise fait désormais elle-même Fait/Sauter/Reporter/WhatsApp
  // (touches compactes) : son propre `onChanged` doit à la fois recharger LA
  // FRISE (même compteur que ci-dessus) et LA FICHE entière (une touche
  // « Fait » peut avancer l'étape/les tags du lead — `refData.onRelanceChanged`,
  // posé par `LeadWorkspace.jsx`).
  const onFriseChanged = () => {
    setFriseReload((n) => n + 1)
    onRelanceChanged?.()
  }

  // CAD48 — le champ « Relance le » ci-dessous ment sur ce qu'il fait : sur
  // un lead à cadence active, son PATCH n'ajoute pas un rappel, il appelle
  // `reporter_prochaine_touche` (`apps/crm/views.py`) — il déplace la
  // PROCHAINE touche ET tout le reste du plan. Lu ici en LECTURE SEULE
  // (lecture partagée avec `CadenceFrise`) : une cadence est
  // « active » tant qu'au moins une étape reste `a_faire`. Recalculé après
  // chaque geste de cadence (mêmes jetons que la frise/le journal).
  const [cadenceLue, setCadenceActive] = useState(false)
  // Sans fiche (création), aucune cadence : dérivé au rendu plutôt qu'un
  // setState synchrone dans l'effet (règle react-hooks/set-state-in-effect).
  const cadenceActive = state.leadId != null && cadenceLue
  useEffect(() => {
    if (state.leadId == null) return undefined
    let actif = true
    lecturesApi.etapes(state.leadId)
      .then((r) => {
        if (!actif) return
        const etapes = r.data?.results ?? r.data ?? []
        setCadenceActive(etapes.some((e) => e.statut === 'a_faire'))
      })
      .catch(() => { if (actif) setCadenceActive(false) })
    return () => { actif = false }
  }, [state.leadId, friseReload, relanceVersion])

  // AGR535 — devis ENVOYÉS du lead (lecture seule), pour choisir celui à
  // partager avec l'associé ; chargés seulement si un contact secondaire existe.
  const [devisEnvoyes, setDevisEnvoyes] = useState([])
  const [devisRates, setDevisRates] = useState(false)
  const [essaiDevis, setEssaiDevis] = useState(0)
  const [erreursResume, setErreursResume] = useState({})
  const aSecondaire = !!(String(v('contact_secondaire_nom')).trim()
    || String(v('contact_secondaire_telephone')).trim())
  useEffect(() => {
    if (state.mode !== 'edit' || state.leadId == null || !aSecondaire) return undefined
    let actif = true
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      Promise.resolve(ventesApi.getDevis({ lead: state.leadId, page, page_size: pageSize })).then((r) => r?.data))
      .then((rows) => {
        if (!actif) return
        setDevisRates(false)
        const liste = Array.isArray(rows) ? rows : (rows?.results ?? [])
        setDevisEnvoyes(Array.isArray(liste) ? liste.filter((d) => d.statut && d.statut !== 'brouillon') : [])
      })
      .catch(() => { if (actif) { setDevisEnvoyes([]); setDevisRates(true) } })
    return () => { actif = false }
  }, [state.mode, state.leadId, aSecondaire, essaiDevis])
  const suggereTag = getField(state, 'type_installation') === 'agricole'
    && !!String(v('contact_secondaire_nom')).trim()
    && !String(v('tags')).split(',').some((t) => sansAccent(t) === sansAccent(TAG_DECISION_A_PLUSIEURS))

  return (
    <>
      <div className="form-row">
        <FormField label="Type d'installation" htmlFor="lf-type-installation" error={errors.type_installation}>
          <select
            id="lf-type-installation"
            className={errors.type_installation ? 'form-select is-invalid' : 'form-select'}
            aria-invalid={errors.type_installation ? true : undefined}
            value={v('type_installation')}
            onChange={(e) => setField('type_installation', e.target.value)}
          >
            {enumOptions(TYPE_INSTALLATION_LABELS)}
          </select>
        </FormField>
        {/* VX249(b) — owner : champ « suggéré » à la création tant qu'il n'est
            pas touché. AssigneePicker n'expose pas de className : le contour va
            sur le wrapper (label stable pour l'e2e). */}
        {/* Fiche ouverte : le responsable se change dans le bandeau, à un seul endroit. */}
        {state.mode === 'create' && (
          <div className="form-group">
            <label className="form-label" htmlFor="lf-owner">Responsable</label>
            <div id="lf-owner" data-field-anchor="lf-owner" tabIndex={-1} className={ownerSuggested ? 'vx-suggested-field inline-block rounded-full' : undefined}>
              <AssigneePicker
                users={users} disabled={!peutReassigner}
                value={v('owner')}
                declencheur={v('owner') ? null : <span className="lw-vide">+ Ajouter<span className="sr-only"> un responsable</span></span>}
                onChange={(id) => setField('owner', id ?? '')}
              />
            </div>
            {ownerSuggested && (
              <p className="mt-1 text-xs text-muted-foreground">Suggéré — modifiable</p>
            )}
          </div>
        )}
        {!refData.sansRelance && (
          <div className="form-group">
            <FormField label="Relance le" htmlFor="lf-relance-date" error={errors.relance_date}>
              <ValeurLue texte={dateLue(v('relance_date'))}>
                <Input
                  id="lf-relance-date" type="date" min={todayLocalIso()} invalid={!!errors.relance_date}
                  value={v('relance_date')} onChange={(e) => setField('relance_date', e.target.value)}
                />
              </ValeurLue>
            </FormField>
            {v('relance_date') && (
              <p className="mt-1 text-xs text-muted-foreground" data-testid="relance-en-clair">
                {formatDate(v('relance_date'), { long: true })}
              </p>
            )}
            {/* CAD48 — dit ce que le champ fait RÉELLEMENT sur un lead à
                cadence active, jamais un rappel libre en plus (contraire à
                MRY10, « un seul système de rappel ») : on dit la vérité sur le
                champ existant. */}
            {cadenceActive && (
              <p className="mt-1 text-xs text-muted-foreground" data-testid="cad48-relance-le-note">
                Une cadence est active : modifier cette date déplace la
                prochaine touche ET tout le reste du plan.
              </p>
            )}
          </div>
        )}
      </div>
      {state.mode === 'edit' && (
        <BlocCadence
          state={state} refData={refData} reloadToken={friseReload + relanceVersion}
          onCadenceChanged={() => setFriseReload((n) => n + 1)}
          onFriseChanged={onFriseChanged}
        />
      )}
      <div className="form-row">
        {/* XSAL7 — pipeline pondéré pré-devis. */}
        <FormField label="Montant estimé (MAD)" htmlFor="lf-montant-estime" error={errors.montant_estime}>
          <ChampDecimal
            id="lf-montant-estime" invalid={!!errors.montant_estime} texteLu={montantLu(v('montant_estime'))}
            value={v('montant_estime')} onValue={(x) => setField('montant_estime', x)}
          />
        </FormField>
        <FormField label="Clôture prévue le" htmlFor="lf-date-cloture" error={errors.date_cloture_prevue}>
          <ValeurLue texte={dateLue(v('date_cloture_prevue'))}>
            <Input
              id="lf-date-cloture" type="date" invalid={!!errors.date_cloture_prevue}
              value={v('date_cloture_prevue')} onChange={(e) => setField('date_cloture_prevue', e.target.value)}
            />
          </ValeurLue>
        </FormField>
      </div>
      <div className="form-row">
        <FormField label="Priorité" htmlFor="lf-priorite" error={errors.priorite}>
          <select
            id="lf-priorite" className={errors.priorite ? 'form-select is-invalid' : 'form-select'}
            aria-invalid={errors.priorite ? true : undefined}
            value={v('priorite')} onChange={(e) => setField('priorite', e.target.value)}
          >
            {enumOptions(PRIORITE_LABELS)}
          </select>
        </FormField>
        <FormField label="Canal" htmlFor="lf-canal" error={errors.canal}>
          <select
            id="lf-canal" className={errors.canal ? 'form-select is-invalid' : 'form-select'}
            aria-invalid={errors.canal ? true : undefined}
            value={v('canal')} onChange={(e) => setField('canal', e.target.value)}
          >
            {enumOptions(canalLabels)}
          </select>
        </FormField>
        {/* CADV26 — réponses orales de l'appel : vide = « pas encore posée ». */}
        <FormField label="Frein principal" htmlFor="lf-frein-principal" error={errors.frein_principal}>
          <select
            id="lf-frein-principal" className={errors.frein_principal ? 'form-select is-invalid' : 'form-select'}
            aria-invalid={errors.frein_principal ? true : undefined}
            value={v('frein_principal')} onChange={(e) => setField('frein_principal', e.target.value)}
          >
            {enumOptions(FREINS_PRINCIPAUX)}
          </select>
        </FormField>
        <FormField label="Ce qui a accroché" htmlFor="lf-declencheur" error={errors.declencheur}>
          <select
            id="lf-declencheur" className={errors.declencheur ? 'form-select is-invalid' : 'form-select'}
            aria-invalid={errors.declencheur ? true : undefined}
            value={v('declencheur')} onChange={(e) => setField('declencheur', e.target.value)}
          >
            {enumOptions(DECLENCHEURS)}
          </select>
        </FormField>
        {/* CAD65 — la civilité est une DONNÉE, plus un « M. » codé en dur
            dans les textes : saisie au premier contact, facultative. */}
        <FormField
          label="Civilité" htmlFor="lf-civilite" error={errors.civilite}
          hint="Facultative — vide : « Bonjour [prénom] », jamais un genre supposé."
        >
          <select
            id="lf-civilite" className={errors.civilite ? 'form-select is-invalid' : 'form-select'}
            aria-invalid={errors.civilite ? true : undefined}
            value={v('civilite')} onChange={(e) => setField('civilite', e.target.value)}
          >
            {enumOptions(CIVILITES)}
          </select>
        </FormField>
        <FormField label="Langue préférée" htmlFor="lf-langue-preferee" error={errors.langue_preferee}>
          <select
            id="lf-langue-preferee" className={errors.langue_preferee ? 'form-select is-invalid' : 'form-select'}
            aria-invalid={errors.langue_preferee ? true : undefined}
            value={v('langue_preferee')} onChange={(e) => setField('langue_preferee', e.target.value)}
          >
            {enumOptions(LANGUES_PREFEREES)}
          </select>
        </FormField>
        <div className="form-group fg-grow">
          <FormField label="Tags (séparés par des virgules)" htmlFor="lf-tags" error={errors.tags}>
            <Input
              id="lf-tags" invalid={!!errors.tags} value={v('tags')} onChange={(e) => setField('tags', e.target.value)}
              placeholder="ex: Régularisation 82-21, VIP" list="ld-tags"
            />
          </FormField>
          <datalist id="ld-tags">
            {tagOptions.map((t) => <option key={t.id} value={t.nom} />)}
          </datalist>
        </div>
      </div>
      {/* CAD144 — coopérative, comité industriel : un SECOND interlocuteur
          (co-associé, technicien). Champ libre, rien d'automatique : aucune
          relance ne lui part — le joindre reste un geste manuel. Le numéro
          est une PII (verrouillé sans `client_pii_voir`, comme le principal). */}
      <div className="form-row" data-testid="contact-secondaire">
        <FormField
          label="Contact secondaire (nom)" htmlFor="lf-contact-secondaire-nom"
          error={errors.contact_secondaire_nom}
        >
          <Input
            id="lf-contact-secondaire-nom" invalid={!!errors.contact_secondaire_nom}
            value={v('contact_secondaire_nom')}
            placeholder="ex : co-associé, technicien d’usine"
            onChange={(e) => setField('contact_secondaire_nom', e.target.value)}
          />
        </FormField>
        <FormField
          label="Contact secondaire (téléphone)" htmlFor="lf-contact-secondaire-tel"
          error={errors.contact_secondaire_telephone
            || (Array.isArray(erreursResume.contact_secondaire_telephone)
              ? erreursResume.contact_secondaire_telephone[0]
              : erreursResume.contact_secondaire_telephone)}
        >
          <ValeurLue texte={piiMasked ? 'Masqué' : telLu(v('contact_secondaire_telephone'))}>
            <Input
              id="lf-contact-secondaire-tel" type="tel" invalid={!!errors.contact_secondaire_telephone}
              value={v('contact_secondaire_telephone')} disabled={piiMasked}
              title={piiMasked
                ? 'Coordonnées masquées — votre rôle ne permet pas de voir/modifier les données personnelles.'
                : undefined}
              onChange={(e) => setField('contact_secondaire_telephone', e.target.value)}
            />
          </ValeurLue>
        </FormField>
        <p className="w-full text-xs text-muted-foreground">
          Aucune relance automatique n’est adressée à ce contact : le joindre reste un geste manuel.
        </p>
        {suggereTag && (
          <div className="w-full text-xs" data-testid="suggestion-tag-decision">
            <Button type="button" variant="ghost" size="sm"
                    onClick={() => setField('tags', [String(v('tags')).trim(), TAG_DECISION_A_PLUSIEURS]
                      .filter(Boolean).join(', '))}>
              {`Ajouter l’étiquette « ${TAG_DECISION_A_PLUSIEURS} »`}
            </Button>
          </div>
        )}
        {state.mode === 'edit' && state.leadId != null && aSecondaire && (
          <>
          {devisRates && (
            <NonCharge quoi="les devis envoyés" onReessayer={() => setEssaiDevis((n) => n + 1)} />
          )}
          <ResumeAssocie
            leadId={state.leadId} devis={devisEnvoyes}
            erreurs={erreursResume} setErreurs={setErreursResume}
          />
          </>
        )}
      </div>
      {/* CAD150 — `contact_preference` était déjà suivie (TRACKED_KEYS,
          SECTION_FIELDS.pipeline) : il ne lui manquait que son contrôle. Posée
          par le site OU à l'appel (« ne m'appelez pas, écrivez-moi »), elle
          change le CANAL des touches (CAD32). */}
      <div className="form-row">
        <FormField label="Préférence de contact" htmlFor="lf-contact-preference" error={errors.contact_preference}>
          <select
            id="lf-contact-preference"
            className={errors.contact_preference ? 'form-select is-invalid' : 'form-select'}
            aria-invalid={errors.contact_preference ? true : undefined}
            value={v('contact_preference')} onChange={(e) => setField('contact_preference', e.target.value)}
          >
            {enumOptions(CONTACT_PREFERENCES)}
          </select>
        </FormField>
      </div>
      {/* QW3 — préférence de contact explicite (posée par le site/webhook). */}
      {getField(state, 'contact_preference') === 'phone_ok' && (
        <div className="form-row">
          <span
            className="kb-badge-rappel rounded-full bg-info/15 px-1.5 py-0.5 text-info"
            title="Le client a demandé à être rappelé par téléphone"
          >
            ☎ Rappel demandé
          </span>
        </div>
      )}
      <div className="form-row">
        {/* « Perdu ? » — drapeau indépendant de l'étape (perdu à n'importe
            quelle étape). */}
        <div className="form-group" style={{ alignSelf: 'flex-end' }}>
          <label className="pdf-toggle">
            <input type="checkbox" checked={perdu} onChange={(e) => setField('perdu', e.target.checked)} />
            <span>Perdu ?</span>
          </label>
        </div>
        {/* MRY9/MRY15 — distinct de `perdu` : une demande explicite de la
            personne, jamais une conséquence automatique d'un statut. Bloque
            tout futur démarrage/relance de cadence (garde MRY6/MRY9). */}
        <div className="form-group" style={{ alignSelf: 'flex-end' }}>
          <label className="pdf-toggle">
            <input
              type="checkbox" checked={neplusContacter}
              // Sur une fiche existante, même confirmation et même « Annuler » que le menu ;
              // à la création il n'y a encore aucune relance à annuler.
              onChange={(e) => (refData.onOpposition
                ? refData.onOpposition(e.target.checked)
                : setField('ne_plus_contacter', e.target.checked))}
            />
            <span>Ne plus contacter</span>
          </label>
        </div>
        {perdu && (
          <div className="form-group fg-grow">
            <FormField
              label="Motif de perte" required htmlFor="lf-motif-perte"
              error={errors.motif_perte} errorKind="required"
            >
              <Input
                id="lf-motif-perte" invalid={!!errors.motif_perte}
                value={v('motif_perte')} onChange={(e) => setField('motif_perte', e.target.value)}
                list="ld-motifs"
              />
              <datalist id="ld-motifs">
                {motifOptions.map((m) => <option key={m.id} value={m.nom} />)}
              </datalist>
            </FormField>
          </div>
        )}
      </div>
    </>
  )
}
