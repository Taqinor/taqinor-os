// SPL206, lot 7 — l'en-tête de la liste des devis et son panneau « Filtres ».
// En-tête : « N devis, X MAD TTC au total » de la vue AFFICHÉE (onglet et filtres compris), servi par
// `GET devis/onglets/` ; Exporter ; Nouveau devis. Sans ce total servi, il dit le compte connu et n'invente aucun montant.
// « Filtres » : tout ce que la maquette ne dessine pas et qui existait déjà — statut, versions remplacées, brouillons
// rangés, tri au téléphone, Liste / Board, vues enregistrées, impression, totaux par statut (T6), batterie (T16),
// devis qui expirent bientôt (T15).
import { useEffect, useRef } from 'react'
import { AlertTriangle, Download, FileText, Plus, Printer } from 'lucide-react'
import {
  Button, Segmented, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Spinner,
  Stat, StatusPill,
} from '../../../ui/index.js'
import importApi from '../../../api/importApi.js'
import ventesApi from '../../../api/ventesApi.js'
import ViewsManagerPopover from '../../../features/uxviews/ViewsManagerPopover'
import EnteteVentes from '../../../features/ventes/EnteteVentes'
import { STATUT_DEVIS_FILTRES } from '../../../features/ventes/devisStatuts.js'
import { formatMAD } from '../../../lib/format.js'
import { downloadBlobInGesture } from '../../../utils/downloadBlob.js'
import { lireToutesLesPages } from '../../../utils/fetchAllPages.js'
import { BasculeAffichage } from '../ElementsListeVentes'
import { DL_ECRAN, STATUT_DISPLAY } from './devisListConstants.js'
import { montantListe } from './ouEnEst.js'

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

function nomDeLaVue(n, brouillons) {
  if (brouillons === 'vieux') return n > 1 ? `${n} vieux brouillons` : `${n} vieux brouillon`
  if (brouillons === 'ranges') return `${n} brouillon${n > 1 ? 's' : ''} rangé${n > 1 ? 's' : ''}`
  return `${n} devis`
}

// T4-X9-015 — sans le total de la vue : le nombre de la LISTE (sa pagination), jamais celui de la synthèse, qui compte
// aussi les vieux brouillons cachés ; les versions remplacées sont nommées quand aucun filtre n'est posé.
function compteSansVue({ total, versionsRemplacees, remplaceesVisibles, filtreActif }) {
  if (versionsRemplacees <= 0 || filtreActif) return `${total} devis`
  const versions = `${pluriel(versionsRemplacees, 'version')} remplacée${versionsRemplacees > 1 ? 's' : ''}`
  return remplaceesVisibles ? `${total} devis dont ${versions}` : `${total} devis · ${versions}`
}

// Toute la vue filtrée, pas la page affichée : les numéros de ses devis sont relus avec les mêmes filtres.
async function idsDeLaVue({ requete, devis, nombre }) {
  if (!requete || nombre == null || nombre <= devis.length) return devis.map((d) => d.id)
  const filtres = Object.fromEntries(Object.entries(requete).filter(([cle]) => !['page', 'page_size'].includes(cle)))
  // parametres-requete: page, page_size, q, statut_effectif, actifs, auteurs, avec_exemple, brouillons, onglet, client, corriges_non_relus, tri
  return (await lireToutesLesPages((p) => ventesApi.getDevis({ ...filtres, ...p }))).map((d) => d.id)
}

