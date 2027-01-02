import { useState } from 'react'
import CaseRonde from '../ui/CaseRonde'
import { duree, heure } from '../lib/textes'

/* ============================================================================
   TCH79 — Feuille « Alléger ma journée » (textes.md §2.10). Elle liste les tâches de la
   journée qu'on PEUT retourner à leurs projets : Essentiel, Prévu, Ce soir — hors activités
   ERP, obligations et tâches à échéance aujourd'hui ou avant, qui restent de toute façon
   (regles.md §4.5). RIEN n'est coché d'avance : on coche ce qu'on GARDE ; le reste retourne à
   ses projets sans compter de report et Proposé revient demain (`journee/alleger/`).
   Le bouton dit « Garder ces k » — rien coché : « Tout renvoyer aux projets » (R2-026) ; hors ligne, il est
   grisé. Le parent poste, annonce
   « {n} retournées aux projets » et pose le toast Annuler.
   Le MATIN, quand Proposé dépasse le temps libre (accord du 02/01/2027, point 4), `matin` ajoute les tâches proposées :
   celles dont l'échéance est atteinte sont cochées d'avance, et le total coché se compare au temps libre.
   Maquettes : ecran-aujourdhui-15h-menu.html, ecran-aujourdhui-15h-bas.html.
   ========================================================================== */

// R2-026 — l'aide en UNE ligne (les tâches à échéance du jour n'y sont pas listées : elles ne se proposent pas)
export const AIDE_ALLEGER = 'Coche ce que tu gardes ; le reste retourne à ses projets, sans report.'

/** Les tâches qu'Alléger peut renvoyer : celles de la journée dont l'échéance n'est pas atteinte. */
// eslint-disable-next-line react-refresh/only-export-components -- règle pure partagée avec le menu ⋯ (D-ENF22)
export function candidatesAlleger(donnees) {
  const vues = new Set()
  return ['essentiel', 'journee', 'ce_soir']
    .flatMap((cle) => donnees[cle] ?? [])
    .filter((item) => item.type === 'tache' && item.statut !== 'fait' && !(item.echeance && item.echeance <= donnees.jour))
    .filter((item) => (vues.has(item.id) ? false : vues.add(item.id)))
}

export const AIDE_ALLEGER_MATIN = 'Coche ce que tu gardes ; le reste attend dans ses projets, sans report.'

/** Ce qui pèse déjà et que la feuille ne liste pas : les tâches du jour à échéance atteinte. */
const minutesFixes = (donnees) => ['essentiel', 'journee'].flatMap((cle) => donnees[cle] ?? [])
  .filter((item) => item.type === 'tache' && item.statut === 'a_faire' && item.echeance && item.echeance <= donnees.jour)
  .reduce((total, item) => total + (item.estimation_minutes ?? 0), 0)

export default function FeuilleAlleger({ donnees, enLigne, matin = false, onGarder }) {
  const proposees = matin ? (donnees.propose?.pour_objectif ?? []).filter((item) => item.type === 'tache') : []
  const [gardees, setGardees] = useState(() => new Set(
    proposees.filter((item) => item.echeance && item.echeance <= donnees.jour).map((item) => item.id)))
  const lignes = [...proposees, ...candidatesAlleger(donnees)]
  const libre = donnees.propose?.charge?.disponible_minutes ?? 0
  const cochees = minutesFixes(donnees) + lignes.filter((item) => gardees.has(item.id))
    .reduce((total, item) => total + (item.estimation_minutes ?? 0), 0)
  const k = gardees.size
  const basculer = (id) => setGardees((avant) => {
    const suite = new Set(avant)
    if (suite.has(id)) suite.delete(id)
    else suite.add(id)
    return suite
  })
  return (
    <div className="alleger">
      <p className="carte-source">{matin ? AIDE_ALLEGER_MATIN : AIDE_ALLEGER}</p>
      {matin ? <p className="section-sous chiffres" role="status">{`Coché : ${duree(cochees) || '0 min'} pour ${duree(libre) || '0 min'} de libre`}</p> : null}
      <div className="liste" role="list">
        {lignes.map((item) => (
          <div key={item.id} className="ligne-courte" role="listitem">
            <CaseRonde
              selection
              coche={gardees.has(item.id)}
              titre={item.titre}
              desactivee={!enLigne}
              onBasculer={() => basculer(item.id)}
            />
            <span className="texte">{item.titre}{matin && item.estimation_minutes ? <small className="chiffres">{` · ${duree(item.estimation_minutes)}`}</small> : null}</span>
            {item.heure_debut ? <span className="chiffres heure">{heure(item.heure_debut)}</span> : <span />}
          </div>
        ))}
      </div>
      <div className="feuille-pied">
        {/* R2-026 — rien coché : on renvoie TOUT (jamais un « Garder ces 0 » mort) */}
        <button
          type="button"
          className="bouton plein large"
          aria-disabled={!enLigne || undefined}
          onClick={() => { if (enLigne) onGarder([...gardees], proposees.map((item) => item.id)) }}
        >
          {k === 0 ? 'Tout renvoyer aux projets' : k === 1 ? 'Garder celle-ci' : `Garder ces ${k}`}
        </button>
      </div>
    </div>
  )
}
