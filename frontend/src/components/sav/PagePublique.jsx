/* Pièces communes aux pages publiques du SAV (/suivi/:token, /e/:token). */
import { Button } from '../../ui'
import { BOUTON, CARTE } from './pagePublique'

// Colonne unique ; `societe` est le nom rendu par le serveur, jamais une marque
// écrite en dur (SCA29) : tant qu'il n'est pas connu, rien ne s'affiche.
export function CadrePublic({ titre, societe, children }) {
  return (
    <main className="ui-root mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-5 text-base break-words">
      <header className="flex flex-col gap-1">
        {societe && <span className="text-sm font-extrabold uppercase tracking-[0.16em] text-foreground">{societe}</span>}
        <h1 className="text-2xl font-bold leading-tight">{titre}</h1>
      </header>
      {children}
    </main>
  )
}

// `detail` : ce que dit le serveur pour un appareil retiré (410).
export function LienInvalide({ detail }) {
  return (
    <div role="alert" className={`${CARTE} flex flex-col gap-2`}>
      {detail ? <p className="text-lg font-semibold">{detail}</p> : (
        <>
          <p className="text-lg font-semibold">Ce lien n&apos;est pas valide</p>
          <p>Redemandez-le à la personne qui vous l&apos;a envoyé.</p>
        </>
      )}
    </div>
  )
}

export function Panne({ onReessayer }) {
  return (
    <div className={`${CARTE} flex flex-col gap-3`}>
      <p role="alert">
        La page n&apos;a pas pu se charger. Vérifiez votre connexion puis réessayez.
      </p>
      <Button type="button" className={BOUTON} onClick={onReessayer}>Réessayer</Button>
    </div>
  )
}
