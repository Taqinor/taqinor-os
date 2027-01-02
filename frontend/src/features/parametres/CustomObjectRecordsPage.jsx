// PACT140 — Écran GÉNÉRIQUE des enregistrements d'un objet personnalisé
// (XPLT16 / NTEXT2 / NTEXT3).
//
// Un SEUL écran sert TOUS les objets personnalisés : il ne connaît aucun champ
// à l'avance. Il lit les deux schémas AUTO-GÉNÉRÉS par le serveur —
//   • `…/custom-objects/<code>/vue-liste/`      → colonnes + données paginées ;
//   • `…/custom-objects/<code>/vue-formulaire/` → champs du formulaire ;
// puis rend la liste et le formulaire à partir d'eux. Ajouter un champ dans
// Paramètres → Objets personnalisés le fait donc apparaître ici sans une ligne
// de code de plus.
//
// Aucun second moteur de champs : la définition des champs reste celle des
// `CustomFieldDef` (module `custom:<code>`), la validation reste côté serveur
// (`validate_custom_data`) — le front n'en est jamais l'autorité.
//
// Multi-tenant : la société vient de `request.user` côté serveur ; l'URL ne
// porte que le code de l'objet. `company` n'est jamais envoyée.
//
// SOLMVP41 — déplacé de `features/customobjects/` (sorti du MVP solaire,
// Groupe SOLMVP) vers `features/parametres/` : cet écran ne dépend que de
// `customfields` (app fondation, jamais parquée) et reste le seul moyen
// d'atteindre les enregistrements construits par ObjetsPersonnalisesPage.jsx.
import { useCallback, useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Boxes, Plus, ArrowLeft } from 'lucide-react'
import api from '../../api/axios'
import fetchAllPages from '../../utils/fetchAllPages'
import { toast, useConfirmDialog } from '../../ui/confirm'
import { useFormulaireReglage } from '../../pages/parametres/useFormulaireReglage'
import { ChampsReglage } from '../../pages/parametres/FormulaireReglage'
import { EtatEnregistrement } from '../../pages/parametres/SectionEnregistrement'
import EchecLecture from '../../pages/parametres/EchecLecture'
import { ErreurChamp } from '../../pages/parametres/peComponents'
import {
  Button, Input, EmptyState,
  CarteContenu,
} from '../../ui'
import BoutonSupprimerIcone from '../../ui/BoutonSupprimerIcone'
import { TableauLignes } from '../../ui/TableauDefilant'
import { ChargementPageCentree } from '../../ui/ChargementPage'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import { isAnyFormDirty } from '../../ui/useDirtyGuard'

// Rendu d'une valeur de cellule selon le formatage annoncé par le serveur.
function afficherValeur(valeur, formatage) {
  if (valeur === null || valeur === undefined || valeur === '') return '—'
  if (formatage === 'oui_non') return valeur ? 'Oui' : 'Non'
  if (typeof valeur === 'object') return JSON.stringify(valeur)
  return String(valeur)
}

// Valeur initiale d'un champ du formulaire, selon son type.
function valeurVide(type) {
  return type === 'boolean' ? false : ''
}

function formulaireVide(champs) {
  const out = {}
  champs.forEach((c) => { out[c.code] = valeurVide(c.type) })
  return out
}

