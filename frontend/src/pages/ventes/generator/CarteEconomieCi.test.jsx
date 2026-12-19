// CIQ223 — la carte « Économies » C&I est servie par le serveur : seule la
// réponse HTTP est simulée, À LA FORME du contrat `economie_ci.json` ; jamais
// le moteur. Run : npx vitest run src/pages/ventes/generator/CarteEconomieCi.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useState } from 'react'
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react'

const api = vi.hoisted(() => ({ economieCiPreview: vi.fn() }))
vi.mock('../../../api/ventesApi', () => ({ default: api }))

import CarteEconomieCi from './CarteEconomieCi'
import { useApercuEconomieCi, lignesEconomieCi } from '../../../features/ventes/quote/hooks/useApercuEconomieCi'
import { saisiesEconomieCi, ECO_CI_VIDE } from '../../../features/ventes/quote/etudeMarcheBloc'
import { ecoCiDepuisSaisies } from '../../../features/ventes/quote/reouverture'
import { documentContrat, exempleContrat } from '../../../test/fixtures/contractSamples'

const CONTRAT = documentContrat('ventes', 'economie_ci')
const apercu = (variante) => ({ donnees: exempleContrat('ventes', 'economie_ci', variante) })

beforeEach(() => { vi.clearAllMocks() })

describe('E7d (revue lot 4, M1) — retour sur investissement : celui de la MÊME réponse que le TRI et la VAN', () => {
  it('la ligne des indicateurs lit le retour de l’aperçu C&I (jamais le payback d’un autre devis)', () => {
    const conception = exempleContrat('ventes', 'conception_lead')
    const autreDevis = conception.valeurs.sans.payback.valeur
    const ind = CONTRAT.exemple.indicateurs
    const memeReponse = ind.retour_dixieme_ans ?? ind.retour_ans
    expect(memeReponse).not.toBe(autreDevis)
    render(<CarteEconomieCi apercu={apercu('exemple')} paybackServi={{ paybackSans: autreDevis, paybackAvec: null }} />)
    const ligne = screen.getByTestId('eco-ci-indicateurs').textContent
    // Même règle d'arrondi que le TRI voisin (un décimal quand le dixième est servi).
    const attendu = ind.retour_dixieme_ans != null ? memeReponse.toFixed(1) : String(memeReponse)
    expect(ligne).toContain(`retour : ${attendu.replace('.', ',')} ans`)
    expect(ligne).not.toContain(`retour : ${String(autreDevis).replace('.', ',')} ans`)
  })
})

