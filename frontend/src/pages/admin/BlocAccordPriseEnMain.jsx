/* PEM44 — la carte « Prise en main » du nouvel employé (maquette `DirNouvelEmploye`).
   Le serveur garde le dernier mot : il refuse en clair un référent ou un geste qui ne va pas. */
import { RefreshCw } from 'lucide-react'
import { Interrupteur } from '../../features/onboarding/priseEnMain/directeur'
import { CARTE, CHAMP, TITRE, compter, de, prenom } from '../../features/onboarding/priseEnMain/outils'

const PROFILS = [
  ['debute', 'Débute dans le métier', 'Tous les gestes, pas à pas'],
  ['metier', 'A déjà du métier', 'L’essentiel de la maison'],
]
const PALIERS = [['aujourd_hui', 'Aujourd’hui'], ['cette_semaine', 'Cette semaine'], ['ensuite', 'Ensuite']]

// Depuis « Nouvel employé », la carte est là avant même le rôle : elle dit ce qui manque.
export function CarteSansGeste({ role, lecture, children }) {
  return (
    <section aria-label="Prise en main" className={`${CARTE} flex min-w-0 flex-1 flex-col gap-4 px-[26px] py-[22px]`}>
      <h3 className={`${TITRE} text-lg`}>Prise en main</h3>
      <p className="m-0 rounded-xl bg-[var(--f)] px-3.5 py-3 text-[13px] text-[color:var(--d)]">
        {(!role && 'Choisissez le rôle : les gestes à apprendre s’affichent ici.')
          || (lecture ? `Le rôle ${role.nom} n’a pas de geste à apprendre : rien ne s’affichera sur ce compte.` : 'Lecture des gestes…')}
      </p>
      {children}
    </section>
  )
}

export default function BlocAccordPriseEnMain({ gestes, corps, changer, role, nom, referents, compteCree, sansNumero, children }) {
  const choisi = referents.find((u) => u.id === corps.referent)
  const cocher = (cle, su) => changer({ sait_deja: su ? [...corps.sait_deja, cle] : corps.sait_deja.filter((c) => c !== cle) })

  return (
    <section aria-label="Prise en main" className={`${CARTE} flex min-w-0 flex-1 flex-col gap-4 px-[26px] py-[22px]`}>
      <div className="flex flex-wrap items-center justify-between gap-3 [&_button]:w-auto [&_button]:flex-row-reverse">
        <h3 className={`${TITRE} text-lg`}>Prise en main</h3>
        {!compteCree && <Interrupteur libelle="Accorder la prise en main" actif={corps.accorde} onChange={(accorde) => changer({ accorde })} />}
      </div>
      {corps.accorde && (
        <>
          <div className="flex flex-wrap items-start gap-4">
            <div role="group" aria-label="Profil" className="flex min-w-[300px] flex-1 gap-2.5">
              {PROFILS.map(([valeur, titre, sous]) => (
                <button key={valeur} type="button" aria-pressed={corps.profil === valeur} onClick={() => changer({ profil: valeur })}
                  className={`min-h-[62px] flex-1 cursor-pointer rounded-xl border border-solid px-3.5 py-1 text-left ${corps.profil === valeur ? 'border-[#0c1335] bg-[#0c1335] text-white dark:border-[#e2b54a] dark:bg-[#e2b54a] dark:text-[#0c1335]' : 'border-[var(--t)] bg-[var(--s)] text-[color:var(--e)]'}`}>
                  <span className="block text-sm font-bold">{titre}</span>
                  <span className="block text-xs opacity-80">{sous}</span>
                </button>
              ))}
            </div>
            <label className="w-[240px] text-[13px] font-semibold text-[color:var(--d)]">Référent
              <select className={`${CHAMP} mt-1 font-normal`} value={corps.referent ?? ''}
                onChange={(e) => changer({ referent: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Choisir un référent…</option>
                {referents.map((u) => <option key={u.id} value={u.id}>{u.nom}{u.role && ` (${u.role})`}</option>)}
              </select>
              {choisi && <span className="mt-1 block text-xs font-normal">C’est {prenom(choisi.nom)} qui dira quand la prise en main {de(nom ? prenom(nom) : 'cette personne')} est terminée.</span>}
            </label>
          </div>
          {sansNumero && gestes.some((g) => g.cle === 'noter_appel') && (
            <p role="status" className="m-0 rounded-xl bg-[var(--f)] px-3.5 py-3 text-[13px] font-semibold">Sans numéro, cette personne ne pourra pas s’exercer à appeler.</p>
          )}
          <p className="m-0 text-sm font-semibold">{compter(gestes.length, 'geste')}, {gestes.length > 1 ? 'tirés' : 'tiré'} de ce que le rôle {role.nom} a le droit de faire</p>
          <div className="grid items-start gap-3.5 md:grid-cols-3">
            {PALIERS.map(([cle, titre]) => [cle, titre, gestes.filter((g) => g.palier === cle)]).map(([cle, titre, liste]) => (
              <div key={cle}>
                <div className="flex items-baseline justify-between border-0 border-b border-solid border-[var(--t)] pb-2">
                  <h4 className={`${TITRE} text-sm`}>{titre}</h4>
                  <span className="text-xs text-[color:var(--l)]">{compter(liste.length, 'geste')}</span>
                </div>
                {liste.length === 0 && (
                  <p className="m-0 mt-2 text-xs text-[color:var(--d)]">
                    {cle === 'ensuite' && corps.profil === 'metier' ? 'Rien ensuite : ce profil reçoit l’essentiel de la maison.' : 'Aucun geste à ce palier.'}
                  </p>
                )}
                <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
                  {liste.map((g) => {
                    const su = corps.sait_deja.includes(g.cle)
                    return (
                      <li key={g.cle}>
                        <label className={`flex min-h-[62px] cursor-pointer flex-col justify-between rounded-xl px-2.5 py-[7px] ${su ? 'bg-[#e9ebf4] dark:bg-[var(--p)]' : 'bg-[var(--f)]'}`}>
                          <span className="text-[13px] font-semibold leading-4">{g.titre}</span>
                          <span className="flex items-center gap-1.5 text-xs text-[color:var(--d)]">
                            <input type="checkbox" aria-label={`Sait déjà : ${g.titre}`} checked={su} onChange={(e) => cocher(g.cle, e.target.checked)} className="m-0 size-4 accent-[#0c1335]" />
                            sait déjà
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
          <p className="m-0 flex items-start gap-2.5 rounded-xl bg-[var(--f)] px-3.5 py-3 text-[13px] text-[color:var(--d)]">
            <RefreshCw size={15} aria-hidden="true" className="mt-0.5 flex-none" />
            <span>Si le rôle change, la liste suit toute seule.
              {`${role.nom} `.startsWith('Commercial ') && ` Une fiche d’exemple sera proposée à ${nom ? prenom(nom) : 'cette personne'}. Elle n’entre dans aucun chiffre.`}
            </span>
          </p>
        </>
      )}
      {children}
    </section>
  )
}
