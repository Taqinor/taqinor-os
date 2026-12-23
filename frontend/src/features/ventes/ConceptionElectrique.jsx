import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, Download, RefreshCw } from 'lucide-react'
import ventesApi from '../../api/ventesApi'
import {
  Badge, Button, Input, Label, Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue, Spinner, toast,
} from '../../ui'
import { frenchError } from '../../lib/frenchError'
import { messageErreurBlob, openPdfBlob } from '../../utils/pdfBlob'
import { downloadBlob, filenameFromResponse } from '../../utils/downloadBlob'
// VX120 — même garde que le QR TOTP : un SVG rendu CÔTÉ SERVEUR (planche
// PV40 `schema_unifilaire_devis`) ne s'injecte QUE si `isTrustedSvg` le juge
// sûr (aucun `<script`, gestionnaire `on...=`, ou `javascript:`).
import { renderTrustedSvg } from '../../lib/trustedSvg'
import { SchemaEnBlocs } from '../calepinage/SchemaUnifilairePanel'
import { planDepuisDocument } from '../calepinage/SchemaUnifilairePanel.helpers'

/* ============================================================================
   PV43 — Panneau « Conception électrique » de la fiche devis.
   ----------------------------------------------------------------------------
   Rend l'étude électrique agrégée (PV41 — `apps.ventes.electrical_service`) en
   lecture depuis `GET .../conception-electrique/` (calcule au vol si absente),
   et la RECALCULE via le MÊME endpoint en `POST` avec des surcharges
   (`dc_m`/`ac_m`/`phases`) saisies dans un petit formulaire — jamais un
   deuxième chemin de calcul. La planche « schéma unifilaire » (PV40) est
   récupérée en SVG inline (`?format=json`) pour l'aperçu, et en PDF (blob)
   pour le téléchargement. Aucun prix, aucune marge : le moteur électrique n'en
   connaît aucun (règle du dépôt) — ce panneau ne rend que ce que le contrat
   partagé `apps/ventes/contract_samples/conception_electrique.json` porte.
   ========================================================================== */

// Repris de `apps/ventes/electrical_service.py` (DC_M_MINIMUM /
// DC_M_PAR_CHAINE) — UNIQUEMENT pour préremplir le formulaire avant la
// première réponse serveur ; la valeur AFFICHÉE vient toujours de
// `design.parametres.dc_m`, jamais de ce calcul recopié.
const DC_M_MINIMUM = 10
const DC_M_PAR_CHAINE = 20
const AC_M_DEFAUT = 15

function defaultDcM(nStrings) {
  return Math.max(DC_M_MINIMUM, (nStrings || 0) * DC_M_PAR_CHAINE)
}

// ACAL165 — provenance des grandeurs de site de l'étude (`design.source_entree`,
// contrat `conception_electrique.json`) : surcharge du devis, calepinage lié,
// ou forfait du noyau. Une étude rangée avant ACAL165 ne la porte pas : rien
// n'est affiché plutôt qu'une provenance supposée.
const LIBELLES_SOURCE = {
  calepinage: 'calepinage lié',
  surcharge: 'saisie sur ce devis',
  defaut: 'forfait par défaut',
}
const GRANDEURS_SOURCE = [
  ['temperatures', 'Températures'],
  ['longueurs', 'Longueurs de liaison'],
  ['regime', 'Régime de neutre'],
]

// LOT 6 — le schéma de la fiche devis est celui du calepinage (`SchemaEnBlocs`), lu sur l'enveloppe
// `schema_electrique = {options: {sans_batterie, avec_batterie}}` de la même réponse : un dessin par option.
// L'option « avec batterie » d'abord ; une option à `null` n'a pas de bouton (jamais le dessin de l'autre).
const OPTIONS_SCHEMA = [['avec_batterie', 'Avec batterie'], ['sans_batterie', 'Sans batterie']]

