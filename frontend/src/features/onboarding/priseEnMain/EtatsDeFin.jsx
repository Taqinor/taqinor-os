/* PEM34 — la fin validée et les gestes nouveaux (maquettes `Termine` et
   `Nouveaute`). « Terminée » ne vient que de `pret`, écrit par le référent :
   jamais déduit des gestes faits. */
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { ArrowRight, Check, CircleHelp, Minus, X } from 'lucide-react'
import {
  BOUTON, JETONS, OR, PANNEAU, TITRE, chemin, decompte, estTechnicien, heure, jour, prenomDe, retourDuMetier,
} from './commun'
import installationsApi from '../../../api/installationsApi'
import { todayLocalIso } from '../../../lib/dateLocale'
import { fetchAllPages } from '../../../utils/fetchAllPages'
import { remettrePlusTard, signalerOuverture } from './priseEnMainApi'
import { useViser } from './viser'
import GesteAbsent from './GesteAbsent'

const gestesDe = (donnees) => donnees.paliers.flatMap((p) => p.gestes)

const sans = (promesse) => { Promise.resolve(promesse).catch(() => {}) }
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

// Ce qui est fait et ce qui était déjà su, sans rien gonfler.
function bilan(faits, total, sait) {
  if (!total) return `Vous saviez déjà ${sait > 1 ? `ces ${sait} gestes` : 'ce geste'}`
  const fait = faits === total
    ? (total > 1 ? `Vos ${total} gestes sont faits` : 'Votre geste est fait')
    : `${pluriel(faits, 'geste')} fait${faits > 1 ? 's' : ''} sur ${total}`
  return sait ? `${fait}, ${sait} que vous saviez déjà` : fait
}

