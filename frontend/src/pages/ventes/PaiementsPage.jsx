// Encaissements : tous les paiements reçus de la société. On y retrouve un virement
// (montant, date, client, facture), on note un paiement sur sa facture, on corrige.
// La vue, la recherche, les filtres et le tri vivent dans l'adresse.
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Plus, Upload, Wallet } from 'lucide-react'
import ventesApi from '../../api/ventesApi'
import fetchAllPages from '../../utils/fetchAllPages'
import { formatMAD } from '../../lib/format'
import { todayLocalIso } from '../../lib/dateLocale.js'
import {
  Button, Card, EmptyState, FormField, Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
// AUD132 / ASEC64 — les gestes d'argent suivent le droit `encaisser`, comme le serveur.
import { useEstDirecteur, useHasPermission } from '../../hooks/useHasPermission'
import useEstTelephone from '../../hooks/useEstTelephone'
import { frenchError } from '../../lib/frenchError'
import { estRefusFranchissable } from '../../lib/passeOutre'
import { AlerteErreur } from '../../ui/AlertesServeur'
import SqueletteLignesCarte from '../../ui/SqueletteLignesCarte'
import EnteteVentes from '../../features/ventes/EnteteVentes'
import { BoutonFiltres, ENTETE_UNE_LIGNE, OngletsListe, RechercheListe, useEtatAdresse } from './gabaritListe'
import { decimalesDe, lireTri, triSuivant } from './triListe.js'
import ImportReleve from './paiements/ImportReleve'
import NoterPaiement from './paiements/NoterPaiement'
import TablePaiements from './paiements/TablePaiements'
import { AnnulerSaisiePaiement, ReaffecterPaiement, RejeterPaiement } from './paiements/CorrectionsPaiement'
import {
  chercherPaiements, compterPaiements, estCompte, lireVuePaiements, paiementsVisibles, totalRecu,
  TRI_PAR_DEFAUT, TRIS_PAIEMENT, VUES_PAIEMENTS,
} from './paiements/vuePaiements.js'

// `all` est la sentinelle du FILTRE, jamais un mode enregistré.
// source-choix: facturation.Paiement.mode +all
const MODES = [
  { value: 'all', label: 'Tous les modes' },
  { value: 'especes', label: 'Espèces' },
  { value: 'virement', label: 'Virement' },
  { value: 'cheque', label: 'Chèque' },
  { value: 'carte', label: 'Carte bancaire' },
  { value: 'prelevement', label: 'Prélèvement' },
  { value: 'autre', label: 'Autre' },
]
const CORRECTIONS = { rejeter: RejeterPaiement, reaffecter: ReaffecterPaiement, annuler: AnnulerSaisiePaiement }

/** Toutes les pages de la liste ; une relecture ratée garde les lignes déjà lues. */
function usePaiements() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const relire = () => fetchAllPages((page) => ventesApi.getPaiements({ ordering: '-date_paiement', page, page_size: 200 }).then((r) => r.data))
    .then((liste) => { setRows(liste); setError(null) })
    .catch(() => setError('Impossible de charger les encaissements. Réessayez.'))
    .finally(() => setLoading(false))
  useEffect(() => {
    relire()
  }, [])
  return { rows, loading, error, relire }
}

/** La liste telle que l'adresse la demande : lignes, comptes, tri et réglages. */
function useVuePaiements(rows) {
  const [params, changer] = useEtatAdresse()
  const lire = (cle) => params.get(cle) ?? ''
  const filtres = { q: lire('q'), mode: lire('mode'), du: lire('du'), au: lire('au'), client: lire('client') }
  const [q, setQ] = useState(filtres.q)
  const vue = lireVuePaiements(lire('vue'))
  const tri = lireTri(lire('tri'), TRIS_PAIEMENT) ?? TRI_PAR_DEFAUT
  const trouves = chercherPaiements(rows, { ...filtres, q })
  return {
    ...filtres, q, vue, tri, changer,
    comptes: compterPaiements(trouves),
    visibles: paiementsVisibles(trouves, vue, tri),
    chercher: (texte) => { setQ(texte); changer({ q: texte }) },
    changerVue: (v) => changer({ vue: v === 'tous' ? '' : v }),
    trierPar: (cle) => changer({ tri: triSuivant(tri, cle, { date: 'desc', montant: 'desc' }) }),
    filtresActifs: [filtres.mode, filtres.du, filtres.au].filter(Boolean).length,
  }
}

