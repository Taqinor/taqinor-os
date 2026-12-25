import { useState } from 'react'
import { Link2, Copy, Check, FileText, Unlink } from 'lucide-react'
import installationsApi from '../../api/installationsApi'
import { Button, Input, toast } from '../../ui'
import { ecritureOuverte } from './ecritures'

/* WIR264 — liens PUBLICS d'une intervention (XFSM7 « technicien en route » et
   ZFSM2 « compte-rendu signé »). Les deux jetons existaient côté serveur sans
   aucun bouton pour les obtenir ni aucune page pour les ouvrir. Patron repris
   à l'identique de `TicketSuiviClientPanel` (FG86) : on GÉNÈRE à la demande
   (jeton lazy, idempotent côté serveur), on affiche l'URL, on la copie —
   jamais d'envoi automatique.

   Les deux pages publiques ne montrent aucune donnée interne : ni coût
   d'achat, ni marge, ni chatter (garanti côté serveur par les payloads
   `intervention_public_payload` / `intervention_rapport_public_payload`).

   P47-07 — le lien du compte-rendu est un geste du bureau : le bloc entier ne
   s'affiche que si le serveur sert `peut_partager_rapport` vrai. Chaque geste
   disparaît aussi quand `ecritures` le dit refusé à ce compte ; un bloc sans
   aucun geste ne s'affiche pas.
   P48-02 — `rapport_partageable` faux : pas de lien à générer tant que
   l'intervention n'est pas terminée (clé absente : comme avant). */

function LienPublic({
  titre, aide, icone, libelleBouton, charger, couper, testId, bloque,
}) {
  const [lien, setLien] = useState(null)
  const [busy, setBusy] = useState(false)
  const [copie, setCopie] = useState(false)

  const generer = async () => {
    setBusy(true)
    try {
      const r = await charger()
      setLien(r.data?.url ?? r.data?.path ?? null)
    } catch (err) {
      toast.error(err?.response?.data?.detail ?? 'Lien indisponible — réessayez.')
    } finally {
      setBusy(false)
    }
  }

  // APUB6 — coupe le lien public : l'ancien jeton rend « introuvable », le
  // prochain « Générer » en pose un neuf.
  const couperLien = async () => {
    setBusy(true)
    try {
      await couper()
      setLien(null)
      toast.success('Lien coupé — l’ancien lien ne s’ouvre plus.')
    } catch (err) {
      toast.error(err?.response?.data?.detail ?? 'Coupure impossible — réessayez.')
    } finally {
      setBusy(false)
    }
  }

  const copier = async () => {
    if (!lien) return
    try {
      await navigator.clipboard.writeText(lien)
      setCopie(true)
      toast.success('Lien copié')
      setTimeout(() => setCopie(false), 2500)
    } catch {
      toast.error('Copie impossible — sélectionnez le lien manuellement.')
    }
  }

  return (
    <div className="flex flex-col gap-1.5" data-testid={testId}>
      <span className="flex items-center gap-2 text-sm font-medium">
        {icone}
        {titre}
      </span>
      <p className="text-xs text-muted-foreground">{aide}</p>
      {lien ? (
        <div className="flex items-center gap-2">
          <Input readOnly value={lien} onFocus={(e) => e.target.select()}
                 aria-label={titre} />
          <Button type="button" size="sm" variant="outline" onClick={copier}>
            {copie ? <Check /> : <Copy />} {copie ? 'Copié' : 'Copier'}
          </Button>
        </div>
      ) : charger && (
        <div>
          <Button type="button" size="sm" variant="outline"
                  loading={busy} disabled={!!bloque} onClick={generer}
                  aria-describedby={bloque ? `${testId}-raison` : undefined}>
            <Link2 /> {libelleBouton}
          </Button>
          {bloque && (
            <p id={`${testId}-raison`} className="mt-1 text-xs text-muted-foreground">{bloque}</p>
          )}
        </div>
      )}
      {couper && (
        <div>
          <Button type="button" size="sm" variant="ghost" loading={busy}
                  onClick={couperLien} data-testid={`${testId}-couper`}>
            <Unlink /> Couper le lien
          </Button>
        </div>
      )}
    </div>
  )
}

// Fermé au client : annulée (même jamais faite), ou terminée depuis plus de 90 jours (règle du serveur).
const raisonDuBlocage = ({ statut, annulee }) => (annulee === true || ['terminee', 'validee'].includes(statut)
  ? 'Le client ne peut plus ouvrir ce compte-rendu : intervention ou chantier annulé, ou terminé depuis plus de 90 jours.'
  : 'Disponible quand l’intervention est terminée.')

export default function InterventionLiensPublicsPanel({ intervention }) {
  const id = intervention?.id
  if (!id) return null
  const suivi = ecritureOuverte(intervention, 'lien_client')
  const partage = intervention.peut_partager_rapport === true
  const rapport = partage && ecritureOuverte(intervention, 'lien_rapport')
  const coupure = partage && ecritureOuverte(intervention, 'couper_lien_rapport')
  if (!suivi && !rapport && !coupure) return null
  return (
    <div className="flex flex-col gap-4" data-testid="intervention-liens-publics">
      {suivi && (
        <LienPublic
          testId="lien-suivi-intervention"
          titre="Partager le suivi « en route »"
          aide="Lien public à envoyer au client — statut, technicien et heure
                d'arrivée estimée. Aucun prix, aucune note interne."
          icone={<Link2 className="size-4 text-muted-foreground" aria-hidden="true" />}
          libelleBouton="Générer le lien de suivi"
          charger={() => installationsApi.getLienClientIntervention(id)}
        />
      )}
      {(rapport || coupure) && (
        <LienPublic
          testId="lien-rapport-intervention"
          titre="Partager le compte-rendu signé"
          aide="Lien public du compte-rendu (photos, matériel posé, réserves,
                signature) avec son PDF. Jeton distinct du suivi."
          icone={<FileText className="size-4 text-muted-foreground" aria-hidden="true" />}
          libelleBouton="Générer le lien du compte-rendu"
          bloque={intervention.rapport_partageable === false ? raisonDuBlocage(intervention) : null}
          charger={rapport ? () => installationsApi.getLienRapportIntervention(id) : null}
          couper={coupure ? () => installationsApi.couperLienRapportIntervention(id) : null}
        />
      )}
    </div>
  )
}
