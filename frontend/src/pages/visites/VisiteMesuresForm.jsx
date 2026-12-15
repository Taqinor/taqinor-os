// VT6 — Formulaire de mesures par catégorie du wizard visite. RÈGLE MAISON
// ABSOLUE : le formulaire n'avale/ne rejette JAMAIS un nombre tapé
// (`noValidate` + `step="any"` sur tout input numérique — jamais de `min`/
// `max` qui bloquerait la saisie). Les erreurs sont CELLES DU SERVEUR
// (`PATCH .../mesures/` → 400 `{erreurs:{champ:message}}`), affichées SOUS le
// champ fautif — jamais une validation client qui pourrait diverger.
//
// CIQ609 — gabarit `ci` (site professionnel) : mesures en LISTE (zones de
// toiture, trajets de câbles…) ajoutables et supprimables, et « non relevé »
// + motif sous chaque mesure qui peut l'être. La complétude vient TOUJOURS du
// serveur : ce formulaire ne décide jamais qu'une mesure est « suffisante ».
import { Fragment, useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import {
  enregistrerMesures, EtatSynchro, opsEnAttente, viderFilesVisites, VISITE_OPS,
} from '../../features/visites/visitesOffline'
import { onOfflineOutboxChange } from '../../lib/offlineOutbox'
import { Button, Card, Input, Label, Checkbox, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../ui'
import { toast, useConfirmDialog } from '../../ui/confirm'
import { formatNumber } from '../../lib/format'
import {
  GABARIT_CI, MOTIFS_NON_RELEVE, schemaMesures, cleNonReleve, formDepuisValeurs,
  payloadDepuisForm, nouvelleLigne, nonRelevesDeCategorie, estMasque,
} from './visiteHelpers'

// T11 (K8, Scanifly) — un choix court (Oui / Non, 2 à 4 options) en boutons
// segmentés de 48 px au doigt ; `choix` = [[valeur, texte], …].
function Segmente({ id, libelle, choix, valeur, onChange, disabled, erreur, apres = null }) {
  return (
    <div>
      <p id={`${id}-libelle`} className="text-sm font-medium">{libelle}</p>
      {/* T16 (K8 paire 5) — au-delà de 4 choix : grille de 3 colonnes, chaque choix reste à un toucher.
          T18 — trois choix (Bon / Moyen / Mauvais) prennent la même grille : cibles aussi larges. */}
      <div
        id={id} role="group" aria-labelledby={`${id}-libelle`}
        className={choix.length > 4 || (choix.length === 3 && !apres) ? 'mt-1 grid grid-cols-3 gap-2' : 'mt-1 flex flex-wrap items-center gap-2'}
      >
        {choix.map(([v, texte]) => (
          <Button
            key={String(v)} type="button" className="min-h-12 min-w-16 px-2" variant={valeur === v ? 'default' : 'outline'}
            aria-pressed={valeur === v} disabled={disabled} onClick={() => onChange(v)}
          >
            {texte}
          </Button>
        ))}
        {apres}
      </div>
      {erreur && <p role="alert" className="mt-1 text-xs text-destructive">{erreur}</p>}
    </div>
  )
}

// Un champ scalaire (texte, nombre, case, tri-état, liste de choix, date,
// pièce). `id` est unique sur la page ; `erreur` est le message serveur.
// T11 — `coupeur` : case « non mesurable » (N/A visible) ; `segmente` : choix
// courts en boutons (gabarits toiture / point d'eau).
function ChampScalaire({ champ, id, valeur, onChange, disabled, erreur, coupeur = false, segmente = false }) {
  if (champ.type === 'bool' && coupeur) {
    return (
      <label htmlFor={id} className="inline-flex min-h-12 items-center gap-2 rounded-md border border-border px-3 text-sm font-medium">
        <Checkbox
          id={id}
          checked={Boolean(valeur)}
          disabled={disabled}
          onCheckedChange={(c) => onChange(c === true)}
        />
        {champ.label}
      </label>
    )
  }
  if (champ.type === 'bool') {
    return (
      <Segmente id={id} libelle={champ.label} choix={[[true, 'Oui'], [false, 'Non']]} valeur={Boolean(valeur)}
        onChange={onChange} disabled={disabled} erreur={erreur} />
    )
  }
  if (champ.type === 'tribool') {
    // AVIS328 — Oui / Non en un toucher ; « Effacer » revient à « pas encore relevé ».
    return (
      <Segmente
        id={id} libelle={champ.label} choix={[['oui', 'Oui'], ['non', 'Non']]} valeur={valeur}
        onChange={onChange} disabled={disabled} erreur={erreur}
        apres={valeur ? (
          <Button type="button" variant="ghost" className="min-h-12" disabled={disabled} onClick={() => onChange('')}>
            Effacer
          </Button>
        ) : <span className="text-xs text-muted-foreground">— (pas encore relevé)</span>}
      />
    )
  }
  // T16 (K8 paire 5) — jusqu'à 8 choix (orientation, type de couverture) : des boutons, plus de liste à dérouler.
  if (champ.type === 'select' && segmente && champ.options.length <= 8) {
    return (
      <Segmente id={id} libelle={champ.label} choix={champ.options.map((o) => [o.value, o.label])}
        valeur={valeur} onChange={onChange} disabled={disabled} erreur={erreur} />
    )
  }
  if (champ.type === 'select') {
    return (
      <div>
        <Label htmlFor={id}>{champ.label}</Label>
        <Select value={valeur || undefined} onValueChange={onChange} disabled={disabled}>
          <SelectTrigger id={id}><SelectValue placeholder="—" /></SelectTrigger>
          <SelectContent>
            {champ.options.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {erreur && <p role="alert" className="mt-1 text-xs text-destructive">{erreur}</p>}
      </div>
    )
  }
  const nombre = champ.type === 'number'
  // AVIS53 — avertissement doux (jamais bloquant) ; bornes SERVIES seulement.
  const n = Number(valeur)
  const inhabituel = nombre && String(valeur ?? '').trim() !== '' && Number.isFinite(n) && (
    (champ.max_plausible != null && n > champ.max_plausible)
    || (champ.min_plausible != null && n < champ.min_plausible))
  // T11 (K8) — l'unité se lit À CÔTÉ du champ ; le nom accessible la garde
  // (« Pente (°) »), sans jamais la doubler quand le libellé servi la porte.
  const unite = champ.unite
  const finUnite = unite ? `(${unite})` : null
  const libelleFinitParUnite = Boolean(finUnite) && champ.label.trim().endsWith(finUnite)
  const base = libelleFinitParUnite ? champ.label.trim().slice(0, -finUnite.length).trimEnd() : champ.label
  const uniteDansNom = unite && (!champ.labelAvecUnite || libelleFinitParUnite)
  return (
    <div>
      <Label htmlFor={id}>
        {base}{uniteDansNom && <span className="sr-only"> {finUnite}</span>}
      </Label>
      {/* T16 (K8 paire 5) — l'unité est COLLÉE au champ (même cadre), plus posée à l'écart. */}
      <div className="flex items-stretch">
        <Input
          id={id}
          type={nombre ? 'number' : champ.type === 'date' ? 'date' : 'text'}
          className={nombre ? (unite ? 'min-h-12 rounded-r-none' : 'min-h-12') : undefined}
          step={nombre ? 'any' : undefined}
          inputMode={nombre ? 'decimal' : undefined}
          value={valeur}
          disabled={disabled}
          aria-invalid={erreur ? 'true' : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        {unite && (
          <span aria-hidden="true" className="flex min-w-12 shrink-0 items-center justify-center rounded-r-md border border-l-0 border-input bg-muted px-2 text-sm font-medium">
            {unite}
          </span>
        )}
      </div>
      {champ.conversion && String(valeur ?? '').trim() !== '' && Number.isFinite(n) && (
        <p className="mt-1 text-xs text-muted-foreground">
          ≈ {formatNumber(n * champ.conversion.facteur, { maxDecimals: 1 })} {champ.conversion.unite}
        </p>
      )}
      {inhabituel && (
        <p className="mt-1 text-xs text-warning">
          Valeur inhabituelle — vérifiez : {valeur}{champ.unite ? ` ${champ.unite}` : ''}
        </p>
      )}
      {erreur && <p role="alert" className="mt-1 text-xs text-destructive">{erreur}</p>}
    </div>
  )
}

// CIQ601 — « non relevé » + motif sous une mesure. L'erreur du serveur
// (motif manquant ou inconnu) s'affiche sous la case, jamais une validation
// locale.
function NonReleve({ id, motif, onChange, disabled, erreur }) {
  const coche = motif !== undefined
  // AVIS344 — replié : tant que rien n'est déclaré « non relevé », un simple lien
  // sous le champ (un toucher le déclare) ; la case et le motif n'apparaissent qu'ensuite.
  if (!coche) {
    return (
      <button
        type="button" id={`${id}-nr`} disabled={disabled}
        className="mt-1 inline-flex min-h-9 items-center text-xs text-muted-foreground underline underline-offset-2"
        onClick={() => onChange('')}
      >
        Je n’ai pas pu le relever
      </button>
    )
  }
  return (
    <div className="mt-1">
      <label htmlFor={`${id}-nr`} className="flex min-h-9 items-center gap-2 text-xs text-muted-foreground">
        <Checkbox
          id={`${id}-nr`}
          checked={coche}
          disabled={disabled}
          onCheckedChange={(c) => onChange(c === true ? '' : undefined)}
        />
        Non relevé
      </label>
      {coche && (
        <div>
          <Label htmlFor={`${id}-motif`} className="sr-only">Motif — non relevé</Label>
          <Select value={motif || undefined} onValueChange={onChange} disabled={disabled}>
            <SelectTrigger id={`${id}-motif`}><SelectValue placeholder="Motif (obligatoire)" /></SelectTrigger>
            <SelectContent>
              {MOTIFS_NON_RELEVE.map((m) => (
                <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {erreur && <p role="alert" className="mt-1 text-xs text-destructive">{erreur}</p>}
    </div>
  )
}

// AVIS327 — mesures pas encore parties, toutes catégories (le wizard monte un
// formulaire par onglet) ; UN seul formulaire porte la garde de sortie, car un
// routeur n'accepte qu'un `useBlocker` à la fois.
const enAttente = new Set()
const gardien = new Set()

function GardeSortie() {
  const { confirm } = useConfirmDialog()
  let blocker = null
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- repli hors routeur data, comme useNavigationGuard
    blocker = useBlocker(({ currentLocation, nextLocation }) => (
      enAttente.size > 0 && currentLocation.pathname !== nextLocation.pathname))
  } catch {
    blocker = null
  }
  useEffect(() => {
    if (blocker?.state !== 'blocked') return undefined
    let vivant = true
    confirm({
      title: 'Mesures non enregistrées',
      description: 'Une mesure tapée n’est pas encore partie.',
      cancelLabel: 'Rester', confirmLabel: 'Quitter quand même', destructive: true,
    }).then((ok) => { if (vivant) (ok ? blocker.proceed?.() : blocker.reset?.()) })
    return () => { vivant = false }
  }, [blocker, blocker?.state, confirm])
  return null
}

export default function VisiteMesuresForm({
  visiteId, categorie, libelle, valeurs, onSaved, lectureSeule, gabarit, nonReleves, declare,
  baseUpdatedAt, bornes, libelles,
}) {
  // E8 (T2) — le libellé SERVI (checklist[].champs[].libelle, unité comprise) prime sur le local :
  // l'onglet et la liste « Il manque encore » disent la même chose. Repli sur le libellé local.
  const schema = schemaMesures(categorie, gabarit).map((c0) => {
    const c = libelles?.[c0.key] ? { ...c0, label: libelles[c0.key], labelAvecUnite: true } : c0
    return bornes?.[c.key] ? { ...c, ...bornes[c.key] } : c
  })
  const ci = gabarit === GABARIT_CI
  const [form, setForm] = useState(() => formDepuisValeurs(schema, valeurs))
  const [nr, setNr] = useState(() => (ci ? nonRelevesDeCategorie(nonReleves, categorie) : {}))
  const [erreurs, setErreurs] = useState({})
  const [saving, setSaving] = useState(false)
  // AVIS21 — `{etat}` (appel en ligne) ou `{clientOpId}` (op en file).
  const [synchro, setSynchro] = useState(null)
  // AVIS51 — la file persistée de CETTE visite est relue au montage (et à chaque
  // changement de file) : après fermeture/réouverture, les mesures en attente
  // se superposent aux valeurs servies avec « Enregistré sur l'appareil ».
  const avaitUneOp = useRef(false)
  // AVIS327 — `modifie` = saisie pas encore envoyée ; les envois sont
  // sérialisés ; au démontage, la saisie restante part par la MÊME écriture
  // (file comprise). `saisi` : la file relue n'écrase jamais une frappe.
  const moi = useRef({})
  const modifie = useRef(false)
  const saisi = useRef(false)
  const enCours = useRef(0)
  const chaine = useRef(Promise.resolve())
  const dernier = useRef(null)
  // AVIS328 (T2) — champs qui viennent de se masquer : `null` part UNE fois, puis plus rien.
  const aEffacer = useRef(new Set())
  const [garde, setGarde] = useState(false)
  useEffect(() => () => {
    const jeton = moi.current
    enAttente.delete(jeton)
    gardien.delete(jeton)
    if (modifie.current && dernier.current) {
      modifie.current = false
      enregistrerMesures(visiteId, ...dernier.current).catch(() => undefined)
    }
  }, [visiteId, categorie])
  const onSavedRef = useRef(onSaved)
  useEffect(() => { onSavedRef.current = onSaved })
  useEffect(() => {
    let vivant = true
    const lire = () => opsEnAttente(visiteId).then((ops) => {
      if (!vivant) return
      const op = [...(ops || [])].reverse().find(
        (o) => o.opType === VISITE_OPS.MESURES && o.payload?.categorie === categorie)
      if (op) {
        if (!avaitUneOp.current && !saisi.current) setForm(formDepuisValeurs(schemaMesures(categorie, gabarit), op.payload.valeurs))
        avaitUneOp.current = true
        setSynchro({ etat: op.serverError ? 'echec' : 'appareil', file: true })
      } else if (avaitUneOp.current) {
        // L'op est partie : la valeur servie remplace la valeur locale.
        avaitUneOp.current = false
        setSynchro({ etat: 'envoye' })
        onSavedRef.current?.()
      }
    }).catch(() => undefined)
    lire()
    const desabonner = onOfflineOutboxChange(lire)
    return () => { vivant = false; desabonner() }
  }, [visiteId, categorie, gabarit])


  const suivre = () => {
    if (modifie.current || enCours.current > 0) enAttente.add(moi.current)
    else enAttente.delete(moi.current)
  }
  const touche = () => {
    modifie.current = true
    saisi.current = true
    suivre()
    if (gardien.size === 0) gardien.add(moi.current)
    if (gardien.has(moi.current)) setGarde(true)
  }

  const effacerErreur = (cle) => {
    touche()
    setErreurs((prev) => (prev[cle] ? { ...prev, [cle]: undefined } : prev))
  }

  const setChamp = (key, v) => {
    setForm((prev) => {
      const suite = { ...prev, [key]: v }
      // AVIS328 (T2) — un champ qui devient masqué est vidé (jamais une valeur fantôme
      // relue à l'écran « Vérifier ») et son `null` est mémorisé pour le prochain envoi.
      for (const c of schema) {
        if (estMasque(c, suite) && !estMasque(c, prev)) {
          suite[c.key] = ''
          aEffacer.current.add(c.key)
        }
      }
      // AVIS328 — cocher « non mesurable » vide le champ qu'elle coupe.
      if (v === true) for (const c of schema) if (c.desactiveSi === key) suite[c.key] = ''
      return suite
    })
    effacerErreur(key)
  }

  // Cocher « non relevé » vide la valeur (une mesure ne peut pas être à la fois
  // relevée et non relevée) ; décocher ne ressaisit rien.
  const setNonReleve = (cle, motif, viderChamp) => {
    setNr((prev) => {
      const suite = { ...prev }
      if (motif === undefined) delete suite[cle]
      else suite[cle] = motif
      return suite
    })
    if (motif !== undefined && viderChamp) viderChamp()
    effacerErreur(`_non_releves.${cle}`)
  }

  const setLigne = (listeKey, index, sousKey, v) => {
    setForm((prev) => {
      const lignes = prev[listeKey].map((l, i) => (i === index ? { ...l, [sousKey]: v } : l))
      return { ...prev, [listeKey]: lignes }
    })
    effacerErreur(listeKey)
  }

  const setSousObjet = (listeKey, index, objetKey, sousKey, v) => {
    touche()
    setForm((prev) => {
      const lignes = prev[listeKey].map((l, i) => (
        i === index ? { ...l, [objetKey]: { ...l[objetKey], [sousKey]: v } } : l))
      return { ...prev, [listeKey]: lignes }
    })
  }

  const ajouterLigne = (champ) => {
    touche()
    setForm((prev) => ({ ...prev, [champ.key]: [...prev[champ.key], nouvelleLigne(champ, prev[champ.key])] }))
  }

  const supprimerLigne = (champ, index) => {
    touche()
    setForm((prev) => ({ ...prev, [champ.key]: prev[champ.key].filter((_, i) => i !== index) }))
  }

  const payload = (formCourant = form) => {
    const out = payloadDepuisForm(schema, formCourant, aEffacer.current)
    if (ci) {
      // Les états « non relevé » partent TELS QUELS (motif vide compris : le
      // serveur répond « Motif requis »).
      out._non_releves = { ...nr }
    }
    return out
  }
  useEffect(() => { dernier.current = [categorie, payload(), baseUpdatedAt] })

  if (schema.length === 0) return null

  const submit = (e) => {
    e.preventDefault()
    // T5/V5 (AVIS301) — un envoi est déjà parti (sortie de champ, clic précédent) et rien n'a
    // été retapé depuis : un second clic ne remet pas la même écriture en file.
    if (enCours.current > 0 && !modifie.current) return chaine.current
    return enregistrer(form)
  }

  // CSV9 — « Confirmer » : la valeur que la FICHE du lead porte déjà devient la
  // mesure, enregistrée d'une touche (même appel que « Enregistrer »).
  const confirmer = (champ, valeur) => {
    const saisie = champ.type === 'tribool' ? (valeur ? 'oui' : 'non') : String(valeur)
    const suite = { ...form, [champ.key]: saisie }
    setForm(suite)
    return enregistrer(suite)
  }

  // AVIS327 — une écriture à la fois ; la charge utile est figée à l'appel.
  const enregistrer = (formCourant, silencieux = false) => {
    const corps = payload(formCourant)
    const efface = [...aEffacer.current]
    modifie.current = false
    enCours.current += 1
    suivre()
    const envoi = chaine.current.then(() => envoyer(corps, silencieux, efface))
    chaine.current = envoi
    return envoi.finally(() => { enCours.current -= 1; suivre() })
  }

  // AVIS327 — quitter un champ modifié l'enregistre (jamais à chaque frappe) ;
  // vers « Enregistrer les mesures », c'est ce bouton qui enregistre ; quitter un
  // simple bouton (Ajouter, Supprimer…) n'est pas quitter un champ.
  const surSortieChamp = (e) => {
    const t = e.target
    const champ = t.tagName !== 'BUTTON' || t.getAttribute('role') || t.hasAttribute('aria-pressed')
    // AVIS328 (T2) — Oui / Non / Effacer forment UN champ : passer de l'un à l'autre n'est pas
    // en sortir ; l'enregistrement part quand le focus quitte le groupe (comme tout champ).
    const groupe = t.closest?.('[role="group"]')
    if (groupe && e.relatedTarget && groupe.contains(e.relatedTarget)) return
    if (champ && !lectureSeule && modifie.current && e.relatedTarget?.type !== 'submit') enregistrer(form, true)
  }

  const envoyer = async (corps, silencieux, efface = []) => {
    setSaving(true)
    setErreurs({})
    setSynchro({ etat: 'envoi' })
    try {
      // VTA10 — même appel, mais via le branchement offline : hors réseau
      // l'op part dans la file de module `visites` et on le DIT.
      const res = await enregistrerMesures(visiteId, categorie, corps, baseUpdatedAt)
      // Le `null` d'un champ masqué est parti (ou est dans la file) : il n'est plus renvoyé.
      for (const cle of efface) aEffacer.current.delete(cle)
      if (res.queued) {
        setSynchro({ clientOpId: res.clientOpId })
        // T5/V2 (AVIS301) — un seul message : l'état par élément « Enregistré sur l'appareil » le dit déjà.
      } else {
        setSynchro({ etat: 'envoye' })
        onSaved?.(res.data?.data)
        if (!silencieux) toast.success('Mesures enregistrées.')
      }
    } catch (err) {
      const data = err?.response?.data
      // Erreur sous champ : c'est le champ qui le dit, pas un « échec » d'envoi.
      setSynchro(data?.erreurs ? null : { etat: 'echec' })
      if (data?.erreurs) setErreurs(data.erreurs)
      else toast.error('Enregistrement des mesures impossible.')
    } finally {
      setSaving(false)
    }
  }

  const idDe = (...morceaux) => `visite-mesure-${categorie}-${morceaux.join('-')}`
  const coupeurs = new Set(schema.map((c) => c.desactiveSi).filter(Boolean))

  const rendreChampTop = (champ) => {
    const id = idDe(champ.key)
    const cle = cleNonReleve(null, null, champ.key)
    const motif = nr[cle]
    const fiche = declare?.[champ.key]
    const vide = form[champ.key] === '' || form[champ.key] == null
    return (
      <div key={champ.key}>
        <ChampScalaire
          champ={champ} id={id} valeur={form[champ.key]}
          disabled={lectureSeule || motif !== undefined || Boolean(champ.desactiveSi && form[champ.desactiveSi])}
          erreur={erreurs[champ.key]}
          coupeur={coupeurs.has(champ.key)} segmente={!ci}
          onChange={(v) => setChamp(champ.key, v)}
        />
        {ci && fiche && vide && motif === undefined && !lectureSeule && champ.type !== 'list' && (
          <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
            <span>Sur la fiche : {fiche.libelle}</span>
            <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => confirmer(champ, fiche.valeur)}>
              Confirmer
            </Button>
          </p>
        )}
        {ci && champ.type !== 'bool' && (
          <NonReleve
            id={id} motif={motif} disabled={lectureSeule}
            erreur={erreurs[`_non_releves.${cle}`]}
            onChange={(m) => setNonReleve(cle, m, () => setChamp(champ.key, ''))}
          />
        )}
      </div>
    )
  }

  const rendreListe = (champ) => {
    const lignes = form[champ.key] ?? []
    return (
      <fieldset key={champ.key} className="space-y-2 sm:col-span-2" data-testid={`visite-liste-${champ.key}`}>
        <legend className="text-sm font-medium">{champ.label}</legend>
        {champ.aide && <p className="text-xs text-muted-foreground">{champ.aide}</p>}
        {lignes.length === 0 && (
          <p className="text-xs text-muted-foreground">Aucun élément saisi.</p>
        )}
        {lignes.map((ligne, index) => (
          <Card key={ligne.id || index} className="space-y-2 p-3" data-testid={`visite-ligne-${champ.key}-${ligne.id || index}`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">{champ.itemLabel} {index + 1}</p>
              {!lectureSeule && (
                <Button
                  type="button" size="sm" variant="ghost"
                  aria-label={`Supprimer ${champ.itemLabel.toLowerCase()} ${index + 1}`}
                  onClick={() => supprimerLigne(champ, index)}
                >
                  Supprimer
                </Button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {champ.forme.map((sous) => {
                const base = [champ.key, ligne.id || index]
                if (sous.type === 'objet') {
                  return (
                    <fieldset key={sous.key} className="space-y-2 sm:col-span-2">
                      <legend className="text-xs font-medium text-muted-foreground">{sous.label}</legend>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {sous.forme.map((feuille) => (
                          <ChampScalaire
                            key={feuille.key}
                            champ={{ ...feuille, label: `${sous.label} — ${feuille.label}` }}
                            id={idDe(...base, sous.key, feuille.key)}
                            valeur={ligne[sous.key]?.[feuille.key] ?? ''}
                            disabled={lectureSeule}
                            onChange={(v) => setSousObjet(champ.key, index, sous.key, feuille.key, v)}
                          />
                        ))}
                      </div>
                    </fieldset>
                  )
                }
                const id = idDe(...base, sous.key)
                const cle = cleNonReleve(champ.key, champ.id ? ligne.id : null, sous.key)
                const motif = nr[cle]
                return (
                  <div key={sous.key}>
                    <ChampScalaire
                      champ={sous} id={id} valeur={ligne[sous.key]}
                      disabled={lectureSeule || motif !== undefined}
                      onChange={(v) => setLigne(champ.key, index, sous.key, v)}
                    />
                    {ci && sous.nonReleve && (
                      <NonReleve
                        id={id} motif={motif} disabled={lectureSeule}
                        erreur={erreurs[`_non_releves.${cle}`]}
                        onChange={(m) => setNonReleve(cle, m, () => setLigne(champ.key, index, sous.key, ''))}
                      />
                    )}
                  </div>
                )
              })}
            </div>
          </Card>
        ))}
        {!lectureSeule && (
          <Button type="button" size="sm" variant="outline" onClick={() => ajouterLigne(champ)}>
            {champ.addLabel}
          </Button>
        )}
        {erreurs[champ.key] && (
          <p role="alert" className="mt-1 text-xs text-destructive">{erreurs[champ.key]}</p>
        )}
      </fieldset>
    )
  }

  // ALEA64 : toute clé d'erreur ni champ du schéma (ni sous-clé de liste) ni
  // `_non_releves.*` (ex. `statut`, `corps`, `categorie`) est affichée en
  // alerte — sinon le refus serveur reste muet.
  // AVIS328 — un champ sans objet (ex. pompe actuelle quand il n'y en a pas) est
  // masqué : il ne se remplit pas, sa valeur n'est ni vidée ni envoyée vide.
  // La case « non mesurable » s'affiche juste AVANT le champ qu'elle coupe.
  const visibles = schema
    .filter((c) => !coupeurs.has(c.key) && !(c.masqueSi && form[c.masqueSi[0]] === c.masqueSi[1]))
    .flatMap((c) => (c.desactiveSi ? [schema.find((d) => d.key === c.desactiveSi), c].filter(Boolean) : [c]))

  // T11 (K8) — champs consécutifs d'une même `section` réunis sous un titre.
  const blocs = []
  for (const c of visibles) {
    const precedent = blocs.at(-1)
    if (precedent && precedent.section === c.section) precedent.champs.push(c)
    else blocs.push({ section: c.section, champs: [c] })
  }
  const rendreElement = (champ, i, liste) => {
    if (champ.type === 'list') return rendreListe(champ)
    if (!champ.groupe) return rendreChampTop(champ)
    if (liste[i - 1]?.groupe === champ.groupe) return null
    return (
      <fieldset key={champ.groupe} className="space-y-2 rounded-md border border-border p-2 sm:col-span-2">
        <legend className="px-1 text-sm font-medium">{champ.groupe}</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {liste.filter((c) => c.groupe === champ.groupe).map(rendreChampTop)}
        </div>
      </fieldset>
    )
  }

  const erreursHorsChamp = Object.entries(erreurs).filter(
    ([k]) => !k.startsWith('_non_releves.')
      && !schema.some((c) => k === c.key || k.startsWith(`${c.key}.`) || k.startsWith(`${c.key}[`)),
  )


  return (
    <Card className="p-3" data-testid={`visite-mesures-${categorie}`}>
      {garde && <GardeSortie />}
      <form noValidate onSubmit={submit} onBlur={surSortieChamp} className="space-y-3">
        <p className="text-sm font-medium">Mesures — {libelle}</p>
        {/* T16 (K8 paire 5) — dit que rien n'attend le bouton du bas (AVIS327 enregistre à la sortie du champ). */}
        {!lectureSeule && (
          <p className="text-xs text-muted-foreground" data-testid="mesures-auto">
            Chaque réponse s’enregistre quand vous quittez le champ. Le bouton du bas est facultatif : il enregistre tout de suite.
          </p>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {blocs.map((b, k) => (b.section ? (
            <div key={b.section} className="space-y-2 border-t border-border pt-2 sm:col-span-2">
              <h3 className="text-sm font-semibold">{b.section}</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{b.champs.map(rendreElement)}</div>
            </div>
          ) : <Fragment key={`bloc-${k}`}>{b.champs.map(rendreElement)}</Fragment>))}
        </div>
        {erreursHorsChamp.map(([k, msg]) => (
          <p key={k} role="alert" className="text-xs text-destructive">{String(msg)}</p>
        ))}
        {!lectureSeule && (
          <div className="flex flex-wrap items-center gap-2">
            {/* T18 (K8) — bouton secondaire : l'enregistrement se fait déjà à la sortie de chaque champ. */}
            <Button type="submit" variant="outline" className="min-h-12 w-full" disabled={saving}>Enregistrer les mesures</Button>
            {/* AVIS21 — l'état de synchro des mesures, en texte + icône. */}
            {synchro && (
              <EtatSynchro
                libelle="Mesures"
                etat={synchro.etat}
                clientOpId={synchro.clientOpId}
                onReessayer={synchro.clientOpId ? undefined
                  : (synchro.file ? () => { viderFilesVisites() } : () => enregistrer(form))}
              />
            )}
          </div>
        )}
      </form>
    </Card>
  )
}
