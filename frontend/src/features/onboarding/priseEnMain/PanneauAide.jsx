/* PEM32 — le panneau « ? Aide » (maquette `Geste`) : les gestes de l'écran, le
   référent. La page « tous mes gestes » reprend le même panneau, palier par palier. */
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, MessageCircle, Minus, Phone, ScanBarcode, Search, X } from 'lucide-react'
import useEstTelephone from '../../../hooks/useEstTelephone'
import { telHref, waHref } from '../../../lib/contactLinks'
import {
  BOUTON, JETONS, OR, PANNEAU, PASTILLE_NOUVEAU, PHRASE_VRAI_CLIENT, TITRE, aFaire, chemin, dateDite, decompte, estTechnicien, heure,
  jour, poserAide, prenomDe, proposeAide, recouvrirEcran, reglerAide, reste, signalerClic, surUnVraiClient, useMoi,
  phraseAConfirmer,
} from './commun'
import GesteAbsent from './GesteAbsent'
import Nouvelles from './Nouvelles'
import { useViser } from './viser'
import { useMarquage } from './usePriseEnMain'

// Le registre ne nomme qu'un écran par geste ; ceux-ci s'en font aussi ailleurs
// (A-06, Z5-7) : fiche d'un lead, intervention et fin de journée du chantier.
const AUSSI_ICI = [
  [/^\/crm\/leads\/\d+$/, ['noter_appel', 'envoyer_whatsapp', 'fixer_rappel', 'planifier_visite',
    'creer_devis', 'voir_pdf_devis', 'envoyer_devis']],
  [/^\/ma-journee\/sur-le-toit\/\d+$/, ['cocher_materiel', 'pointer_arrivee', 'signer_securite', 'prendre_photos',
    'remplir_fiche', 'scanner_series', 'noter_consommation', 'signaler_reserve']],
  [/^\/ma-journee\/fin-de-journee\/\d+$/, ['signer_fin_journee', 'cloturer_chantier']],
]
const surCetEcran = (g, ecran) => Boolean(document.querySelector(`[data-aide="${g.ancre}"]`)) || chemin(g) === ecran
  || AUSSI_ICI.some(([route, cles]) => route.test(ecran) && cles.includes(g.cle))
const signaler = (g) => signalerClic(g)
// Sur l'écran réel qui porte son repère (ses propres devis, ses paiements), le geste se montre.
const sansCible = (g) => surUnVraiClient(g) && !document.querySelector(`[data-aide="${g.ancre}"]`)

function etatDit(g) {
  if (g.etat === 'sait_deja') return 'Vous savez déjà'
  if (g.etat !== 'fait') {
    // Comme la carte : ce qui attend sur le téléphone se dit, `etat` restant celui du serveur.
    if (g.attente) return 'Fait, à envoyer'
    if (g.refus) return `À refaire : ${g.refus}`
    return g.moitie ?? (g.etat === 'nouveau' ? 'Nouveau' : 'À faire')
  }
  if (!g.fait_le) return 'Fait'
  return jour(g.fait_le) === jour(new Date().toISOString()) ? `Fait à ${heure(g.fait_le)}` : `Fait ${jour(g.fait_le)}`
}

