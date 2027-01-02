// WIR66 — onglet « Référentiels » de la page Paramètres.
// Expose les trois référentiels société seedés au signup mais sans écran :
// taux de TVA (ARC23), conditions de paiement (ARC24) et unités de mesure
// (ARC27). Lister / activer / modifier / créer. Section autonome (comme
// StatutsSection) : elle charge ses propres données et écrit via parametresApi.
// L'écriture est réservée admin/responsable côté serveur (403 sinon).
import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import parametresApi from '../../api/parametresApi'
import { fetchAllPages } from '../../utils/fetchAllPages'
import { Card, CardContent, Input, Button, IconButton, Switch, Spinner, Badge } from '../../ui'
import useAccesMontant from '../../features/parametres/useAccesMontant'
import { SectionTitle, Field } from './peComponents'
import CadenceRelanceEditor from './CadenceRelanceEditor'
import { useConfirmDialog } from '../../ui/confirm'
import { toastErreurNonAffichee } from '../../lib/toast'
import EchecLecture from './EchecLecture'
import useEchecsLecture from './useEchecsLecture'
import useBrouillonGarde from './useBrouillonGarde'
import { LIMITES_CONDITION_PAIEMENT, LIMITES_TAUX_TVA } from './limites'
import useRefusCreation from './useRefusCreation'
import { ErreursChamps } from './valeursAvant'
import useDroitsReglages from './useDroitsReglages'
import { PhraseLectureSeule } from './SectionEnregistrement'

// Icône (chemins bruts) partagée par les trois cartes de référentiel.
const REF_ICON = <><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>

// Extrait la liste d'un retour DRF (liste nue ou { results: [...] }).
const asList = (data) => (Array.isArray(data) ? data : (data?.results ?? []))

