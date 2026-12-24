import { createElement, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, Check, FileText, Package, Printer, Search, ShoppingCart, SolarPanel, Truck, Zap } from 'lucide-react'
import installationsApi from '../../../api/installationsApi'
import useDocumentTitle from '../../../hooks/useDocumentTitle'
import { useCadrePlein } from '../coque/contexteCoque'
import { AJourModule, ChampRechercheModule, DansEnteteModule } from '../coque/EnteteModule'
import { usePermissionAchats } from '../../stock/useVoitPrixAchat'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, toast } from '../../../ui'
import { useIsAdminOrResponsable } from '../../../hooks/useHasPermission'
import useDroitMetier from '../../sav/useDroitMetier'
import useLitChantiers from '../useLitChantiers'
import ApercuWhatsAppDialog from '../../../components/ApercuWhatsAppDialog'
import { GestePlanifier } from '../../../pages/installations/PlanificationPage'
import { decaler, direDossier, lundiDe, minuscule, posable } from '../../../pages/installations/PlanningSemaine.helpers'
import toutesLesPages from '../../../pages/parametres/toutesLesPages'
import { useIsMobile } from '../../../ui/ResponsiveDialog'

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
// Un article vendu « (au mètre) » se compte en mètres (« 20 m de câble »), la
// mention quitte alors la désignation. Une quantité à la pièce (« u », « unité »)
// se dit sans unité, comme la maquette (« 1 coffret AC », « × 1 »). Seules la
// quantité, l'unité et la désignation SERVIES sont lues.
const AU_METRE = /\s*\((?:au|le|par) m[eè]tre\)\s*$/i
const EN_LETTRES = new Set(['unité', 'unite', 'unités', 'unites'])
const mesure = (l) => {
  const auMetre = AU_METRE.test(l.designation ?? '')
  const designation = auMetre ? l.designation.replace(AU_METRE, '') : (l.designation ?? '')
  const code = String(l.unite ?? '').trim()
  const lettres = EN_LETTRES.has(code.toLowerCase())
  if (auMetre && (!code || code === 'u' || lettres)) return { unite: 'm', designation }
  if (!code || code === 'u' || lettres) return { unite: '', designation }
  return { unite: code, designation }
}
const unite = (l) => { const u = mesure(l).unite; return u ? ` ${u}` : '' }
const de = (l) => (unite(l) ? (/^[aeiouyéèêh]/i.test(mesure(l).designation) ? 'd’' : 'de ') : '')
/* « 12 panneaux », « 2 onduleurs hybrides » : seuls ces noms (et l'adjectif qui les
   suit) prennent le pluriel ; une marque ou un modèle n'est jamais accordé. */
const NOM = 'panneau|tableau|coffret|rail|crochet|onduleur|batterie|connecteur|module|structure|support|fixation|disjoncteur|parafoudre|pompe|variateur'
const ACCORD = new RegExp(`^((?:micro-)?(?:${NOM}))((?: (?:solaire|hybride|photovolta[iï]que|monophasé|triphasé))*)(?![\\p{L}-])`, 'iu')
const accord = (l) => {
  const nom = minus(mesure(l).designation)
  if (!(Number(l.quantite) > 1) || unite(l)) return nom
  return nom.replace(ACCORD, (_, n, adj) => `${n}${/eau$/i.test(n) ? 'x' : 's'}${adj.replace(/(\S)(?= |$)/g, '$1s')}`)
}
const deLigne = (l) => `${l.quantite}${unite(l)} ${de(l)}${accord(l)}`
/* Un article sans stock n'est pas « à charger », il est MANQUANT, même commandé et
   en route : l'état de chaque ligne est SERVI (`a_charger.equipes[].lignes[].etat`),
   jamais recalculé ici ; la même lecture tient la carte, le papier et la vue réduite. */
