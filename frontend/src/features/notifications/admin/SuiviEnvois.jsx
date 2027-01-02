import { useEffect, useState } from 'react'
import { Badge, Button, Card, CardContent, Spinner } from '../../../ui'
import notificationsApi from '../../../api/notificationsApi'
import { quandCourt, retourCourt } from '../../../lib/format'
import ChoixPersonne from './ChoixPersonne'

const FILTRES = [['tout', 'Toutes'], ['echecs', 'Ratées'], ['attente', 'En attente']]
const CANAUX = [['cloche', 'Cloche'], ['push', 'Téléphone'], ['email', 'E-mail']]
// « 14 h 55 », « 5 min » : un nombre ne quitte pas son unité en fin de ligne.
const uni = (texte) => texte.replace(/(\d) (h|min)\b(?: (?=\d))?/g, (m) => m.replaceAll(' ', '\u00a0'))
// Le serveur en sert 30 ; l'écran en montre d'abord cinq : au téléphone, trente
// repoussaient les réglages huit écrans plus bas.
const D_ABORD = 5
const PAS_PREVU = 'pas prévu pour ce type'
const PAR = { push: 'sur le téléphone', email: 'par e-mail' }

/* Ce qu'un état veut dire, dans les mots du bureau. « Envoyée » n'est pas
   « lue » : le service d'envoi l'a acceptée, rien de plus. */
const ETATS = {
  attente: ['neutral', 'En attente'],
  resume: ['neutral', 'Attend le résumé de 7 h 30'],
  resumee: ['neutral', 'Comptée dans le résumé'],
  recue: ['info', 'Reçue, pas encore vue'],
  vue: ['success', 'Vue'],
  ouverte: ['success', 'Ouverte'],
  terminee: ['success', 'Terminée'],
  parti: ['info', 'Envoyée'],
  ouvert: ['success', 'Ouverte'],
  echec: ['danger', 'Ratée'],
  non_envoye: ['neutral', 'Non envoyée'],
  inconnu: ['neutral', 'Non suivie'],
}

function Canal({ nom, canal }) {
  const [tone, mot] = ETATS[canal.etat]
  const quand = canal.etat !== 'non_envoye' && canal.le && (canal.etat === 'attente'
    ? uni(`jusqu’à ${retourCourt(canal.le)}`) : uni(quandCourt(canal.le)))
  return (
    <div className="flex flex-wrap items-center gap-x-2 sm:block">
      <dt className="text-muted-foreground">{nom}</dt>
      <dd className="flex flex-wrap items-center gap-x-2">
        <Badge tone={tone}>{mot}</Badge>
        {(canal.motif || quand) && (
          <span className="text-muted-foreground">{[canal.motif, quand].filter(Boolean).join(', ')}</span>
        )}
      </dd>
    </div>
  )
}

function Envoi({ e }) {
  const prevus = CANAUX.filter(([cle]) => e[cle].motif !== PAS_PREVU)
  const autres = CANAUX.filter((c) => !prevus.includes(c)).map(([, nom]) => nom.toLowerCase())
  return (
    <li className="border-t border-border py-3">
      <p className="flex flex-wrap justify-between gap-x-4">
        <span><span className="font-medium">{e.event_label}</span> · {e.personne}</span>
        <time dateTime={e.creee_le} className="text-muted-foreground">{quandCourt(e.creee_le)}</time>
      </p>
      <dl className="mt-2 grid gap-1.5 sm:grid-cols-3 sm:gap-3">
        {prevus.map(([cle, nom]) => <Canal key={cle} nom={nom} canal={e[cle]} />)}
      </dl>
      {autres.length > 0 && <p className="mt-1.5 text-muted-foreground">Pas prévu pour ce type : {autres.join(', ')}.</p>}
      {e.reprise && (
        <p className="mt-2">
          Nouvel essai {e.reprise.canaux.map((c) => PAR[c]).join(', sinon ')}{' '}
          à partir de {uni(retourCourt(e.reprise.le))}, essai {e.reprise.essai} sur {e.reprise.sur}.
        </p>
      )}
    </li>
  )
}

// Sans personne ni page précédente, l'appel ne porte que le filtre.
const demander = (filtre, personne, avant) => notificationsApi.suivi(
  ...(personne ? [filtre, avant, personne] : avant ? [filtre, avant] : [filtre]))

/* Une notification a-t-elle été envoyée, ouverte, ratée, et sera-t-elle retentée ? */
export default function SuiviEnvois() {
  const [filtre, setFiltre] = useState('tout')
  const [page, setPage] = useState(null)
  const [panne, setPanne] = useState(false)
  const [personne, setPersonne] = useState(null)
  const [montrees, setMontrees] = useState(D_ABORD)
  const changer = (poser) => { setPage(null); setMontrees(D_ABORD); poser() }
  const lire = (voulu, deja = []) => demander(voulu, personne, deja.at(-1)?.id)
    .then((r) => { setPage({ ...r.data, lignes: [...deja, ...r.data.lignes] }); setPanne(false) })
    .catch((err) => { console.warn('SuiviEnvois.lire : échec', err); setPanne(true) })
  useEffect(() => {
    let actif = true
    demander(filtre, personne)
      .then((r) => { if (actif) { setPage({ lignes: [], ...r.data }); setPanne(false) } })
      .catch((err) => { console.warn('SuiviEnvois : échec', err); if (actif) setPanne(true) })
    return () => { actif = false }
  }, [filtre, personne])

  return (
    <Card className="mb-4" role="region" aria-label="Suivi des envois">
      <CardContent className="pt-4 text-sm sm:pt-6">
        <h3 className="text-lg font-semibold">Suivi des envois</h3>
        <p className="py-2 text-muted-foreground">
          « Envoyée » : le service d’envoi l’a acceptée. « Ouverte » : la personne l’a touchée. « Non suivie » : partie avant ce suivi.
          Un envoi raté, ou un « à faire » pas encore vu, est retenté trois fois au plus. Aucun WhatsApp ne part tout seul.
        </p>
        <ChoixPersonne valeur={personne}
                       onChange={(v) => { if (v !== personne) changer(() => setPersonne(v)) }} />
        <div role="group" aria-label="Filtrer les envois" className="flex flex-wrap gap-2 pb-3">
          {FILTRES.map(([cle, nom]) => (
            <Button key={cle} variant={filtre === cle ? 'default' : 'outline'} className="min-h-11"
                    aria-pressed={filtre === cle}
                    onClick={() => { if (cle !== filtre) changer(() => setFiltre(cle)) }}>{nom}</Button>
          ))}
        </div>
        {panne ? (
          <p role="alert" className="flex flex-wrap items-center gap-3">
            Le suivi n’a pas pu être chargé.
            <Button variant="outline" className="min-h-11" onClick={() => lire(filtre)}>Réessayer</Button>
          </p>
        ) : !page ? <Spinner /> : (
          <>
            {page.lignes.length === 0 && <p>{filtre === 'echecs' ? 'Aucun envoi raté.' : 'Aucune notification ici.'}</p>}
            <ul>{page.lignes.slice(0, montrees).map((e) => <Envoi key={e.id} e={e} />)}</ul>
            {(page.suite || page.lignes.length > montrees) && (
              <Button variant="ghost" className="mt-2 min-h-11 px-0 text-info"
                      onClick={() => {
                        if (page.lignes.length <= montrees) lire(filtre, page.lignes)
                        setMontrees(Infinity)
                      }}>Voir les précédentes</Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
