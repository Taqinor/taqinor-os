// Contrôle du suivi, le détail : « À traiter en priorité » (les listes d'exceptions),
// le détail par étape, le premier contact, les résultats, « comment lire » et les
// squelettes (`LienLead`, partagé avec la liste du jour, vit ici).
import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Badge, Skeleton } from '../../../../ui'
import { useIsAdminOrResponsable } from '../../../../hooks/useHasPermission'
import { STAGE_LABELS } from '../../stages'
import { ADRESSE_CONTROLE } from '../libellesSuivi'
import {
  decimal, dontDecisionsAttendues, dontRappelsManuels, dureeAttente, jjmm, joursOuvres, libelleReponse, lignesLecture, nomType, nombre,
  noteJoursOuvres, phrasePremierContact, phraseReportee, phraseResultats, pl, repereDuType, seuil,
} from '../../../../pages/crm/controleSuiviTexte'
import TableauDefilant from '../../../../ui/TableauDefilant'
import { Forme } from './BandeauControle'

/** Lien vers la fiche du lead — même route que la ligne d'étape
 *  (`/crm/leads?lead=<id>`) ; un vrai lien (clic droit, nouvel onglet) qui
 *  navigue sans recharger sur un clic simple. */
export function LienLead({ leadId, nom, navigate }) {
  const href = `/crm/leads?lead=${leadId}`
  return (
    <a
      href={href}
      className="font-medium text-primary-text underline-offset-2 hover:underline"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0) return
        e.preventDefault()
        navigate(href)
      }}
    >
      {nom || `Lead ${leadId}`}
    </a>
  )
}

// ── Exceptions : « À traiter en priorité » ─────────────────────────────────
// Ordre = celui du contrat. `titre(seuils)` dit CE que la liste contient, avec les
// seuils servis (`seuils.tache_attente_jours`, `reports_min`, `premier_contact_heures`) ;
// `detail` dit ce qui rend la ligne exceptionnelle, avec les nombres servis par le
// serveur (jamais recalculés ici).
const LISTES = [
  {
    cle: 'en_retard',
    titre: () => 'En retard',
    tone: 'danger',
    reportee: true,
    // `jours_de_retard` = JOURS OUVRÉS (≥ 1), jamais des jours calendaires.
    detail: (l) => (l.jours_de_retard == null ? ''
      : `en retard de ${joursOuvres(l.jours_de_retard)}`),
  },
  {
    cle: 'taches_en_attente',
    titre: (seuils) => {
      const jours = seuil(seuils, 'tache_attente_jours')
      return jours === null ? 'Tâches en attente'
        : `Tâches en attente depuis ${joursOuvres(jours)} ou plus`
    },
    tone: 'warning',
    reportee: true,
    // `ouverte_depuis_jours` = JOURS OUVRÉS depuis la pose.
    detail: (l) => (l.ouverte_depuis_jours == null ? ''
      : `posée il y a ${joursOuvres(l.ouverte_depuis_jours)}`),
  },
  {
    cle: 'reports',
    // TOUTES les étapes ouvertes dont l'échéance a été repoussée, dès le premier report
    // (contrat) : une étape en retard qu'on reporte quitte « En retard », elle arrive ici.
    // Le seuil `reports_min` ne porte plus sur la liste mais sur le NIVEAU (« Comment lire »).
    titre: () => 'Reportées',
    tone: 'warning',
    detail: (l) => (l.nb_reports == null ? ''
      : `${nombre(l.nb_reports)} ${pl(l.nb_reports, 'report', 'reports')} — prévue à l'origine le ${jjmm(l.due_initial)}, reportée au ${jjmm(l.due_date)}`),
  },
  {
    cle: 'sans_prochaine_etape',
    titre: () => 'Fiches sans prochaine étape',
    tone: 'danger',
    // Ligne du contrat (`exemple_alerte`) : `stage` est une clé de STAGES.py,
    // dite avec le libellé FR des constantes du frontend (`features/crm/stages`,
    // miroir strict de STAGES.py) — jamais une liste écrite ici ; une clé que
    // ces constantes ne connaissent pas s'affiche telle quelle.
    etiquette: (l) => (l.stage ? (STAGE_LABELS[l.stage] ?? l.stage) : ''),
    detail: (l) => {
      if (l.depuis_jours == null) return ''
      if (l.depuis_jours === 0) return "sans étape depuis aujourd'hui"
      return `sans étape depuis ${nombre(l.depuis_jours)} ${pl(l.depuis_jours, 'jour', 'jours')}`
    },
    // Sous la liste, pour le responsable / l'admin SEULEMENT : la carte qui sait
    // remettre ces dossiers dans une cadence ne s'affiche que pour eux (elle se gate
    // elle-même), une commerciale ne verrait qu'un renvoi vers rien.
    aideResponsable: 'Pour les remettre en suivi : carte « Anciens leads à placer », plus bas.',
  },
  {
    // CADV88 (D-CADV-4) — une veille (Standby) dont la date est dépassée : le retard
    // est servi en JOURS OUVRÉS (`depuis_jours_ouvres`), jamais recalculé ici.
    cle: 'standby_echus',
    titre: () => 'Standby en retard',
    tone: 'warning',
    detail: (l) => (l.depuis_jours_ouvres == null ? ''
      : `en retard de ${joursOuvres(l.depuis_jours_ouvres)}`),
  },
  {
    cle: 'premier_contact_hors_delai',
    titre: (seuils) => {
      const heures = seuil(seuils, 'premier_contact_heures')
      // L5S-226 — la règle est dans le nom : la carte « SLA premier contact » compte, elle, toutes les heures.
      return heures === null ? 'Premier contact hors délai'
        : `Premier contact hors délai (${decimal(heures)} h, jours non ouvrés retirés)`
    },
    tone: 'danger',
    // Attente sur l'horloge du délai : « 27,5 h » sous 48 h, sinon « 4 jours ouvrés ».
    detail: (l) => (l.attend_depuis_heures == null ? ''
      : `attend depuis ${dureeAttente(l.attend_depuis_heures)}`),
  },
  {
    // L5S-056 — fiches passées au Froid par le suivi (date et raison SERVIES).
    cle: 'mises_au_froid',
    titre: () => 'Fiches passées au Froid',
    tone: 'warning',
    detail: (l) => [l.date ? `passée au Froid le ${jjmm(l.date)}` : '', l.raison?.trim() || 'raison non notée']
      .filter(Boolean).join(' — '),
  },
]

