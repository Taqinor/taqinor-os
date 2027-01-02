import LiensEnvoyesAdmin from './LiensEnvoyesAdmin'

// Questions M et S (fondateur, 02/01/2027) — « Liens envoyés » pour la commerciale : ses clients ; elle
// envoie et copie le lien de suivi, sans jamais le couper.
export default function LiensDeMesClients() {
  return (
    <div className="ui-root mx-auto flex max-w-6xl flex-col gap-5 p-1">
      <h1 className="font-display text-2xl font-bold tracking-tight">Liens envoyés à mes clients</h1>
      <LiensEnvoyesAdmin commerciale />
    </div>
  )
}
