/* PT-40 — qui envoie cette page : nom, adresse, téléphone de la société, sur chaque page
   ouverte par lien. Une ligne vide ne s'affiche pas ; sans rien, rien. */
export default function CoordonneesSociete({ societe = null, className = '' }) {
  const lignes = [societe?.nom, societe?.adresse].filter(Boolean)
  if (!lignes.length && !societe?.telephone) return null
  return (
    <address data-testid="coordonnees-societe" className={className} style={{ fontStyle: 'normal', overflowWrap: 'anywhere' }}>
      {lignes.map((ligne) => <span key={ligne} style={{ display: 'block' }}><bdi>{ligne}</bdi></span>)}
      {societe.telephone && (
        <a dir="ltr" className="inline-flex min-h-11 items-center underline sm:min-h-0" href={`tel:${societe.telephone.replace(/[^+\d]/g, '')}`}>{societe.telephone}</a>
      )}
    </address>
  )
}