function Resume({ visibles, vue, decimals }) {
  if (vue === 'rejetes') {
    return <span data-testid="paiements-total">{visibles.length} rejeté{visibles.length > 1 ? 's' : ''}, non compté{visibles.length > 1 ? 's' : ''}</span>
  }
  const n = visibles.filter(estCompte).length
  const s = n > 1 ? 's' : ''
  return (
    <span data-testid="paiements-total">
      {n} paiement{s} reçu{s}, <strong className="font-semibold tabular-nums text-foreground">{formatMAD(totalRecu(visibles), { decimals })}</strong> au total
    </span>
  )
}

function FiltresPaiements({ liste, telephone }) {
  const date = (cle, libelle) => (
    <FormField label={libelle} htmlFor={`paiements-${cle}`}>
      <Input id={`paiements-${cle}`} type="date" value={liste[cle]} onChange={(e) => liste.changer({ [cle]: e.target.value })} />
    </FormField>
  )
  const choix = (id, libelle, options, valeur, onChange) => (
    <FormField label={libelle} htmlFor={id}>
      <Select value={valeur} onValueChange={onChange}>
        <SelectTrigger id={id}><SelectValue /></SelectTrigger>
        <SelectContent>{options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
      </Select>
    </FormField>
  )
  const vueEnPlus = telephone && liste.vue !== 'tous' ? 1 : 0
  return (
    <BoutonFiltres actifs={liste.filtresActifs + vueEnPlus}
      onEffacer={() => liste.changer({ mode: '', du: '', au: '', ...(telephone ? { vue: '' } : {}) })}>
      {/* Au téléphone les onglets cèdent la place aux lignes : leur choix vit ici. */}
      {telephone && choix('paiements-vue', 'Paiements', VUES_PAIEMENTS.map((v) => ({ value: v.cle, label: `${v.libelle} (${liste.comptes[v.cle]})` })), liste.vue, liste.changerVue)}
      {choix('paiements-mode', 'Mode', MODES, liste.mode || 'all', (m) => liste.changer({ mode: m === 'all' ? '' : m }))}
      {date('du', 'Reçu à partir du')}
      {date('au', 'Reçu jusqu’au')}
    </BoutonFiltres>
  )
}

function ListeVide({ rows, liste, onNoter }) {
  const aucun = rows.length === 0
  return (
    <Card>
      <EmptyState icon={Wallet} className="border-0 py-6" title="Aucun encaissement"
        description={aucun ? 'Aucun paiement n’a encore été enregistré.' : 'Aucun encaissement ne correspond à ces filtres.'}
        action={!aucun && liste.q && onNoter
          ? <Button variant="outline" onClick={() => onNoter(liste.q)}>Chercher « {liste.q} » dans les factures à encaisser</Button>
          : undefined} />
    </Card>
  )
}

export default function PaiementsPage() {
  const { rows, loading, error, relire } = usePaiements()
  const liste = useVuePaiements(rows)
  const location = useLocation()
  const navigate = useNavigate()
  const telephone = useEstTelephone()
  const peutEncaisser = useHasPermission('encaisser')
  const estDirecteur = useEstDirecteur()
  // Ce qui est ouvert par-dessus la liste : une correction, ou « Noter un paiement ».
  const [correction, setCorrection] = useState(null)
  const [aNoter, setANoter] = useState(null)
  const [suppression, setSuppression] = useState(null)
  const [suppErreur, setSuppErreur] = useState('')

  /* Passe-outre du directeur (règle fondateur du 03/12/2026) — « Supprimer », offert au
     SEUL Directeur. Le serveur répond par le refus marqué et le dialogue COMMUN (axios)
     relit ce qui change avant « Passer outre » ; un refus non franchissable est dit ici. */
  const supprimer = async (p) => {
    setSuppression(p.id); setSuppErreur('')
    try {
      await ventesApi.deletePaiement(p.id)
      await relire()
    } catch (err) {
      if (!estRefusFranchissable(err)) setSuppErreur(frenchError(err, 'Suppression du paiement impossible. Réessayez.'))
    } finally { setSuppression(null) }
  }

  const aller = (pathname, options) => navigate({ pathname, search: location.search }, options)
  const decimals = decimalesDe(rows.map((p) => p.montant))
  const clientNom = liste.client && (rows.find((p) => String(p.client) === liste.client)?.client_nom || 'un client')
  const Correction = correction && CORRECTIONS[correction.geste]
  const ctx = {
    telephone, peutEncaisser, estDirecteur, suppression, supprimer, decimals, aujourdhui: todayLocalIso(),
    corriger: (geste, paiement) => setCorrection({ geste, paiement }),
    filtrerClient: (id) => liste.changer({ client: id }),
  }

  return (
    <div className="ui-root page">
      <EnteteVentes
        className={ENTETE_UNE_LIGNE}
        title="Encaissements"
        subtitle={rows.length > 0 ? <Resume visibles={liste.visibles} vue={liste.vue} decimals={decimals} /> : undefined}
        actions={peutEncaisser && (
          <>
            <Button variant="outline" aria-label="Importer un relevé bancaire" onClick={() => aller('/ventes/paiements/import-releve')}>
              <Upload /> <span className="max-md:hidden">Importer un relevé</span>
            </Button>
            <Button data-aide="geste-encaisser-paiement" aria-label="Noter un paiement" onClick={() => setANoter({ q: '' })}>
              <Plus /> <span>Noter<span className="max-md:hidden"> un paiement</span></span>
            </Button>
          </>
        )}
      />
      {suppErreur && <div className="mb-3"><AlerteErreur error={suppErreur} /></div>}
      {/* AERR1 — une relecture ratée garde les lignes : « Liste pas à jour » + Réessayer. */}
      {error && (
        <div role="status" data-testid="paiements-pas-a-jour" className="mb-3 flex flex-wrap items-center gap-2 rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {rows.length > 0 ? 'Liste pas à jour : la dernière relecture a échoué.' : error}
          <Button type="button" size="sm" variant="outline" onClick={relire}>Réessayer</Button>
        </div>
      )}
      {!telephone && <OngletsListe vues={VUES_PAIEMENTS} valeur={liste.vue} onChange={liste.changerVue} comptes={liste.comptes} libelle="Encaissements par état" />}
      <div className="my-3 flex flex-wrap items-center gap-2">
        <RechercheListe valeur={liste.q} onChange={liste.chercher} invite="Client, facture ou montant" className="min-w-0 flex-1 sm:max-w-72" />
        <FiltresPaiements liste={liste} telephone={telephone} />
        {/* VX231(b) — filtre client posé par un clic sur un nom. */}
        {clientNom && (
          <Button variant="outline" onClick={() => liste.changer({ client: '' })} aria-label={`Filtré sur ${clientNom}, effacer le filtre client`}>
            Filtré sur {clientNom} ×
          </Button>
        )}
      </div>
      {loading && rows.length === 0 ? <SqueletteLignesCarte />
        : liste.visibles.length > 0 ? <TablePaiements paiements={liste.visibles} tri={liste.tri} onTri={liste.trierPar} ctx={ctx} />
          : !(error && rows.length === 0) && <ListeVide rows={rows} liste={liste} onNoter={peutEncaisser ? (q) => setANoter({ q }) : null} />}

      <ImportReleve ouvert={peutEncaisser && location.pathname.endsWith('/import-releve')} relire={relire}
        onFermer={() => aller('/ventes/paiements', { replace: true })} />
      {aNoter && <NoterPaiement recherche={aNoter.q} relire={relire} onFermer={() => setANoter(null)} />}
      {Correction && <Correction paiement={correction.paiement} relire={relire} onFermer={() => setCorrection(null)} />}
    </div>
  )
}
