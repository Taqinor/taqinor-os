import { useEffect, useState } from 'react'
import { HardHat } from 'lucide-react'
import portailApi from '../../../api/portailApi'
import {
  Badge, Button, Card, EmptyState, Input, Label, Spinner,
} from '../../../ui'
import EchecChargement from './EchecChargement'
import { SuiteDuGeste } from './SuiteDuGeste'
import { formatDate } from '../../../lib/format'
import SuiviClient from '../../installations/client/SuiviClient'

/* ============================================================================
   PT-11 (D-PP-22) — « Mes chantiers » montre la PAGE DE SUIVI du lien reçu :
   le même composant (`SuiviClient`) et la même réponse du serveur (clé
   `suivi_client` du détail), donc la même étape, la même date et les mêmes
   photos relues. En dessous, ce que le lien ne porte pas : l'essai de la pompe,
   la mise en service d'un chantier pro et les relevés de compteur. AUCUNE
   donnée financière (contrat testé côté serveur). Chargé à la demande.
   ========================================================================== */

const TON_STATUT = {
  signe: 'neutral',
  materiel_commande: 'info',
  planifie: 'info',
  en_cours: 'warning',
  installe: 'info',
  receptionne: 'success',
  cloture: 'neutral',
}

// AGR614 — libellés FR du résultat de l'essai. Pas de traduction arabe
// disponible pour ce bloc : repli français documenté, comme le reste de
// l'onglet « Chantiers » (aucune clé i18n n'existe pour ces écrans).
const LABEL_RESULTAT_ESSAI = {
  en_cours: 'En cours',
  conforme: 'Conforme',
  reserves: 'Conforme avec réserves',
  non_conforme: 'Non conforme',
}

// AGR614 — « Essai de mise en service » : rendu depuis `recette_pompage`
// (liste blanche client servie par le contrat `mes_chantiers_detail.json`).
// Jamais d'instrument, de prix ni de technicien ; rien quand c'est null.
function EssaiMiseEnService({ essai }) {
  if (!essai) return null
  const valeur = (v, unite) => (v == null ? '—' : `${v} ${unite}`)
  return (
    <section className="flex flex-col gap-1 rounded-lg border border-border p-3"
             data-testid="essai-mise-en-service">
      <h3 className="text-sm font-semibold">Essai de mise en service</h3>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        <dt className="text-muted-foreground">Date de l’essai</dt>
        <dd>{essai.date_essai ? formatDate(essai.date_essai) : '—'}</dd>
        <dt className="text-muted-foreground">HMT mesurée</dt>
        <dd>{valeur(essai.hmt_mesuree_m, 'm')}</dd>
        <dt className="text-muted-foreground">Débit mesuré</dt>
        <dd>{valeur(essai.debit_mesure_m3h, 'm³/h')}</dd>
        <dt className="text-muted-foreground">Débit estimé au devis</dt>
        <dd>{valeur(essai.debit_promis_m3h, 'm³/h')}</dd>
        <dt className="text-muted-foreground">Écart</dt>
        <dd>{valeur(essai.ecart_debit_pct, '%')}</dd>
        <dt className="text-muted-foreground">Résultat</dt>
        <dd>{LABEL_RESULTAT_ESSAI[essai.resultat] ?? essai.resultat ?? '—'}</dd>
      </dl>
      {essai.commentaire_ecart && (
        <p className="text-sm text-muted-foreground">{essai.commentaire_ecart}</p>
      )}
    </section>
  )
}

