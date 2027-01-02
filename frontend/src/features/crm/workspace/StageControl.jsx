import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
} from '../../../ui'
import { DropdownMenuLabel } from '../../../ui/DropdownMenu'
import {
  Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from '../../../ui/Sheet'
import useEstTelephone from '../../../hooks/useEstTelephone'
import { jourCourtMaroc } from '../../../lib/dateLocale'
import {
  PIPELINE_STAGES, STAGE_LABELS, CONVERSION_STAGE, NEW_STAGE, COLD_STAGE,
} from '../stages'
import { rottingLevel, thresholdsForIndex } from './rotting.js'

// LW16 — StageControl : l'étape du lead, SIGNED toujours gardé par le dialogue
// de signature, l'ancienneté d'étape teintée par la rampe « rotting ».
// L5F-230 — le parcours : titre d'étape, barres des étapes (Froid à part) et
// bouton « Changer l'étape » ; au téléphone, cinq traits et une ligne qui ouvre
// une feuille du bas.
//
// Contrat de props : { state, onChangeStage(key), onSigne(), disabled,
// historique? }. Ce contrôle ne fait que DÉCLENCHER, jamais patcher : le PATCH
// (et son « Annuler » flottant) vit dans le moteur, la raison du Froid et les
// confirmations dans LeadWorkspace, la signature dans son dialogue.
//
// Clés/labels d'étape : features/crm/stages.js UNIQUEMENT (miroir STAGES.py).

// Le parcours : toutes les étapes sauf Froid, qui se dessine à part.
const PARCOURS = PIPELINE_STAGES.filter((key) => key !== COLD_STAGE)
// Vers Signé et vers Froid, une fenêtre suit : le « … » l'annonce.
const OUVRE_UNE_FENETRE = [CONVERSION_STAGE, COLD_STAGE]

// Le serveur refuse Signé vers Froid : le choix reste listé, inactif, avec la raison.
const refusDe = (cible, courante) => (cible === COLD_STAGE && courante === CONVERSION_STAGE
  ? `sortir de « ${STAGE_LABELS[CONVERSION_STAGE]} » d’abord` : null)

// L'historique sert les étapes par leur libellé (le serveur écrit le choix lisible).
const cleDe = (valeur) => PIPELINE_STAGES.find(
  (key) => key === valeur || STAGE_LABELS[key] === valeur,
)

// Ce que l'historique prouve : les étapes franchies et la date de la dernière
// entrée dans chacune. Rien n'est déduit d'une absence.
function passages(lignes, dateCreation) {
  const rangees = (lignes ?? [])
    .filter((l) => l.kind === 'modification' && l.field === 'stage')
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
  const dates = {}
  const franchies = new Set()
  for (const ligne of rangees) {
    const de = cleDe(ligne.old_value)
    const vers = cleDe(ligne.new_value)
    if (de) franchies.add(de)
    if (vers) {
      franchies.add(vers)
      dates[vers] = ligne.created_at
    }
  }
  // Le lead était « Nouveau » à sa première ligne d'étape : il l'est depuis sa création.
  if (!dates[NEW_STAGE] && cleDe(rangees[0]?.old_value) === NEW_STAGE) {
    dates[NEW_STAGE] = dateCreation
  }
  return { dates, franchies }
}

const anciennete = (jours) => {
  if (jours === 0) return "aujourd'hui"
  return `${jours} ${jours === 1 ? 'jour' : 'jours'}`
}

// Les petites barres de la maquette : une par étape du parcours, remplies jusqu'à
// celle-ci ; Froid, à part, est un trait pointillé.
function BarresEtape({ etape }) {
  if (etape === COLD_STAGE) {
    return <i className="lw-barres lw-barres--froid" aria-hidden="true" />
  }
  const rang = PARCOURS.indexOf(etape)
  return (
    <i className="lw-barres" aria-hidden="true">
      {PARCOURS.map((key, i) => <u key={key} className={i <= rang ? 'lw-barres__plein' : undefined} />)}
    </i>
  )
}

// Le menu des étapes, ancré sur ce qui a été touché (le bouton ou une barre).
// L'ouvrir ne change rien ; Échap le ferme et rend le focus au déclencheur.
function MenuEtapes({ courante, onChoisir, children }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="lw-stage-menu">
        <DropdownMenuLabel className="lw-menu-etapes__titre">Changer l&apos;étape</DropdownMenuLabel>
        {PIPELINE_STAGES.map((key) => {
          const label = STAGE_LABELS[key]
          const ici = key === courante
          const refus = refusDe(key, courante)
          return (
            <DropdownMenuItem
              key={key}
              disabled={ici || !!refus}
              className={refus ? 'lw-etapes__refus' : undefined}
              aria-label={ici ? `${label}, en cours` : refus ? `${label}, ${refus}` : label}
              onSelect={() => onChoisir(key)}
              title={ici ? undefined : refus ?? (key === CONVERSION_STAGE
                ? 'Marquer comme signé (ouvre la signature du devis)'
                : `Passer à « ${label} »`)}
            >
              <span className="lw-menu-etapes__nom">
                <BarresEtape etape={key} />
                {OUVRE_UNE_FENETRE.includes(key) ? `${label}…` : label}
              </span>
              {(ici || refus) && <span className="lw-etapes__encours">{refus ?? 'en cours'}</span>}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default function StageControl({
  state, onChangeStage, onSigne, disabled = false, historique,
}) {
  const server = state.server || {}
  const courante = server.stage
  const jours = server.stage_since_days
  const telephone = useEstTelephone()
  const [feuille, setFeuille] = useState(false)

  const froid = courante === COLD_STAGE
  const rang = PARCOURS.indexOf(courante)
  const niveau = rottingLevel(jours, thresholdsForIndex(PIPELINE_STAGES.indexOf(courante)))
  // Sans historique passé en prop, les lignes embarquées dans la fiche suffisent.
  const { dates, franchies } = passages(
    historique?.length ? historique : server.chatter_recent,
    server.date_creation,
  )

  const etatDe = (key) => {
    if (key === courante) return 'ici'
    // Froid est à part du parcours : ni « passée », ni en gras quand il n'est pas courant.
    if (key === COLD_STAGE) return 'avenir'
    // Un lead Froid ne montre que ce qu'il a réellement franchi, jamais « Signé ».
    if (froid) return franchies.has(key) && key !== CONVERSION_STAGE ? 'fait' : 'avenir'
    return PARCOURS.indexOf(key) < rang ? 'fait' : 'avenir'
  }

  const choisir = (key) => {
    setFeuille(false)
    // SIGNED n'est JAMAIS un PATCH direct : l'acceptation devis+option avance
    // l'étape côté serveur → on ouvre la signature (SigneDialog via le shell).
    if (key === CONVERSION_STAGE) onSigne()
    else onChangeStage(key)
  }

  // ADRG121 — sans `crm_modifier` : étape lisible, jamais modifiable.
  const titre = disabled ? "Vous n'avez pas le droit de modifier l'étape" : "Changer l'étape du lead"
  const nom = STAGE_LABELS[courante] ?? courante

  const situation = (
    <>
      {froid ? 'à part du parcours' : rang >= 0 && `étape ${rang + 1} sur ${PARCOURS.length}`}
      {courante && jours != null && (
        <>
          {' · '}
          <span className={`lw-stage-since lw-stage-since--${niveau}`} data-rotting={niveau}>
            depuis <span className="num">{anciennete(jours)}</span>
          </span>
        </>
      )}
    </>
  )

  if (telephone) {
    return (
      <div className="lw-stage lw-etapes" role="group" aria-label="Étape du lead">
        <div className="lw-etapes__traits" aria-hidden="true">
          {PARCOURS.map((key) => (
            <i key={key} className={`lw-etapes__trait lw-etapes__trait--${etatDe(key)}`} />
          ))}
        </div>
        <Sheet open={feuille} onOpenChange={setFeuille}>
          <SheetTrigger asChild>
            <button type="button" className="lw-stagepill lw-etapes__ligne" disabled={disabled} title={titre}>
              <span>
                <b className="lw-etapes__nom">{nom}</b>
                <span className="lw-etapes__rang"> · {situation}</span>
              </span>
              <ChevronDown aria-hidden="true" size={18} strokeWidth={1.8} />
            </button>
          </SheetTrigger>
          <SheetContent side="bottom" className="lw-etapes-feuille">
            <SheetHeader>
              <SheetTitle>Changer l&apos;étape</SheetTitle>
              <SheetDescription>Étape actuelle : {nom}</SheetDescription>
            </SheetHeader>
            {PIPELINE_STAGES.map((key) => {
              const label = STAGE_LABELS[key]
              const ici = key === courante
              const refus = refusDe(key, courante)
              return (
                <button
                  key={key}
                  type="button"
                  className={`lw-etapes-feuille__choix${refus ? ' lw-etapes__refus' : ''}`}
                  disabled={ici || !!refus}
                  aria-label={ici ? `${label}, en cours` : refus ? `${label}, ${refus}` : label}
                  onClick={() => choisir(key)}
                >
                  <span className="lw-menu-etapes__nom">
                    <BarresEtape etape={key} />
                    {OUVRE_UNE_FENETRE.includes(key) ? `${label}…` : label}
                  </span>
                  {(ici || refus) && <span className="lw-etapes__encours">{refus ?? 'en cours'}</span>}
                </button>
              )
            })}
          </SheetContent>
        </Sheet>
      </div>
    )
  }

  return (
    <div className="lw-stage lw-etapes" role="group" aria-label="Étape du lead">
      <div className="lw-etapes__tete">
        <h2 className="lw-etapes__nom">{nom}</h2>
        <span className="lw-etapes__rang">{situation}</span>
        <MenuEtapes courante={courante} onChoisir={choisir}>
          <button type="button" className="lw-stagepill lw-etapes__changer" disabled={disabled} title={titre}>
            Changer l&apos;étape
            <ChevronDown aria-hidden="true" size={14} strokeWidth={1.8} />
          </button>
        </MenuEtapes>
      </div>
      <div className="lw-etapes__barres">
        {[...PARCOURS, COLD_STAGE].map((key) => {
          const label = STAGE_LABELS[key]
          const etat = etatDe(key)
          const date = etat === 'fait' && dates[key] ? jourCourtMaroc(dates[key]) : ''
          let detail = date
          if (etat === 'ici') detail = 'Vous êtes ici'
          else if (key === COLD_STAGE) detail = 'à part du parcours'
          return (
            <MenuEtapes key={key} courante={courante} onChoisir={choisir}>
              <button
                type="button"
                className={`lw-etapes__pas lw-etapes__pas--${etat}${key === COLD_STAGE ? ' lw-etapes__pas--froid' : ''}`}
                data-etape={key}
                aria-current={etat === 'ici' ? 'step' : undefined}
                disabled={disabled}
              >
                <span>{label}</span>
                {detail && <span className="sr-only">, </span>}
                <small>{detail}</small>
                {/* Le nom lu EST le texte visible, suivi de l'état (WCAG 2.5.3). */}
                {etat !== 'ici' && key !== COLD_STAGE && (
                  <span className="sr-only">{etat === 'fait' ? ', passée' : ', pas encore atteinte'}</span>
                )}
              </button>
            </MenuEtapes>
          )
        })}
      </div>
    </div>
  )
}
