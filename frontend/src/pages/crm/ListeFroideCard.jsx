import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { PhoneCall } from 'lucide-react'
import crmApi from '../../api/crmApi'
import {
  Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Spinner,
  Input, Label,
} from '../../ui'
import { useServerFieldErrors } from '../../hooks/useServerFieldErrors'
import { formatDate } from '../../lib/format'
import suiviApi from '../../features/crm/relances/suiviApi'
import BlocPanne from '../../features/crm/relances/BlocPanne'

/* ============================================================================
   « Liste froide » (fondateur, 17/11/2026) — la commerciale PREND elle-même ses
   appels de dossiers au Froid quand sa journée le permet, au lieu d'étapes
   datées poussées sur des jours déjà pleins. Sœur de la carte « Anciens leads à
   placer » (dossiers NON Froid). Contrat `apps/crm/contract_samples/liste_froide.json`
   (`GET`/`POST /crm/leads/liste-froide/`) : chaque chiffre de cette carte vient
   du serveur, jamais d'un recompte écran. Visible pour qui a des dossiers dans
   le vivier (ou des appels encore ouverts) ; une lecture ratée se dit et se
   relance, un droit refusé (403) la tait. Un
   refus s'affiche SOUS le bouton qui l'a causé, jamais en toast nu.
   `onPris` : la page relit la file du jour et le contrôle après une prise.
   20/11/2026 (fondateur) — les dossiers repris d'Odoo sans responsable passent
   en premier (`restes_odoo`), et la commerciale CHOISIT combien elle prend : le
   champ part de `prise_proposee`, borné par `prise_max` ; un nombre hors bornes
   est dit sous le champ, jamais corrigé à sa place.
   ========================================================================== */

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

/** « 103 dossiers repris d’Odoo, 14 dossiers déjà chiffrés et 100 demandes sans
    réponse attendent un appel. » */
function phraseVivier(restes, chiffres, sansReponse) {
  const morceaux = []
  if (restes > 0) morceaux.push(`${pluriel(restes, 'fiche')} reprise${restes > 1 ? 's' : ''} d’Odoo`)
  if (chiffres > 0) morceaux.push(`${pluriel(chiffres, 'fiche')} déjà chiffrée${chiffres > 1 ? 's' : ''}`)
  if (sansReponse > 0) morceaux.push(`${pluriel(sansReponse, 'demande')} sans réponse`)
  if (morceaux.length === 0) return 'Aucune fiche de la liste froide ne vous attend.'
  const liste = morceaux.length > 1
    ? `${morceaux.slice(0, -1).join(', ')} et ${morceaux[morceaux.length - 1]}`
    : morceaux[0]
  return `${liste} attend${restes + chiffres + sansReponse > 1 ? 'ent' : ''} un appel.`
}

/** Ce que le champ « Combien de fiches » affiche à l'arrivée d'un état. */
const proposee = (etat) => {
  const n = etat?.prise_proposee ?? etat?.prise_max ?? 0
  return n > 0 ? String(n) : ''
}

/** Le nombre saisi, s'il est un entier entre 1 et `max` ; sinon `null`. */
function nombreChoisi(saisie, max) {
  const n = Number(saisie)
  return saisie !== '' && Number.isInteger(n) && n >= 1 && n <= max ? n : null
}

/** La ligne qui suit une prise réussie. */
function phrasePrise({ nombre_places: n, du_jour: duJour, pour_le: pourLe }) {
  if (!n) return 'Aucun appel ajouté : la liste a changé entre-temps.'
  const debut = `${pluriel(n, 'appel')} ajouté${n > 1 ? 's' : ''} à vos étapes`
  return duJour ? `${debut} du jour.` : `${debut}, pour le ${formatDate(pourLe)}.`
}

/** L5S-167 — la liste derrière les comptes, dans l'ordre de prise servi, page après page : `page_suivante` dit s'il
    en reste, `dossiers_total` combien il y en a. La lire ne prend rien. Une suite qui n'arrive pas se dit, et ce qui
    est déjà à l'écran reste. */
