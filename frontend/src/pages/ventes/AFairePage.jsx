import { createElement, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Check, CloudOff, Receipt } from 'lucide-react'
import { Button, Skeleton } from '../../ui'
import { formatMAD } from '../../lib/format'
import { todayLocalIso } from '../../lib/dateLocale.js'
import { estResponsable } from '../../hooks/useHasPermission'
import useDroitMetier from '../../features/sav/useDroitMetier'
import FacturerVenteDialog from '../../features/ventes/vente/FacturerVenteDialog'
import LigneAFaire, { BoutonRelance, CIBLE } from '../../features/ventes/aFaire/LigneAFaire'
import RefusRapideDialog from '../../features/ventes/aFaire/RefusRapideDialog'
import useAFaire from '../../features/ventes/aFaire/useAFaire'
import useRelances from '../../features/ventes/aFaire/useRelances'
import {
  ROUTE_A_FAIRE, dateCourte, dateEnTete, etatDevisEnvoye, pluriel, revisionEnCours, suiviDevis, suiviFacture,
} from '../../features/ventes/aFaire/textesAFaire'
import PaiementDialog from './PaiementDialog'

/* Ventes L5 (V-F-01, D-VENTES-1) — la page « À faire » : l'argent à recevoir, ce qui
   reste à facturer (chantiers terminés compris), les devis que personne ne suit. Un appel (`ventes/a-faire/`), et
   chaque ligne se règle en deux clics sans quitter la page. La relance des clients reste
   dans la file du CRM : un devis qui y a une étape n'apparaît jamais ici. */

const GROUPES = ['factures_en_retard', 'devis_a_facturer', 'chantiers_a_facturer', 'devis_sans_suite']
const entier = (v) => formatMAD(v, { decimals: 0 })

function EnTete({ texte }) {
  return (
    <header className="mb-3">
      <h1 className="m-0 font-display text-[22px] font-bold leading-7">À faire</h1>
      <p className="m-0 text-sm text-muted-foreground">{texte}</p>
    </header>
  )
}

/* `seul` : « Voir la liste » a ouvert ce groupe en entier, le lien ramène à la page. */
function Groupe({ titre, resume, groupe, seul, children }) {
  if (!groupe.count) return null
  const caches = groupe.count - groupe.lignes.length
  return (
    <section className="mb-3" aria-label={titre}>
      {/* Au téléphone, le montant du groupe passe sous le titre ; « La liste » reste à droite. */}
      <div className="grid min-h-12 grid-cols-[auto_auto_1fr] items-center gap-x-2 md:flex md:min-h-10">
        <h2 className="m-0 font-sans text-sm font-medium">{titre}</h2>
        <span className="rounded-full bg-muted px-2 text-[13px] font-medium leading-5 text-muted-foreground">
          {groupe.count}
        </span>
        <span className="col-span-2 row-start-2 pb-1 text-[13px] text-muted-foreground md:pb-0">{resume}</span>
        <Link to={seul ? ROUTE_A_FAIRE : groupe.lien}
          className="focus-ring row-span-2 ml-auto inline-flex h-12 items-center rounded-md px-2 text-sm font-medium text-info md:h-10">
          {seul ? 'Tout afficher' : (
            <><span className="hidden md:inline">Voir la liste</span><span className="md:hidden">La liste</span></>
          )}
        </Link>
      </div>
      <ul className="m-0 list-none rounded-xl border border-border bg-card p-0">{children}</ul>
      {caches > 0 && (
        <p className="m-0 px-4 py-2 text-[13px] text-muted-foreground">
          {`Les ${groupe.lignes.length} premiers sont montrés ici. ${pluriel(caches, 'autre')} dans la liste.`}
        </p>
      )}
    </section>
  )
}