function Geste({ geste, courant, onAller, deplie = false }) {
  const [ouvert, setOuvert] = useState(deplie)
  const fait = geste.etat === 'fait'
  const su = geste.etat === 'sait_deja'
  const rond = 'box-border flex size-6 flex-none items-center justify-center rounded-full'
  return (
    <li className={`border-0 border-t border-solid border-[var(--t)] ${courant ? 'rounded-2xl !border-transparent bg-[var(--f)]' : ''}`}>
      <button type="button" aria-expanded={ouvert} aria-current={courant ? 'step' : undefined} onClick={() => setOuvert((v) => !v)}
        className="flex min-h-[69px] w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-2.5 py-2 text-left text-[color:var(--e)]">
        {fait ? <span aria-hidden="true" className={`${rond} bg-[var(--v)] text-[color:var(--s)]`}><Check size={14} strokeWidth={3} /></span>
          : su ? <span aria-hidden="true" className={`${rond} bg-[var(--p)] text-[color:var(--d)]`}><Minus size={14} strokeWidth={3} /></span>
            : <span aria-hidden="true" className={`${rond} border-2 border-solid border-[var(--a)]`} />}
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{geste.titre}</span>
          <span className={`block text-[13px] font-semibold ${fait ? 'text-[color:var(--v)]' : su ? 'text-[color:var(--l)]' : ''}`}>{etatDit(geste)}</span>
        </span>
      </button>
      {ouvert && (
        <div className="px-2.5 pb-2 pl-[46px] text-[13px] text-[color:var(--d)]">
          <p className="m-0">{geste.pourquoi}</p>
          <p className="m-0 mt-1">Se coche tout seul quand {geste.se_coche_quand}.</p>
          {sansCible(geste) ? <p className="m-0 py-2 font-semibold text-[color:var(--e)]">{PHRASE_VRAI_CLIENT}</p>
            : <Link to={chemin(geste)} onClick={(clic) => { signaler(geste); onAller?.(geste, clic) }}
              className="inline-flex min-h-11 items-center font-semibold text-[color:var(--info)]">Y aller</Link>}
        </div>
      )}
    </li>
  )
}

function Demander({ referent, grand }) {
  if (!referent) return <p className="m-0 mt-auto rounded-2xl bg-[var(--f)] p-4 text-[15px]">Pas de référent désigné : adressez-vous au Directeur.</p>
  const nom = prenomDe(referent.nom)
  const tel = telHref(referent.telephone)
  const wa = waHref(referent.telephone)
  return (
    <div className={grand ? `${CARTE} flex flex-col gap-2.5 !pb-3 !pt-2.5 leading-[18px]` : 'mt-auto flex flex-col gap-3 rounded-2xl bg-[var(--f)] p-4'}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-10 flex-none items-center justify-center rounded-full bg-[var(--a)] text-[13px] font-bold text-[color:var(--at)]">{nom[0]}</span>
        <span>
          <span className={`block font-semibold ${grand ? 'text-[17px]' : 'text-base'}`}>{grand ? `Votre référent : ${nom}` : `Demander à ${nom}`}</span>
          <span className="block text-[13px] text-[color:var(--d)]">{grand && referent.role ? referent.role : 'Votre référent'}</span>
        </span>
      </div>
      <div className="flex gap-2">
        {tel && <a href={tel} aria-label={`Appeler ${nom}`} className={`${BOUTON} flex-1 bg-[var(--s)] ${grand ? '!min-h-12 !text-[15px] !border !border-solid !border-[rgba(12,19,53,0.14)] !bg-[var(--f)]' : ''}`}><Phone size={15} aria-hidden="true" />Appeler</a>}
        {wa && <a href={wa} target="_blank" rel="noreferrer" aria-label={`Écrire à ${nom} sur WhatsApp`} className={`${BOUTON} flex-1 bg-[var(--s)] ${grand ? '!min-h-12 !text-[15px] !border !border-solid !border-[rgba(12,19,53,0.14)] !bg-[var(--f)]' : ''}`}><MessageCircle size={15} aria-hidden="true" />WhatsApp</a>}
      </div>
    </div>
  )
}

// Le geste à mettre en avant : le « suivant » du serveur s'il reste à faire, sinon le premier qui reste.
const enTete = (gestes, suivant) => gestes.find((g) => g.cle === suivant && reste(g)) ?? gestes.find(reste)

const liste = (gestes, courant, onAller) => (
  <ul className="m-0 list-none p-0">
    {gestes.map((g) => <Geste key={g.cle} geste={g} courant={g.cle === courant} onAller={onAller} />)}
  </ul>
)

// A6-02 — la suite suit l’ordre des paliers : quand cet écran ne porte aucun geste du palier du
// « suivant », celui-ci passe devant, avant un geste « Ensuite » d’ici.
function suiteAilleurs(donnees, ici) {
  const palier = donnees.paliers.find((p) => p.gestes.some((g) => g.cle === donnees.geste_suivant && reste(g)))
  if (!palier || palier.gestes.some((g) => reste(g) && ici.some((i) => i.cle === g.cle))) return null
  return palier.gestes.find((g) => g.cle === donnees.geste_suivant)
}