function detail(g) {
  if (g.etat === 'fait') return g.fait_le ? `Fait le ${jour(g.fait_le)} à ${heure(g.fait_le)}` : 'Fait'
  if (g.etat !== 'sait_deja') return 'Pas encore fait'
  const par = g.preuve?.match(/^Coché par (.+?)(?:, à l'accord)?$/)?.[1]
  return `Vous saviez déjà${par ? `, noté par ${par}` : ''}`
}

function Rond({ etat }) {
  const teinte = etat === 'fait' ? 'bg-[var(--vf)] text-[color:var(--v)]' : 'bg-[var(--p)] text-[color:var(--d)]'
  return (
    <span aria-hidden="true" className={`flex size-6 flex-none items-center justify-center rounded-full ${teinte}`}>
      {etat === 'fait' && <Check size={14} strokeWidth={3} />}
      {etat === 'sait_deja' && <Minus size={14} strokeWidth={3} />}
    </span>
  )
}

function Termine({ donnees, prenom }) {
  const { pret, mot } = donnees
  const { faits, total, sus } = decompte(gestesDe(donnees))
  // `valide_soi_meme` : le Directeur a validé à la place du référent. `par` est son nom.
  const par = pret.valide_soi_meme ? pret.par : prenomDe(pret.par)
  const quand = `le ${jour(pret.le)} à ${heure(pret.le)}`
  const autonome = faits === total
  const retour = retourDuMetier(donnees)
  return (
    <article className={`${JETONS} ${PANNEAU} mx-auto flex max-w-[1000px] flex-col px-5 pb-[22px] pt-[30px] lg:min-h-[796px] lg:px-10`}>
      <span aria-hidden="true" className="flex size-[72px] flex-none items-center justify-center self-center rounded-full bg-[#1e7a57] text-white"><Check size={40} strokeWidth={2.6} /></span>
      <h1 className={`${TITRE} mt-3.5 text-center text-[30px] font-bold leading-[1.2] !tracking-[-0.02em] lg:text-[38px]`}>
        {autonome ? 'Vous êtes autonome' : 'Votre prise en main est validée'}{prenom ? `, ${prenom}` : ''}.
      </h1>
      <p className="m-0 mt-1.5 text-center text-sm text-[color:var(--d)]">
        {bilan(faits, total, sus)}.{faits > 0 && ' Voici les dates, palier par palier.'}
      </p>
      <div className="mt-6 flex flex-col gap-7 lg:flex-row">
        {donnees.paliers.map((p) => (
          <section key={p.cle} aria-label={p.titre} className="min-w-0 flex-1">
            <div className="flex min-h-[30px] items-baseline justify-between gap-2">
              <h2 className={`${TITRE} text-base font-semibold`}>{p.titre}</h2>
              <span className={`text-xs font-semibold ${decompte(p.gestes).fini ? 'text-[color:var(--v)]' : 'text-[color:var(--d)]'}`}>{decompte(p.gestes).total ? `${decompte(p.gestes).dits} sur ${decompte(p.gestes).total}` : decompte(p.gestes).texte}</span>
            </div>
            <ul className="m-0 list-none p-0">
              {p.gestes.map((g) => (
                <li key={g.cle} className="flex min-h-[52px] items-center gap-2.5 border-0 border-t border-solid border-[var(--t)]">
                  <Rond etat={g.etat} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold leading-[18px]">{g.titre}</span>
                    <span className="block text-xs text-[color:var(--d)]">{detail(g)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <section aria-label="Validation" className="mt-5 flex min-h-[92px] flex-wrap items-center gap-4 rounded-2xl bg-[var(--f)] px-5 py-3">
        <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-full bg-[var(--a)] font-bold text-[color:var(--at)]">{par?.[0]}</span>
        <div className="min-w-0 flex-1">
          <span className={`${TITRE} block text-base font-semibold`}>
            {`${par} a validé votre prise en main, ${quand}`}
          </span>
          {mot && (
            <>
              <span className="mt-1 block text-sm text-[color:var(--d)]">« {mot.texte} »</span>
              {/* Signé seulement quand le mot n'est pas de celui qui a validé. */}
              {mot.auteur !== pret.par && <span className="block text-xs text-[color:var(--l)]">{mot.auteur}, le {jour(mot.le)} à {heure(mot.le)}</span>}
            </>
          )}
        </div>
        <span className="flex h-7 items-center gap-1.5 rounded-full bg-[var(--vf)] px-3 text-[13px] font-bold text-[color:var(--v)]"><Check size={14} strokeWidth={3} aria-hidden="true" />Validée</span>
      </section>
      <div className="min-h-4 flex-1" />
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex flex-1 items-center gap-2.5 text-sm text-[color:var(--d)]"><CircleHelp size={20} aria-hidden="true" />Tout reste sous ? Aide, pour revoir un geste quand vous voulez.</span>
        <Link to={retour.vers} className={`${OR} !text-base`}>{retour.libelle}<ArrowRight size={20} aria-hidden="true" /></Link>
      </div>
      <p className="m-0 mt-3.5 border-0 border-t border-solid border-[var(--t)] pt-3 text-center text-[13px] text-[color:var(--l)]">Quand une fonction changera, vous verrez seulement ce qui est nouveau.</p>
    </article>
  )
}

/* B4-07 — Technicien sans AUCUNE intervention à venir : « essayer » mènerait à un écran vide.
   Vrai seulement si la lecture aboutit et ne rend rien ; en panne, le lien reste. */
function useSansIntervention(terrain) {
  const [vide, setVide] = useState(false)
  useEffect(() => {
    if (!terrain) return undefined
    let vivant = true
    fetchAllPages((page, taille) => Promise.resolve(installationsApi.getInterventions(
      { date_from: todayLocalIso(), page, ...taille }, { suppressErrorToast: true })).then((r) => r.data))
      .then((d) => { if (vivant) setVide((d?.results ?? d)?.length === 0) })
      .catch(() => {})
    return () => { vivant = false }
  }, [terrain])
  return vide
}

/* Maquette `Nouveaute` : la même petite carte sur /prise-en-main et, au bureau, à côté de l'écran
   de travail (`titre="h2"`, « Plus tard » la range). */
export function Nouveaute({ donnees, nouveaux, titre = 'h1', onPlusTard }) {
  const Titre = titre
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { absent, viser } = useViser()
  const [fermee, setFermee] = useState(false)
  const { pret } = donnees
  const [geste] = nouveaux
  const sansIntervention = useSansIntervention(estTechnicien(donnees))
  const plusTard = () => { sans(remettrePlusTard()); if (onPlusTard) onPlusTard(); else navigate('/apps') }
  // Déjà sur l'écran du geste : le lien seul ne ferait rien, on montre son repère.
  const essayer = (clic) => { if (chemin(geste) === pathname) viser(geste, clic) }
  return (
    <div className={`${JETONS} mx-auto flex w-full max-w-[340px] flex-col gap-4`}>
      {!fermee && (
        <section aria-label="Nouveau pour vous" className={`${PANNEAU} relative !rounded-[20px] px-5 pb-5 pt-[18px]`}>
          <button type="button" aria-label="Fermer pour de bon" onClick={() => { sans(signalerOuverture(geste.cle)); setFermee(true) }}
            className={`${BOUTON} absolute right-2 top-2 size-11 !px-0 bg-transparent !text-[color:var(--d)]`}><X size={18} aria-hidden="true" /></button>
          <div className="flex items-center gap-2 pr-10">
            <span className="flex h-6 items-center rounded-full bg-[var(--a)] px-2.5 text-xs font-bold text-[color:var(--at)]">Nouveau</span>
            <span className="text-[13px] font-semibold text-[color:var(--d)]">Nouveau pour vous · {pluriel(nouveaux.length, 'geste')}</span>
          </div>
          <Titre className={`${TITRE} mt-4 text-lg font-semibold leading-6`}>{geste.titre}</Titre>
          <p className="m-0 mt-2 text-[13px] leading-[19px] text-[color:var(--d)]">À quoi ça sert : {geste.pourquoi} Se coche tout seul quand {geste.se_coche_quand}.</p>
          {sansIntervention
            ? <p className="m-0 mt-3.5 text-[13px] font-semibold leading-[19px]">Vous n’avez pas encore d’intervention : ce geste se fera sur la prochaine.</p>
            : (
              <Link to={chemin(geste)} onClick={essayer}
                className={`${BOUTON} mt-3.5 bg-[#0c1335] !text-white dark:bg-[#e2b54a] dark:!text-[#0c1335]`}>{/devis|ma-journee/.test(chemin(geste)) ? retourDuMetier(donnees).essayer : 'L’essayer maintenant'}</Link>
            )}
          {absent && <GesteAbsent geste={absent} donnees={donnees} />}
          <button type="button" onClick={plusTard} className={`${BOUTON} mx-auto mt-2 bg-transparent !text-[color:var(--info)]`}>Plus tard</button>
        </section>
      )}
      <section aria-label="Ma prise en main" className={`${PANNEAU} flex gap-3 !rounded-[20px] px-5 py-[18px]`}>
        <span aria-hidden="true" className="flex size-8 flex-none items-center justify-center rounded-full bg-[var(--vf)] text-[color:var(--v)]"><Check size={18} strokeWidth={3} /></span>
        <div>
          <span className="block text-sm font-semibold">{pret ? 'Prise en main terminée, rien n’a été décoché.' : 'Rien n’a été décoché.'}</span>
          {pret && <span className="mt-1 block text-[13px] text-[color:var(--d)]">Validée par {pret.valide_soi_meme ? pret.par : prenomDe(pret.par)} le {jour(pret.le)}</span>}
          <Link to="/prise-en-main/gestes" className="inline-flex min-h-11 items-center text-sm font-semibold text-[color:var(--info)] no-underline">Revoir mes gestes</Link>
        </div>
      </section>
    </div>
  )
}

export default function EtatsDeFin({ donnees }) {
  const prenom = useSelector((s) => s.auth.user?.first_name)
  const nouveaux = gestesDe(donnees).filter((g) => g.etat === 'nouveau')
  return nouveaux.length
    ? <Nouveaute donnees={donnees} nouveaux={nouveaux} />
    : <Termine donnees={donnees} prenom={prenom} />
}
