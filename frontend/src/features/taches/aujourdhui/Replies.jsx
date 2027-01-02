import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link } from 'react-router-dom'
import * as client from '../../../api/tachesApi'
import { frenchError } from '../../../lib/frenchError'
import { annoncer, proposerAnnuler } from '../lib/gestes'
import { annulerEtRecaler, refusPerime, versionDe, versionVue, versionsVues } from '../lib/versions'
import { jourCourt, jourNomme, echeanceTexte } from '../lib/textes'
import { Ligne } from './Sections'
import { Ailleurs } from './LignesErp'

/* ============================================================================
   TCH81 — Les sections REPLIÉES d'Aujourd'hui (regles.md §4.1, lignes 7 à 10) :
     · « À revoir (n) » : reportées 3 fois, retards de plus de 7 jours, activités ERP en retard ; un lot
       « Tout pour plus tard » ; par tâche : Aujourd'hui · Choisir un jour · Plus tard · Abandonner
       (+ Découper en sous-tâches si reportée 3 fois) → `taches/{id}/trancher/` ; jamais bloquant ;
     · « En attente (n) » · « Bloquées {b} » (R2-027) ; « Faites (n) » ;
     · « Ailleurs dans l'ERP », lu à l'ouverture seulement.
   Un en-tête vide est absent. Tout geste est optimiste, grisé hors ligne, défait par « Annuler ».
   Maquettes : ecran-aujourdhui-matin.html (« À revoir 2 », « En attente 1 »), composants-4.html.
   Textes : reference/textes.md §2.2 « En-têtes repliés », « À revoir », « Actions d'une ligne À revoir ».
   ========================================================================== */

const cleDe = (item) => `${item.type}:${item.id}`

/**
 * R2-021 — POURQUOI la ligne est à revoir, en clair sous elle : l'explication servie (« reportée 3 fois », « en
 * retard depuis lun. 9 »…), sinon le motif.
 */
function raisonARevoir(item, aujourdhui) {
  if (item.explication) return item.explication
  if (item.motif === 'reportee_3_fois') return `reportée ${item.reports ?? 3} fois`
  if (item.motif === 'retard_ancien') {
    const depuis = item.jour_prevu ?? item.echeance
    return depuis ? `en retard depuis ${jourCourt(depuis, aujourdhui)}` : 'en retard depuis plus de 7 jours'
  }
  if (item.motif === 'activite_passee') return 'activité passée'
  return ''
}

/** F18 — le motif dit déjà l'échéance : la puce de la ligne se tait. */
function ditLEcheance(item, aujourdhui) {
  const ech = item.echeance ? echeanceTexte(item.echeance, aujourdhui) : null
  return Boolean(ech) && raisonARevoir(item, aujourdhui).includes(ech.texte)
}

/** « tâche » : seules les tâches se tranchent ; une activité ERP en retard se coche ou s'ouvre. */
const estTache = (item) => item.type === 'tache'

