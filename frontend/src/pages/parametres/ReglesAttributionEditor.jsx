// Attribution des leads (fondateur, 27/10/2026) — réglages d'UNE équipe
// commerciale : confirmation par le responsable, délai avant attribution
// automatique, et « Règles de proposition » (ville, type de client, source,
// facture → membre proposé, dans l'ordre ; sinon rotation équilibrée).
import { useCallback, useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import crmApi from '../../api/crmApi'
import useCanaux from '../../features/crm/useCanaux'
import { TYPE_INSTALLATION_LABELS } from '../../features/crm/stages'
import { Button, Checkbox, IconButton, Input, Label, Switch } from '../../ui'
import { apiErrorMessage } from '../../lib/apiError'
import fetchAllPages from '../../utils/fetchAllPages'
import { phraseNonEnregistre } from './enregistrement'
import { useBrouillon } from './useBrouillonGarde'
import { useEcritureSure } from './ecrituresConcurrentes'
import { ErreursChamps, erreursDeReponse } from './valeursAvant'
import ChampLigne, { RefusSousChamp } from './ChampLigne'
import { ErreurChamp } from './peComponents'
import { EtatEnregistrement } from './SectionEnregistrement'
import { nomPersonne } from './nomPersonne'

const VIDE = {
  villes: '', types_installation: [], sources: [], facture_min: '', facture_max: '',
  membre: '', actif: true,
}

// Le serveur attend les montants en CHAÎNE décimale (« 1500.00 »), jamais un flottant.
const num = (v) => (v === '' || v == null ? null : Number(v).toFixed(2))

const NOMS = {
  villes: 'Villes', types_installation: 'Type de client', sources: 'Source',
  facture_min: 'Facture min', facture_max: 'Facture max', membre: 'Membre proposé',
  actif: 'Règle active',
}

// Listes triées : décocher puis recocher n'est pas un changement.
const normaliser = (regle) => ({
  ...regle,
  types_installation: [...(regle.types_installation ?? [])].sort(),
  sources: [...(regle.sources ?? [])].sort(),
})

const versCorps = (r) => ({
  ...r, facture_min: num(r.facture_min), facture_max: num(r.facture_max),
  membre: r.membre ? Number(r.membre) : null,
})

// Filtre à choix multiples : rien de coché = « tous ».
function CasesMultiples({ titre, options, valeur, onChange }) {
  const coches = valeur ?? []
  const basculer = (k) => onChange(coches.includes(k) ? coches.filter((x) => x !== k) : [...coches, k])
  return (
    <div role="group" aria-label={titre}>
      <Label>{titre}</Label>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {options.map(([k, l]) => (
          <label key={k} className="flex items-center gap-1.5 text-sm">
            <Checkbox checked={coches.includes(k)} aria-label={l}
                      onCheckedChange={() => basculer(k)} />
            {l}
          </label>
        ))}
        {coches.length === 0 && <span className="text-xs text-muted-foreground">Tous</span>}
      </div>
    </div>
  )
}

function LigneRegle({
  regle, membres, canaux, typesClient, onSave, onDelete, onMove, busy, lectureSeule,
  resultat, erreurs, onModif,
}) {
  const [r, setR] = useState(regle)
  const { recaler, modifie, lu } = useBrouillon(normaliser(r), { depuisLeDepart: true }) // TP-08
  // « Enregistré » ne couvre jamais une modification faite après coup.
  const maj = (k, v) => {
    onModif()
    setR((cur) => ({ ...cur, [k]: v }))
  }
  const enregistrer = () => onSave(r, lu).then((ecrit) => {
    if (!ecrit) return
    setR((cur) => normaliser({ ...cur, ...ecrit }))
    recaler()
  })
  return (
    <ErreursChamps.Provider value={erreurs}>
    <div className="mb-2 grid grid-cols-2 items-end gap-2 rounded-md border border-border p-2 sm:grid-cols-4"
         data-testid="regle-attribution">
      <div>
        <Label>Villes</Label>
        <Input value={r.villes ?? ''} placeholder="Casablanca, Rabat"
               onChange={(e) => maj('villes', e.target.value)} />
        <ErreurChamp champ="villes" />
      </div>
      <div>
        <CasesMultiples titre="Type de client" options={typesClient}
                        valeur={r.types_installation} onChange={(v) => maj('types_installation', v)} />
        <ErreurChamp champ="types_installation" />
      </div>
      <div>
        <CasesMultiples titre="Source" options={canaux.map((c) => [c.value, c.label])}
                        valeur={r.sources} onChange={(v) => maj('sources', v)} />
        <ErreurChamp champ="sources" />
      </div>
      <div>
        <Label>Membre proposé</Label>
        <select className="form-control" value={r.membre ?? ''}
                onChange={(e) => maj('membre', e.target.value)}>
          <option value="">— Choisir —</option>
          {membres.map((u) => <option key={u.id} value={u.id}>{nomPersonne(u)}</option>)}
        </select>
        <ErreurChamp champ="membre" />
      </div>
      <div>
        <Label>Facture min (DH)</Label>
        <Input type="number" step="any" value={r.facture_min ?? ''}
               onChange={(e) => maj('facture_min', e.target.value)} />
        <ErreurChamp champ="facture_min" />
      </div>
      <div>
        <Label>Facture max (DH)</Label>
        <Input type="number" step="any" value={r.facture_max ?? ''}
               onChange={(e) => maj('facture_max', e.target.value)} />
        <ErreurChamp champ="facture_max" />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={!!r.actif} aria-label="Règle active"
                onCheckedChange={(v) => maj('actif', v)} />
        Active
      </label>
      {!lectureSeule && (
        <div className="flex flex-wrap items-center gap-1">
          <IconButton size="md" variant="outline" label="Monter" disabled={busy || !onMove.haut}
                      onClick={() => onMove.haut()}>
            <ArrowUp className="size-4" aria-hidden="true" />
          </IconButton>
          <IconButton size="md" variant="outline" label="Descendre" disabled={busy || !onMove.bas}
                      onClick={() => onMove.bas()}>
            <ArrowDown className="size-4" aria-hidden="true" />
          </IconButton>
          {/* Une règle neuve garde son bouton ; une règle lue ne le montre qu'au changement. */}
          {(!r.id || modifie) && (
            <Button type="button" size="sm" disabled={busy || !r.membre} onClick={enregistrer}>
              Enregistrer
            </Button>
          )}
          <IconButton size="md" variant="outline" label="Supprimer la règle"
                      className="text-destructive hover:text-destructive"
                      disabled={busy} onClick={onDelete}>
            <Trash2 className="size-4" aria-hidden="true" />
          </IconButton>
          <EtatEnregistrement resultat={resultat} />
        </div>
      )}
    </div>
    </ErreursChamps.Provider>
  )
}

const minutes = (texte) => {
  const n = Math.round(Number(texte))
  return texte.trim() && n >= 1 && n <= 480 ? n : undefined
}

export default function ReglesAttributionEditor({
  equipe, assignables = [], membres: membresProp = null, onSaveReglages, busy,
  // Sans relecture fournie (écran « Attribution des leads »), la valeur affichée sert.
  relireReglages = async (eq) => ({ delai_minutes: eq.delai_minutes ?? eq.delai_attribution_minutes }),
  ecrireReglages = onSaveReglages,
  lectureSeule = false,
}) {
  const { options: canaux } = useCanaux()
  const [regles, setRegles] = useState([])
  const [erreur, setErreur] = useState(null)
  // TP-39 — résultat gardé ici : une règle neuve est remontée au rechargement.
  const [retour, setRetour] = useState(null)
  const membres = membresProp
    ?? assignables.filter((u) => (equipe.membres ?? []).includes(u.id))
  const delai = equipe.delai_minutes ?? equipe.delai_attribution_minutes
  const typesClient = Object.entries(TYPE_INSTALLATION_LABELS)

  const verifier = useEcritureSure()

  // Le refus d'un réglage d'équipe se lit sous ce réglage.
  const [refusReglages, setRefusReglages] = useState({})
  const regler = async (patch) => {
    setRefusReglages({})
    setRefusReglages((await onSaveReglages(equipe, patch)) ?? {})
  }

  const lireRegles = useCallback(() =>
    fetchAllPages((page, o) => crmApi.getReglesAttribution(equipe.id, { page, ...o }).then((r) => r?.data))
      .then((data) => (Array.isArray(data) ? data : (data?.results ?? [])).map(normaliser)),
  [equipe.id])

  const charger = useCallback(() =>
    lireRegles()
      .then((rows) => {
        setRegles([...rows].sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0)))
        setErreur(null)
      })
      .catch((e) => setErreur(apiErrorMessage(e, 'Impossible de charger les règles de proposition.'))),
  [lireRegles])

  useEffect(() => { charger() }, [charger])

  const agir = (promesse, repli) =>
    promesse.then(charger).catch((e) => setErreur(apiErrorMessage(e, repli)))

  const cleDe = (regle) => regle.id ?? regle._nouvelle

  // Règle lue : seuls les champs changés partent, après relecture ; l'ordre
  // se change par les flèches. Rend la règle écrite, ou `null`.
  const enregistrer = async (regle, lu, ordre) => {
    setRetour(null)
    try {
      let corps = { ...versCorps(regle), equipe: equipe.id, ordre }
      if (regle.id) {
        const changes = await verifier({
          lire: () => lireRegles().then((rows) => rows.find((x) => x.id === regle.id)),
          lu, saisi: normaliser(regle), champs: Object.keys(NOMS), noms: NOMS,
        })
        if (!changes) return null
        const complet = versCorps(regle)
        corps = Object.fromEntries(Object.keys(changes).map((c) => [c, complet[c]]))
      }
      const res = await crmApi.saveRegleAttribution(regle.id ?? null, corps)
      await charger()
      setRetour({ cle: regle.id ?? res?.data?.id, resultat: { ok: true } })
      return res?.data ?? {}
    } catch (e) {
      setRetour({
        cle: cleDe(regle), resultat: { ok: false, phrase: phraseNonEnregistre(e) },
        erreurs: erreursDeReponse(e),
      })
      return null
    }
  }

  const deplacer = (i, delta) => {
    const j = i + delta
    const liste = [...regles]
    ;[liste[i], liste[j]] = [liste[j], liste[i]]
    return agir(
      Promise.all(liste.map((x, k) => (!x.id || x.ordre === k ? null
        : crmApi.saveRegleAttribution(x.id, { ordre: k })))),
      'Le changement d’ordre a échoué.')
  }

  const ajouter = () => setRegles((l) => [...l, { ...VIDE, equipe: equipe.id, ordre: l.length, _nouvelle: Math.random() }])

  return (
    <div className="mt-3 border-t border-border pt-3" data-testid={`attribution-equipe-${equipe.id}`}>
      <fieldset disabled={lectureSeule} className="contents">
      <Label className="mb-1 block">Attribution des leads</Label>
      <label className="mb-2 flex items-center gap-2 text-sm text-foreground">
        <Switch checked={!!equipe.confirmation_responsable} disabled={busy}
                aria-label={`Le responsable confirme chaque lead — ${equipe.nom}`}
                onCheckedChange={(v) => regler({ confirmation_responsable: v })} />
        Le responsable confirme chaque lead
      </label>
      <RefusSousChamp champ="confirmation_responsable" phrase={refusReglages.confirmation_responsable} />
      {/* Fondateur 13/11/2026 — choisi par le responsable : un lead qu'il
          n'attribue pas lui-même (aucune règle ni permanence) est proposé à
          ce commercial et part chez lui au délai. Vide = rotation équilibrée. */}
      <div className="mb-2 max-w-xs">
        <Label htmlFor={`defaut-attr-${equipe.id}`}>Commercial par défaut</Label>
        <select id={`defaut-attr-${equipe.id}`} className="form-control" disabled={busy}
                value={equipe.commercial_par_defaut ?? ''}
                onChange={(e) => regler({
                  commercial_par_defaut: e.target.value === '' ? null : Number(e.target.value),
                })}>
          <option value="">— Aucun (rotation équilibrée) —</option>
          {membres.map((u) => <option key={u.id} value={u.id}>{nomPersonne(u)}</option>)}
        </select>
        <RefusSousChamp champ="commercial_par_defaut" phrase={refusReglages.commercial_par_defaut} />
        <p className="mt-1 text-[11.5px] text-muted-foreground">
          Reçoit les leads que le responsable n’a pas attribués avant le délai.
        </p>
      </div>
      {equipe.confirmation_responsable && (
        <>
          <div className="mb-2 max-w-xs">
            <Label htmlFor={`delai-attr-${equipe.id}`}>
              Délai avant attribution automatique (minutes ouvrées)
            </Label>
            <ChampLigne id={`delai-attr-${equipe.id}`} type="number" step="any" min="1" max="480"
                        ligne={{ delai_minutes: delai }} champ="delai_minutes" nom="Délai"
                        relire={() => relireReglages(equipe)}
                        ecrire={(changes) => ecrireReglages(equipe, changes)}
                        valeurDe={minutes} regle="Un nombre entre 1 et 480." />
          </div>
          <Label className="mb-1 block">Règles de proposition</Label>
          <p className="mb-2 text-[11.5px] text-muted-foreground">
            La première règle qui correspond propose son membre ; sinon le commercial par défaut, sinon rotation équilibrée.
          </p>
          {erreur && <p role="alert" className="mb-2 text-xs text-destructive">{erreur}</p>}
          {regles.map((r, i) => (
            <LigneRegle key={r.id ?? r._nouvelle} regle={r} membres={membres}
                        canaux={canaux} typesClient={typesClient} busy={busy}
                        lectureSeule={lectureSeule}
                        resultat={retour?.cle === cleDe(r) ? retour.resultat : null}
                        erreurs={retour?.cle === cleDe(r) ? retour.erreurs ?? null : null}
                        onModif={() => setRetour(null)}
                        onSave={(x, lu) => enregistrer(x, lu, i)}
                        onDelete={() => (r.id
                          ? agir(crmApi.deleteRegleAttribution(r.id), 'La suppression de la règle a échoué.')
                          : setRegles((l) => l.filter((x) => x !== r)))}
                        onMove={{
                          haut: i > 0 && r.id ? () => deplacer(i, -1) : null,
                          bas: i < regles.length - 1 && r.id ? () => deplacer(i, 1) : null,
                        }} />
          ))}
          {!lectureSeule && (
            <Button type="button" variant="outline" size="sm" onClick={ajouter}>
              <Plus className="size-4" aria-hidden="true" /> Ajouter une règle
            </Button>
          )}
        </>
      )}
      </fieldset>
    </div>
  )
}
