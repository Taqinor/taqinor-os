// VT5 — Onglet « Visite » du rail contexte : les visites techniques du lead
// (peut y en avoir plusieurs — renvoyée « à refaire » = une nouvelle boucle
// sur la MÊME visite, jamais un doublon) + le bouton de création qui pré-
// remplit `lead` (c'est le « bouton de création depuis la fiche lead » de
// VT5). Aucune mesure/complétude n'est recalculée ici : la complétude
// `completude_pourcent` vient tels quels de `GET /visites/visites/resume/?lead=<id>` (AVIS13).
// VTA8 — l'onglet RESTE dans le CRM (c'est une lecture de la fiche lead) mais
// consomme `api/visitesApi` et lie vers l'app Visites (`/visites/:id`).
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import visitesApi from '../../../api/visitesApi'
import crmApi from '../../../api/crmApi'
import frenchError from '../../../lib/frenchError'
import { Button, Card, Spinner, Badge } from '../../../ui'
import { toast } from '../../../ui/confirm'
import { formatDate } from '../../../lib/format'
import MessageVisiteDialog from '../relances/MessageVisiteDialog'
import { montrerDateDeVisite } from '../../onboarding/priseEnMain/viser'
import PhraseExemple from '../../onboarding/priseEnMain/PhraseExemple'
import VisiteFaiteBouton from '../../visites/VisiteFaiteBouton'
import DevisFinalPropose from '../../visites/DevisFinalPropose'
import { STATUT_VISITE_LABEL } from '../../../pages/visites/visiteHelpers'

// AVIS13 — la plus récente d'abord : date prévue décroissante, puis id
// décroissant (une visite sans date passe après celles qui en ont une).
function trierVisitesRecentesDabord(visites) {
  return [...visites].sort((a, b) => {
    const da = a.date_prevue || ''
    const db = b.date_prevue || ''
    if (da !== db) return da < db ? 1 : -1
    return (b.id ?? 0) - (a.id ?? 0)
  })
}

// AVIS13 — créneau lisible « 09:30 · 60 min » (rien si pas d'heure).
function libelleCreneau(v) {
  if (!v?.heure_debut) return ''
  const heure = String(v.heure_debut).slice(0, 5)
  return v.duree_minutes ? `${heure} · ${v.duree_minutes} min` : heure
}

// AVIS11 — heure de fin « HH:MM » lue de `fin_prevue` ISO (heure locale
// telle que servie : on lit les 5 caractères après le « T », jamais le
// fuseau du navigateur).
function heureFin(iso) {
  const m = /T(\d{2}:\d{2})/.exec(iso || '')
  return m ? m[1] : ''
}

const TONE_STATUT = { validee: 'success', terminee: 'success', annulee: 'neutral' }

// AVIS11 — carte riche de la visite la plus récente : statut en TEXTE + pastille
// (jamais la couleur seule), créneau, technicien, complétude, photos, liens
// devis / chantier, bouton « Ouvrir la visite » (≥ 48 px). Chaque ligne est
// omise quand sa donnée manque : jamais « undefined ».
// AVIS54 — les quatre messages client de la visite (D-VIS-3), un toucher chacun.
const MESSAGES_VISITE = [
  ['confirmation', 'Confirmation'], ['rappel_veille', 'Rappel la veille'],
  ['en_route', 'En route'], ['compte_rendu', 'Compte rendu'],
]

