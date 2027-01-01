// CAL213 — encart « Calepinage retenu » de la fiche chantier : apparaît
// quand le chantier a un calepinage retenu (CAL245), disparaît sinon.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

const navigateMock = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useNavigate: () => navigateMock }
})

import CalepinageRetenuCard from './CalepinageRetenuCard'
import calepinageApi from '../../api/calepinageApi'
import installationsApi from '../../api/installationsApi'
import { downloadBlob } from '../../utils/downloadBlob'
import { exempleContrat } from '../../test/fixtures/contractSamples'

vi.mock('../../api/calepinageApi', () => ({
  default: { calepinages: { telechargerDocument: vi.fn() } },
}))
vi.mock('../../utils/downloadBlob', () => ({
  downloadBlob: vi.fn(),
  filenameFromResponse: (_r, secours) => secours,
}))

// Échantillon du contrat CAL245 (voir
// apps/installations/contract_samples/calepinage_retenu.json) — mêmes clés,
// jamais un mock inventé.
const CALEPINAGE = {
  calepinage_id: 7,
  kwc: 8.64,
  nb_modules: 12,
  planche_url: '/calepinage/7',
  plan_pose_url: '/ventes/devis/103/3d',
  plan_pose_pdf_url: '/calepinage/calepinages/7/plan-pose.pdf/',
}

function wrap(ui) {
  return <MemoryRouter>{ui}</MemoryRouter>
}

beforeEach(() => vi.clearAllMocks())

