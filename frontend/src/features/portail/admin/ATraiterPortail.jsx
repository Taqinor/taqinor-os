import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Banknote, Link2, UserPlus, Wrench } from 'lucide-react'
import portailApi from '../../../api/portailApi'
import { formatDate, formatMAD } from '../../../lib/format'
import { Card, StatusPill } from '../../../ui'
import EtatChargementAdmin from './EtatChargementAdmin'
import { nomDuLien } from './liens'

/* MATIN-1 — le matin du responsable : ce que les clients attendent de lui, sur le premier écran
   du portail. Chaque ligne mène là où le geste se fait ; une partie interdite n'est pas montrée. */
const ADMIN = '/portail/administration?onglet='
// La commerciale a sa page, et pas les chantiers : chaque demande de ses clients mène à sa liste de liens.
const SES_LIENS = '/portail/liens-envoyes?onglet=liens-envoyes'
const INVITE = {
  en_attente: { tone: 'info', label: 'Pas encore inscrit' },
  expiree: { tone: 'neutral', label: 'Invitation expirée' },
  acceptee: { tone: 'success', label: 'Inscrit' },
}

const PARTIES = [
  {
    cle: 'virements', titre: 'Virements à vérifier en banque', Icone: Banknote, rien: 'Aucun virement à vérifier.',
    tout: `${ADMIN}paiements-facture`,
    ligne: (v) => ({
      id: v.id, qui: v.client_nom, quoi: `${formatMAD(v.montant)} virés le ${formatDate(v.date_virement)}, facture ${v.facture_reference}`,
      plus: [...v.corrections, `Reste dû : ${formatMAD(v.reste_du)}. ${v.recu ? '' : 'Aucun reçu joint.'}`.trim()],
      recu: v.recu,
      vers: `/ventes/factures?facture=${v.facture}`, geste: 'Ouvrir la facture',
    }),
  },
  {
    cle: 'liens', titre: 'Nouveaux liens demandés', Icone: Link2, rien: 'Aucun lien demandé.', tout: `${ADMIN}liens-envoyes`,
    ligne: (l) => ({
      id: `${l.type}-${l.id}`, qui: l.client_nom, quoi: nomDuLien(l), plus: [`Demandé le ${formatDate(l.demande_le)}`],
      pastille: l.annule ? { tone: 'warning', label: 'Chantier annulé : client à rappeler' } : null,
      vers: l.annule ? `/chantiers?id=${l.chantier}` : `${ADMIN}liens-envoyes`, geste: l.annule ? 'Voir le chantier' : 'Envoyer le lien',
    }),
  },
  {
    cle: 'pannes', titre: 'Problèmes signalés', Icone: Wrench, rien: 'Aucun problème en cours.', tout: `${ADMIN}activite`,
    ligne: (p) => ({
      id: `${p.lien}-${p.objet}-${p.depuis}`, qui: p.client_nom, quoi: p.objet, plus: [p.texte, `Signalé le ${formatDate(p.depuis)}`],
      pastille: !p.lien ? { tone: 'info', label: p.etat } : p.confie_a ? { tone: 'info', label: `${p.etat}, confié à ${p.confie_a}` } : { tone: 'warning', label: 'À confier' },
      vers: p.lien, geste: 'Ouvrir',
    }),
  },
  {
    cle: 'invites', titre: 'Collègues invités par vos clients, 30 derniers jours', Icone: UserPlus, rien: 'Aucune invitation.',
    tout: `${ADMIN}comptes`, information: true,
    ligne: (i) => ({
      id: `${i.email}-${i.depuis}`, qui: i.client_nom, quoi: i.email,
      plus: [`${i.role}, montants compris. ${i.etat === 'acceptee' ? 'Inscrit' : 'Invité'} le ${formatDate(i.depuis)}`],
      pastille: INVITE[i.etat],
    }),
  },
]
const MONTREES = 5

// Question U — elle lit les problèmes de ses clients ; l'équipe après-vente les traite.
const pourElle = (partie) => (partie.cle === 'pannes' ? { ...partie, tout: null, aide: "L'équipe après-vente s'en occupe. Cette liste vous prévient avant que votre client vous en parle." } : {
  ...partie, tout: SES_LIENS, ligne: (l) => ({ ...partie.ligne(l), vers: SES_LIENS, geste: l.annule ? 'Voir dans la liste' : 'Envoyer le lien' }),
})

function Partie({ partie, lignes }) {
  const { titre, Icone, rien, tout, ligne, information, aide } = partie
  const [ouverte, setOuverte] = useState(false)
  return (
    <Card className="flex min-w-0 flex-col gap-3 p-4" role="region" aria-label={titre}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold">
          <Icone size={17} aria-hidden="true" className="shrink-0" />
          {information ? titre : `${titre}\u00a0· ${lignes.length}`}
        </h2>
        {tout && (
          <Link to={tout} aria-label={`Tout voir : ${titre}`}
                className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium underline sm:min-h-0">Tout voir</Link>
        )}
      </div>
      {aide && lignes.length > 0 && <p className="text-sm text-muted-foreground">{aide}</p>}
      {lignes.length === 0 ? <p className="text-sm text-muted-foreground">{rien}</p> : (
        <ul className="flex flex-col divide-y divide-border">
          {lignes.slice(0, ouverte ? undefined : MONTREES).map(ligne).map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1 basis-60 text-sm">
                <p className="font-medium">{l.qui || 'Client sans nom'}</p>
                <p className="break-words">{l.quoi}</p>
                {l.plus.filter(Boolean).map((p) => <p key={p} className="line-clamp-2 break-words text-muted-foreground">{p}</p>)}
              </div>
              {l.pastille && <StatusPill {...l.pastille} />}
              {l.recu && (
                <a href={l.recu} target="_blank" rel="noreferrer" aria-label={`Voir le reçu : ${l.qui}, ${l.quoi}`}
                   className="inline-flex min-h-11 items-center text-sm font-medium underline sm:min-h-9">Voir le reçu</a>
              )}
              {l.vers && (
                <Link to={l.vers} aria-label={`${l.geste} : ${l.qui}, ${l.quoi}`}
                      className="inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm font-medium hover:bg-muted sm:min-h-9">{l.geste}</Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {lignes.length > MONTREES && (
        <button type="button" aria-expanded={ouverte} onClick={() => setOuverte((o) => !o)}
                className="min-h-11 self-start text-sm font-medium underline sm:min-h-0">
          {ouverte ? 'Montrer moins' : lignes.length - MONTREES === 1 ? 'Montrer la dernière' : `Montrer les ${lignes.length - MONTREES} autres`}
        </button>
      )}
    </Card>
  )
}

export default function ATraiterPortail({ commerciale = false }) {
  const [donnees, setDonnees] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const lire = () => portailApi.admin.aTraiter.lire()
    .then((r) => { setDonnees(r.data); setLoadError(false) })
    .catch(() => setLoadError(true))
    .finally(() => setLoading(false))
  useEffect(() => { lire() }, [])

  return (
    <EtatChargementAdmin loading={loading} loadError={loadError} onRetry={() => { setLoading(true); lire() }}
                         erreur="Ce qui attend n'a pas pu être chargé. Réessayez.">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {donnees && PARTIES.filter((p) => donnees[p.cle]).map((p) => <Partie key={p.cle} partie={commerciale ? pourElle(p) : p} lignes={donnees[p.cle]} />)}
      </div>
    </EtatChargementAdmin>
  )
}