// Une liste sans entrée ci-dessus (les six sorts de la période) : l'échéance de l'étape, et c'est tout.
const LISTE_SIMPLE = { detail: (l) => (l.due_date ? `prévue le ${jjmm(l.due_date)}` : ''), reportee: true }
// D-SUIVI-29 — les fiches au Froid sans raison écrite, rangées avant que la raison soit demandée : montrées à part,
// pas une exception à traiter. Aucune raison n'est inventée ; une date absente se dit.
const AVANT_REGLE = {
  cle: 'froid_avant_regle',
  titre: () => 'Rangées avant la règle',
  tone: 'outline',
  detail: (l) => (l.date ? `au Froid depuis le ${jjmm(l.date)}` : 'date du passage au Froid inconnue'),
  aide: 'Au Froid depuis avant la règle qui demande une raison. À lire seulement.',
  // Ces fiches n'ont pas d'étape : la page des relances ne les montre pas.
  suite: { to: ADRESSE_CONTROLE, nom: 'le contrôle en page entière' },
}
const listeDe = (cle) => [...LISTES, AVANT_REGLE].find((l) => l.cle === cle) ?? { cle, ...LISTE_SIMPLE }

/** Le titre d'une liste d'exceptions, seuils servis compris. */
// eslint-disable-next-line react-refresh/only-export-components -- le titre vit avec la liste qu'il nomme
export const titreDeListe = (cle, seuils) => listeDe(cle).titre?.(seuils) ?? cle
/** L5S-226 — la règle SERVIE d'une liste, et ce qui la sépare de la carte « SLA premier contact » : les fiches que
 *  seule l'horloge calendaire met hors délai. Rien de servi : rien d'écrit. */
// eslint-disable-next-line react-refresh/only-export-components -- la règle vit avec la liste qu'elle explique
export const regleDeListe = (bloc) => {
  const n = bloc?.delai_calendaire_seul
  const ecart = n > 0 && `${nombre(n)} ${pl(n, 'autre fiche n’est', 'autres fiches ne sont')} hors délai qu’en comptant les jours non ouvrés : la carte « SLA premier contact » les compte.`
  return [bloc?.regle, ecart].filter(Boolean).join(' ')
}
/** La phrase qui explique une liste, quand elle en a une. */
// eslint-disable-next-line react-refresh/only-export-components -- la phrase vit avec la liste qu'elle explique
export const aideDeListe = (cle) => listeDe(cle).aide ?? ''

