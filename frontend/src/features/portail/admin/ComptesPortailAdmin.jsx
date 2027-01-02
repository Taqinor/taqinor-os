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
import { useEffect, useState } from 'react'
import { formatDateTime } from '../../../lib/format'
import { Plus, KeyRound, Link2, RefreshCw, Send } from 'lucide-react'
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

// La personne telle que les confirmations la nomment.
const nommer = (row) => [row.client_nom, row.email].filter(Boolean).join(' — ') || 'ce client'

// PT-06 — ce qu'a donné l'ouverture (ou le renvoi) d'un accès, et la suite : reste
// à l'écran tant qu'on ne la ferme pas, contrairement au message qui passe.
function ResultatAcces({ resultat, busy, onRenvoyer, onFermer }) {
  const { row, username, adresse, envoye, detail } = resultat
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
    <Card className="flex flex-col gap-3 p-4" role={envoye ? 'status' : 'alert'}>
      <p className="font-medium">Accès de {nommer(row)}</p>
      <p className={`text-sm ${envoye ? '' : 'text-destructive'}`}>{detail}</p>
      <p className="break-words text-sm">
        Identifiant : <strong>{username}</strong>
        {adresse ? <><br />Adresse de connexion : <strong>{adresse}</strong></> : null}
      </p>
      {!envoye && (
        <p className="text-sm text-muted-foreground">
          Le mot de passe ne part que par e-mail : vérifiez l’adresse e-mail sur la fiche
          du client, puis renvoyez-le. L’adresse et l’identifiant peuvent se donner à la main.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {!envoye && (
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
    if (!clientChoisi) return
    try {
      await portailApi.admin.comptes.creer({ client: clientChoisi })
      setClientChoisi('')
      toast.success('Compte portail créé')
      load()
    } catch (e) {
      toast.error(
        e?.response?.data?.client
        ?? e?.response?.data?.non_field_errors?.[0]
        ?? e?.response?.data?.detail
        ?? 'Création impossible.',
      )
    }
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
      envoye: data?.email_envoye === true, detail: data?.detail ?? 'Accès provisionné',
    })
    load()
  }

  const provisionner = async (row) => {
    if (!(await confirm({
      title: `Ouvrir l'accès de ${nommer(row)} ?`,
      description: 'Son identifiant et un mot de passe temporaire partent aussitôt par e-mail à l’adresse de sa fiche.',
      confirmLabel: 'Ouvrir l’accès',
      destructive: false,
    }))) return
    setBusyId(row.id)
    try {
      montrer(row, (await portailApi.admin.comptes.provisionnerAcces(row.id)).data)
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Provisionnement impossible.')
    } finally {
      setBusyId(null)
    }
  }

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
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Renvoi impossible.')
    } finally {
      setBusyId(null)
    }
  }

  // AUD141 — l'adresse servie par le serveur (action journalisée) part
  // directement dans le presse-papiers. ZB-3 — c'est la page de l'espace client,
  // SANS jeton : aucun lien n'ouvre l'accès, le client entre avec les
  // identifiants envoyés par e-mail (« Provisionner l'accès »).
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
        : "Adresse de connexion copiée, mais aucun accès n'est encore ouvert pour ce client : commencez par « Provisionner l'accès ».")
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Adresse de connexion indisponible.')
    } finally {
      setBusyId(null)
    }
  }

  // PT-21 — l'effet est dit avant : la connexion du client, elle, ne change pas.
  const regenerer = async (row) => {
    if (!(await confirm({
      title: `Régénérer le jeton de ${nommer(row)} ?`,
      description: 'L\'ancien jeton cesse aussitôt de fonctionner : à faire si un ancien lien ou un ancien '
        + 'export est parti par erreur. Le client continue de se connecter avec son identifiant et son mot de passe.',
      confirmLabel: 'Régénérer',
    }))) return
    setBusyId(row.id)
    try {
      await portailApi.admin.comptes.regenererJeton(row.id)
      toast.success("Jeton régénéré — l'ancien jeton n'est plus valable")
      load()
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Régénération impossible.')
    } finally {
      setBusyId(null)
    }
  }

  const columns = [
    { id: 'client', header: 'Client', width: 160, accessor: (r) => r.client_nom || '—' },
    { id: 'email', header: 'Email', width: 200, accessor: (r) => r.email || '—' },
    // PT-06 — vide : aucun accès n'est encore ouvert pour ce client.
    { id: 'identifiant', header: 'Identifiant', width: 200, accessor: (r) => r.identifiant || 'Accès pas ouvert' },
    {
      // AUD141 — aperçu seul (4 derniers caractères, servi par le serveur) :
      // le jeton complet ne sort ni de la liste ni de l'export CSV.
      id: 'token', header: "Jeton d'accès", width: 140,
      cell: (_v, row) => <code className="text-xs">{row.token_apercu || '—'}</code>,
      exportValue: (row) => row.token_apercu || '',
    },
    {
      id: 'actif', header: 'Actif', width: 90, sortable: false,
      cell: (_v, row) => (
        <Switch checked={!!row.actif} disabled={busyId === row.id || (!row.actif && !estAdmin)}
                onCheckedChange={() => toggleActif(row)}
                aria-label={`${row.actif ? 'Révoquer' : 'Activer'} le compte ${row.email || row.client}`} />
      ),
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
            <Button variant="outline" size="sm" disabled={busyId === row.id}
                    onClick={() => provisionner(row)}>
              <KeyRound /> Provisionner l'accès
            </Button>
          )}
          <Button variant="outline" size="sm" disabled={busyId === row.id}
                  onClick={() => copierLien(row)}
                  aria-label={`Copier l'adresse de connexion pour ${row.email || row.client}`}>
            <Link2 /> Copier l'adresse de connexion
          </Button>
          <Button variant="outline" size="sm" disabled={busyId === row.id}
                  onClick={() => regenerer(row)}
                  aria-label={`Régénérer le jeton de ${row.email || row.client}`}>
            <RefreshCw /> Régénérer
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Pour donner son accès à un client : « Provisionner l'accès » crée son
        compte et lui envoie par e-mail son identifiant et un mot de passe
        temporaire (jamais affiché ici) ; si l'e-mail n'a pas pu partir, l'écran
        le dit et propose de le renvoyer. « Copier l'adresse de connexion » copie la page où il se
        connecte : elle n'ouvre rien à elle seule. Révoquer un compte (bascule
        Actif) ferme son accès immédiatement, y compris une session déjà
        ouverte.
      </p>

      <Card className="p-4">
        <Form onSubmit={(e) => { e.preventDefault(); creer() }}
              className="grid items-end gap-3 sm:grid-cols-[2fr_auto]">
          <FormField label="Client">
            <Select value={clientChoisi ? String(clientChoisi) : '__none'}
                    onValueChange={(v) => setClientChoisi(v === '__none' ? '' : v)}>
              <SelectTrigger aria-label="Client"><SelectValue placeholder="— Client —" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">— Client —</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>{c.nom}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <Button type="submit" disabled={!clientChoisi}><Plus /> Créer un compte</Button>
        </Form>
      </Card>

      {resultat && (
        <ResultatAcces resultat={resultat} busy={busyId === resultat.row.id}
                       onRenvoyer={renvoyer} onFermer={() => setResultat(null)} />
      )}

      <EtatChargementAdmin loading={loading} loadError={loadError} onRetry={load}
                           erreur="Les comptes portail n'ont pas pu être chargés. Réessayez.">
        {rows.length === 0 ? (
          <EmptyState title="Aucun compte portail"
                      description="Créez un compte pour un client ci-dessus." />
        ) : (
          <DataTable data={rows} columns={columns} getRowId={(r) => r.id}
                     searchable={false} exportName="comptes-portail" emptyTitle="Aucun compte portail" />
        )}
      </EtatChargementAdmin>
    </div>
  )
}
