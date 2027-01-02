// Briques de présentation partagées de la page Paramètres (D1).
// Restylées sur le système de design (@/ui — Groupe G) tout en conservant
// EXACTEMENT le même rendu fonctionnel, les mêmes libellés et le même
// comportement (J48). Aucun réglage, aucun appel API n'est ajouté ni retiré.
import { Children, cloneElement, isValidElement, useContext, useEffect, useId, useRef, useState } from 'react'
import { Trash2, Pencil, Plus, X, ImageOff, UploadCloud } from 'lucide-react'
import {
  Card, CardContent, Label, Input, Button, IconButton, Spinner, EmptyState,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import useAccesMontant from '../../features/parametres/useAccesMontant'
import { ancre } from './ancres'
import { LIMITES } from './limites'
import { ACCEPTED, MAX_MB, mediaUrl } from './peConstants'
import { useConfirmDialog } from '../../ui/confirm'
import EchecLecture from './EchecLecture'
import { PhraseLectureSeule } from './SectionEnregistrement'
import { ErreursChamps, ValeursAvant, erreursDeReponse } from './valeursAvant'
import { useEcritureSure } from './ecrituresConcurrentes'
import { frenchError } from '../../lib/frenchError'

// ── SVG helper ────────────────────────────────────────────────────────────────
// Conservé : les icônes de titre de section sont passées en tracés SVG bruts
// par chaque section. Couleur héritée (currentColor) → suit les tokens.
export function Ic({ size = 16, color = 'currentColor', sw = 1.8, children }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round"
      style={{ flexShrink: 0, display: 'block' }}>
      {children}
    </svg>
  )
}

// ── Carte de section ──────────────────────────────────────────────────────────
// Carte + contenu au gabarit des sections Paramètres (`pt-4 sm:pt-5`), jamais
// recopié section par section ; `className` remplace le gabarit du contenu.
export function CarteSection({ className = 'pt-4 sm:pt-5', children, ...rest }) {
  return (
    <Card>
      <CardContent className={className} {...rest}>
        {children}
      </CardContent>
    </Card>
  )
}

/** Carte « Chargement… » d'une section en cours de lecture. */
export function ChargementCarte() {
  return (
    <CarteSection>
      <Spinner /> <span className="text-xs text-muted-foreground">Chargement…</span>
    </CarteSection>
  )
}

