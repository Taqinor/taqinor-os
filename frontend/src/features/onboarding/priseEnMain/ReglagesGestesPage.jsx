/* PEM46 — le réglage des gestes (maquette `DirReglages`). Les comptes viennent du registre servi ;
   on masque ou on affiche, on ne rédige rien et rien n'est décoché. */
import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check } from 'lucide-react'
import { lireRegistre, reglerRegistre } from './directeurApi'
import { Attente, Cadre, Erreur, Interrupteur } from './directeur'
import {
  CARTE, LIEN, OR, TITRE,
  erreursDe, useLecture,
} from './outils'

const ROLES = ['Commercial', 'Technicien']
const PALIERS = [['aujourd_hui', 'Aujourd’hui'], ['cette_semaine', 'Cette semaine'], ['ensuite', 'Ensuite']]

function Table({ role, gestes, envoi, masquer }) {
  const modules = [...new Set(gestes.map((g) => g.module))]
  return (
    <section className={`${CARTE} px-4 py-3`}>
      <table aria-label={`Gestes du ${role}`} className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="h-6 text-[color:var(--l)]">
            {['Geste', 'Rôle', 'Se coche tout seul quand', 'État'].map((t) => <th key={t} scope="col" className="pr-2 font-normal">{t}</th>)}
            <th scope="col"><span className="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {modules.map((module) => (
            <Fragment key={module}>
              <tr>
                <th scope="colgroup" colSpan={5} className={`${TITRE} border-0 border-b-2 border-solid border-[var(--e)] pt-2 text-left text-[13px] !font-bold`}>{module}</th>
              </tr>
              {gestes.filter((g) => g.module === module).map((g) => (
                <tr key={g.cle} className="[&>*]:border-0 [&>*]:border-t [&>*]:border-solid [&>*]:border-[var(--t)]">
                  <th scope="row" className={`py-1 pr-2 text-left text-[13px] font-bold ${g.masque ? 'text-[color:var(--l)]' : ''}`}>{g.titre}</th>
                  <td className="pr-2 text-[color:var(--d)]">{g.role}</td>
                  <td className="pr-2 text-[color:var(--d)]">{g.se_coche_quand}</td>
                  <td className={`whitespace-nowrap pr-2 ${g.masque || !g.en_service ? 'text-[color:var(--l)]' : 'font-bold text-[color:var(--v)]'}`}>
                    {g.masque ? 'masqué par vous' : g.en_service ? 'en service' : 'fonction éteinte'}
                  </td>
                  <td className="text-right">
                    <button type="button" className={LIEN} disabled={envoi} aria-label={`${g.masque ? 'Afficher' : 'Masquer'} : ${g.titre}`}
                      onClick={() => masquer(g)}>{g.masque ? 'Afficher' : 'Masquer'}</button>
                  </td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </section>
  )
}

// Ce qu'un Commercial reçoit : les gestes montrés, palier par palier.
function Apercu({ gestes }) {
  return (
    <section aria-label="Ce que voit un Commercial" className={`${CARTE} flex flex-col gap-4 p-5`}>
      <h2 className={`${TITRE} text-base`}>Ce que voit un Commercial</h2>
      {PALIERS.map(([cle, titre]) => (
        <div key={cle}>
          <h3 className={`${TITRE} mb-1 text-sm`}>{titre}</h3>
          <ul className="m-0 list-none p-0">
            {gestes.filter((g) => g.palier === cle).map((g) => (
              <li key={g.cle} className="border-0 border-t border-solid border-[var(--t)] py-2">
                <span className="block text-sm font-bold">{g.titre}</span>
                <span className="block text-xs text-[color:var(--d)]">{g.pourquoi}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

export default function ReglagesGestesPage() {
  const { donnees, erreur, remplacer } = useLecture(lireRegistre)
  const [envoi, setEnvoi] = useState(false)
  const [refus, setRefus] = useState(null)
  const [apercu, setApercu] = useState(false)
  if (!donnees) return <Attente erreur={erreur} />

  const { gestes, total, en_service: enService } = donnees
  const masques = gestes.filter((g) => g.masque).length
  async function regler(corps) {
    setEnvoi(true)
    setRefus(null)
    try {
      remplacer(await reglerRegistre(corps))
    } catch (e) {
      setRefus(Object.values(erreursDe(e)).join(' '))
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Cadre actif="reglages">
    <div className="flex flex-col gap-2">
      <Link to="/prises-en-main" className={`${LIEN} self-start`}><ArrowLeft size={16} aria-hidden="true" />Retour à Qui en est où</Link>
      <div className="flex flex-wrap items-stretch gap-4">
        <div className="flex min-w-[320px] flex-1 items-center gap-3 rounded-2xl border border-solid border-[#bfdfcf] bg-[#e8f4ee] px-[18px] py-2 dark:border-[#24523f] dark:bg-[#10291f]">
          <Check size={20} aria-hidden="true" className="flex-none text-[color:var(--v)]" />
          <div>
          <h1 className={`${TITRE} text-base text-[#155c41] dark:text-[#8fdcb9]`}>
            {total} gestes, {enService === total ? 'tous reliés à une fonction en service' : `dont ${enService} reliés à une fonction en service`}.
            {masques > 0 && ` ${masques} masqué${masques > 1 ? 's' : ''} par vous.`}
          </h1>
          <p className="m-0 mt-1 text-xs">Chaque fonction de l’application apporte ses gestes. Vous n’avez rien à rédiger : vous pouvez seulement en masquer. Un geste masqué affiche « masqué par vous ».</p>
          </div>
        </div>
        <div className={`${CARTE} flex w-[250px] items-center px-4 [&_button]:flex-row-reverse`}>
          <Interrupteur libelle="Prise en main proposée aux nouveaux comptes" actif={donnees.proposer_nouveaux_comptes} disabled={envoi}
            onChange={(v) => regler({ proposer_nouveaux_comptes: v })} />
        </div>
        <button type="button" className={`${OR} self-center`} onClick={() => setApercu(!apercu)}>
          {apercu ? 'Revenir aux réglages' : 'Voir comme un Commercial'}
        </button>
      </div>
      <Erreur>{refus}</Erreur>
      {apercu ? <Apercu gestes={gestes.filter((g) => g.role === 'Commercial' && !g.masque && g.en_service)} /> : (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          {ROLES.map((role) => (
            <Table key={role} role={role} envoi={envoi} gestes={gestes.filter((g) => g.role === role)}
              masquer={(g) => regler({ cle: g.cle, masque: !g.masque })} />
          ))}
        </div>
      )}
    </div>
    </Cadre>
  )
}