describe('CIQ223 — CarteEconomieCi', () => {
  it('statut omis ⇒ motif affiché et aucun nombre', () => {
    render(<CarteEconomieCi apercu={apercu('exemple_omis')} />)
    expect(screen.getByTestId('eco-ci-omis'))
      .toHaveTextContent(CONTRAT.exemple_omis.motifs_omission[0])
    expect(screen.queryByTestId('eco-ci-resultat')).toBeNull()
    expect(screen.queryByText(/MAD/)).toBeNull()
  })

  it('base « deux » ⇒ deux colonnes HT et TTC ; VAN omise avec son motif', () => {
    render(<CarteEconomieCi apercu={apercu('exemple')} />)
    expect(CONTRAT.exemple.base).toBe('deux')
    expect(screen.getByText('Économie HT')).toBeInTheDocument()
    expect(screen.getByText('Économie TTC')).toBeInTheDocument()
    const jalons = screen.getByTestId('eco-ci-jalons')
    expect(jalons).toHaveTextContent('HT')
    expect(jalons).toHaveTextContent('TTC')
    expect(screen.getByTestId('eco-ci-van-motif')).toHaveTextContent(CONTRAT.exemple.indicateurs.van_motif)
    expect(screen.getByTestId('eco-ci-indicateurs'))
      .toHaveTextContent(`sur ${CONTRAT.exemple.indicateurs.tri_horizon_ans} ans`)
  })

  it('deux options ⇒ économie, retour et TRI de l’option « avec batterie » à côté de l’offre réseau', () => {
    // `option_avec` de l'aperçu C&I (forme décrite dans `etude_ci_preview.json`) :
    // chiffres servis par le serveur, jamais recalculés ici.
    const avec = {
      kwc: 34.32, cout_vente_ht: 267050, economie_annuelle_mad: 63012, retour_simple_ans: 4.3,
      batterie: { nom: 'Batterie 16 kWh', quantite: 3, capacite_utile_kwh: 45.81 },
      economie_ci: { statut: 'calcule', economie_annee1: { total_mad: 63012, total_mad_ttc: 75612.62 } },
      economie_flux: {
        base: 'deux',
        indicateurs: { tri_pct: 21.7967, tri_horizon_ans: 25, retour_ans: 5, retour_dixieme_ans: 4.3 },
        jalons: [{ annee: 10, cumul_mad: 600000 }], jalons_ttc: [{ annee: 10, cumul_mad: 720000 }],
      },
    }
    const { unmount } = render(<CarteEconomieCi apercu={apercu('exemple')} optionAvec={avec} />)
    const bloc = screen.getByTestId('eco-ci-deux-options')
    expect(bloc).toHaveTextContent('Sans batterie')
    expect(bloc).toHaveTextContent('Avec batterie')
    expect(screen.getByTestId('eco-ci-deux-economie')).toHaveTextContent(/63\s?012 MAD/)
    // ACAL1213 — chaque colonne lit son propre retour : l'offre réseau (sans dixième) garde
    // son entier, l'option « avec » (4,3 servi) s'affiche au dixième.
    const sansRetour = CONTRAT.exemple.indicateurs.retour_ans
    expect(CONTRAT.exemple.indicateurs.retour_dixieme_ans).toBeUndefined()
    expect(screen.getByTestId('eco-ci-deux-retour')).toHaveTextContent(`${sansRetour} ans`)
    const [, colSans, colAvec] = screen.getByTestId('eco-ci-deux-retour').querySelectorAll('td')
    expect(colSans).toHaveTextContent(`${sansRetour} ans`)
    expect(colSans).not.toHaveTextContent('4,3')
    expect(colAvec).toHaveTextContent('4,3 ans')
    expect(bloc).toHaveTextContent('21,8 % sur 25 ans')
    expect(screen.getByTestId('eco-ci-avec-systeme')).toHaveTextContent('3 × Batterie 16 kWh')
    expect(screen.getByTestId('eco-ci-avec-systeme')).toHaveTextContent('34,32 kWc')
    expect(screen.getByTestId('eco-ci-avec-jalons')).toHaveTextContent('TTC')
    expect(screen.getByText('Détail — option sans batterie')).toBeInTheDocument()
    unmount()
    // Offre réseau omise : l'option batterie reste dite, sans chiffre inventé en face.
    const { unmount: fin } = render(<CarteEconomieCi apercu={apercu('exemple_omis')} optionAvec={avec} />)
    expect(screen.getByTestId('eco-ci-deux-economie')).toHaveTextContent('—')
    expect(screen.getByTestId('eco-ci-deux-economie')).toHaveTextContent(/63\s?012 MAD/)
    fin()
    // Sans option batterie : rien de neuf à l'écran.
    render(<CarteEconomieCi apercu={apercu('exemple')} />)
    expect(screen.queryByTestId('eco-ci-deux-options')).toBeNull()
    expect(screen.queryByText('Détail — option sans batterie')).toBeNull()
  })

  it('BT ⇒ mention, aucun montant de revente ; MT ⇒ la revente servie', () => {
    const { unmount } = render(<CarteEconomieCi apercu={apercu('exemple')} />)
    expect(CONTRAT.exemple.revente.statut).toBe('absente_bt')
    expect(screen.getByTestId('eco-ci-revente')).toHaveTextContent(CONTRAT.exemple.revente.mentions[0])
    expect(screen.queryByText(/Revente MT/)).toBeNull()
    unmount()
    render(<CarteEconomieCi apercu={apercu('exemple_industriel_mt')} />)
    expect(screen.getByText(/Revente MT/)).toBeInTheDocument()
  })

  it('saisie rapide ⇒ seule la DERNIÈRE réponse s’affiche (jamais une réponse périmée)', async () => {
    const attentes = []
    api.economieCiPreview.mockImplementation(() => new Promise((ok) => attentes.push(ok)))
    function Harnais() {
      const [n, setN] = useState(1)
      const ap = useApercuEconomieCi({ saisies: { n } }, { delai: 0 })
      return (
        <>
          <button type="button" onClick={() => setN(2)}>suivant</button>
          <CarteEconomieCi apercu={ap} />
        </>
      )
    }
    render(<Harnais />)
    await waitFor(() => expect(attentes).toHaveLength(1))
    act(() => { screen.getByText('suivant').click() })
    await waitFor(() => expect(attentes).toHaveLength(2))
    // la réponse de la saisie DÉPASSÉE arrive après : jetée
    await act(async () => { attentes[0]({ data: exempleContrat('ventes', 'economie_ci', 'exemple_omis') }) })
    expect(screen.queryByTestId('eco-ci-omis')).toBeNull()
    await act(async () => { attentes[1]({ data: exempleContrat('ventes', 'economie_ci', 'exemple') }) })
    expect(await screen.findByTestId('eco-ci-resultat')).toBeInTheDocument()
  })

  it('enregistrer → rouvrir → enregistrer sans toucher = saisies_economie_ci identiques', () => {
    const stocke = CONTRAT.saisies_economie_ci.exemple_industriel_mt
    const ecran = ecoCiDepuisSaisies(stocke)
    expect(saisiesEconomieCi(ecran, { aujourdhui: '2030-01-01' })).toEqual(stocke)
    expect(saisiesEconomieCi(ECO_CI_VIDE)).toBeNull()
  })
})