function FichesDeLaListe({ etat, ouverte, onBasculer }) {
  const id = useId()
  const [suite, setSuite] = useState({ etat, fiches: etat.dossiers, suivante: etat.page_suivante ?? null })
  const [enCours, setEnCours] = useState(false)
  const [panne, setPanne] = useState(false)
  // Une prise rend une autre liste : on repart de sa première page.
  if (suite.etat !== etat) {
    setSuite({ etat, fiches: etat.dossiers, suivante: etat.page_suivante ?? null })
    setPanne(false)
  }
  const { fiches, suivante } = suite
  const total = Number.isInteger(etat.dossiers_total) ? etat.dossiers_total : fiches.length
  const voirSuite = () => {
    setEnCours(true)
    suiviApi.pageListeFroide(suivante)
      .then(({ data }) => {
        setPanne(false)
        setSuite((s) => {
          if (s.etat !== etat) return s
          // Une autre page que celle demandée : la suite n'est pas servie, redemander n'y changerait rien.
          if (data.page !== suivante) return { ...s, suivante: null }
          const vues = new Set(s.fiches.map((f) => f.lead))
          return { etat, fiches: [...s.fiches, ...data.dossiers.filter((f) => !vues.has(f.lead))], suivante: data.page_suivante ?? null }
        })
      })
      .catch(() => setPanne(true))
      .finally(() => setEnCours(false))
  }
  return (
    <div className="mt-3">
      <Button type="button" size="sm" variant="ghost" aria-expanded={ouverte} aria-controls={id} onClick={onBasculer}>
        {ouverte ? 'Cacher la liste' : 'Voir la liste'}
      </Button>
      {ouverte && (
        <div id={id}>
          <p className="my-1.5 text-xs text-muted-foreground" role="status">
            {total > fiches.length ? `${fiches.length} sur ${total}, dans l’ordre où elles se prennent.` : 'Dans l’ordre où elles se prennent.'}
          </p>
          <ul className="flex flex-col gap-1.5 text-sm" aria-label="Fiches de la liste froide">
            {fiches.map((f) => (
              <li key={f.lead} className="flex flex-wrap items-baseline gap-x-2">
                <Link className="focus-ring inline-flex min-h-8 items-center underline" to={`/crm/leads?lead=${f.lead}`}><bdi>{f.nom}</bdi></Link>
                <span className="text-muted-foreground">
                  {f.deja_appele ? `déjà appelée ${f.appels_passes} fois` : 'jamais appelée'} · {f.dernier_signe?.texte ?? 'aucun signe du client'}
                </span>
              </li>
            ))}
          </ul>
          {panne ? (
            <BlocPanne className="mt-1.5" onReessayer={voirSuite}>La suite de la liste n’a pas pu être chargée.</BlocPanne>
          ) : suivante !== null ? (
            <Button type="button" size="sm" variant="outline" className="mt-1.5" disabled={enCours} onClick={voirSuite}>
              {enCours ? 'Chargement…' : 'Voir les fiches suivantes'}
            </Button>
          ) : total > fiches.length && (
            <p className="mt-1.5 text-xs text-muted-foreground" data-testid="liste-froide-reste">
              Encore {total - fiches.length}, après celles-ci : elles se montrent ici à mesure que les premières sont prises.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default function ListeFroideCard({ onPris } = {}) {
  const [etat, setEtat] = useState(null)
  const [saisie, setSaisie] = useState('')
  const [busy, setBusy] = useState(false)
  const [succes, setSucces] = useState('')
  const [panne, setPanne] = useState(false)
  const [tentative, setTentative] = useState(0)
  const [listeOuverte, setListeOuverte] = useState(false)
  const { errors, setFromResponse, clearAll } = useServerFieldErrors()

  useEffect(() => {
    let actif = true
    crmApi.getListeFroide()
      .then((r) => {
        if (actif) { setEtat(r.data); setSaisie(proposee(r.data)); setPanne(false) }
      })
      .catch((e) => { if (actif) setPanne(e?.response?.status !== 403) })
    return () => { actif = false }
  }, [tentative])

  if (panne) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PhoneCall className="h-4 w-4" /> Liste froide
          </CardTitle>
        </CardHeader>
        <CardContent>
          <BlocPanne onReessayer={() => setTentative((n) => n + 1)}>
            La liste froide n’a pas pu être chargée.
          </BlocPanne>
        </CardContent>
      </Card>
    )
  }
  if (!etat) return null
  const {
    restes_odoo: restes = 0,
    dossiers_chiffres: chiffres, demandes_sans_reponse: sansReponse,
    appels_ouverts: ouverts, plafond_appels_ouverts: plafond,
    prise_max: priseMax, peut_prendre: peutPrendre, raison,
  } = etat
  if (restes + chiffres + sansReponse + ouverts === 0 && !succes) return null
  const nombre = nombreChoisi(saisie, priseMax)
  const horsBornes = peutPrendre && nombre === null

  const prendre = () => {
    setBusy(true)
    setSucces('')
    clearAll()
    crmApi.prendreListeFroide(nombre)
      .then((r) => {
        setEtat(r.data)
        setSaisie(proposee(r.data))
        setSucces(phrasePrise(r.data))
        if (typeof onPris === 'function') onPris(r.data)
      })
      .catch((e) => setFromResponse(e?.response?.data, {
        fallbackField: 'nombre', fallback: 'Prise impossible pour le moment.',
      }))
      .finally(() => setBusy(false))
  }

  const erreur = errors.nombre
  const motif = !peutPrendre ? raison : ''
  return (
    <Card data-testid="liste-froide-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PhoneCall className="h-4 w-4" /> Liste froide
        </CardTitle>
        <CardDescription data-testid="liste-froide-vivier">
          {phraseVivier(restes, chiffres, sansReponse)}
          {restes > 0 && ' Les fiches reprises d’Odoo passent en premier : en prendre une en fait votre fiche.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="mb-3 text-sm text-muted-foreground" data-testid="liste-froide-ouverts">
          Vos appels de la liste froide encore ouverts : {ouverts} / {plafond}.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {peutPrendre && (
            <div className="flex items-center gap-1.5">
              <Label className="text-xs" htmlFor="liste-froide-nombre">Combien de fiches</Label>
              <Input
                id="liste-froide-nombre" type="number" inputMode="numeric"
                min="1" max={priseMax} step="any" className="w-20"
                value={saisie} disabled={busy} invalid={horsBornes}
                aria-describedby={horsBornes ? 'liste-froide-nombre-aide' : undefined}
                onChange={(e) => setSaisie(e.target.value)}
              />
            </div>
          )}
          <Button
            size="sm" variant="outline" onClick={prendre} disabled={!peutPrendre || nombre === null || busy}
            aria-describedby={erreur || motif ? 'liste-froide-motif' : undefined}
          >
            {nombre !== null ? `Prendre ${pluriel(nombre, 'fiche')}` : 'Prendre des fiches'}
          </Button>
          {busy && <Spinner className="h-4 w-4" label="Prise en cours…" />}
        </div>
        {etat.dossiers?.length > 0 && (
          <FichesDeLaListe
            etat={etat}
            ouverte={listeOuverte} onBasculer={() => setListeOuverte((o) => !o)}
          />
        )}
        {horsBornes && (
          <p id="liste-froide-nombre-aide" className="mt-1.5 text-sm text-destructive">
            {priseMax > 1
              ? `Choisissez un nombre entier entre 1 et ${priseMax}.`
              : 'Une seule fiche peut être prise pour le moment.'}
          </p>
        )}
        {(erreur || motif) && (
          <p
            id="liste-froide-motif" role={erreur ? 'alert' : undefined}
            className={`mt-1.5 text-sm ${erreur ? 'text-destructive' : 'text-muted-foreground'}`}
          >
            {erreur || motif}
          </p>
        )}
        {succes && (
          <p className="mt-1.5 text-sm text-foreground" data-testid="liste-froide-succes">{succes}</p>
        )}
        {/* L5S-167 — les fiches VRAIMENT prises, dans l'ordre servi : la liste a pu changer depuis l'affichage. */}
        {succes && etat.places?.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Fiches prises">
            {etat.places.map((p) => (
              <li key={p.etape}>
                <Link className="focus-ring inline-flex min-h-8 items-center underline" to={`/crm/leads?lead=${p.lead}`}><bdi>{p.nom}</bdi></Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
