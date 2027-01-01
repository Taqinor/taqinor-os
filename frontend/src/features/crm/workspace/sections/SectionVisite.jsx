// VISCAD5 (fondateur 15/09/2026) — « la visite technique devient une étape du
// suivi commercial » : cette section montre désormais le VRAI module visites
// (apps/visites, via `crmApi.getLeadVisites`) en contenu PRINCIPAL, avec le
// même bouton « Planifier la visite technique » que le panneau de coaching de
// la cadence (`PlanifierVisiteModal`, partagé — un seul appel serveur). Les
// anciens champs manuels (visite_prevue_le/visite_effectuee/visite_notes)
// restent EN PLACE (toujours fonctionnels) mais visuellement SECONDAIRES ;
// `AppointmentBooker` (RDV général, satellite historique) passe sous une
// disclosure repliée — conservé, jamais supprimé.
import { useCallback, useEffect, useState } from 'react'
import { Link, useInRouterContext } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import {
  FormField, Input, Button, Badge, Spinner,
} from '../../../../ui'
import { formatDate } from '../../../../lib/format'
import { getField, leadOppose } from '../draftCore'
import crmApi from '../../../../api/crmApi'
import NonCharge from '../NonCharge'
import PlanifierVisiteModal from '../../relances/PlanifierVisiteModal'
import { montrerDateDeVisite } from '../../../onboarding/priseEnMain/viser'
import PhraseExemple from '../../../onboarding/priseEnMain/PhraseExemple'
import { STATUT_VISITE_TONE } from '../../relances/visiteGuidance'
import AppointmentBooker from '../../../../pages/crm/leads/AppointmentBooker'
import ValeurLue from '../ValeurLue'
import { dateLue } from '../lectureValeur'

// AVIS334 — créneau « 09:00–10:00 » lu de `heure_debut` + `duree_minutes` (contrat
// `lead_visites`) ; l'heure seule sans durée ; rien sans heure.
function creneau(v) {
  if (!v.heure_debut) return ''
  const debut = String(v.heure_debut).slice(0, 5)
  if (!v.duree_minutes) return debut
  const [h, m] = debut.split(':').map(Number)
  const fin = (h * 60 + m + v.duree_minutes) % 1440
  const p = (n) => String(n).padStart(2, '0')
  return `${debut}–${p(Math.floor(fin / 60))}:${p(fin % 60)}`
}

// Lien SPA quand un routeur est monté, `<a>` simple sinon (tests isolés).
function LienVisite({ to, className, children }) {
  const routeur = useInRouterContext()
  return routeur
    ? <Link to={to} className={className}>{children}</Link>
    : <a href={to} className={className}>{children}</a>
}

