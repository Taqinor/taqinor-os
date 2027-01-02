// L5S-188 — « Décisions attendues » : les demandes de décision ouvertes, et « Répondre ». L'âge est compté en
// jours de calendrier : aucune aide ne compte les jours ouvrés passés. Une panne se dit, jamais « aucune ».
import { useEffect, useState } from 'react'
import { todayLocalIso } from '../../../../lib/dateLocale'
import { joursEntre } from '../brouillonTouche'
import Piece from '../coque/Piece'
import LienFiche from '../LienFiche'
import { FormulaireSignal } from '../RemarqueLigne'
import { relanceAttend } from '../signauxLigne'
import suiviApi from '../suiviApi'

function ageDe(creeLe) {
  const date = new Date(creeLe ?? '')
  if (Number.isNaN(date.getTime())) return ''
  const jours = joursEntre(todayLocalIso(date), todayLocalIso())
  if (jours <= 0) return 'aujourd’hui'
  return `il y a ${jours} ${jours > 1 ? 'jours' : 'jour'}`
}

function Demande({ signal, onTraitee }) {
  const [repond, setRepond] = useState(false)
  const { lead, auteur_nom: auteur } = signal
  const nom = signal.lead_nom ?? `Fiche n° ${lead}`
  const envoyer = async (reponse) => {
    await suiviApi.traiterSignal(signal.id, reponse)
    onTraitee(signal.id)
  }
  return (
    <li data-testid={`decision-${signal.id}`}>
      <LienFiche etape={{ lead }} className="cs-geste"><bdi>{nom}</bdi></LienFiche>
      <p dir="auto">{signal.texte}</p>
      <p className="cs-controle__nom">
        {auteur && <><bdi>{auteur}</bdi>, </>}{ageDe(signal.created_at)}
        {relanceAttend(signal) && ', la relance attend'}
      </p>
      {repond
        ? (
          <FormulaireSignal
            id={`reponse-${signal.id}`} question="Votre réponse" manque="Écrivez la réponse avant de l’envoyer."
            bouton="Enregistrer la réponse" champRefus="reponse" envoyer={envoyer} onFerme={() => setRepond(false)}
          />
          )
        : <button type="button" className="cs-geste" onClick={() => setRepond(true)}>Répondre</button>}
    </li>
  )
}

export default function DecisionsAttendues() {
  const [demandes, setDemandes] = useState(null)
  const [incomplete, setIncomplete] = useState(false)
  // Un serveur sans la route des signaux (404) : le bloc ne paraît pas.
  const [absent, setAbsent] = useState(false)
  const [panne, setPanne] = useState(false)
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    let actif = true
    suiviApi.signaux({ statut: 'ouvert', type: 'decision' })
      .then(({ data }) => {
        if (!actif) return
        const liste = data?.results
        if (!Array.isArray(liste)) { setPanne(true); return }
        setDemandes(liste)
        setIncomplete(data.count > liste.length)
        setPanne(false)
      })
      .catch((err) => {
        if (!actif) return
        if (err?.response?.status === 404) setAbsent(true)
        else setPanne(true)
      })
    return () => { actif = false }
  }, [essai])

  const retirer = (id) => setDemandes((d) => d.filter((s) => s.id !== id))
  if (absent) return null
  return (
    <Piece className="cs-bloc cs-bloc--equipe cs-decisions" data-testid="controle-decisions">
      <header className="cs-carte__tete"><h2 className="cs-carte__titre">Décisions attendues</h2></header>
      {demandes === null && !panne && <p role="status">Lecture des demandes…</p>}
      {panne && (
        <div>
          <p role="alert" className="cs-refus">La lecture des demandes n’est pas arrivée.</p>
          <button type="button" className="cs-geste" onClick={() => { setPanne(false); setEssai((n) => n + 1) }}>Réessayer</button>
        </div>
      )}
      {demandes?.length === 0 && !incomplete && !panne && <p>Aucune décision attendue</p>}
      {demandes?.length > 0 && (
        <ul>{demandes.map((s) => <Demande key={s.id} signal={s} onTraitee={retirer} />)}</ul>
      )}
      {incomplete && <p>D’autres demandes sont ouvertes : la liste n’est pas complète.</p>}
    </Piece>
  )
}
