import { useState } from 'react'
import { libelleBrouillonPropose } from '../brouillonServeur.js'
import { resumerBrouillon } from '../brouillonResume.js'
import { ETAPES } from './parcoursGuide.js'

/* CALX68 — LE BANDEAU DE REPRISE DE BROUILLON (sorti de `pages/ventes/ToitureDesign.jsx`). N'existe QUE tant que
   l'utilisateur n'a pas choisi. ACAL84 — NON BLOQUANT : l'atelier a déjà booté sur la conception serveur ; « Reprendre »
   recharge sur le brouillon, « Effacer ce brouillon » l'efface — « rien n'est réhydraté sans le geste ».
   R105-2 — un brouillon d'avant un enregistrement fait ailleurs (`brouillon.perime`) est proposé aussi : le bandeau dit
   « le dossier a été modifié depuis » et ses deux gestes deviennent « reprendre sur la nouvelle version » / « effacer ».
   R105-5 — le bandeau dit ce que le brouillon CONTIENT (date, panneaux posés, étape : `cal-brouillon-resume`) ; hors
   téléphone son texte se lit en entier (`tablette.css`, plus de « … »). La confirmation d'« Effacer » vit dans `onEffacer`.
   `cal-alerte-entiere` : derrière une autre alerte (« Devis envoyé »), la bande repliée ne le cache pas. */
export default function BandeauBrouillon({ brouillon, nom = '', onReprendre, onEffacer }) {
  const [detailOuvert, setDetailOuvert] = useState(false) // lot 20 — détail du bandeau, replié au téléphone
  if (!brouillon) return null
  const { titre, quand, lieu } = libelleBrouillonPropose(brouillon, { nom })
  const perime = brouillon.perime === true
  const resume = resumerBrouillon(brouillon, ETAPES).texte
  // ACAL1807 — au téléphone les gestes tiennent sur une rangée : la suite du libellé n'est lue que par le lecteur d'écran.
  const long = (texte) => <span className="cal-brouillon-long">{texte}</span>
  return (
    <div className="cal-brouillon-bandeau cal-alerte-entiere rounded-xl border border-border bg-card mt-2 sm:mt-4 border-brass-400/40 p-3 sm:p-4"
      data-testid="cal-brouillon-bandeau" data-perime={perime || undefined}>
      <p className="cal-brouillon-titre text-xs font-semibold uppercase tracking-wide text-primary-text">
        {titre}
        {perime && <span className="cal-brouillon-perime" data-testid="cal-brouillon-perime">{' — le dossier a été modifié depuis'}</span>}
        {resume && <span className="cal-brouillon-resume" data-testid="cal-brouillon-resume">{resume}</span>}
      </p>
      {brouillon.repriseEcartee && (
        <p className="mt-1 text-sm font-semibold text-foreground" role="status" data-testid="cal-brouillon-reprise-ecartee">
          Ce brouillon n’a pas été repris : la conception a été enregistrée entre-temps. Votre travail est gardé, vous pouvez
          encore le reprendre.
        </p>
      )}
      <p className={`mt-1 text-sm text-foreground ${detailOuvert ? '' : 'hidden'} sm:block`} role="status"
        data-testid="cal-brouillon-detail">
        {perime ? (
          <>
            Votre brouillon non enregistré du {quand}, trouvé {lieu}, n’est plus à jour : la conception a été enregistrée
            depuis que ce brouillon a été écrit. Vous pouvez le reprendre sur la nouvelle version (à l’enregistrement, il
            remplacera ce qui a été enregistré entre-temps), ou l’effacer et garder la conception enregistrée.
          </>
        ) : (
          <>
            Un brouillon non enregistré du {quand} a été trouvé {lieu} — reprendre où vous en étiez, ou
            l’effacer et garder la dernière conception enregistrée.
          </>
        )}
      </p>
      <button type="button" className="mt-1 text-xs font-semibold text-primary-text underline sm:hidden"
        data-testid="cal-brouillon-detail-toggle" aria-expanded={detailOuvert}
        onClick={() => setDetailOuvert((o) => !o)}>
        {detailOuvert ? <>Masquer {long('le détail')}</> : <>{long('Voir le')} <span className="cal-brouillon-court">détail</span></>}
      </button>
      <div className="cal-brouillon-actions mt-2 flex flex-wrap gap-2 sm:mt-3 sm:gap-3">
        <button type="button" onClick={onReprendre} data-testid="cal-brouillon-reprendre"
          className="cal-brouillon-bouton inline-flex items-center gap-2 border border-brass-400 px-5 py-3 text-base font-bold text-primary-text">
          {/* Téléphone (cycle 108) — la date du brouillon se lit dans le titre du bandeau, jamais sur le bouton. */}
          <span>Reprendre {long(perime ? 'mon brouillon sur la nouvelle version' : 'le brouillon')}</span>
        </button>
        <button type="button" onClick={onEffacer} data-testid="cal-brouillon-ignorer"
          className="cal-brouillon-bouton inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold text-muted-foreground sm:px-5 sm:py-3 sm:text-base">
          <span>Effacer {long('ce brouillon')}</span>
        </button>
      </div>
    </div>
  )
}
