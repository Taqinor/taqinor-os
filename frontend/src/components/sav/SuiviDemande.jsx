/* L5 SAV — D2 / XS-F2 : ce que la page publique de suivi dit d'une demande :
   l'attente en clair, la prochaine date, les étapes et comment nous joindre.
   Tout vient du serveur ; ce qui est inconnu n'est pas affiché. */
import { Button } from '../../ui'
import { formatDate } from '../../lib/format'
import { BOUTON, CARTE } from './pagePublique'

const ATTENTES = {
  client: 'Nous attendons votre réponse.',
  piece: 'Nous attendons une pièce.',
  fabricant: 'Nous attendons la réponse du fabricant.',
  retour: 'Une nouvelle visite est à prévoir.',
}
const PROCHAINES = { rendez_vous: 'Rendez-vous prévu le', point: 'Nous refaisons le point le' }
const NOMS = {
  recue: 'Demande reçue',
  prise_en_charge: 'Prise en charge',
  intervention: 'Intervention',
  resolu: 'Résolu',
}

const jour = (d) => formatDate(d, { long: true })

export function AttenteEtDate({ motif, prochaine }) {
  return (
    <>
      {ATTENTES[motif] && <p>{ATTENTES[motif]}</p>}
      {prochaine && PROCHAINES[prochaine.type] && (
        <p className="font-semibold">{PROCHAINES[prochaine.type]} {jour(prochaine.date)}</p>
      )}
    </>
  )
}

const detail = ({ etat, date }) => {
  if (etat === 'fait') return date ? `Fait le ${jour(date)}` : 'Fait'
  return etat === 'en_cours' ? 'Étape actuelle' : 'À venir'
}

export function EtapesDemande({ etapes }) {
  if (!etapes?.length) return null
  return (
    <section className={CARTE} aria-label="Les étapes de votre demande">
      <ol className="flex flex-col gap-3">
        {etapes.map((etape) => (
          <li
            key={etape.cle}
            aria-current={etape.etat === 'en_cours' ? 'step' : undefined}
            className="flex flex-col"
          >
            <span className={etape.etat === 'a_venir' ? 'text-muted-foreground' : 'font-semibold'}>
              {NOMS[etape.cle]}
            </span>
            <span className="text-sm text-muted-foreground">{detail(etape)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

// `secondaire` : l'enquête de satisfaction porte déjà le bouton doré.
export function NousJoindre({ contact, secondaire }) {
  if (!contact?.telephone) return null
  return (
    <div className="flex flex-col gap-2">
      {contact.lien_whatsapp && (
        <Button asChild variant={secondaire ? 'outline' : 'default'} className={BOUTON}>
          <a href={contact.lien_whatsapp} target="_blank" rel="noopener noreferrer">
            Nous écrire sur WhatsApp
          </a>
        </Button>
      )}
      <Button asChild variant="outline" className={BOUTON}>
        <a href={`tel:${contact.telephone.replace(/[^+\d]/g, '')}`}>Appeler le {contact.telephone}</a>
      </Button>
    </div>
  )
}
