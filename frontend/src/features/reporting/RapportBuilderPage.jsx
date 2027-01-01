import { useEffect, useMemo, useState } from 'react'

import reportingApi from '../../api/reportingApi'
import coreApi from '../../api/coreApi'
import { downloadBlob, filenameFromResponse } from '../../api/importApi'
import { frenchError } from '../../lib/frenchError'
import { messageErreurBlob } from '../../utils/pdfBlob'
import { toast } from '../../ui'
import { useConfirmDialog } from '../../ui/confirm'
import BoutonExport from './socle/BoutonExport'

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

export default function RapportBuilderPage() {
  const [definitions, setDefinitions] = useState([])
  const [datasets, setDatasets] = useState([])
  const [form, setForm] = useState(FORM_VIDE)
  const [editionId, setEditionId] = useState(null)
  const [resultat, setResultat] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [rechargement, setRechargement] = useState(0)
  const [occupe, setOccupe] = useState(false)
  const { confirmDelete } = useConfirmDialog()

  useEffect(() => {
    let vivant = true
    Promise.all([
      reportingApi.listRapportDefinitions(),
      coreApi.datasetsExplorateur.list(),
    ])
      .then(([resDefs, resDatasets]) => {
        if (!vivant) return
        setDefinitions(listeDe(resDefs))
        setDatasets(listeDe(resDatasets))
      })
      .catch((err) => {
        if (vivant) setErreur(frenchError(err, 'Chargement impossible.'))
      })
    return () => { vivant = false }
  }, [rechargement])

  const datasetChoisi = useMemo(
    () => datasets.find((d) => d.name === form.dataset), [datasets, form.dataset])
  const champsDuDataset = datasetChoisi?.fields ?? []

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

  return (
    <div className="rapport-builder" data-testid="rapport-builder">
      <h3>Générateur de rapports croisés</h3>
      <p>
        Une définition est rejouée à la demande sur les données du jour. Le
        croisement est calculé par le serveur ; sans axe de lignes, le résultat
        reste à plat.
      </p>
      {erreur && <p className="rapport-builder__error" role="alert">{erreur}</p>}

      <section data-testid="rapport-builder-definitions">
        <h4>Définitions enregistrées</h4>
        {definitions.length === 0 ? (
          <p>Aucune définition enregistrée.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Titre</th>
                <th>Dataset</th>
                <th>Forme</th>
                <th>Visibilité</th>
                <th>Propriétaire</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {definitions.map((d) => (
                <tr key={d.id} data-testid={`rapport-definition-${d.id}`}>
                  <td>{d.titre}</td>
                  <td>{datasets.find((j) => j.name === d.dataset)?.label || d.dataset}</td>
                  <td>
                    {d.pivot_spec && Object.keys(d.pivot_spec).length
                      ? 'Croisé'
                      : 'À plat'}
                  </td>
                  <td>{d.partage_label || d.partage}</td>
                  <td>{d.owner_username || '—'}</td>
                  <td>
                    <button type="button" onClick={() => executer(d)}>
                      Exécuter
                    </button>
                    <button type="button" onClick={() => modifier(d)}>
                      Modifier
                    </button>
                    <button type="button" onClick={() => exporter(d, 'csv')}>
                      Export CSV
                    </button>
                    <BoutonExport onExporter={(sortie) => exporter(d, 'xlsx', sortie)} />
                    <button type="button" onClick={() => supprimer(d)}>
                      Supprimer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section data-testid="rapport-builder-creation">
        <h4>{editionId ? 'Modifier la définition' : 'Nouvelle définition'}</h4>
        <form onSubmit={enregistrer}>
          <label htmlFor="rapport-titre">Titre</label>
          <input
            id="rapport-titre"
            value={form.titre}
            onChange={(e) => setForm({ ...form, titre: e.target.value })}
            required
          />

          <label htmlFor="rapport-dataset">Dataset</label>
          <select
            id="rapport-dataset"
            value={form.dataset}
            onChange={(e) => setForm({
              ...FORM_VIDE, titre: form.titre, partage: form.partage,
              dataset: e.target.value,
            })}
            required
          >
            <option value="">Choisir un dataset…</option>
            {datasets.map((d) => (
              <option key={d.name} value={d.name}>{d.label || d.name}</option>
            ))}
          </select>

          {form.dataset && (
            <fieldset>
              <legend>Champs à extraire</legend>
              {champsDuDataset.length === 0 ? (
                <p>Ce dataset n’expose aucun champ interrogeable.</p>
              ) : champsDuDataset.map((champ) => (
                <label key={champ} htmlFor={`champ-${champ}`}>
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

          <fieldset>
            <legend>Croisement (facultatif)</legend>
            <label htmlFor="pivot-rows">Lignes</label>
            <select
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
            <fieldset data-testid="rapport-builder-formule">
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
                    <input
                      id={`pivot-agregat-alias-${n}`}
                      value={agregat.alias}
                      onChange={(e) => maj('alias', e.target.value)}
                    />
                    <label htmlFor={`pivot-agregat-champ-${n}`}>{`Champ de l'agrégat ${n}`}</label>
                    <select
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
                      id={`pivot-agregat-calcul-${n}`}
                      value={agregat.agg}
                      onChange={(e) => maj('agg', e.target.value)}
                    >
                      {AGGREGATS.map(([valeur, libelle]) => (
                        <option key={valeur} value={valeur}>{libelle}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setForm((precedent) => ({
                        ...precedent,
                        pivotAgregats: precedent.pivotAgregats.filter((_, i) => i !== index),
                      }))}
                    >
                      {`Retirer l'agrégat ${n}`}
                    </button>
                  </div>
                )
              })}
              <button
                type="button"
                onClick={() => setForm((precedent) => ({
                  ...precedent,
                  pivotAgregats: [...precedent.pivotAgregats, { ...AGREGAT_VIDE }],
                }))}
              >
                Ajouter un agrégat nommé
              </button>
              <label htmlFor="pivot-formule">Formule (mesure calculée)</label>
              <input
                id="pivot-formule"
                value={form.pivotFormule}
                placeholder="ex. cout / nb"
                onChange={(e) => setForm({ ...form, pivotFormule: e.target.value })}
              />
            </fieldset>
          </fieldset>

          <label htmlFor="rapport-partage">Visibilité</label>
          <select
            id="rapport-partage"
            value={form.partage}
            onChange={(e) => setForm({ ...form, partage: e.target.value })}
          >
            {PARTAGES.map(([valeur, libelle]) => (
              <option key={valeur} value={valeur}>{libelle}</option>
            ))}
          </select>

          <button type="submit" disabled={occupe || !form.dataset}>
            {editionId ? 'Modifier la définition' : 'Enregistrer la définition'}
          </button>
          {editionId && (
            <button type="button" onClick={annulerEdition}>
              Annuler
            </button>
          )}
        </form>
      </section>

      {resultat && (
        <section data-testid="rapport-builder-resultat">
          <h4>Résultat — {resultat.definition.titre}</h4>
          {pivot ? (
            <table data-testid="rapport-builder-croise">
              <thead>
                <tr>
                  <th>{(resultat.definition.pivot_spec?.rows || [])
                    .map((c) => libelleChamp(datasetResultat, c)).join(', ') || 'Lignes'}</th>
                  {pivot.col_keys.map((ck) => (
                    <th key={ck.join(',')}>{ck.join(' / ') || '—'}</th>
                  ))}
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {pivot.row_keys.map((rk) => {
                  const cle = rk.join(',')
                  return (
                    <tr key={cle}>
                      <td>{rk.join(' / ') || '—'}</td>
                      {pivot.col_keys.map((ck) => (
                        <td key={`${cle}-${ck.join(',')}`}>
                          {cellule(pivot.cells?.[cle]?.[ck.join(',')])}
                        </td>
                      ))}
                      <td>{cellule(pivot.row_totals?.[cle])}</td>
                    </tr>
                  )
                })}
                <tr>
                  <td>Total</td>
                  {pivot.col_keys.map((ck) => (
                    <td key={`total-${ck.join(',')}`}>
                      {cellule(pivot.col_totals?.[ck.join(',')])}
                    </td>
                  ))}
                  <td>{cellule(pivot.grand_total)}</td>
                </tr>
              </tbody>
            </table>
          ) : (
            <table data-testid="rapport-builder-plat">
              <thead>
                <tr>
                  {colonnesPlates.map((c) => <th key={c}>{libelleChamp(datasetResultat, c)}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((ligne, index) => (
                  // Lignes ANONYMES servies par le serveur (`run_query` ne
                  // garantit aucune clé métier) : l'index est la seule clé.
                  <tr key={index}>
                    {colonnesPlates.map((c) => (
                      <td key={c}>{cellule(ligne[c])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p>{rows.length} ligne(s) servie(s) par le serveur.</p>
        </section>
      )}
    </div>
  )
}
