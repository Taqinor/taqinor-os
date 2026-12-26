import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import BarcodeScanner from '../../pwa/BarcodeScanner'
import stockApi from '../../../api/stockApi'
import useComptage from './comptage/useComptage'
import Telephone from './comptage/Telephone'
import ChoixLieu from './comptage/ChoixLieu'

/* Stock L5 — compter au téléphone, un article à la fois. Sans `?comptage=`, on choisit d'abord le lieu. */
export default function CompterTelephone() {
  const [params, setParams] = useSearchParams()
  const id = params.get('comptage')
  const comptage = useComptage(id)
  const naviguer = useNavigate()
  const [scan, setScan] = useState(false)
  const [avis, setAvis] = useState(null)
  const ligne = params.get('ligne')
  const aller = (l) => setParams(l ? { comptage: id, ligne: String(l) } : { comptage: id }, { replace: true })

  const lu = async (code) => {
    setScan(false)
    setAvis(null)
    try {
      const { data } = await stockApi.resolveCode(code)
      const produit = data?.produit?.id ?? data?.id
      const trouvee = comptage.lignes.find((l) => l.produit === produit)
      if (trouvee) aller(trouvee.id)
      else setAvis("Cet article n'est pas sur cette feuille.")
    } catch {
      setAvis('Code non reconnu.')
    }
  }

  if (!id) return <ChoixLieu onComptage={(n) => setParams({ comptage: String(n) })} />
  return (
    <>
      <Telephone comptage={comptage} ligne={ligne ? Number(ligne) : null} aller={aller} avis={avis}
        onFinir={() => naviguer('/stock/aujourdhui')} onScanner={() => setScan(true)} />
      {scan && (
        <div className="st-tc__scan" role="dialog" aria-label="Scanner un article">
          <BarcodeScanner onDetected={lu} onClose={() => setScan(false)} />
          <button type="button" className="st-bouton st-bouton--contour" onClick={() => setScan(false)}>Fermer</button>
        </div>
      )}
    </>
  )
}
