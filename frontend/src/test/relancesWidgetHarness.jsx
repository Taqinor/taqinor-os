import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import WidgetEnCoque from './WidgetEnCoque'

/* Rendu COMMUN des suites du cockpit « Relances du jour » (ENF19). */
export function mount(props) {
  return render(
    <MemoryRouter>
      <WidgetEnCoque {...props} />
    </MemoryRouter>,
  )
}
