import { useEffect, useId, useState } from 'react'
import { useSelector } from 'react-redux'
import { Inbox, Plus, Trash2 } from 'lucide-react'
import automationApi from '../../api/automationApi'
import fetchAllPages from '../../utils/fetchAllPages'
import {
  Badge, Button, Card, Checkbox, EmptyState, Input, Label, Select, SelectTrigger, SelectValue,
  SelectContent, SelectItem, Spinner, toast,
} from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { useConfirmDialog } from '../../ui/confirm'
import { formatMAD } from '../../lib/format'
import useVue from './useVue'
import { EchecChargement } from './commun'
import {
  SOURCE_LABELS, CASE_TACTILE, CHAMPS_COMMUNS, CIBLE_TELEPHONE, aUnMontant, cleDe, ecritDe, jourEnMots, nomDe, titreDe,
} from './mots'

/* Onglet « Mes demandes » : où en est chacune de MES demandes (`?vue=mes_demandes`),
   et « Nouvelle demande » (demande libre WIR62 / XKB2). Les demandes libres se
   décident dans « À décider », comme les autres. */

const toutes = (appel) => fetchAllPages((page, extra) => appel({ page, ...extra }).then((r) => r.data))
const liste = (rows) => (Array.isArray(rows) ? rows : (rows?.results ?? []))

// L'état en une phrase ; un nom ou une date non servis ne s'écrivent pas.
function phraseEtat(r) {
  const par = nomDe(r.decide_par)
  const suite = (debut) => [
    [debut, par && `par ${par}`].filter(Boolean).join(' '),
    nomDe(r.au_nom_de) && `au nom de ${nomDe(r.au_nom_de)}`,
    jourEnMots(r.decide_le),
  ].filter(Boolean).join(', ')
  if (r.etat === 'approuvee') return suite('Approuvée')
  if (r.etat === 'refusee') return suite('Refusée')
  if (r.etat === 'complement') return suite('Complément demandé')
  if (r.etat !== 'en_attente') return ''
  const attend = (r.attend || []).map(nomDe).filter(Boolean)
  return attend.length
    ? `En attente · attend la décision de ${attend.join(', ')}`
    : 'En attente'
}

