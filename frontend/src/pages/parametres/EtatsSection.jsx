import { AlertCircle, ChevronUp, ChevronDown, Plus, Trash2 } from 'lucide-react'
import { Badge, Button, EmptyState, IconButton, Spinner } from '../../ui'
import EchecLecture from './EchecLecture'
import { EtatEnregistrement, PhraseLectureSeule } from './SectionEnregistrement'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import { isAnyFormDirty } from '../../ui/useDirtyGuard'

/* Éléments d'écran PARTAGÉS des sections Paramètres « listes éditables »
   (Checklist, Kits, Sécurité & terrain, Shot list) : état de chargement /
   d'échec avec « Réessayer », et grappe d'actions d'une ligne (monter,
   descendre, actif, supprimer). Un seul endroit — jamais recopiés. */

/** Ligne « Chargement… » d'une section. */
export function ChargementTexte() {
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Spinner className="size-4 text-primary" /> Chargement…
    </p>
  )
}

/** Page entière en cours de chargement. */
export function PageChargement() {
  return (
    <div className="page">
      <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
        <Spinner /> Chargement…
      </p>
    </div>
  )
}

/** Page de réglages : en-tête (titre, sous-titre, actions) puis contenu. */
export function PageReglages({ titre, sousTitre, actions = null, children }) {
  // Cet écran se quitte par une route : la saisie serait perdue sans question.
  useNavigationGuard(isAnyFormDirty)
  return (
    <div className="page pe-ecran">
      <div className="page-header">
        <h1 className="page-title">{titre}</h1>
        <div className="page-subtitle">{sousTitre}</div>
        {actions}
      </div>
      {children}
    </div>
  )
}

/** Pied de formulaire de réglages : bouton « Enregistrer » à droite. */
export function PiedFormulaire({ saving, disabled, resultat, lectureSeule = false }) {
  if (lectureSeule) return <PhraseLectureSeule />
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <EtatEnregistrement resultat={resultat} />
      <Button type="submit" loading={saving} disabled={disabled}>
        {saving ? 'Enregistrement…' : 'Enregistrer'}
      </Button>
    </div>
  )
}

/** Formulaire de réglages : cartes puis pied « Enregistrer ». En lecture
    seule, les champs sont inertes : le serveur refuserait l'écriture. */
export function FormulaireReglages({ onSubmit, saving, disabled, resultat, lectureSeule, children }) {
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={Boolean(lectureSeule)} className="contents">{children}</fieldset>
      <PiedFormulaire saving={saving} disabled={disabled} resultat={resultat}
        lectureSeule={lectureSeule} />
    </form>
  )
}

/** Chargement ou erreur d'une page de lecture seule (Fiabilité). */
export function EtatPageLecture({ loading, erreur, onRetry, titre }) {
  if (loading) {
    return <div className="flex items-center justify-center py-16"><Spinner /></div>
  }
  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="text-xl font-semibold">{titre}</h1>
      <EchecLecture erreur={erreur} onRetry={onRetry} />
    </div>
  )
}

/** Échec de chargement d'une liste d'administration (état vide + message fixe). */
export function ErreurChargementListe({ title }) {
  return (
    <EmptyState title={title}
      description="Une erreur est survenue lors du chargement." className="py-6" />
  )
}

/** Bouton « supprimer » (icône corbeille) d'une ligne de liste. */
export function BoutonSupprimerLigne({ label, onClick, size = 'sm' }) {
  return (
    <IconButton size={size} variant="outline" label={label}
      className="text-destructive hover:text-destructive"
      onClick={onClick}>
      <Trash2 className="size-4" aria-hidden="true" />
    </IconButton>
  )
}

/** Bouton bascule « Actif / Inactif » d'une ligne de liste. */
export function BoutonActifInactif({ actif, onClick, avecTitre = true }) {
  return (
    <Button type="button" size="sm"
      variant={actif ? 'success' : 'secondary'}
      title={avecTitre ? (actif ? 'Désactiver' : 'Activer') : undefined}
      onClick={onClick}>
      {actif ? 'Actif' : 'Inactif'}
    </Button>
  )
}

/** Cadre en pointillés du formulaire de création en bas d'une liste. */
export function ZoneCreation({ visible = true, children }) {
  if (!visible) return null
  return (
    <div className="mt-3 rounded-lg border border-dashed border-border p-3">
      {children}
    </div>
  )
}

/** Rangée de champs d'un formulaire de création. */
export function LigneChamps({ children }) {
  return <div className="flex flex-wrap gap-1.5">{children}</div>
}

/** Chargement, puis erreur + Réessayer ; `null` quand tout va bien. */
export function EtatChargementSection({ loading, loadError, message, onRetry }) {
  if (loading) {
    return <ChargementTexte />
  }
  if (loadError) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="flex items-center gap-2 text-sm text-destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          {message}
        </p>
        <Button type="button" size="sm" variant="outline" onClick={onRetry}>Réessayer</Button>
      </div>
    )
  }
  return null
}

export function ActionsLigneParam({
  s, i, total, move, toggleActif, del, labelSupprimer, titreActif = false,
}) {
  return (
    <div className="ml-auto flex items-center gap-1">
      <IconButton size="sm" variant="ghost" label="Monter"
        disabled={i === 0} onClick={() => move(i, -1)}>
        <ChevronUp className="size-4" aria-hidden="true" />
      </IconButton>
      <IconButton size="sm" variant="ghost" label="Descendre"
        disabled={i === total - 1} onClick={() => move(i, 1)}>
        <ChevronDown className="size-4" aria-hidden="true" />
      </IconButton>
      <BoutonActifInactif actif={s.actif} avecTitre={titreActif}
        onClick={() => toggleActif(s)} />
      {s.protege ? (
        <Badge tone="info">système</Badge>
      ) : (
        <IconButton size="sm" variant="outline" label={labelSupprimer}
          className="text-destructive hover:text-destructive"
          onClick={() => del(s)}>
          <Trash2 className="size-4" aria-hidden="true" />
        </IconButton>
      )}
    </div>
  )
}

/** Bouton d'ajout au bout d'une ligne de création. */
export function BoutonAjouter(props) {
  return (
    <Button type="button" {...props}>
      <Plus className="size-4" aria-hidden="true" /> Ajouter
    </Button>
  )
}
