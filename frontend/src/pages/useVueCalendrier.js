import { useMemo, useState } from 'react'
import useEstTelephone from '../hooks/useEstTelephone'

// TT-63 — vue (Jour / Semaine / Mois), date affichée et bornes lues au serveur.
// Par défaut : Jour au téléphone, Mois au bureau.
export default function useVueCalendrier(today) {
  const telephone = useEstTelephone()
  const [vue, setVue] = useState(() => (telephone ? 'jour' : 'mois'))
  const [jour, setJour] = useState(today)
  const [monthStart, setMonthStart] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1))

  const { from, to } = useMemo(() => {
    const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
    if (vue === 'jour') return { from: jour, to: jour }
    if (vue === 'semaine') {
      const lundi = plus(jour, -((jour.getDay() + 6) % 7))
      return { from: lundi, to: plus(lundi, 6) }
    }
    // Mois : semaines complètes, comme MonthGrid les calcule.
    const year = monthStart.getFullYear()
    const month = monthStart.getMonth()
    const mondayOffset = (monthStart.getDay() + 6) % 7
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const total = Math.ceil((mondayOffset + daysInMonth) / 7) * 7
    const first = new Date(year, month, 1 - mondayOffset)
    return { from: first, to: plus(first, total - 1) }
  }, [vue, jour, monthStart])

  // En changeant de vue, on reste dans la période qu'on regardait.
  const changerVue = (v) => {
    const memeMois = jour.getFullYear() === monthStart.getFullYear() && jour.getMonth() === monthStart.getMonth()
    if (v === 'mois') setMonthStart(new Date(jour.getFullYear(), jour.getMonth(), 1))
    else if (vue === 'mois' && !memeMois) setJour(monthStart)
    setVue(v)
  }

  return { vue, changerVue, jour, setJour, monthStart, setMonthStart, from, to }
}
