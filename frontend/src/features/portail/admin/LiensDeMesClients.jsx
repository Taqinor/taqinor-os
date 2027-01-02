import LiensEnvoyesAdmin from './LiensEnvoyesAdmin'

// Question M (fondateur, 02/01/2027) — « Liens envoyés » pour la commerciale : ses clients, sans geste.
export default function LiensDeMesClients() {
  return (
    <div className="ui-root mx-auto flex max-w-6xl flex-col gap-5 p-1">
      <h1 className="font-display text-2xl font-bold tracking-tight">Liens envoyés à mes clients</h1>
      <LiensEnvoyesAdmin lecture />
    </div>
  )
}