/** L5S-162 — la même ligne, dans la page entière du contrôle ; `children` : ses gestes. */
export function LigneDeListe({ cle, ligne, navigate, children }) {
  return <LigneException liste={listeDe(cle)} ligne={ligne} navigate={navigate}>{children}</LigneException>
}

function LigneException({ liste, ligne, navigate, children }) {
  const type = ligne.type_etape ? nomType(ligne.type_etape) : ''
  const etiquette = liste.etiquette ? liste.etiquette(ligne) : ''
  const meta = [
    type && type !== ligne.libelle ? type : '',
    liste.detail(ligne),
    liste.reportee && ligne.nb_reports >= 1
      ? `${phraseReportee(ligne.nb_reports)}${ligne.prevu_au_depart ? `, prévue au départ le ${jjmm(ligne.prevu_au_depart)}` : ''}` : '',
    ligne.owner_nom ? `Responsable : ${ligne.owner_nom}` : '',
  ].filter(Boolean).join(' · ')
  return (
    <li className={children ? 'cs-ctl-ligne' : 'rounded-md border border-border p-2 text-sm'} data-testid="controle-exception-ligne">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <LienLead leadId={ligne.lead} nom={ligne.lead_nom} navigate={navigate} />
        {ligne.libelle && <span>{ligne.libelle}</span>}
        {etiquette && <Badge tone="outline" data-testid="controle-ligne-etiquette">{etiquette}</Badge>}
        {ligne.est_tache && liste.cle !== 'taches_en_attente' && <Badge tone="primary">Tâche</Badge>}
      </div>
      {meta && <p className="mt-0.5 text-xs text-muted-foreground">{meta}</p>}
      {children}
    </li>
  )
}

const LIEN_RESTE = 'font-medium text-primary-text underline-offset-2 hover:underline'