// ══ CIQ224 — volet INTERNE : offre de financement et offre CSE ══════════════
describe('CIQ224 — VoletInterneEconomieCi', () => {
  it('offre sans source ⇒ le 400 du serveur s’affiche sous le champ nommé', async () => {
    const detail = 'offre_financement.source : le financement se construit seulement depuis une offre ÉCRITE.'
    api.economieCiPreview.mockRejectedValue({ response: { status: 400, data: { detail, champ: 'offre_financement.source' } } })
    function Harnais() {
      const [eco, setEco] = useState({ ...ECO_CI_VIDE })
      const ap = useApercuEconomieCi({ saisies: eco }, { delai: 0 })
      return <CarteEconomieCi apercu={ap} eco={eco} setEcoChamp={(c, v) => setEco((e) => ({ ...e, [c]: v }))} />
    }
    render(<Harnais />)
    expect(await screen.findByTestId('erreur-offre_financement.source')).toHaveTextContent('offre ÉCRITE')
  })

  it('taux vide ⇒ aucun taux affiché ; le volet lit la réponse INTERNE, jamais economie_ci_publique', () => {
    const interne = exempleContrat('ventes', 'economie_ci', 'exemple_industriel_mt')
    expect(interne.financement.taux_annuel_pct ?? null).toBeNull()
    const donnees = { ...interne, economie_ci_publique: { financement: { echeance_mad: 999999 } } }
    render(<CarteEconomieCi apercu={{ donnees }} eco={ECO_CI_VIDE} setEcoChamp={() => {}} />)
    const f = screen.getByTestId('eco-ci-financement')
    expect(f).toHaveTextContent(interne.financement.libelle_client)
    expect(f).not.toHaveTextContent(/Taux écrit/)
    expect(f).not.toHaveTextContent('999')
  })

  it('CEC15 — apport, frais (> 0) et retour de l’offre servis ; omis sans la clé', () => {
    const interne = exempleContrat('ventes', 'economie_ci', 'exemple_industriel_mt')
    const fin = interne.financement
    const { unmount } = render(<CarteEconomieCi apercu={{ donnees: interne }} eco={ECO_CI_VIDE} setEcoChamp={() => {}} />)
    const o = screen.getByTestId('eco-ci-financement-offre')
    expect(o).toHaveTextContent(/Apport à la signature : 180\s000 MAD/)
    expect(o).not.toHaveTextContent(/Frais de l'offre/)
    expect(o).toHaveTextContent(`Retour sur l'offre : ${String(fin.retour_offre_ans).replace('.', ',')} ans`)
    expect(screen.getByTestId('eco-ci-financement')).toHaveTextContent(/écart 8\s529 MAD/)
    unmount()
    const sans = { ...fin, apport_mad: 0, frais_mad: 0 }
    delete sans.retour_offre_ans
    render(<CarteEconomieCi apercu={{ donnees: { ...interne, financement: sans } }} eco={ECO_CI_VIDE} setEcoChamp={() => {}} />)
    expect(screen.queryByTestId('eco-ci-financement-offre')).toBeNull()
  })

  it('hors du générateur (aucune saisie possible) : le volet n’est pas rendu', () => {
    render(<CarteEconomieCi apercu={apercu('exemple_industriel_mt')} />)
    expect(screen.queryByTestId('eco-ci-volet-interne')).toBeNull()
  })

  it('enregistrer → rouvrir → enregistrer : offres de financement et CSE identiques', () => {
    const stocke = {
      ...CONTRAT.saisies_economie_ci.exemple_industriel_mt,
      offre_cse_concurrente: { tarif_kwh_ht: 0.95, duree_ans: 20, indexation_pct_an: null, source: 'offre écrite du 01/09/2026' },
    }
    expect(saisiesEconomieCi(ecoCiDepuisSaisies(stocke), { aujourdhui: '2030-01-01' })).toEqual(stocke)
  })

  it('R1-09 — « 7,5 » dans le taux d’actualisation se lit 7,5 (jamais 75)', () => {
    const setEcoChamp = vi.fn()
    render(<CarteEconomieCi apercu={{}} eco={ECO_CI_VIDE} setEcoChamp={setEcoChamp} />)
    fireEvent.change(document.getElementById('gen-eco-taux'), { target: { value: '7,5' } })
    expect(setEcoChamp).toHaveBeenLastCalledWith(
      'taux_actualisation_client', expect.objectContaining({ valeur_pct: '7.5' }))
  })
})


describe('Lot 11 — les lignes envoyées à l’aperçu C&I sont NETTES de la remise de ligne (comme le PDF)', () => {
  it('une remise de ligne de 10 % baisse le HT et le TTC transmis', () => {
    const [l] = lignesEconomieCi([{ produit: 1, quantite: 2, taux_tva: 20, prix_unit_ttc: 120, remise: 10 }])
    expect(l.totaux.ttc).toBeCloseTo(216, 2)
    expect(l.totaux.ht).toBeCloseTo(180, 2)
  })
  it('sans remise de ligne, rien ne change', () => {
    const [l] = lignesEconomieCi([{ produit: 1, quantite: 2, taux_tva: 20, prix_unit_ttc: 120 }])
    expect(l.totaux.ttc).toBeCloseTo(240, 2)
  })
  it('ACAL1213 — une ligne optionnelle est dite optionnelle : le serveur la sort de l’investissement, comme l’API du devis', () => {
    // Sans le drapeau, l'aperçu comptait l'onduleur optionnel : 4,6 ans à l'écran contre 3,6 servis (test_ciq118).
    const [opt, ferme] = lignesEconomieCi([
      { produit: 1, quantite: 1, taux_tva: 20, prix_unit_ttc: 120, optionnelle: true },
      { produit: 2, quantite: 1, taux_tva: 20, prix_unit_ttc: 120 }])
    expect(opt.optionnelle).toBe(true)
    expect(ferme.optionnelle).toBe(false)
  })
})

describe('ACAL1214 — le libellé servi, jamais un code de poste', () => {
  it('l’exemple du contrat ⇒ « Énergie tranche 2 » et aucun « tranche_2 »', () => {
    const { container } = render(<CarteEconomieCi apercu={apercu('exemple')} />)
    expect(screen.getByTestId('eco-ci-postes')).toHaveTextContent('Énergie tranche 2')
    expect(screen.getByTestId('eco-ci-factures')).toHaveTextContent('Énergie, toutes tranches')
    expect(container).not.toHaveTextContent(/tranche_2/)
    expect(container).not.toHaveTextContent(/tranche_1\+tranche_2/)
  })
  it('une omission ou un motif qui porte « (D-CIQ-n) » s’affiche sans ce code, et sans la clé de l’omission', () => {
    const base = exempleContrat('ventes', 'economie_ci', 'exemple')
    const donnees = { ...base, omissions: [{ cle: 'cle_technique_inconnue', motif: 'site MT : visite avant le devis final (D-CIQ-5); surface' }] }
    const { container, unmount } = render(<CarteEconomieCi apercu={{ donnees }} />)
    expect(screen.getByTestId('eco-ci-omissions')).toHaveTextContent('site MT : visite avant le devis final; surface')
    expect(container).not.toHaveTextContent(/D-CIQ/)
    expect(container).not.toHaveTextContent('cle_technique_inconnue')
    unmount()
    const omis = exempleContrat('ventes', 'economie_ci', 'exemple_omis')
    render(<CarteEconomieCi apercu={{ donnees: { ...omis, motifs_omission: ['TVA inconnue (D-CIQ-3)'] } }} />)
    expect(screen.getByTestId('eco-ci-omis')).toHaveTextContent('TVA inconnue')
    expect(screen.getByTestId('eco-ci-omis')).not.toHaveTextContent(/D-CIQ/)
  })
})