const separer = (lignes) => ({
  aCharger: lignes.filter((l) => l.etat !== 'manquant'),
  manquants: lignes.filter((l) => l.etat === 'manquant'),
})
const plur = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`
const fiche = (id) => `/chantiers?id=${id}`
// Recherche sans accent ni casse, dans les DEUX sens (« cablerie » trouve « Câblerie »).
// Le pluriel ne compte pas non plus (« panneaux » trouve « Panneau »).
const norme = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/([a-z]{2})[sx](?![a-z0-9])/g, '$1')
/* Un article se trouve par sa désignation ET par le nom courant de sa famille
   (« coffret » trouve « Tableau de protection AC/DC »). */
const FAMILLES = [[/tableau|armoire|protection/, 'coffret'], [/coffret|armoire/, 'tableau'], [/module|photovolta/, 'panneau'], [/\bfil\b/, 'cable'], [/crochet|rail|support/, 'fixation structure'], [/variateur/, 'pompage'], [/pompe/, 'pompage']]
const article = (designation) => { const n = norme(designation); return [n, ...FAMILLES.filter(([re]) => re.test(n)).map(([, nom]) => nom)].join(' ') }
const filtre = (q, ...champs) => !q || champs.some((c) => norme(c).includes(q))

const PASTILLE = {
  complet: { libelle: 'Complet', Icone: Check },
  a_commander: { libelle: 'À commander' },
  en_route: { libelle: 'En route', Icone: Truck },
  sans_nomenclature: { libelle: 'À renseigner', Icone: FileText },
}
/* Un bouton fait ce que dit son libellé. « Commander les manques » n'a pas de
   bouton sur la ligne (maquette : la pastille seule) : le bouton or de « À
   commander maintenant » ouvre « Préparer la commande ». « Liste de chargement »
   ouvre la liste du chantier (sa nomenclature servie), « Donner des nouvelles »
   prépare le message WhatsApp, « Fixer la date » / « Replanifier » ouvrent
   le dialogue « Planifier la pose » (GestePlanifier), « Choisir l'équipe » le sien. */
const GESTES = {
  commander_manques: { aucun: true },
  imprimer_chargement: { libelle: 'Liste de chargement', rendu: GesteChargement },
  donner_nouvelles: { libelle: 'Donner des nouvelles', rendu: GesteNouvelles },
  voir_demande: { libelle: 'Voir la demande', to: '/chantiers/demandes-achat' },
  fixer_reception: { libelle: 'Fixer la réception', fiche: true },
  fixer_date_pose: { libelle: 'Fixer la date', planifier: true },
  replanifier_prevenir: { libelle: 'Replanifier', planifier: true, replanifier: true },
  ouvrir_planning: { libelle: 'Ouvrir le planning', to: '/planification' },
}
/* Icône par famille d'article, d'après sa désignation ; à défaut, la boîte.
   Coffret, bobine de câble et crochet : les tracés mêmes de la maquette. */
const Trace = ({ size, children }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
const Coffret = ({ size }) => <Trace size={size}><rect x="5" y="3.5" width="14" height="17" rx="2" /><path d="M9 8h6M9 12h6M12 16v1" /></Trace>
const Bobine = ({ size }) => <Trace size={size}><circle cx="12" cy="12" r="7.5" /><circle cx="12" cy="12" r="2.5" /></Trace>
const Crochet = ({ size }) => <Trace size={size}><path d="M7 4v9a5 5 0 0010 0v-2" /><path d="M14 11h6" /></Trace>
const ICONES = [[/c[âa]ble|fil\b/i, Bobine], [/coffret|tableau|armoire/i, Coffret], [/crochet|rail|fixation|support/i, Crochet], [/panneau|module/i, SolarPanel], [/onduleur|micro.?ond|batterie/i, Zap]]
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

const livraisonEnTuile = (c) => c.etat === 'en_route' && Boolean(c.livraison_prevue)
function Tuile({ c }) {
  /* Matériel en route : la tuile dit le jour de LIVRAISON (maquette, « liv. 22 ») ;
     la date de pose, si elle existe, passe dans le détail de la ligne. */
  if (livraisonEnTuile(c)) return <div className="mat-tuile mat-tuile--liv"><span>liv.</span><strong>{jour(c.livraison_prevue, { day: 'numeric' })}</strong></div>
  if (c.date_pose) return <div className="mat-tuile"><span>{maj(jour(c.date_pose, { weekday: 'short' }))}</span><strong>{jour(c.date_pose, { day: 'numeric' })}</strong></div>
  return <div className="mat-tuile mat-tuile--libre"><span>date</span><b>à fixer</b></div>
}

/* MAT-5 — même geste et mêmes droits que sur « Aujourd'hui » (ACHT1904) : le lien
   est bâti par le serveur (ACRM50), qui refuse un client opposé ; son motif est
   dit tel quel, aucun lien de repli. Ouvrir WhatsApp note le geste au journal du
   chantier (`nouvelle-donnee`), puis relit l'écran ; fermer l'aperçu ne note rien.
   Sans le droit, la fiche du chantier. */
// La livraison attendue est dite quand le serveur en sert la date et qu'elle n'est pas passée.
const messageNouvelles = (c, aujourdhui) => ['Bonjour, nous revenons vers vous au sujet de votre installation solaire.',
  c.livraison_prevue && c.livraison_prevue >= aujourdhui && `La livraison du matériel attendu est prévue le ${jour(c.livraison_prevue, { weekday: 'long', day: 'numeric', month: 'long' })}.`,
  'N’hésitez pas à nous répondre ici pour toute question.'].filter(Boolean).join(' ')
function GesteNouvelles({ c, libelle, aujourdhui, onFait }) {
  const message = messageNouvelles(c, aujourdhui)
  const responsable = useIsAdminOrResponsable()
  const gerer = useDroitMetier('installation_gerer')
  const [apercu, setApercu] = useState(null)
  const [occupe, setOccupe] = useState(false)
  if (!responsable || !gerer) return <Link className="mat-geste" to={fiche(c.installation_id)}>Ouvrir la fiche</Link>
  const ouvrir = async () => {
    setOccupe(true)
    try {
      const { data } = await installationsApi.getLienWhatsappChantier(c.installation_id, message)
      const lien = data?.wa_url ?? ''
      setApercu({ reference: c.reference, message, url: null, wa_url: lien, tel: Boolean(lien) && !lien.includes('wa.me/?') })
    } catch (e) {
      const motif = e?.response?.data?.detail
      toast.error(typeof motif === 'string' ? motif : 'Le message n’a pas pu être préparé. Vérifiez la connexion puis réessayez.')
    } finally { setOccupe(false) }
  }
  const ecrire = async () => {
    window.open(apercu.wa_url, '_blank', 'noopener')
    setApercu(null)
    setOccupe(true)
    try {
      await installationsApi.noterNouvelleDonnee(c.installation_id)
      await onFait?.()
    } catch (e) {
      const motif = e?.response?.data?.detail
      toast.error(`WhatsApp s’est ouvert, mais le geste n’a pas été noté au journal.${typeof motif === 'string' ? ` ${motif}` : ''}`)
    } finally { setOccupe(false) }
  }
  return (<>
    <button type="button" className="mat-geste" disabled={occupe} onClick={ouvrir}>{libelle}</button>
    <ApercuWhatsAppDialog apercu={apercu} titre={`Donner des nouvelles à ${c.client || 'ce client'}`}
      description={apercu?.tel === false
        ? 'Aucun numéro de contact sur la fiche du chantier : WhatsApp s’ouvre sans destinataire, choisissez le client. Rien ne part sans vous. Ouvrir WhatsApp note au journal que vous avez donné des nouvelles.'
        : 'Complétez le message dans WhatsApp avec l’avancement du chantier. Rien ne part sans vous. Ouvrir WhatsApp note au journal que vous avez donné des nouvelles.'}
      piedProps={{ className: 'mat-apercu__pied' }}
      onFermer={() => setApercu(null)}
      onOuvrir={ecrire} />
  </>)
}

/* G3 — pose déjà datée, il manque l'équipe : le dialogue propose les ÉQUIPES
   terrain actives (Paramètres), pas des personnes. Mêmes droits que « Planifier
   la pose » ; sans eux, GestePlanifier mène au planning. */
function GesteEquipe({ c, libelle, cible, onFait }) {
  const mobile = useIsMobile()
  const responsable = useIsAdminOrResponsable()
  const gerer = useDroitMetier('installation_gerer')
  const intervenir = useDroitMetier('intervention_gerer')
  const [ouvert, setOuvert] = useState(false)
  if (mobile || !responsable || !gerer || !intervenir) return <GestePlanifier cible={cible} libelle={libelle} className="mat-geste" onFait={onFait} />
  return (<>
    <button type="button" className="mat-geste" onClick={() => setOuvert(true)}>{libelle}</button>
    {ouvert && <DialogueEquipe c={c} onFermer={() => setOuvert(false)} onFait={onFait} />}
  </>)
}
/* Deux écritures existantes : `planifier-pose` rend l'intervention de pose (créée
   si besoin ; à la même date, ce n'est PAS un report), puis son `equipe_ref`. */
function DialogueEquipe({ c, onFermer, onFait }) {
  const [equipes, setEquipes] = useState(null)
  const [equipe, setEquipe] = useState('')
  const [date, setDate] = useState(c.date_pose)
  const [refus, setRefus] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  useEffect(() => {
    let vivant = true
    toutesLesPages((params) => installationsApi.getEquipesTerrain(params), { actif: true })
      .then((l) => { if (vivant) setEquipes(l) })
      .catch(() => { if (vivant) setRefus('Les équipes n’ont pas pu être lues. Fermez puis réessayez.') })
    return () => { vivant = false }
  }, [])
  const envoyer = async (e) => {
    e.preventDefault()
    if (!equipe) { setRefus('Équipe : choisissez l’équipe qui pose.'); return }
    if (!date) { setRefus('Date de pose : choisissez le jour de la pose.'); return }
    setEnvoi(true); setRefus(null)
    let datee = false
    try {
      const { data } = await installationsApi.planifierPose(c.installation_id, { date_pose_prevue: date })
      datee = true
      await installationsApi.updateIntervention(data.planning.intervention_pose.id, { equipe_ref: Number(equipe) }, { suppressErrorToast: true })
      toast.success(`${equipes.find((x) => String(x.id) === equipe)?.nom} pose chez ${c.client || c.reference}.`)
      onFermer(); onFait?.()
    } catch (err) {
      const motif = err?.response?.data?.detail ?? err?.response?.data?.equipe_ref?.[0]
      const texte = typeof motif === 'string' ? motif : 'réessayez.'
      setRefus(datee ? `La date est enregistrée, mais pas l’équipe : ${texte}` : `L’équipe n’a pas été enregistrée : ${texte}`)
      setEnvoi(false)
    }
  }
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFermer() }}>
      <DialogContent className="chantiers-v2 mat-dialogue">
        <DialogHeader>
          <DialogTitle>Choisir l’équipe · {c.client}</DialogTitle>
          <DialogDescription>{c.reference} · le client n’est pas prévenu automatiquement.</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={envoyer} className="mat-dialogue__form">
          {!equipes && !refus && <p role="status">Lecture des équipes…</p>}
          {equipes?.length === 0 && <p>Aucune équipe active : créez-la dans <Link to="/parametres">Paramètres</Link>.</p>}
          {equipes?.length > 0 && (
            <fieldset className="mat-choix"><legend>Équipe</legend>
              {equipes.map((x) => (
                <label key={x.id}><input type="radio" name="equipe" value={x.id} checked={equipe === String(x.id)} onChange={(e) => setEquipe(e.target.value)} />
                  <span><strong>{x.nom}</strong><small>{x.membres_noms?.length > 0 ? x.membres_noms.join(', ') : 'aucun membre renseigné'}</small></span></label>
              ))}
            </fieldset>
          )}
          <label className="mat-dialogue__champ">Date de pose<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          {refus && <p role="alert" className="mat-erreur">{refus}</p>}
          <div className="mat-dialogue__pied">
            <button type="button" className="mat-dialogue__bouton mat-dialogue__bouton--doux" onClick={onFermer}>Annuler</button>
            <button type="submit" className="mat-dialogue__bouton mat-dialogue__bouton--or" disabled={envoi || !equipes?.length}>Enregistrer l’équipe</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* « Liste de chargement » d'un chantier : les articles et quantités de SA
   nomenclature (`chantiers/<id>/approvisionnement/`, `lignes[].requis`), sans
   prix. Ce qui est déjà sorti du dépôt est dit sur la ligne, jamais retranché. */
function GesteChargement({ c, libelle }) {
  const [ouvert, setOuvert] = useState(false)
  return (<>
    <button type="button" className="mat-geste" onClick={() => setOuvert(true)}>{libelle}</button>
    {ouvert && <DialogueChargement c={c} onFermer={() => setOuvert(false)} />}
  </>)
}
const precisions = (l) => [['déjà sorti', l.deja_sorti], ['manque', l.manque], ['commandé', l.en_commande_envoye]].filter(([, n]) => n > 0).map(([mot, n]) => `${mot} : ${n}`)
/* La feuille de papier : seule imprimée quand elle est là (65-materiel.css,
   `@media print` masque tout le reste de la page), invisible à l'écran. Posée
   sur `body`, hors du dialogue et de son voile. Aucun prix. */
function Feuille({ titre = 'Liste de chargement', sousTitre, blocs }) {
  return createPortal(
    <div className="chantiers-v2 mat-feuille" aria-hidden="true">
      <h1>{titre}</h1>
      {sousTitre && <p>{sousTitre}</p>}
      {blocs.map((b) => (
        <section key={b.cle}>
          <h2>{b.titre}</h2>
          <p>{b.detail}</p>
          <table>
            <thead><tr><th>Article</th><th>Quantité</th></tr></thead>
            {b.lignes.length > 0 && <tbody>{b.lignes.map((l) => <tr key={l.cle}><td>{mesure(l).designation}{precisions(l).map((t) => ` (${t})`)}</td><td>{l.quantite}{unite(l)}</td></tr>)}</tbody>}
            {b.manquants?.length > 0 && <tbody><tr><th colSpan={2} scope="rowgroup">Manquant, pas en stock</th></tr>{b.manquants.map((l) => <tr key={l.cle}><td>{mesure(l).designation}</td><td>{l.quantite}{unite(l)}</td></tr>)}</tbody>}
          </table>
        </section>
      ))}
    </div>, document.body)
}

/* `chargement` (ISO) : ouvert depuis « À charger demain matin » pour une sortie
   sans article servi. C'est alors le matériel de TOUT le chantier, et le
   dialogue le dit : jamais présenté comme le chargement de ce jour-là. Sinon, ouvert
   depuis un chantier que le serveur dit complet. Les lignes ne portent pas d'état :
   ce qui y est servi (sorti, manque, commandé) est dit sur la ligne, rien n'en est déduit. */
function DialogueChargement({ c, chargement, toutSorti, onFermer }) {
  const [lignes, setLignes] = useState(null)
  const [erreur, setErreur] = useState(null)
  useEffect(() => {
    let vivant = true
    installationsApi.getApprovisionnement(c.installation_id)
      .then((r) => { if (vivant) setLignes(r.data?.lignes ?? []) })
      .catch((e) => { if (vivant) setErreur(e?.response?.data?.detail || 'La liste de chargement n’a pas pu être lue.') })
    return () => { vivant = false }
  }, [c.installation_id])
  const quand = c.date_pose ? `pose ${jour(c.date_pose, { weekday: 'long', day: 'numeric', month: 'long' })}` : 'date à fixer'
  const detail = [c.reference, !chargement && quand, c.equipe || 'équipe à choisir'].filter(Boolean).join(' · ')
  const titre = chargement ? 'Matériel du chantier' : 'Liste de chargement'
  const portee = chargement ? `Tout le matériel du chantier, pas seulement le chargement du ${jour(chargement, { weekday: 'long', day: 'numeric', month: 'long' })}.${toutSorti ? ' Tout est déjà sorti du stock.' : ''}` : null
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFermer() }}>
      <DialogContent className="chantiers-v2 mat-dialogue mat-dialogue--chargement">
        <DialogHeader>
          <DialogTitle>{titre} · {c.client}</DialogTitle>
          <DialogDescription>{detail}</DialogDescription>
        </DialogHeader>
        {erreur && <p role="alert">{erreur}</p>}
        {!erreur && !lignes && <p role="status">Lecture de la liste…</p>}
        {portee && lignes?.length > 0 && <p role="note">{portee}</p>}
        {lignes?.length === 0 && <p>Nomenclature vide : à renseigner.</p>}
        {lignes?.length > 0 && <ul className="mat-articles">{lignes.map((l) => (
          <li key={l.produit_id ?? l.designation}><strong>{mesure(l).designation}{precisions(l).map((t) => <small key={t}> {t}</small>)}</strong><span className="mat-fois">× {l.requis}{unite(l)}</span></li>
        ))}</ul>}
        <div className="mat-dialogue__pied">
          <button type="button" className="mat-dialogue__bouton mat-dialogue__bouton--doux" onClick={onFermer}>Fermer</button>
          {lignes?.length > 0 && <button type="button" className="mat-dialogue__bouton" onClick={() => window.print()}><Printer size={17} aria-hidden="true" />Imprimer</button>}
        </div>
        {lignes?.length > 0 && <Feuille titre={titre} sousTitre={portee} blocs={[{ cle: c.installation_id, titre: c.client, detail, lignes: lignes.map((l) => ({ ...l, cle: l.produit_id ?? l.designation, quantite: l.requis })) }]} />}
      </DialogContent>
    </Dialog>
  )
}

function Geste({ c, aujourdhui, onFait }) {
  const g = GESTES[c.geste]
  if (!g || g.aucun) return <span className="mat-geste mat-geste--vide" />
  if (g.rendu) return <g.rendu c={c} libelle={g.libelle} aujourdhui={aujourdhui} onFait={onFait} />
  if (g.planifier) {
    // MAT-2 : déjà datée, il ne manque que l'équipe ; le dialogue garde la date servie.
    const sansEquipe = c.geste === 'fixer_date_pose' && c.date_pose && !c.equipe
    const cible = { installation_id: c.installation_id, reference: c.reference, client: c.client, date: c.date_pose ?? '', replanifier: Boolean(g.replanifier) }
    if (sansEquipe) return <GesteEquipe c={c} libelle="Choisir l’équipe" cible={cible} onFait={onFait} />
    return <GestePlanifier cible={cible} libelle={g.libelle} className="mat-geste" onFait={onFait} />
  }
  return <Link className="mat-geste" to={g.fiche ? fiche(c.installation_id) : g.to}>{g.libelle}</Link>
}

function LigneChantier({ c, aujourdhui, onFait }) {
  const sansListe = c.etat === 'sans_nomenclature'
  const pose = livraisonEnTuile(c) && c.date_pose ? `pose ${jour(c.date_pose, { weekday: 'short', day: 'numeric' })}` : null
  // L'état servi dit déjà « équipe à choisir » ? On ne le répète pas au-dessus.
  const sansEquipe = /équipe à choisir/i.test(c.ligne_etat ?? '') && !sansListe ? null : 'équipe à choisir'
  const detail = [c.equipe || sansEquipe, pose, c.note].filter(Boolean).join(' · ')
  return (
    <li className="mat-ligne">
      <Tuile c={c} />
      <div className="mat-ligne__texte">
        <div><Link to={fiche(c.installation_id)}>{c.client}{c.ville ? ` — ${c.ville}` : ''}</Link>{detail && <span title={detail}>{detail}</span>}</div>
        {c.manque?.length > 0 && !sansListe
          ? <p title={`Manque : ${c.manque.map(deLigne).join(', ')}`}><strong className="mat-manque">Manque :</strong> {c.manque.map(deLigne).join(', ')}</p>
          : <p title={sansListe ? undefined : c.ligne_etat ?? undefined}>{sansListe ? 'Nomenclature vide : à renseigner' : (c.ligne_etat ?? '').replace(/pour (?=Équipe )/, "pour l'")}</p>}
      </div>
      {sansListe ? <div className="mat-jauge mat-jauge--vide">à renseigner</div> : (
        <Jauge fait={c.articles_ok} total={c.articles_total} suffixe="articles" etat={c.etat} libelle={`${c.articles_ok} articles sur ${c.articles_total} prêts`} />
      )}
      <Pastille etat={c.etat} />
      <Geste c={c} aujourdhui={aujourdhui} onFait={onFait} />
    </li>
  )
}

/* NEUF-5 — sans pose ce jour-là, la tuile dit LA date de pose servie
   (`date_pose`) ; « à dater » seulement quand aucune pose n'est datée. */
function TuileEnPose({ p }) {
  if (Number.isInteger(p.jour) && Number.isInteger(p.jours_total)) return <><span>jour</span><strong>{p.jour}<small> / {p.jours_total}</small></strong></>
  if (!p.date_pose) return <><span>jour</span><b>à dater</b></>
  return <><span>pose</span><strong>{jour(p.date_pose, { day: 'numeric' })}</strong></>
}

/* La demande de l'équipe : la chose et sa quantité, jamais l'objet du document. Tous
   ses articles sont lus sur la demande d'achat (`da`), à défaut le premier, servi avec
   le chantier. Sans article : l'objet tapé par quelqu'un, jamais « … intervention #4 ». */
const OBJET_TERRAIN = /^Besoin non prévu — intervention #\d+$/
function quandDemandee(iso, aujourdhui) {
  const t = new Date(iso ?? NaN)
  if (Number.isNaN(t.getTime())) return ''
  if (t.toLocaleDateString('en-CA') !== aujourdhui) return ` le ${t.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}`
  if (t.getHours() < 12) return ' ce matin'
  return t.getHours() < 18 ? ' cet après-midi' : ' ce soir'
}
function texteDemande(demande, da, aujourdhui) {
  const lignes = da?.lignes?.length > 0 ? da.lignes : (demande.designation ? [demande] : [])
  const articles = lignes.map((l) => deLigne({ ...l, quantite: Number(l.quantite) })).join(', ')
  if (!articles) return !demande.libelle || OBJET_TERRAIN.test(demande.libelle) ? 'Demande de matériel du chantier' : demande.libelle
  if (!da) return `${articles}, demande du chantier`
  return `${articles}, demande ${/Ma journée/.test(da.note ?? '') ? 'de l’équipe' : 'du chantier'}${quandDemandee(da.date_creation, aujourdhui)}`
}

function LigneEnPose({ p, da, demandeId, litDemandes, aujourdhui }) {
  const s = p.series
  // La tuile dit le jour seul (56 px) ; la date entière est dans le détail.
  const pose = !Number.isInteger(p.jour) && p.date_pose ? `pose ${jour(p.date_pose, { weekday: 'short', day: 'numeric', month: 'short' })}` : null
  const detail = [p.equipe || 'équipe à choisir', pose].filter(Boolean).join(' · ')
  const demande = p.demande ? texteDemande(p.demande, da, aujourdhui) : null
  return (
    <li className="mat-ligne">
      <div className="mat-tuile mat-tuile--pose"><TuileEnPose p={p} /></div>
      <div className="mat-ligne__texte">
        <div><Link to={fiche(p.installation_id)}>{p.client}{p.ville ? ` — ${p.ville}` : ''}</Link><span title={detail}>{detail}</span></div>
        {demande && <p title={demande}>{demande}</p>}
      </div>
      <Jauge fait={s?.releves} total={s?.attendues} etat="pose" suffixe={`posés${Number.isInteger(p.pourcentage) ? ` · ${p.pourcentage} %` : ''}`} libelle={`${s?.releves} panneaux posés sur ${s?.attendues}`} />
      {p.demande ? <Pastille etat="demande" libelle="Demande" /> : <span className="mat-pastille mat-pastille--vide" />}
      {p.demande && litDemandes ? <Link className="mat-geste" to={`/chantiers/demandes-achat${demandeId ? `?da=${demandeId}` : ''}`}>Voir la demande</Link> : <span className="mat-geste mat-geste--vide" />}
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

/* Un article par produit, avec les clients de la commande qui le demandent. */
function articlesDeCommande(commande) {
  const m = new Map()
  commande.forEach((c) => c.lignes.forEach((l) => {
    if (!m.has(l.produit_id)) m.set(l.produit_id, { l, clients: [] })
    m.get(l.produit_id).clients.push(c.client)
  }))
  return [...m.values()]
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
      <DialogContent className="chantiers-v2 mat-dialogue">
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
          /* MAT-4 — chaque article avec son fournisseur et sa quantité. La quantité
             servie est le total de TOUS les chantiers : un article partagé est
             listé une fois, avec les clients concernés, et le dit quand la commande
             n'en couvre qu'une partie (« Commander les manques » d'un seul chantier). */
          <ul className="mat-articles">{articlesDeCommande(commande).map(({ l, clients }) => (
            <li key={l.produit_id}><div><strong>{mesure(l).designation}</strong><span>{[clients.join(', '), l.fournisseur_nom || 'fournisseur à renseigner', (l.chantiers?.length ?? 0) > clients.length ? `quantité totale de ${l.chantiers.length} chantiers` : null].filter(Boolean).join(' · ')}</span></div><span className="mat-fois">× {l.quantite}{unite(l)}</span></li>
          ))}{commande.filter((c) => !c.lignes.length).map((c) => <li key={c.installation_id}><div><strong>{c.client}</strong><span>tous les articles manquants du chantier</span></div></li>)}</ul>
        )}
        <div className="mat-dialogue__pied">
          <button type="button" className="mat-dialogue__bouton mat-dialogue__bouton--doux" onClick={onFermer}>{bilan ? 'Fermer' : 'Annuler'}</button>
          {!bilan && <button type="button" className="mat-dialogue__bouton mat-dialogue__bouton--or" onClick={lancer} disabled={envoi} aria-busy={envoi || undefined}>{envoi ? 'Création des bons…' : 'Créer les bons en brouillon'}</button>}
        </div>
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
  const [occupe, setOccupe] = useState(false)
  if (!peut) return <Link to="/chantiers/materiel" className={className}>Voir les manques</Link>
  const seul = [{ installation_id: installationId, client, lignes: [] }]
  // AU4-16 — la lecture prend plusieurs secondes : le bouton le dit dès l'appui.
  const ouvrir = () => {
    setOccupe(true)
    return installationsApi.getChantiersMateriel()
      .then((r) => { const c = parChantier(r.data?.a_commander ?? [], installationId); setCommande(c.length ? c : seul) })
      .catch(() => setCommande(seul))
      .finally(() => setOccupe(false))
  }
  return (<>
    <button type="button" className={className} disabled={occupe} aria-busy={occupe || undefined} onClick={ouvrir}>{occupe ? 'Préparation…' : libelle}</button>
    {commande && <DialogueCommande commande={commande} onFermer={() => setCommande(null)} onFait={() => onFait?.()} />}
  </>)
}

/* L5 coque-cadre — en plein cadre, l'en-tête du module porte titre et date ; la
   recherche de l'écran et son « à jour » y passent (portail), une seule fois. */
function EnteteMateriel({ date, q, setQ, a, sansRecherche = false }) {
  const plein = useCadrePlein()
  // Réponse réduite (`{date, a_charger}`) : la recherche ne filtrerait rien, elle n'est pas posée.
  const champ = { libelle: 'Rechercher un article, un chantier ou un fournisseur', placeholder: 'Article, chantier ou fournisseur' }
  // Plein cadre : LE champ du module (pastille « Ctrl K » qui y pose le curseur, ACHT1525).
  const recherche = !sansRecherche && (plein ? <div className="mat-champ"><ChampRechercheModule valeur={q} onChange={setQ} {...champ} /></div> : <label className="mat-recherche"><Search size={18} aria-hidden="true" /><input type="search" aria-label={champ.libelle} placeholder={champ.placeholder} value={q} onChange={(e) => setQ(e.target.value)} /></label>)
  const ajour = <AJourModule heure={a && a.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} />
  if (plein) return <><h1 className="sr-only">Matériel</h1><DansEnteteModule>{recherche}{ajour}</DansEnteteModule></>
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
   chantier qui SORT demain, la même lecture que le Planning. `lignes` vide ne dit
   pas pourquoi (déjà tout sorti, nomenclature vide, sortie sans pose) : l'écran
   dit « aucun article listé », jamais « liste à préparer », et ouvre à qui lit les
   chantiers (technicien compris) le matériel du chantier entier, nommé comme tel.
   Pose datée sans équipe (`equipe` nul) : « équipe à choisir », comme dans la
   liste. `equipes` vide = personne ne sort demain. */
const sortie = (e) => [e.type_libelle, Number.isInteger(e.jour_rang) && Number.isInteger(e.jour_total) ? `jour ${e.jour_rang} sur ${e.jour_total}` : null].filter(Boolean).join(', ')
/* Colonne de droite : ce qui dépasse de la zone est COMPTÉ dans le titre (« 1 de plus »)
   et le bord se fond ; jamais une coupe muette, et aucune hauteur prise à la liste. */
function useReste() {
  const zone = useRef(null)
  const [reste, setReste] = useState({ dessous: 0, haut: false })
  const mesurer = useCallback(() => {
    const el = zone.current
    if (!el) return
    const bas = el.getBoundingClientRect().bottom
    const deborde = el.scrollHeight - el.clientHeight - el.scrollTop > 4
    const dessous = deborde ? Math.max([...el.children].filter((x) => x.getBoundingClientRect().bottom > bas + 4).length, 1) : 0
    const haut = el.scrollTop > 4
    setReste((v) => (v.dessous === dessous && v.haut === haut ? v : { dessous, haut }))
  }, [])
  useEffect(() => { mesurer() })
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined' || !zone.current) return undefined
    const vue = new ResizeObserver(mesurer)
    vue.observe(zone.current)
    return () => vue.disconnect()
  }, [mesurer])
  const aller = () => {
    const el = zone.current
    if (reste.dessous === 0) el.scrollTop = 0
    else {
      const { top, bottom } = el.getBoundingClientRect()
      const suivant = [...el.children].find((x) => x.getBoundingClientRect().bottom > bottom + 4)
      // L'élément suivant vient en tête ; plus haut que la zone, on avance d'une hauteur.
      el.scrollTop += Math.max((suivant?.getBoundingClientRect().top ?? top) - top, 0) || el.clientHeight
    }
    mesurer()
  }
  return { zone: { ref: zone, onScroll: mesurer, 'data-dessous': reste.dessous > 0 || undefined, 'data-dessus': reste.haut || undefined }, ...reste, aller }
}
function Reste({ dessous, haut, aller }) {
  if (dessous === 0 && !haut) return null
  return <button type="button" className="mat-reste" onClick={aller}>{dessous > 0 ? <>{dessous} de plus<ArrowDown size={14} aria-hidden="true" /></> : <>Revenir au début<ArrowUp size={14} aria-hidden="true" /></>}</button>
}

/* `reduite` (Technicien, Commercial) : le serveur borne la liste aux chantiers de la
   personne ; vide, elle ne dit rien des autres équipes, et l'écran le dit. */
function SectionCharger({ a_charger, clients, reduite }) {
  const [impression, setImpression] = useState(false)
  const [liste, setListe] = useState(null)
  const litChantiers = useLitChantiers()
  const { zone, ...reste } = useReste()
  // La feuille existe le temps de l'impression seulement : Ctrl+P sur l'écran reste l'écran.
  const imprimer = () => {
    flushSync(() => setImpression(true))
    window.addEventListener('afterprint', () => setImpression(false), { once: true })
    window.print()
  }
  if (!a_charger) return null
  const equipes = a_charger.equipes ?? []
  const listes = new Map(equipes.map((e) => [e, separer(e.lignes ?? [])]))
  const aImprimer = equipes.some((e) => e.lignes?.length > 0)
  return (
    <section className="mat-carte mat-charger" aria-label="À charger demain matin">
      <div className="mat-titre"><h2>À charger demain matin</h2><span>{jour(a_charger.jour, { weekday: 'short', day: 'numeric' })}</span><Reste {...reste} /></div>
      <div className="mat-charger__equipes" {...zone}>{equipes.length === 0 ? <p className="mat-vide">{reduite ? 'Rien à charger demain sur les chantiers ouverts à votre profil. Les sorties des autres équipes ne sont pas montrées ici.' : 'Aucune équipe ne sort demain.'}</p> : equipes.map((e) => (
        <div key={`${e.equipe_id}-${e.installation_id ?? e.chantier}-${e.intervention_id}`} className="mat-equipe"><span className="mat-initiale" aria-hidden="true">{e.initiale || '?'}</span>
          <div><strong title={`${e.equipe || 'équipe à choisir'} — ${e.chantier}`}>{e.equipe || 'équipe à choisir'} — {clients?.get(e.installation_id)?.client ?? e.chantier}</strong>
            {e.lignes?.length > 0
              ? <>
                {listes.get(e).aCharger.length > 0 && <span>{listes.get(e).aCharger.map((l, i) => <span key={l.designation}>{i > 0 && ' · '}<b>{l.quantite}</b>{unite(l)} {de(l)}{accord(l)}</span>)}</span>}
                {listes.get(e).manquants.length > 0 && <span><span className="mat-manque">Manquant :</span> {listes.get(e).manquants.map(deLigne).join(', ')}</span>}
              </>
              : <>
                <span>{[sortie(e), e.source === 'deja_sorti' ? 'déjà sorti du stock' : 'aucun article listé'].filter(Boolean).join(' · ')}</span>
                {litChantiers && e.installation_id && <button type="button" className="mat-equipe__ouvrir" onClick={() => setListe({ ...clients?.get(e.installation_id), installation_id: e.installation_id, client: clients?.get(e.installation_id)?.client ?? e.chantier, equipe: e.equipe, toutSorti: e.source === 'deja_sorti' })}>Voir le matériel du chantier</button>}
              </>}</div></div>
      ))}</div>
      {aImprimer && <button type="button" className="mat-geste mat-geste--large" onClick={imprimer}><Printer size={17} aria-hidden="true" />Imprimer la liste de chargement</button>}
      {liste && <DialogueChargement c={liste} chargement={a_charger.jour} toutSorti={liste.toutSorti} onFermer={() => setListe(null)} />}
      {impression && <Feuille sousTitre={`À charger pour le ${jour(a_charger.jour, { weekday: 'long', day: 'numeric', month: 'long' })}`}
        blocs={equipes.filter((e) => e.lignes?.length > 0).map((e, i) => ({ cle: i, titre: e.chantier, detail: [e.equipe || 'équipe à choisir', sortie(e)].filter(Boolean).join(' · '), lignes: listes.get(e).aCharger.map((l) => ({ ...l, cle: l.designation })), manquants: listes.get(e).manquants.map((l) => ({ ...l, cle: l.designation })) }))} />}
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

/* Forme 3 — une liste qui défile dans sa carte le DIT : tant qu'il reste des
   lignes sous le pli, un bouton posé au bas de la liste les annonce et y mène
   (d'abord `repere`, nommé par `libelle`, s'il est encore caché). Il est posé
   PAR-DESSUS la liste : l'afficher ne change pas sa hauteur. */
function Defile({ children, repere, libelle }) {
  const liste = useRef(null)
  const [suite, setSuite] = useState(null) // null | 'repere' | 'reste'
  const mesurer = useCallback(() => {
    const ul = liste.current
    if (!ul) return
    if (ul.scrollHeight - ul.clientHeight - ul.scrollTop <= 8) { setSuite(null); return }
    const cible = repere && ul.querySelector(repere)
    const cache = cible && cible.getBoundingClientRect().bottom > ul.getBoundingClientRect().bottom - 40
    setSuite(cache ? 'repere' : 'reste')
  }, [repere])
  useEffect(() => { mesurer() })
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined
    const vue = new ResizeObserver(mesurer)
    vue.observe(liste.current)
    return () => vue.disconnect()
  }, [mesurer])
  const aller = () => {
    const ul = liste.current
    const cible = suite === 'repere' ? ul.querySelector(repere) : null
    ul.scrollTop += cible ? cible.getBoundingClientRect().top - ul.getBoundingClientRect().top : ul.clientHeight - 80
    mesurer()
  }
  return (
    <div className="mat-defile">
      <ul ref={liste} onScroll={mesurer}>{children}</ul>
      {suite && <div className="mat-defile__suite"><button type="button" onClick={aller}>{(suite === 'repere' && libelle) || 'Voir la suite'}<ArrowDown size={14} aria-hidden="true" /></button></div>}
    </div>
  )
}

// Tour 4 (T4-J1) — sans réponse du serveur : dit en clair, relu au retour du réseau.
const HORS_LIGNE = 'Hors ligne : le matériel se charge avec le réseau. Il s’affichera dès qu’il revient.'

/* Verdict 7 (T7-1) — délai dépassé ou panne du serveur, navigateur en ligne : ce n'est pas « Hors
   ligne ». Ce qui est affiché reste, l'écran réessaie seul, en laissant plus de temps au serveur. */
const SERVEUR_LENT = 'Le serveur met du temps à répondre. Nouvel essai automatique dans quelques secondes.'
const PAUSE_REPRISE_MS = 15000
const DELAI_REPRISE_MS = 60000
const estLent = (e) => navigator.onLine !== false && (e?.code === 'ECONNABORTED' || e?.response?.status >= 500)

/* Verdict 7 — LA source de « prêt » est le Planning : sa semaine est lue pour la fenêtre de
   la bande (deux semaines au plus). Le compte servi ici ne lit que les jours de pose ; une
   carte du même jour (raccordement compris) dont le matériel manque le rend « manque ».
   Planning illisible : la réponse du Matériel reste affichée telle quelle. */
function usePlanning(d, permis) {
  const [lu, setLu] = useState({ cartes: [], aPlacer: [], fiches: {} })
  const debut = permis && d?.poses_7_jours ? d.date : null
  useEffect(() => {
    if (!debut) return undefined
    let vivant = true
    const lire = async () => {
      const lundis = [...new Set([lundiDe(debut), lundiDe(decaler(debut, 6))])]
      const semaines = await Promise.all(lundis.map(async (l) => (await installationsApi.getPlanningSemaine(l)).data))
      if (!vivant) return
      const aPlacer = semaines[0].a_placer ?? []
      setLu((avant) => ({
        ...avant,
        cartes: semaines.flatMap((s) => (s.equipes ?? []).flatMap((e) => (e.jours ?? []).flatMap((j) => (j.cartes ?? []).map((c) => ({ ...c, date: j.date }))))),
        aPlacer,
      }))
      // Comme au Planning : ce que dit le dossier se lit sur la fiche, un chantier à la fois.
      for (const p of aPlacer.filter((x) => posable(x) && !x.prete)) {
        const r = await installationsApi.getInstallation(p.installation_id).catch(() => null)
        if (!vivant) return
        setLu((avant) => ({ ...avant, fiches: { ...avant.fiches, [p.installation_id]: r?.data ?? null } }))
      }
    }
    lire().catch(() => {})
    return () => { vivant = false }
  }, [debut, d])
  return lu
}
function selonLePlanning(p7, cartes) {
  if (!p7) return p7
  const manque = new Set(cartes.filter((c) => c.materiel_manques > 0).map((c) => c.date))
  const par_jour = p7.par_jour.map((j) => (manque.has(j.date) ? { ...j, etat: 'manque' } : j))
  const changes = p7.par_jour.filter((j, i) => j.etat !== par_jour[i].etat).length
  return { ...p7, par_jour, avec_manque: p7.avec_manque + changes, prets: p7.prets - changes }
}

/* Le dossier réseau n'empêche pas de fixer une date (règle du Planning, `posable`) : la ligne
   complète qui n'attend que lui propose « Fixer la date » et dit le dossier en avertissement,
   avec les mots mêmes de la carte du Planning (`direDossier`), rien quand il est en règle. */
function sansBlocageDuDossier(c, { aPlacer, fiches }) {
  const p = c.etat === 'complet' && !c.geste && !c.date_pose ? aPlacer.find((x) => x.installation_id === c.installation_id) : null
  if (!p || p.prete || !posable(p)) return c
  const fiche8221 = fiches[c.installation_id]
  const dossier = fiche8221 === undefined ? null : direDossier(fiche8221)
  return { ...c, ligne_etat: dossier ? `Date à fixer · ${minuscule(dossier)}` : 'Complet, prêt à poser dès qu’une date est fixée', geste: p.peut_modifier === false ? null : 'fixer_date_pose' }
}
// Le jour d'électricité (maquette) : la note servie, à défaut le raccordement à venir du Planning.
function completer(servi, planning, aujourdhui) {
  const c = sansBlocageDuDossier(servi, planning)
  const elec = c.note ? null : planning.cartes.filter((x) => x.type === 'raccordement' && x.installation_id === c.installation_id && x.date >= aujourdhui).map((x) => x.date).sort()[0]
  return elec ? { ...c, note: `électricité ${jour(elec, { weekday: 'short', day: 'numeric' })}` } : c
}

export default function MaterielChantiers(props) {
  const Coque = props.Coque ?? Passe
  useDocumentTitle('Chantiers — Matériel')
  const peutAcheter = usePermissionAchats('achats_commander')
  const { zone: zoneCommande, ...resteCommande } = useReste()
  const [etat, setEtat] = useState({ data: null, erreur: null, lent: 0, a: null })
  const [q, setQ] = useState('')
  const [commande, setCommande] = useState(null)
  // Le dernier appel a raison : une vieille réponse lente ne remplace pas la suivante.
  const appel = useRef(0)
  const charger = useCallback((config) => {
    const n = ++appel.current
    // L'écran dit lui-même l'échec et réessaie : pas de message global à chaque essai.
    return installationsApi.getChantiersMateriel({ suppressErrorToast: true, ...(config?.timeout ? { timeout: config.timeout } : {}) })
      .then((r) => { if (n === appel.current) setEtat({ data: r.data, erreur: null, lent: 0, a: new Date() }) })
      .catch((e) => {
        if (n !== appel.current) return
        const lent = estLent(e)
        setEtat((s) => ({ ...s, lent: lent ? s.lent + 1 : 0, erreur: lent ? SERVEUR_LENT : e?.response?.data?.detail || (e?.response ? 'Le matériel des chantiers n’a pas pu être chargé.' : HORS_LIGNE) }))
      })
  }, [])
  useEffect(() => {
    if (!etat.lent) return undefined
    const t = setTimeout(() => charger({ timeout: DELAI_REPRISE_MS }), PAUSE_REPRISE_MS)
    return () => clearTimeout(t)
  }, [etat.lent, charger])
  useEffect(() => { charger() }, [charger])
  useEffect(() => {
    window.addEventListener('online', charger)
    return () => window.removeEventListener('online', charger)
  }, [charger])

  const d = etat.data
  // Les demandes d'achat à décider, lues seulement quand un chantier en porte une :
  // leurs articles et leur lien. Illisibles, la ligne garde son texte et mène à la liste.
  const [demandes, setDemandes] = useState([])
  // Leur route demande un code du module : l'Admin Ventes lit cet écran sans y avoir droit (403).
  const litDemandes = useDroitMetier('installation_voir')
  const avecDemande = litDemandes && Boolean(d?.deja_sur_chantier?.some((p) => p.demande))
  useEffect(() => {
    if (!avecDemande) return undefined
    let vivant = true
    toutesLesPages((params) => installationsApi.getDemandesAchat(params), { statut: 'soumise' })
      .then((l) => { if (vivant) setDemandes(l) }).catch(() => {})
    return () => { vivant = false }
  }, [avecDemande, d])
  // Le serveur dit l'objet de la plus récente ; la liste est servie dans cet ordre.
  const demandeDe = (p) => p.demande && demandes.find((x) => x.chantier === p.installation_id && ['', p.demande.libelle].includes((x.objet ?? '').trim()))
  const planning = usePlanning(d, litDemandes)
  const t = norme(q)
  // MAT-3 : un article trouvé (nom ou fournisseur) amène aussi les chantiers qui le demandent.
  const parArticle = new Set(!t ? [] : [...(d?.a_commander ?? []), ...(d?.demandes_terrain ?? [])].filter((a) => filtre(t, article(a.designation), a.fournisseur_nom)).flatMap((a) => (a.chantiers ?? []).map((c) => c.installation_id)))
  const chantiers = (d?.chantiers ?? []).filter((c) => parArticle.has(c.installation_id) || filtre(t, c.client, c.ville, c.reference, ...(c.manque ?? []).map((l) => article(l.designation)), ...(c.designations ?? []).map(article)))
  const enPose = (d?.deja_sur_chantier ?? []).filter((p) => parArticle.has(p.installation_id) || filtre(t, p.client, p.ville, p.reference, ...(p.designations ?? []).map(article)))
  const aCommander = (d?.a_commander ?? []).filter((a) => filtre(t, article(a.designation), a.fournisseur_nom, ...(a.chantiers ?? []).map((c) => c.client)))
  /* Articles demandés du terrain : listés, mais ni comptés ni commandés par le bouton
     or (`commander-besoin` ne connaît que la nomenclature) ; leur demande se décide. */
  const duTerrain = (d?.demandes_terrain ?? []).filter((a) => filtre(t, article(a.designation), a.fournisseur_nom, ...(a.chantiers ?? []).map((c) => c.client)))
  const p7 = selonLePlanning(d?.poses_7_jours, planning.cartes)
  /* Le compteur du bouton or compte ce qui est listé (après recherche), et le
     dialogue reprend exactement ces articles. */
  const nbArticles = aCommander.length
  const ouvrir = () => setCommande(parChantier(aCommander))

  return (
    <Coque badgeMateriel={d?.manques_a_commander?.chantiers ?? null}>
      <div className="mat">
        <EnteteMateriel date={d?.date} q={q} setQ={setQ} a={etat.erreur ? null : etat.a} sansRecherche={Boolean(d && !d.poses_7_jours)} />
        {etat.erreur && <p role="alert" className="mat-erreur">{etat.erreur} <button type="button" className="mat-geste" onClick={() => charger({ timeout: DELAI_REPRISE_MS })}>Réessayer</button></p>}
        {!d && !etat.erreur && <p role="status" className="mat-carte">Chargement du matériel des chantiers…</p>}
        {d && !d.poses_7_jours && (<>
          <p role="note" className="mat-note">Vous voyez le chargement du lendemain ; le reste du matériel est réservé aux personnes qui gèrent l’approvisionnement.</p>
          <SectionCharger a_charger={d.a_charger} reduite />
        </>)}
        {d && d.poses_7_jours && (<>
          <div className="mat-rangee">
            {/* ACHT1403 écart 3 (lot 3) : la phrase tient sur UNE ligne dans les 500 px
                de la maquette. « prêt » est le mot de la maquette (verdict du lot 3) :
                il se dit d'un JOUR dont tout le matériel est là. */}
            <section className="mat-sept" aria-label="Poses des 7 prochains jours">
              <span>Poses des 7 prochains jours</span>
              {p7.jours > 0 ? (
                <div className="mat-sept__total"><strong>{p7.jours}</strong><span>{p7.jours > 1 ? 'jours' : 'jour'} de pose, <b>{plur(p7.prets, 'prêt', 'prêts')}</b> et <b className="mat-sept__manque">{p7.avec_manque} avec un manque</b></span></div>
              ) : <p className="mat-sept__total">Aucune pose prévue dans les 7 prochains jours.</p>}
              {/* Au-delà de cinq jours, la date perd son point et la pastille se resserre : une ligne chacune. */}
              <ul className={p7.par_jour.length > 5 ? 'mat-sept__serre' : undefined}>{p7.par_jour.map((j) => (
                <li key={j.date} className={`mat-sept__jour mat-sept__jour--${j.etat}`}><strong>{maj(jour(j.date, { weekday: 'short' })).replace(p7.par_jour.length > 5 ? '.' : '', '')} {jour(j.date, { day: 'numeric' })}</strong><span>{j.etat === 'pret' ? <Check size={12} aria-hidden="true" /> : <b aria-hidden="true">!</b>}{j.etat === 'pret' ? 'prêt' : 'manque'}</span></li>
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
              <Defile repere=".mat-intertitre" libelle={enPose.length > 0 ? `Déjà sur le chantier : ${enPose.length}` : null}>
                {chantiers.map((c) => <LigneChantier key={c.installation_id} c={completer(c, planning, d.date)} aujourdhui={d.date} onFait={charger} />)}
                {chantiers.length === 0 && (!t || enPose.length === 0) && <li className="mat-vide">{t ? 'Aucun chantier ne correspond à la recherche.' : 'Aucune pose à venir.'}</li>}
                {enPose.length > 0 && <li className="mat-intertitre">Déjà sur le chantier</li>}
                {enPose.map((p) => <LigneEnPose key={p.installation_id} p={p} litDemandes={litDemandes} da={demandeDe(p)} demandeId={demandeDe(p)?.id ?? d.demandes_terrain?.find((a) => a.chantiers?.some((c) => c.installation_id === p.installation_id))?.demande_id} aujourdhui={d.date} />)}
              </Defile>
              <p className="mat-pied"><FileText size={16} aria-hidden="true" />La liste de chaque chantier vient du devis signé. Rien n&apos;est à ressaisir.</p>
            </section>
            <div className="mat-colonne">
              <section className="mat-carte mat-commande" aria-label="À commander maintenant">
                <div className="mat-titre"><h2>À commander maintenant</h2><Reste {...resteCommande} /></div>
                <span className="mat-sous">Tous les manques réunis, tous chantiers confondus</span>
                <ul className="mat-commande__liste" {...zoneCommande}>{aCommander.map((a) => (
                  <li key={a.produit_id}><span className="mat-icone" aria-hidden="true">{createElement(iconeArticle(a.designation), { size: 20 })}</span>
                    <div><strong>{mesure(a).designation} <span className="mat-fois">× {a.quantite}{unite(a)}</span></strong><span>{[(a.chantiers ?? []).map((c) => c.client).join(', '), a.fournisseur_nom || 'fournisseur à renseigner'].join(' · ')}</span></div>
                    <span className="mat-stock">en stock : {a.stock_total ?? 'à renseigner'}</span></li>
                ))}{duTerrain.map((a, i) => (
                  <li key={`terrain-${a.demande_id}-${i}`}><span className="mat-icone" aria-hidden="true">{createElement(iconeArticle(a.designation), { size: 20 })}</span>
                    <div><strong>{litDemandes ? <Link to={`/chantiers/demandes-achat?da=${a.demande_id}`}>{mesure(a).designation}</Link> : mesure(a).designation} <span className="mat-fois">× {a.quantite}{unite(a)}</span></strong><span>{[(a.chantiers ?? []).map((c) => c.client).join(', '), 'demande à décider'].join(' · ')}</span></div>
                    {a.stock_total != null && <span className="mat-stock">en stock : {a.stock_total}</span>}</li>
                ))}{aCommander.length + duTerrain.length === 0 && <li className="mat-vide">{t ? 'Aucun article ne correspond à la recherche.' : 'Aucun manque : rien à commander.'}</li>}</ul>
                {nbArticles > 0 && (peutAcheter ? (<>
                  <button type="button" className="mat-bouton-or" onClick={ouvrir}><ShoppingCart size={18} aria-hidden="true" />Préparer la commande ({plur(nbArticles, 'article', 'articles')})</button>
                  <span className="mat-note">Vous relisez la commande avant tout envoi au fournisseur.</span>
                </>) : <span className="mat-note">Commander est réservé aux personnes qui ont le droit d’acheter.</span>)}
              </section>
              {/* Une ligne (maquette « Équipe Hamza — Usine Atlas Plast ») : le client
                  seul, lu sur le même chantier ; sans correspondance, le texte servi. */}
              <SectionCharger a_charger={d.a_charger} clients={new Map([...d.chantiers, ...d.deja_sur_chantier].filter((c) => c.client).map((c) => [c.installation_id, c]))} />
            </div>
          </div>
        </>)}
      </div>
      {commande && <DialogueCommande commande={commande} onFermer={() => setCommande(null)} onFait={charger} />}
    </Coque>
  )
}
