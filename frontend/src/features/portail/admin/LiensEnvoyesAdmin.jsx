import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Copy, Link2, Send, Unlink } from 'lucide-react'
import portailApi from '../../../api/portailApi'
import ApercuWhatsAppDialog from '../../../components/ApercuWhatsAppDialog'
import { formatDate, formatDateTime } from '../../../lib/format'
import { Button, DataTable, EmptyState, StatusPill, toast } from '../../../ui'
import { useConfirmDialog } from '../../../ui/confirm'
import EtatChargementAdmin from './EtatChargementAdmin'
import { nomDuLien } from './liens'

/* PT-44, PT-45 — les liens remis aux clients : ouverts ou non, et ceux qu'ils redemandent.
   Rien ne part tout seul : « Envoyer » prépare le message, la personne l'envoie dans WhatsApp.
   Le lien « Votre dossier » montre des montants : il se copie, sans être proposé au numéro du
   chantier, qui peut être celui d'un contact sur place. */
const etat = (r) => {
  if (r.coupe) return r.demande_le ? { tone: 'warning', label: 'Lien coupé, le client en demande un nouveau' } : { tone: 'neutral', label: 'Lien coupé' }
  if (r.demande_le) return { tone: 'warning', label: r.annule ? 'Client à rappeler' : r.ouvert ? 'Nouveau lien prêt, à envoyer' : 'Nouveau lien demandé' }
  return { tone: 'success', label: r.expire_le ? `Ouvert jusqu'au ${formatDate(r.expire_le)}` : 'Ouvert' }
}

// MAQ-4 (maquette Portail-BureauEnvois) — les trois vues, avec leur nombre.
const VUES = [
  ['Tous', () => true],
  ['Nouveau lien demandé', (r) => Boolean(r.demande_le)],
  ['Pas encore ouverts', (r) => r.ouvert && !r.premiere_ouverture],
]

const parQui = (coupe) => `par ${coupe.par ?? "une personne de l'équipe"}`

const erreurDite = (err, defaut) => toast.error(err?.response?.data?.detail ?? defaut)