// ── Taux de TVA ────────────────────────────────────────────────────────────
function TauxTvaList() {
  const { reglages } = useDroitsReglages()
  const { confirmDelete } = useConfirmDialog()
  const [rows, setRows] = useState(null)
  const [{ liste: echec }, suivre] = useEchecsLecture() // TP-11
  const [draft, setDraft] = useState({ code: '', libelle: '', taux: '' })
  useBrouillonGarde(draft, { depuisLeDepart: true }) // TP-08
  const refus = useRefusCreation()

  // Toutes les pages (ERR-LISTES-PAGE1-17-SITES), jamais la seule page 1.
  const load = () => suivre('liste', fetchAllPages((page, o) => parametresApi.getTauxTva({ page, ...o })
    .then(r => r?.data))
    .then(data => setRows(asList(data))))
  // eslint-disable-next-line react-hooks/exhaustive-deps -- lecture au montage seulement
  useEffect(() => { load() }, [])

  const create = async () => {
    if (!draft.code.trim() || !draft.libelle.trim()) return
    try {
      await parametresApi.createTauxTva({
        code: draft.code.trim(), libelle: draft.libelle.trim(),
        taux: draft.taux || '0',
      })
      setDraft({ code: '', libelle: '', taux: '' })
      refus.effacer()
      load()
    } catch (e) {
      if (!refus.noter(e, ['code', 'libelle', 'taux'])) toastErreurNonAffichee(e, 'Création impossible.')
    }
  }
  const toggle = async (row) => {
    try { await parametresApi.updateTauxTva(row.id, { actif: !row.actif }); load() }
    catch (e) { toastErreurNonAffichee(e, 'Modification impossible.') }
  }
  const remove = async (row) => {
    // AERR66 — la boîte nomme le réglage avant toute suppression.
    if (!await confirmDelete({ title: `Supprimer le taux de TVA « ${row.libelle || row.code} » ?`, description: `« ${row.libelle || row.code} » sera définitivement supprimé.` })) return
    try { await parametresApi.deleteTauxTva(row.id); load() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }

  if (echec) return <EchecLecture erreur={echec} onRetry={load} />
  if (rows === null) return <Spinner />
  return (
    <div className="space-y-2" data-testid="ref-tva">
      {rows.map(row => (
        <div key={row.id} role="group" aria-label={row.libelle} className="flex items-center gap-3 border rounded-md px-3 py-2">
          <div className="flex-1">
            <div className="font-medium flex items-center gap-2">
              {row.libelle}
              {!row.actif && <Badge>Inactif</Badge>}
            </div>
            <div className="text-sm text-muted-foreground">{row.code} — {row.taux} %</div>
          </div>
          <Switch checked={row.actif} onCheckedChange={() => toggle(row)}
            disabled={!reglages} aria-label="Actif" />
          {reglages && (
            <IconButton title="Supprimer" onClick={() => remove(row)}>
              <Trash2 size={16} />
            </IconButton>
          )}
        </div>
      ))}
      {reglages && (
        <ErreursChamps.Provider value={refus.refus}>
        <div className="flex flex-wrap items-start gap-2 pt-2 [&>div]:min-w-[8rem] [&>div]:flex-1">
          <Field champ="code">
            <Input placeholder="Code" value={draft.code}
              onChange={e => setDraft(d => ({ ...d, code: e.target.value }))} />
          </Field>
          <Field champ="libelle">
            <Input placeholder="Libellé" value={draft.libelle}
              onChange={e => setDraft(d => ({ ...d, libelle: e.target.value }))} />
          </Field>
          <Field champ="taux" limite={LIMITES_TAUX_TVA.taux}>
            <Input placeholder="Taux %" value={draft.taux}
              onChange={e => setDraft(d => ({ ...d, taux: e.target.value }))} />
          </Field>
          <Button onClick={create}><Plus size={16} /> Ajouter</Button>
        </div>
        </ErreursChamps.Provider>
      )}
    </div>
  )
}

// ── Conditions de paiement ───────────────────────────────────────────────────
function ConditionsList() {
  const { reglages } = useDroitsReglages()
  const { confirmDelete } = useConfirmDialog()
  const [rows, setRows] = useState(null)
  const [{ liste: echec }, suivre] = useEchecsLecture() // TP-11
  const [draft, setDraft] = useState({ libelle: '', delai_jours: '', escompte_pct: '' })
  useBrouillonGarde(draft, { depuisLeDepart: true }) // TP-08
  const refus = useRefusCreation()
  const accesEscompte = useAccesMontant()

  const load = () => suivre('liste', fetchAllPages((page, o) => parametresApi.getConditionsPaiement({ page, ...o })
    .then(r => r?.data))
    .then(data => setRows(asList(data))))
  // eslint-disable-next-line react-hooks/exhaustive-deps -- lecture au montage seulement
  useEffect(() => { load() }, [])

  const create = async () => {
    if (!draft.libelle.trim()) return
    try {
      await parametresApi.createConditionPaiement({
        libelle: draft.libelle.trim(),
        // Un texte illisible part tel quel : le refus se lit sous le champ.
        delai_jours: Number.isNaN(Number(draft.delai_jours)) ? draft.delai_jours : Number(draft.delai_jours),
        ...(accesEscompte === 'visible' && { escompte_pct: draft.escompte_pct || '0' }),
      })
      setDraft({ libelle: '', delai_jours: '', escompte_pct: '' })
      refus.effacer()
      load()
    } catch (e) {
      if (!refus.noter(e, ['libelle', 'delai_jours', 'escompte_pct'])) toastErreurNonAffichee(e, 'Création impossible.')
    }
  }
  const toggle = async (row) => {
    try { await parametresApi.updateConditionPaiement(row.id, { actif: !row.actif }); load() }
    catch (e) { toastErreurNonAffichee(e, 'Modification impossible.') }
  }
  const remove = async (row) => {
    // AERR66 — la boîte nomme le réglage avant toute suppression.
    if (!await confirmDelete({ title: `Supprimer la condition de paiement « ${row.libelle} » ?`, description: `« ${row.libelle} » sera définitivement supprimé.` })) return
    try { await parametresApi.deleteConditionPaiement(row.id); load() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }

  if (echec) return <EchecLecture erreur={echec} onRetry={load} />
  if (rows === null) return <Spinner />
  return (
    <div className="space-y-2" data-testid="ref-conditions">
      {rows.map(row => (
        <div key={row.id} role="group" aria-label={row.libelle} className="flex items-center gap-3 border rounded-md px-3 py-2">
          <div className="flex-1">
            <div className="font-medium">{row.libelle} {!row.actif && <Badge>Inactif</Badge>}</div>
            <div className="text-sm text-muted-foreground">
              {row.delai_jours} j{row.fin_de_mois ? ' fin de mois' : ''}
              {accesEscompte === 'visible' && Number(row.escompte_pct) > 0 && ` — escompte ${row.escompte_pct} %`}
              {accesEscompte === 'reserve' && ' — escompte réservé'}
            </div>
          </div>
          <Switch checked={row.actif} onCheckedChange={() => toggle(row)}
            disabled={!reglages} aria-label="Actif" />
          {reglages && (
            <IconButton title="Supprimer" onClick={() => remove(row)}>
              <Trash2 size={16} />
            </IconButton>
          )}
        </div>
      ))}
      {reglages && (
        <ErreursChamps.Provider value={refus.refus}>
        <div className="flex flex-wrap items-start gap-2 pt-2 [&>div]:min-w-[8rem] [&>div]:flex-1">
          <Field champ="libelle">
            <Input placeholder="Libellé" value={draft.libelle}
              onChange={e => setDraft(d => ({ ...d, libelle: e.target.value }))} />
          </Field>
          <Field champ="delai_jours" limite={LIMITES_CONDITION_PAIEMENT.delai_jours}>
            <Input placeholder="Délai (j)" value={draft.delai_jours}
              onChange={e => setDraft(d => ({ ...d, delai_jours: e.target.value }))} />
          </Field>
          {accesEscompte === 'visible' && (
            <Field champ="escompte_pct" limite={LIMITES_CONDITION_PAIEMENT.escompte_pct}>
              <Input placeholder="Escompte %" value={draft.escompte_pct}
                onChange={e => setDraft(d => ({ ...d, escompte_pct: e.target.value }))} />
            </Field>
          )}
          <Button onClick={create}><Plus size={16} /> Ajouter</Button>
        </div>
        </ErreursChamps.Provider>
      )}
    </div>
  )
}

// ── Unités de mesure ─────────────────────────────────────────────────────────
function UnitesList() {
  const { reglages } = useDroitsReglages()
  const { confirmDelete } = useConfirmDialog()
  const [rows, setRows] = useState(null)
  const [{ liste: echec }, suivre] = useEchecsLecture() // TP-11
  const [draft, setDraft] = useState({ code: '', libelle: '' })
  useBrouillonGarde(draft, { depuisLeDepart: true }) // TP-08
  const refus = useRefusCreation()

  const load = () => suivre('liste', fetchAllPages((page, o) => parametresApi.getUnitesMesure({ page, ...o })
    .then(r => r?.data))
    .then(data => setRows(asList(data))))
  // eslint-disable-next-line react-hooks/exhaustive-deps -- lecture au montage seulement
  useEffect(() => { load() }, [])

  const create = async () => {
    if (!draft.code.trim() || !draft.libelle.trim()) return
    try {
      await parametresApi.createUniteMesure({
        code: draft.code.trim(), libelle: draft.libelle.trim(),
      })
      setDraft({ code: '', libelle: '' })
      refus.effacer()
      load()
    } catch (e) {
      if (!refus.noter(e, ['code', 'libelle'])) toastErreurNonAffichee(e, 'Création impossible.')
    }
  }
  const toggle = async (row) => {
    try { await parametresApi.updateUniteMesure(row.id, { actif: !row.actif }); load() }
    catch (e) { toastErreurNonAffichee(e, 'Modification impossible.') }
  }
  const remove = async (row) => {
    // AERR66 — la boîte nomme le réglage avant toute suppression.
    if (!await confirmDelete({ title: `Supprimer l’unité de mesure « ${row.libelle || row.code} » ?`, description: `« ${row.libelle || row.code} » sera définitivement supprimé.` })) return
    try { await parametresApi.deleteUniteMesure(row.id); load() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }

  if (echec) return <EchecLecture erreur={echec} onRetry={load} />
  if (rows === null) return <Spinner />
  return (
    <div className="space-y-2" data-testid="ref-unites">
      {rows.map(row => (
        <div key={row.id} role="group" aria-label={row.libelle} className="flex items-center gap-3 border rounded-md px-3 py-2">
          <div className="flex-1">
            <div className="font-medium">{row.libelle} {!row.actif && <Badge>Inactif</Badge>}</div>
            <div className="text-sm text-muted-foreground">{row.code}</div>
          </div>
          <Switch checked={row.actif} onCheckedChange={() => toggle(row)}
            disabled={!reglages} aria-label="Actif" />
          {reglages && (
            <IconButton title="Supprimer" onClick={() => remove(row)}>
              <Trash2 size={16} />
            </IconButton>
          )}
        </div>
      ))}
      {reglages && (
        <ErreursChamps.Provider value={refus.refus}>
        <div className="flex flex-wrap items-start gap-2 pt-2 [&>div]:min-w-[8rem] [&>div]:flex-1">
          <Field champ="code">
            <Input placeholder="Code" value={draft.code}
              onChange={e => setDraft(d => ({ ...d, code: e.target.value }))} />
          </Field>
          <Field champ="libelle">
            <Input placeholder="Libellé" value={draft.libelle}
              onChange={e => setDraft(d => ({ ...d, libelle: e.target.value }))} />
          </Field>
          <Button onClick={create}><Plus size={16} /> Ajouter</Button>
        </div>
        </ErreursChamps.Provider>
      )}
    </div>
  )
}

// TP-27 — les heures d'appel se lisent ici, à côté des cadences ; elles se
// règlent dans « Leads » (un seul endroit).
const heure = (v) => (v ? String(v).slice(0, 5) : 'non renseigné')

function HeuresAppel({ profil, onRegler }) {
  return (
    <div role="group" aria-label="Heures d’appel"
         className="rounded-lg border border-border px-3 py-2 text-sm">
      <p className="font-semibold">Heures d’appel</p>
      <p>Appels : {heure(profil.appel_heure_debut)} à {heure(profil.appel_heure_fin)}</p>
      <p>Messages à partir de {heure(profil.message_heure_debut)}</p>
      <p>Pause du vendredi : {heure(profil.vendredi_pause_debut)} à {heure(profil.vendredi_pause_fin)}</p>
      <Button type="button" variant="link" size="sm" className="h-auto p-0"
              onClick={onRegler}>
        Régler les heures d’appel
      </Button>
    </div>
  )
}

export default function ReferentielsSection({ onOuvrirTvaDefaut, profil, onOuvrirHeuresAppel }) {
  const { reglages } = useDroitsReglages()
  return (
    <div className="space-y-6">
      {!reglages && <PhraseLectureSeule />}
      <Card role="group" aria-label="Taux de TVA">
        <CardContent className="space-y-3 pt-4">
          <SectionTitle icon={REF_ICON} label="Taux de TVA" />
          <p className="text-sm text-muted-foreground">
            Taux de TVA applicables de la société. Le taux par défaut des
            nouveaux documents se règle dans Devis &amp; Factures ; il ne
            réécrit jamais un document déjà émis.
          </p>
          {/* TP-12 — mène au champ réel (D-APAR-1 : un seul endroit le règle). */}
          <Button type="button" variant="link" size="sm" className="h-auto p-0"
                  onClick={onOuvrirTvaDefaut}>
            Régler le « Taux standard (%) »
          </Button>
          <TauxTvaList />
        </CardContent>
      </Card>
      <Card role="group" aria-label="Conditions de paiement">
        <CardContent className="space-y-3 pt-4">
          <SectionTitle icon={REF_ICON} label="Conditions de paiement" />
          <ConditionsList />
        </CardContent>
      </Card>
      <Card role="group" aria-label="Unités de mesure">
        <CardContent className="space-y-3 pt-4">
          <SectionTitle icon={REF_ICON} label="Unités de mesure" />
          <UnitesList />
        </CardContent>
      </Card>
      {/* MRY28 — éditeur des trois cadences de relance (contact / après devis /
          réveil). Les fenêtres d'appel de la société vivent dans l'onglet
          « Leads » (LeadsSection) ; TP-27 les montre ici en lecture. */}
      <Card role="group" aria-label="Cadences de relance">
        <CardContent className="space-y-3 pt-4">
          <SectionTitle icon={REF_ICON} label="Cadences de relance" />
          <p className="text-sm text-muted-foreground">
            Les relances prévues pour chaque lead : quand, par quel canal et
            avec quel message.
            {reglages && ' Vous pouvez les modifier et les supprimer. Vous pouvez en ajouter dans « Contact », « Après devis » et « Réveil ».'}
          </p>
          {profil && <HeuresAppel profil={profil} onRegler={onOuvrirHeuresAppel} />}
          <CadenceRelanceEditor lectureSeule={!reglages} />
        </CardContent>
      </Card>
    </div>
  )
}