export default function SectionVisite({ state, setField, errors = {}, mode, refData = {} }) {
  const v = (k) => getField(state, k) ?? ''
  const visiteEffectuee = !!getField(state, 'visite_effectuee')
  const { leadId } = refData
  const exemple = !!state.server?.exemple
  // Une date posée sur la fiche crée ou déplace la visite : la liste se relit après l'enregistrement.
  const datePrevue = state.server?.visite_prevue_le ?? null
  // Z34 — sur l'exemple, le bouton mène à la date : l'indice dit alors quoi y faire.
  const aFaire = state.server?.visite_effectuee ? '' : datePrevue
    ? 'Date gardée. Notez maintenant la visite depuis l’onglet « Visite ». '
    : 'Choisissez la date d’aujourd’hui : elle s’enregistre toute seule. '
  const indiceExemple = aFaire
    ? <PhraseExemple>{aFaire}Rien n’est réellement planifié.</PhraseExemple>
    : 'Fiche d’exemple : rien n’est réellement planifié.'

  const [visites, setVisites] = useState([])
  // CAD123 — textes du SERVEUR (contrat `lead_visites`) : la règle « la
  // visite se propose après le devis » et son rappel juridique (CAD122),
  // deux chaînes vides dès qu'un devis est parti. On AVERTIT, on ne bloque
  // jamais : le bouton « Planifier » reste actif.
  const [avertissement, setAvertissement] = useState({ texte: '', juridique: '' })
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState(false)
  const [planifierOuvert, setPlanifierOuvert] = useState(false)

  const charger = useCallback(() => {
    if (!leadId) return
    setLoading(true)
    setErreur(false)
    // Garde défensive — voir `CadenceFrise.jsx` (même raison) : plusieurs
    // suites de tests existantes mockent `crmApi` sans encore connaître
    // `getLeadVisites` ; un appel direct y lèverait une TypeError synchrone
    // au montage de CETTE section, au lieu du même repli « indisponible »
    // qu'un échec réseau.
    const requete = typeof crmApi.getLeadVisites === 'function'
      ? crmApi.getLeadVisites(leadId)
      : Promise.reject(new Error('getLeadVisites indisponible'))
    requete
      .then((r) => {
        setVisites(r.data?.visites ?? [])
        setAvertissement({
          texte: r.data?.avertissement_sans_devis ?? '',
          juridique: r.data?.rappel_juridique ?? '',
        })
      })
      .catch(() => setErreur(true))
      .finally(() => setLoading(false))
  }, [leadId])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial au montage, même patron que VisiteTab.jsx (D-ENF22)
  useEffect(() => { charger() }, [charger, datePrevue])

  return (
    <>
      {mode === 'edit' && leadId != null && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-medium">Visites techniques</h4>
            <Button type="button" size="sm"
              onClick={exemple ? montrerDateDeVisite : () => setPlanifierOuvert(true)}>
              <MapPin className="size-3.5" /> Planifier la visite technique
            </Button>
          </div>
          {avertissement.texte && (
            <div
              role="note"
              data-testid="visite-sans-devis"
              className="rounded-md border border-warning/40 bg-warning/10 p-2 text-xs"
            >
              <p className="font-medium text-warning-text">{avertissement.texte}</p>
              {avertissement.juridique && (
                <p className="mt-1 text-muted-foreground">{avertissement.juridique}</p>
              )}
            </div>
          )}
          {loading ? (
            <Spinner className="size-3.5" />
          ) : erreur ? (
            <NonCharge quoi="visites" onReessayer={charger} />
          ) : visites.length === 0 ? (
            <p className="text-xs text-muted-foreground">Aucune visite technique planifiée pour ce lead.</p>
          ) : (
            <ul className="flex flex-col gap-1.5" data-testid="section-visite-liste">
              {visites.map((visite) => (
                <li key={visite.id} data-testid="section-visite-row">
                  <LienVisite
                    to={visite.url || `/visites/${visite.id}`}
                    className="flex flex-wrap items-center gap-1.5 rounded-md border border-border p-2 text-sm hover:bg-muted"
                  >
                    <Badge tone={STATUT_VISITE_TONE[visite.statut] ?? 'neutral'}>
                      {visite.statut_libelle ?? visite.statut}
                    </Badge>
                    {visite.date_prevue && (
                      <span className="text-muted-foreground">Prévue le {formatDate(visite.date_prevue)}</span>
                    )}
                    {creneau(visite) && (
                      <span className="text-muted-foreground">· {creneau(visite)}</span>
                    )}
                    {visite.commercial_nom && (
                      <span className="text-muted-foreground">· {visite.commercial_nom}</span>
                    )}
                    {visite.retour_disponible && visite.notes && (
                      <span className="w-full text-xs text-muted-foreground">— {visite.notes}</span>
                    )}
                  </LienVisite>
                </li>
              ))}
            </ul>
          )}
          <PlanifierVisiteModal
            leadId={leadId}
            open={planifierOuvert}
            onOpenChange={setPlanifierOuvert}
            onPlanifie={charger}
          />
        </div>
      )}
      {/* Champs manuels historiques — conservés fonctionnels (édition
          directe possible, ex. reprise d'une visite tenue hors ERP) mais
          visuellement SECONDAIRES : la liste ci-dessus est désormais la
          source principale. Libellés INCHANGÉS (fieldLabels.js les référence
          par leur texte exact — les garder identiques évite toute
          divergence avec le message d'erreur qui les nomme). */}
      <p className="mt-3 text-xs font-medium text-muted-foreground">Champs manuels (repli)</p>
      <div className="form-row">
        <FormField
          label="Visite prévue le" htmlFor="lf-visite-prevue" error={errors.visite_prevue_le}
          hint={exemple ? indiceExemple : undefined}
        >
          <ValeurLue texte={dateLue(v('visite_prevue_le'))}>
            <Input
              id="lf-visite-prevue" type="date" invalid={!!errors.visite_prevue_le}
              data-aide={exemple ? 'geste-planifier-visite' : undefined}
              aria-describedby={exemple ? 'lf-visite-prevue-hint' : undefined}
              value={v('visite_prevue_le')} onChange={(e) => setField('visite_prevue_le', e.target.value)}
            />
          </ValeurLue>
        </FormField>
        <div className="form-group" style={{ alignSelf: 'flex-end' }}>
          <label className="pdf-toggle">
            <input
              id="lf-visite-effectuee" data-field-anchor="lf-visite-effectuee"
              type="checkbox" checked={visiteEffectuee} disabled={exemple}
              onChange={(e) => setField('visite_effectuee', e.target.checked)}
            />
            <span>Visite effectuée</span>
          </label>
          {exemple && (
            <p className="m-0 mt-1 text-xs text-muted-foreground">Se coche quand la visite est notée faite, onglet « Visite ».</p>
          )}
        </div>
        <div className="form-group fg-grow">
          <FormField label="Notes de visite" htmlFor="lf-visite-notes" error={errors.visite_notes}>
            <Input
              id="lf-visite-notes" invalid={!!errors.visite_notes}
              value={v('visite_notes')} onChange={(e) => setField('visite_notes', e.target.value)}
            />
          </FormField>
        </div>
      </div>
      {/* QJ20 — RDV général (satellite historique, conservé fonctionnel) :
          replié par défaut, la visite TECHNIQUE se planifie désormais
          ci-dessus via le vrai module visites. */}
      {mode === 'edit' && leadId != null && (
        <details className="mt-3 rounded-lg border border-border">
          <summary className="cursor-pointer select-none px-3 py-2 text-sm font-medium">
            Autre rendez-vous (RDV général)
          </summary>
          <div className="border-t border-border p-3">
            <p className="mb-2 text-xs text-muted-foreground">
              Un rendez-vous qui n’est pas une visite technique (appel, passage, signature).
            </p>
            <AppointmentBooker leadId={leadId} oppose={leadOppose(state)} />
          </div>
        </details>
      )}
    </>
  )
}
