/* ACHT1204 — carte du client (maquette Fiche). Présentation pure : lit le
   détail existant du chantier (InstallationSerializer). Un champ non servi
   n'est pas rendu ; chaque bouton n'existe que si sa donnée existe ; aucun
   prix. `contact` (useContactClient) : « Appeler » et « WhatsApp » viennent de la
   réponse du serveur, fermés avec leur motif sinon, jamais bâtis ici depuis le numéro ;
   « WhatsApp » est un geste, son lien se demande à l'appui. `commercial_nom` (« suivi par ») n'est rendu que s'il est servi ;
   le numéro du collègue (`suivi_par_telephone`) seulement à côté du nom servi avec lui.
   `geste` (D-CHL5-94) : « Corriger le client », posé par la fiche pour qui en a le droit. */
import { formatPhoneMA } from '../../../lib/format'

const texte = (v) => (typeof v === 'string' ? v.trim() : '') || null

const styles = {
  tete: { display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 },
  nom: { margin: 0, font: '600 18px/1.2 var(--ch-police-titre)', letterSpacing: '-0.01em' },
  suivi: { fontSize: 13, color: 'var(--ch-texte-3)' },
  suiviTel: { display: 'inline-flex', alignItems: 'center', minHeight: 'var(--ch-cible)', fontSize: 13, color: 'var(--ch-texte-2)' },
  infos: { margin: '6px 0 0', fontSize: 13, lineHeight: 1.45, color: 'var(--ch-texte-2)' },
  // Poussés en bas de la carte (maquette), sous l'adresse et l'accès.
  boutons: { marginTop: 'auto', paddingTop: 8, display: 'flex', gap: 8 },
  bouton: {
    flex: 1, minHeight: 'var(--ch-cible)', display: 'flex', alignItems: 'center', justifyContent: 'center',
    borderRadius: 12, background: 'var(--ch-fond)', color: 'var(--ch-texte-1)', fontSize: 14, fontWeight: 600, textDecoration: 'none',
  },
}

function itineraire(i, adresse) {
  const lat = i?.gps_lat
  const lng = i?.gps_lng
  if (lat != null && lng != null && lat !== '' && lng !== '') {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
  }
  return adresse ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(adresse)}` : null
}

// La ville n'est ajoutée que si l'adresse ne la porte pas déjà.
function adresseSite(rue, ville) {
  if (rue && ville && rue.toLowerCase().split(',').map((p) => p.trim()).includes(ville.toLowerCase())) return rue
  return [rue, ville].filter(Boolean).join(', ') || null
}

export default function ClientChantier({ installation, contact = null, geste = null, nouvelle = null }) {
  const i = installation || {}
  // `client_site` (contrat chantier_pret_a_poser) d'abord : le nom de la
  // personne, son adresse et l'accès servis ; sinon les champs du chantier.
  const site = i.client_site || {}
  const nom = texte(site.nom) || texte(i.client_nom) || texte(i.contact_site_nom)
  const suiviPar = texte(site.suivi_par) || texte(i.commercial_nom)
  const telSuivi = texte(site.suivi_par) ? texte(site.suivi_par_telephone) : null
  const adresse = texte(site.adresse) || adresseSite(texte(i.site_adresse), texte(i.site_ville))
  const consignes = texte(site.acces)
    || [texte(i.acces_instructions), texte(i.horaires_acces)].filter(Boolean).join(' · ') || null
  const liens = [
    { libelle: 'Appeler', href: contact?.appeler, ferme: contact?.present },
    { libelle: 'WhatsApp', geste: contact?.whatsapp, ferme: contact?.present && contact.ecrire !== false },
    { libelle: 'Itinéraire', href: itineraire(i, adresse), externe: true },
  ].filter((l) => l.href || l.geste || l.ferme)

  return (
    <section className="ch-carte ch-client" aria-label="Le client">
      <div style={styles.tete}>
        <h2 style={styles.nom}>{nom || 'Client à renseigner'}</h2>
        {suiviPar ? <span style={styles.suivi}>{`suivi par ${suiviPar}`}</span> : null}
        {telSuivi ? <a href={`tel:${telSuivi.replace(/\s/g, '')}`} style={styles.suiviTel} aria-label={`Appeler ${suiviPar}, ${formatPhoneMA(telSuivi)}`}>{formatPhoneMA(telSuivi)}</a> : null}
        {geste}
      </div>
      {adresse || consignes ? (
        <p style={styles.infos}>
          {adresse}
          {adresse && consignes ? <br /> : null}
          {consignes}
        </p>
      ) : null}
      {liens.length ? (
        <div style={styles.boutons}>
          {liens.map((l) => (!l.href ? (
            <button key={l.libelle} type="button" disabled={!l.geste} onClick={l.geste || undefined} className="ch-client__bouton" style={styles.bouton}
              aria-describedby={!l.geste && contact.motif ? 'ch-client-motif' : undefined}>{l.libelle}</button>
          ) : (
            <a key={l.libelle} href={l.href} className="ch-client__bouton" style={styles.bouton}
               {...(l.externe ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
              {l.libelle}
            </a>
          )))}
        </div>
      ) : null}
      {contact?.motif ? <p id="ch-client-motif" role="status" className="ch-client__motif">{contact.motif}</p> : null}
      {nouvelle}
    </section>
  )
}