/** Les gestes d'« À revoir » : trancher une tâche, tout remettre à plus tard. Optimistes, annulables. */
// eslint-disable-next-line react-refresh/only-export-components -- hook des gestes, lu par la page (D-ENF22)
export function useARevoir({ donnees, setDonnees, garde, charger }) {
  const trancher = useCallback(async (item, choix, jour = null) => {
    try { garde() } catch { return }
    try {
      const { data } = await client.trancherTache(item.id, { choix, ...(jour ? { jour } : {}), ...versionVue(item) })
      setDonnees((d) => {
        const suite = { ...d, a_decider: (d.a_decider ?? []).filter((it) => cleDe(it) !== cleDe(item)) }
        if (choix === 'aujourdhui') suite.journee = [...(d.journee ?? []), { ...item, jour_prevu: d.jour, motif: null }]
        return suite
      })
      const message = {
        aujourdhui: "Mise à aujourd'hui",
        jour: `Prévue ${jourNomme(jour, donnees.jour)}`,
        un_jour: 'Plus tard',
        abandonner: 'Abandonnée',
      }[choix]
      proposerAnnuler({
        message,
        onAnnuler: async () => {
          const retour = await annulerEtRecaler(data.geste_id, [item.id]) // la version change : on garde celle du serveur
          setDonnees((d) => ({
            ...d,
            a_decider: [{ ...item, lock_version: versionDe(retour, item.id, item.lock_version) }, ...(d.a_decider ?? [])],
            journee: (d.journee ?? []).filter((it) => cleDe(it) !== cleDe(item)),
          }))
        },
      })
    } catch (err) {
      const perime = refusPerime(err)
      annoncer(perime ?? frenchError(err))
      if (perime) await charger() // CONC — la journée se relit
    }
  }, [donnees, setDonnees, garde, charger])

  const toutEnReserve = useCallback(async () => {
    try { garde() } catch { return }
    const lignes = (donnees.a_decider ?? []).filter(estTache)
    const ids = lignes.map((it) => it.id)
    if (ids.length === 0) return
    try {
      const { data } = await client.traiterLot({ ids, action: 'planifier', valeurs: { quelque_jour: true }, ...versionsVues(lignes) })
      const rangees = new Set(data.appliquees ?? [])
      setDonnees((d) => ({ ...d, a_decider: (d.a_decider ?? []).filter((it) => !(estTache(it) && rangees.has(it.id))) }))
      proposerAnnuler({
        message: `${rangees.size} pour plus tard`,
        onAnnuler: async () => { await client.annulerGeste(data.geste_id); await charger() },
      })
      const refusees = data.refusees?.length ?? 0
      if (refusees > 0) {
        annoncer(`${refusees} ${refusees > 1 ? 'tâches ont changé' : 'tâche a changé'} : rien n'y a été modifié.`)
        await charger()
      }
    } catch (err) {
      annoncer(frenchError(err))
    }
  }, [donnees, setDonnees, garde, charger])

  return { trancher, toutEnReserve }
}

/** Les quatre actions d'une ligne d'« À revoir » (+ Découper en sous-tâches si reportée 3 fois). */
function ActionsARevoir({ item, geste, revoir, minimum }) {
  const [calendrier, setCalendrier] = useState(false)
  return (
    <div className="reste-choix revoir-actions" role="group" aria-label={`Que faire de « ${item.titre} » ?`} data-necessite-reseau="">
      <button type="button" className="puce" onClick={() => revoir.trancher(item, 'aujourdhui')}>Aujourd&apos;hui</button>
      <button type="button" className="puce" aria-label="Choisir un jour" data-court="Un jour…" aria-expanded={calendrier}
        onClick={() => setCalendrier((v) => !v)}><span className="libelle-long">Choisir un jour</span></button>
      <button type="button" className="puce" onClick={() => revoir.trancher(item, 'un_jour')}>Plus tard</button>
      <button type="button" className="puce" onClick={() => revoir.trancher(item, 'abandonner')}>Abandonner</button>
      {item.motif === 'reportee_3_fois' ? (
        <button type="button" className="puce puce-decouper" onClick={() => (geste.decouper ?? geste.ouvrir)(item)}>Découper en sous-tâches</button>
      ) : null}
      {calendrier ? (
        <input type="date" className="champ-date" aria-label={`Jour pour « ${item.titre} »`} min={minimum}
          onChange={(e) => { if (e.target.value) { setCalendrier(false); revoir.trancher(item, 'jour', e.target.value) } }} />
      ) : null}
    </div>
  )
}

/**
 * Un en-tête replié (« À revoir 2 ») : un bouton qui déplie ses lignes. `deplier` (un compteur) le déplie de
 * l'extérieur et le fait défiler à l'écran — R2-014b : « Oui » de la carte « tâches reportées » mène ici.
 */
