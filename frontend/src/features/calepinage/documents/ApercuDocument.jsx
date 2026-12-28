import { useEffect, useState } from 'react'
import { ArrowDownToLine, Maximize } from 'lucide-react'
import Vignette from './Vignettes'
import { imageSvg } from './apercuDxf'

/* ACAL1726 — la colonne d'APERÇU de l'étape Documents (maquette v2 `Documents.dc.html`, 320 px) : la feuille du
   document choisi, son titre, « Aperçu » (le geste d'origine : le document en grand, dans un onglet) et
   « Télécharger » (le même téléchargement que la carte). Cette colonne ne FAIT que montrer :
   - pièce `documents/` à aperçu HTML servi (`apercu: 'html'`) : la PREMIÈRE PAGE RÉELLE, lue par `chargerHtml`
     (le même appel que « Aperçu »), dans un cadre isolé (`sandbox` : aucun script) ramené à la largeur de la feuille ;
   - pièce PDF de `sorties/` disponible : la PREMIÈRE PAGE du vrai PDF (`chargerPdf` : les mêmes octets que « Télécharger »),
     dessinée par pdfjs chargé À LA DEMANDE (`premierePagePdf`, import dynamique). L93 (ACAL1834) — tant qu'elle se prépare, le
     modèle est là ET le dit ; elle le remplace dès qu'elle arrive, même tard (avant : abandonnée au bout de 15 s, le modèle
     passait pour l'aperçu). Un PDF refusé ou illisible est dit, avec le geste qui reste ;
   - DXF : l'image que le serveur rend depuis le fichier lui-même (ACAL1307, `apercuDxf.js`) ;
   - lecture refusée : le MODÈLE de page de son type (la vignette agrandie), dit comme tel — jamais un faux plan du
     projet ni un chiffre inventé ;
   - pièce indisponible : le modèle grisé et le motif servi. */

const LARGEUR_PAGE = 794 // une page A4 à 96 dpi : la largeur à laquelle le HTML servi est mis en page
const LARGEUR_FEUILLE = 304

/* L93H-2 (ACAL1726) — le HTML servi est le document ENTIER, d'un seul tenant : la garde, puis le sommaire et la synthèse se suivaient
   sur la même feuille. Page 1 du PDF = la garde seule, dans les marges du gabarit serveur (`gabarit_document`, 24/14/20 mm). */
const STYLE_PAGE_1 = `<style>
body:has(> .page-de-garde) { position: relative; box-sizing: border-box; width: 210mm; height: 297mm; margin: 0; padding: calc(24mm + 8px) calc(14mm + 8px) 20mm; overflow: hidden; }
body:has(> .page-de-garde) > .page-de-garde ~ * { display: none !important; }
body:has(> .page-de-garde) > .gabarit-entete { position: absolute; left: 50%; bottom: 273mm; width: max-content; max-width: 182mm; transform: translateX(-50%); }
body:has(> .page-de-garde) > .gabarit-pied { position: absolute; left: 14mm; top: 277mm; width: max-content; max-width: 182mm; }
</style>`
const premierePageSeule = (html) => (html.includes('</head>') ? html.replace('</head>', `${STYLE_PAGE_1}</head>`) : html)

/** La première page réelle, en lecture seule. `html` est du texte servi par le serveur, jamais exécuté. La feuille prend la
    largeur que la hauteur du cadre permet (CSS) ; la page suit à la même échelle. */
function PremierePage({ html, titre }) {
  return (
    <span className="cdoc-feuille-reelle" data-testid="cal-docs-colonne-feuille-reelle">
      <iframe title={`Première page : ${titre}`} sandbox="" srcDoc={premierePageSeule(html)} tabIndex={-1}
        style={{ width: LARGEUR_PAGE, height: Math.round(LARGEUR_PAGE * 1.414) }} />
    </span>
  )
}

