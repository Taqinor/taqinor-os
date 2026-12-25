/* Les gestes d'une réserve, à droite de sa carte. UN bouton, « Modifier », comme la maquette : « Lever » et « Retirer »
   sont dans la fenêtre qu'il ouvre. Qui ne peut pas modifier garde ici les gestes que le serveur lui laisse.
   `gestes` : chaque geste permis à ce compte, sinon `null`. */
export default function GestesReserve({ reserve, gestes, occupe }) {
  if (gestes.modifier) {
    return (
      <button type="button" className="ch-reception__bouton" disabled={occupe}
        aria-label={`Modifier la réserve : ${reserve.description}`} onClick={gestes.modifier}>Modifier</button>
    )
  }
  return (
    <>
      {gestes.lever ? <button type="button" className="ch-reception__bouton" disabled={occupe} onClick={gestes.lever}>Lever</button> : null}
      {gestes.retirer ? (
        <button type="button" className="ch-reception__bouton ch-reception__bouton--discret" disabled={occupe}
          aria-label={`Retirer la réserve : ${reserve.description}`} onClick={gestes.retirer}>Retirer</button>
      ) : null}
    </>
  )
}