// Questions M et S — `commerciale` : les liens de suivi de ses clients, à envoyer ou copier ; le serveur lui refuse de couper.
export default function LiensEnvoyesAdmin({ commerciale = false }) {
  const { confirm } = useConfirmDialog()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [occupe, setOccupe] = useState(null)
  const [apercu, setApercu] = useState(null)
  const [vue, setVue] = useState(0)

  const lire = () => portailApi.admin.liensEnvoyes.liste()
    .then((r) => { setRows(r.data); setLoadError(false) })
    .catch(() => setLoadError(true))
    .finally(() => setLoading(false))
  useEffect(() => { lire() }, [])
  const relire = () => { setLoading(true); return lire() }

  const faire = async (row, geste, echec) => {
    setOccupe(`${row.type}-${row.id}`)
    try { await geste() } catch (err) { erreurDite(err, echec) } finally { setOccupe(null) }
  }
  // Un lien mort est refait par la même lecture : le serveur en rend un neuf.
  // MSG-1 — « Votre dossier » se copie avec son message : il n'a pas de bouton « Envoyer ».
  const aCopier = async (row) => (row.type === 'dossier'
    ? (await (row.demande_le ? portailApi.dossier.ouvrirLien(row.client) : portailApi.dossier.lien(row.client))).data.message
    : (await portailApi.admin.liensEnvoyes.remettreSuivi(row.id, true, row.coupe?.id)).data.url)

  // Question V (fondateur, 02/01/2027) — un lien coupé ne se refait qu'après avoir lu par qui et quand.
  const coupureLue = (row) => !row.coupe || confirm({
    title: `Donner un nouveau lien à ${row.client_nom} ?`,
    description: `Ce lien a été coupé ${parQui(row.coupe)} le ${formatDateTime(row.coupe.le)}. `
      + "Il était peut-être parti à la mauvaise personne : vérifiez à qui vous envoyez le nouveau. L'ancien reste fermé.",
    confirmLabel: 'Donner un nouveau lien', cancelLabel: 'Laisser coupé', destructive: false,
  })

  const copier = async (row) => await coupureLue(row) && faire(row, async () => {
    const texte = await aCopier(row)
    const dit = row.type === 'dossier' ? 'Message' : 'Lien'
    try {
      await navigator.clipboard.writeText(texte)
      toast.success(row.type === 'dossier' ? 'Message copié, avec le lien' : 'Lien copié')
    } catch {
      toast.error(`Copie impossible. ${dit} à envoyer : ${texte}`)
    }
    if (!row.ouvert || row.demande_le) lire()
  }, "Le lien n'a pas pu être copié.")

  const envoyer = async (row) => await coupureLue(row) && faire(row, async () => {
    const { data } = await portailApi.admin.liensEnvoyes.remettreSuivi(row.id, false, row.coupe?.id)
    if (data.wa_url) setApercu({ id: row.id, message: data.message, url: null, wa_url: data.wa_url, client: row.client_nom })
    else toast.error(`${data.motif} Copiez le lien pour l'envoyer autrement.`)
    if (!row.ouvert) lire()
  }, "Le message n'a pas pu être préparé. Réessayez.")

  const couper = async (row) => {
    const ok = await confirm({
      title: `Couper le lien de ${row.client_nom} ?`,
      description: `${nomDuLien(row)} : l'ancien lien cesse aussitôt de s'ouvrir, pour toute personne qui l'a reçu. `
        + 'Pour en donner un nouveau : '
        + (row.type === 'dossier' ? 'la fiche du client.' : '« Envoyer » ou « Copier », dans cette liste.'),
      confirmLabel: 'Couper le lien', cancelLabel: 'Garder le lien', destructive: true,
    })
    if (!ok) return
    await faire(row, async () => {
      if (row.type === 'dossier') await portailApi.dossier.fermerLien(row.client)
      else await portailApi.admin.liensEnvoyes.couperSuivi(row.id)
      toast.success("Lien coupé : il n'ouvre plus rien")
      await lire()
    }, "Le lien n'a pas pu être coupé.")
  }

  const columns = [
    { id: 'client_nom', header: 'Client', width: 170, accessor: (r) => r.client_nom || '—' },
    { id: 'lien', header: 'Lien', width: 250, accessor: nomDuLien },
    {
      id: 'etat', header: 'État', width: 200, sortable: false, exportValue: (r) => (r.coupe ? `${etat(r).label} ${parQui(r.coupe)} le ${formatDateTime(r.coupe.le)}` : etat(r).label),
      cell: (_v, r) => (r.coupe ? (
        <span className="flex flex-col items-start gap-1 text-sm">
          <StatusPill {...etat(r)} />
          <span className="text-muted-foreground">{`${parQui(r.coupe)}, le ${formatDateTime(r.coupe.le)}`}</span>
        </span>
      ) : <StatusPill {...etat(r)} />),
    },
    {
      id: 'ouverture', header: 'Ouvert par le client', width: 200, sortable: false,
      exportValue: (r) => r.coupe ? '—' : (r.derniere_ouverture ? formatDateTime(r.derniere_ouverture) : 'Pas encore'),
      // Coupé : les ouvertures étaient celles de l'ancien lien, « Pas encore » serait faux.
      cell: (_v, r) => r.coupe ? '—' : (r.premiere_ouverture ? (
        <span className="flex flex-col text-sm">
          <span>{`Dernière fois : ${formatDateTime(r.derniere_ouverture)}`}</span>
          <span className="text-muted-foreground">{`Première fois : ${formatDateTime(r.premiere_ouverture)}`}</span>
        </span>
      ) : 'Pas encore'),
    },
    {
      id: 'actions', header: '', width: 290, sortable: false, searchable: false, hideable: false,
      cell: (_v, r) => {
        const pris = occupe === `${r.type}-${r.id}`
        if (r.annule && commerciale) return 'Chantier annulé'
        if (r.annule) {
          return <Link className="font-medium underline" to={`/chantiers?id=${r.chantier}`}>Chantier annulé : voir la fiche</Link>
        }
        return (
          <span className="flex flex-wrap items-center gap-1.5">
            {r.type === 'suivi' && (
              <Button size="sm" className="min-h-11 sm:min-h-0" variant="outline" disabled={pris} onClick={() => envoyer(r)}
                      aria-label={`Envoyer à ${r.client_nom} : ${nomDuLien(r)}`}><Send /> Envoyer</Button>
            )}
            <Button size="sm" className="min-h-11 sm:min-h-0" variant="outline" disabled={pris} onClick={() => copier(r)}
                    aria-label={`${r.type === 'dossier' ? 'Copier le message et le lien' : 'Copier le lien'} de ${r.client_nom} : ${nomDuLien(r)}`}><Copy /> Copier</Button>
            {r.ouvert && !commerciale && (
              <Button size="sm" className="min-h-11 sm:min-h-0" variant="ghost" disabled={pris} onClick={() => couper(r)}
                      aria-label={`Couper le lien de ${r.client_nom} : ${nomDuLien(r)}`}><Unlink /> Couper</Button>
            )}
          </span>
        )
      },
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {commerciale ? 'Les pages de suivi que vos clients ouvrent sans mot de passe, et ceux qui demandent un nouveau lien. '
          + '« Envoyer » et « Copier » refont un lien fermé ou coupé. Rien ne part tout seul : vous envoyez le message vous-même. '
          + 'Pour couper un lien parti à la mauvaise personne, demandez à un responsable. Une ouverture faite par l\'équipe compte aussi.'
          : <>Les pages que vos clients ouvrent sans mot de passe. « Envoyer » et « Copier » refont un lien
        fermé ; « Couper » ferme un lien parti à la mauvaise personne. Rien ne part tout seul : vous
        envoyez le message vous-même. Une ouverture faite par l'équipe compte aussi.</>}
      </p>
      <EtatChargementAdmin loading={loading} loadError={loadError} onRetry={relire}
                           erreur="Les liens n'ont pas pu être chargés. Réessayez.">
        {rows.length === 0 ? (
          <EmptyState icon={Link2} title="Aucun lien ouvert"
                      description={`Un lien paraît ici dès qu'il est généré sur une intervention${commerciale ? '' : " ou sur la fiche d'un client"}.`} />
        ) : (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer les liens">
              {VUES.map(([nom, garde], i) => (
                <Button key={nom} size="sm" variant={vue === i ? 'secondary' : 'outline'} className="min-h-11 rounded-full sm:min-h-0"
                        aria-pressed={vue === i} onClick={() => setVue(i)}>{`${nom} · ${rows.filter(garde).length}`}</Button>
              ))}
            </div>
            {/* F4 — la recherche lit row[id de colonne] : le libellé du lien est posé sur la ligne. */}
            <DataTable data={rows.filter(VUES[vue][1]).map((r) => ({ ...r, lien: nomDuLien(r) }))} columns={columns} getRowId={(r) => `${r.type}-${r.id}`}
                     exportName="liens-envoyes" emptyTitle="Aucun lien" />
          </>
        )}
      </EtatChargementAdmin>
      <ApercuWhatsAppDialog apercu={apercu} titre={`Envoyer le lien à ${apercu?.client ?? ''}`}
        description="Rien n'est encore envoyé : relisez le message, puis envoyez-le vous-même dans WhatsApp."
        libelleAnnuler="Ne pas envoyer" onFermer={() => setApercu(null)}
        onOuvrir={() => {
          window.open(apercu.wa_url, '_blank', 'noopener'); setApercu(null)
          // La demande du client n'attend plus personne ; un échec la laisse en tête de liste.
          portailApi.admin.liensEnvoyes.remettreSuivi(apercu.id, true).then(lire).catch(() => {})
        }} />
    </div>
  )
}