export default function ApercuDocument({ carte, enCours, apercuEnVol = false, onApercu, onTelecharger, chargerHtml, chargerPdf = null, note = null, destinataire = null, avisEntier = false }) {
  const [lu, setLu] = useState({ cle: null, html: null })
  const [page, setPage] = useState({ cle: null, image: null })
  const dxf = carte.apercu === 'dxf'
  const pdfReel = (dxf || carte.apercu === 'pdf') && carte.disponible && typeof chargerPdf === 'function'
  useEffect(() => {
    if (!pdfReel) return undefined
    let vivant = true
    const dire = (lue) => { if (vivant) setPage({ cle: carte.cle, image: lue }) }
    ;(async () => {
      const blob = await chargerPdf(carte)
      if (!blob) return null
      if (dxf) return imageSvg(blob)
      const { default: premierePagePdf } = await import('./premierePagePdf')
      return premierePagePdf(blob, LARGEUR_FEUILLE)
    })().then((image) => dire(typeof image === 'string' && image ? image : null)).catch(() => dire(null))
    return () => { vivant = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relire seulement quand la pièce choisie change
  }, [pdfReel, carte.cle])
  const image = pdfReel && page.cle === carte.cle ? page.image : null
  const reel = carte.apercu === 'html' && carte.disponible && typeof chargerHtml === 'function'
  useEffect(() => {
    if (!reel) return undefined
    let vivant = true
    Promise.resolve(chargerHtml(carte))
      .then((html) => { if (vivant) setLu({ cle: carte.cle, html: typeof html === 'string' && html.trim() ? html : null }) })
      .catch(() => { if (vivant) setLu({ cle: carte.cle, html: null }) })
    return () => { vivant = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relire seulement quand la pièce choisie change
  }, [reel, carte.cle])
  const html = reel && lu.cle === carte.cle ? lu.html : null
  const lecture = html || image || !(reel || pdfReel) ? null : (reel ? lu.cle : page.cle) === carte.cle ? 'refusee' : 'en_cours'
  return (
    <div className="cdoc-apercu-col" data-testid="cal-docs-colonne-apercu" data-document={carte.cle}>
      <section className="cdoc-apercu" aria-label="Aperçu du document choisi">
        <div className="cdoc-apercu-feuille" data-disponible={carte.disponible ? 'oui' : 'non'}>
          {html ? <PremierePage html={html} titre={carte.titre} /> : image ? (
            <span className="cdoc-feuille-reelle cdoc-feuille-image" data-testid="cal-docs-colonne-feuille-pdf">
              <img src={image} alt={`${dxf ? 'Aperçu' : 'Première page'} : ${carte.titre}`} />
            </span>
          ) : <Vignette nom={carte.vignette} grande />}
        </div>
        <div className="cdoc-apercu-pied">
          <div className="cdoc-apercu-titres">
            <span className="cdoc-apercu-titre">{carte.titre}</span>
            <span className="cdoc-apercu-sous" data-testid="cal-docs-colonne-legende">
              {html || image ? (dxf ? 'Aperçu du plan' : 'Aperçu de la première page') : 'Modèle de page de ce document'}
            </span>
            {lecture === 'en_cours' ? <span className="cdoc-apercu-sous" role="status">{dxf ? 'L’image' : 'La première page'} se prépare : elle remplacera ce modèle.</span> : null}
            {lecture === 'refusee' ? <span className="cdoc-apercu-sous">{dxf ? 'L’image' : 'La première page'} n’a pas pu être lue. « Aperçu » relance sa préparation.</span> : null}
            {/* D107-9 — à qui la pièce s'adresse, quand son titre ne le dit pas déjà (« Plan de pose pour l'équipe »). */}
            {destinataire && !/pour l.équipe/i.test(carte.titre) ? <span className="cdoc-apercu-sous" data-testid={`cal-docs-public-${carte.cle}`}>{destinataire}</span> : null}
            {/* ACAL1723 — la carte livre le schéma ; le plan de câblage (modules teintés), même pièce qu'en Expert, se prend ici (L93). */}
            {carte.livre ? (
              <button type="button" className="cdoc-carte-lien" disabled={!carte.disponible || !carte.entree?.disponible || enCours}
                data-testid={`cal-docs-plan-cablage-${carte.cle}`} onClick={() => onTelecharger({ ...carte, livre: undefined })}>
                Plan de câblage
              </button>
            ) : null}
            {avisEntier ? <span className="cdoc-apercu-sous">{carte.avis}</span> : null}
            {carte.precision ? <span className="cdoc-apercu-sous">{carte.precision}</span> : null}
            {/* P101-15 — un Aperçu prend des secondes : l'attente se dit. */}
            {apercuEnVol ? <span className="cdoc-apercu-sous" role="status">Préparation de l’aperçu, patientez…</span> : null}
            {/* le motif SERVI en entier (la carte le coupe à une ligne) */}
            {!carte.disponible && carte.motif
              ? <span className="cdoc-apercu-motif" data-testid="cal-docs-colonne-motif">{carte.motif}</span> : null}
          </div>
          <div className="cdoc-apercu-actions">
            {carte.apercu ? (
              <button type="button" className="cdoc-bouton" disabled={!carte.disponible}
                data-testid={`cal-docs-apercu-${carte.cle}`} onClick={() => onApercu(carte)}>
                <Maximize size={16} aria-hidden="true" />Aperçu
              </button>
            ) : null}
            <button type="button" className="cdoc-bouton cdoc-bouton-marine" disabled={!carte.disponible || enCours}
              aria-busy={enCours || undefined} data-testid={`cal-docs-colonne-telecharger-${carte.cle}`}
              onClick={() => onTelecharger(carte)}>
              <ArrowDownToLine size={16} aria-hidden="true" />Télécharger
            </button>
          </div>
        </div>
      </section>
      {note}
    </div>
  )
}
