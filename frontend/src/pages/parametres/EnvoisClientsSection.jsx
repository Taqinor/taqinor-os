// Onglet « Ce que vos clients reçoivent » des Paramètres (TP-47, TP-55).
// Une ligne par message que l'application envoie D'ELLE-MÊME aux clients, avec
// son état réel. Liste, états et liens viennent du serveur
// (apps/parametres/envois_clients.py) : rien n'est écrit en dur ici. Seul un
// message que le serveur sait couper (`interrupteur`) montre un interrupteur.
import { useCallback, useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Link } from 'react-router-dom'
import parametresApi from '../../api/parametresApi'
import { Badge, Button, Input, Switch } from '../../ui'
import { useIsMobile } from '../../ui/ResponsiveDialog'
import { toast } from '../../ui/confirm'
import frenchError from '../../lib/frenchError'
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import { majVerrouProfil } from '../../features/parametres/store/parametresSlice'
import { CarteSection, ChargementCarte, Field } from './peComponents'
import EchecLecture from './EchecLecture'
import { ApercuEmail } from './EmailApercu'
import { useFormulaireReglage } from './useFormulaireReglage'
import { EtatEnregistrement } from './SectionEnregistrement'
import { ChampsReglage } from './FormulaireReglage'

const ETATS = {
  en_marche: { libelle: 'En marche', tone: 'success' },
  coupe: { libelle: 'Coupé', tone: 'neutral' },
  impossible: { libelle: 'Rien ne part', tone: 'warning' },
}

const LIEN = 'text-primary-text underline'

// Le seul message dont le délai se règle sur cette page.
const DELAI = 'facture_avant_echeance'

// TP-49 — délai du rappel avant la date limite : 0 le coupe. Les bornes sont
// celles du serveur, qui répond en français quand elles sont dépassées.
const CHAMP_DELAI = 'rappel_pre_echeance_jours'
const lireDelai = () => parametresApi.getEnvoisClients()
  .then(r => ({ [CHAMP_DELAI]: String(r.data.rappel_avant_echeance_jours) }))

function DelaiRappel({ jours, onEnregistre }) {
  const peutModifier = useCanModifierParametres()
  const dispatch = useDispatch()
  const [saisie, setSaisie] = useState({ [CHAMP_DELAI]: String(jours) })
  const formulaire = useFormulaireReglage(saisie, {
    lire: lireDelai, poser: setSaisie, noms: { [CHAMP_DELAI]: 'Jours avant la date limite' }, depuisLeDepart: true,
  })

  const enregistrer = () => formulaire.enregistrer(async changes => {
    const r = await parametresApi.updateProfile({ [CHAMP_DELAI]: changes[CHAMP_DELAI].trim() })
    dispatch(majVerrouProfil(r.data?.updated_at))
    toast.success('Délai enregistré.')
    await onEnregistre()
  })

  return (
    <ChampsReglage formulaire={formulaire}>
      <Field label="Jours avant la date limite" htmlFor="pe-envois-delai" champ={CHAMP_DELAI}>
        <Input id="pe-envois-delai" type="number" step="any" className="w-28" value={saisie[CHAMP_DELAI]}
               disabled={!peutModifier} onChange={e => setSaisie({ [CHAMP_DELAI]: e.target.value })} />
      </Field>
      {!peutModifier && <p className="text-xs text-muted-foreground">Votre rôle ne permet pas de changer ce délai.</p>}
      {peutModifier && formulaire.modifie && (
        <Button type="button" size="sm" className="self-start" disabled={formulaire.enCours} onClick={enregistrer}>
          Enregistrer le délai
        </Button>
      )}
      {!formulaire.erreurs[CHAMP_DELAI] && <EtatEnregistrement resultat={formulaire.resultat} />}
    </ChampsReglage>
  )
}