function BlocException({
  liste, bloc, seuils, ouvert, onBasculer, navigate, aide = null,
}) {
  const id = useId()
  const lignes = bloc.lignes ?? []
  const reste = bloc.total - lignes.length
  const phraseReste = `et ${nombre(reste)} ${pl(reste, 'autre', 'autres')}`
  return (
    <div data-testid={`controle-exception-${liste.cle}`}>
      <h4 className="text-sm font-semibold">
        <button
          type="button" aria-expanded={ouvert} aria-controls={id} onClick={onBasculer}
          className="focus-ring flex w-full items-center gap-1.5 rounded-md py-1 text-left"
        >
          {ouvert
            ? <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
            : <ChevronRight className="size-4 shrink-0" aria-hidden="true" />}
          <span>{liste.titre(seuils)}</span>
          <Badge tone={liste.tone} data-testid={`controle-total-${liste.cle}`}>{nombre(bloc.total)}</Badge>
          {dontRappelsManuels(bloc.rappels_manuels) && (
            <span className="text-xs font-normal text-muted-foreground" data-testid={`controle-manuels-${liste.cle}`}>
              {dontRappelsManuels(bloc.rappels_manuels)}
            </span>
          )}
          {dontDecisionsAttendues(bloc.decisions_attendues) && (
            <span className="text-xs font-normal text-muted-foreground" data-testid={`controle-decisions-${liste.cle}`}>
              {dontDecisionsAttendues(bloc.decisions_attendues)}
            </span>
          )}
        </button>
      </h4>
      {ouvert && (
        <div id={id} className="mt-1 flex flex-col gap-1.5">
          <ul className="flex flex-col gap-1.5">
            {lignes.map((ligne) => (
              <LigneException
                key={`${ligne.etape ?? 'lead'}-${ligne.lead}`}
                liste={liste} ligne={ligne} navigate={navigate}
              />
            ))}
          </ul>
          {aide && (
            <p className="text-xs text-muted-foreground" data-testid={`controle-aide-${liste.cle}`}>{aide}</p>
          )}
          {reste > 0 && (
            <p className="text-xs text-muted-foreground" data-testid={`controle-reste-${liste.cle}`}>
              {liste.suite
                ? <Link to={liste.suite.to} className={LIEN_RESTE}>{phraseReste}</Link>
                : <Link to="/crm/relances" className={LIEN_RESTE}>{phraseReste}</Link>}
              {' '}— à retrouver dans {liste.suite?.nom ?? 'le suivi des relances'}.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export function Exceptions({ exceptions, seuils, navigate }) {
  // Ouverture par défaut : ouverte quand il y a des dossiers, masquée à 0 ;
  // un clic de l'utilisateur prend le pas sur ce défaut.
  const [surcharge, setSurcharge] = useState({})
  const estResponsable = useIsAdminOrResponsable()
  const presentes = LISTES.filter((l) => (exceptions?.[l.cle]?.total ?? 0) > 0)
  const avantRegle = exceptions?.[AVANT_REGLE.cle]
  const note = noteJoursOuvres({
    alerteJours: seuil(seuils, 'retard_alerte_jours'),
    listesRetard: presentes.some((l) => l.cle === 'en_retard' || l.cle === 'taches_en_attente'),
  })
  return (
    <section data-testid="controle-exceptions" className="flex flex-col gap-1.5">
      <h3 className="text-sm font-semibold">À traiter en priorité</h3>
      {presentes.length === 0 ? (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Forme glyphe="●" className="text-success-text" />
          Aucune exception
        </p>
      ) : (
        presentes.map((liste) => (
          <BlocException
            key={liste.cle} liste={liste} bloc={exceptions[liste.cle]} seuils={seuils}
            navigate={navigate}
            aide={regleDeListe(exceptions[liste.cle]) || (estResponsable ? (liste.aideResponsable ?? null) : null)}
            ouvert={surcharge[liste.cle] ?? true}
            onBasculer={() => setSurcharge((s) => ({ ...s, [liste.cle]: !(s[liste.cle] ?? true) }))}
          />
        ))
      )}
      {/* Les seuils des trois autres listes sont dans leurs titres ; celui de
          l'alerte n'a pas de liste à lui : il se lit ici, avec la règle du retard
          (jours OUVRÉS) dès qu'une liste de retard ou d'attente est affichée. */}
      {note && presentes.length > 0 && (
        <p className="text-xs text-muted-foreground" data-testid="controle-seuils">{note}</p>
      )}
      {/* Repliée au départ : elle s'ouvre pour lire, elle ne demande rien. */}
      {avantRegle?.total > 0 && (
        <BlocException
          liste={AVANT_REGLE} bloc={avantRegle} seuils={seuils} navigate={navigate} aide={AVANT_REGLE.aide}
          ouvert={surcharge[AVANT_REGLE.cle] ?? false}
          onBasculer={() => setSurcharge((s) => ({ ...s, [AVANT_REGLE.cle]: !(s[AVANT_REGLE.cle] ?? false) }))}
        />
      )}
    </section>
  )
}

// ── Détail par type d'étape ────────────────────────────────────────────────
export function DetailParEtape({ parType }) {
  const [ouvert, setOuvert] = useState(false)
  const id = useId()
  if (!parType || parType.length === 0) return null
  return (
    <section data-testid="controle-detail">
      <h3 className="text-sm font-semibold">
        <button
          type="button" aria-expanded={ouvert} aria-controls={id} onClick={() => setOuvert((o) => !o)}
          className="focus-ring flex items-center gap-1.5 rounded-md py-1 text-left"
        >
          {ouvert
            ? <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
            : <ChevronRight className="size-4 shrink-0" aria-hidden="true" />}
          Détail par étape
        </button>
      </h3>
      {ouvert && (
        <div id={id} className="mt-1 flex flex-col gap-1.5">
          <TableauDefilant enveloppe="overflow-x-auto" className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th scope="col" className="px-1 py-1 text-right font-medium sm:px-2">Dues</th>
                <th scope="col" className="px-1 py-1 text-right font-medium sm:px-2">À temps</th>
                <th scope="col" className="px-1 py-1 text-right font-medium sm:px-2">Traitées en retard</th>
                <th scope="col" className="px-1 py-1 text-right font-medium sm:px-2">Sautées</th>
                <th scope="col" className="px-1 py-1 text-right font-medium sm:px-2">Toujours en retard</th>
                <th scope="col" className="px-1 py-1 text-right font-medium sm:px-2">Reportées</th>
              </tr>
            </thead>
            {/* Un <tbody> par type : le nom de l'étape sur sa propre ligne pleine
                largeur (sept colonnes ne tiennent pas dans 375 px : le nom en
                colonne poussait le tableau à défiler de côté), puis la ligne des
                six chiffres, puis la ligne des réponses en pastilles. */}
            {parType.map((ligne) => {
              const nom = nomType(ligne.type_etape) || ligne.type_etape
              return (
                <tbody
                  key={ligne.type_etape} data-testid={`controle-type-${ligne.type_etape}`}
                  className="border-b border-border/50"
                >
                  <tr>
                    <th scope="row" colSpan={6} className="px-1 pb-0.5 pt-2 text-left font-normal sm:px-2">
                      <span className="font-medium">{nom}</span>
                      {ligne.est_tache && <Badge tone="primary" className="ml-1.5">Tâche</Badge>}
                      {repereDuType(ligne) && (
                        <span className="ml-1.5 tabular-nums text-muted-foreground" data-testid={`controle-repere-${ligne.type_etape}`}>
                          {repereDuType(ligne)}
                        </span>
                      )}
                    </th>
                  </tr>
                  <tr>
                    <td className="px-1 pb-1 text-right tabular-nums sm:px-2">{nombre(ligne.du)}</td>
                    <td className="px-1 pb-1 text-right tabular-nums sm:px-2">{nombre(ligne.a_temps)}</td>
                    <td className="px-1 pb-1 text-right tabular-nums sm:px-2">{nombre(ligne.en_retard)}</td>
                    <td className="px-1 pb-1 text-right tabular-nums sm:px-2">{nombre(ligne.sautees)}</td>
                    <td className="px-1 pb-1 text-right tabular-nums sm:px-2">{nombre(ligne.ouvert)}</td>
                    <td className="px-1 pb-1 text-right tabular-nums sm:px-2">{nombre(ligne.reportees)}</td>
                  </tr>
                  {ligne.reponses?.length > 0 && (
                    <tr>
                      <td colSpan={6} className="px-1 pb-1.5 sm:px-2">
                        <ul className="flex flex-wrap gap-1" aria-label={`Réponses — ${nom}`}>
                          {ligne.reponses.map((r) => (
                            <li key={r.cle}>
                              <Badge tone="outline" className="whitespace-nowrap">
                                {`${libelleReponse(ligne.type_etape, r.cle)} ${nombre(r.n)}`}
                              </Badge>
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  )}
                </tbody>
              )
            })}
          </TableauDefilant>
          <p className="text-xs text-muted-foreground">
            Traitées en retard : faites après leur jour ; toujours en retard : pas encore faites alors que leur jour est passé ; reportées : décalées au moins une fois.
          </p>
        </div>
      )}
    </section>
  )
}

// ── Premier contact et résultats ───────────────────────────────────────────
export function PremierContactEtResultats({ donnees }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <section className="rounded-lg border border-border p-3" data-testid="controle-premier-contact">
        <h3 className="text-sm font-semibold">Premier contact</h3>
        <p className="mt-1 text-sm text-muted-foreground">{phrasePremierContact(donnees.premier_contact)}</p>
      </section>
      <section className="rounded-lg border border-border p-3" data-testid="controle-resultats">
        <h3 className="text-sm font-semibold">Résultats de la période</h3>
        <p className="mt-1 text-sm text-muted-foreground">{phraseResultats(donnees.resultats)}</p>
      </section>
    </div>
  )
}

// ── Comment lire ce bloc ───────────────────────────────────────────────────
/** Un dépliant discret, fermé par défaut, en bas du détail : ce que veulent dire les mots
 *  du bloc. Les phrases (et les seuils SERVIS qu'elles citent) viennent de `lignesLecture`. */
export function CommentLire({ seuils }) {
  const [ouvert, setOuvert] = useState(false)
  const id = useId()
  const lignes = lignesLecture(seuils)
  return (
    <section data-testid="controle-comment-lire">
      <h3 className="text-xs font-medium text-muted-foreground">
        <button
          type="button" aria-expanded={ouvert} aria-controls={id} onClick={() => setOuvert((o) => !o)}
          className="focus-ring flex items-center gap-1.5 rounded-md py-1 text-left hover:text-foreground"
        >
          {ouvert
            ? <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
            : <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />}
          Comment lire ce bloc
        </button>
      </h3>
      {ouvert && (
        <ul id={id} className="mt-1 flex flex-col gap-1 text-xs text-muted-foreground">
          {lignes.map((ligne) => (
            <li key={ligne.cle} data-testid={`controle-lecture-${ligne.cle}`}>
              {ligne.terme && <span className="font-medium text-foreground">{ligne.terme} : </span>}
              {ligne.texte}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Le bandeau qui arrive : le verdict et la phrase de la période (même hauteur). */
export function Squelette() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" data-testid="controle-squelette">
      <span className="sr-only" role="status">Chargement du contrôle du suivi…</span>
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  )
}

/** Le détail qui arrive (frise et listes) — seulement quand le détail est déplié. */
export function SqueletteDetail() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true" data-testid="controle-squelette-detail">
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: 14 }).map((unused, i) => <Skeleton key={i} className="h-14" />)}
      </div>
      <Skeleton className="h-16 w-full" />
    </div>
  )
}
