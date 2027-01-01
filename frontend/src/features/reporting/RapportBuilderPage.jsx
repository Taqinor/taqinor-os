import { useEffect, useMemo, useState } from 'react'

import reportingApi from '../../api/reportingApi'
import coreApi from '../../api/coreApi'
import { downloadBlob, filenameFromResponse } from '../../api/importApi'
import { frenchError } from '../../lib/frenchError'
import { messageErreurBlob } from '../../utils/pdfBlob'
import { Button, Input, toast } from '../../ui'
import { useConfirmDialog } from '../../ui/confirm'
import BoutonExport from './socle/BoutonExport'
import { PageHeader } from '../../ui/PageHeader'
import { StateBlock } from '../../components/StateBlock'
import { Table } from '../../pages/reporting/Table'

/* ============================================================================
   PACT146 — Générateur de rapports croisés (NTEXT10,
   `apps/reporting/rapport_builder.py`), qui n'avait aucun écran.

   Une définition est une SPEC, jamais un résultat figé : un dataset enregistré
   (`core.data_explorer`, liste blanche de champs — les champs proposés ici
   viennent de LUI, jamais d'une liste écrite à la main), une spec de requête,
   et un `pivot_spec` OPTIONNEL. `POST …/rapport-definitions/<id>/executer/`
   rejoue la définition sur les données du jour et renvoie `{rows}` — plus
   `{pivot}` quand un croisement est demandé. Le croisement est calculé par le
   SERVEUR (`core.pivot.build_pivot`) : cet écran l'affiche, il ne le refait
   jamais.

   CHEVAUCHEMENT SIGNALÉ (à arbitrer par le fondateur, pas par cette tâche) :
   ce modèle est le frère structurel de la requête sauvegardée `core.SavedQuery`
   (même moteur, même visibilité privé/société) — avec en plus le croisement et
   l'abonnement d'envoi planifié. Les deux écrans peuvent converger plus tard ;
   ils ne sont pas fusionnés ici.

   WIR253 — l'export (NTEXT11, `GET …/{id}/export/?format=csv|xlsx`) et
   l'édition d'une définition (`updateRapportDefinition`, déjà exposé côté
   API) n'avaient AUCUN appelant. Boutons Export CSV/XLSX (blob) + Modifier
   (pré-remplit le formulaire, le submit devient un PATCH — jamais un second
   POST de création) / Annuler.
   ========================================================================== */

const AGGREGATS = [
  ['sum', 'Somme'],
  ['count', 'Nombre'],
  ['avg', 'Moyenne'],
  ['min', 'Minimum'],
  ['max', 'Maximum'],
]

const PARTAGES = [
  ['prive', 'Privé'],
  ['societe', 'Société'],
]

const FORM_VIDE = {
  titre: '', dataset: '', select: [], partage: 'prive',
  pivotRows: '', pivotColumns: '', pivotMeasure: '', pivotAgg: 'sum',
  // FE-XPLT11 — mesure FORMULE du croisement (`core.pivot`, XPLT11) :
  // `formula` évaluée PAR CELLULE sur les alias d'`extra_measures`.
  pivotFormule: '', pivotAgregats: [],
}

const AGREGAT_VIDE = { alias: '', field: '', agg: 'sum' }

const LISTE = 'h-9 w-full rounded-md border border-input bg-card px-2 text-sm text-foreground'
const GROUPE = 'space-y-2 rounded-md border border-border p-3'

function listeDe(reponse) {
  const charge = reponse?.data
  if (Array.isArray(charge)) return charge
  if (Array.isArray(charge?.results)) return charge.results
  return []
}

/** Libellé français d'un champ servi par le catalogue (`champs`), sinon son nom. */
function libelleChamp(dataset, champ) {
  return dataset?.champs?.find((c) => c.name === champ)?.label || champ
}

/** Rend une valeur de cellule SANS jamais passer un objet à React. */
function cellule(valeur) {
  if (valeur === null || valeur === undefined || valeur === '') return '—'
  if (typeof valeur === 'boolean') return valeur ? 'oui' : 'non'
  if (typeof valeur === 'object') return '—'
  return String(valeur)
}

