import { useContext } from 'react'
import { ContexteDevisSigne } from './devisSigne'
import { ETAPES, aReglerDuRail } from '../atelier/parcoursGuide'
import { Icone } from '../atelier/coque/primitives'
import {
  LIBELLE_LECTURE_PRET, useAReglerPret, useCompleterLecturePret, useEtatLecturePret, useLecturePretInitiale,
} from './lecturePretAEnvoyer'
import { useRefusPublie } from '../production/refusPublie'
import { BoutonRelireCompte } from './GroupesPretAEnvoyer'

/* ACAL2097 — pendant la PREMIÈRE lecture, TOUTES les tuiles du rail (Documents comprise) disent « lecture… » : une tuile
   muette pendant l'attente laissait croire qu'elle était finie. */
const ETAPES_COMPTEES = new Set(ETAPES.map((e) => e.cle))

/* ============================================================================
   ACAL393 — LES CINQ BOUTONS D'ÉTAPE DU PARCOURS GUIDÉ.
   Lit `calepinageApi.calepinages.parcours(id)` (contrat
   `calepinage_parcours_guide.json`) : une pastille d'état par étape. La lecture
   est best-effort : sans réponse, les boutons restent là, sans pastille. Un
   clic ouvre l'étape via `onChoisir(cleEtape)` — le rail écrit l'URL.
   Coque (maquettes 22/11) — `vertical` : le RAIL DE GAUCHE de l'atelier plein écran
   (pictogramme + libellé empilés ; ACAL1802 : l'étape active dans une tuile BLEU NUIT, une étape `fait` porte la
   pastille verte cochée, « N à régler » une pastille or — styles de 50-coque-atelier.css sur `data-etat` /
   `aria-current` ; « Avancé » en bas, ligne « N à régler » lue sur `manque` servi par le parcours).
   ========================================================================== */

const LIBELLE_ETAT = {
  a_faire: 'à faire', en_cours: 'en cours', fait: 'fait', bloque: 'bloqué',
}

/* ACAL1284 — flèches haut/bas : le focus passe d'une étape à l'autre (Début/Fin aux extrémités), en bouclant ;
   la touche Tab garde son trajet, rien n'est ouvert tant qu'on n'a pas appuyé sur Entrée ou Espace. */
function aLaFleche(e) {
  const touches = { ArrowDown: 1, ArrowUp: -1, Home: 'debut', End: 'fin' }
  if (!(e.key in touches) || e.altKey || e.ctrlKey || e.metaKey) return
  const boutons = [...e.currentTarget.querySelectorAll('button.cal-rail-etape')]
  const rang = boutons.indexOf(document.activeElement)
  if (rang < 0) return
  const pas = touches[e.key]
  const cible = pas === 'debut' ? 0 : pas === 'fin' ? boutons.length - 1
    : (rang + pas + boutons.length) % boutons.length
  e.preventDefault()
  boutons[cible].focus()
}

/* Les mots du rail (tuile de 60 px) : un mot court par état de lecture ; les phrases entières sont `LIBELLE_LECTURE_PRET`. */
const LIBELLE_LECTURE_RAIL = { en_cours: 'lecture…', a_relire: 'à relire', non_relu: 'non relu' }