// TP-48 — couper ou remettre un message. Le serveur répond la page entière :
// l'état affiché est toujours celui qu'il a enregistré.
function InterrupteurEnvoi({ envoi, onRegle }) {
  const peutModifier = useCanModifierParametres()
  const [enCours, setEnCours] = useState(false)

  const regler = async actif => {
    setEnCours(true)
    try {
      const r = await parametresApi.reglerEnvoiClient(envoi.cle, actif)
      onRegle(r.data)
      toast.success(actif ? 'Message remis en marche.' : 'Message coupé.')
    } catch (e) {
      // S-16 — sans réponse, la coupure est déjà annoncée par le message commun.
      if (e?.response) toast.error(frenchError(e, 'Enregistrement impossible.'))
    } finally {
      setEnCours(false)
    }
  }

  return (
    <Switch checked={envoi.actif} onCheckedChange={regler} disabled={!peutModifier || enCours}
            aria-label={`Envoyer : ${envoi.titre}`} />
  )
}

// À la place de l'interrupteur, pour un message qui ne se coupe pas ici.
const sansInterrupteur = envoi => (
  envoi.cle === DELAI ? 'Se règle en jours'
    : envoi.reglage.lien ? 'Se règle à part' : 'Toujours envoyé')

// L'e-mail tel que le client le lit. Un envoi à plusieurs modèles (livraison en
// route, puis livrée) laisse choisir lequel.
function ApercuEnvoi({ modeles }) {
  const [cle, setCle] = useState(modeles[0].cle)
  const modele = modeles.find(m => m.cle === cle) ?? modeles[0]
  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/40 p-3">
      {modeles.length > 1 && (
        <select aria-label="Message à voir" value={modele.cle} onChange={e => setCle(e.target.value)}
                className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm max-md:h-11">
          {modeles.map(m => <option key={m.cle} value={m.cle}>{m.label}</option>)}
        </select>
      )}
      <div>
        <ApercuEmail key={modele.cle} modele={modele}
          intro={modele.corps_modifiable === false
            ? 'Le sujet que le client reçoit. Le texte suit celui du message WhatsApp du même rappel.'
            : 'Ce que le client reçoit. Le nom, la référence et les liens sont des exemples.'} />
      </div>
    </div>
  )
}

function DetailEnvoi({ envoi, modeles, children }) {
  return (
    <div data-testid="detail-envoi" className="flex flex-col gap-3">
      <div>
        <h3 className="text-base font-semibold text-foreground max-lg:sr-only">{envoi.titre}</h3>
        <p className="text-sm text-foreground">{envoi.quand}</p>
        <p className="text-xs text-muted-foreground">À : {envoi.destinataire}. Par : {envoi.canal}.</p>
      </div>
      {children}
      {(envoi.reglage.texte || envoi.reglage.lien) && (
        <p className="text-xs text-muted-foreground">
          {envoi.reglage.texte}{' '}
          {envoi.reglage.lien && <Link to={envoi.reglage.lien} className={LIEN}>Ouvrir le réglage</Link>}
        </p>
      )}
      {modeles.length > 0 && <ApercuEnvoi key={envoi.cle} modeles={modeles} />}
      <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
        <span>Modifier le texte :</span>
        {envoi.textes.map(texte => (texte.lien
          ? <Link key={texte.libelle} to={texte.lien} className={LIEN}>{texte.libelle}</Link>
          : <span key={texte.libelle}>{texte.libelle.toLowerCase()}, il ne se modifie pas</span>))}
      </p>
      {envoi.note && <p className="text-xs text-muted-foreground">{envoi.note}</p>}
    </div>
  )
}

function LigneEnvoi({ envoi, emailBranche, choisi, onChoisir, onRegle, children }) {
  // Interrupteur allumé mais sans destinataire ou coupé ailleurs : jamais « Coupé » à côté de lui.
  const cle = envoi.etat === 'coupe' && envoi.interrupteur && envoi.actif !== false ? 'impossible' : envoi.etat
  const etat = ETATS[cle] ?? { libelle: 'État inconnu', tone: 'neutral' }
  return (
    <li data-testid={`envoi-${envoi.cle}`}
        className={`border-t border-border px-2 py-2.5 ${choisi ? 'rounded-md bg-muted/60' : ''}`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <button type="button" onClick={onChoisir} aria-pressed={choisi}
                  className="block w-full text-left max-md:min-h-11">
            <span className="block text-sm font-semibold text-foreground">{envoi.titre}</span>
            <span className="block text-xs text-muted-foreground">{envoi.canal} · {envoi.quand}</span>
            <span className="block text-xs text-muted-foreground sm:hidden">À : {envoi.destinataire}</span>
          </button>
          {envoi.etat !== 'en_marche' && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-foreground">
              <Badge tone={etat.tone}>{etat.libelle}</Badge>
              {/* « L'envoi n'est pas branché » est dit une fois, en haut de la page. */}
              {(emailBranche || envoi.etat !== 'impossible' || envoi.canal !== 'E-mail') && envoi.raison}
            </p>
          )}
        </div>
        <span className="w-28 shrink-0 text-xs text-muted-foreground max-sm:hidden">{envoi.destinataire}</span>
        <div className="flex w-20 shrink-0 justify-center text-center text-xs text-muted-foreground">
          {envoi.interrupteur
            ? <InterrupteurEnvoi envoi={envoi} onRegle={onRegle} /> : sansInterrupteur(envoi)}
        </div>
      </div>
      {children && <div className="mt-3 border-t border-border pt-3">{children}</div>}
    </li>
  )
}