const Suite = ({ geste, onAller, classe }) => (
  <>
    <h3 className={classe}>Le geste suivant</h3>
    <ul className="m-0 list-none p-0"><Geste key={geste.cle} geste={geste} courant deplie onAller={onAller} /></ul>
  </>
)

const CARTE = 'box-border rounded-[18px] bg-[var(--s)] p-3.5 shadow-[0_8px_24px_rgba(12,19,53,0.07)]'
const SOUS_TITRE = 'm-0 mb-1.5 mt-3 text-[17px] font-semibold leading-5'
const sansAccent = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/* PEM36 — la même aide en plein écran au téléphone (maquette `TelAide`). */
function AideTelephone({ donnees, ecran, onFermer, croix }) {
  const [cherche, setCherche] = useState('')
  const [tout, setTout] = useState(false)
  const [revu, setRevu] = useState(null)
  const [propose, setPropose] = useState(proposeAide)
  useEffect(() => { recouvrirEcran(true); return () => recouvrirEcran(false) }, [])
  const tous = donnees.paliers.flatMap((p) => p.gestes)
  const ici = tous.filter((g) => surCetEcran(g, ecran) && aFaire(g))
  const faits = tous.filter((g) => g.etat === 'fait').sort((a, b) => String(b.fait_le).localeCompare(String(a.fait_le)))
  // Une recherche porte sur TOUS les gestes, pas seulement ceux de cet écran (C04).
  const mots = sansAccent(cherche.trim())
  const trouves = mots ? tous.filter((g) => sansAccent(`${g.titre} ${g.pourquoi} ${g.se_coche_quand}`).includes(mots)) : []
  const suite = suiteAilleurs(donnees, ici)
  const courant = suite ? undefined : enTete(ici, donnees.geste_suivant)
  const { absent, viser } = useViser()
  const aller = (g, clic) => viser(g, clic, onFermer)
  const autres = ici.filter((g) => g !== courant)
  const autresDits = estTechnicien(donnees) ? autres.filter((g) => g.attente || g.refus || g.moitie) : autres
  const [refusReglage, setRefusReglage] = useState(false)
  const basculer = () => {
    const garde = reglerAide(!propose)
    setRefusReglage(!garde)
    if (garde) setPropose(!propose)
  }

  return (
    <aside aria-label="Aide" className={`${JETONS} fixed inset-0 z-[var(--z-modal)] overflow-y-auto bg-[var(--f)] text-[15px]`}>
      <div className="sticky top-0 flex h-16 items-center gap-1 bg-[var(--s)] px-2">
        <button ref={croix} type="button" aria-label="Fermer l’aide" onClick={onFermer} className={`${BOUTON} size-12 bg-transparent !px-0`}><ChevronLeft size={24} aria-hidden="true" /></button>
        <h2 className={`${TITRE} flex-1 text-[22px] font-semibold`}>Aide</h2>
        {estTechnicien(donnees) && <Link to="/ma-journee" onClick={onFermer} className="inline-flex min-h-12 items-center px-2 font-semibold text-[color:var(--info)]">Ma journée</Link>}
      </div>
      <div className="flex flex-col px-4 pb-4 pt-3">
        <Nouvelles donnees={donnees} className="mb-3 flex-none !bg-[var(--s)] !text-[15px]" />
        {donnees.attente && <p className="m-0 mb-3">{donnees.attente}</p>}
        <label className="flex h-12 items-center gap-2 rounded-xl border-2 border-solid border-[rgba(12,19,53,0.2)] bg-[var(--s)] px-3">
          <Search size={18} aria-hidden="true" />
          <input type="search" aria-label="Chercher un geste" placeholder="Chercher un geste" value={cherche} onChange={(e) => setCherche(e.target.value)}
            className="h-11 min-w-0 flex-1 border-0 bg-transparent text-base text-[color:var(--e)] outline-none" />
        </label>
        {mots ? (
          <>
            <h3 className={SOUS_TITRE}>Résultats</h3>
            {trouves.length ? <div className={`${CARTE} !py-1`}>{liste(trouves, undefined, aller)}</div> : (
              <>
                <p role="status" className="m-0 font-semibold">Rien trouvé pour « {cherche.trim()} »</p>
                <p className="m-0 mt-1 text-[color:var(--d)]">{donnees.referent ? 'Essayez un autre mot, ou demandez à votre référent plus bas.' : 'Essayez un autre mot.'}</p>
                <button type="button" onClick={() => setCherche('')} className={`${BOUTON} !min-h-12 self-start bg-transparent !px-0 !text-[15px] !text-[color:var(--info)]`}>Effacer la recherche</button>
              </>
            )}
          </>
        ) : (<>
          {suite && <Suite geste={suite} onAller={aller} classe={SOUS_TITRE} />}
          <h3 className={SOUS_TITRE}>Les gestes de cet écran</h3>
          {ici.length ? (
            <div className={courant ? `${CARTE} !px-3 !pb-3 !pt-2` : `${CARTE} !py-1`}>
              {courant && (<>
                {courant.etat === 'nouveau' && <span className={`${PASTILLE_NOUVEAU} mb-2`}>Nouveau</span>}
                <p className="m-0 text-base font-semibold leading-[22px]">{courant.titre}</p>
                <p className="m-0 mb-1.5 leading-5 text-[color:var(--d)]">{courant.pourquoi}</p>
                {sansCible(courant) ? <p className="m-0 mb-1 font-semibold">{PHRASE_VRAI_CLIENT}</p>
                  : <Link to={chemin(courant)} onClick={(clic) => { signaler(courant); aller(courant, clic) }} className={`${OR} !h-12 !rounded-2xl !text-[17px]`}>{courant.cle === 'scanner_series' && <ScanBarcode size={18} aria-hidden="true" />}Le faire maintenant</Link>}
              </>)}
              {/* Maquette `TelAide` : sur le chantier, le geste en cours et ce qui attend (envoi, à
                  refaire) ; le bureau les liste tous. */}
              {autresDits.length > 0 && liste(autresDits, undefined, aller)}
            </div>
          ) : <p className="m-0 text-[color:var(--d)]">Aucun geste à faire sur cet écran.</p>}
          <h3 className={SOUS_TITRE}>Revoir un geste</h3>
          <div className={`${CARTE} !py-0`}>
            <ul aria-label="Gestes faits" className="m-0 list-none p-0">
              {(tout ? faits : faits.slice(0, 3)).map((g) => (
                <li key={g.cle} className="border-0 border-t border-solid border-[var(--t)] first:border-t-0">
                  <div className="flex min-h-12 items-center gap-3">
                    <span aria-hidden="true" className="flex size-7 flex-none items-center justify-center rounded-full bg-[var(--vf)] text-[color:var(--v)]"><Check size={15} strokeWidth={3} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-[19px]">{g.titre}</span>
                      {g.fait_le && <span className="block text-[13px] leading-[18px] text-[color:var(--v)]">fait le {dateDite(g.fait_le)}</span>}
                    </span>
                    <button type="button" aria-expanded={revu === g.cle} onClick={() => setRevu(revu === g.cle ? null : g.cle)}
                      className={`${BOUTON} !min-h-12 bg-transparent !text-[15px] !text-[color:var(--info)]`}>Revoir</button>
                  </div>
                  {revu === g.cle && (
                    <p className="m-0 pb-1 pl-10 text-[color:var(--d)]">{g.pourquoi} Se coche tout seul quand {g.se_coche_quand}.{' '}
                      <Link to={chemin(g)} onClick={(clic) => { signaler(g); aller(g, clic) }} className="inline-flex min-h-12 items-center font-semibold text-[color:var(--info)]">Y aller</Link>
                    </p>
                  )}
                </li>
              ))}
            </ul>
            {!faits.length && <p className="m-0 py-3 text-[color:var(--d)]">Aucun geste fait pour l’instant.</p>}
            {faits.length > 3 && !tout && <button type="button" onClick={() => setTout(true)} className={`${BOUTON} w-full !rounded-none !border-0 !border-t !border-solid !border-[var(--t)] bg-transparent !text-[15px] !text-[color:var(--info)]`}>Voir les {faits.length} gestes faits<ChevronRight size={16} aria-hidden="true" /></button>}
          </div>
        </>)}
        {absent && <GesteAbsent geste={absent} donnees={donnees} onAller={onFermer} />}
        {(donnees.pret || donnees.paliers.some((p) => p.gestes.some((g) => g.etat === 'nouveau'))) && (
          <Link to="/prise-en-main" onClick={onFermer} className="mt-3 inline-flex min-h-12 items-center text-[15px] font-semibold text-[color:var(--info)] no-underline">Voir ma prise en main</Link>
        )}
        <div className="mt-3"><Demander referent={donnees.referent} grand /></div>
        <div className={`${CARTE} mt-3 !py-2.5`}>
          <h3 className="m-0 mb-2.5 text-[17px] font-semibold leading-[22px]">Ma prise en main</h3>
          <dl className="m-0 flex gap-2">
            {donnees.paliers.map((p) => {
              const { dits: n, total, fini, annexe, aEnvoyer } = decompte(p.gestes)
              return (
                <div key={p.cle} className="min-w-0 flex-1">
                  <dt className="whitespace-nowrap leading-[19px] text-[color:var(--d)]">{p.titre}</dt>
                  <dd className="m-0 flex items-center gap-[5px] text-xl font-bold leading-6">{total ? <>{n}{' '}<span className="text-[15px] font-normal">sur {total}</span></> : annexe}
                    {fini && <Check size={16} strokeWidth={3} aria-label="terminé" className="text-[color:var(--v)]" />}
                  </dd>
                  {aEnvoyer && <dd className="m-0 text-[13px] text-[color:var(--d)]">{aEnvoyer}</dd>}
                  {total > 0 && annexe && <dd className="m-0 text-[13px] text-[color:var(--l)]">{annexe}</dd>}
                </div>
              )
            })}
          </dl>
        </div>
        <button type="button" role="switch" aria-checked={propose} onClick={basculer}
          className={`${CARTE} mt-3 flex min-h-[68px] w-full !py-2.5 leading-[21px] cursor-pointer items-center gap-3 border-0 text-left text-[15px] font-semibold text-[color:var(--e)]`}>
          <span className="flex-1">Me proposer de l’aide sur les écrans nouveaux</span>
          <span aria-hidden="true" className={`flex h-8 w-14 flex-none items-center rounded-full px-1 ${propose ? 'justify-end bg-[#0c1335]' : 'justify-start bg-[var(--p)]'}`}>
            <span className={`size-6 rounded-full ${propose ? 'bg-[#e2b54a]' : 'bg-white'}`} />
          </span>
        </button>
        {refusReglage && <p role="alert" className="m-0 mt-2 text-[13px] font-semibold text-destructive">Ce réglage n’a pas pu être enregistré sur ce téléphone.</p>}
      </div>
    </aside>
  )
}

