import { useCallback, useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import ventesApi from '../../api/ventesApi'
import { devisInsere, devisPatched } from './store/ventesSlice'
import { Button, Card, EmptyState, Spinner, StatusPill } from '../../ui'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import { formatDate, formatMAD, formatNumber } from '../../lib/format'
import { libelleStatutDevis } from './devisStatuts'
import EnteteVentes from './EnteteVentes'
import BandeauExemple from '../onboarding/priseEnMain/BandeauExemple'
import DevisList from '../../pages/ventes/DevisList'

/* ÉCRAN DEVIS — `/ventes/devis/:id` (fondateur, 15/12/2026 : « un vrai écran, simple, avec l'existant, aucune
   fonction nouvelle »). Remplace la redirection de ACAL866 (a) / D-ACAL-247 vers la liste.

   UN SEUL appel serveur : le détail du devis (`ventesApi.getDevisById`, le serveur ne rend que les devis de la
   société). Il est posé dans le store des devis, puis :
   - l'en-tête, les lignes et les totaux le LISENT tels que servis (total HT, TVA, TTC : jamais recalculés). Pas de
     « Sous-total » ni de « Remise » en montant : le serveur ne les sert pas, et les dériver des lignes échoue dès que
     le palier d'arrondi du devis joue (presque toujours), en multi-villas et à deux options ;
   - les ACTIONS et l'aperçu du PDF sont ceux de la liste des devis : on monte `DevisList` restreint à CE devis
     (`ficheId`) — mêmes gestes, mêmes gardes de rôle, même aperçu `/proposal` (règle #4 : seul chemin PDF
     d'un devis client). Aucune action n'est réécrite ici, aucune statut n'est changé ici.
   Jamais de prix d'achat ni de marge : aucun de ces champs n'est lu. L'ancien lien `?devis=<id>&apercu=1` de la
   liste reste servi par la liste elle-même. */

function LigneTotal({ libelle, valeur, fort = false, figure }) {
  if (valeur == null || valeur === '') return null
  return (
    <div className={`flex items-baseline justify-between gap-4 ${fort ? 'border-t border-border pt-2 text-base font-semibold text-foreground' : 'text-sm text-muted-foreground'}`}>
      <dt>{libelle}</dt>
      <dd className="tabular-nums" data-figure={figure}>{valeur}</dd>
    </div>
  )
}

const phraseProductions = ({ unique, sans, avec }) => (unique != null
  ? `${formatNumber(unique, { decimals: 0 })} kWh par an`
  : `${formatNumber(sans, { decimals: 0 })} kWh par an sans batterie, ${formatNumber(avec, { decimals: 0 })} avec`)

function LignesDuDevis({ lignes }) {
  if (!lignes.length) {
    return <p className="p-4 text-sm text-muted-foreground">Ce devis ne contient aucune ligne.</p>
  }
  return (
    <div className="overflow-x-auto">
      <table className="data-table calm-list" aria-label="Lignes du devis">
        <thead>
          <tr>
            <th>Désignation</th>
            <th className="ta-right">Qté</th>
            <th className="ta-right">Prix unitaire HT</th>
            <th className="ta-right">Remise</th>
            <th className="ta-right">Total HT</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l, i) => {
            const type = l.type_ligne ?? 'produit'
            if (type !== 'produit') {
              return (
                <tr key={l.id ?? i} data-testid="ligne-devis-texte">
                  <td colSpan={5} className={type === 'section' ? 'font-semibold text-foreground' : 'text-muted-foreground'}>
                    {l.designation}
                  </td>
                </tr>
              )
            }
            const remiseLigne = Number(l.remise)
            return (
              <tr key={l.id ?? i} data-testid="ligne-devis">
                <td data-label="Désignation" className="font-medium text-foreground">
                  {l.designation}
                  {l.optionnelle && <span className="ml-2 text-xs font-normal text-muted-foreground">(optionnelle)</span>}
                </td>
                <td data-label="Qté" className="ta-right tabular-nums">{l.quantite != null ? Number(l.quantite) : '—'}</td>
                <td data-label="Prix unitaire HT" className="ta-right tabular-nums">
                  {l.prix_unitaire != null ? formatMAD(l.prix_unitaire) : '—'}
                </td>
                <td data-label="Remise" className="ta-right tabular-nums text-muted-foreground">
                  {remiseLigne > 0 ? `${remiseLigne} %` : '—'}
                </td>
                <td data-label="Total HT" className="ta-right tabular-nums">
                  {l.total_ht != null ? formatMAD(l.total_ht) : '—'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function FicheContenu({ d }) {
  const statut = d.is_expired ? 'expire' : d.statut
  const tiers = d.client_nom || d.lead_nom || null
  const tiersLabel = d.client_nom ? 'Client' : 'Lead'
  const calepinage = d.calepinage?.id ? d.calepinage : null
  return (
    <>
      <EnteteVentes
        title={d.reference}
        subtitle={tiers ? `${tiersLabel} : ${tiers}` : undefined}
        actions={<StatusPill status={statut} label={libelleStatutDevis(statut)} />}
        headingAs="h1"
        className="mb-4"
      >
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
          <span>Créé le {formatDate(d.date_creation)}</span>
          <span>Valable jusqu’au {d.date_expiration ? formatDate(d.date_expiration) : '—'}</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <Link to="/ventes/devis" className="font-semibold text-primary-text underline">
            Retour à la liste des devis
          </Link>
          {calepinage && (
            <Link to={`/calepinage/${calepinage.id}`} className="font-semibold text-primary-text underline"
              data-testid="lien-calepinage">
              Ouvrir le calepinage{calepinage.titre || calepinage.reference ? ` (${calepinage.titre || calepinage.reference})` : ''}
            </Link>
          )}
        </div>
        {calepinage?.non_reprise && (
          <p className="mt-2 text-sm text-warning-text" data-testid="calepinage-non-reprise">{calepinage.non_reprise}</p>
        )}
        {/* L93F-16 — Résultats envoie ici « pour voir sa production » : celle du PDF, servie telle quelle. */}
        {calepinage?.productions && (
          <p className="mt-2 text-sm text-foreground" data-testid="devis-production">
            Production estimée : {phraseProductions(calepinage.productions)}
          </p>
        )}
        {/* ACAL2148 — l'option « avec » garde le calcul du devis : dit à l'équipe, jamais au client. */}
        {calepinage?.origine_batterie && (
          <p className="mt-2 text-sm text-muted-foreground" data-testid="calepinage-origine-batterie">{calepinage.origine_batterie}</p>
        )}
      </EnteteVentes>

      {/* PEM21 — un devis d'essai se reconnaît à sa référence. */}
      {d.reference?.startsWith('EXEMPLE-') && <BandeauExemple className="mb-4" />}

      <Card className="overflow-hidden">
        <LignesDuDevis lignes={d.lignes ?? []} />
      </Card>

      <Card className="mt-4 p-4">
        <dl className="ml-auto grid max-w-md gap-2" aria-label="Totaux du devis">
          <LigneTotal libelle="Total HT" valeur={d.total_ht != null ? formatMAD(d.total_ht) : null} figure="total_ht" />
          <LigneTotal libelle="TVA" valeur={d.total_tva != null ? formatMAD(d.total_tva) : null} figure="total_tva" />
          <LigneTotal libelle="Total TTC" valeur={d.total_ttc != null ? formatMAD(d.total_ttc) : null} figure="total_ttc" fort />
        </dl>
        {d.nb_options === 2 && (
          <p className="mt-3 text-xs text-muted-foreground">
            Devis à deux options : l’aperçu du PDF montre les deux options.
          </p>
        )}
      </Card>

      {/* Actions + aperçu du PDF : ceux de la liste, restreints à ce devis (mêmes gardes de rôle). */}
      <section className="mt-6" aria-label="Actions sur le devis">
        <DevisList ficheId={d.id} />
      </section>
    </>
  )
}

/* `key={id}` : passer d'une fiche à une autre (bouton « Ouvrir <réf> » d'un refus qui nomme un autre devis) remonte
   l'écran, qui ne montre donc jamais un instant le devis précédent. */
export default function FicheDevisParId() {
  const { id } = useParams()
  return <FicheDevis key={id} id={id} />
}

function FicheDevis({ id }) {
  const devisId = /^\d+$/.test(id ?? '') ? Number(id) : null
  const dispatch = useDispatch()
  const [etat, setEtat] = useState(devisId ? 'lecture' : 'introuvable')
  const [lu, setLu] = useState(null)
  const [essai, setEssai] = useState(0)
  const dansLeStore = useSelector((s) => s.ventes.devis.find((x) => x.id === devisId))
  useDocumentTitle(lu?.reference ? `Devis ${lu.reference}` : 'Devis')

  useEffect(() => {
    if (!devisId) return undefined
    let actif = true
    ventesApi.getDevisById(devisId)
      .then((r) => {
        if (!actif) return
        if (r?.data?.id !== devisId) { setEtat('introuvable'); return }
        // Le détail servi remplace la ligne éventuelle de la liste, ou s'y ajoute : les actions le lisent là.
        dispatch(devisPatched(r.data))
        dispatch(devisInsere(r.data))
        setLu(r.data)
        setEtat('pret')
      })
      .catch((err) => {
        if (!actif) return
        const statut = err?.response?.status
        setEtat(statut === 404 || statut === 403 ? 'introuvable' : 'injoignable')
      })
    return () => { actif = false }
  }, [devisId, essai, dispatch])

  const reessayer = useCallback(() => { setEtat('lecture'); setEssai((n) => n + 1) }, [])

  const lienListe = (
    <Link to="/ventes/devis" className="text-sm font-semibold text-primary-text underline">
      Voir la liste des devis
    </Link>
  )

  if (etat === 'pret' && lu) {
    // Le store porte la version vivante (après une action) ; à défaut, le détail lu.
    return <div className="page"><FicheContenu d={dansLeStore ?? lu} /></div>
  }
  if (etat === 'lecture') {
    return <div className="flex justify-center p-8" role="status" aria-label="Chargement du devis"><Spinner /></div>
  }
  if (etat === 'injoignable') {
    return (
      <EmptyState icon={AlertTriangle} title="Ce devis n’a pas pu être ouvert" tone="error"
        description="Le serveur n’a pas répondu. Vérifiez la connexion puis réessayez."
        action={(
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button type="button" variant="outline" className="min-h-11" onClick={reessayer}>Réessayer</Button>
            {lienListe}
          </div>
        )}
        className="mt-4" />
    )
  }
  return (
    <EmptyState icon={AlertTriangle} title="Ce devis est introuvable"
      description="Le devis de ce lien n’existe plus ou n’est pas accessible depuis votre compte."
      action={lienListe} className="mt-4 border-warning/40" />
  )
}