export function DevisPageHeader({
  devis, nombreListe, requete, versionsRemplacees = 0, remplaceesVisibles = false, filtreActif = false, vue = null,
  vueEnLecture = false, brouillons = '', expiringSoon, loading, error, xlsxBusy, setXlsxBusy, openNew, peutExporter = true, peutCreer = true,
}) {
  // A4-19 — le devis d'exemple est à l'écran sans entrer dans aucun compte : on le dit.
  const exemples = devis.filter(d => d.reference?.startsWith('EXEMPLE-')).length
  const total = Math.max(0, (nombreListe ?? devis.length) - exemples)
  const nonComptes = exemples ? ` · ${exemples} devis d’exemple, non compté${exemples > 1 ? 's' : ''}` : ''
  let resume
  if (vue) {
    resume = (
      <span data-testid="devis-total-vue">
        {nomDeLaVue(vue.nombre, brouillons)},{' '}
        <span className="font-medium text-foreground" data-figure="total_vue">{montantListe(vue.total_ttc)}</span>
        {' '}TTC<span className="devis-au-total"> au total</span>
        {nonComptes}
        {/* La règle du total est écrite à côté de lui : la même que celle du montant en grand de chaque ligne. */}
        {vue.nombre > 0 && (
          <small className="devis-regle-total" title="À deux options : l’option signée, sinon celle que le document met en avant.">
            {' '}(somme des montants écrits en grand)
          </small>
        )}
      </span>
    )
  } else if (vueEnLecture || (loading && total === 0 && devis.length === 0)) {
    // Une autre vue se lit (m1) : ni les nombres de la vue d'avant, ni ceux de tous les devis.
    // Première page en cours de chargement : aucun compte connu — jamais « 0 devis ».
    resume = 'Chargement des devis…'
  } else {
    const portee = `${compteSansVue({ total, versionsRemplacees, remplaceesVisibles, filtreActif })}${nonComptes}`
    resume = expiringSoon.length > 0 ? `${portee} · ${expiringSoon.length} à relancer (validité ≤ 7 jours)` : portee
  }
  const exporter = () => {
    const pending = downloadBlobInGesture()
    setXlsxBusy(true)
    idsDeLaVue({ requete, devis, nombre: nombreListe })
      .then(ids => importApi.exportList('devis', ids))
      .then(r => pending.deliver(r.data, 'devis.xlsx'))
      .catch(() => { pending.win?.close() })
      .finally(() => setXlsxBusy(false))
  }
  return (
    <EnteteVentes
      icon={FileText}
      title="Devis"
      subtitle={resume}
      actions={(
        <>
          {peutExporter && (
            <Button variant="ghost" disabled={loading || !!error || xlsxBusy} onClick={exporter}
              title="Exporter en Excel tous les devis de la vue, filtres compris">
              {xlsxBusy ? <Spinner /> : <Download />} Exporter
            </Button>
          )}
          {peutCreer && (
            <Button variant={brouillons ? 'outline' : 'default'} onClick={openNew}><Plus /> Nouveau devis</Button>
          )}
        </>
      )}
    />
  )
}

const TRIS = [
  ['-date_creation', 'Créés récemment d’abord'], ['date_creation', 'Plus anciens d’abord'],
  ['client', 'Client, de A à Z'], ['-client', 'Client, de Z à A'],
  ['-total', 'Total, du plus grand au plus petit'], ['total', 'Total, du plus petit au plus grand'],
  ['-modification', 'Modifiés récemment d’abord'], ['modification', 'Pas touchés depuis le plus longtemps'],
]

function Synthese({ summary, chargement, echec, relire }) {
  if (echec) {
    return (
      <div className="flex flex-wrap items-center gap-2" role="status" data-testid="devis-synthese-echec">
        <span className="text-sm text-muted-foreground">
          Les totaux par statut n’ont pas pu être calculés — la liste reste à jour.
        </span>
        <Button type="button" size="sm" variant="outline" onClick={relire}>Réessayer</Button>
      </div>
    )
  }
  if (!summary && !chargement) return null
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"
        data-testid={summary ? undefined : 'devis-synthese-calcul'}>
        {Object.keys(STATUT_DISPLAY).map(key => (
          <Stat
            key={key}
            className="p-3 sm:p-3"
            // `normal-case` : la pastille garde sa casse d'origine dans le libellé en majuscules de Stat.
            label={<StatusPill status={key} label={STATUT_DISPLAY[key]} className="normal-case tracking-normal" />}
            value={summary ? (summary[key]?.count ?? 0) : '…'}
            hint={summary ? formatMAD(summary[key]?.total ?? 0) : 'Calcul des totaux…'}
          />
        ))}
      </div>
      {summary && (
        <p className="text-xs text-muted-foreground" data-testid="devis-synthese-portee">
          Tous vos devis, sans les versions remplacées, les vieux brouillons ni les brouillons rangés.
        </p>
      )}
    </>
  )
}