export default function PanneauAide({ donnees: recues, ecran, onFermer }) {
  const donnees = useMarquage(recues)
  const telephone = useEstTelephone()
  const croix = useRef(null)
  const { absent, viser } = useViser()
  useEffect(() => {
    const avant = document.activeElement
    croix.current?.focus()
    const echap = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) onFermer() }
    document.addEventListener('keydown', echap)
    return () => { document.removeEventListener('keydown', echap); avant?.focus?.() }
  }, [onFermer])
  useEffect(() => (telephone ? undefined : poserAide()), [telephone])

  if (telephone) return <AideTelephone donnees={donnees} ecran={ecran} onFermer={onFermer} croix={croix} />

  const tous = donnees.paliers.flatMap((p) => p.gestes)
  const premier = donnees.paliers.find((p) => p.cle === 'aujourd_hui')
  // Maquette `Geste` — sur l’écran du jour, tant qu’il y reste un geste, seuls ceux du jour.
  const tousIci = tous.filter((g) => surCetEcran(g, ecran))
  const duPremier = tousIci.filter((g) => premier?.gestes.includes(g))
  const ici = duPremier.some(reste) && duPremier.some((g) => g.chemin === ecran) ? duPremier : tousIci
  const suite = suiteAilleurs(donnees, ici)
  const courant = suite ? undefined : enTete(ici, donnees.geste_suivant)?.cle
  // A2-10 — « aujourd’hui » ne coiffe que des gestes du jour ; sinon on compte les lignes affichées.
  const duJour = ici.every((g) => premier?.gestes.includes(g))
  const compte = premier && decompte(duJour ? premier.gestes : ici)

  return (
    <aside aria-label="Aide" className={`${JETONS} ${PANNEAU} fixed bottom-4 right-4 top-[88px] z-40 flex w-[384px] max-w-[calc(100vw-2rem)] flex-col overflow-y-auto p-5 !shadow-[0_18px_48px_rgba(12,19,53,0.18)]`}>
      <div className="flex items-center justify-between">
        <h2 className={`${TITRE} text-2xl font-bold`}>? Aide</h2>
        <button ref={croix} type="button" aria-label="Fermer l’aide" onClick={onFermer} className={`${BOUTON} size-11 bg-[var(--f)] !px-0`}><X size={18} aria-hidden="true" /></button>
      </div>
      <Nouvelles donnees={donnees} className="mt-3 flex-none" />
      {donnees.attente && <p className="m-0 mt-3 text-[13px]">{donnees.attente}</p>}
      {suite && <Suite geste={suite} onAller={(g, clic) => viser(g, clic, onFermer)} classe="m-0 mb-1 mt-3 text-[13px] font-semibold" />}
      <div className="mb-2 mt-3 flex items-baseline justify-between gap-2 text-[13px]">
        <h3 className="m-0 text-[13px] font-semibold">Les gestes de cet écran</h3>
        {compte && <span className="text-[color:var(--d)]">{compte.total ? <><strong className="text-[color:var(--e)]">{compte.dits} sur {compte.total}</strong>{duJour && ' aujourd’hui'}{compte.aEnvoyer && ` · ${compte.aEnvoyer}`}{compte.annonce && ` · ${compte.annonce}`}</> : compte.annexe}</span>}
      </div>
      {ici.length ? liste(ici, courant, (g, clic) => viser(g, clic, onFermer)) : <p className="m-0 text-[13px] text-[color:var(--d)]">Aucun geste sur cet écran.</p>}
      {absent && <GesteAbsent geste={absent} donnees={donnees} onAller={onFermer} />}
      <Link to="/prise-en-main/gestes" onClick={onFermer} className="inline-flex min-h-11 flex-none items-center self-start px-2.5 text-sm font-semibold text-[color:var(--info)] no-underline">Voir tous mes gestes</Link>
      {(donnees.pret || donnees.paliers.some((p) => p.gestes.some((g) => g.etat === 'nouveau'))) && (
        <Link to="/prise-en-main" onClick={onFermer} className="inline-flex min-h-11 flex-none items-center self-start px-2.5 text-sm font-semibold text-[color:var(--info)] no-underline">Voir ma prise en main</Link>
      )}
      <Demander referent={donnees.referent} />
    </aside>
  )
}