function CarteVisiteRiche({ visite, ligne, onOuvrir, onMessage, repere, children }) {
  const statut = ligne?.statut_libelle ?? STATUT_VISITE_LABEL[visite.statut] ?? visite.statut
  const debut = visite.heure_debut ? String(visite.heure_debut).slice(0, 5) : ''
  const fin = heureFin(visite.fin_prevue)
  const technicien = visite.commercial?.nom_affiche ?? visite.commercial?.nom ?? ligne?.technicien?.nom
  const pourcent = visite.completude?.pourcent ?? ligne?.completude_pourcent
  const photos = ligne?.photos_count
  const liens = visite.liens ?? {}
  const devis = Array.isArray(liens.devis) ? liens.devis : []
  return (
    <Card className="space-y-2 p-3 text-sm" data-testid="visite-carte-riche">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">{statut}</span>
        <Badge tone={TONE_STATUT[visite.statut] ?? 'neutral'}>{statut}</Badge>
      </div>
      {visite.date_prevue && (
        <p>
          {formatDate(visite.date_prevue)}
          {debut && ` · ${debut}${fin ? `–${fin}` : ''}`}
        </p>
      )}
      {technicien && <p className="text-muted-foreground">Technicien : {technicien}</p>}
      {pourcent != null && <p>Complétude : {pourcent} %</p>}
      {photos != null && <p>{photos} {photos > 1 ? 'photos' : 'photo'}</p>}
      {(liens.chantier || devis.length > 0) && (
        <p className="text-xs text-muted-foreground">
          {liens.chantier?.reference && `Chantier ${liens.chantier.reference}`}
          {liens.chantier?.reference && devis.length > 0 && ' · '}
          {devis.length > 0 && `Devis ${devis.map((d) => d.reference).join(', ')}`}
        </p>
      )}
      {/* CADV134 / R2-11 — « Visite faite » DANS la carte de sa visite. */}
      {children}
      <Button type="button" className="min-h-12 w-full" onClick={onOuvrir} data-aide={repere}>
        Ouvrir la visite
      </Button>
      <div role="group" aria-label="Messages au client" className="space-y-1">
        <p className="text-xs font-semibold text-muted-foreground">Messages au client</p>
        <div className="grid grid-cols-2 gap-2">
          {MESSAGES_VISITE.map(([type, nom]) => (
            <Button key={type} type="button" variant="outline" className="min-h-12" onClick={() => onMessage(type)}>
              {nom}
            </Button>
          ))}
        </div>
      </div>
    </Card>
  )
}

