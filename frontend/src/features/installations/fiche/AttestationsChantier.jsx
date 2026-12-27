import { useState } from 'react'
import documentsApi from '../../../api/documentsApi'
import { apiErrorMessageServi } from '../../../lib/apiError'
import { Button } from '../../../ui'
import { toast } from '../../../ui/confirm'

/* ADOC73 — deux attestations distinctes, soumises à `pret` comme le PV et le bon de livraison.
   D-CHL5-87 — une attestation est figée à sa première ouverture : quand le chantier change de
   client, le serveur dit laquelle est encore au nom de l'ancien (`attestations_a_reemettre`), et
   « Régénérer » en fait une nouvelle version au nom du client d'aujourd'hui. */
const ATTESTATIONS = [
  { type: 'installation', titre: 'Attestation d’installation', fichier: 'attestation-installation' },
  { type: 'fin_travaux', titre: 'Attestation de fin de travaux', fichier: 'attestation-fin-travaux' },
]
const ECHEC = 'L’attestation n’a pas pu être régénérée. Réessayez.'

export default function AttestationsChantier({ installation, pret, motif, peutRegenerer, ouvrirApercu, onRegeneree }) {
  const [enCours, setEnCours] = useState(null)
  const { id, reference, attestations_a_reemettre: aReemettre } = installation
  const ouvrir = ({ type, titre, fichier }) => ouvrirApercu(
    titre, `${fichier}-${reference}.pdf`, () => documentsApi.attestation(id, type))

  const regenerer = async (attestation) => {
    setEnCours(attestation.type)
    try {
      await documentsApi.attestation(id, attestation.type, { regenerer: true })
      ouvrir(attestation) // l'aperçu relit la version déposée : « Réessayer » n'en crée pas une autre
      await onRegeneree?.()
    } catch (err) {
      toast.error(await apiErrorMessageServi(err, ECHEC))
    } finally {
      setEnCours(null)
    }
  }

  return ATTESTATIONS.map((attestation) => {
    const avertissement = aReemettre?.[attestation.type]
    return (
      <div key={attestation.type} className={avertissement ? 'flex w-full flex-wrap items-center gap-2' : 'contents'}>
        <Button size="sm" variant="outline" disabled={!pret} title={motif} onClick={() => ouvrir(attestation)}>
          {attestation.titre}
        </Button>
        {avertissement && <span className="text-xs text-warning">{avertissement}</span>}
        {avertissement && peutRegenerer && (
          <Button size="sm" variant="outline" disabled={!pret} loading={enCours === attestation.type}
                  aria-label={`Régénérer : ${attestation.titre}`} onClick={() => regenerer(attestation)}>
            Régénérer
          </Button>
        )}
      </div>
    )
  })
}