// Un champ de la demande : son nom en clair, et la saisie qui lui va.
function Champ({ cle, valeur, requis, onChange }) {
  const id = useId()
  const commun = CHAMPS_COMMUNS[cle]
  const libelle = commun?.libelle || cle.charAt(0).toUpperCase() + cle.slice(1)
  return (
    <div>
      <Label htmlFor={id} required={requis}>{libelle}</Label>
      <Input id={id} {...commun?.saisie} value={valeur ?? ''} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

// Les champs d'un type, obligatoires d'abord ; un champ masqué ne se demande pas.
function champsDe(type) {
  const reglages = type?.champs_config || {}
  const requis = new Set([...(type?.champs_requis || []),
    ...Object.keys(reglages).filter((c) => reglages[c] === 'requis')])
  const autres = [...(type?.champs_optionnels || []),
    ...Object.keys(reglages).filter((c) => reglages[c] === 'optionnel')]
  return [...new Set([...requis, ...autres])]
    .filter((c) => requis.has(c) || reglages[c] !== 'masque')
    .map((cle) => ({ cle, requis: requis.has(cle) }))
}

// (a) Soumettre une demande libre ; les types sont ceux de la société.
function NouvelleDemande({ onFermer, onEnvoyee }) {
  const [types, setTypes] = useState(null)
  const [echec, setEchec] = useState(false)
  const [demTypeId, setDemTypeId] = useState('')
  const [demValues, setDemValues] = useState({})
  const [fichier, setFichier] = useState()
  const idFichier = useId()
  const [busy, setBusy] = useState(false)

  const charger = () => toutes(automationApi.getApprovalRequestTypes)
    .then((t) => { setTypes(liste(t)); setEchec(false) })
    .catch(() => setEchec(true))
  useEffect(() => { charger() }, [])

  const selectedType = types?.find((t) => String(t.id) === String(demTypeId))
  const pieceRequise = Boolean(selectedType?.piece_jointe_obligatoire)
  const soumettre = async () => {
    if (!demTypeId) return
    setBusy(true)
    try {
      await automationApi.createApprovalRequest({ request_type: demTypeId, payload: demValues, fichier })
      toast.success('Demande soumise.')
      onEnvoyee()
    } catch (err) {
      const refus = err?.response?.data
      // Le serveur nomme les champs manquants sous `payload`, sans `detail`.
      toast.error(refus?.detail || refus?.payload?.[0] || 'Soumission impossible.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => { if (!o) onFermer() }}
      title="Nouvelle demande"
      description="Elle part à la personne chargée de la décider."
      footer={(
        <>
          <Button variant="ghost" onClick={onFermer} disabled={busy}>Annuler</Button>
          <Button onClick={soumettre} disabled={busy || !demTypeId || (pieceRequise && !fichier)}>Soumettre</Button>
        </>
      )}
    >
      {echec ? (
        <EchecChargement titre="Chargement des types de demande impossible" onReessayer={charger} />
      ) : types === null ? (
        <Spinner />
      ) : (
        <div className="flex flex-col gap-3">
          <div>
            <Label>Type</Label>
            <Select value={demTypeId} onValueChange={(v) => { setDemTypeId(v); setDemValues({}) }}>
              <SelectTrigger aria-label="Type de demande"><SelectValue placeholder="Choisir un type" /></SelectTrigger>
              <SelectContent>
                {types.filter((t) => t.enabled).map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>{t.nom}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {champsDe(selectedType).map(({ cle, requis }) => (
            <Champ key={cle} cle={cle} requis={requis} valeur={demValues[cle]}
                   onChange={(valeur) => setDemValues((v) => ({ ...v, [cle]: valeur }))} />
          ))}
          {selectedType && (
            <div>
              <Label htmlFor={idFichier} required={pieceRequise}>Pièce jointe (photo ou PDF)</Label>
              <Input id={idFichier} type="file" className="h-auto py-2" accept="image/*,application/pdf"
                     onChange={(e) => setFichier(e.target.files?.[0])} />
            </div>
          )}
        </div>
      )}
    </ResponsiveDialog>
  )
}

// WIR261 — ZCTR8 : le demandeur rouvre le cycle après un complément demandé, le
// payload pré-rempli avec les valeurs déjà soumises, corrigeables avant renvoi.
function Completer({ demande, onFermer, onEnvoyee }) {
  const [resoumettreState, setResoumettreState] = useState(
    () => ({ demande, values: { ...(demande.payload || {}) } }))
  const [busy, setBusy] = useState(false)

  const confirmResoumettre = async () => {
    setBusy(true)
    try {
      await automationApi.resoumettreApprovalRequest(
        resoumettreState.demande.id, resoumettreState.values)
      toast.success('Demande resoumise.')
      onEnvoyee()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Resoumission impossible.')
      setBusy(false)
    }
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => { if (!o) onFermer() }}
      title="Compléter ma demande"
      description="Corrigez les valeurs avant de la renvoyer."
      footer={(
        <>
          <Button variant="ghost" onClick={onFermer} disabled={busy}>Annuler</Button>
          <Button onClick={confirmResoumettre} disabled={busy}>
            {busy ? 'Envoi…' : 'Renvoyer'}
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-3">
        {Object.keys(resoumettreState.values).length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun champ à corriger — renvoyer relance simplement la demande.
          </p>
        ) : Object.keys(resoumettreState.values).map((champ) => (
          <Champ key={champ} cle={champ} valeur={resoumettreState.values[champ]}
                 onChange={(valeur) => setResoumettreState((s) => ({
                   ...s, values: { ...s.values, [champ]: valeur },
                 }))} />
        ))}
      </div>
    </ResponsiveDialog>
  )
}

const TYPE_VIDE = { nom: '', communs: [], autres: '', palier: 'responsable' }

// (b) Administrateur : définir et supprimer les types de demande.
function TypesDeDemande() {
  const { confirmDelete } = useConfirmDialog()
  const [types, setTypes] = useState([])
  const [busy, setBusy] = useState(false)
  const [typeForm, setTypeForm] = useState(TYPE_VIDE)

  const load = () => toutes(automationApi.getApprovalRequestTypes)
    .then((t) => setTypes(liste(t)))
    .catch(() => toast.error('Chargement des types de demande impossible.'))
  useEffect(() => { load() }, [])

  const creerType = async () => {
    if (!typeForm.nom.trim()) { toast.error('Nom du type requis.'); return }
    setBusy(true)
    try {
      const champs_requis = [...new Set([
        ...typeForm.communs, ...typeForm.autres.split(',').map((c) => c.trim()).filter(Boolean)])]
      await automationApi.saveApprovalRequestType(null, {
        nom: typeForm.nom.trim(),
        champs_requis,
        palier_approbateur: typeForm.palier,
        enabled: true,
      })
      toast.success('Type créé.')
      setTypeForm(TYPE_VIDE)
      load()
    } catch (err) { toast.error(err?.response?.data?.detail || 'Création impossible.') }
    finally { setBusy(false) }
  }

  // WIR261 — suppression réservée à l'administrateur : un refus du serveur est
  // toléré proprement.
  const supprimerType = async (type) => {
    // AERR66 — la boîte nomme le type avant toute suppression.
    if (!await confirmDelete({ title: `Supprimer le type de demande « ${type.nom} » ?`, description: `« ${type.nom} » sera définitivement supprimé.` })) return
    setBusy(true)
    try {
      await automationApi.deleteApprovalRequestType(type.id)
      toast.success('Type supprimé.')
      load()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Suppression impossible (réservé admin ?).')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="space-y-3 p-5">
      <h3 className="text-sm font-semibold">Types de demande (administrateur)</h3>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Label htmlFor="type-nom">Nom</Label>
          <Input id="type-nom" value={typeForm.nom} placeholder="Note de frais"
                 onChange={(e) => setTypeForm((f) => ({ ...f, nom: e.target.value }))} />
        </div>
        <div>
          <Label>Qui décide</Label>
          <Select value={typeForm.palier} onValueChange={(v) => setTypeForm((f) => ({ ...f, palier: v }))}>
            <SelectTrigger className="w-40" aria-label="Qui décide"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="responsable">Responsable</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Ce que la personne doit remplir</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-3">
          {Object.entries(CHAMPS_COMMUNS).map(([cle, { libelle }]) => (
            <label key={cle} className="flex items-center gap-2 text-sm">
              <Checkbox className={CASE_TACTILE} checked={typeForm.communs.includes(cle)}
                        onCheckedChange={(oui) => setTypeForm((f) => ({
                          ...f, communs: oui ? [...f.communs, cle] : f.communs.filter((c) => c !== cle),
                        }))} />
              {libelle}
            </label>
          ))}
        </div>
        <div className="max-w-sm">
          <Label htmlFor="type-autres-champs">Autres champs, séparés par des virgules</Label>
          <Input id="type-autres-champs" value={typeForm.autres} placeholder="Motif, destination"
                 onChange={(e) => setTypeForm((f) => ({ ...f, autres: e.target.value }))} />
        </div>
      </fieldset>
      <Button type="button" onClick={creerType} disabled={busy}>Créer le type</Button>
      {types.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {types.map((t) => (
            <span key={t.id} className="inline-flex items-center gap-1">
              <Badge tone={t.enabled ? 'info' : 'neutral'}>{t.nom}</Badge>
              <Button
                type="button" variant="ghost" size="sm" disabled={busy}
                aria-label={`Supprimer le type ${t.nom}`}
                onClick={() => supprimerType(t)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </span>
          ))}
        </div>
      )}
    </Card>
  )
}

export default function MesDemandes() {
  const palier = useSelector((s) => s.auth.role)
  const { lignes, etat, reload } = useVue('mes_demandes')
  const [nouvelle, setNouvelle] = useState(false)
  const [aCompleter, setACompleter] = useState(null)
  const [recherchee, setRecherchee] = useState(null)

  // Les valeurs déjà saisies vivent sur la demande elle-même (automation).
  const completer = async (r) => {
    setRecherchee(cleDe(r))
    try {
      const rows = liste(await toutes(
        (p) => automationApi.getApprovalRequests({ ...p, status: 'info_requested' })))
      const demande = rows.find((d) => d.id === r.id)
      if (demande) setACompleter(demande)
      else toast.error('Cette demande n’attend plus de complément.')
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Demande introuvable.')
    } finally {
      setRecherchee(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button type="button" className={CIBLE_TELEPHONE} onClick={() => setNouvelle(true)}>
          <Plus /> Nouvelle demande
        </Button>
      </div>

      {/* Ces deux sources ne servent que ce qui attend (ACHT2038, ASEC102). */}
      <p className="text-sm text-muted-foreground">
        Une demande d’achat ou un circuit quitte cette liste une fois décidé ; les autres demandes y restent.
      </p>

      {etat === 'chargement' ? (
        <Spinner />
      ) : etat === 'echec' ? (
        <EchecChargement titre="Chargement de vos demandes impossible" onReessayer={reload} />
      ) : etat === 'indisponible' ? (
        <p className="text-sm text-muted-foreground">Cette vue n’est pas encore disponible.</p>
      ) : lignes.length === 0 ? (
        <EmptyState icon={Inbox} title="Aucune demande"
                    description="Vos demandes et leur suite apparaîtront ici." />
      ) : (
        <ul className="flex flex-col gap-2">
          {lignes.map((r) => (
            <li key={cleDe(r)}>
              <Card className="flex flex-col gap-2 p-3 sm:p-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex min-w-0 flex-col">
                    <span className="font-semibold">{titreDe(r)}</span>
                    <span className="text-sm text-muted-foreground">
                      {[SOURCE_LABELS[r.source] || r.source, jourEnMots(r.cree_le) && `demandé ${jourEnMots(r.cree_le)}`]
                        .filter(Boolean).join(' · ')}
                    </span>
                    {ecritDe(r) && <span className="text-sm">{ecritDe(r)}</span>}
                  </span>
                  {aUnMontant(r) && (
                    <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums">{formatMAD(r.montant)}</span>
                  )}
                </div>
                <div className="flex flex-col gap-1 border-t border-border pt-2 text-sm">
                  <span className="font-medium">{phraseEtat(r)}</span>
                  {r.motif && r.etat !== 'en_attente' && (
                    <span className="text-muted-foreground">Motif : « {r.motif} »</span>
                  )}
                  {r.etat === 'complement' && r.source === 'demande_libre' && (
                    <Button type="button" className={`${CIBLE_TELEPHONE} self-start max-md:self-stretch`}
                            loading={recherchee === cleDe(r)} onClick={() => completer(r)}>
                      Compléter ma demande
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {palier === 'admin' && <TypesDeDemande />}

      {nouvelle && (
        <NouvelleDemande
          onFermer={() => setNouvelle(false)}
          onEnvoyee={() => { setNouvelle(false); reload() }}
        />
      )}
      {aCompleter && (
        <Completer
          demande={aCompleter}
          onFermer={() => setACompleter(null)}
          onEnvoyee={() => { setACompleter(null); reload() }}
        />
      )}
    </div>
  )
}
