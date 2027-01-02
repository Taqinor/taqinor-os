/* L5 SAV — D2 / XS-F2 : ce que la page publique de suivi dit d'une demande :
   l'attente en clair, la prochaine date, les étapes et comment nous joindre.
   Tout vient du serveur ; ce qui est inconnu n'est pas affiché. */
import { Button } from '../../ui/Button'
import { formatDate } from '../../lib/format'
import { useT } from '../../features/lien/langueLien'
import { BOUTON, CARTE, NOMS } from './pagePublique'

const ATTENTES = {
  client: 'Nous attendons votre réponse.',
  piece: 'Nous attendons une pièce.',
  fabricant: 'Nous attendons la réponse du fabricant.',
  retour: 'Une nouvelle visite est à prévoir.',
}
const PROCHAINES = { rendez_vous: 'Rendez-vous prévu le', point: 'Nous refaisons le point le' }

const jour = (d) => formatDate(d, { long: true })

export function AttenteEtDate({ motif, prochaine }) {
  const t = useT()
  return (
    <>
      {ATTENTES[motif] && <p>{t(ATTENTES[motif])}</p>}
      {prochaine && PROCHAINES[prochaine.type] && (
        <p className="font-semibold">{t(PROCHAINES[prochaine.type])} {jour(prochaine.date)}</p>
      )}
    </>
  )
}

const detail = ({ etat, date }) => {
  if (etat === 'fait') return date ? `Fait le ${jour(date)}` : 'Fait'
  return etat === 'en_cours' ? 'Étape actuelle' : 'À venir'
}

export function EtapesDemande({ etapes }) {
  const t = useT()
  if (!etapes?.length) return null
  return (
    <section className={CARTE} aria-label={t('Les étapes de votre demande')}>
      <ol className="flex flex-col gap-3">
        {etapes.map((etape) => (
          <li
            key={etape.cle}
            aria-current={etape.etat === 'en_cours' ? 'step' : undefined}
            className="flex flex-col"
          >
            <span className={etape.etat === 'a_venir' ? 'text-muted-foreground' : 'font-semibold'}>
              {t(NOMS[etape.cle])}
            </span>
            <span className="text-sm text-muted-foreground">{t(detail(etape))}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

// `secondaire` : l'enquête de satisfaction porte déjà le bouton doré.
export function NousJoindre({ contact, secondaire }) {
  const t = useT()
  if (!contact?.telephone) return null
  return (
    <div className="flex flex-col gap-2">
      {contact.lien_whatsapp && (
        <Button asChild variant={secondaire ? 'outline' : 'default'} className={BOUTON}>
          <a href={contact.lien_whatsapp} target="_blank" rel="noopener noreferrer">
            {t('Nous écrire sur WhatsApp')}
          </a>
        </Button>
      )}
      <Button asChild variant="outline" className={BOUTON}>
        <a href={`tel:${contact.telephone.replace(/[^+\d]/g, '')}`}>{t('Appeler le')} <bdi dir="ltr">{contact.telephone}</bdi></a>
      </Button>
    </div>
  )
}
