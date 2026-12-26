/* La prise en main de la commerciale là où elle ARRIVE au téléphone (maquette `TelCommercial`) :
   les paliers et, sous le pouce, sa file du jour. Ne rend rien sans accord ; fonction éteinte,
   aucun appel. Le Technicien a son propre écran (« Ma journée »). */
import { Link } from 'react-router-dom'
import { useModuleActif } from '../../../hooks/useModuleActif'
import CartePriseEnMain from './CartePriseEnMain'
import { estTechnicien, useFin } from './commun'
import { lirePriseEnMain } from './priseEnMainApi'
import usePriseEnMain from './usePriseEnMain'

export default function CarteAccueil({ className = '' }) {
  const allumee = useModuleActif('prise_en_main')
  const donnees = usePriseEnMain(allumee ? lirePriseEnMain : null)
  const { retiree } = useFin(donnees)
  if (!donnees || retiree || estTechnicien(donnees)) return null
  return (
    <div className={`flex flex-col gap-2 rounded-[22px] bg-[#f5f4f0] p-2 dark:bg-[#0c1335] ${className}`}>
      <h2 className="m-0 px-2 pt-1 text-xl font-bold text-[#0c1335] dark:text-[#f5f4f0]">Ma prise en main</h2>
      <CartePriseEnMain variante="paliers" donnees={donnees} />
      <Link to="/crm/relances" className="flex h-[52px] flex-none items-center justify-center rounded-2xl bg-[#e2b54a] text-[17px] font-bold text-[#0c1335] no-underline shadow-[0_8px_20px_rgba(201,154,43,0.38)]">
        Ouvrir ma file du jour
      </Link>
    </div>
  )
}
