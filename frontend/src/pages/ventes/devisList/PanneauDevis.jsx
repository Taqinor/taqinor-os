// Lot 8 (V-B-07, V-B-10, D-VENTES-7) — un devis ouvert à côté de la liste, qui reste visible et utilisable : ce n'est
// pas une fenêtre, rien n'est bloqué derrière. Sous 1 240 px il prend toute la page. Une ligne sans donnée est omise.
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, Eye, Mail, MapPin, MessageCircle, Pencil, Phone, X } from 'lucide-react'
import { Button, StatusPill } from '../../../ui/index.js'
import { BadgesPdf, BoutonPrincipal } from './ActionsDevis.jsx'
import { actionPrincipale, attendReponse } from './actionPrincipale.js'
import { menuDevis } from './actionsDevis.js'
import { ChantierGele, DocumentsLies, OrigineLead } from './CellulesFiche.jsx'
import { Montant } from './CellulesListe.jsx'
import { STATUT_DISPLAY } from './devisListConstants.js'
import MenuDevis from './MenuDevis.jsx'
import PanneauxDevis from './PanneauxDevis.jsx'
import { lectureDuClient, phrasePanneaux, quandPrevu } from './contenuPanneau.js'
import { anomalies, dateComplete } from './ouEnEst.js'
import { detailsStatut } from './StatutDevis.jsx'
import { useClavier } from './useDevisOuvert.js'
import { venteEnEtapes } from './venteEnEtapes.js'

const ETATS = { fait: 'fait', encours: 'en cours', attente: 'à venir', refuse: 'arrêté' }

function Piste({ d }) {
  return (
    <ol className="devis-piste" aria-label="Où en est la vente">
      {venteEnEtapes(d).map(({ cle, libelle, etat, detail }) => (
        <li key={cle} className={`devis-piste-etape devis-piste-${etat}`}>
          <span className="devis-piste-rond" aria-hidden="true">
            {etat === 'fait' ? <Check /> : etat === 'refuse' ? <X /> : null}
          </span>
          <span className="devis-piste-nom">{libelle}<span className="sr-only"> : {ETATS[etat]}</span></span>
          {detail && <span className="devis-piste-detail">{detail}</span>}
        </li>
      ))}
    </ol>
  )
}

const CANAUX = {
  appel: ['Appel prévu', Phone], whatsapp: ['WhatsApp prévu', MessageCircle], email: ['E-mail prévu', Mail],
  visite: ['Visite prévue', MapPin],
}

function Suite({ suite }) {
  if (!suite?.date) return null
  const [nom, Icone] = CANAUX[suite.canal] ?? ['Prochain geste prévu', Phone]
  return (
    <Section titre="La suite prévue">
      <p className="devis-suite">
        <Icone className="size-4" aria-hidden="true" />
        <span>{nom} {quandPrevu(suite.date)}</span>
        <span className="devis-suite-source">file du CRM</span>
      </p>
    </Section>
  )
}

function Section({ titre, children }) {
  return <section className="devis-panneau-section"><h3>{titre}</h3>{children}</section>
}

function Lignes({ lignes }) {
  return (
    <dl className="devis-panneau-lignes">
      {lignes.map(([nom, valeur]) => <div key={nom}><dt>{nom}</dt><dd>{valeur}</dd></div>)}
    </dl>
  )
}

// Ce qu'une entrée du menu ouvre (versions, historique, étude…) s'affiche dans le panneau, et vient à l'écran.
function SectionOuverte({ fermer, children }) {
  const cadre = useRef(null)
  useEffect(() => { cadre.current?.scrollIntoView?.({ block: 'nearest' }) }, [])
  return (
    <section ref={cadre} className="devis-panneau-ouverte">
      {fermer && (
        <Button type="button" size="sm" variant="ghost" className="devis-panneau-refermer" onClick={fermer}>
          <X aria-hidden="true" /> Refermer
        </Button>
      )}
      {children}
    </section>
  )
}

function Voisins({ position, peutAller, aller }) {
  return (
    <div className="devis-voisins">
      <Button type="button" size="icon" variant="outline" aria-label="Devis précédent" disabled={!peutAller(-1)}
        onClick={() => aller(-1)}><ChevronLeft aria-hidden="true" /></Button>
      {position && <span aria-live="polite">{position.rang} sur {position.total}</span>}
      <Button type="button" size="icon" variant="outline" aria-label="Devis suivant" disabled={!peutAller(1)}
        onClick={() => aller(1)}><ChevronRight aria-hidden="true" /></Button>
    </div>
  )
}

