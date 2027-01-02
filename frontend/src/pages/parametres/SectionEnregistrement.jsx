import { Save, CheckCircle2 } from 'lucide-react'
import { Button, Spinner } from '../../ui'
import { PORTEE_REGLAGES } from './porteeReglages'

/* Éléments d'écran PARTAGÉS des sections Paramètres qui s'enregistrent d'un
   bloc (Statuts, Documents, Tarification) : bouton « Enregistrer / Enregistré ! »
   et état de chargement. Un seul endroit — jamais recopiés section par section. */

/* TP-39 — ce qu'est devenu le dernier enregistrement, dit à côté du bouton et
   gardé jusqu'à la prochaine modification (`useResultatEnregistrement`). */
export function EtatEnregistrement({ resultat }) {
  if (!resultat) return null
  return resultat.ok ? (
    <span role="status" className="inline-flex items-center gap-1 text-sm text-success">
      <CheckCircle2 className="size-4" aria-hidden="true" /> Enregistré
    </span>
  ) : (
    <span role="alert" className="text-sm text-destructive">{resultat.phrase}</span>
  )
}

/* TP-42 — en lecture seule, la phrase prend la place du bouton. Les onglets de
   `TABS_ECRITURE_PARAMETRES` la disent déjà en tête de page : là, la section
   retire seulement son bouton. */
export function PhraseLectureSeule() {
  return (
    <p data-testid="section-lecture-seule" className="text-sm text-muted-foreground">
      Lecture seule : votre rôle ne permet pas de modifier ces réglages.
    </p>
  )
}

/* TP-40 — ce que change l'enregistrement, et ce que le client garde. Rien tant
   que la portée de la section n'est pas établie (`porteeReglages.js`). */
export function PhrasePortee({ section, className = '' }) {
  const phrases = PORTEE_REGLAGES[section]
  if (!phrases) return null
  return (
    <div data-testid={`portee-${section}`}
      className={`flex flex-col gap-0.5 text-xs text-muted-foreground ${className}`}>
      {phrases.map(phrase => <p key={phrase}>{phrase}</p>)}
    </div>
  )
}

/* Après un succès le bouton lui-même dit « Enregistré ! » (pas de second
   message) ; après un échec la phrase paraît à côté de lui. */
export function BoutonEnregistrer({ save, saving, resultat, desactive = false, lectureSeule = false, portee }) {
  if (lectureSeule) return <PhraseLectureSeule />
  const saved = Boolean(resultat?.ok)
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" onClick={save} loading={saving}
        disabled={saving || desactive} variant={saved ? 'success' : 'default'}>
        {saved
          ? <><CheckCircle2 className="size-4" aria-hidden="true" /> Enregistré !</>
          : <><Save className="size-4" aria-hidden="true" /> Enregistrer</>}
      </Button>
      {!saved && <EtatEnregistrement resultat={resultat} />}
      <PhrasePortee section={portee} />
    </span>
  )
}

/* AERR56 — la lecture du réglage a échoué : on ne propose JAMAIS le formulaire
   (un formulaire vide ou par défaut, enregistré, écraserait la configuration
   serveur). Avis + « Réessayer » qui relance la lecture. */
export function LectureEchouee({ onRetry }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
      <span>Réglages non chargés : rien n’a été modifié.</span>
      <Button type="button" size="sm" variant="outline" onClick={onRetry}>Réessayer</Button>
    </div>
  )
}

export function ChargementSection() {
  return (
    <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
      <Spinner className="size-4 text-primary" /> Chargement…
    </div>
  )
}