export default function DevisFiltres({
  id, ouvert = true, url, compteurs, summary, syntheseChargement, syntheseEchec, batteryInsight, expiringSoon,
  supersededCount, saveCurrentDevisView, vueDuRole = null, vuesEnLecture = false, relire,
}) {
  const { brouillons, showSuperseded, statutFilter, tri, viewMode, ecrire } = url
  const entre = (n) => (n == null ? '' : ` (${n})`) // un compteur pas encore lu n'est pas zéro
  // Une visite simple montre toute la liste : la dernière vue choisie ne revient pas seule (le sélecteur la rejoue au
  // chargement ; seul un clic l'applique ici). Seule la vue par défaut du RÔLE s'applique au chargement ; un lien ou
  // une adresse qui porte déjà un filtre, ou un geste fait avant elle, l'emporte.
  const clicEnCours = useRef(false)
  const touche = useRef(false)
  const initialeFaite = useRef(false)
  const auClic = () => {
    touche.current = true
    clicEnCours.current = true
    setTimeout(() => { clicEnCours.current = false })
  }
  const appliquerVue = (configuration) => { if (clicEnCours.current) url.appliquerVue(configuration) }
  const { filtree, appliquerVue: appliquerDansUrl } = url
  useEffect(() => {
    if (vuesEnLecture || initialeFaite.current) return
    initialeFaite.current = true
    if (vueDuRole && !touche.current && !filtree) appliquerDansUrl(vueDuRole.configuration)
  }, [vuesEnLecture, vueDuRole, filtree, appliquerDansUrl])
  return (
    <section id={id} hidden={!ouvert} className="devis-filtres" aria-label="Filtres et affichage"
      onClickCapture={auClic}>
      <div className="devis-filtres-ligne">
        <Segmented options={STATUT_DEVIS_FILTRES} value={statutFilter} onChange={url.changerStatut} size="sm"
          aria-label="Statut du devis" />
        {/* U7 — les révisions remplacées sont masquées par défaut. */}
        {supersededCount > 0 && (
          <Button type="button" variant="link" size="sm" onClick={() => ecrire({ remplacees: !showSuperseded })}>
            {showSuperseded
              ? `Masquer les versions remplacées (${supersededCount})`
              : `Voir les versions remplacées (${supersededCount})`}
          </Button>
        )}
        {brouillons !== 'vieux' && (
          <Button type="button" variant="link" size="sm" onClick={() => url.voirBrouillons('vieux')}>
            Vieux brouillons{entre(compteurs?.vieux_brouillons)}
          </Button>
        )}
        {brouillons !== 'ranges' && (
          <Button type="button" variant="link" size="sm" onClick={() => url.voirBrouillons('ranges')}>
            Rangés{entre(compteurs?.brouillons_ranges)}
          </Button>
        )}
      </div>
      <div className="devis-filtres-ligne">
        <Select value={tri || (brouillons ? 'modification' : '-date_creation')} onValueChange={(v) => ecrire({ tri: v })}>
          <SelectTrigger className="devis-filtres-tri" aria-label="Trier les devis"><SelectValue /></SelectTrigger>
          <SelectContent>
            {TRIS.map(([cle, libelle]) => <SelectItem key={cle} value={cle}>{libelle}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button type="button" variant="link" size="sm" onClick={saveCurrentDevisView}>
          ⭐ Enregistrer cette vue
        </Button>
        <ViewsManagerPopover ecran={DL_ECRAN} onApply={appliquerVue} />
        {/* VX80 — impression navigateur (feuille print.css), distincte du PDF du devis. */}
        <Button type="button" size="sm" variant="outline" onClick={() => window.print()}>
          <Printer /> Imprimer
        </Button>
        <BasculeAffichage viewMode={viewMode} setViewMode={(v) => ecrire({ vue: v === 'board' ? 'board' : null })}
          autreMode="board" autreLabel="Board" />
      </div>
      <Synthese summary={summary} chargement={syntheseChargement} echec={syntheseEchec} relire={relire} />
      {(batteryInsight.avec > 0 || batteryInsight.sans > 0) && (
        <p className="text-xs text-muted-foreground">
          Devis acceptés — option choisie :{' '}
          <span className="font-medium text-success">{batteryInsight.avec} avec batterie</span>
          {' · '}
          <span className="font-medium text-foreground">{batteryInsight.sans} sans batterie</span>
        </p>
      )}
      {expiringSoon.length > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <strong>{expiringSoon.length} devis expirant bientôt</strong> (validité ≤ 7 jours) :{' '}
            {expiringSoon.map(d => d.reference).join(', ')}.
          </div>
        </div>
      )}
    </section>
  )
}