export function PageGestes({ lire }) {
  const donnees = useMarquage(useMoi(lire))
  const { absent, viser } = useViser()
  if (donnees === undefined) return <p role="status" className="p-6 text-sm">Chargement…</p>
  if (!donnees) return <Navigate to="/apps" replace />
  const suite = phraseAConfirmer(donnees)
  return (
    <div className={`${JETONS} ${PANNEAU} mx-auto flex max-w-[640px] flex-col gap-4 p-6`}>
      <h1 className={`${TITRE} text-2xl font-bold`}>Tous mes gestes</h1>
      {suite && <p role="status" className="m-0 text-[15px] font-semibold text-[color:var(--v)]">{suite}</p>}
      {donnees.paliers.filter((p) => p.gestes.length).map((p) => (
        <section key={p.cle} aria-label={p.titre}>
          <h2 className="m-0 mb-2 flex justify-between text-base font-semibold">{p.titre}<span className="text-[13px] text-[color:var(--d)]">{decompte(p.gestes).texte}</span></h2>
          {liste(p.gestes, enTete(donnees.paliers.flatMap((x) => x.gestes), donnees.geste_suivant)?.cle, (g, clic) => viser(g, clic))}
        </section>
      ))}
      {absent && <GesteAbsent geste={absent} donnees={donnees} />}
      <Demander referent={donnees.referent} />
    </div>
  )
}