// CIQ649 — « Mise en service » d'un chantier pro : rendu depuis `recette_ci`
// (sous-objet `vue_portail` du contrat `recette_ci.json`, servi dans
// `mes_chantiers_detail.json`). Lecture seule ; jamais l'instrument, le
// technicien ni un prix ; le PR reste « à titre d'information » (aucun
// verdict) ; rien quand c'est null.
function MiseEnServiceCI({ recette }) {
  if (!recette) return null
  const reserves = recette.reserves_ouvertes ?? []
  const date = (d) => (d ? formatDate(d) : '—')
  return (
    <section className="flex flex-col gap-1 rounded-lg border border-border p-3"
             data-testid="mise-en-service-ci">
      <h3 className="text-sm font-semibold">Mise en service</h3>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        <dt className="text-muted-foreground">Date de la recette</dt>
        <dd>{date(recette.date)}</dd>
        <dt className="text-muted-foreground">Résultat</dt>
        <dd>{LABEL_RESULTAT_ESSAI[recette.resultat] ?? recette.resultat ?? '—'}</dd>
        {recette.pr != null && (
          <>
            <dt className="text-muted-foreground">Performance ratio mesuré</dt>
            <dd>
              {recette.pr}{' '}
              <span className="text-muted-foreground">
                {recette.pr_libelle || 'à titre d’information'}
              </span>
            </dd>
          </>
        )}
        <dt className="text-muted-foreground">Réception provisoire</dt>
        <dd>{date(recette.date_reception_provisoire)}</dd>
        <dt className="text-muted-foreground">Réception définitive</dt>
        <dd>{date(recette.date_reception_definitive)}</dd>
      </dl>
      {reserves.length > 0 && (
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Réserves ouvertes</span>
          <ul className="flex flex-col gap-0.5">
            {reserves.map((r) => (
              <li key={`${r.description}-${r.date_echeance}`}>
                {r.description}
                {r.date_echeance && (
                  <span className="text-muted-foreground">
                    {' '}— à lever avant le {formatDate(r.date_echeance)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

// AGR618 — « Relevés de ma pompe » : liste + formulaire. Le serveur calcule la
// moyenne par jour ; l'estimation du devis n'est comparée QUE si elle est
// fournie (jamais un chiffre inventé). Aucun prix.
const LABEL_TYPE_RELEVE = { heures: 'Heures de pompage', m3: 'm³ (compteur d’eau)' }
const UNITE_RELEVE = { heures: 'h', m3: 'm³' }

// Les 400 portail ne portent qu'un `detail` FR : on le range sous le champ
// que le message désigne (type d'abord : il cite aussi l'équipement).
function champDeLErreur(detail) {
  if (/type de relev/i.test(detail)) return 'type'
  if (/date/i.test(detail)) return 'date'
  if (/équipement/i.test(detail)) return 'equipement'
  return 'valeur'
}

function RelevesPompe({ chantierId, donnees, onEnregistre }) {
  const equipements = donnees?.equipements ?? []
  const releves = donnees?.releves ?? []
  const estime = donnees?.m3_jour_estime_devis ?? null
  const [equipement, setEquipement] = useState(equipements[0]?.id ?? '')
  const admis = equipements.find((e) => String(e.id) === String(equipement))
    ?.types_admis ?? []
  const [type, setType] = useState(admis[0] ?? '')
  const [valeur, setValeur] = useState('')
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [erreurs, setErreurs] = useState({})

  if (equipements.length === 0) return null

  const choisirEquipement = (id) => {
    setEquipement(id)
    const types = equipements.find((e) => String(e.id) === String(id))
      ?.types_admis ?? []
    if (!types.includes(type)) setType(types[0] ?? '')
  }

  const enregistrer = async () => {
    setBusy(true)
    setErreurs({})
    try {
      await portailApi.chantiers.ajouterReleve(chantierId, {
        equipement: Number(equipement),
        type: typeEffectif,
        valeur,
        date: date || undefined,
      })
      setValeur('')
      await onEnregistre()
    } catch (err) {
      const detail = err?.response?.data?.detail
        || 'Le relevé n’a pas pu être enregistré.'
      setErreurs({ [champDeLErreur(detail)]: detail })
    } finally {
      setBusy(false)
    }
  }

  const libelleEquipement = (id) => equipements
    .find((e) => e.id === id)?.libelle ?? ''
  const typeEffectif = admis.includes(type) ? type : (admis[0] ?? '')
  // Moyenne du relevé m³ le plus récent qui en porte une, comparée au m³/jour
  // du devis SEULEMENT quand ce dernier est fourni.
  const dernierM3 = releves.find((r) => r.type === 'm3'
    && r.moyenne_jour_depuis_precedent != null)

  const erreur = (cle) => (erreurs[cle]
    ? <p id={`rel-${chantierId}-${cle}`} className="form-error text-xs" role="alert" data-testid={`releve-erreur-${cle}`}>{erreurs[cle]}</p>
    : null)

  const lie = (cle) => (erreurs[cle]
    ? { 'aria-invalid': true, 'aria-describedby': `rel-${chantierId}-${cle}` } : {})

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border p-3"
             data-testid="releves-pompe">
      <h3 className="text-sm font-semibold">Relevés de ma pompe</h3>

      {releves.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun relevé pour le moment.</p>
      ) : (
        <ul className="flex flex-col gap-1" data-testid="releves-liste">
          {releves.map((r) => (
            <li key={`${r.equipement}-${r.type}-${r.date}-${r.valeur}`} className="text-sm">
              <span className="font-medium">{libelleEquipement(r.equipement)}</span>
              {' — '}
              {r.valeur} {UNITE_RELEVE[r.type] ?? r.type}
              {' le '}{formatDate(r.date)}
              {r.moyenne_jour_depuis_precedent != null && (
                <span className="text-muted-foreground">
                  {' '}(≈ {r.moyenne_jour_depuis_precedent} {UNITE_RELEVE[r.type] ?? r.type}/jour depuis le relevé précédent)
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {estime != null && dernierM3 && (
        <p className="text-sm" data-testid="releves-comparaison">
          Moyenne relevée : ≈ {dernierM3.moyenne_jour_depuis_precedent} m³/jour
          {' — '}m³/jour estimé au devis : {estime}
        </p>
      )}

      <form noValidate className="grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => e.preventDefault()}>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`rel-eq-${chantierId}`}>Équipement</Label>
          <select id={`rel-eq-${chantierId}`} className="form-control"
                  value={equipement}
                  onChange={(e) => choisirEquipement(e.target.value)}>
            {equipements.map((e) => (
              <option key={e.id} value={e.id}>{e.libelle}</option>
            ))}
          </select>
          {erreur('equipement')}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`rel-type-${chantierId}`}>Type de relevé</Label>
          <select id={`rel-type-${chantierId}`} className="form-control"
                  value={typeEffectif}
                  onChange={(e) => setType(e.target.value)}>
            {admis.map((t) => (
              <option key={t} value={t}>{LABEL_TYPE_RELEVE[t] ?? t}</option>
            ))}
          </select>
          {erreur('type')}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`rel-val-${chantierId}`}>Index du compteur</Label>
          <Input id={`rel-val-${chantierId}`} type="number" step="any"
                 value={valeur} onChange={(e) => setValeur(e.target.value)} {...lie('valeur')} />
          {erreur('valeur')}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`rel-date-${chantierId}`}>Date du relevé</Label>
          <Input id={`rel-date-${chantierId}`} type="date" value={date}
                 onChange={(e) => setDate(e.target.value)} {...lie('date')} />
          {erreur('date')}
        </div>
        <div className="sm:col-span-2">
          <Button type="button" size="sm" loading={busy} onClick={enregistrer}>
            Enregistrer le relevé
          </Button>
        </div>
      </form>
    </section>
  )
}

export default function PortailClientChantiers() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState(false)
  // État par chantier : { etat: 'chargement'|'ok'|'erreur', suivi, recettes, relevés }.
  const [suivis, setSuivis] = useState({})

  const charger = () => {
    setLoading(true)
    portailApi.chantiers.liste()
      .then((r) => { setRows(r.data?.results ?? []); setErreur(false) })
      .catch(() => setErreur(true))
      .finally(() => setLoading(false))
  }

  const voirSuivi = (id) => {
    setSuivis((etat) => ({ ...etat, [id]: { etat: 'chargement' } }))
    Promise.all([
      portailApi.chantiers.detail(id),
      // AGR618 — les relevés sont un plus : un échec ne casse pas le suivi.
      Promise.resolve()
        .then(() => portailApi.chantiers.releves(id))
        .then((r) => r.data)
        .catch(() => null),
    ])
      .then(([detail, releves]) => setSuivis((etat) => ({
        ...etat,
        [id]: {
          etat: 'ok',
          releves,
          suivi: detail.data?.suivi_client ?? null,
          recette: detail.data?.recette_pompage ?? null,
          recetteCi: detail.data?.recette_ci ?? null,
        },
      })))
      .catch(() => setSuivis((etat) => (
        { ...etat, [id]: { etat: 'erreur' } })))
  }

  const rechargerReleves = async (id) => {
    const r = await portailApi.chantiers.releves(id)
    setSuivis((etat) => ({
      ...etat, [id]: { ...etat[id], releves: r.data },
    }))
  }

  const repondre = (id) => (corps) => portailApi.chantiers.repondreDatePose(id, corps)
    .then((r) => r?.data?.confirmation_client ?? null)

  useEffect(() => {
    // Différé d'un microtask : même patron que PortailClientDevis/Factures/
    // Livraisons (évite react-hooks/set-state-in-effect).
    Promise.resolve().then(charger)
  }, [])

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> Chargement de vos chantiers…
      </div>
    )
  }

  if (erreur) {
    return (
      <EchecChargement title="Chantiers indisponibles" quoi="Vos chantiers n’ont pas pu être chargés." />
    )
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <HardHat className="size-5 text-muted-foreground" aria-hidden="true" />
        <h1 className="font-display text-xl font-semibold tracking-tight">
          Mes chantiers
        </h1>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Aucun chantier"
          description="Vous n’avez aucun chantier pour le moment."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((c) => (
            <Card as="li" key={c.id} className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{c.reference}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.site_ville || 'Ville non renseignée'}
                    {' — '}
                    Créé le {formatDate(c.date_creation)}
                  </p>
                </div>
                <Badge tone={TON_STATUT[c.statut] || 'neutral'}>
                  {c.statut_display}
                </Badge>
              </div>

              {!suivis[c.id] && (
                <div>
                  <Button variant="outline" size="sm"
                          aria-label={`Voir le suivi ${c.reference}`}
                          onClick={() => voirSuivi(c.id)}>
                    Voir le suivi
                  </Button>
                </div>
              )}
              {suivis[c.id]?.etat === 'chargement' && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner /> Chargement du suivi…
                </div>
              )}
              {suivis[c.id]?.etat === 'erreur' && (
                <SuiteDuGeste role="alert" className="text-sm text-muted-foreground">
                  Le suivi de ce chantier n’a pas pu être affiché.
                </SuiteDuGeste>
              )}
              {suivis[c.id]?.etat === 'ok' && (
                <SuiteDuGeste role="group" aria-label={`Suivi ${c.reference}`} className="flex flex-col gap-4">
                  {suivis[c.id].suivi && (
                    <div className="ch-suivi-espace">
                      <SuiviClient suivi={suivis[c.id].suivi} niveauTitre={2}
                                   onRepondre={repondre(c.id)} />
                    </div>
                  )}
                  <EssaiMiseEnService essai={suivis[c.id].recette} />
                  <MiseEnServiceCI recette={suivis[c.id].recetteCi} />
                  <RelevesPompe
                    chantierId={c.id}
                    donnees={suivis[c.id].releves}
                    onEnregistre={() => rechargerReleves(c.id)}
                  />
                </SuiteDuGeste>
              )}
            </Card>
          ))}
        </ul>
      )}
    </>
  )
}
