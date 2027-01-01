// Onglet « Ce que vos clients reçoivent » des Paramètres (TP-47, TP-55).
// Une ligne par message que l'application envoie D'ELLE-MÊME aux clients, avec
// son état réel. Liste, états et liens viennent du serveur
// (apps/parametres/envois_clients.py) : rien n'est écrit en dur ici, et un
// message sans interrupteur le dit au lieu d'en montrer un faux.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Send } from 'lucide-react'
import parametresApi from '../../api/parametresApi'
import { Badge } from '../../ui'
import { CarteSection, ChargementCarte, SectionTitle } from './peComponents'
import EchecLecture from './EchecLecture'

const ETATS = {
  en_marche: { libelle: 'En marche', tone: 'success' },
  coupe: { libelle: 'Coupé', tone: 'neutral' },
  impossible: { libelle: 'Rien ne part', tone: 'warning' },
}

const LIEN = 'text-primary underline'

function LigneEnvoi({ envoi }) {
  const etat = ETATS[envoi.etat]
  return (
    <li data-testid={`envoi-${envoi.cle}`} className="flex flex-col gap-1 border-t border-border py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">{envoi.titre}</h3>
        <Badge tone={etat?.tone ?? 'neutral'}>{etat?.libelle ?? 'État inconnu'}</Badge>
      </div>
      <p className="text-sm text-foreground">{envoi.quand}</p>
      <p className="text-xs text-muted-foreground">À : {envoi.destinataire}. Par : {envoi.canal}.</p>
      {envoi.raison && <p className="text-xs text-foreground">{envoi.raison}</p>}
      <p className="text-xs text-muted-foreground">
        {envoi.reglage.texte}{' '}
        {envoi.reglage.lien && <Link to={envoi.reglage.lien} className={LIEN}>Ouvrir le réglage</Link>}
      </p>
      <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
        <span>Texte :</span>
        {envoi.textes.map(texte => (texte.lien
          ? <Link key={texte.libelle} to={texte.lien} className={LIEN}>{texte.libelle}</Link>
          : <span key={texte.libelle}>{texte.libelle.toLowerCase()}, il ne se modifie pas</span>))}
      </p>
      {envoi.note && <p className="text-xs text-muted-foreground">{envoi.note}</p>}
    </li>
  )
}

export default function EnvoisClientsSection() {
  const [donnees, setDonnees] = useState(null)
  const [erreur, setErreur] = useState(null)

  const charger = useCallback(() => parametresApi.getEnvoisClients()
    .then(r => { setDonnees(r.data); setErreur(null) })
    .catch(e => setErreur(e || true)), [])
  useEffect(() => { charger() }, [charger])

  if (erreur) return <CarteSection><EchecLecture erreur={erreur} onRetry={charger} /></CarteSection>
  if (!donnees) return <ChargementCarte />

  const { envois, email_branche: branche } = donnees
  const enMarche = envois.filter(e => e.etat === 'en_marche').length

  return (
    <CarteSection>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <SectionTitle label="Ce que vos clients reçoivent" icon={<Send className="size-4" />} />
        <Badge tone={branche ? 'success' : 'warning'}>
          {branche ? 'Envoi d’e-mails branché' : 'Envoi d’e-mails non branché'}
        </Badge>
      </div>
      <p className="mb-3 text-sm text-muted-foreground">
        L’application peut envoyer ces {envois.length} messages d’elle-même.
        En marche aujourd’hui : {enMarche}.
      </p>
      <ul className="m-0 list-none p-0">
        {envois.map(envoi => <LigneEnvoi key={envoi.cle} envoi={envoi} />)}
      </ul>
      <p className="border-t border-border pt-3 text-xs text-muted-foreground">
        Ce que quelqu’un envoie en cliquant n’est pas dans cette liste : un devis par
        e-mail, un reçu, une réponse à une demande de dépannage, une invitation à l’espace client.
        Un message WhatsApp préparé pour votre équipe ne part que si quelqu’un l’envoie.
      </p>
    </CarteSection>
  )
}
