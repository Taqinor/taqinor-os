import { createElement, useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Anchor, Cable, Check, FileText, Package, Printer, Search, Server, ShoppingCart, SolarPanel, Truck, Zap } from 'lucide-react'
import installationsApi from '../../../api/installationsApi'
import useDocumentTitle from '../../../hooks/useDocumentTitle'
import { useCadrePlein } from '../coque/contexteCoque'
import { AJourModule, ChampRechercheModule, DansEnteteModule } from '../coque/EnteteModule'
import { usePermissionAchats } from '../../stock/useVoitPrixAchat'
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../../ui'
import { GestePlanifier } from '../../../pages/installations/PlanificationPage'

/* ACHT1321 — vue « Matériel » de tous les chantiers (maquette Materiel.dc.html,
   contrat contract_samples/chantiers_materiel.json). AUCUN prix : seules des
   quantités et des noms sont rendus. Un chantier sans nomenclature n'est jamais
   « complet ». « Préparer la commande » / « Commander les manques » = le geste
   existant `commander-besoin` (bons fournisseur en BROUILLON, relus avant envoi),
   réservé au droit `achats_commander`. `Coque` est passée par module.config :
   elle porte le rail, dont le badge lit `manques_a_commander.chantiers`. */

const Passe = ({ children }) => children
const jour = (iso, o) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'UTC', ...o })
const maj = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const minus = (s) => (/^[A-ZÀ-Ý][a-zà-ÿ]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s)
// lot 2 — l'unité s'accorde avec la quantité : « unité » servie en toutes
// lettres prend le pluriel (2 et plus) ; un article vendu « (au mètre) » se
// compte en mètres (« 20 m de câble »), la mention quitte alors la désignation.
// Le code « u » reste omis. Seules la quantité, l'unité et la désignation
// SERVIES sont lues : rien n'est deviné d'ailleurs.
const AU_METRE = /\s*\((?:au|le|par) m[eè]tre\)\s*$/i
const EN_LETTRES = new Set(['unité', 'unite', 'unités', 'unites'])
const mesure = (l) => {
  const auMetre = AU_METRE.test(l.designation ?? '')
  const designation = auMetre ? l.designation.replace(AU_METRE, '') : (l.designation ?? '')
  const code = String(l.unite ?? '').trim()
  const lettres = EN_LETTRES.has(code.toLowerCase())
  if (auMetre && (!code || code === 'u' || lettres)) return { unite: 'm', designation }
  if (!code || code === 'u') return { unite: '', designation }
  if (lettres) return { unite: Math.abs(Number(l.quantite)) >= 2 ? 'unités' : 'unité', designation }
  return { unite: code, designation }
}
const unite = (l) => { const u = mesure(l).unite; return u ? ` ${u}` : '' }
const de = (l) => (unite(l) ? (/^[aeiouyéèêh]/i.test(mesure(l).designation) ? 'd’' : 'de ') : '')
const deLigne = (l) => `${l.quantite}${unite(l)} ${de(l)}${minus(mesure(l).designation)}`
const plur = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`
const fiche = (id) => `/chantiers?id=${id}`
const filtre = (q, ...champs) => !q || champs.some((c) => String(c ?? '').toLowerCase().includes(q))

const PASTILLE = {
  complet: { libelle: 'Complet', Icone: Check },
  a_commander: { libelle: 'À commander' },
  en_route: { libelle: 'En route', Icone: Truck },
  sans_nomenclature: { libelle: 'À renseigner', Icone: FileText },
}
/* Un bouton fait ce que dit son libellé. « Commander les manques » n'a pas de
   bouton sur la ligne (maquette : la pastille seule) : le bouton or de « À
   commander maintenant » ouvre « Préparer la commande ». Aucune liste de
   chargement par chantier n'est servie : le geste dit « Ouvrir la fiche ».
   « Fixer la date » / « Replanifier » ouvrent le dialogue « Planifier la pose »
   de ce chantier (GestePlanifier, celui du planning). */
const GESTES = {
  commander_manques: { aucun: true },
  imprimer_chargement: { libelle: 'Ouvrir la fiche', fiche: true },
  donner_nouvelles: { libelle: 'Donner des nouvelles', fiche: true },
  voir_demande: { libelle: 'Voir la demande', fiche: true },
  fixer_reception: { libelle: 'Fixer la réception', fiche: true },
  fixer_date_pose: { libelle: 'Fixer la date', planifier: true },
  replanifier_prevenir: { libelle: 'Replanifier', planifier: true },
  ouvrir_planning: { libelle: 'Ouvrir le planning', to: '/planification' },
}
/* Icône par famille d'article, d'après sa désignation ; à défaut, la boîte. */
const ICONES = [[/c[âa]ble|fil\b/i, Cable], [/coffret|tableau|armoire/i, Server], [/crochet|rail|fixation|support/i, Anchor], [/panneau|module/i, SolarPanel], [/onduleur|micro.?ond|batterie/i, Zap]]
const iconeArticle = (designation) => (ICONES.find(([re]) => re.test(designation ?? ''))?.[1] ?? Package)

function Pastille({ etat, libelle }) {
  const p = PASTILLE[etat] ?? (libelle ? { libelle } : null)
  if (!p) return <span className="mat-pastille mat-pastille--vide" />
  return <span className={`mat-pastille mat-pastille--${etat}`}>{p.Icone ? <p.Icone size={12} aria-hidden="true" /> : <span className="mat-point" aria-hidden="true" />}{p.libelle}</span>
}

function Jauge({ fait, total, suffixe, etat, libelle }) {
  if (!Number.isInteger(fait) || !Number.isInteger(total) || total <= 0) return <div className="mat-jauge mat-jauge--vide">à renseigner</div>
  return (
    <div className="mat-jauge">
      <div><strong>{fait} / {total}</strong><span>{suffixe}</span></div>
      <div className="mat-jauge__fond" role="img" aria-label={libelle}><div className={`mat-jauge__plein mat-jauge__plein--${etat}`} style={{ width: `${Math.round((fait / total) * 100)}%` }} /></div>
    </div>
  )
}

function Tuile({ c }) {
  if (c.date_pose) return <div className="mat-tuile"><span>{maj(jour(c.date_pose, { weekday: 'short' }))}</span><strong>{jour(c.date_pose, { day: 'numeric' })}</strong></div>
  if (c.etat === 'en_route' && c.livraison_prevue) return <div className="mat-tuile mat-tuile--liv"><span>liv.</span><strong>{jour(c.livraison_prevue, { day: 'numeric' })}</strong></div>
  return <div className="mat-tuile mat-tuile--libre"><span>date</span><b>à fixer</b></div>
}

function Geste({ c, onFait }) {
  const g = GESTES[c.geste]
  if (!g || g.aucun) return <span className="mat-geste mat-geste--vide" />
  if (g.planifier) return <GestePlanifier cible={{ installation_id: c.installation_id, reference: c.reference, client: c.client }} libelle={g.libelle} className="mat-geste" onFait={onFait} />
  return <Link className="mat-geste" to={g.fiche ? fiche(c.installation_id) : g.to}>{g.libelle}</Link>
}

function LigneChantier({ c, onFait }) {
  const sansListe = c.etat === 'sans_nomenclature'
  const detail = [c.equipe || 'équipe à choisir', c.note].filter(Boolean).join(' · ')
  return (
    <li className="mat-ligne">
      <Tuile c={c} />
      <div className="mat-ligne__texte">
        <div><Link to={fiche(c.installation_id)}>{c.client}{c.ville ? ` — ${c.ville}` : ''}</Link><span title={detail}>{detail}</span></div>
        {c.manque?.length > 0 && !sansListe
          ? <p title={`Manque : ${c.manque.map(deLigne).join(', ')}`}><strong className="mat-manque">Manque :</strong> {c.manque.map(deLigne).join(', ')}</p>
          : <p>{sansListe ? 'Nomenclature vide : à renseigner' : c.ligne_etat}</p>}
      </div>
      {sansListe ? <div className="mat-jauge mat-jauge--vide">à renseigner</div> : (
        <Jauge fait={c.articles_ok} total={c.articles_total} suffixe="articles" etat={c.etat} libelle={`${c.articles_ok} articles sur ${c.articles_total} prêts`} />
      )}
      <Pastille etat={c.etat} />
      <Geste c={c} onFait={onFait} />
    </li>
  )
}

/* NEUF-5 — sans pose ce jour-là, la tuile dit LA date de pose servie
   (`date_pose`) ; « à dater » seulement quand aucune pose n'est datée. */
function TuileEnPose({ p }) {
  if (Number.isInteger(p.jour) && Number.isInteger(p.jours_total)) return <><span>jour</span><strong>{p.jour}<small> / {p.jours_total}</small></strong></>
  if (!p.date_pose) return <><span>jour</span><b>à dater</b></>
  return <><span>pose</span><strong>{jour(p.date_pose, { day: 'numeric' })}<small> {jour(p.date_pose, { month: 'short' })}</small></strong></>
}

function LigneEnPose({ p }) {
  const s = p.series
  return (
    <li className="mat-ligne">
      <div className="mat-tuile mat-tuile--pose"><TuileEnPose p={p} /></div>
      <div className="mat-ligne__texte">
        <div><Link to={fiche(p.installation_id)}>{p.client}{p.ville ? ` — ${p.ville}` : ''}</Link><span>{p.equipe || 'équipe à choisir'}</span></div>
        {p.demande?.libelle && <p>{p.demande.libelle}</p>}
      </div>
      <Jauge fait={s?.releves} total={s?.attendues} etat="pose" suffixe={`posés${Number.isInteger(p.pourcentage) ? ` · ${p.pourcentage} %` : ''}`} libelle={`${s?.releves} panneaux posés sur ${s?.attendues}`} />
      {p.demande ? <Pastille etat="demande" libelle="Demande" /> : <span className="mat-pastille mat-pastille--vide" />}
      {p.demande ? <Link className="mat-geste" to={fiche(p.installation_id)}>Voir la demande</Link> : <span className="mat-geste mat-geste--vide" />}
    </li>
  )
}

function Compte({ titre, nombre, un, plusieurs, alerte, pied }) {
  return (
    <section className="mat-carte mat-compte" aria-label={titre}>
      <span className="mat-compte__titre">{titre}</span>
      <div><strong className={alerte && nombre > 0 ? 'mat-alerte' : undefined}>{nombre}</strong><span>{nombre > 1 ? plusieurs : un}</span></div>
      {pied && <p>{pied}</p>}
    </section>
  )
}

function DialogueCommande({ commande, onFermer, onFait }) {
  /* Sans lignes connues : `commander-besoin` sans `produits` prend tous les
     manques du chantier (même geste serveur). */
  const [envoi, setEnvoi] = useState(false)
  const [bilan, setBilan] = useState(null)
  const lancer = async () => {
    setEnvoi(true)
    const bons = []; const refus = []
    for (const c of commande) {
      try {
        const r = await installationsApi.commanderBesoin(c.installation_id, c.lignes.length ? { produits: c.lignes.map((l) => l.produit_id) } : {})
        bons.push(...(r.data?.bons_commande ?? []))
      } catch (e) { refus.push(`${c.client} : ${e?.response?.data?.detail || 'bons de commande non créés.'}`) }
    }
    setEnvoi(false); setBilan({ bons, refus }); onFait()
  }
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFermer() }}>
      <DialogContent className="chantiers-v2 ch-dialogue">
        <DialogHeader>
          <DialogTitle>Préparer la commande</DialogTitle>
          <DialogDescription>Un bon de commande en brouillon par fournisseur. Vous relisez la commande avant tout envoi au fournisseur.</DialogDescription>
        </DialogHeader>
        {bilan ? (
          <div role="status" className="mat-bilan">
            <p>{plur(bilan.bons.length, 'bon de commande créé en brouillon', 'bons de commande créés en brouillon')}</p>
            <ul>{bilan.bons.map((b) => <li key={b.id}><Link to="/stock/bons-commande-fournisseur" state={{ ouvrirBcfId: b.id }}>{b.reference}</Link> — {b.fournisseur_nom ?? 'fournisseur à choisir'}</li>)}</ul>
            {bilan.refus.map((m) => <p key={m} role="alert">{m}</p>)}
          </div>
        ) : (
          <ul className="mat-bilan">{commande.map((c) => <li key={c.installation_id}><strong>{c.client}</strong> : {c.lignes.length ? c.lignes.map((l) => l.designation).join(', ') : 'tous les articles manquants du chantier'}</li>)}</ul>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onFermer}>{bilan ? 'Fermer' : 'Annuler'}</Button>
          {!bilan && <Button className="ch-dialogue__action" onClick={lancer} loading={envoi}>Créer les bons en brouillon</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* Manques regroupés par chantier, pour l'appel `commander-besoin` de chacun. */
function parChantier(articles, seul) {
  const m = new Map()
  articles.forEach((a) => (a.chantiers ?? []).forEach((c) => {
    if (seul && c.installation_id !== seul) return
    if (!m.has(c.installation_id)) m.set(c.installation_id, { installation_id: c.installation_id, client: c.client, lignes: [] })
    m.get(c.installation_id).lignes.push(a)
  }))
  return [...m.values()]
}

/* « Commander les manques » d'un chantier, hors de cet écran (Aujourd'hui) :
   ouvre le MÊME dialogue « Préparer la commande ». Sans le droit d'acheter, le
   geste mène à la vue Matériel et le dit. */
export function GesteCommander({ installationId, client, libelle = 'Commander les manques', className, onFait }) {
  const peut = usePermissionAchats('achats_commander')
  const [commande, setCommande] = useState(null)
  if (!peut) return <Link to="/chantiers/materiel" className={className}>Voir les manques</Link>
  const seul = [{ installation_id: installationId, client, lignes: [] }]
  const ouvrir = () => installationsApi.getChantiersMateriel()
    .then((r) => { const c = parChantier(r.data?.a_commander ?? [], installationId); setCommande(c.length ? c : seul) })
    .catch(() => setCommande(seul))
  return (<>
    <button type="button" className={className} onClick={ouvrir}>{libelle}</button>
    {commande && <DialogueCommande commande={commande} onFermer={() => setCommande(null)} onFait={() => onFait?.()} />}
  </>)
}

/* L5 coque-cadre — en plein cadre, l'en-tête du module porte titre et date ; la
   recherche de l'écran et son « à jour » y passent (portail), une seule fois. */
function EnteteMateriel({ date, q, setQ, a, sansRecherche = false }) {
  const plein = useCadrePlein()
  // Réponse réduite (`{date, a_charger}`) : la recherche ne filtrerait rien, elle n'est pas posée.
  const libelle = 'Rechercher un article, un chantier ou un fournisseur'
  const heure = a ? a.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : null
  if (plein) {
    return (<>
      <h1 className="sr-only">Matériel</h1>
      <DansEnteteModule>
        {!sansRecherche && <ChampRechercheModule libelle={libelle} placeholder="Article, chantier ou fournisseur" valeur={q} onChange={setQ} />}
        <AJourModule heure={heure} />
      </DansEnteteModule>
    </>)
  }
  const recherche = !sansRecherche && <label className="mat-recherche"><Search size={18} aria-hidden="true" /><input type="search" aria-label={libelle} placeholder="Article, chantier ou fournisseur" value={q} onChange={(e) => setQ(e.target.value)} /></label>
  const ajour = a && <span className="mat-ajour"><Check size={16} aria-hidden="true" />Tout est à jour · {heure}</span>
  return (
    <header className="mat-entete">
      <h1>Matériel</h1>
      {date && <span>{maj(jour(date, { weekday: 'long', day: 'numeric', month: 'long' }))}</span>}
      {recherche}
      {ajour}
    </header>
  )
}

/* « À charger demain matin » : seule partie servie à un lecteur sans droit
   d'approvisionnement (technicien, commercial : `{date, a_charger}`).
   ACHT1403 écart 2 (lot 3, contrat ACHT1513) : une entrée par équipe et par
   chantier qui SORT demain, la même lecture que le Planning. Une sortie sans
   liste préparée (`lignes` vide) est dite « liste de chargement à préparer »,
   avec ce que le serveur sert de la journée (« Pose, jour 4 sur 4 ») ; rien
   n'est déduit ici. Pose datée sans équipe (`equipe` nul) : « équipe à
   choisir », comme dans la liste. `equipes` vide = personne ne sort demain. */
const sortie = (e) => [e.type_libelle, Number.isInteger(e.jour_rang) && Number.isInteger(e.jour_total) ? `jour ${e.jour_rang} sur ${e.jour_total}` : null].filter(Boolean).join(', ')
function SectionCharger({ a_charger }) {
  if (!a_charger) return null
  const equipes = a_charger.equipes ?? []
  const aImprimer = equipes.some((e) => e.lignes?.length > 0)
  return (
    <section className="mat-carte mat-charger" aria-label="À charger demain matin">
      <div className="mat-titre"><h2>À charger demain matin</h2><span>{jour(a_charger.jour, { weekday: 'short', day: 'numeric' })}</span></div>
      {equipes.length === 0 ? <p className="mat-vide">Aucune équipe ne sort demain.</p> : equipes.map((e) => (
        <div key={`${e.equipe_id}-${e.installation_id ?? e.chantier}-${e.intervention_id}`} className="mat-equipe"><span className="mat-initiale" aria-hidden="true">{e.initiale || '?'}</span>
          <div><strong>{e.equipe || 'équipe à choisir'} · {e.chantier}</strong>
            {e.lignes?.length > 0
              ? <span>{e.lignes.map((l, i) => <span key={l.designation}>{i > 0 && ' · '}<b>{l.quantite}</b>{unite(l)} {de(l)}{minus(mesure(l).designation)}</span>)}</span>
              : <span className="mat-equipe__a-preparer">{[sortie(e), 'liste de chargement à préparer'].filter(Boolean).join(' · ')}</span>}</div></div>
      ))}
      {aImprimer && <button type="button" className="mat-geste mat-geste--large" onClick={() => window.print()}><Printer size={17} aria-hidden="true" />Imprimer la liste de chargement</button>}
    </section>
  )
}

/* CRITIQUE I6 — le serveur plafonne les chantiers évalués : on le dit, les
   comptes ci-dessous portent alors sur les chantiers servis seulement. */
function phraseTronque(tr) {
  if (!tr) return null
  const morceaux = []
  if (tr.a_venir_total > tr.a_venir_servis) morceaux.push(`${tr.a_venir_servis} chantiers à venir sur ${tr.a_venir_total}`)
  if (tr.en_pose_total > tr.en_pose_servis) morceaux.push(`${tr.en_pose_servis} chantiers en pose sur ${tr.en_pose_total}`)
  if (!morceaux.length) return null
  return `Liste limitée à ${morceaux.join(' et ')} (les poses les plus proches) : les comptes portent sur ces chantiers.`
}

export default function MaterielChantiers(props) {
  const Coque = props.Coque ?? Passe
  useDocumentTitle('Chantiers — Matériel')
  const peutAcheter = usePermissionAchats('achats_commander')
  const [etat, setEtat] = useState({ data: null, erreur: null, a: null })
  const [q, setQ] = useState('')
  const [commande, setCommande] = useState(null)
  const charger = useCallback(() => installationsApi.getChantiersMateriel()
    .then((r) => setEtat({ data: r.data, erreur: null, a: new Date() }))
    .catch((e) => setEtat((s) => ({ ...s, erreur: e?.response?.data?.detail || 'Le matériel des chantiers n’a pas pu être chargé.' }))), [])
  useEffect(() => { charger() }, [charger])

  const d = etat.data
  const t = q.trim().toLowerCase()
  const chantiers = (d?.chantiers ?? []).filter((c) => filtre(t, c.client, c.ville, c.reference, ...(c.manque ?? []).map((l) => l.designation)))
  const enPose = (d?.deja_sur_chantier ?? []).filter((p) => filtre(t, p.client, p.ville, p.reference))
  const aCommander = (d?.a_commander ?? []).filter((a) => filtre(t, a.designation, a.fournisseur_nom, ...(a.chantiers ?? []).map((c) => c.client)))
  const p7 = d?.poses_7_jours
  /* Le compteur du bouton or compte ce qui est listé (après recherche), et le
     dialogue reprend exactement ces articles. */
  const nbArticles = aCommander.length
  const ouvrir = () => setCommande(parChantier(aCommander))

  return (
    <Coque badgeMateriel={d?.manques_a_commander?.chantiers ?? null}>
      <div className="mat">
        <EnteteMateriel date={d?.date} q={q} setQ={setQ} a={etat.erreur ? null : etat.a} sansRecherche={Boolean(d && !d.poses_7_jours)} />
        {etat.erreur && <p role="alert" className="mat-erreur">{etat.erreur} <button type="button" className="mat-geste" onClick={charger}>Réessayer</button></p>}
        {!d && !etat.erreur && <p role="status" className="mat-carte">Chargement du matériel des chantiers…</p>}
        {d && !d.poses_7_jours && (<>
          <p role="note" className="mat-note">Vous voyez le chargement du lendemain ; le reste du matériel est réservé aux personnes qui gèrent l’approvisionnement.</p>
          <SectionCharger a_charger={d.a_charger} />
        </>)}
        {d && d.poses_7_jours && (<>
          <div className="mat-rangee">
            {/* ACHT1403 écart 3 (lot 3) : la phrase tient sur UNE ligne dans les 500 px
                de la maquette. « complets » est le mot des pastilles de jour juste
                dessous ; jamais « prêt » (NEUF-4 : mot des chantiers prêts à poser). */}
            <section className="mat-sept" aria-label="Poses des 7 prochains jours">
              <span>Poses des 7 prochains jours</span>
              {p7.jours > 0 ? (
                <div className="mat-sept__total"><strong>{p7.jours}</strong><span>{p7.jours > 1 ? 'jours' : 'jour'} où une pose commence : <b>{plur(p7.prets, 'complet', 'complets')}</b> et <b className="mat-sept__manque">{p7.avec_manque} avec un manque</b></span></div>
              ) : <p className="mat-sept__total">Aucune pose prévue dans les 7 prochains jours.</p>}
              <ul>{p7.par_jour.map((j) => (
                <li key={j.date} className={`mat-sept__jour mat-sept__jour--${j.etat}`}><strong>{maj(jour(j.date, { weekday: 'short' }))} {jour(j.date, { day: 'numeric' })}</strong><span>{j.etat === 'pret' ? <Check size={12} aria-hidden="true" /> : <b aria-hidden="true">!</b>}{j.etat === 'pret' ? 'complet' : 'manque'}</span></li>
              ))}</ul>
            </section>
            <Compte titre="Complets" nombre={d.complets.nombre} un="chantier" plusieurs="chantiers" pied={d.complets.chantiers.length > 0 && <><Check size={14} aria-hidden="true" className="mat-ok" />{d.complets.chantiers.map((c) => c.client).join(', ')}</>} />
            <Compte titre="En attente de livraison" nombre={d.en_attente_livraison.nombre} un="chantier" plusieurs="chantiers" pied={d.en_attente_livraison.chantiers.length > 0 && <><Truck size={15} aria-hidden="true" className="mat-or" />{d.en_attente_livraison.chantiers.map((c) => `${c.client}${c.livraison_prevue ? `, arrive le ${jour(c.livraison_prevue, { day: 'numeric' })}` : ', livraison à renseigner'}`).join(' · ')}</>} />
            <Compte titre="Manques à commander" nombre={d.manques_a_commander.articles} un="article" plusieurs="articles" alerte pied={d.manques_a_commander.par_chantier.length > 0 && <><span className="mat-point" aria-hidden="true" />{d.manques_a_commander.par_chantier.map((c) => `${c.articles} ${c.client}`).join(' · ')}</>} />
          </div>
          <div className="mat-rangee mat-rangee--bas">
            <section className="mat-carte mat-liste" aria-label="Par chantier, dans l'ordre des poses">
              <div className="mat-titre"><h2>Par chantier, dans l&apos;ordre des poses</h2><span>{t ? `${chantiers.length} à venir, ${enPose.length} sur le chantier, selon la recherche` : `${d.chantiers.length} à venir, ${d.deja_sur_chantier.length} sur le chantier`}</span></div>
              {/* ACHT1403 (Materiel-N3) : la limite de la liste est dite DANS la
                  liste, pas au-dessus des comptes (la maquette n'a rien là). */}
              {phraseTronque(d.tronque) && <p role="note" className="mat-note mat-tronque">{phraseTronque(d.tronque)}</p>}
              <ul>
                {chantiers.map((c) => <LigneChantier key={c.installation_id} c={c} onFait={charger} />)}
                {chantiers.length === 0 && <li className="mat-vide">{t ? 'Aucun chantier ne correspond à la recherche.' : 'Aucune pose à venir.'}</li>}
                {enPose.length > 0 && <li className="mat-intertitre">Déjà sur le chantier</li>}
                {enPose.map((p) => <LigneEnPose key={p.installation_id} p={p} />)}
              </ul>
              <p className="mat-pied"><FileText size={16} aria-hidden="true" />La liste de chaque chantier vient du devis signé. Rien n&apos;est à ressaisir.</p>
            </section>
            <div className="mat-colonne">
              <section className="mat-carte mat-commande" aria-label="À commander maintenant">
                <h2>À commander maintenant</h2>
                <span className="mat-sous">Tous les manques réunis, tous chantiers confondus</span>
                <ul>{aCommander.map((a) => (
                  <li key={a.produit_id}><span className="mat-icone" aria-hidden="true">{createElement(iconeArticle(a.designation), { size: 20 })}</span>
                    <div><strong>{mesure(a).designation} <span className="mat-fois">× {a.quantite}{unite(a)}</span></strong><span>{[(a.chantiers ?? []).map((c) => c.client).join(', '), a.fournisseur_nom || 'fournisseur à renseigner'].join(' · ')}</span></div>
                    <span className="mat-stock">en stock : {a.stock_total ?? 'à renseigner'}</span></li>
                ))}{aCommander.length === 0 && <li className="mat-vide">{t ? 'Aucun article ne correspond à la recherche.' : 'Aucun manque : rien à commander.'}</li>}</ul>
                {nbArticles > 0 && (peutAcheter ? (<>
                  <button type="button" className="mat-bouton-or" onClick={ouvrir}><ShoppingCart size={18} aria-hidden="true" />Préparer la commande ({plur(nbArticles, 'article', 'articles')})</button>
                  <span className="mat-note">Vous relisez la commande avant tout envoi au fournisseur.</span>
                </>) : <span className="mat-note">Commander est réservé aux personnes qui ont le droit d’acheter.</span>)}
              </section>
              <SectionCharger a_charger={d.a_charger} />
            </div>
          </div>
        </>)}
      </div>
      {commande && <DialogueCommande commande={commande} onFermer={() => setCommande(null)} onFait={charger} />}
    </Coque>
  )
}