export default function EnvoisClientsSection() {
  const [donnees, setDonnees] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [modeles, setModeles] = useState([])
  const [cleChoisie, setCleChoisie] = useState(null)
  const large = !useIsMobile('(max-width: 1023px)')

  const charger = useCallback(() => parametresApi.getEnvoisClients()
    .then(r => { setDonnees(r.data); setErreur(null) })
    .catch(e => setErreur(e || true)), [])
  useEffect(() => { charger() }, [charger])
  useEffect(() => {
    parametresApi.getEmailTemplates()
      .then(r => setModeles(r.data?.results ?? r.data ?? []))
      // Sans les modèles, la page reste entière : seul l'aperçu manque.
      .catch(e => console.debug('Modèles d’e-mail non lus', e))
  }, [])

  if (erreur) return <CarteSection><EchecLecture erreur={erreur} onRetry={charger} /></CarteSection>
  if (!donnees) return <ChargementCarte />

  const { envois, email_branche: branche, rappel_avant_echeance_jours: jours } = donnees
  const enMarche = envois.filter(e => e.etat === 'en_marche').length
  // Au bureau, le premier message est ouvert à droite ; au téléphone, le détail
  // s'ouvre sous la ligne touchée.
  const choisi = envois.find(e => e.cle === cleChoisie) ?? (large ? envois[0] : null)
  const detail = choisi && (
    <DetailEnvoi envoi={choisi} modeles={modeles.filter(m => choisi.gabarits?.includes(m.cle))}>
      {choisi.cle === DELAI && <DelaiRappel key={jours} jours={jours} onEnregistre={charger} />}
    </DetailEnvoi>
  )

  return (
    <div className={large ? 'grid grid-cols-[minmax(0,1fr)_17.5rem] items-start gap-4' : ''}>
      <CarteSection>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Badge tone={branche ? 'success' : 'warning'}>
            {branche ? 'Envoi des e-mails en marche' : 'Envoi des e-mails non branché'}
          </Badge>
        </div>
        {!branche && (
          <p className="mb-2 text-sm text-foreground">
            Aucun e-mail ne part aujourd’hui : l’envoi se branche sur le serveur. Demandez-le à la personne qui gère l’hébergement.
          </p>
        )}
        <p className="mb-3 text-sm text-muted-foreground">
          L’application peut envoyer ces {envois.length} messages d’elle-même.
          En marche aujourd’hui : {enMarche}. Coupez ceux que vous ne voulez pas.
        </p>
        <div aria-hidden="true" className="flex gap-3 px-2 pb-1.5 text-xs font-semibold text-muted-foreground max-sm:hidden">
          <span className="flex-1">Message, et quand</span>
          <span className="w-28 shrink-0">À qui</span>
          <span className="w-20 shrink-0 text-center">En marche</span>
        </div>
        <ul className="m-0 list-none p-0">
          {envois.map(envoi => (
            <LigneEnvoi key={envoi.cle} envoi={envoi} emailBranche={branche} onRegle={setDonnees} choisi={choisi?.cle === envoi.cle}
                        onChoisir={() => setCleChoisie(!large && choisi?.cle === envoi.cle ? null : envoi.cle)}>
              {!large && choisi?.cle === envoi.cle && detail}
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
      {large && <div className="sticky top-4"><CarteSection>{detail}</CarteSection></div>}
    </div>
  )
}
