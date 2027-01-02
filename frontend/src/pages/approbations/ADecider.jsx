import { useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Inbox, SlidersHorizontal, XCircle } from 'lucide-react'
import reportingApi from '../../api/reportingApi'
import { signalerDecision } from '../../hooks/useApprobationsCount'
import useEstTelephone from '../../hooks/useEstTelephone'
import {
  Button, EmptyState, Input, Select, SelectTrigger, SelectValue, SelectContent,
  SelectItem, Textarea, toast,
} from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { ChargementPage } from '../../ui/ChargementPage'
import Liste from './Liste'
import Fiche from './Fiche'
import Remplacements from './Remplacements'
import ConfirmationApprobation from './ConfirmationApprobation'
import useEnvoiDiffere, { envoisEnCours } from './useEnvoiDiffere'
import { EchecChargement, MotifDialog } from './commun'
import {
  SOURCE_LABELS, SOURCES, CIBLE_TELEPHONE, MOTIF_REFUS, MOTIF_MA_DEMANDE, MOTIF_COMPLEMENT, cleDe, titreDe,
} from './mots'

/* Onglet « À décider » (XKB1/ZCTR7-9, L5) : tout ce que CE compte peut décider,
   toutes sources, filtres source/priorité, tri et recherche, décision à l'unité
   ou en lot. Société et auteur de la décision sont toujours résolus par le
   serveur (jamais postés d'ici). */

// L5 E4 — sans choix de l'utilisateur, la file demande « urgence » : les
// demandes en retard d'abord, puis les plus anciennes.
const TRI_PAR_DEFAUT = 'urgence'

const TRI_OPTIONS = [
  { value: TRI_PAR_DEFAUT, label: 'Par défaut : en retard d’abord, puis le plus ancien' },
  { value: 'anciennete', label: 'Ancienneté (plus vieux d’abord)' },
  { value: 'montant', label: 'Montant (décroissant)' },
]

function fetchApprobations(params) {
  return reportingApi.approbationsEnAttente(params).then((r) => ({
    items: r.data?.items ?? [], total: r.data?.a_decider ?? r.data?.total, slaJours: r.data?.sla_jours,
  }))
}

