import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, MessageSquare, XCircle } from 'lucide-react'
import reportingApi from '../../api/reportingApi'
import { Badge, Button, Spinner } from '../../ui'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '../../ui/Sheet'
import { useIsMobile } from '../../ui/ResponsiveDialog'
import { formatDateTime, formatMAD } from '../../lib/format'
import { EchecChargement } from './commun'
import {
  SOURCE_LABELS, CIBLE_TELEPHONE, aUnMontant, attenteEnMots, jourEnMots, nomDe, titreDe,
} from './mots'

/* L5 H10 / A17 — la fiche d'une demande : volet au bureau, feuille au
   téléphone, boutons toujours visibles. Elle part de la ligne déjà lue et la
   complète par `GET …/<source>/<id>/` ; un serveur sans fiche laisse la ligne.
   Une section que le serveur ne sert pas n'est pas écrite. */

function useFiche(source, id) {
  const [resultat, setResultat] = useState({ fiche: null, etat: 'chargement' })
  const lire = useCallback(() => reportingApi.ficheApprobation(source, id)
    .then((r) => ({ fiche: r.data, etat: 'ok' }))
    .catch((err) => ({ fiche: null, etat: err?.response?.status === 404 ? 'absente' : 'echec' })),
  [source, id])
  useEffect(() => {
    let actif = true
    lire().then((r) => { if (actif) setResultat(r) })
    return () => { actif = false }
  }, [lire])
  return { ...resultat, reload: () => lire().then(setResultat) }
}

function Section({ titre, children }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold text-foreground">{titre}</h3>
      {children}
    </section>
  )
}

function Corps({ d }) {
  const colonnes = [
    ['Demandé par', d.demandeur],
    ['Envoyée le', jourEnMots(d.cree_le)],
    ['Montant', aUnMontant(d) ? formatMAD(d.montant) : ''],
  ].filter(([, valeur]) => valeur)
  const attente = attenteEnMots(d.anciennete_jours)
  return (
    <div className="flex flex-col gap-4 text-sm">
      {nomDe(d.au_nom_de) && <span><Badge tone="info">Au nom de {nomDe(d.au_nom_de)}</Badge></span>}
      {d.en_retard && (
        <span><Badge tone="danger">{['En retard', attente].filter(Boolean).join(' · ')}</Badge></span>
      )}
      <dl className="flex flex-wrap gap-x-6 gap-y-2">
        {colonnes.map(([libelle, valeur]) => (
          <div key={libelle}>
            <dt className="text-muted-foreground">{libelle}</dt>
            <dd className="font-semibold tabular-nums">{valeur}</dd>
          </div>
        ))}
      </dl>
      {d.champs?.length > 0 && (
        <dl className="flex flex-col gap-1">
          {d.champs.map((c) => (
            <div key={c.libelle} className="flex justify-between gap-3 border-b border-border py-1">
              <dt className="text-muted-foreground">{c.libelle}</dt>
              <dd className="text-right">{c.valeur}</dd>
            </div>
          ))}
        </dl>
      )}
      {d.effet && <Section titre="Ne se défait pas"><p>{d.effet}</p></Section>}
      {d.alertes && (
        <Section titre="Alertes">
          {d.alertes.length === 0
            ? <p className="text-muted-foreground">Aucune alerte</p>
            : <ul className="list-disc pl-5">{d.alertes.map((a) => <li key={a}>{a}</li>)}</ul>}
        </Section>
      )}
      {d.message && (
        <Section titre={d.demandeur ? `Message de ${d.demandeur}` : 'Message'}>
          <blockquote className="border-l-2 border-border pl-3">{d.message}</blockquote>
        </Section>
      )}
      {d.pieces?.length > 0 && (
        <Section titre={d.pieces.length > 1 ? `Pièces jointes (${d.pieces.length})` : 'Pièce jointe (1)'}>
          <ul>
            {d.pieces.map((p) => (
              <li key={p.url}>
                <a href={p.url} target="_blank" rel="noreferrer"
                   className="inline-flex min-h-11 items-center text-info hover:underline">
                  Ouvrir {p.nom}
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {d.historique?.length > 0 && (
        <Section titre="Historique">
          <ul className="flex flex-col gap-1">
            {d.historique.map((h) => (
              <li key={`${h.quand}-${h.texte}`} className="flex flex-wrap gap-x-2">
                {h.quand && <span className="text-muted-foreground">{formatDateTime(h.quand)}</span>}
                <span>{h.texte}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {d.lien && <Link to={d.lien} className="text-info hover:underline">Voir l’écran d’origine</Link>}
    </div>
  )
}

export default function Fiche({
  source, id, ligne, enCours, onFermer, onApprouver, onRefuser, onComplement,
}) {
  const mobile = useIsMobile()
  const { fiche, etat, reload } = useFiche(source, id)
  const d = (ligne || fiche) ? { ...ligne, ...fiche } : null
  const decidable = d && !enCours && d.peut_decider !== false
    && d.etat !== 'approuvee' && d.etat !== 'refusee'

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onFermer() }}>
      <SheetContent
        side={mobile ? 'bottom' : 'right'}
        // « Fermer » mesure 24 px : sa zone de toucher passe à 44 px.
        className="gap-3 pb-0 [&>[aria-label=Fermer]]:after:absolute [&>[aria-label=Fermer]]:after:-inset-2.5 [&>[aria-label=Fermer]]:after:content-['']"
        // La ligne vient d'être approuvée : le focus va à « Annuler ».
        onCloseAutoFocus={(e) => {
          const annuler = document.querySelector('[data-annuler]')
          if (annuler) { e.preventDefault(); annuler.focus() }
        }}
      >
        <SheetHeader>
          <SheetDescription>{SOURCE_LABELS[source] || source}</SheetDescription>
          <SheetTitle>{d ? titreDe(d) : 'Demande'}</SheetTitle>
        </SheetHeader>
        <div className="flex-1">
          {d ? <Corps d={d} />
            : etat === 'chargement' ? <Spinner />
              : etat === 'absente' ? <p className="text-sm">Cette demande n’est pas visible pour ce compte.</p>
                : <EchecChargement titre="Chargement de la demande impossible" onReessayer={reload} />}
        </div>
        {d && (
          <div className="sticky bottom-0 -mx-5 flex flex-col gap-2 border-t border-border bg-card px-5 py-3">
            {decidable ? (
              <>
                <div className="flex gap-2">
                  <Button className={`${CIBLE_TELEPHONE} flex-1`} onClick={() => onApprouver(d)}>
                    <CheckCircle2 /> Approuver
                  </Button>
                  <Button variant="outline" className={`${CIBLE_TELEPHONE} flex-1`} onClick={() => onRefuser(d)}>
                    <XCircle /> Refuser
                  </Button>
                </div>
                {d.complement_possible && (
                  <Button variant="secondary" className={CIBLE_TELEPHONE} onClick={() => onComplement(d)}>
                    <MessageSquare /> Demander un complément
                  </Button>
                )}
                <p className="text-xs text-muted-foreground">
                  {!d.irreversible && !d.ma_demande && 'Annulation possible pendant 8 s. '}
                  Le refus demande un motif.
                </p>
              </>
            ) : d.motif_blocage && <p className="text-sm text-muted-foreground">{d.motif_blocage}</p>}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
