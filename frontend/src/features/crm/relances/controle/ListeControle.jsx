// L5S-162 — la liste derrière un nombre du contrôle. Les lignes déjà servies (`bloc`, dix au plus) se montrent
// d'abord ; « Tout voir » lit la liste entière par pages (`?liste=&page=`, contrat controle_suivi.json), avec les
// mêmes filtres que le nombre. `choix` ajoute une case par ligne (la vue d'équipe confie les fiches cochées). Une page qui échoue se dit et se relance : les lignes lues restent.
import { useEffect, useRef, useState } from 'react'
import crmApi from '../../../../api/crmApi'
import { Button } from '../../../../ui'
import { dontDecisionsAttendues, nombre, pl } from '../../../../pages/crm/controleSuiviTexte'
import { LigneDeListe, regleDeListe, titreDeListe } from './DetailControle'
import GestesControle from './GestesControle'

const cleDe = (ligne) => `${ligne.etape ?? 'fiche'}-${ligne.lead}`

async function lirePages(filtres, cle, pages) {
  const lignes = []
  let total = 0
  for (let page = 1; page <= pages; page += 1) {
    const { data } = await crmApi.getControleSuivi({ ...filtres, liste: cle, page })
    if (!data?.liste) throw new Error('liste absente')
    lignes.push(...data.liste.lignes)
    total = data.liste.total
    if (lignes.length >= total) break
  }
  return { lignes, total }
}

export default function ListeControle({
  cle, nom, titre = false, seuils, bloc = null, filtres, version, navigate, onEcrit, choix = null, joursOuvres,
}) {
  // 0 page demandée = les lignes servies avec le nombre suffisent.
  const [pages, setPages] = useState(bloc ? 0 : 1)
  const [lu, setLu] = useState(null)
  const [panne, setPanne] = useState(false)
  const [tentative, setTentative] = useState(0)
  // Une fiche traitée quitte la liste tout de suite ; la prochaine lecture du serveur fait foi.
  const [parties, setParties] = useState({ source: null, cles: [] })

  const cadre = useRef(null)
  const { jours, owner, segment } = filtres
  useEffect(() => {
    if (pages === 0) return undefined
    let active = true
    const params = { jours }
    if (owner !== undefined) params.owner = owner
    if (segment !== undefined) params.segment = segment
    lirePages(params, cle, pages)
      .then((r) => { if (active) { setLu({ ...r, pages }); setPanne(false) } })
      .catch(() => { if (active) setPanne(true) })
    return () => { active = false }
  }, [cle, pages, jours, owner, segment, version, tentative])

  const source = lu ?? bloc
  const cles = parties.source === source ? parties.cles : []
  const lignes = (source?.lignes ?? []).filter((l) => !cles.includes(cleDe(l)))
  const total = Math.max(0, (source?.total ?? 0) - cles.length)
  const reste = total - lignes.length
  const attend = pages > 0 && lu?.pages !== pages && !panne
  const sortie = (ligne) => {
    setParties({ source, cles: [...cles, cleDe(ligne)] })
    // La ligne part avec son bouton : le clavier reste dans la liste.
    cadre.current?.focus()
    onEcrit?.()
  }
  return (
    <div ref={cadre} tabIndex={-1} className="cs-liste" data-testid={`controle-liste-${cle}`} aria-busy={attend || undefined}>
      {titre && (
        <header className="cs-carte__tete">
          <h2 className="cs-carte__titre">{titreDeListe(cle, seuils)}</h2>
          <span className="cs-controle__nom">{nombre(total)}{dontDecisionsAttendues(bloc?.decisions_attendues) && `, ${dontDecisionsAttendues(bloc.decisions_attendues)}`}</span>
        </header>
      )}
      {titre && regleDeListe(bloc) && <p className="cs-controle__nom">{regleDeListe(bloc)}</p>}
      {lignes.length > 0 && (
        <ul aria-label={nom ?? titreDeListe(cle, seuils)}>
          {lignes.map((ligne) => (
            <LigneDeListe key={cleDe(ligne)} cle={cle} ligne={ligne} navigate={navigate}>
              {choix && (
                <label className="cs-liste__choix">
                  <input type="checkbox" checked={choix.choisies.includes(ligne.lead)} onChange={() => choix.basculer(ligne.lead)} />
                  Choisir{' '}<span className="sr-only">{ligne.lead_nom}</span>
                </label>
              )}
              <GestesControle cle={cle} ligne={ligne} joursOuvres={joursOuvres} onSortie={() => sortie(ligne)} onEcrit={onEcrit} />
            </LigneDeListe>
          ))}
        </ul>
      )}
      {attend && lignes.length === 0 && <p role="status" className="cs-controle__nom">Chargement de la liste…</p>}
      {source && total === 0 && <p className="text-sm">Plus rien dans cette liste.</p>}
      {panne && (
        <div className="flex flex-wrap items-center gap-2" role="alert" data-testid="controle-liste-panne">
          <span className="text-sm">{lignes.length > 0 ? 'La liste n’est pas à jour.' : 'La liste n’est pas arrivée.'}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => { setPanne(false); setTentative((t) => t + 1) }}>Réessayer</Button>
        </div>
      )}
      {!panne && source && reste > 0 && (
        <Button type="button" size="sm" variant="outline" disabled={attend} onClick={() => setPages((p) => p + 1)}>
          {attend ? 'Chargement…' : `Voir la suite (encore ${nombre(reste)} ${pl(reste, 'ligne', 'lignes')})`}
        </Button>
      )}
    </div>
  )
}
