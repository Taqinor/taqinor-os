// Onglet « Ce que vos clients reçoivent » des Paramètres (TP-47, TP-55).
// Une ligne par message que l'application envoie D'ELLE-MÊME aux clients, avec
// son état réel. Liste, états et liens viennent du serveur
// (apps/parametres/envois_clients.py) : rien n'est écrit en dur ici. Seul un
// message que le serveur sait couper (`interrupteur`) montre un interrupteur.
import { useCallback, useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Link } from 'react-router-dom'
import { Send } from 'lucide-react'
import parametresApi from '../../api/parametresApi'
import { Badge, Button, Input, Switch } from '../../ui'
import { toast } from '../../ui/confirm'
import frenchError from '../../lib/frenchError'
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import { majVerrouProfil } from '../../features/parametres/store/parametresSlice'
import { CarteSection, ChargementCarte, Field, SectionTitle } from './peComponents'
import DerniereModification from './DerniereModification'
import EchecLecture from './EchecLecture'
import useBrouillonGarde from './useBrouillonGarde'

const ETATS = {
  en_marche: { libelle: 'En marche', tone: 'success' },
  coupe: { libelle: 'Coupé', tone: 'neutral' },
  impossible: { libelle: 'Rien ne part', tone: 'warning' },
}

const LIEN = 'text-primary underline'

// TP-49 — délai du rappel avant la date limite : 0 le coupe. Les bornes sont
// celles du serveur, qui répond en français quand elles sont dépassées.
function DelaiRappel({ jours, onEnregistre }) {
  const peutModifier = useCanModifierParametres()
  const dispatch = useDispatch()
  const [valeur, setValeur] = useState(String(jours))
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  useBrouillonGarde(valeur, { depuisLeDepart: true })

  const enregistrer = async () => {
    if (valeur.trim() === '') { setErreur('Écrivez un nombre de jours ; 0 coupe ce rappel.'); return }
    setEnCours(true)
    setErreur('')
    try {
      const r = await parametresApi.updateProfile({ rappel_pre_echeance_jours: valeur.trim() })
      dispatch(majVerrouProfil(r.data?.updated_at))
      toast.success('Délai enregistré.')
      await onEnregistre()
    } catch (e) {
      setErreur(frenchError(e, 'Enregistrement impossible.'))
    } finally {
      setEnCours(false)
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Jours avant la date limite" htmlFor="pe-envois-delai">
          <Input id="pe-envois-delai" type="number" step="any" className="w-28" value={valeur}
                 disabled={!peutModifier} aria-describedby="pe-envois-delai-erreur"
                 onChange={e => setValeur(e.target.value)} />
        </Field>
        {peutModifier && (
          <Button type="button" onClick={enregistrer}
                  disabled={enCours || valeur === String(jours)}>
            Enregistrer le délai
          </Button>
        )}
      </div>
      {!peutModifier && <p className="text-xs text-muted-foreground">Votre rôle ne permet pas de changer ce délai.</p>}
      <p id="pe-envois-delai-erreur" role="alert" className="text-xs text-destructive">{erreur}</p>
    </div>
  )
}

// TP-48 — couper ou remettre un message. Le serveur répond la page entière :
// l'état affiché est toujours celui qu'il a enregistré.
function InterrupteurEnvoi({ envoi, onRegle }) {
  const peutModifier = useCanModifierParametres()
  const [enCours, setEnCours] = useState(false)
  const id = `pe-envoi-${envoi.cle}`

  const regler = async actif => {
    setEnCours(true)
    try {
      const r = await parametresApi.reglerEnvoiClient(envoi.cle, actif)
      onRegle(r.data)
      toast.success(actif ? 'Message remis en marche.' : 'Message coupé.')
    } catch (e) {
      toast.error(frenchError(e, 'Enregistrement impossible.'))
    } finally {
      setEnCours(false)
    }
  }

  return (
    <div className="flex items-center gap-2 py-1">
      <Switch id={id} checked={envoi.actif} onCheckedChange={regler} disabled={!peutModifier || enCours}
              aria-label={`Envoyer : ${envoi.titre}`} />
      <label htmlFor={id} className="text-sm text-foreground">Envoyer ce message</label>
    </div>
  )
}

function LigneEnvoi({ envoi, children, onRegle }) {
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
      {envoi.interrupteur && <InterrupteurEnvoi envoi={envoi} onRegle={onRegle} />}
      {(envoi.reglage.texte || envoi.reglage.lien) && (
        <p className="text-xs text-muted-foreground">
          {envoi.reglage.texte}{' '}
          {envoi.reglage.lien && <Link to={envoi.reglage.lien} className={LIEN}>Ouvrir le réglage</Link>}
        </p>
      )}
      <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
        <span>Texte :</span>
        {envoi.textes.map(texte => (texte.lien
          ? <Link key={texte.libelle} to={texte.lien} className={LIEN}>{texte.libelle}</Link>
          : <span key={texte.libelle}>{texte.libelle.toLowerCase()}, il ne se modifie pas</span>))}
      </p>
      {children}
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

  const { envois, email_branche: branche, rappel_avant_echeance_jours: jours } = donnees
  const enMarche = envois.filter(e => e.etat === 'en_marche').length

  return (
    <CarteSection>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <SectionTitle label="Ce que vos clients reçoivent" icon={<Send className="size-4" />} />
        <Badge tone={branche ? 'success' : 'warning'}>
          {branche ? 'Envoi d’e-mails branché' : 'Envoi d’e-mails non branché'}
        </Badge>
      </div>
      <DerniereModification onglet="envois" />
      <p className="mb-3 text-sm text-muted-foreground">
        L’application peut envoyer ces {envois.length} messages d’elle-même.
        En marche aujourd’hui : {enMarche}.
      </p>
      <ul className="m-0 list-none p-0">
        {envois.map(envoi => (
          <LigneEnvoi key={envoi.cle} envoi={envoi} onRegle={setDonnees}>
            {envoi.cle === 'facture_avant_echeance'
              && <DelaiRappel key={jours} jours={jours} onEnregistre={charger} />}
          </LigneEnvoi>
        ))}
      </ul>
      <p className="border-t border-border pt-3 text-xs text-muted-foreground">
        Ce que quelqu’un envoie en cliquant n’est pas dans cette liste : un devis par
        e-mail, un reçu, une réponse à une demande de dépannage, une invitation à l’espace client.
        Un message WhatsApp préparé pour votre équipe ne part que si quelqu’un l’envoie.
        L’accusé d’une demande venue d’une publicité, lui, part tout seul par WhatsApp une fois branché.
      </p>
    </CarteSection>
  )
}
