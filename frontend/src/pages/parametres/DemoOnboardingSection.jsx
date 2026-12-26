// NTDMO27 — onglet Paramètres « Démo & Onboarding » : mode présentation
// (NTDMO10) et remise à zéro de la démo (NTDMO7). Chacun porte sa propre garde
// « société de démonstration » ; la page ne propose l'onglet qu'à elles.
import PresentationModeToggle from './PresentationModeToggle'
import DemoResetButton from './DemoResetButton'

export default function DemoOnboardingSection() {
  return (
    <div className="flex flex-col gap-4">
      <PresentationModeToggle />
      <DemoResetButton />
    </div>
  )
}
