// VC-14 — le bouton « Régénérer le jeton » est retiré : plus aucune page ne lit ce jeton.
// PACT96 — Comptes portail (accès client) : administration ERP de
// `apps.portail.ComptePortailClient`. Le compte porte le jeton d'accès et le
// statut actif d'un client ; `provisionner-acces` (IsAdminRole, plus strict
// que la liste/le CRUD IsResponsableOrAdmin) crée le VRAI compte utilisateur
// portail — mot de passe temporaire envoyé par email, jamais renvoyé ici.
// « jamais de réactivation silencieuse d'un compte révoqué » (docstring
// serveur) : cet écran ne fait QUE relayer l'action serveur, aucune logique
// de réactivation côté client.
// AUD138 — la bascule `actif` est routée côté serveur (`perform_update` de
// `apps.portail.views.ComptePortailClientViewSet`) vers
// `portail.services.revoquer_acces_client` / `reactiver_acces_client`, qui
// ferment (ou rouvrent) le magic-link ET le compte utilisateur JWT. L'écran
// n'a donc RIEN à faire de plus que le PATCH qu'il faisait déjà.
import { useEffect, useRef, useState } from 'react'
import { formatDateTime } from '../../../lib/format'
import { Plus, KeyRound, Link2, Send } from 'lucide-react'
import portailApi from '../../../api/portailApi'
import crmApi from '../../../api/crmApi'
import { fetchAllPages } from '../../../utils/fetchAllPages'
import { chargerToutesLesPages } from './chargerToutesLesPages'
import EtatChargementAdmin from './EtatChargementAdmin'
import { useIsAdmin } from '../../../hooks/useHasPermission'
import { useConfirmDialog } from '../../../ui/confirm'
import {
  Button, Card, EmptyState, Switch, Select, SelectTrigger,
  SelectValue, SelectContent, SelectItem, Form, FormField, DataTable, toast,
} from '../../../ui'

const formatDateHeure = (iso) => formatDateTime(iso)

// Question K (fondateur, 02/01/2027) — aucun accès « sans montants » : le lien de suivi suffit.
const MONTANTS = "L'espace client montre les montants des devis et des factures, aussi aux collègues que le client y invite. "
  + 'Pour un contact qui ne doit pas les voir, envoyez seulement le lien de suivi du chantier.'

// La personne telle que les confirmations la nomment.
const nommer = (row) => [row.client_nom, row.email].filter(Boolean).join(' — ') || 'ce client'

// VC-15 — deux clients du même nom se distinguent : ouvrir l'accès du mauvais montrerait
// à l'un les factures de l'autre.
const designer = (c) => [[c.prenom, c.nom].filter(Boolean).join(' '), c.email || c.telephone].filter(Boolean).join(' — ')

// PT-47 — sans identifiant, personne ne peut se connecter : la ligne ne dit pas « ouvert ».
const etatAcces = (row) => (!row.actif ? 'Fermé' : row.identifiant ? 'Ouvert' : 'Pas encore ouvert')

