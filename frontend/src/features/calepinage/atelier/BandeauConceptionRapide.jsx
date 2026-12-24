import { useEffect, useState } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import AvisLectureEnEchec from '../commun/AvisLectureEnEchec'

/* ACAL1007 — un calepinage `rapide` (ouvert depuis un devis automatique, jamais dessiné : ACAL1006)
   le DIT au-dessus du plan, avec le motif SERVI par le détail (contrat calepinage_detail.json).
   « J'ai vérifié le toit » appelle l'enregistrement EXISTANT de l'atelier ; c'est le serveur qui
   passe l'état à `complet` : le bandeau relit le détail à chaque enregistrement (`rechargerLe`)
   et disparaît quand l'état servi n'est plus `rapide`. Un calepinage `complet` n'affiche rien. */
export default function BandeauConceptionRapide({ calepinageId, onVerifier, rechargerLe, pret = true }) {
  const [motif, setMotif] = useState(undefined) // undefined = rien à dire
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState(false)
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    if (!calepinageId) return undefined
    let annule = false
    Promise.resolve().then(() => calepinageApi.calepinages.get(calepinageId)).then((rep) => {
      const d = rep?.data
      if (annule) return
      setErreur(false)
      setMotif(d?.etat_conception === 'rapide' ? (d.etat_conception_motif || null) : undefined)
    }).catch(() => { if (!annule) setErreur(true) })
    return () => { annule = true }
  }, [calepinageId, rechargerLe, essai])

  const avis = erreur && (
    <AvisLectureEnEchec testId="cal-conception-rapide-erreur" message="L’état de la conception n’a pas pu être lu."
      perimee={motif !== undefined} onReessayer={() => setEssai((n) => n + 1)} />
  )
  if (motif === undefined) return avis || null
  const verifier = async () => {
    setEnCours(true)
    try { await onVerifier?.() } finally { setEnCours(false) }
  }
  return (
    <>
    {avis}
    <div className="cal-alerte-entiere mt-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted p-4"
      role="status" data-testid="cal-conception-rapide">
      <p className="text-sm text-foreground">
        {/* Lot 66 (ACAL1008) : le motif servi dit déjà « à vérifier sur place » — jamais deux fois. */}
        Conception rapide — {motif || 'à vérifier sur place'}
      </p>
      {onVerifier && (
        // Lot 66 (ACAL1008) : avant le chargement de la conception, le clic répondait « Outil non prêt » : il attend.
        <button type="button" onClick={verifier} disabled={enCours || !pret}
          className="min-h-[44px] rounded-md border border-border px-4 text-sm text-foreground"
          data-testid="cal-conception-rapide-verifier">
          {pret ? 'J’ai vérifié le toit' : 'Conception en cours de chargement…'}
        </button>
      )}
    </div>
    </>
  )
}