export default function CustomObjectRecordsPage() {
  // Cet écran se quitte par une route : la saisie serait perdue sans question.
  useNavigationGuard(isAnyFormDirty)
  // APAR41 — dialogue de confirmation MAISON (jamais window.confirm).
  const { confirmDelete: confirmerSuppression } = useConfirmDialog()
  const { code } = useParams()

  const [colonnes, setColonnes] = useState([])
  const [champs, setChamps] = useState([])
  const [lignes, setLignes] = useState([])
  const [loading, setLoading] = useState(true)
  const [introuvable, setIntrouvable] = useState(false)
  const [echec, setEchec] = useState(null)
  const [draft, setDraft] = useState({})
  const [editionId, setEditionId] = useState(null)

  const lireLignes = useCallback(() => fetchAllPages(
    (page) => api.get(`/custom-fields/custom-objects/${code}/records/`, { params: { page } })
      .then((r) => r?.data), { concurrency: 3 }), [code])
  const lireFiche = async () => {
    const ligne = (await lireLignes()).find((l) => l.id === editionId)
    return ligne && { ...formulaireVide(champs), ...(ligne.data || {}) }
  }
  const formulaire = useFormulaireReglage(draft, {
    lire: lireFiche, poser: setDraft, depuisLeDepart: true,
    noms: Object.fromEntries(champs.map((c) => [c.code, c.libelle])),
  })
  const { recaler } = formulaire

  // ENF15 — colonnes lues sur vue-liste, lignes lues sur TOUTES les pages de records/
  // (vue-liste n'en renvoie que la page 1).
  const charger = useCallback(() => Promise.all([
    api.get(`/custom-fields/custom-objects/${code}/vue-liste/`),
    api.get(`/custom-fields/custom-objects/${code}/vue-formulaire/`),
    lireLignes(),
  ])
    .then(([liste, formulaire, lignes]) => {
      setColonnes(liste.data?.colonnes ?? [])
      setLignes(Array.isArray(lignes) ? lignes : [])
      const schema = formulaire.data?.champs ?? []
      setChamps(schema)
      setDraft(formulaireVide(schema))
      recaler()
      setIntrouvable(false)
    })
    // Seuls « absent » et « pas d'accès » disent « introuvable » ; une panne se dit.
    .catch((e) => ([403, 404].includes(e?.response?.status)
      ? setIntrouvable(true) : setEchec(e || true)))
    .finally(() => setLoading(false)), [code, lireLignes, recaler])

  useEffect(() => { charger() }, [charger])

  const majDraft = (champCode, valeur) => {
    setDraft((d) => ({ ...d, [champCode]: valeur }))
  }

  const enregistrer = async () => {
    const ecrire = async (changes) => {
      if (editionId) {
        // Le serveur remplace toute la fiche : on repart de ce qu'il a maintenant,
        // pour garder ce qu'un collègue vient d'y changer.
        await api.patch(`/custom-fields/custom-objects/${code}/records/${editionId}/`,
          { data: { ...(await lireFiche()), ...changes } })
      } else {
        await api.post(`/custom-fields/custom-objects/${code}/records/`, { data: draft })
      }
    }
    // Les refus par champ arrivent sous `data` : on les remonte d'un cran.
    const ecrit = await formulaire.enregistrer((changes) => ecrire(changes).catch((e) => {
      const parChamp = e?.response?.data?.data
      throw parChamp && typeof parChamp === 'object' && !Array.isArray(parChamp)
        ? { response: { ...e.response, data: parChamp } } : e
    }))
    if (ecrit) { setEditionId(null); charger() }
  }

  const editer = (ligne) => {
    setEditionId(ligne.id)
    setDraft({ ...formulaireVide(champs), ...(ligne.data || {}) })
    recaler()
    formulaire.effacer()
  }

  const annulerEdition = () => {
    setEditionId(null)
    setDraft(formulaireVide(champs))
    recaler()
    formulaire.effacer()
  }

  const supprimer = async (ligne) => {
    if (!(await confirmerSuppression({ title: 'Supprimer cet enregistrement ?' }))) return
    try {
      await api.delete(`/custom-fields/custom-objects/${code}/records/${ligne.id}/`)
      if (editionId === ligne.id) annulerEdition()
      charger()
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Suppression impossible.')
    }
  }

  if (loading) return <ChargementPageCentree />

  if (echec) {
    return (
      <div className="mx-auto max-w-[1100px] p-6">
        <EchecLecture erreur={echec}
          onRetry={() => { setEchec(null); setLoading(true); charger() }} />
      </div>
    )
  }

  if (introuvable) {
    return (
      <div className="mx-auto max-w-[1100px] p-6">
        <EmptyState icon={Boxes} title="Objet personnalisé introuvable"
          description="Cet objet n'existe pas, n'est plus actif, ou vous n'y avez pas accès."
          className="py-8" />
        <Link to="/parametres/objets-personnalises"
          className="text-sm text-primary-text hover:underline">
          Retour aux objets personnalisés
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-4 p-6">
      <div>
        <Link to="/parametres/objets-personnalises"
          className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" aria-hidden="true" /> Objets personnalisés
        </Link>
        <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
          {code}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Liste et saisie générées automatiquement à partir des champs définis
          pour cet objet. Ajoutez ou retirez un champ dans Paramètres → Objets
          personnalisés : cet écran suit.
        </p>
      </div>

      {champs.length === 0 && (
        <EmptyState title="Aucun champ défini pour cet objet"
          description="Ajoutez d'abord des champs dans Paramètres → Objets personnalisés."
          className="py-8" />
      )}

      {champs.length > 0 && (
        <>
          {/* ── Liste, colonnes issues du schéma serveur ─────────────────── */}
          <CarteContenu contenu="pt-4 sm:pt-5">
            {lignes.length === 0 ? (
              <EmptyState icon={Boxes} title="Aucun enregistrement"
                description="Saisissez le premier enregistrement ci-dessous."
                className="py-6" />
            ) : (
              <TableauLignes enveloppe="overflow-x-auto" className="w-full text-sm" data-testid="table-enregistrements"
                tete={(
                  <thead>
                    <tr className="border-b border-border text-left">
                      {colonnes.map((col) => (
                        <th key={col.code} scope="col"
                          className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                          {col.libelle}
                        </th>
                      ))}
                      <th scope="col" className="px-2 py-1.5" />
                    </tr>
                  </thead>
                )}>
                {lignes.map((ligne) => (
                  <tr key={ligne.id} data-testid={`enregistrement-${ligne.id}`}
                    className="border-b border-border last:border-0">
                    {colonnes.map((col) => (
                      <td key={col.code} className="px-2 py-1.5">
                        {afficherValeur((ligne.data || {})[col.code], col.formatage)}
                      </td>
                    ))}
                    <td className="px-2 py-1.5">
                      <div className="flex items-center justify-end gap-1">
                        <Button type="button" size="sm" variant="outline"
                          onClick={() => editer(ligne)}>
                          Modifier
                        </Button>
                        <BoutonSupprimerIcone size="sm" variant="outline"
                          label="Supprimer l'enregistrement"
                          onClick={() => supprimer(ligne)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </TableauLignes>
            )}
          </CarteContenu>

          {/* ── Formulaire, champs issus du schéma serveur ───────────────── */}
          <CarteContenu contenu="pt-4 sm:pt-5">
            <h3 className="mb-3 text-sm font-semibold tracking-tight text-foreground">
              {editionId ? "Modifier l'enregistrement" : 'Nouvel enregistrement'}
            </h3>
            <ChampsReglage formulaire={formulaire}>
            <div className="flex flex-col gap-2">
              {champs.map((champ) => (
                <div key={champ.code} className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-foreground"
                    htmlFor={`champ-${champ.code}`}>
                    {champ.libelle}{champ.obligatoire ? ' *' : ''}
                  </label>
                  {champ.type === 'boolean' ? (
                    <input id={`champ-${champ.code}`} type="checkbox"
                      className="size-4"
                      checked={Boolean(draft[champ.code])}
                      onChange={(e) => majDraft(champ.code, e.target.checked)} />
                  ) : champ.type === 'choice' ? (
                    <select id={`champ-${champ.code}`}
                      className="h-[var(--control-h)] rounded-md border border-input bg-card px-[var(--control-px)] text-sm"
                      value={draft[champ.code] ?? ''}
                      onChange={(e) => majDraft(champ.code, e.target.value)}>
                      <option value="">—</option>
                      {(champ.options || []).map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  ) : (
                    <Input id={`champ-${champ.code}`}
                      type={champ.type === 'number' ? 'number'
                        : champ.type === 'date' ? 'date' : 'text'}
                      step={champ.type === 'number' ? 'any' : undefined}
                      value={draft[champ.code] ?? ''}
                      onChange={(e) => majDraft(champ.code, e.target.value)} />
                  )}
                  <ErreurChamp champ={champ.code} />
                </div>
              ))}
            </div>
            </ChampsReglage>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {formulaire.modifie && (
                <Button type="button" onClick={enregistrer} disabled={formulaire.enCours}>
                  <Plus className="size-4" aria-hidden="true" />
                  {editionId ? 'Enregistrer' : "Ajouter l'enregistrement"}
                </Button>
              )}
              <EtatEnregistrement resultat={formulaire.resultat} />
              {editionId && (
                <Button type="button" variant="outline" onClick={annulerEdition}>
                  Annuler
                </Button>
              )}
            </div>
          </CarteContenu>
        </>
      )}
    </div>
  )
}