function Replie({ titre, compte = null, indice = '', onOuvrir = null, deplier = 0, ouvertDAbord = false, children }) {
  const [ouvert, setOuvert] = useState(ouvertDAbord)
  const [deplie, setDeplie] = useState(deplier)
  const entete = useRef(null)
  if (deplier !== deplie) { // demande reçue pendant le rendu : l'état suit, jamais dans un effet
    setDeplie(deplier)
    if (deplier) setOuvert(true)
  }
  useEffect(() => {
    if (deplier) entete.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [deplier])
  const basculer = () => {
    if (!ouvert && onOuvrir) onOuvrir()
    setOuvert((v) => !v)
  }
  return (
    <>
      <button ref={entete} type="button" className="replie" aria-expanded={ouvert} onClick={basculer}>
        <span>{titre}</span>
        {compte === null ? null : <span className="compte chiffres">{compte}</span>}
        {indice ? <span className="indice">{indice}</span> : null}
        <ChevronDown className="i i-16" aria-hidden="true" />
      </button>
      {ouvert ? children : null}
    </>
  )
}

export default function Replies({ donnees, contexte, geste, revoir, enLigne, deplierARevoir = 0 }) {
  const aDecider = donnees.a_decider ?? []
  const enAttente = donnees.en_attente ?? []
  const faites = donnees.faites ?? []
  const aEcheance = enAttente.filter((item) => item.echeance && item.echeance <= donnees.jour).length // repliée, elle se dirait nulle part
  const aRelancer = enAttente.filter((item) => item.statut === 'en_attente' && item.jour_prevu && item.jour_prevu <= donnees.jour).length
  const bloquees = donnees.a_trier?.bloquees ?? 0
  // les activités closes dans l'ERP comptent dans « n faites » : la section les compte aussi, et dit où elles sont
  const faitesERP = Math.max(0, (donnees.progression?.detail?.activites_closes ?? 0) - faites.filter((item) => !estTache(item)).length) // R2-027 : « En attente 1 · Bloquées 2 », jamais « en attente » deux fois
  // « Faites ({n}) » = le nombre de l'en-tête ; les routines, listées mais non comptées (regles.md §6.1), à part
  const routines = faites.filter((item) => estTache(item) && item.routine).length
  const comptees = donnees.progression?.faites ?? faites.length - routines + faitesERP
  const lignes = (items, avecActions = false) => (
    <div className="liste" role="list">
      {items.map((item) => (
        <div key={cleDe(item)}>
          <Ligne item={item} contexte={contexte} geste={geste}
            extra={avecActions && ditLEcheance(item, donnees.jour) ? { sansEcheance: true } : {}} />
          {avecActions && raisonARevoir(item, donnees.jour) ? (
            <p className="revoir-raison">{raisonARevoir(item, donnees.jour)}</p>
          ) : null}
          {avecActions && estTache(item) ? (
            <ActionsARevoir item={item} geste={geste} revoir={revoir} minimum={donnees.jour} />
          ) : null}
        </div>
      ))}
    </div>
  )
  return (
    <div className="replies">
      {aDecider.length > 0 ? (
        <Replie titre="À revoir" compte={aDecider.length} deplier={deplierARevoir}>
          {contexte.selection?.actif && !aDecider.every(estTache)
            ? <p className="apercu-note">Les activités ERP n'entrent pas dans la sélection.</p> : null}
          {aDecider.some(estTache) ? (
            <div className="propose-actions">
              <button type="button" className="bouton second" data-necessite-reseau="" aria-disabled={!enLigne || undefined} onClick={revoir.toutEnReserve}>
                Tout pour plus tard
              </button>
              <button type="button" className="bouton lien" onClick={() => contexte.selection.toutChoisir(aDecider)}>
                Tout choisir
              </button>
              <button type="button" className="bouton lien" data-necessite-reseau="" aria-disabled={!enLigne || undefined}
                onClick={() => geste.copilote('Aide-moi à prioriser')}>
                Revoir avec le Copilote
              </button>
            </div>
          ) : null}
          {lignes(aDecider, true)}
        </Replie>
      ) : null}
      {enAttente.length > 0 ? (
        <Replie
          titre="En attente"
          compte={enAttente.length}
          ouvertDAbord={aRelancer > 0} // le jour de la relance est venu : elle se voit sans rien toucher
          indice={[aRelancer > 0 ? `· ${aRelancer} à relancer` : '', aEcheance > 0 ? `· ${aEcheance} à échéance` : '', bloquees > 0 ? `· Bloquées ${bloquees}` : ''].filter(Boolean).join(' ')}
        >
          {lignes(enAttente)}
        </Replie>
      ) : null}
      {faites.length + faitesERP > 0 ? (
        <Replie titre="Faites" compte={comptees} indice={routines > 0 ? `· ${routines} routine${routines > 1 ? 's' : ''}` : ''}>
          {lignes(faites)}
          {faitesERP > 0 ? (
            <p className="apercu-note">
              {faitesERP > 1 ? `${faitesERP} activités faites` : '1 activité faite'} dans <Link to="/activites">Mes activités</Link>
            </p>
          ) : null}
        </Replie>
      ) : null}
      <Replie titre="Ailleurs dans l'ERP"><Ailleurs /></Replie>
    </div>
  )
}