// PT-06 — ce qu'a donné l'ouverture (ou le renvoi) d'un accès, et la suite : reste
// à l'écran tant qu'on ne la ferme pas, contrairement au message qui passe.
function ResultatAcces({ resultat, busy, onRenvoyer, onFermer }) {
  const { row, username, adresse, envoye, deja, detail } = resultat
  const echec = !envoye && !deja
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(
        [adresse && `Votre espace client : ${adresse}`, `Votre identifiant : ${username}`]
          .filter(Boolean).join('\n'))
      toast.success('Adresse et identifiant copiés')
    } catch {
      toast.error('Copie impossible : sélectionnez le texte à la main.')
    }
  }
  return (
    <Card className="flex flex-col gap-3 p-4" role={echec ? 'alert' : 'status'}>
      <p className="font-medium">Accès de {nommer(row)}</p>
      <p className={`text-sm ${echec ? 'text-destructive' : ''}`}>{detail}</p>
      <p className="break-words text-sm">
        Identifiant : <strong>{username}</strong>
        {adresse ? <><br />Adresse de connexion : <strong>{adresse}</strong></> : null}
      </p>
      {echec && (
        <p className="text-sm text-muted-foreground">
          Le mot de passe ne part que par e-mail : vérifiez l’adresse e-mail sur la fiche
          du client, puis renvoyez-le. L’adresse et l’identifiant peuvent se donner à la main.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {echec && (
          <Button size="sm" disabled={busy} onClick={() => onRenvoyer(row)}>
            <Send /> Renvoyer par e-mail
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={copier}>
          <Link2 /> Copier l’adresse et l’identifiant
        </Button>
        <Button variant="ghost" size="sm" onClick={onFermer}>Fermer</Button>
      </div>
    </Card>
  )
}

export default function ComptesPortailAdmin() {
  // ADRG97 — rouvrir un accès révoqué est réservé à l'administrateur (serveur : 403).
  const estAdmin = useIsAdmin()
  const { confirm } = useConfirmDialog()
  const [rows, setRows] = useState([])
  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [clientChoisi, setClientChoisi] = useState('')
  const [busyId, setBusyId] = useState(null)
  // N2 — l'ouverture en cours (le client nommé) ; `verrou` arrête un second appui avant le rendu.
  const [ouverture, setOuverture] = useState(null)
  const verrou = useRef(false)
  const [resultat, setResultat] = useState(null)

  // ADOC32 — TOUTES les pages (enveloppe DRF {count, next, results}) : un
  // compte au-delà de la page 1 (ordering -id ⇒ les plus anciens) restait
  // invisible donc impossible à révoquer.
  const fetchComptes = () => chargerToutesLesPages(
    (page, pageSize) => portailApi.admin.comptes.liste({ page, page_size: pageSize }),
    { setRows, setLoadError, setLoading },
  )

  const load = () => {
    setLoading(true)
    setLoadError(false)
    return fetchComptes()
  }

  useEffect(() => { fetchComptes() }, [])
  // ERR-QAH-PORTAIL-CLIENTS-TRONQUES-50 — la liste ne lisait que la PAGE 1
  // (50 clients sur 139) : tous les autres — dont ceux qui ont des factures —
  // ne pouvaient pas recevoir d'accès. On lit TOUTES les pages (`next` suivi).
  useEffect(() => {
    fetchAllPages((page, { page_size: pageSize } = {}) => crmApi.getClients({ page, page_size: pageSize }).then((r) => r.data))
      .then((data) => setClients(Array.isArray(data) ? data : (data?.results ?? [])))
      .catch(() => {})
  }, [])

  const creer = async () => {
    if (!clientChoisi || verrou.current) return
    // F2 — rien ne s'écrit avant le « oui » : annuler ne laisse aucune ligne.
    const choisi = clients.find((c) => String(c.id) === String(clientChoisi))
    const ligne = rows.find((r) => String(r.client) === String(clientChoisi))
    if (ligne?.identifiant) { toast.success('Ce client a déjà un accès'); return }
    if (estAdmin && choisi && !choisi.email) {
      toast.error("Ajoutez l'adresse e-mail du client avant d'ouvrir son accès : le mot de passe temporaire part par e-mail.")
      return
    }
    if (estAdmin && !(await confirmerOuverture(ligne ?? { client_nom: choisi && designer(choisi) }))) return
    if (estAdmin) { await ouvrir(ligne ?? { client: clientChoisi, client_nom: choisi && designer(choisi) }); return }
    await sansDoublon({ client: clientChoisi, client_nom: choisi && designer(choisi) }, async () => {
      const row = (await portailApi.admin.comptes.creer({ client: clientChoisi })).data
      setClientChoisi('')
      toast.success(row?.identifiant ? 'Ce client a déjà un accès' : "Client ajouté. Un administrateur doit encore ouvrir son accès.")
    })
  }

  // PT-20 — révoquer ferme l'accès tout de suite : confirmé d'abord, la personne nommée.
  const toggleActif = async (row) => {
    if (row.actif && !(await confirm({
      title: `Révoquer l'accès de ${nommer(row)} ?`,
      description: 'Son accès à l\'espace client se ferme immédiatement, y compris une session déjà ouverte, et son lien « Votre dossier » ne s\'ouvre plus. Le lien de suivi du chantier, sans montant, reste ouvert.',
      confirmLabel: 'Révoquer',
      cancelLabel: 'Garder l\'accès',
    }))) return
    setBusyId(row.id)
    try {
      await portailApi.admin.comptes.patch(row.id, { actif: !row.actif })
      load()
    } catch {
      toast.error('Bascule impossible.')
    } finally {
      setBusyId(null)
    }
  }

  // PT-06 — un e-mail non parti est un échec dit comme tel, jamais une coche verte.
  const montrer = (row, data) => {
    setResultat({
      row, username: data?.username ?? row.identifiant ?? '', adresse: data?.adresse ?? '',
      envoye: data?.email_envoye === true, deja: data?.cree === false, detail: data?.detail ?? 'Accès ouvert.',
    })
  }

  const confirmerOuverture = (row) => confirm({
    title: `Ouvrir l'accès de ${nommer(row)} ?`,
    description: 'Son identifiant et un mot de passe temporaire partent aussitôt par e-mail à l’adresse de sa fiche. ' + MONTANTS,
    confirmLabel: 'Ouvrir l’accès',
    destructive: false,
  })

  const provisionner = async (row) => { if (await confirmerOuverture(row)) await ouvrir(row) }

  // N2 — un seul envoi à la fois ; la liste est relue quoi qu'il arrive, elle dit l'état vrai.
  const sansDoublon = async (row, envoyer) => {
    if (verrou.current) return
    verrou.current = true
    setOuverture(row)
    try {
      await envoyer()
    } catch (e) {
      const corps = e?.response?.data
      toast.error(!e?.response
        ? "Aucune réponse du serveur. Regardez la liste, puis recommencez au besoin : un seul accès sera ouvert."
        : corps?.client ?? corps?.non_field_errors?.[0] ?? corps?.detail ?? "L'accès n'a pas pu être ouvert.")
    } finally {
      await load()
      verrou.current = false
      setOuverture(null)
    }
  }

  // N2 — la ligne et l'accès s'ouvrent en UNE demande : recharger la page ne laisse rien à moitié.
  const ouvrir = (row) => sansDoublon(row, async () => {
    const { data } = await (row.id ? portailApi.admin.comptes.provisionnerAcces(row.id)
      : portailApi.admin.comptes.ouvrirAcces(row.client))
    setClientChoisi('')
    montrer({ ...row, id: row.id ?? data.compte_id }, data)
  })

  const renvoyer = async (row) => {
    if (!(await confirm({
      title: `Renvoyer ses identifiants à ${nommer(row)} ?`,
      description: 'Un nouveau mot de passe temporaire part à l’adresse e-mail de sa fiche. '
        + 'L’ancien cesse de fonctionner si le message est bien parti.',
      confirmLabel: 'Renvoyer',
      cancelLabel: 'Annuler',
    }))) return
    setBusyId(row.id)
    try {
      montrer(row, (await portailApi.admin.comptes.renvoyerIdentifiants(row.id)).data)
      load()
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Renvoi impossible.')
    } finally {
      setBusyId(null)
    }
  }

  // AUD141 — l'adresse servie par le serveur (action journalisée) part
  // directement dans le presse-papiers. ZB-3 — c'est la page de l'espace client,
  // SANS jeton : aucun lien n'ouvre l'accès, le client entre avec les
  // identifiants envoyés par e-mail (« Ouvrir l'accès »).
  const copierLien = async (row) => {
    setBusyId(row.id)
    try {
      const r = await portailApi.admin.comptes.lienAcces(row.id)
      const lien = r.data?.lien
      if (!lien) throw new Error('lien absent')
      await navigator.clipboard.writeText(lien)
      // PT-07 — l'écran ne sait pas si l'e-mail est arrivé : il ne le prétend pas.
      toast.success(row.identifiant
        ? `Adresse de connexion copiée. Elle n'ouvre rien à elle seule : le client s'y connecte avec l'identifiant ${row.identifiant} et son mot de passe.`
        : "Adresse de connexion copiée, mais aucun accès n'est encore ouvert pour ce client : commencez par « Ouvrir l'accès ».")
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Adresse de connexion indisponible.')
    } finally {
      setBusyId(null)
    }
  }

  const columns = [
    { id: 'client', header: 'Client', width: 160, accessor: (r) => r.client_nom || '—' },
    { id: 'email', header: 'Email', width: 200, accessor: (r) => r.email || '—' },
    { id: 'identifiant', header: 'Identifiant', width: 200, accessor: (r) => r.identifiant || '—' },
    {
      // PT-47 — « ouvert » veut dire que le client PEUT se connecter.
      id: 'actif', header: 'Accès', width: 150, sortable: false,
      exportValue: etatAcces,
      cell: (_v, row) => (!row.identifiant && row.actif ? etatAcces(row) : (
        <span className="flex items-center gap-2"><Switch checked={!!row.actif} disabled={busyId === row.id || (!row.actif && !estAdmin)}
                onCheckedChange={() => toggleActif(row)}
                aria-label={`${row.actif ? 'Révoquer' : 'Activer'} le compte ${row.email || row.client}`} />
          {etatAcces(row)}
        </span>
      )),
    },
    {
      id: 'derniere_connexion', header: 'Dernière connexion', width: 170,
      accessor: (r) => formatDateHeure(r.derniere_connexion),
    },
    {
      id: 'date_creation', header: 'Créé le', width: 170,
      accessor: (r) => formatDateHeure(r.date_creation),
    },
    {
      // Épinglées à droite : à 1440 px le tableau dépasse, les gestes restent entiers.
      id: 'actions', header: '', width: 330, pinned: 'right', sortable: false, searchable: false, hideable: false,
      cell: (_v, row) => (
        <div className="flex flex-wrap items-center gap-1">
          {row.identifiant ? (
            <Button variant="outline" size="sm" disabled={busyId === row.id || !estAdmin}
                    onClick={() => renvoyer(row)}
                    aria-label={`Renvoyer les identifiants à ${row.email || row.client}`}>
              <Send /> Renvoyer les identifiants
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled={!!ouverture || !estAdmin}
                    loading={String(ouverture?.client) === String(row.client)}
                    onClick={() => provisionner(row)}>
              <KeyRound /> Ouvrir l'accès
            </Button>
          )}
          <Button variant="outline" size="sm" disabled={busyId === row.id || !estAdmin}
                  onClick={() => copierLien(row)}
                  aria-label={`Copier l'adresse de connexion pour ${row.email || row.client}`}>
            <Link2 /> Copier l'adresse de connexion
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Choisissez un client et ouvrez son accès : il reçoit par e-mail son
        identifiant et un mot de passe temporaire. Si l'e-mail ne part pas,
        l'écran le dit et propose de le renvoyer. L'interrupteur « Accès »
        ferme tout de suite l'espace du client, même s'il est connecté.
        {` ${MONTANTS}`}
        {!estAdmin && ' Ouvrir ou rouvrir un accès, renvoyer les identifiants et copier l\'adresse sont réservés à un administrateur ; vous pouvez fermer un accès.'}
      </p>

      <Card className="p-4">
        <Form onSubmit={(e) => { e.preventDefault(); creer() }}
              className="grid items-end gap-3 pb-0 sm:grid-cols-[2fr_auto]">
          <FormField label="Client">
            <Select value={clientChoisi ? String(clientChoisi) : '__none'}
                    onValueChange={(v) => setClientChoisi(v === '__none' ? '' : v)}>
              <SelectTrigger aria-label="Client" disabled={!!ouverture}><SelectValue placeholder="— Client —" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">— Client —</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>{designer(c)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <Button type="submit" disabled={!clientChoisi || !!ouverture} loading={!!ouverture}>
            <Plus /> {ouverture ? 'En cours…' : estAdmin ? 'Ouvrir un accès' : 'Ajouter ce client'}
          </Button>
        </Form>
        {ouverture && (
          <p role="status" className="mt-3 text-sm">
            {estAdmin ? 'Ouverture de l’accès' : 'Ajout'} de {nommer(ouverture)} en cours. Cela peut prendre quelques secondes.
          </p>
        )}
      </Card>

      {resultat && (
        <ResultatAcces resultat={resultat} busy={busyId === resultat.row.id}
                       onRenvoyer={renvoyer} onFermer={() => setResultat(null)} />
      )}

      <EtatChargementAdmin loading={loading} loadError={loadError} onRetry={load}
                           erreur="Les comptes portail n'ont pas pu être chargés. Réessayez.">
        {rows.length === 0 ? (
          <EmptyState title="Aucun compte portail"
                      description="Choisissez un client ci-dessus pour lui ouvrir son espace." />
        ) : (
          <DataTable data={rows} columns={columns} getRowId={(r) => r.id}
                     searchable={false} exportName="comptes-portail" emptyTitle="Aucun compte portail" />
        )}
      </EtatChargementAdmin>
    </div>
  )
}