// ── Type d'un champ personnalisé ──────────────────────────────────────────────
export function SelectTypeChamp({ value, onValueChange }) {
  return (
    <div className="w-[120px]">
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger aria-label="Type du champ"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="text">Texte</SelectItem>
          <SelectItem value="number">Nombre</SelectItem>
          <SelectItem value="date">Date</SelectItem>
          <SelectItem value="choice">Choix</SelectItem>
          <SelectItem value="boolean">Oui/Non</SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}

// ── Section header ────────────────────────────────────────────────────────────
// Pastille d'icône + titre. Restylé en tokens (primary par défaut) ; chaque
// section garde son icône.
export function SectionTitle({ icon, label }) {
  return (
    <div className="mb-4 flex items-center gap-2.5">
      {icon && (
        <span className="flex size-7 items-center justify-center rounded-lg bg-primary/12 text-primary-text">
          <Ic size={15} color="currentColor" sw={1.8}>{icon}</Ic>
        </span>
      )}
      <h3 {...ancre(label)} className="rounded-sm text-sm font-semibold tracking-tight text-foreground focus:outline-2 focus:outline-offset-4 focus:outline-ring">{label}</h3>
    </div>
  )
}

// ── Field (label au-dessus + contrôle) ─────────────────────────────────────────
// Indicateur de chargement + bandeau d'erreur communs aux sections (ENF19).
export function ChargementErreur({ loading, error }) {
  return (
    <>
      {loading && (
        <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
          <Spinner className="size-3.5 text-primary" /> Chargement…
        </div>
      )}
      {error && <p className="form-error mb-2" role="alert">{error}</p>}
    </>
  )
}

// Sous un champ changé et pas encore enregistré : ce qu'il valait.
function ModifieAvant({ champ }) {
  const avant = useContext(ValeursAvant)?.[champ]
  if (!champ || avant === undefined) return null
  return (
    <p data-testid={`modifie-${champ}`} className="truncate text-[11px] font-medium text-foreground">
      Modifié{avant !== null && `, avant : ${avant}`}
    </p>
  )
}

/** Le refus du serveur pour `champ`, sous son contrôle. */
export function ErreurChamp({ champ, id }) {
  const phrase = useContext(ErreursChamps)?.[champ]
  if (!phrase) return null
  return <p id={id} role="alert" data-testid={`erreur-${champ}`} className="text-xs text-destructive">{phrase}</p>
}

// TP-26 — `aide` : l'explication SOUS le champ, pour garder un libellé court.
// `champ` : le nom du réglage côté serveur ; à défaut, le `name` du contrôle.
// La limite du réglage, s'il en a une, se lit sous le champ avant tout refus.
export function Field({ label, required, htmlFor, aide, champ, limite, children }) {
  const erreurs = useContext(ErreursChamps)
  const idBase = useId()
  const idErreur = `${idBase}-erreur`
  const idAide = `${idBase}-aide`
  const nom = champ ?? Children.toArray(children).find(c => c?.props?.name)?.props.name
  const refuse = Boolean(nom && erreurs?.[nom])
  const phrase = [limite ?? LIMITES[nom], aide].filter(Boolean).join(' ')
  const enfants = Children.toArray(children)
  const seul = enfants.find((c, _, tous) => isValidElement(c) && typeof c.type !== 'string'
    && (tous.length === 1 || (nom && c.props.name === nom))) ?? null
  // Le contrôle a toujours un nom, et dit sa limite et son refus à un lecteur d'écran.
  const id = htmlFor ?? seul?.props.id ?? (seul ? idBase : undefined)
  const decrit = [refuse && idErreur, phrase && idAide, seul?.props['aria-describedby']].filter(Boolean).join(' ')
  const relie = seul ? enfants.map(c => c !== seul ? c : cloneElement(seul, {
    id: seul.props.id ?? id,
    ...(!label && !seul.props['aria-label'] && seul.props.placeholder
      && { 'aria-label': seul.props.placeholder }),
    ...(refuse && { 'aria-invalid': true }),
    ...(decrit && { 'aria-describedby': decrit }),
  })) : children
  return (
    <div className="flex flex-col gap-1.5">
      {label && <Label htmlFor={id} required={required}>{label}</Label>}
      {relie}
      {refuse && <ErreurChamp champ={nom} id={idErreur} />}
      <ModifieAvant champ={nom} />
      {phrase && <p id={idAide} className="text-[11px] text-muted-foreground">{phrase}</p>}
    </div>
  )
}

// Réglage d'argent : la valeur à qui y a droit, « réservé » sinon ; le Technicien n'a pas la ligne.
export function ChampMontant({ administrateur, children, ...champ }) {
  const acces = useAccesMontant({ administrateur })
  if (acces === 'absent') return null
  if (acces === 'visible') return <Field {...champ}>{children}</Field>
  return <Field label={champ.label}><p id={champ.htmlFor} className="text-sm text-muted-foreground">réservé</p></Field>
}

// ── Image upload zone ─────────────────────────────────────────────────────────
// Aperçu de l'image courante + dropzone. Mêmes validations (type/taille), même
// callback onUpload/onDelete — restylé en tokens.
export function UploadZone({ label, hint, currentUrl, onUpload, onDelete, uploading }) {
  const inputRef      = useRef(null)
  const [drag, setDrag] = useState(false)
  const [err,  setErr]  = useState(null)
  const [imgErr, setImgErr] = useState(false)

  const fullUrl = mediaUrl(currentUrl)

  const validate = (file) => {
    if (!ACCEPTED.includes(file.type)) { setErr('Format non supporté (PNG, JPEG, WebP).'); return false }
    if (file.size > MAX_MB * 1024 * 1024) { setErr(`Taille max : ${MAX_MB} Mo.`); return false }
    setErr(null); return true
  }
  const handleFile = (file) => { if (file && validate(file)) { setImgErr(false); onUpload(file) } }
  const handleDrop = (e) => { e.preventDefault(); setDrag(false); handleFile(e.dataTransfer.files[0]) }

  return (
    <div className="pe-depot flex flex-col gap-2.5">
      <p className="text-xs font-medium text-foreground">{label}</p>

      {/* ── Aperçu de l'image courante ── */}
      {fullUrl && (
        <div className="relative">
          <div className="flex min-h-[110px] items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40 p-2.5">
            {imgErr ? (
              <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
                <ImageOff className="size-7" aria-hidden="true" />
                <span className="text-[11px]">Aperçu indisponible</span>
              </div>
            ) : (
              <img
                src={fullUrl}
                alt={label}
                onError={() => setImgErr(true)}
                className="max-h-[90px] max-w-full rounded-md object-contain drop-shadow-sm"
              />
            )}
          </div>
          {/* Bouton supprimer */}
          <button
            type="button" onClick={() => { setImgErr(false); onDelete() }} disabled={uploading}
            title="Supprimer" aria-label={`Supprimer : ${label}`}
            className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full border-2 border-card bg-destructive text-destructive-foreground shadow-ui-sm disabled:opacity-60"
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ── Dropzone ── (le champ fichier, juste après, tient le clavier) */}
      <div
        data-depot=""
        onClick={() => !uploading && inputRef.current?.click()}
        onDragOver={e => { e.preventDefault(); setDrag(true) }}
        onDragLeave={() => setDrag(false)}
        onDrop={handleDrop}
        className={[
          'rounded-lg border-2 border-dashed px-3.5 py-3.5 text-center transition-colors',
          uploading ? 'cursor-default' : 'cursor-pointer',
          drag ? 'border-primary bg-primary/5' : 'border-border bg-muted/40 hover:border-primary/50 hover:bg-accent',
        ].join(' ')}
      >
        {uploading ? (
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Spinner className="size-4 text-primary" /> Téléversement…
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1">
            <UploadCloud className={drag ? 'size-5 text-primary' : 'size-5 text-muted-foreground'} aria-hidden="true" />
            <p className={['text-xs font-medium', drag ? 'text-primary-text' : 'text-muted-foreground'].join(' ')}>
              {fullUrl ? 'Remplacer —' : 'Glissez ou'}{' '}
              <span className="text-primary-text underline">parcourez</span>
            </p>
            <span className="text-[10.5px] text-muted-foreground">{hint}</span>
          </div>
        )}
      </div>

      <input ref={inputRef} type="file" accept={ACCEPTED.join(',')} aria-label={`Choisir un fichier : ${label}`}
        className="sr-only"
        onChange={e => handleFile(e.target.files[0])}/>
      {err && <p className="text-[11.5px] text-destructive">{err}</p>}
    </div>
  )
}

// ── Référentiel block (Catégories / Fournisseurs) ─────────────────────────────
// Liste éditable inline. Mêmes callbacks onCreate/onUpdate/onDelete, même
// confirmation de suppression (dialogue maison, APAR41).
export function ReferentielBlock({
  title, icon, items, onRead, onCreate, onUpdate, onDelete, peutModifier = true, peutSupprimer = true,
  echec = null, relire,
}) {
  // APAR41 — dialogue de confirmation MAISON (jamais window.confirm).
  const { confirmDelete: confirmerSuppression } = useConfirmDialog()
  const [newName, setNewName]       = useState('')
  const [creating, setCreating]     = useState(false)
  const [editId, setEditId]         = useState(null)
  const [editName, setEditName]     = useState('')
  const [editLu, setEditLu]         = useState(null)
  const [busy, setBusy]             = useState(false)
  const [refus, setRefus]           = useState({})
  const ecritureSure = useEcritureSure()
  const inputRef = useRef(null)
  const editRef  = useRef(null)

  useEffect(() => { if (creating) inputRef.current?.focus() }, [creating])
  useEffect(() => { if (editId !== null) editRef.current?.focus() }, [editId])

  // Le refus du serveur se lit sous le champ qu'il concerne.
  const refuser = (cible, e, repli) => setRefus({
    [`nom-${cible}`]: erreursDeReponse(e).nom ?? frenchError(e?.response ? e : { response: { data: e } }, repli),
  })

  const doCreate = async () => {
    const nom = newName.trim(); if (!nom) return
    setBusy(true)
    try { await onCreate(nom); setNewName(''); setCreating(false); setRefus({}) }
    catch (e) { refuser('nouveau', e, 'Ajout impossible.') } finally { setBusy(false) }
  }

  const doUpdate = async () => {
    const nom = editName.trim(); if (!nom) return
    setBusy(true)
    try {
      const changes = await ecritureSure({
        lire: async () => onRead && (await onRead()).find(x => x.id === editId),
        lu: editLu, saisi: { nom }, noms: { nom: 'Nom' },
      })
      if (changes?.nom) await onUpdate(editId, nom)
      setEditId(null)
      setRefus({})
    } catch (e) { refuser(editId, e, 'Renommage impossible.') } finally { setBusy(false) }
  }

  const doDelete = async (id) => {
    if (!(await confirmerSuppression({ title: 'Supprimer ?' }))) return
    try { await onDelete(id) } catch (e) { refuser(id, e, 'Suppression impossible.') }
  }

  return (
    <ErreursChamps.Provider value={refus}>
    <Card role="group" aria-label={title}>
      <CardContent className="pt-4 sm:pt-5">
        <SectionTitle label={title} icon={icon}/>

        <div className="mb-2.5 flex flex-col gap-1.5">
          <EchecLecture erreur={echec} onRetry={relire} />
          {items.length === 0 && !echec && (
            <EmptyState
              title="Aucun élément"
              description={peutModifier ? 'Ajoutez le premier élément avec le bouton ci-dessous.' : undefined}
              className="py-6"
            />
          )}
          {items.map(item => (
            <div key={item.id} role="group" aria-label={item.nom}>
            <div className="flex items-center gap-1.5">
              {editId === item.id ? (
                <>
                  <Input
                    ref={editRef}
                    className="h-8 flex-1 text-sm"
                    value={editName}
                    aria-label={`Nouveau nom de « ${item.nom} »`}
                    onChange={e => { setEditName(e.target.value); setRefus({}) }}
                    onKeyDown={e => { if (e.key === 'Enter') doUpdate(); if (e.key === 'Escape') setEditId(null) }}
                  />
                  {editName.trim() !== item.nom && (
                    <Button type="button" size="sm" disabled={busy || !editName.trim()} onClick={doUpdate}>
                      {busy ? '…' : 'Enregistrer'}
                    </Button>
                  )}
                  <Button type="button" size="sm" variant="outline" aria-label="Annuler" onClick={() => setEditId(null)}>
                    <X className="size-3.5" aria-hidden="true" />
                  </Button>
                </>
              ) : (
                <>
                  <span className="flex-1 py-1.5 text-sm text-foreground">{item.nom}</span>
                  {peutModifier && <IconButton size="sm" variant="ghost" label="Renommer"
                    onClick={() => { setEditId(item.id); setEditName(item.nom); setEditLu({ nom: item.nom }); setRefus({}) }}>
                    <Pencil className="size-3.5" aria-hidden="true" />
                  </IconButton>}
                  {peutSupprimer && <IconButton size="sm" variant="ghost" label="Supprimer"
                    className="text-destructive hover:text-destructive"
                    onClick={() => doDelete(item.id)}>
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </IconButton>}
                </>
              )}
            </div>
            <ErreurChamp champ={`nom-${item.id}`} />
            </div>
          ))}
        </div>
        <ErreurChamp champ="nom-nouveau" />

        {creating ? (
          <div className="flex gap-1.5">
            <Input
              ref={inputRef}
              className="h-9 flex-1 text-sm"
              value={newName}
              onChange={e => { setNewName(e.target.value); setRefus({}) }}
              onKeyDown={e => { if (e.key === 'Enter') doCreate(); if (e.key === 'Escape') { setCreating(false); setNewName('') } }}
              placeholder="Nouveau nom…"
            />
            <Button type="button" size="sm" disabled={busy || !newName.trim()} onClick={doCreate}>
              {busy ? '…' : 'Ajouter'}
            </Button>
            <Button type="button" size="sm" variant="outline" aria-label="Annuler"
              onClick={() => { setCreating(false); setNewName('') }}>
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        ) : !peutModifier ? <PhraseLectureSeule /> : (
          <Button type="button" size="sm" variant="outline" onClick={() => setCreating(true)}>
            <Plus className="size-3.5" aria-hidden="true" /> Ajouter
          </Button>
        )}
      </CardContent>
    </Card>
    </ErreursChamps.Provider>
  )
}