function Chargement() {
  return (
    <div aria-busy="true" data-testid="a-faire-chargement">
      {[3, 2].map((n) => (
        <div key={n} className="mb-3">
          <div className="flex min-h-12 items-center md:min-h-10"><Skeleton className="h-3 w-44" /></div>
          <div className="rounded-xl border border-border bg-card">
            {Array.from({ length: n }, (_, i) => (
              <div key={i} className="flex h-[132px] items-center gap-6 border-b border-border px-4 last:border-b-0 xl:h-[60px]">
                <Skeleton className="h-3 w-40" />
                <Skeleton className="hidden h-3 w-60 xl:block" />
                <Skeleton className="ml-auto h-3 w-24" />
                <Skeleton className="hidden h-8 w-28 xl:block" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function PleinePage({ icone, titre, lignes, principal, role }) {
  const navigate = useNavigate()
  return (
    <div role={role} className="flex flex-col items-center gap-3 px-4 pt-16 text-center md:pt-40">
      <span className="grid size-16 place-items-center rounded-full bg-muted text-muted-foreground">
        {createElement(icone, { className: 'size-7', 'aria-hidden': true })}
      </span>
      <h2 className="m-0 font-display text-[22px] font-bold leading-7">{titre}</h2>
      <p className="m-0 max-w-[440px] text-sm text-muted-foreground">
        {lignes.map((l) => <span key={l} className="block">{l}</span>)}
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Button className={CIBLE} onClick={principal.faire ?? (() => navigate(principal.vers))}>{principal.texte}</Button>
        <Button className={CIBLE} variant="outline" onClick={() => navigate('/ventes/devis')}>Voir les devis</Button>
      </div>
    </div>
  )
}

const jourPrepare = (groupe) => groupe.lignes.find((l) => l.message_prepare_le)?.id

/** Le seul montant d'un brouillon ne dit pas qu'il n'est pas parti : la phrase le dit. */
const enBrouillon = (l) => (l.brouillon ? `Facture de ${entier(l.brouillon)} en brouillon, pas encore émise` : null)

function Groupes({ donnees, recharger, seul }) {
  const peutRelancer = useSelector((s) => estResponsable(s.auth.role, s.auth.role_nom, s.auth.permissions || []))
  const peutEncaisser = useDroitMetier('encaisser')
  const peutRefuser = useDroitMetier('ventes_valider')
  const relances = useRelances(recharger)
  const navigate = useNavigate()
  const [aPayer, setAPayer] = useState(null)
  const [aFacturer, setAFacturer] = useState(null)
  const [aRefuser, setARefuser] = useState(null)
  const jour = donnees.date
  const [factures, acceptes, chantiers, oublies] = GROUPES.map(
    (cle) => (seul && seul !== cle ? { count: 0, lignes: [] } : donnees[cle]))

  // Un seul bouton doré : la première confirmation qui attend.
  const factureEnOr = jourPrepare(factures)
  const devisEnOr = factureEnOr === undefined ? jourPrepare(oublies) : undefined
  const refaire = (genre, l) => (peutRelancer && l.message_prepare_le && !l.relance_bloquee
    ? [{ texte: 'Rouvrir le message', faire: () => relances.relancer(genre, l) }] : [])

  return (
    <>
      <Groupe titre="Factures en retard" groupe={factures} seul={seul} resume={`${entier(factures.total)} à recevoir`}>
        {factures.lignes.map((f) => (
          <LigneAFaire key={f.id} ligne={f} montant={f.montant_du} suivi={suiviFacture(f, jour)}
            pastille={{ ton: 'danger', texte: `En retard de ${pluriel(f.jours_retard, 'jour')}` }}
            sousMontant={Number(f.montant_paye) > 0
              ? `déjà payé ${formatMAD(f.montant_paye, { decimals: 0, withSymbol: false })}` : null}
            ouvrir={{ texte: 'Ouvrir la facture', vers: `/ventes/factures?facture=${f.id}` }}
            precision={f.retenue_garantie ? `Hors ${entier(f.retenue_garantie)} de retenue de garantie` : null}
            extras={refaire('facture', f)}
            actions={(
              <>
                {peutRelancer && (
                  <BoutonRelance ligne={f} genre="facture" relances={relances} enOr={f.id === factureEnOr} />
                )}
                {peutEncaisser && (
                  <Button className={CIBLE} variant="ghost" onClick={() => setAPayer(f)}>Déjà payée</Button>
                )}
              </>
            )} />
        ))}
      </Groupe>

      <Groupe titre="Devis acceptés à facturer" groupe={acceptes} seul={seul} resume={`${entier(acceptes.total)} à facturer`}>
        {acceptes.lignes.map((d) => (
          <LigneAFaire key={d.id} ligne={d} montant={d.reste_a_facturer}
            pastille={{ ton: 'success',
              texte: d.date_acceptation ? `Accepté le ${dateCourte(d.date_acceptation, jour)}` : 'Accepté' }}
            suivi={d.signee_par_client ? 'Signé par le client' : "Accord saisi par l'équipe"}
            precision={enBrouillon(d)}
            ouvrir={{ texte: 'Ouvrir le devis', vers: `/ventes/devis?devis=${d.id}` }}
            actions={peutRelancer && (
              <Button className={CIBLE} variant="outline" onClick={() => setAFacturer(d)}>
                <Receipt aria-hidden="true" />Facturer
              </Button>
            )} />
        ))}
      </Groupe>

      <Groupe titre="Chantiers à facturer" groupe={chantiers} seul={seul} resume={`${entier(chantiers.total)} à facturer`}>
        {chantiers.lignes.map((c) => (
          <LigneAFaire key={c.id} ligne={c} montant={c.reste_a_facturer}
            pastille={{ ton: 'success',
              texte: c.termine_le ? `${c.statut_libelle} le ${dateCourte(c.termine_le, jour)}` : c.statut_libelle }}
            suivi={`Pas encore facturé : ${c.tranches.join(', ')}`}
            precision={c.revision ? revisionEnCours(c.revision) : enBrouillon(c)}
            ouvrir={{ texte: 'Ouvrir le chantier', vers: `/chantiers?id=${c.id}` }}
            extras={c.revision ? [] : [{ texte: 'Ouvrir le devis', faire: () => navigate(`/ventes/devis?devis=${c.devis_id}`) }]}
            actions={c.revision ? (
              <Button className={CIBLE} variant="outline" onClick={() => navigate(`/ventes/devis?devis=${c.revision.id}`)}>
                Ouvrir la révision
              </Button>
            ) : peutRelancer && (
              <Button className={CIBLE} variant="outline"
                onClick={() => setAFacturer({ id: c.devis_id, reference: c.devis_reference, client_nom: c.client_nom })}>
                <Receipt aria-hidden="true" />Facturer
              </Button>
            )} />
        ))}
      </Groupe>

      <Groupe titre="Devis sans suite prévue" groupe={oublies} seul={seul} 
        resume={`${entier(oublies.total)}, rien dans la file du CRM`}>
        {oublies.lignes.map((d) => (
          <LigneAFaire key={d.id} ligne={d} montant={d.total_ttc}
            pastille={etatDevisEnvoye(d, jour)} suivi={suiviDevis(d, jour)}
            ouvrir={{ texte: 'Ouvrir le devis', vers: `/ventes/devis?devis=${d.id}` }}
            extras={refaire('devis', d)}
            actions={(
              <>
                {peutRelancer && (
                  <BoutonRelance ligne={d} genre="devis" relances={relances} enOr={d.id === devisEnOr} />
                )}
                {peutRefuser && (
                  <Button className={CIBLE} variant="ghost" onClick={() => setARefuser(d)}>Il a dit non</Button>
                )}
              </>
            )} />
        ))}
      </Groupe>

      <PaiementDialog facture={aPayer} onOpenChange={(o) => { if (!o) setAPayer(null) }} onSaved={recharger} />
      <FacturerVenteDialog devis={aFacturer} onOpenChange={(o) => { if (!o) setAFacturer(null) }} onDone={recharger} />
      <RefusRapideDialog devis={aRefuser} onFerme={() => setARefuser(null)} onRefuse={recharger} />
    </>
  )
}

export default function AFairePage() {
  const [params] = useSearchParams()
  const seul = GROUPES.find((g) => g === params.get('groupe')) ?? null
  const { donnees, erreur, recharger } = useAFaire({ frais: true, groupe: seul })

  if (erreur) {
    return (
      <div className="page">
        <EnTete texte={dateEnTete(todayLocalIso())} />
        <PleinePage icone={CloudOff} role="alert" titre="La page n'a pas pu s'ouvrir"
          lignes={["Nous ne savons pas s'il y a des choses à régler.",
            "Rien n'est perdu. Vérifiez la connexion, puis réessayez."]}
          principal={{ texte: 'Réessayer', faire: recharger }} />
      </div>
    )
  }
  if (!donnees) return <div className="page"><EnTete texte="Chargement…" /><Chargement /></div>
  if (!donnees.total) {
    return (
      <div className="page">
        <EnTete texte={dateEnTete(donnees.date)} />
        <PleinePage icone={Check} titre="Tout est réglé"
          lignes={['Aucune facture en retard, rien à facturer, aucun devis oublié.',
            'Les clients à rappeler sont dans la file du CRM.']}
          principal={{ texte: 'Ouvrir la file du CRM', vers: '/crm/relances' }} />
      </div>
    )
  }
  if (seul && !donnees[seul].count) {
    return (
      <div className="page">
        <EnTete texte={dateEnTete(donnees.date)} />
        <PleinePage icone={Check} titre="Plus rien dans cette liste"
          lignes={[`Il reste ${pluriel(donnees.total, 'chose')} à régler ailleurs dans les ventes.`]}
          principal={{ texte: 'Tout afficher', vers: ROUTE_A_FAIRE }} />
      </div>
    )
  }
  return (
    <div className="page">
      <EnTete texte={`${dateEnTete(donnees.date)}, ${pluriel(donnees.total, 'chose')} à régler`} />
      <Groupes donnees={donnees} recharger={recharger} seul={seul} />
    </div>
  )
}
