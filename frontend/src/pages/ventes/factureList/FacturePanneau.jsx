// La facture ouverte à côté de la liste (D-VENTES-7) ; pleine page au téléphone ou sur
// demande. Les montants sont ceux de la LIGNE de la liste (même objet servi) ; ceux de
// la vente viennent de `situation_vente`, le bloc que le PDF imprime.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, FileWarning, X } from 'lucide-react'
import { Button, Input, StatusPill, Spinner } from '../../../ui'
import { formatMAD } from '../../../lib/format'
import { frenchError } from '../../../lib/frenchError'
import ventesApi from '../../../api/ventesApi'
import { useActionsVente } from '../../../features/ventes/vente/useActionsVente'
import HistoriqueActivitesListe from '../HistoriqueActivitesListe'
import { dateCourte, enCentimes } from '../triListe.js'
import { lignesDecompte, precisionStatut, resteAPayer, retenueAPart, statutAffiche, typeFacture } from './vueFactures.js'
import MenuFacture, { ActionDuMoment, BoutonPdfFacture, ouvreFormulaire } from './MenuFacture'
import useFicheFacture, { derniereRelance } from './useFicheFacture.js'

const TELEDECLARATION = { non_soumise: 'non soumise', soumise: 'soumise', validee: 'validée' }

function Section({ titre, children }) {
  return (
    <section className="grid gap-1 border-t border-border py-4">
      <h3 className="mb-1 text-sm font-semibold">{titre}</h3>
      {children}
    </section>
  )
}

function Montant({ libelle, children, fort = false }) {
  return (
    <div className="flex items-baseline gap-3 py-1 text-sm">
      <span className="text-muted-foreground">{libelle}</span>
      <span className={`ml-auto text-right tabular-nums ${fort ? 'font-semibold' : ''}`}>{children}</span>
    </div>
  )
}

function Echeance({ f, ctx }) {
  const modifiable = ctx.peutEncaisser && ['emise', 'en_retard'].includes(f.statut)
  if (ctx.echeanceEditId === f.id) {
    return (
      <div className="flex flex-wrap items-center gap-2 py-1">
        <Input type="date" className="w-40" aria-label="Nouvelle échéance" value={ctx.echeanceValue}
          onChange={(e) => ctx.setEcheanceValue(e.target.value)} />
        <Button loading={ctx.echeanceSaving} variant="outline" onClick={() => ctx.saveEcheance(f)}>Enregistrer</Button>
        <Button variant="ghost" onClick={() => ctx.setEcheanceEditId(null)}>Annuler</Button>
      </div>
    )
  }
  const texte = f.date_echeance ? dateCourte(f.date_echeance, ctx.today) : 'Aucune'
  return (
    <Montant libelle="Échéance">
      {modifiable ? (
        <button type="button" className="a-imprimer min-h-10 rounded underline underline-offset-4 focus-ring max-md:min-h-11 max-md:min-w-11"
          aria-label={`Modifier l’échéance de la facture ${f.reference}`} onClick={() => ctx.startEditEcheance(f)}>
          {texte}
        </button>
      ) : texte}
    </Montant>
  )
}

function CetteFacture({ f, ctx, mad }) {
  const actions = useActionsVente({ onSucces: ctx.relire })
  const paiements = Array.isArray(f.paiements) ? f.paiements : []
  return (
    <Section titre="Cette facture">
      <Montant libelle="Montant de la facture">{mad(f.total_ttc)}</Montant>
      {paiements.map((p) => {
        const compte = !['rejete', 'annule_saisie'].includes(p.statut)
        return (
          <Montant key={p.id} libelle={`${p.mode_display || 'Paiement'} du ${dateCourte(p.date_paiement, ctx.today) || '—'}${compte ? '' : p.statut === 'rejete' ? ', rejeté' : ', saisie annulée'}`}>
            {compte ? `− ${mad(p.montant)}` : <s className="text-muted-foreground">{mad(p.montant)}</s>}
            {p.statut === 'encaisse' && (
              <Button size="sm" variant="ghost" className="ml-2" data-testid="recu-paiement" data-paiement-id={p.id}
                loading={actions.occupe === `recu:${p.id}`}
                aria-label={`Reçu du paiement du ${dateCourte(p.date_paiement, ctx.today)}, ${mad(p.montant)}`}
                onClick={() => actions.recu(f, p)}>
                Reçu
              </Button>
            )}
          </Montant>
        )
      })}
      {lignesDecompte(f).map(({ libelle, montant, sens }) => (
        <Montant key={libelle} libelle={libelle}>{`${sens < 0 ? '−' : '+'} ${mad(montant)}`}</Montant>
      ))}
      <Montant libelle="Reste sur cette facture" fort>{f.statut === 'brouillon' ? 'rien avant l’émission' : mad(resteAPayer(f))}</Montant>
      <Echeance f={f} ctx={ctx} />
      <div className="flex flex-wrap gap-2 pt-1">
        {retenueAPart(f) > 0 && ctx.peutEncaisser && (
          <Button variant="outline" onClick={() => ctx.ouvrirRetenue(f)}>Libérer la retenue de garantie</Button>
        )}
        {ouvreFormulaire(ctx, f) && (
          <Button variant="outline" onClick={() => ctx.openEdit(f)}>Conditions, note et pièces jointes</Button>
        )}
      </div>
      {actions.erreur && <p role="alert" data-testid="facture-erreur" className="text-sm text-destructive">{actions.erreur.message}</p>}
    </Section>
  )
}

