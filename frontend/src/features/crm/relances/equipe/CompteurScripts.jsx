// L5S-190 / L5S-094 — le compteur du script d'appel : par script, les ouvertures, les appels notés avec le script ouvert
// et les réponses notées, sur la période du Contrôle. Aucun nom de personne : on compte des scripts, on ne classe personne.
import { useEffect, useState } from 'react'
import { nombre, pl } from '../../../../pages/crm/controleSuiviTexte'
import { scriptTouche } from '../appelGuidance'
import BlocPanne from '../BlocPanne'
import Piece from '../coque/Piece'
import { aujourdhuiCasa, decalerJour } from '../datesSuivi'
import { PARCOURS } from '../parcours'
import suiviApi from '../suiviApi'

// La clé est celle du script de la touche ; à défaut, le type d'étape.
const nomDuScript = (cle) => scriptTouche(cle)?.titre
  ?? PARCOURS.etapes.find((t) => t.id === cle)?.reconnaissance?.libelles?.[0]
  ?? cle

// Un nombre que la réponse ne porte pas se dit, jamais un zéro.
const compte = (n, un, plusieurs) => (Number.isInteger(n) ? `${nombre(n)} ${pl(n, un, plusieurs)}` : `${plusieurs} : donnée absente`)

const leJour = (iso) => new Date(`${iso}T12:00:00Z`)
  .toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' })

export default function CompteurScripts({ jours }) {
  const depuis = Number.isInteger(jours) ? decalerJour(aujourdhuiCasa(), -jours) : undefined
  const [lu, setLu] = useState(null)
  const [tentative, setTentative] = useState(0)
  useEffect(() => {
    let actif = true
    suiviApi.compteursScripts(depuis)
      .then((r) => { if (actif) setLu({ depuis, scripts: r?.data?.scripts, servi: r?.data?.depuis }) })
      .catch((err) => {
        if (actif) setLu({ depuis, [err?.response?.status === 404 ? 'absent' : 'panne']: true })
      })
    return () => { actif = false }
  }, [depuis, tentative])
  const etat = lu && lu.depuis === depuis ? lu : null
  // Un serveur sans la route des compteurs (404) : le bloc ne paraît pas.
  if (etat?.absent) return null
  const compteDepuis = etat?.servi ?? depuis
  return (
    <Piece className="cs-bloc cs-bloc--equipe" data-testid="controle-scripts">
      <header className="cs-carte__tete"><h2 className="cs-carte__titre">Script d’appel</h2></header>
      <p className="cs-controle__nom">{compteDepuis ? `Compté depuis le ${leJour(compteDepuis)}, sans classer les personnes.` : 'Sans classer les personnes.'}</p>
      {!etat && <p className="text-sm">Chargement des compteurs…</p>}
      {etat?.panne && (
        <BlocPanne onReessayer={() => { setLu(null); setTentative((t) => t + 1) }}>Les compteurs du script ne sont pas arrivés.</BlocPanne>
      )}
      {etat && !etat.panne && !Array.isArray(etat.scripts) && <p className="text-sm">Compteurs : donnée absente.</p>}
      {Array.isArray(etat?.scripts) && etat.scripts.length === 0 && <p className="text-sm">Aucune ouverture de script sur la période.</p>}
      {Array.isArray(etat?.scripts) && etat.scripts.length > 0 && (
        <ul className="flex flex-col gap-2 text-sm">
          {etat.scripts.map((s) => (
            <li key={s.script_cle}>
              <b className="block">{nomDuScript(s.script_cle)}</b>
              {compte(s.ouvertures, 'ouverture', 'ouvertures')} · {compte(s.appels_notes, 'appel noté script ouvert', 'appels notés script ouvert')} · {compte(s.reponses_notees, 'réponse notée', 'réponses notées')}
            </li>
          ))}
        </ul>
      )}
    </Piece>
  )
}