export default function PanneauDevis({ ouverture, ctx, pleinePage }) {
  const { ouvert: d, position, peutAller, aller, fermer, detailEchec, relireDetail } = ouverture
  useClavier({ aller, fermer })
  const retour = useRef(null)
  // En pleine page la liste disparaît : le focus passe au retour. À côté d'elle, il reste où il était.
  useEffect(() => { if (pleinePage) retour.current?.focus({ preventScroll: true }) }, [pleinePage])
  const effStatut = d.is_expired ? 'expire' : d.statut
  const gestes = menuDevis(d, ctx).tete
  const principale = actionPrincipale(d, ctx)
  const pdf = principale?.cle !== 'pdf' && gestes.find((g) => g.cle === 'pdf')
  const modifier = gestes.find((g) => g.cle === 'modifier')
  const reponse = attendReponse(d) && ctx.canValiderVente
  const lu = lectureDuClient(d)
  const alertes = anomalies(d, ctx)
  const details = detailsStatut(d, ctx.superieurStatus)
  const panneaux = phrasePanneaux(d.composition_panneaux)
  const voisins = (position || peutAller(-1) || peutAller(1)) && <Voisins {...{ position, peutAller, aller }} />
  return (
    <aside className={pleinePage ? 'devis-panneau devis-panneau-pleine' : 'devis-panneau'} aria-label={`Devis ${d.reference}`}>
      <div className="devis-panneau-barre">
        {pleinePage ? (
          <>
            <Button ref={retour} type="button" variant="ghost" aria-label="Revenir à la liste des devis" onClick={fermer}>
              <ChevronLeft aria-hidden="true" /> Devis
            </Button>
            {voisins}
          </>
        ) : (
          <>
            {voisins}
            <span className="devis-panneau-barre-fin">
              <Link to={`/ventes/devis/${d.id}`} className="devis-panneau-lien">Pleine page</Link>
              <Button type="button" size="icon" variant="ghost" aria-label="Fermer le devis" onClick={fermer}><X aria-hidden="true" /></Button>
            </span>
          </>
        )}
      </div>

      <div className="devis-panneau-corps">
        <div className="devis-panneau-tete">
          <div className="min-w-0">
            <h2>{d.client_nom ?? d.reference}</h2>
            <p>{[d.reference, d.ville].filter(Boolean).join(', ')}</p>
          </div>
          <StatusPill status={effStatut} label={STATUT_DISPLAY[effStatut] ?? STATUT_DISPLAY.brouillon} />
        </div>
        {alertes.length > 0 && <ul className="devis-panneau-alertes">{alertes.map((a) => <li key={a}>{a}</li>)}</ul>}
        <PanneauxDevis d={d} ctx={ctx} refus="seul" enveloppe={SectionOuverte} />
        <Piste d={d} />

        {lu.length > 0 && d.statut !== 'brouillon' && <Section titre="Ce que le client a lu"><Lignes lignes={lu} /></Section>}
        <Suite suite={d.suite_prevue} />
        <Section titre="Le devis">
          <Lignes lignes={[
            ['Panneaux', panneaux],
            ['Total TTC', <Montant key="total" d={d} />],
            ['Valable jusqu’au', d.date_expiration && dateComplete(d.date_expiration)],
            ['Remplacé par', d.superseded_by_ref],
          ].filter(([, valeur]) => valeur)} />
          {detailEchec && (
            <p className="devis-panneau-echec" role="status">
              Le détail de ce devis n’a pas pu être lu.
              <Button type="button" size="sm" variant="link" onClick={relireDetail}>Réessayer</Button>
            </p>
          )}
          <BadgesPdf d={d} ctx={ctx} />
          {!pleinePage && (pdf || modifier) && (
            <div className="devis-panneau-gestes">
              {pdf && <Button type="button" variant="outline" disabled={pdf.desactive} onClick={pdf.faire}><Eye aria-hidden="true" /> {pdf.libelle}</Button>}
              {modifier && (
                <Button type="button" variant="outline" disabled={modifier.desactive} title={modifier.raison ?? undefined} onClick={modifier.faire}>
                  <Pencil aria-hidden="true" /> {modifier.libelle}
                </Button>
              )}
            </div>
          )}
        </Section>
        <div className="devis-panneau-liens">
          {details.map((detail, i) => <div key={i}>{detail}</div>)}
          <DocumentsLies d={d} navigate={ctx.navigate} />
          <ChantierGele d={d} />
          <OrigineLead d={d} navigate={ctx.navigate} canSeePublicite={ctx.canSeePublicite} />
        </div>
        <PanneauxDevis d={d} ctx={ctx} refus="sans" enveloppe={SectionOuverte} />
      </div>

      <div className="devis-panneau-pied">
        <BoutonPrincipal d={d} ctx={ctx} variant="default" size="md" icone />
        {reponse && (
          <div className="devis-panneau-reponse">
            <Button type="button" variant="outline" onClick={() => ctx.openAcceptModal(d)}>Il a dit oui</Button>
            <Button type="button" variant="outline" onClick={() => ctx.openRefusModal(d)}>Il a dit non</Button>
          </div>
        )}
        <MenuDevis d={d} ctx={ctx} variante={pleinePage ? 'outline' : 'ghost'} />
      </div>
    </aside>
  )
}
