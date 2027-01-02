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

/* TP-38 — barre collée en bas de l'écran : le bouton se voit sans le chercher.
   Le décalage négatif annule la réserve basse de `.layout-content` (sinon la
   page défile visiblement SOUS la barre). */
export function BarreEnregistrement({ children }) {
  return (
    <div data-testid="barre-enregistrement"
      className="sticky bottom-[-2.5rem] max-[768px]:bottom-[calc(-4.5rem-max(0.9rem,env(safe-area-inset-bottom)))] z-[var(--z-sticky)] flex flex-wrap items-center gap-2 border-t border-border bg-background px-1 py-2 max-sm:[&>button]:flex-1">
      {children}
    </div>
  )
}

const COURT = 40
const phraseDe = ({ nom, avant, apres }) => (
  avant === null || apres === null || avant.length > COURT || apres.length > COURT
    ? nom : `${nom} : de ${avant} à ${apres}`)

/* Ce qui n'est pas encore enregistré, en mots : combien de changements, et le
   premier que l'écran sait nommer (`listerChangements`). */
export function ResumeChangements({ changements = [] }) {
  const n = changements.length
  if (!n) return null
  const nomme = changements.find(c => c.nom)
  return (
    <div data-testid="resume-changements" className="min-w-0 flex-1 basis-52 text-sm max-sm:basis-full">
      <p className="font-medium text-foreground">
        {n === 1 ? '1 changement pas encore enregistré' : `${n} changements pas encore enregistrés`}
      </p>
      {nomme && (
        <p className="truncate text-xs text-muted-foreground">
          {phraseDe(nomme)}{n > 1 && `, et ${n - 1} autre${n > 2 ? 's' : ''}`}
        </p>
      )}
    </div>
  )
}

/* TP-38 — pas de bouton tant que rien n'a changé (`modifie`).
   Après un succès le bouton lui-même dit « Enregistré ! » (pas de second
   message) ; après un échec la phrase paraît à côté de lui. */
export function BoutonEnregistrer({ save, saving, resultat, desactive = false, lectureSeule = false, modifie = true, portee, changements, onAnnuler }) {
  if (lectureSeule) return <PhraseLectureSeule />
  const saved = Boolean(resultat?.ok)
  return (
    <>
      {(modifie || saving || resultat) && (
        <BarreEnregistrement>
          {modifie && <ResumeChangements changements={changements} />}
          {modifie && onAnnuler && (
            <Button type="button" size="sm" variant="outline" disabled={saving} onClick={onAnnuler}>Annuler</Button>
          )}
          <Button type="button" size="sm" onClick={modifie ? save : undefined} loading={saving}
            disabled={saving || desactive} variant={saved ? 'success' : 'default'}>
            {saved
              ? <><CheckCircle2 className="size-4" aria-hidden="true" /> Enregistré !</>
              : <><Save className="size-4" aria-hidden="true" /> Enregistrer</>}
          </Button>
          {!saved && <EtatEnregistrement resultat={resultat} />}
        </BarreEnregistrement>
      )}
      <PhrasePortee section={portee} />
    </>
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
