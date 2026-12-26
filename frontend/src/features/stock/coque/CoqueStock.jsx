import { useMemo, useState } from 'react'
import { matchPath, useLocation } from 'react-router-dom'
import useEstTelephone from '../../../hooks/useEstTelephone'
import useDocumentTitle from '../../../hooks/useDocumentTitle'
import Bandeau from './Bandeau'
import Rail from './Rail'
import Onglets from './Onglets'
import { ContexteStock } from './contexteCoque'
import { titreDe } from '../vues'

/* Stock L5 — la coque du module (maquette approuvée le 26/12/2026, docs/audits/l5-stock/maquettes/).
   Bureau : bandeau (titre, recherche), rail de cinq vues et « Plus », l'écran à droite, sans le cadre de l'ERP.
   Téléphone : quatre onglets en bas ; un écran `plein: true` tient toute la hauteur, un écran d'avant
   (`plein: 'bureau'`) garde le cadre mobile de l'ERP et sa barre du haut.
   `config` est le module.config du Stock, passé par lui (aucun import croisé ici). */
export default function CoqueStock({ config, children }) {
  const { pathname } = useLocation()
  const telephone = useEstTelephone()
  const [placeSousTitre, poserSousTitre] = useState(null)
  const [placeAction, poserAction] = useState(null)
  const [titreEcran, poserTitre] = useState(null)
  const titre = titreEcran ?? titreDe(pathname)
  useDocumentTitle(titre)
  const coque = useMemo(
    () => ({ config, telephone, placeSousTitre, placeAction, poserTitre }),
    [config, telephone, placeSousTitre, placeAction],
  )
  // Sans le cadre de l'ERP, l'écran porte le repère `main` ; dans le cadre mobile, l'ERP a déjà le sien.
  const ecranNeuf = (config?.routes ?? []).some((r) => r.plein === true && matchPath(r.path, pathname))
  const horsCadre = !telephone || ecranNeuf
  const Ecran = horsCadre ? 'main' : 'div'
  return (
    <ContexteStock.Provider value={coque}>
      <div className="stock-l5 st-coque" data-forme={telephone ? 'telephone' : 'bureau'} data-cadre={horsCadre ? 'plein' : 'erp'}>
        {!telephone && <Bandeau titre={titre} principal={ecranNeuf} poserSousTitre={poserSousTitre} poserAction={poserAction} />}
        {!telephone && <Rail config={config} />}
        <Ecran className="st-coque__ecran">{children}</Ecran>
        {telephone && <Onglets config={config} />}
      </div>
    </ContexteStock.Provider>
  )
}
