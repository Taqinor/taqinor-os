import { Button } from '../../../ui/Button'
import { messageErreur } from './saisie'

function Bilan({ partis, echecs, refus }) {
  const dejaPartis = Object.entries(partis)
  const raison = (e) => messageErreur(e.erreur, 'Envoi impossible.')
  if (!echecs.length && !refus) return null
  return (
    <div role="alert" className="flex max-h-48 flex-col gap-1 overflow-y-auto text-sm">
      {refus && <p className="text-destructive">{refus} Votre saisie est gardée.</p>}
      {echecs.length > 0 && !dejaPartis.length && (
        <p className="text-destructive">Rien n&apos;est parti : {raison(echecs[0])}</p>
      )}
      {echecs.length > 0 && dejaPartis.length > 0 && (
        <>
          {/* Ce qui n'est pas parti d'abord : c'est ce qu'il faut voir sans défiler. */}
          <p className="font-semibold text-destructive">Pas parti</p>
          <ul aria-label="Pas parti" className="list-disc pl-5 text-destructive">
            {echecs.map((e) => <li key={e.cle} className="break-words">{e.libelle} : {raison(e)}</li>)}
          </ul>
          <p className="font-semibold">Déjà parti</p>
          <ul aria-label="Déjà parti" className="flex flex-wrap gap-x-3 text-muted-foreground">
            {dejaPartis.map(([cle, p]) => <li key={cle} className="break-words">{p.libelle}</li>)}
          </ul>
        </>
      )}
    </div>
  )
}

function libellePrincipal(envoi, enRevision) {
  if (envoi.refus) return 'Enregistrer la saisie, puis clôturer sans facture'
  if (envoi.partis.statut && envoi.echecs.length) return 'Réessayer l\'envoi'
  return enRevision ? 'Résoudre le ticket' : 'Clôturer le ticket'
}

// Pied collé en bas : ce qui manque, le bilan et UN bouton principal.
export default function Pied({ envoi, enRevision, manquants, tente, onValider, onAnnuler }) {
  const { enCours, termine, partis, refus } = envoi
  const parti = !!partis.statut
  return (
    <div className="sticky -bottom-5 z-10 -mx-5 -mb-5 flex flex-col gap-2 border-t border-border bg-card px-5 pb-5 pt-3">
      <Bilan partis={partis} echecs={envoi.echecs} refus={refus} />
      {manquants.length > 0 && !parti && !refus && (
        <p aria-live="polite" className={tente ? 'text-sm font-medium text-destructive' : 'text-sm text-muted-foreground'}>
          Il manque : {manquants.map((m) => m.nom).join(', ')}
        </p>
      )}
      <Button type="button" size="lg" className="h-auto min-h-14 w-full whitespace-normal py-2 text-base"
        disabled={enCours || termine} onClick={onValider}>
        {libellePrincipal(envoi, enRevision)}
      </Button>
      <div className="flex flex-wrap justify-between gap-2">
        {!parti && !refus && (
          <Button type="button" variant="outline" className="min-h-11" disabled={enCours || termine}
            onClick={() => envoi.envoyer(true)}>
            Clôture rapide
          </Button>
        )}
        {parti && !termine ? (
          <Button type="button" variant="ghost" className="min-h-11" disabled={enCours} onClick={envoi.fermer}>
            Fermer sans envoyer le reste
          </Button>
        ) : (
          <Button type="button" variant="ghost" className="min-h-11" disabled={enCours} onClick={() => onAnnuler?.()}>
            Annuler
          </Button>
        )}
      </div>
    </div>
  )
}
