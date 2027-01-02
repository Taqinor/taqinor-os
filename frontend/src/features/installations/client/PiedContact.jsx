import { useT } from '../../lien/langueLien'

/* PC3-04 — le pied « à qui parler », le même sur la page de suivi et sur le compte rendu.
   Rien sans nom ni numéro servi. */
export const Icone = ({ d, taille = 18, trait = 2 }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={trait}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={d} /></svg>
)

export default function PiedContact({ nom = null, role = 'votre installateur', e164 = null }) {
  const t = useT()
  if (!nom && !e164) return null
  return (
    <footer className="ch-suivi__contact">
      <span className="ch-suivi__qui">
        {nom && <span className="ch-suivi__qui-nom">{nom}</span>}
        {nom && <span className="ch-suivi__qui-role">{t(role)}</span>}
      </span>
      {e164 && (
        <>
          <a className="ch-suivi__appel" href={`https://wa.me/${e164}`} target="_blank" rel="noopener noreferrer">
            <Icone d="M4 20l1.4-4.2A8 8 0 1112 20a8 8 0 01-3.6-.9z" />
            WhatsApp
          </a>
          <a className="ch-suivi__appel" href={`tel:+${e164}`}>
            <Icone d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" />
            {t('Appeler')}
          </a>
        </>
      )}
    </footer>
  )
}