export default function VisiteTab({ leadId, exemple, datePrevue, onConstat }) {
  const navigate = useNavigate()
  const [visites, setVisites] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [riche, setRiche] = useState(null)
  const [messageType, setMessageType] = useState(null)
  // T2-02 (b) — visite notée faite ICI : son encadré vit dans le bouton.
  const [constatIci, setConstatIci] = useState(null)
  const repere = exemple ? 'geste-terminer-visite' : undefined

  const load = useCallback(() => {
    if (!leadId) return
    setLoading(true)
    // AVIS13 — la forme courte « résumé » (statut_libelle, photos_count, créneau)
    // de `GET /visites/visites/resume/?lead=` : l'agrégat ne sert ni l'un ni l'autre.
    // Les listes du module Visites écartent la fiche d'exemple : ses visites se lisent par la fiche.
    const lecture = exemple
      ? crmApi.getLeadVisites(leadId).then((r) => ({ data: r.data?.visites }))
      : visitesApi.getVisitesResume({ lead: leadId })
    lecture
      .then((res) => {
        const d = res?.data
        const l = Array.isArray(d) ? d : (Array.isArray(d?.results) ? d.results : [])
        const triees = trierVisitesRecentesDabord(l)
        setVisites(triees)
        // AVIS11 — l'agrégat de la plus récente (liens, créneau, complétude) ;
        // un échec laisse seulement la liste, jamais un écran vide.
        if (triees[0]) {
          visitesApi.getVisite(triees[0].id)
            .then((res) => setRiche(res.data))
            .catch(() => setRiche(false)) // illisible : la ligne garde le repère
        } else setRiche(null)
      })
      .catch(() => toast.error('Impossible de charger les visites techniques.'))
      .finally(() => setLoading(false))
  }, [leadId, exemple])

  // `datePrevue` : la date posée sur la fiche crée la visite, on la relit.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial au montage (D-ENF22)
  useEffect(() => { load() }, [load, datePrevue])

  const apresConstat = (agregat) => {
    setConstatIci(agregat.id)
    if (exemple) onConstat?.() // Z34 — la fiche relit « Visite effectuée »
    setRiche(agregat)
    setVisites((liste) => liste.map((v) => (v.id === agregat.id ? {
      ...v, statut: agregat.statut, statut_libelle: STATUT_VISITE_LABEL[agregat.statut] ?? v.statut_libelle,
    } : v)))
  }

  const creerVisite = async () => {
    setCreating(true)
    try {
      const res = await visitesApi.createVisite({ lead: leadId })
      navigate(`/visites/${res.data.id}`)
    } catch (err) {
      // ENF11 : une visite déjà en place répond 409 (champ lead) — le message serveur s'affiche.
      toast.error(frenchError(err, 'Création de la visite impossible.'))
    } finally {
      setCreating(false)
    }
  }

  if (loading) return <Spinner />

  // T2-02 (b) — visite déjà faite (par un autre, un autre jour) dont le devis
  // attend encore sa coche : l'encadré est offert à qui PEUT cocher, ici, sans
  // passer par « Ouvrir la visite » (`devis_final_propose` servi par l'agrégat).
  const proposeDejaFaite = riche && constatIci !== riche.id
    && ['terminee', 'validee'].includes(riche.statut)
    && riche.devis_final_propose?.peut_cocher === true && !riche.devis_final_propose.deja_final
    ? riche.devis_final_propose : null

  return (
    <div className="space-y-3" data-testid="visite-tab">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Visite technique</h3>
        <Button type="button" size="sm" disabled={creating}
          onClick={exemple ? montrerDateDeVisite : creerVisite}
          data-aide={visites.length === 0 ? repere : undefined}>
          Planifier une visite
        </Button>
      </div>
      {riche && visites[0] && (
        <CarteVisiteRiche
          visite={riche} ligne={visites[0]}
          onOuvrir={() => navigate(`/visites/${riche.id}`)}
          onMessage={setMessageType}
          repere={repere}
        >
          {/* CADV134 — « Visite faite » en un geste, puis « Devis final » proposé ;
              R2-09 : la carte et la ligne prennent le statut renvoyé (sans
              recharger : un rechargement démonterait l'encadré « Devis final »). */}
          <VisiteFaiteBouton key={riche.id} visite={riche} onFait={apresConstat} />
          {proposeDejaFaite && <DevisFinalPropose key={proposeDejaFaite.devis_id} propose={proposeDejaFaite} />}
        </CarteVisiteRiche>
      )}
      {riche && (
        <MessageVisiteDialog
          leadId={leadId} visiteId={riche.id} type={messageType || 'confirmation'}
          open={messageType != null} onOpenChange={(o) => { if (!o) setMessageType(null) }}
        />
      )}
      {visites.length === 0 ? (
        exemple ? (
          <PhraseExemple>
            Commencez par la date : « Planifier une visite » vous y mène. Choisissez aujourd’hui, puis
            « Visite faite » paraît ici.
          </PhraseExemple>
        ) : <p className="text-sm text-muted-foreground">Aucune visite technique planifiée pour ce lead.</p>
      ) : (
        <ul className="space-y-2">
          {visites.map((v, i) => (
            <li key={v.id}>
              <Card
                data-aide={riche === false && i === 0 ? repere : undefined}
                className="cursor-pointer p-3 text-sm hover:border-primary/50"
                onClick={() => navigate(`/visites/${v.id}`)}
              >
                <div className="flex items-center justify-between gap-2">
                  <span>{v.statut_libelle ?? STATUT_VISITE_LABEL[v.statut] ?? v.statut}</span>
                  <Badge tone={v.completude_pourcent === 100 ? 'success' : 'neutral'}>
                    {v.completude_pourcent != null ? `${v.completude_pourcent} % complète` : 'Complétude inconnue'}
                  </Badge>
                </div>
                {v.date_prevue && (
                  <p className="mt-1 text-xs text-muted-foreground" data-testid="visite-ligne-date">
                    Prévue le {formatDate(v.date_prevue)}
                    {libelleCreneau(v) && ` · ${libelleCreneau(v)}`}
                    {v.technicien?.nom && ` · ${v.technicien.nom}`}
                  </p>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