describe('CalepinageRetenuCard (CAL213)', () => {
  it('ne rend rien quand le chantier n\'a pas de calepinage retenu', () => {
    const { container } = render(wrap(<CalepinageRetenuCard calepinage={null} />))
    expect(container).toBeEmptyDOMElement()
  })

  it('affiche le kWc, le nombre de modules et les deux liens', () => {
    render(wrap(<CalepinageRetenuCard calepinage={CALEPINAGE} />))
    expect(screen.getByText('Calepinage retenu')).toBeInTheDocument()
    expect(screen.getByText('8.64 kWc')).toBeInTheDocument()
    expect(screen.getByText('12 modules')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Voir le calepinage' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Plan de pose 3D' })).toBeInTheDocument()
  })

  it('ACAL903 : « Plan de pose (PDF) » télécharge en blob, la page 3D reste', async () => {
    calepinageApi.calepinages.telechargerDocument.mockResolvedValue({ data: 'blob' })
    render(wrap(<CalepinageRetenuCard calepinage={CALEPINAGE} />))
    await userEvent.click(screen.getByRole('button', { name: 'Plan de pose (PDF)' }))
    expect(calepinageApi.calepinages.telechargerDocument).toHaveBeenCalledWith(
      '/calepinage/calepinages/7/plan-pose.pdf/', undefined, { suppressErrorToast: true })
    expect(downloadBlob).toHaveBeenCalledWith('blob', 'plan-pose.pdf')
    await userEvent.click(screen.getByRole('button', { name: 'Plan de pose 3D' }))
    expect(navigateMock).toHaveBeenCalledWith('/ventes/devis/103/3d')
  })

  it('ACAL903 : le bouton PDF suit la clé plan_pose_pdf_url de l’échantillon calepinage_retenu', async () => {
    const bloc = exempleContrat('installations', 'calepinage_retenu').calepinage
    expect(Object.keys(bloc)).toContain('plan_pose_pdf_url')
    calepinageApi.calepinages.telechargerDocument.mockResolvedValue({ data: 'blob' })
    render(wrap(<CalepinageRetenuCard calepinage={bloc} />))
    await userEvent.click(screen.getByRole('button', { name: 'Plan de pose (PDF)' }))
    expect(calepinageApi.calepinages.telechargerDocument).toHaveBeenCalledWith(
      bloc.plan_pose_pdf_url, undefined, { suppressErrorToast: true })
    await userEvent.click(screen.getByRole('button', { name: 'Plan de pose 3D' }))
    expect(navigateMock).toHaveBeenCalledWith(bloc.plan_pose_url)
  })

  it('ACAL903 : un refus du serveur s’affiche sous le bouton', async () => {
    calepinageApi.calepinages.telechargerDocument.mockRejectedValue(new Error('409'))
    render(wrap(<CalepinageRetenuCard calepinage={CALEPINAGE} />))
    await userEvent.click(screen.getByRole('button', { name: 'Plan de pose (PDF)' }))
    expect(await screen.findByTestId('acal903-erreur-pdf')).toHaveTextContent('n’a pas pu être produit')
  })

  it('L93F-17 : le technicien affecté n’a aucun lien fermé, et ouvre le plan de SON chantier sur place', async () => {
    const plan = exempleContrat('installations', 'calepinage_plan_pose', 'exemple')
    const lire = vi.spyOn(installationsApi, 'getPlanPose').mockResolvedValue({ data: plan })
    render(wrap(<CalepinageRetenuCard installationId={66} calepinage={{
      ...CALEPINAGE, planche_url: null, plan_pose_url: null, plan_pose_pdf_url: null,
    }}
    />))
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Voir le plan de pose'])
    await userEvent.click(screen.getByRole('button', { name: 'Voir le plan de pose' }))
    expect(await screen.findByTestId('plan-pose-image')).toBeInTheDocument()
    expect(lire).toHaveBeenCalledWith(66)
    await userEvent.click(screen.getByRole('button', { name: 'Fermer le plan de pose' }))
    expect(screen.queryByTestId('plan-pose-image')).not.toBeInTheDocument()
  })

  it('ACAL274 : affiche le kWc VENDU puis le dessin et l’écart', () => {
    render(wrap(<CalepinageRetenuCard calepinage={{
      ...CALEPINAGE, kwc: 6.6, nb_modules: 12, kwc_source: 'devis',
      dessin_kwc: 8.52, ecart_kwc: 1.92,
    }}
    />))
    expect(screen.getByText('6.6 kWc')).toBeInTheDocument()
    expect(screen.getByText(/vendus/)).toBeInTheDocument()
    expect(screen.getByText(/dessin : 8\.52 kWc/)).toHaveTextContent('écart +1.92 kWc')
    expect(screen.queryByText('8.52 kWc')).not.toBeInTheDocument()
  })

  it('ACAL274 : sans kWc vendu, aucune mention vendus ni dessin', () => {
    render(wrap(<CalepinageRetenuCard calepinage={{ ...CALEPINAGE, kwc_source: 'calepinage' }} />))
    expect(screen.queryByText(/vendus/)).not.toBeInTheDocument()
    expect(screen.queryByText(/dessin :/)).not.toBeInTheDocument()
  })

  it('navigue vers la planche puis vers le plan de pose au clic', async () => {
    const user = userEvent.setup()
    render(wrap(<CalepinageRetenuCard calepinage={CALEPINAGE} />))

    await user.click(screen.getByRole('button', { name: 'Voir le calepinage' }))
    expect(navigateMock).toHaveBeenCalledWith('/calepinage/7')

    await user.click(screen.getByRole('button', { name: 'Plan de pose 3D' }))
    expect(navigateMock).toHaveBeenCalledWith('/ventes/devis/103/3d')
  })

  it('affiche un tiret quand kWc/nb_modules sont null (calepinage posé mais non simulé)', () => {
    render(wrap(<CalepinageRetenuCard calepinage={{
      ...CALEPINAGE, kwc: null, nb_modules: null,
    }}
    />))
    const tirets = screen.getAllByText('—')
    expect(tirets).toHaveLength(2)
  })

  it('omet un lien absent sans planter (planche_url ou plan_pose_url manquant)', () => {
    render(wrap(<CalepinageRetenuCard calepinage={{
      ...CALEPINAGE, plan_pose_url: null,
    }}
    />))
    expect(screen.getByRole('button', { name: 'Voir le calepinage' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Plan de pose 3D' })).not.toBeInTheDocument()
  })
})