function PlancheSchemaDevis({ enveloppe }) {
  const [option, setOption] = useState(null)
  const options = OPTIONS_SCHEMA.filter(([cle]) => enveloppe?.options?.[cle])
  const choisie = (options.find(([cle]) => cle === option) ?? options[0])?.[0] ?? null
  const doc = choisie ? enveloppe.options[choisie] : null
  const plan = useMemo(() => planDepuisDocument(doc), [doc])
  if (!plan) return <p className="text-xs text-muted-foreground">Schéma indisponible.</p>
  return (
    <div className="space-y-2" data-testid="schema-electrique-devis">
      {options.length > 1 && (
        <div role="group" aria-label="Option du schéma" className="flex gap-1.5">
          {options.map(([cle, libelle]) => (
            <Button key={cle} type="button" size="sm" variant={cle === choisie ? 'default' : 'outline'}
              aria-pressed={cle === choisie} onClick={() => setOption(cle)}>
              {libelle}
            </Button>
          ))}
        </div>
      )}
      <div className="csch-devis" role="group" aria-label="Schéma électrique">
        <SchemaEnBlocs plan={plan}
          coteReseau={doc.cote_reseau?.motif ? { texte: doc.cote_reseau.motif, onOuvrir: null } : null} />
      </div>
      {/* D-ACAL-158 — la phrase du serveur quand le client ne voit pas le schéma de CETTE option (fiche ERP seulement). */}
      {enveloppe?.avis_client?.[choisie] && (
        <p className="text-xs text-muted-foreground">{enveloppe.avis_client[choisie]}</p>
      )}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" data-testid="schema-electrique-legende">
        {plan.legende.map((l) => (
          <li key={l.cle} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-[3px] w-5 rounded bg-muted-foreground"
              style={l.couleur ? { background: l.couleur } : undefined} />
            {l.libelle}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function ConceptionElectrique({ devisId }) {
  const [design, setDesign] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [recalculating, setRecalculating] = useState(false)
  const [svg, setSvg] = useState(null)
  const [schemaElectrique, setSchemaElectrique] = useState(null)
  const [svgLoading, setSvgLoading] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [clientPdfBusy, setClientPdfBusy] = useState(false)
  const [dcM, setDcM] = useState('')
  const [acM, setAcM] = useState(String(AC_M_DEFAUT))
  const [phases, setPhases] = useState('1')
  const [longueursRetenues, setLongueursRetenues] = useState([])

  // Le retour de promesse permet à `handleRecalculer` d'attendre le rechargement
  // du schéma après un recalcul (setSvgLoading géré par l'appelant : effet ou
  // handler, jamais deux fois pour le même appel).
  const chargerSchema = useCallback(() => ventesApi.getSchemaUnifilaireDevis(devisId)
    .then((res) => {
      setSvg(res.data?.svg || null)
      setSchemaElectrique(res.data?.schema_electrique ?? null)
    })
    .catch(() => { setSvg(null); setSchemaElectrique(null) })
    .finally(() => setSvgLoading(false)), [devisId])

  useEffect(() => {
    let cancelled = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- amorçage du chargement, aucune cascade (comme PdfCanvas.jsx) (D-ENF22)
    setLoading(true)
    setError(null)
    ventesApi.getConceptionElectrique(devisId)
      .then((res) => {
        if (cancelled) return
        const data = res.data
        setDesign(data)
        setDcM(String(data?.parametres?.dc_m ?? defaultDcM(data?.chaines?.length)))
        setAcM(String(data?.parametres?.ac_m ?? AC_M_DEFAUT))
        setPhases(String(data?.parametres?.phases ?? 1))
      })
      .catch((err) => {
        if (!cancelled) setError(frenchError(err, "Étude électrique indisponible."))
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [devisId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- amorçage du chargement, aucune cascade (comme PdfCanvas.jsx) (D-ENF22)
    setSvgLoading(true)
    chargerSchema()
  }, [devisId, chargerSchema])

  const handleRecalculer = async (e) => {
    e.preventDefault()
    setRecalculating(true)
    try {
      // ACAL165 — des longueurs LUES (calepinage lié ou forfait) et non
      // retouchées ne sont pas renvoyées comme une surcharge : le serveur
      // garde leur provenance. Une surcharge déjà posée est toujours renvoyée.
      const servies = design?.parametres || {}
      const dejaSurcharge = design?.source_entree?.longueurs === 'surcharge'
      // Vide, 0 ou négatif : pas une longueur, donc pas une saisie. Le serveur
      // prend celle du calepinage lié ou le forfait, et l'écran le DIT.
      const saisie = (v) => Number(v) > 0
      const inchangees = !dejaSurcharge
        && (!saisie(dcM) || Number(dcM) === servies.dc_m)
        && (!saisie(acM) || Number(acM) === servies.ac_m)
      const overrides = {
        dc_m: !saisie(dcM) || inchangees ? undefined : Number(dcM),
        ac_m: !saisie(acM) || inchangees ? undefined : Number(acM),
        phases: Number(phases),
      }
      const res = await ventesApi.recalculerConceptionElectrique(devisId, overrides)
      setDesign(res.data)
      const retenues = res.data?.parametres || {}
      setLongueursRetenues([
        ['Liaison DC (m)', dcM, retenues.dc_m, setDcM],
        ['Liaison AC (m)', acM, retenues.ac_m, setAcM],
      ].filter(([, tapee, retenue]) => !saisie(tapee) && retenue != null)
        .map(([champ, , retenue, poser]) => {
          poser(String(retenue))
          return `${champ} : longueur absente ou nulle, ${String(retenue).replace('.', ',')} m retenus (calepinage lié ou forfait). Saisissez la longueur réelle.`
        }))
      setError(null)
      setSvgLoading(true)
      await chargerSchema()
      toast.success('Étude électrique recalculée.')
    } catch (err) {
      toast.error(frenchError(err, 'Recalcul impossible.'))
    } finally {
      setRecalculating(false)
    }
  }

  const handleTelechargerPdf = async () => {
    setPdfBusy(true)
    try {
      const res = await ventesApi.getSchemaUnifilairePdf(devisId)
      openPdfBlob(res.data, filenameFromResponse(res, `schema-unifilaire-${devisId}.pdf`))
    } catch {
      toast.error('PDF du schéma unifilaire indisponible.')
    } finally {
      setPdfBusy(false)
    }
  }

  // Fondateur 03/12/2026 (« give me and Meryem the possibility to download
  // the schema electric if someone does not find it so we can send it
  // directly ») — le schéma que la PAGE du devis montre au client, en un
  // fichier à lui envoyer : mêmes options, même niveau de détail que son
  // lien. Le serveur dit pourquoi quand la page n'en montre aucun.
  const handleSchemaPourLeClient = async () => {
    setClientPdfBusy(true)
    try {
      const res = await ventesApi.getSchemaElectriqueClientPdf(devisId)
      downloadBlob(res.data, filenameFromResponse(res, `schema-electrique-${devisId}.pdf`))
    } catch (err) {
      toast.error(await messageErreurBlob(err, {
        fallback: 'Schéma pour le client indisponible.',
        forbidden: 'Accès refusé : vous n\'avez pas la permission de télécharger ce schéma.',
      }))
    } finally {
      setClientPdfBusy(false)
    }
  }

  if (loading) {
    return <p className="text-xs text-muted-foreground">Chargement de l'étude électrique…</p>
  }
  if (error && !design) {
    return <p className="text-sm text-destructive">{error}</p>
  }
  if (!design) return null

  const chaines = design.chaines || []
  const conformite = design.conformite || { conforme: true, bloquants: [], alertes: [] }
  const sourceEntree = design.source_entree || null

  return (
    <div className="space-y-4">
      {/* Résumé de conformité */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          {conformite.conforme && conformite.alertes.length > 0 ? (
            /* « Conforme » = aucun bloquant, mais les alertes servies sont réelles : le badge ne dit pas « tout va bien ». */
            <Badge tone="warning" data-testid="conception-conformite-badge">
              <AlertTriangle className="size-3" aria-hidden="true" />
              {`Conforme · ${conformite.alertes.length} ${conformite.alertes.length > 1 ? 'points' : 'point'} à regarder`}
            </Badge>
          ) : conformite.conforme ? (
            <Badge tone="success" data-testid="conception-conformite-badge">
              <Check className="size-3" aria-hidden="true" />
              Conforme
            </Badge>
          ) : (
            <Badge tone="danger" data-testid="conception-conformite-badge">
              <AlertTriangle className="size-3" aria-hidden="true" />
              Non conforme
            </Badge>
          )}
          {design.ratio_dc_ac != null && (
            <span className="text-xs text-muted-foreground">
              Ratio DC/AC : {design.ratio_dc_ac}
            </span>
          )}
        </div>
        {conformite.bloquants.length > 0 && (
          <ul className="space-y-0.5 text-sm text-destructive">
            {conformite.bloquants.map((b, i) => <li key={i}>{b}</li>)}
          </ul>
        )}
        {conformite.alertes.length > 0 && (
          <ul className="space-y-0.5 text-sm text-warning">
            {conformite.alertes.map((a, i) => <li key={i}>{a}</li>)}
          </ul>
        )}
      </div>

      {/* ACAL165 — d'où viennent les grandeurs de site de l'étude. */}
      {sourceEntree && (
        <p className="text-xs text-muted-foreground" data-testid="conception-source-entree">
          {GRANDEURS_SOURCE.map(([cle, libelle], i) => (
            <span key={cle}>
              {i > 0 && ' · '}
              {libelle} : {LIBELLES_SOURCE[sourceEntree[cle]] || 'non précisé'}
            </span>
          ))}
        </p>
      )}

      {/* Chaînes par MPPT */}
      <div className="overflow-x-auto">
        {chaines.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune chaîne calculée.</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Pan</th>
                <th>MPPT</th>
                <th>Modules</th>
                <th>Vmp froid</th>
                <th>Voc froid</th>
                <th>Vmp chaud</th>
                <th>Conforme</th>
              </tr>
            </thead>
            <tbody>
              {chaines.map((c, i) => (
                <tr key={i}>
                  <td>{c.pan}</td>
                  <td>{c.mppt}</td>
                  <td>{c.nb_modules}</td>
                  <td>{c.vmp_froid_v} V</td>
                  <td>{c.voc_froid_v} V</td>
                  <td>{c.vmp_chaud_v} V</td>
                  <td>
                    {c.conforme
                      ? <Check className="size-3.5 text-success" aria-hidden="true" />
                      : <AlertTriangle className="size-3.5 text-destructive" aria-hidden="true" />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Aperçu du schéma unifilaire */}
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">Schéma électrique</p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              size="sm" variant="outline" onClick={handleSchemaPourLeClient}
              disabled={clientPdfBusy}
              title="Le schéma de la page du client, en PDF à lui envoyer"
            >
              {clientPdfBusy ? <Spinner className="size-3.5" /> : <Download className="size-3.5" aria-hidden="true" />}
              Schéma pour le client (PDF)
            </Button>
            <Button size="sm" variant="outline" onClick={handleTelechargerPdf} disabled={pdfBusy}>
              {pdfBusy ? <Spinner className="size-3.5" /> : <Download className="size-3.5" aria-hidden="true" />}
              Télécharger le PDF
            </Button>
          </div>
        </div>
        {svgLoading ? (
          <p className="text-xs text-muted-foreground">Chargement du schéma…</p>
        ) : schemaElectrique ? (
          <PlancheSchemaDevis enveloppe={schemaElectrique} />
        ) : renderTrustedSvg(svg) ? (
          <div
            role="img"
            aria-label="Schéma unifilaire"
            className="max-w-2xl rounded border border-border p-2 [&_svg]:h-auto [&_svg]:max-w-full"
            dangerouslySetInnerHTML={renderTrustedSvg(svg)}
          />
        ) : (
          <p className="text-xs text-muted-foreground">Schéma indisponible.</p>
        )}
      </div>

      {longueursRetenues.length > 0 && (
        <ul className="space-y-0.5 text-sm text-warning" role="status" data-testid="conception-longueurs-retenues">
          {longueursRetenues.map((phrase) => <li key={phrase}>{phrase}</li>)}
        </ul>
      )}

      {/* Surcharges + recalcul */}
      <form noValidate onSubmit={handleRecalculer} className="flex flex-wrap items-end gap-3">
        <div>
          <Label htmlFor={`ce-dcm-${devisId}`}>Liaison DC (m)</Label>
          <Input
            id={`ce-dcm-${devisId}`} type="number" min="0" step="any"
            className="w-28"
            value={dcM} onChange={(e) => setDcM(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={`ce-acm-${devisId}`}>Liaison AC (m)</Label>
          <Input
            id={`ce-acm-${devisId}`} type="number" min="0" step="any"
            className="w-28"
            value={acM} onChange={(e) => setAcM(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={`ce-phases-${devisId}`}>Phases</Label>
          <Select value={phases} onValueChange={setPhases}>
            <SelectTrigger id={`ce-phases-${devisId}`} className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Monophasé</SelectItem>
              <SelectItem value="3">Triphasé</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" size="sm" disabled={recalculating}>
          {recalculating ? <Spinner className="size-3.5" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
          Recalculer
        </Button>
      </form>
    </div>
  )
}