function RailVertical({ calepinageId, etapeActive, etats, manque, onChoisir, avance, onAvance, cache }) {
  // T4-B4-010 — quand « Prêt à envoyer ? » a été lu, le rail compte SUR CETTE liste (même compte que la colonne) :
  // une étape qui y a un point à régler n'est jamais dite « fait ». Sans lecture : le parcours servi, comme avant.
  const pret = useAReglerPret(calepinageId)
  useCompleterLecturePret(calepinageId)
  // Lot 22 (compte-pose-vivante) — compte lu sur une AUTRE pose (pose changée à l'écran, ou enregistrée et en relecture) :
  // la pastille dit « lecture en cours… » / « à relire », jamais l'ancien nombre.
  const lecture = useEtatLecturePret(calepinageId)
  // ACAL1650 — un refus de simulation en cours : l'étape Résultats dit SON compte (les points qui empêchent le calcul).
  const refus = useRefusPublie(calepinageId)
  // Lot 22 (R81) — la liste n'est pas encore lue : le rail ne dit ni « fait » ni « à régler » (état neutre de chargement).
  const chargement = useLecturePretInitiale(calepinageId)
  const signe = useContext(ContexteDevisSigne) // P95-03 — devis signé : le rail ne liste plus rien à faire
  return (
    <nav aria-label="Étapes" data-testid="cal-rail-etapes" className="cal-rail" hidden={cache || undefined}
      onKeyDown={aLaFleche} aria-busy={chargement || undefined}>
      {ETAPES.map((etape) => {
        const actif = etape.cle === etapeActive
        const releve = aReglerDuRail({ cle: etape.cle, pret, refus, manque, chargement })
        const neutre = releve.neutre
        const aRegler = signe ? 0 : releve.aRegler
        // Lot 11 — UN seul état, calculé ici : le compte « N à régler » affiché décide aussi de l'état (jamais « fait » + « N à régler »).
        // Lot 22 (R81) — liste pas encore lue : une étape « fait » n'est pas dite (elle le serait, puis autre chose).
        const etat = neutre && etats[etape.cle] === 'fait' ? undefined
          : aRegler > 0 && etats[etape.cle] === 'fait' ? 'en_cours' : etats[etape.cle]
        return (
          <button key={etape.cle} type="button" data-testid={`cal-etape-${etape.cle}`}
            data-etat={etat ?? ''} aria-current={actif ? 'step' : undefined}
            aria-label={etat ? `${etape.libelle} (${LIBELLE_ETAT[etat]})` : undefined}
            onClick={() => onChoisir(etape.cle)} className="cal-rail-etape">
            <Icone nom={etape.cle} />
            <span className="cal-rail-libelle">{etape.libelle}</span>
            {etat && (
              <span data-testid={`cal-etape-${etape.cle}-etat`} className="sr-only">{LIBELLE_ETAT[etat]}</span>
            )}
            {/* Compte périmé : le mot sur chaque étape qui avait un compte ET sur l'étape ouverte (où la pose a changé). */}
            {/* ACAL2097 — PREMIÈRE lecture (aucun compte encore lu) : le rail n'était que `aria-busy`, aucun mot visible
                pendant toute l'attente ; chaque étape à compte dit « lecture… » comme pendant une relecture. */}
            {(lecture && (aRegler > 0 || actif)) || (neutre && ETAPES_COMPTEES.has(etape.cle)) ? (
              <>
                {/* La tuile du rail fait 60 px : le mot visible est COURT (il tient entier), la phrase complète reste lue et en infobulle. */}
                <span className="cal-rail-a-regler" data-lecture={lecture ?? 'en_cours'}
                  title={LIBELLE_LECTURE_PRET[lecture ?? 'en_cours']} aria-hidden="true">
                  {LIBELLE_LECTURE_RAIL[lecture ?? 'en_cours']}
                </span>
                <span className="sr-only">{LIBELLE_LECTURE_PRET[lecture ?? 'en_cours']}</span>
              </>
            ) : aRegler > 0 && <span className="cal-rail-a-regler">{`${aRegler} à régler`}</span>}
          </button>
        )
      })}
      {/* Reprise de c29a438e8 — relecture échouée : un geste la relance (hors des boutons d'étape). */}
      {lecture === 'non_relu' && <BoutonRelireCompte calepinageId={calepinageId} />}
      <span className="cal-rail-espace" aria-hidden="true" />
      <button type="button" data-testid="cal-rail-avance" aria-expanded={avance}
        onClick={() => onAvance(!avance)} className="cal-rail-etape cal-rail-avance">
        <Icone nom="avance" taille={22} />
        <span className="cal-rail-libelle">Avancé</span>
      </button>
    </nav>
  )
}

export default function RailGuide({
  etapeActive, etats, onChoisir, expert = false, onBasculerExpert = null,
  vertical = false, manque = [], avance = false, onAvance = () => {}, cache = false, calepinageId = null,
}) {
  if (vertical) {
    return <RailVertical calepinageId={calepinageId} etapeActive={etapeActive} etats={etats} manque={manque}
      onChoisir={onChoisir} avance={avance} onAvance={onAvance} cache={cache} />
  }
  return (
    <nav aria-label="Étapes du calepinage" data-testid="cal-rail-etapes"
      className="mb-2 flex flex-wrap items-center gap-1.5">
      {ETAPES.map((etape, rang) => {
        const etat = etats[etape.cle]
        const actif = etape.cle === etapeActive
        return (
          <button
            key={etape.cle}
            type="button"
            data-testid={`cal-etape-${etape.cle}`}
            data-etat={etat ?? ''}
            aria-current={actif ? 'step' : undefined}
            onClick={() => onChoisir(etape.cle)}
            className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-sm ${
              actif ? 'border-primary bg-primary/10 font-medium' : 'border-border'}`}
          >
            <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{rang + 1}</span>
            {etape.libelle}
            {etat && (
              <span data-testid={`cal-etape-${etape.cle}-etat`}
                className="text-xs text-muted-foreground">
                {LIBELLE_ETAT[etat]}
              </span>
            )}
          </button>
        )
      })}
      {onBasculerExpert && (
        <label className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground"
          title="Mémorisé dans ce navigateur, pour votre compte — pas sur le serveur.">
          <input type="checkbox" data-testid="cal-mode-expert" checked={expert}
            onChange={(e) => onBasculerExpert(e.target.checked)} />
          Mode expert
        </label>
      )}
    </nav>
  )
}