export default function RapportBuilderPage({ sansEntete = false }) {
  const [definitions, setDefinitions] = useState([])
  const [datasets, setDatasets] = useState([])
  const [form, setForm] = useState(FORM_VIDE)
  const [editionId, setEditionId] = useState(null)
  const [resultat, setResultat] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [rechargement, setRechargement] = useState(0)
  const [occupe, setOccupe] = useState(false)
  const [chargement, setChargement] = useState(true)
  // Lecture ratée : dite à part, jamais une liste vide.
  const [lectureRatee, setLectureRatee] = useState(null)
  const { confirmDelete } = useConfirmDialog()

  useEffect(() => {
    let vivant = true
    Promise.all([
      reportingApi.listRapportDefinitions(),
      coreApi.datasetsExplorateur.list(),
    ])
      .then(([resDefs, resDatasets]) => {
        if (!vivant) return
        setLectureRatee(null)
        setDefinitions(listeDe(resDefs))
        setDatasets(listeDe(resDatasets))
      })
      .catch((err) => {
        if (vivant) setLectureRatee(frenchError(err, 'Chargement impossible.'))
      })
      .finally(() => { if (vivant) setChargement(false) })
    return () => { vivant = false }
  }, [rechargement])

  const datasetChoisi = useMemo(
    () => datasets.find((d) => d.name === form.dataset), [datasets, form.dataset])
  const champsDuDataset = datasetChoisi?.fields ?? []

  function reessayer() {
    setChargement(true)
    setLectureRatee(null)
    setRechargement((n) => n + 1)
  }

  function basculerChamp(champ) {
    setForm((precedent) => ({
      ...precedent,
      select: precedent.select.includes(champ)
        ? precedent.select.filter((c) => c !== champ)
        : [...precedent.select, champ],
    }))
  }

  async function enregistrer(event) {
    event.preventDefault()
    if (occupe) return
    setOccupe(true)
    setErreur(null)
    // Croisement OPTIONNEL : sans axe de lignes, la définition reste PLATE
    // (`pivot_spec` vide = aucun croisement appliqué côté serveur).
    const pivotSpec = form.pivotRows
      ? {
        rows: [form.pivotRows],
        columns: form.pivotColumns ? [form.pivotColumns] : [],
        measure: form.pivotMeasure || null,
        agg: form.pivotAgg,
        // FE-XPLT11 — clés posées SEULEMENT quand une formule est saisie : un
        // croisement simple garde exactement son ancien `pivot_spec`.
        ...(form.pivotFormule.trim()
          ? {
            formula: form.pivotFormule.trim(),
            extra_measures: form.pivotAgregats
              .filter((a) => a.alias.trim() && a.field)
              .map((a) => ({ alias: a.alias.trim(), field: a.field, agg: a.agg })),
          }
          : {}),
      }
      : {}
    const payload = {
      titre: form.titre,
      dataset: form.dataset,
      spec: { select: form.select },
      pivot_spec: pivotSpec,
      partage: form.partage,
    }
    try {
      // WIR253 — en édition, JAMAIS un second POST de création : la
      // définition existante est modifiée en place (PATCH).
      if (editionId) {
        await reportingApi.updateRapportDefinition(editionId, payload)
      } else {
        await reportingApi.createRapportDefinition(payload)
      }
      setForm(FORM_VIDE)
      setEditionId(null)
      setRechargement((n) => n + 1)
    } catch (err) {
      setErreur(frenchError(
        err, editionId
          ? 'Modification de la définition impossible.'
          : 'Création de la définition impossible.',
      ))
    } finally {
      setOccupe(false)
    }
  }

  function modifier(definition) {
    setEditionId(definition.id)
    setResultat(null)
    setErreur(null)
    setForm({
      titre: definition.titre || '',
      dataset: definition.dataset || '',
      select: definition.spec?.select || [],
      partage: definition.partage || 'prive',
      pivotRows: definition.pivot_spec?.rows?.[0] || '',
      pivotColumns: definition.pivot_spec?.columns?.[0] || '',
      pivotMeasure: definition.pivot_spec?.measure || '',
      pivotAgg: definition.pivot_spec?.agg || 'sum',
      pivotFormule: definition.pivot_spec?.formula || '',
      pivotAgregats: (definition.pivot_spec?.extra_measures || []).map((a) => ({
        alias: a.alias || '', field: a.field || '', agg: a.agg || 'sum',
      })),
    })
  }

  function annulerEdition() {
    setEditionId(null)
    setForm(FORM_VIDE)
    setErreur(null)
  }

  async function exporter(definition, format, sortie) {
    try {
      const res = await reportingApi.exportRapportDefinition(
        definition.id, format, ...(sortie ? [sortie] : []))
      const base = (definition.titre || definition.dataset || 'rapport')
        .replace(/[^a-zA-Z0-9_-]+/g, '') || 'rapport'
      downloadBlob(res.data, filenameFromResponse(res, `${base}.${format}`))
    } catch (err) {
      const message = await messageErreurBlob(err, {
        fallback: format === 'xlsx'
          ? "Export xlsx indisponible sur ce serveur : réessayez au format csv."
          : "L'export a échoué.",
      })
      toast.error(message)
    }
  }

  async function executer(definition) {
    setErreur(null)
    setResultat(null)
    try {
      const res = await reportingApi.executerRapportDefinition(definition.id)
      setResultat({ definition, donnees: res.data })
    } catch (err) {
      setErreur(frenchError(err, 'Exécution impossible.'))
    }
  }

  async function supprimer(definition) {
    const ok = await confirmDelete({
      title: 'Supprimer cette définition ?',
      description: `« ${definition.titre} » sera supprimée définitivement.`,
    })
    if (!ok) return
    setErreur(null)
    try {
      await reportingApi.deleteRapportDefinition(definition.id)
      setResultat(null)
      setRechargement((n) => n + 1)
    } catch (err) {
      setErreur(frenchError(err, 'Suppression impossible.'))
    }
  }

  const rows = resultat?.donnees?.rows ?? []
  const pivot = resultat?.donnees?.pivot
  const colonnesPlates = rows.length ? Object.keys(rows[0]) : []
  const datasetResultat = datasets.find((d) => d.name === resultat?.definition.dataset)

  const entete = sansEntete ? null : (
    <PageHeader
      title="Générateur de rapports croisés"
      subtitle="Une définition est rejouée à la demande sur les données du jour. Le croisement est calculé par le serveur ; sans axe de lignes, le résultat reste à plat."
    />
  )

  if (chargement || lectureRatee) {
    return (
      <div className="rapport-builder" data-testid="rapport-builder">
        {entete}
        <StateBlock loading={chargement} error={lectureRatee} onRetry={reessayer} />
      </div>
    )
  }

  const colonnesDefinitions = [
    {
      key: 'titre',
      header: 'Titre',
      cell: (d) => <span data-testid={`rapport-definition-${d.id}`}>{d.titre}</span>,
    },
    {
      key: 'dataset',
      header: 'Données',
      cell: (d) => datasets.find((j) => j.name === d.dataset)?.label || d.dataset,
    },
    {
      key: 'forme',
      header: 'Forme',
      cell: (d) => (d.pivot_spec && Object.keys(d.pivot_spec).length ? 'Croisé' : 'À plat'),
    },
    { key: 'partage', header: 'Visibilité', cell: (d) => d.partage_label || d.partage },
    { key: 'owner', header: 'Propriétaire', cell: (d) => d.owner_username || '—' },
    {
      key: 'actions',
      header: 'Actions',
      cell: (d) => (
        <div className="flex flex-wrap items-center gap-1">
          <Button type="button" size="sm" onClick={() => executer(d)}>Exécuter</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => modifier(d)}>
            Modifier
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => exporter(d, 'csv')}>
            Export CSV
          </Button>
          <BoutonExport onExporter={(sortie) => exporter(d, 'xlsx', sortie)} />
          <Button type="button" size="sm" variant="ghost" onClick={() => supprimer(d)}>
            Supprimer
          </Button>
        </div>
      ),
    },
  ]

  // Croisement tel que servi : une colonne par clé, la ligne de totaux en pied.
  const colonnesCroisees = pivot ? [
    {
      key: 'ligne',
      header: (resultat.definition.pivot_spec?.rows || [])
        .map((c) => libelleChamp(datasetResultat, c)).join(', ') || 'Lignes',
      cell: (rk) => rk.join(' / ') || '—',
    },
    ...pivot.col_keys.map((ck) => ({
      key: `c-${ck.join(',')}`,
      header: ck.join(' / ') || '—',
      cell: (rk) => cellule(pivot.cells?.[rk.join(',')]?.[ck.join(',')]),
    })),
    { key: 'total', header: 'Total', cell: (rk) => cellule(pivot.row_totals?.[rk.join(',')]) },
  ] : []

  return (
    <div className="rapport-builder space-y-4" data-testid="rapport-builder">
      {entete}
      {erreur && <p className="text-sm text-destructive" role="alert">{erreur}</p>}

      <section data-testid="rapport-builder-definitions">
        <h3 className="mb-2 text-base font-semibold">Définitions enregistrées</h3>
        <Table
          aria-label="Définitions enregistrées"
          columns={colonnesDefinitions}
          rows={definitions}
          getRowKey={(d) => d.id}
          empty="Aucune définition enregistrée."
        />
      </section>

      <section className="mt-6" data-testid="rapport-builder-creation">
        <h3 className="mb-2 text-base font-semibold">{editionId ? 'Modifier la définition' : 'Nouvelle définition'}</h3>
        <form onSubmit={enregistrer} className="max-w-3xl space-y-3 [&_label]:text-sm [&_label]:font-medium [&_legend]:px-1 [&_legend]:text-sm [&_legend]:font-semibold">
          <label htmlFor="rapport-titre">Titre</label>
          <Input
            id="rapport-titre"
            value={form.titre}
            onChange={(e) => setForm({ ...form, titre: e.target.value })}
            required
          />

          <label htmlFor="rapport-dataset">Jeu de données</label>
          <select
            className={LISTE}
            id="rapport-dataset"
            value={form.dataset}
            onChange={(e) => setForm({
              ...FORM_VIDE, titre: form.titre, partage: form.partage,
              dataset: e.target.value,
            })}
            required
          >
            <option value="">Choisir un jeu de données…</option>
            {datasets.map((d) => (
              <option key={d.name} value={d.name}>{d.label || d.name}</option>
            ))}
          </select>

          {form.dataset && (
            <fieldset className={GROUPE}>
              <legend>Champs à extraire</legend>
              {champsDuDataset.length === 0 ? (
                <p>Ce jeu de données n’a aucun champ à extraire.</p>
              ) : champsDuDataset.map((champ) => (
                <label key={champ} htmlFor={`champ-${champ}`} className="mr-3 inline-flex items-center gap-1 text-sm">
                  <input
                    id={`champ-${champ}`}
                    type="checkbox"
                    checked={form.select.includes(champ)}
                    onChange={() => basculerChamp(champ)}
                  />
                  {libelleChamp(datasetChoisi, champ)}
                </label>
              ))}
            </fieldset>
          )}

          <fieldset className={GROUPE}>
            <legend>Croisement (facultatif)</legend>
            <label htmlFor="pivot-rows">Lignes</label>
            <select
              className={LISTE}
              id="pivot-rows"
              value={form.pivotRows}
              onChange={(e) => setForm({ ...form, pivotRows: e.target.value })}
            >
              <option value="">Aucun croisement (résultat à plat)</option>
              {champsDuDataset.map((champ) => (
                <option key={champ} value={champ}>{libelleChamp(datasetChoisi, champ)}</option>
              ))}
            </select>
            <label htmlFor="pivot-columns">Colonnes</label>
            <select
              className={LISTE}
              id="pivot-columns"
              value={form.pivotColumns}
              onChange={(e) => setForm({ ...form, pivotColumns: e.target.value })}
            >
              <option value="">Aucune</option>
              {champsDuDataset.map((champ) => (
                <option key={champ} value={champ}>{libelleChamp(datasetChoisi, champ)}</option>
              ))}
            </select>
            <label htmlFor="pivot-measure">Mesure</label>
            <select
              className={LISTE}
              id="pivot-measure"
              value={form.pivotMeasure}
              onChange={(e) => setForm({ ...form, pivotMeasure: e.target.value })}
            >
              <option value="">Aucune (comptage)</option>
              {champsDuDataset.map((champ) => (
                <option key={champ} value={champ}>{libelleChamp(datasetChoisi, champ)}</option>
              ))}
            </select>
            <label htmlFor="pivot-agg">Agrégat</label>
            <select
              className={LISTE}
              id="pivot-agg"
              value={form.pivotAgg}
              onChange={(e) => setForm({ ...form, pivotAgg: e.target.value })}
            >
              {AGGREGATS.map(([valeur, libelle]) => (
                <option key={valeur} value={valeur}>{libelle}</option>
              ))}
            </select>
            {/* FE-XPLT11 — mesure calculée : des agrégats NOMMÉS (alias) par
                cellule, combinés par une formule (ex. « cout / nb »). Calculée
                par le serveur (`core.pivot`), jamais ici ; division par zéro =
                cellule vide. */}
            <fieldset data-testid="rapport-builder-formule" className={GROUPE}>
              <legend>Mesure calculée (facultatif)</legend>
              {form.pivotAgregats.map((agregat, index) => {
                const n = index + 1
                const maj = (champ, valeur) => setForm((precedent) => ({
                  ...precedent,
                  pivotAgregats: precedent.pivotAgregats.map((a, i) => (
                    i === index ? { ...a, [champ]: valeur } : a)),
                }))
                return (
                  <div key={index}>
                    <label htmlFor={`pivot-agregat-alias-${n}`}>{`Nom de l'agrégat ${n}`}</label>
                    <Input
                      id={`pivot-agregat-alias-${n}`}
                      value={agregat.alias}
                      onChange={(e) => maj('alias', e.target.value)}
                    />
                    <label htmlFor={`pivot-agregat-champ-${n}`}>{`Champ de l'agrégat ${n}`}</label>
                    <select
                      className={LISTE}
                      id={`pivot-agregat-champ-${n}`}
                      value={agregat.field}
                      onChange={(e) => maj('field', e.target.value)}
                    >
                      <option value="">Choisir un champ</option>
                      {champsDuDataset.map((champ) => (
                        <option key={champ} value={champ}>{libelleChamp(datasetChoisi, champ)}</option>
                      ))}
                    </select>
                    <label htmlFor={`pivot-agregat-calcul-${n}`}>{`Calcul de l'agrégat ${n}`}</label>
                    <select
                      className={LISTE}
                      id={`pivot-agregat-calcul-${n}`}
                      value={agregat.agg}
                      onChange={(e) => maj('agg', e.target.value)}
                    >
                      {AGGREGATS.map(([valeur, libelle]) => (
                        <option key={valeur} value={valeur}>{libelle}</option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setForm((precedent) => ({
                        ...precedent,
                        pivotAgregats: precedent.pivotAgregats.filter((_, i) => i !== index),
                      }))}
                    >
                      {`Retirer l'agrégat ${n}`}
                    </Button>
                  </div>
                )
              })}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setForm((precedent) => ({
                  ...precedent,
                  pivotAgregats: [...precedent.pivotAgregats, { ...AGREGAT_VIDE }],
                }))}
              >
                Ajouter un agrégat nommé
              </Button>
              <label htmlFor="pivot-formule" className="mt-3 block">Formule (mesure calculée)</label>
              <Input
                id="pivot-formule"
                value={form.pivotFormule}
                placeholder="ex. cout / nb"
                onChange={(e) => setForm({ ...form, pivotFormule: e.target.value })}
              />
            </fieldset>
          </fieldset>

          <label htmlFor="rapport-partage">Visibilité</label>
          <select
            className={LISTE}
            id="rapport-partage"
            value={form.partage}
            onChange={(e) => setForm({ ...form, partage: e.target.value })}
          >
            {PARTAGES.map(([valeur, libelle]) => (
              <option key={valeur} value={valeur}>{libelle}</option>
            ))}
          </select>

          <Button type="submit" disabled={occupe || !form.dataset}>
            {editionId ? 'Modifier la définition' : 'Enregistrer la définition'}
          </Button>
          {editionId && (
            <Button type="button" variant="outline" onClick={annulerEdition}>
              Annuler
            </Button>
          )}
        </form>
      </section>

      {resultat && (
        <section data-testid="rapport-builder-resultat">
          <h3 className="mb-2 text-base font-semibold">Résultat — {resultat.definition.titre}</h3>
          {pivot ? (
            <div data-testid="rapport-builder-croise">
              <Table
                columns={colonnesCroisees}
                rows={pivot.row_keys}
                getRowKey={(rk) => rk.join(',')}
                footer={(
                  <tr className="border-t border-border font-semibold">
                    <td className="px-3 py-2">Total</td>
                    {pivot.col_keys.map((ck) => (
                      <td key={`total-${ck.join(',')}`} className="px-3 py-2">
                        {cellule(pivot.col_totals?.[ck.join(',')])}
                      </td>
                    ))}
                    <td className="px-3 py-2">{cellule(pivot.grand_total)}</td>
                  </tr>
                )}
              />
            </div>
          ) : (
            <div data-testid="rapport-builder-plat">
              {/* Lignes anonymes servies par le serveur : clé = index. */}
              <Table
                columns={colonnesPlates.map((c) => ({
                  key: c,
                  header: libelleChamp(datasetResultat, c),
                  cell: (ligne) => cellule(ligne[c]),
                }))}
                rows={rows}
              />
            </div>
          )}
          <p>{rows.length} ligne(s) servie(s) par le serveur.</p>
        </section>
      )}
    </div>
  )
}