// Recherche sans accents ni casse.
const plier = (texte) => String(texte ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export default function ADecider({ onCompte, onRetrait }) {
  // WIR176 — les liens de notification approbation atterrissent ici via
  // `/approbations?source=<…>` : le filtre « Source » se pré-règle sur le
  // paramètre d'URL au premier rendu (jamais relu après). Source inconnue :
  // boîte non filtrée.
  const [searchParams] = useSearchParams()
  // L5 A17 — `/approbations/<source>/<id>` ouvre la fiche de cette demande.
  const { source: sourceChemin, id: idChemin } = useParams()
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [source, setSource] = useState(() => {
    const demandee = searchParams.get('source')
    return SOURCES.includes(demandee) ? demandee : ''
  })
  const [priorite, setPriorite] = useState('')
  const [trier, setTrier] = useState(TRI_PAR_DEFAUT)
  const [recherche, setRecherche] = useState('')
  // Au téléphone, les trois réglages repoussaient la première demande hors de
  // l'écran : ils s'ouvrent à la demande, le bouton dit combien sont actifs.
  const telephone = useEstTelephone()
  const [filtresOuverts, setFiltresOuverts] = useState(false)
  const nbFiltres = [source, priorite, trier !== TRI_PAR_DEFAUT].filter(Boolean).length
  const [cochees, setCochees] = useState(() => new Set())
  // Seuil « en retard » de la société, tel que le serveur le donne ; inconnu
  // tant qu'il ne le donne pas (aucun nombre supposé).
  const [slaJours, setSlaJours] = useState(null)
  const [decidingKey, setDecidingKey] = useState(null)
  // AERR59 — relecture rejetée : on garde les lignes à l'écran et on le DIT.
  const [pasAJour, setPasAJour] = useState(false)
  const [dejaCharge, setDejaCharge] = useState(false)

  const params = useMemo(() => {
    const p = { trier }
    if (source) p.source = source
    if (priorite) p.priorite = priorite
    return p
  }, [source, priorite, trier])

  // A9 — la liste reste montée pendant une relecture : on peut donc décider à
  // nouveau avant la réponse. Seule la DERNIÈRE lecture lancée s'applique.
  const derniereLecture = useRef(0)
  // Filtres du moment (une relecture peut partir d'un rappel plus ancien).
  const filtresCourants = useRef(params)

  const appliquer = useCallback((data, filtres) => {
    setItems(data.items)
    setSlaJours(Number.isInteger(data.slaJours) ? data.slaJours : null)
    setPasAJour(false)
    setDejaCharge(true)
    // Le nombre de l'onglet : ce que ce compte peut décider, jamais une liste filtrée.
    if (!filtres.source && !filtres.priorite) onCompte?.(data.total ?? data.items.length)
  }, [onCompte])

  // Recharge manuelle (bouton, après décision) : `loading` bascule à `true`
  // AVANT l'appel réseau (hors effet, aucun souci de setState synchrone).
  const reload = () => {
    setLoading(true)
    signalerDecision() // le menu et la cloche relisent leur nombre
    const lecture = ++derniereLecture.current
    const aJour = () => lecture === derniereLecture.current
    const filtres = filtresCourants.current
    return fetchApprobations(filtres)
      .then((data) => { if (aJour()) appliquer(data, filtres) })
      .catch(() => { if (aJour()) setPasAJour(true) })
      .finally(() => { if (aJour()) setLoading(false) })
  }

  // Chargement initial / à chaque changement de filtre : aucun setState
  // synchrone dans l'effet.
  useEffect(() => {
    let active = true
    filtresCourants.current = params
    const lecture = ++derniereLecture.current
    const aJour = () => active && lecture === derniereLecture.current
    // L5 H8 — un envoi encore en vol est attendu avant de relire la file.
    const enVol = envoisEnCours()
    ;(enVol ? enVol.then(() => fetchApprobations(params)) : fetchApprobations(params))
      .then((data) => { if (aJour()) appliquer(data, params) })
      .catch(() => { if (aJour()) setPasAJour(true) })
      .finally(() => { if (aJour()) setLoading(false) })
    return () => { active = false }
  }, [params, appliquer])

  const decocher = (cle) => setCochees((s) => {
    if (!s.has(cle)) return s
    const n = new Set(s)
    n.delete(cle)
    return n
  })

  // Une demande décidée quitte la liste, la sélection et le nombre de l'onglet.
  const retirer = (cle) => {
    setItems((l) => l.filter((x) => cleDe(x) !== cle)) // AERR59
    decocher(cle)
    onRetrait?.()
  }

  // APAR41 — refus unitaire : dialogue de motif maison (plus de prompt natif).
  const [motifRefus, setMotifRefus] = useState(null) // { item, motif, ...MOTIF_REFUS } | null

  // Raison d'un envoi qui a échoué, écrite sur la ligne restée à décider.
  const [raisons, setRaisons] = useState({})
  const noterRaisons = (ajouts) => setRaisons((r) => ({ ...r, ...ajouts }))
  const [aConfirmer, setAConfirmer] = useState(null) // { items } | null
  const [aRefocaliser, setARefocaliser] = useState(null)
  // Fiche ouverte : par un clic, ou par le chemin tant qu'on ne l'a pas fermée.
  const [choisie, setChoisie] = useState(null) // { source, id } | null
  const [cheminFerme, setCheminFerme] = useState(null)
  const chemin = SOURCES.includes(sourceChemin) && idChemin
    ? { source: sourceChemin, id: /^\d+$/.test(idChemin) ? Number(idChemin) : idChemin }
    : null
  const ouverte = choisie || (chemin && cheminFerme !== cleDe(chemin) ? chemin : null)
  // Après une décision on ne change pas d'adresse : l'écran ne doit pas se
  // remonter pendant qu'une approbation attend.
  const refermer = () => {
    setChoisie(null)
    if (chemin) setCheminFerme(cleDe(chemin))
  }
  useEffect(() => {
    if (aRefocaliser) {
      document.querySelector(`[data-testid="approbation-approve-${aRefocaliser}"]`)?.focus()
    }
  }, [aRefocaliser])

  const { attentes, lancer, annuler } = useEnvoiDiffere({
    onEnvoye: (item) => {
      toast.success('Demande approuvée.')
      retirer(cleDe(item))
      reload()
    },
    onEchec: (item, err) => {
      const raison = err?.response?.data?.detail || 'Action impossible.'
      noterRaisons({ [cleDe(item)]: raison })
      toast.error(raison)
    },
  })

  const approuver = (item) => {
    const cle = cleDe(item)
    setRaisons((r) => ({ ...r, [cle]: undefined }))
    if (item.passe_outre) {
      setMotifRefus({
        item, motif: '', ...MOTIF_MA_DEMANDE,
        aide: [item.effet, MOTIF_MA_DEMANDE.aide].filter(Boolean).join(' '),
      })
      return
    }
    // Approuvée depuis la fiche : la ligne doit être à l'écran pour « Annuler ».
    if (!item.irreversible && !item.ma_demande) {
      refermer()
      if (!visibles.some((x) => cleDe(x) === cle)) setRecherche('')
      setItems((l) => (l.some((x) => cleDe(x) === cle) ? l : [...l, item]))
    }
    if (item.irreversible) setAConfirmer({ items: [item] })
    // Ma propre demande : si le serveur demande un accord, c'est tout de suite, pas 8 s après.
    else if (item.ma_demande) decider(item, 'approuver', '', true)
    else {
      setARefocaliser(null)
      decocher(cle)
      lancer(item)
    }
  }

  const decider = async (item, decision, motif = '', confirmee = false) => {
    const key = cleDe(item)
    if (decision === 'approuver' && !confirmee) { approuver(item); return }
    if (decidingKey) return
    if (decision === 'refuser' && !motif.trim()) {
      setMotifRefus({ item, motif: '', ...MOTIF_REFUS })
      return
    }
    setDecidingKey(key)
    try {
      await (item.passe_outre ? reportingApi.deciderMaDemande : reportingApi.deciderApprobation)(
        item.source, item.id, decision, motif.trim())
      toast.success(decision === 'approuver' ? 'Demande approuvée.' : 'Demande refusée.')
      refermer()
      retirer(key)
      reload()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Action impossible.')
    } finally {
      setDecidingKey(null)
    }
  }

  // VX235(a) — `window.prompt` appliquait UN motif à N demandes HÉTÉROGÈNES
  // (« un motif menteur pour tous ») : le refus en masse ouvre un dialogue
  // listant chaque item avec son PROPRE motif (un motif commun optionnel les
  // pré-remplit tous, chacun reste modifiable ensuite).
  const [refuserMasse, setRefuserMasse] = useState(null) // { items, motifs, motifCommun, submitting } | null

  const deciderEnMasse = async (choisies, decision) => {
    if (decision === 'refuser') {
      setRefuserMasse({
        items: choisies,
        motifs: Object.fromEntries(choisies.map((it) => [cleDe(it), ''])),
        motifCommun: '',
        submitting: false,
      })
      return
    }
    setAConfirmer({ items: choisies })
  }

  const approuverLot = async (choisies) => {
    const payload = choisies.map((it) => ({ source: it.source, id: it.id }))
    try {
      const res = await reportingApi.deciderApprobationsEnMasse(payload, 'approuver', '')
      const resultats = res.data?.resultats ?? []
      const ok = resultats.filter((r) => r.ok).length
      const echecs = resultats.filter((r) => !r.ok)
      if (echecs.length === 0) {
        toast.success(`${ok} demande(s) traitée(s).`)
      } else {
        const details = echecs.map((r) => {
          const ligne = choisies.find(
            (it) => it.source === r.source && String(it.id) === String(r.id))
          return `${ligne?.libelle || `#${r.id}`} : ${r.detail || 'Action impossible.'}`
        })
        toast.error(`${ok} traitée(s), ${echecs.length} échec(s). ${details.join(' · ')}`)
        noterRaisons(Object.fromEntries(
          echecs.map((r) => [cleDe(r), r.detail || 'Action impossible.'])))
        // Rien n'a abouti : rien à relire, la sélection reste telle quelle.
        if (ok === 0) return
      }
      // Les échecs restent cochés, prêts à être relus.
      setCochees(new Set(echecs.map(cleDe)))
      reload()
    } catch {
      toast.error('Action en masse impossible.')
    }
  }

  const [complement, setComplement] = useState(null) // { item, motif, ...MOTIF_COMPLEMENT } | null
  const [envoiComplement, setEnvoiComplement] = useState(false)
  const demanderComplement = async () => {
    const { item, motif } = complement
    if (!motif.trim()) return
    setEnvoiComplement(true)
    try {
      await reportingApi.complementApprobation(item.id, motif.trim())
      toast.success('Complément demandé.')
      setComplement(null)
      refermer()
      reload()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Action impossible.')
    } finally {
      setEnvoiComplement(false)
    }
  }

  const appliquerMotifCommun = () => {
    setRefuserMasse((s) => (s ? {
      ...s,
      motifs: Object.fromEntries(Object.keys(s.motifs).map((k) => [k, s.motifCommun])),
    } : s))
  }

  const confirmRefuserMasse = async () => {
    if (!refuserMasse) return
    const { items: aRefuser, motifs } = refuserMasse
    if (aRefuser.some((it) => !motifs[cleDe(it)]?.trim())) {
      toast.error('Un motif est obligatoire pour chaque demande refusée.')
      return
    }
    setRefuserMasse((s) => (s ? { ...s, submitting: true } : s))
    const resultats = await Promise.all(aRefuser.map((it) => (
      reportingApi.deciderApprobation(it.source, it.id, 'refuser', motifs[cleDe(it)].trim())
        .then(() => ({ ok: true }))
        .catch((err) => ({ ok: false, detail: err?.response?.data?.detail || 'Action impossible.' }))
    )))
    const ok = resultats.filter((r) => r.ok).length
    const ko = resultats.length - ok
    if (ko === 0) {
      toast.success(`${ok} demande(s) refusée(s).`)
    } else {
      toast.error(`${ok} refusée(s), ${ko} échec(s).`)
    }
    setCochees(new Set())
    if (ko === 0) {
      setRefuserMasse(null)
    } else {
      // Le dialogue reste ouvert sur les seuls échecs : motifs conservés,
      // raison affichée sous chaque demande.
      const raisons = Object.fromEntries(
        aRefuser.map((it, i) => [cleDe(it), resultats[i].detail]))
      setRefuserMasse((s) => (s ? {
        ...s,
        items: aRefuser.filter((_, i) => !resultats[i].ok),
        raisons,
        submitting: false,
      } : s))
    }
    reload()
  }

  const cherche = plier(recherche.trim())
  const visibles = cherche
    ? items.filter((r) => plier(
      [titreDe(r), r.demandeur, SOURCE_LABELS[r.source] || r.source, r.montant].join(' '),
    ).includes(cherche))
    : items

  return (
    <div>
      <Remplacements />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        {items.length > 0 && (
          <div className="min-w-0 flex-1 md:min-w-60">
            <Input
              type="search"
              className={CIBLE_TELEPHONE}
              aria-label="Rechercher une demande"
              placeholder="Rechercher une demande…"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
            />
          </div>
        )}
        {telephone && (
          <Button type="button" variant="outline" className={CIBLE_TELEPHONE}
                  aria-expanded={filtresOuverts} onClick={() => setFiltresOuverts((v) => !v)}>
            <SlidersHorizontal />
            {nbFiltres ? `Filtrer (${nbFiltres})` : 'Filtrer'}
          </Button>
        )}
        {(!telephone || filtresOuverts) && (<>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">Source</span>
          <Select value={source || 'all'} onValueChange={(v) => setSource(v === 'all' ? '' : v)}>
            <SelectTrigger className="w-48" aria-label="Filtrer par source"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes les sources</SelectItem>
              {SOURCES.map((s) => <SelectItem key={s} value={s}>{SOURCE_LABELS[s]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">Priorité</span>
          <Select value={priorite || 'all'} onValueChange={(v) => setPriorite(v === 'all' ? '' : v)}>
            <SelectTrigger className="w-40" aria-label="Filtrer par priorité"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes</SelectItem>
              <SelectItem value="urgente">Urgente</SelectItem>
              <SelectItem value="haute">Haute</SelectItem>
              <SelectItem value="normale">Normale</SelectItem>
              <SelectItem value="basse">Basse</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">Tri</span>
          <Select value={trier} onValueChange={setTrier}>
            <SelectTrigger className="w-80 max-w-full" aria-label="Trier"><SelectValue /></SelectTrigger>
            <SelectContent>
              {TRI_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        </>)}
      </div>

      {pasAJour && dejaCharge && !loading && (
        <div className="flex flex-wrap items-center gap-2" role="status" data-testid="approbations-pas-a-jour">
          <span className="text-sm text-muted-foreground">
            Liste pas à jour — le serveur n’a pas répondu. Les demandes affichées
            datent du dernier chargement réussi.
          </span>
          <Button type="button" size="sm" variant="outline" onClick={reload}>Réessayer</Button>
        </div>
      )}

      {slaJours !== null && items.length > 0 && (
        <p className="mb-2 text-sm text-muted-foreground">
          En retard : {slaJours} {slaJours > 1 ? 'jours ouvrés' : 'jour ouvré'} ou plus
        </p>
      )}

      {loading && items.length === 0 ? (
        <ChargementPage />
      ) : pasAJour && !dejaCharge ? (
        <EchecChargement
          titre="Chargement des approbations impossible"
          onReessayer={reload}
          className="my-6"
          data-testid="approbations-echec-chargement"
        />
      ) : items.length === 0 && !pasAJour ? (
        <EmptyState
          icon={Inbox}
          title="Aucune demande en attente"
          description="Rien n'attend votre décision pour le moment."
          className="my-6"
        />
      ) : (
        <section aria-label="Approbations en attente" className="flex flex-col gap-3">
          <Liste
            lignes={visibles}
            groupes={trier === TRI_PAR_DEFAUT}
            cochees={cochees}
            onCocher={setCochees}
            occupee={decidingKey}
            onDecider={decider}
            attentes={attentes}
            onAnnuler={(cle) => { annuler(cle); setARefocaliser(cle) }}
            raisons={raisons}
            actionsLot={(choisies) => (
              <>
                <Button type="button" size="sm" className={CIBLE_TELEPHONE}
                        onClick={() => deciderEnMasse(choisies, 'approuver')}>
                  <CheckCircle2 />
                  {choisies.length > 1 ? `Approuver les ${choisies.length}` : 'Approuver la sélection'}
                </Button>
                <Button type="button" size="sm" variant="outline" className={CIBLE_TELEPHONE}
                        onClick={() => deciderEnMasse(choisies, 'refuser')}>
                  <XCircle />
                  {choisies.length > 1 ? `Refuser les ${choisies.length}` : 'Refuser la sélection'}
                </Button>
              </>
            )}
            onOuvrir={(r) => setChoisie({ source: r.source, id: r.id })}
          />
        </section>
      )}

      {ouverte && (
        <Fiche
          key={cleDe(ouverte)}
          source={ouverte.source}
          id={ouverte.id}
          ligne={items.find((x) => cleDe(x) === cleDe(ouverte))}
          enCours={Boolean(attentes[cleDe(ouverte)])}
          onFermer={() => {
            refermer()
            if (chemin) navigate('/approbations', { replace: true })
          }}
          onApprouver={(d) => decider(d, 'approuver')}
          onRefuser={(d) => decider(d, 'refuser')}
          onComplement={(d) => setComplement({ item: d, motif: '', ...MOTIF_COMPLEMENT })}
        />
      )}

      <MotifDialog
        etat={complement}
        onChange={(v) => setComplement((st) => (st ? { ...st, motif: v } : st))}
        onAnnuler={() => setComplement(null)}
        onConfirmer={demanderComplement}
        submitting={envoiComplement}
      />

      {aConfirmer && (
        <ConfirmationApprobation
          items={aConfirmer.items}
          retour={ouverte ? 'Revenir à la fiche' : undefined}
          onAnnuler={() => setAConfirmer(null)}
          onConfirmer={() => {
            const { items: confirmees } = aConfirmer
            setAConfirmer(null)
            if (confirmees.length > 1) approuverLot(confirmees)
            else decider(confirmees[0], 'approuver', '', true)
          }}
        />
      )}

      <MotifDialog
        etat={motifRefus}
        onChange={(v) => setMotifRefus((st) => (st ? { ...st, motif: v } : st))}
        onAnnuler={() => setMotifRefus(null)}
        onConfirmer={() => {
          const { item, motif } = motifRefus
          setMotifRefus(null)
          decider(item, motifRefus.decision || 'refuser', motif, true)
        }}
        submitting={Boolean(decidingKey)}
      />

      {refuserMasse && (
        <ResponsiveDialog
          open
          onOpenChange={(o) => { if (!o) setRefuserMasse(null) }}
          title={`Refuser ${refuserMasse.items.length} demande(s)`}
          description="Un motif propre à chaque demande — le motif commun ci-dessous ne fait que pré-remplir, chaque ligne reste modifiable."
          footer={(
            <>
              <Button variant="ghost" onClick={() => setRefuserMasse(null)} disabled={refuserMasse.submitting}>
                Annuler
              </Button>
              <Button variant="destructive" onClick={confirmRefuserMasse} disabled={refuserMasse.submitting}>
                {refuserMasse.submitting ? 'Refus…' : 'Confirmer le refus'}
              </Button>
            </>
          )}
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-end gap-2">
              <div className="flex flex-1 flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">Motif commun (optionnel)</span>
                <Textarea
                  value={refuserMasse.motifCommun}
                  onChange={(e) => setRefuserMasse((s) => (s ? { ...s, motifCommun: e.target.value } : s))}
                  rows={2}
                />
              </div>
              <Button type="button" variant="outline" size="sm" onClick={appliquerMotifCommun}>
                Appliquer à tous
              </Button>
            </div>
            <ul className="flex flex-col gap-3">
              {refuserMasse.items.map((it) => {
                const key = cleDe(it)
                return (
                  <li key={key} className="flex flex-col gap-1 border-b border-border pb-2 last:border-0">
                    <span className="text-sm font-medium">{titreDe(it)}</span>
                    <Textarea
                      aria-label={`Motif du refus — ${titreDe(it)}`}
                      value={refuserMasse.motifs[key] || ''}
                      onChange={(e) => setRefuserMasse((s) => (s ? {
                        ...s, motifs: { ...s.motifs, [key]: e.target.value },
                      } : s))}
                      rows={2}
                    />
                    {refuserMasse.raisons?.[key] && (
                      <span role="alert" className="text-xs text-destructive">
                        {refuserMasse.raisons[key]}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        </ResponsiveDialog>
      )}
    </div>
  )
}
