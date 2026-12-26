import { useRef, useState } from 'react'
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
  const poignee = useRef(null)
  // L'avis d'un code lu ne survit pas au changement d'article.
  const aller = (l) => { setAvis(null); setParams(l ? { comptage: id, ligne: String(l) } : { comptage: id }, { replace: true }) }

  const lu = async (code) => {
    setScan(false)
    setAvis(null)
    let data
    try {
      ({ data } = await stockApi.resolveCode(code))
    } catch (e) {
      // 404 et 400 : le serveur a lu le code et ne le connaît pas. Sans réponse, il n'a rien lu.
      const statut = e?.response?.status
      const texte = statut === 404 || statut === 400 ? 'Code inconnu'
        : e?.response ? "Le code n'a pas été lu. Réessayez." : "Sans réseau : le code n'est pas lu."
      setAvis({ texte, chercher: true })
      return
    }
    const produit = data?.produit?.id ?? (data?.type && data.type !== 'produit' ? undefined : data?.id)
    const trouvee = comptage.lignes.find((l) => l.produit === produit)
    if (!trouvee) return setAvis({ texte: "Cet article n'est pas sur cette feuille.", chercher: true })
    const avant = await poignee.current?.quitter(trouvee.id)
    if (avant === false) return
    aller(trouvee.id)
    setAvis(avant ?? null)
  }

  if (!id) return <ChoixLieu onComptage={(n) => setParams({ comptage: String(n) })} />
  return (
    <>
      <Telephone comptage={comptage} ligne={ligne ? Number(ligne) : null} aller={aller} avis={avis} poignee={poignee} onContinuer={() => setAvis(null)}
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