function DerniereRelance({ f, ctx, fiche, relireFiche }) {
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const relance = derniereRelance(fiche.relances, fiche.historique)
  const confirmer = async () => {
    setEnvoi(true); setErreur('')
    try {
      await ventesApi.relancerFacture(f.id, { note: 'Message WhatsApp envoyé au client' })
      relireFiche()
    } catch (err) {
      setErreur(frenchError(err, 'La relance n’a pas pu être notée.'))
    } finally { setEnvoi(false) }
  }
  return (
    <Section titre="La dernière relance">
      {!relance && <p className="text-sm text-muted-foreground">Aucune relance pour l’instant.</p>}
      {relance?.etat === 'envoyee' && (
        <p className="text-sm">Envoyée le {dateCourte(relance.date, ctx.today)}{relance.niveau ? `, ${relance.niveau}` : ''}.</p>
      )}
      {relance?.etat === 'preparee' && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>Message préparé le {dateCourte(relance.date, ctx.today)}. Envoyé ?</span>
          {ctx.canManage && <Button variant="outline" loading={envoi} onClick={confirmer}>Oui, envoyé</Button>}
        </div>
      )}
      {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
    </Section>
  )
}

function EtapeVente({ libelle, detail, faite }) {
  return (
    <li className="grid flex-1 justify-items-center gap-1 text-center text-sm">
      <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full ${faite ? 'bg-success text-success-foreground' : 'border-2 border-muted-foreground bg-card'}`}>
        {faite && <Check className="size-3.5" />}
      </span>
      <span className="font-semibold">{libelle}</span>
      <span className="text-xs tabular-nums text-muted-foreground">{detail}</span>
    </li>
  )
}

function TouteLaVente({ f, vente, mad, aujourdhui }) {
  const court = (v) => mad(v, false)
  return (
    <Section titre="Toute la vente">
      <ol className="my-2 flex items-start gap-2">
        <EtapeVente libelle="Devis" detail={f.devis_accepte_le ? `accepté le ${dateCourte(f.devis_accepte_le, aujourdhui)}` : 'accepté'} faite />
        <EtapeVente libelle="Facturé" detail={court(vente.emis_ttc)} faite={enCentimes(vente.emis_ttc) > 0} />
        <EtapeVente libelle="Payé" detail={court(vente.paye_ttc)} faite={enCentimes(vente.reste_a_payer_ttc) <= 0} />
      </ol>
      <Montant libelle="Total du devis">{mad(vente.prix_convenu_ttc)}</Montant>
      <Montant libelle="Facturé">{mad(vente.emis_ttc)}</Montant>
      <Montant libelle="Payé">{mad(vente.paye_ttc)}</Montant>
      <Montant libelle="Reste à payer" fort>{mad(vente.reste_a_payer_ttc)}</Montant>
      {retenueAPart(f) > 0 && <Montant libelle="dont retenue de garantie, due plus tard">{mad(retenueAPart(f))}</Montant>}
      {f.devis && (
        <Link to={`/ventes/devis?devis=${encodeURIComponent(f.devis)}`}
          className="mt-1 w-fit text-sm text-info underline-offset-4 hover:underline">
          Ouvrir le devis {vente.devis_reference || f.devis_reference}
        </Link>
      )}
    </Section>
  )
}

/** VX52 / R5A-N7 — mentions légales manquantes (article 145), nommées une par une. */
function Mentions({ f }) {
  const manquantes = Array.isArray(f.mentions_manquantes) ? f.mentions_manquantes : []
  if (!manquantes.length) return null
  return (
    <p className="mb-4 flex items-start gap-2 rounded-md bg-warning/15 p-3 text-sm text-warning-text" data-testid="mentions-manquantes-liste">
      <FileWarning className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      Mentions légales manquantes (article 145) : {manquantes.join(', ')}
    </p>
  )
}

function Suite({ f, ctx, mad }) {
  const { fiche, relireFiche } = useFicheFacture(f)
  if (!fiche) return <Section titre="Toute la vente"><span className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner /> Lecture…</span></Section>
  if (fiche.erreur) {
    return (
      <Section titre="Toute la vente">
        <p role="alert" className="text-sm text-destructive">{fiche.erreur}</p>
        <Button variant="outline" className="w-fit" onClick={relireFiche}>Réessayer</Button>
      </Section>
    )
  }
  return (
    <>
      {f.statut !== 'brouillon' && <DerniereRelance f={f} ctx={ctx} fiche={fiche} relireFiche={relireFiche} />}
      {fiche.detail.situation_vente && <TouteLaVente f={f} vente={fiche.detail.situation_vente} mad={mad} aujourdhui={ctx.today} />}
      <details className="border-t border-border py-4">
        <summary className="min-h-10 cursor-pointer text-sm font-semibold focus-ring max-md:py-3">Historique</summary>
        {fiche.historique.length
          ? <HistoriqueActivitesListe activites={fiche.historique} />
          : <p className="text-sm text-muted-foreground">Aucune modification consignée.</p>}
      </details>
      <RelirePourRelance busy={!!ctx.waBusy[f.id]} relire={relireFiche} />
    </>
  )
}

/** Le message préparé laisse sa trace côté serveur : la fiche la relit juste après. */
function RelirePourRelance({ busy, relire }) {
  const avant = useRef(busy)
  useEffect(() => {
    if (avant.current && !busy) relire()
    avant.current = busy
  }, [busy, relire])
  return null
}

function BarreFiche({ rang, total, onRang, pleine, telephone, onPleine, onFermer }) {
  return (
    <div className="flex items-center gap-2 border-b border-border px-4 py-3 md:px-6">
      {(pleine || telephone) && (
        <Button size="icon" variant="ghost" className="max-md:min-w-11" aria-label="Retour à la liste" onClick={onFermer}><ArrowLeft /></Button>
      )}
      {rang >= 0 && (
        <>
          <Button size="icon" variant="outline" className="max-md:min-w-11" aria-label="Facture précédente" disabled={rang === 0} onClick={() => onRang(rang - 1)}><ChevronLeft /></Button>
          <span className="whitespace-nowrap px-1 text-sm text-muted-foreground">{rang + 1} sur {total}</span>
          <Button size="icon" variant="outline" className="max-md:min-w-11" aria-label="Facture suivante" disabled={rang === total - 1} onClick={() => onRang(rang + 1)}><ChevronRight /></Button>
        </>
      )}
      {!telephone && (
        <span className="ml-auto flex items-center gap-1">
          <Button variant="ghost" onClick={onPleine}>{pleine ? 'À côté de la liste' : 'Pleine page'}</Button>
          {!pleine && <Button size="icon" variant="ghost" aria-label="Fermer la facture" onClick={onFermer}><X /></Button>}
        </span>
      )}
    </div>
  )
}

export default function FacturePanneau({ f, ctx, panneauRef, onFermer, ...barre }) {
  const titre = useRef(null)
  // Le lecteur d'écran et le clavier suivent la facture qui vient de s'ouvrir.
  useEffect(() => { titre.current?.focus({ preventScroll: true }) }, [f.id])
  const mad = (v, withSymbol = true) => formatMAD(v, { decimals: ctx.decimals, withSymbol })
  const { cle, libelle } = statutAffiche(f)
  const precision = cle === 'en_retard' ? ` ${precisionStatut(f, ctx.today)}` : ''
  const relancable = cle === 'en_retard' && !f.contestee_le && ctx.peutModifier
  return (
    <aside ref={panneauRef} aria-label={`Facture ${f.reference}`} data-testid="facture-panneau"
      onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented && e.currentTarget.contains(e.target)) onFermer() }}
      className={`flex min-w-0 flex-col border border-border bg-card ${barre.pleine || barre.telephone ? 'rounded-xl' : 'sticky top-4 max-h-[calc(100dvh-6rem)] rounded-xl shadow-ui-md'}`}>
      <BarreFiche {...barre} onFermer={onFermer} />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 md:px-6">
        <div className="flex flex-wrap items-start justify-between gap-2 py-4">
          <div className="min-w-0">
            <h2 ref={titre} tabIndex={-1} className="font-display text-xl font-semibold outline-none">{f.client_nom || 'Client non renseigné'}</h2>
            <p className="text-sm text-muted-foreground">{f.reference}, {typeFacture(f).toLowerCase()}</p>
          </div>
          <StatusPill status={cle} label={`${libelle}${precision}`} className="font-semibold" />
        </div>
        <Mentions f={f} />
        <CetteFacture f={f} ctx={ctx} mad={mad} />
        <Suite key={f.id} f={f} ctx={ctx} mad={mad} />
        {TELEDECLARATION[f.statut_teledeclaration] && !['brouillon', 'annulee'].includes(f.statut) && (
          <p className="border-t border-border py-4 text-xs text-muted-foreground">
            Télédéclaration DGI : {TELEDECLARATION[f.statut_teledeclaration]}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3 md:px-6">
        <ActionDuMoment f={f} ctx={ctx} principal />
        {relancable && (
          <Button variant="outline" loading={!!ctx.waBusy[f.id]} onClick={() => ctx.handleWhatsApp(f, 'relance')}>Relancer</Button>
        )}
        {ctx.peutModifier && f.statut === 'brouillon' && (
          <Button variant="outline" onClick={() => ctx.openEdit(f)}>Éditer</Button>
        )}
        {!barre.telephone && ctx.peutEncaisser && f.encaissable !== false && !['payee', 'annulee', 'brouillon'].includes(f.statut)
          && <BoutonPdfFacture f={f} ctx={ctx} variant="ghost" />}
        <span className="ml-auto"><MenuFacture f={f} ctx={ctx} /></span>
      </div>
    </aside>
  )
}
