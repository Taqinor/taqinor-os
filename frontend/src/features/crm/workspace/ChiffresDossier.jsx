/* L5F-260 — les trois chiffres du dossier, sous les étapes : facture, puissance, devis,
   puis « Devis automatique » et « Calepinage ». Aucun calcul métier : chaque chiffre a la source
   de son bloc (le champ `facture_hiver` de la section Énergie, la conception lue par la
   carte « Conception », `lead.devis[]` de l'onglet Devis).

   Props :
   - state              l'état de la fiche (`{ draft, server }`, celui de useLeadDraft) ;
   - onAjouterFacture() « Ajouter » quand la facture manque ;
   - onOuvrirDevis()    clic sur le chiffre « Devis » ;
   - onDevisAuto()      bouton « Devis automatique » ; absent quand l'onglet Devis, juste à côté, l'offre déjà ;
   - onCalepinage()     bouton « Calepinage » (absent sur un lead d'exemple) ;
   - calepinageNom      ce que fait le bouton, dit au survol et au lecteur d'écran ;
   - devisAutoRefus     texte ou null : refus dit sous les boutons, bouton inactif ;
   - devisAutoRefusDit  ce qui s'écrit à la place du texte (ses liens), quand le compte règle lui-même ;
   - calepinageRefus    texte ou null : idem.

   La facture rangée est toujours MENSUELLE (la section Énergie convertit une saisie
   bimestrielle avant de l'écrire) : « MAD / mois » est donc exact. */
import { useId } from 'react'
import useConceptionLead from './useConceptionLead'
import { getField } from './draftCore'
import { formatKwc, formatNumber } from '../../../lib/format'
import { libelleStatutDevis } from '../../ventes/devisStatuts'
import { devisRetenu } from '../stages'
import { libelleFacture } from './fieldLabels'
import { devisActifs } from './groupesFiche'
import { optionAcceptee } from './lectureConception'
import { phraseNonLivrable, verdictOptionAvec } from '../../ventes/etudeHorairePreviewPur'

const positif = (v) => (Number(v) > 0 ? Number(v) : null)

const format = (kwc) => formatKwc(kwc).replace(/\s*kWc$/, '')

// Les mêmes lectures que CarteConception : option acceptée par le client, sinon retenue servie, valeurs `{ valeur }`.
function puissanceDe({ statut, donnees }, server) {
  // D1 — lead signé : quand la fiche sert la puissance du devis accepté (`conception.devis`), c'est elle, sans attendre
  // ni consulter la conception recalculée depuis. Ses panneaux ne sont pas servis : omis. L'option comptée dans ce kWc
  // n'est pas servie non plus (`conception.devis` = id, reference, statut, kwc) : le chiffre n'en nomme aucune.
  const signe = devisRetenu(server)
  const vendu = server.conception?.devis
  if (signe?.statut === 'accepte' && vendu?.id === signe.id && 'kwc' in vendu) {
    const kwc = positif(vendu.kwc)
    return kwc === null ? { texte: 'Indisponible' }
      : { kwc, texteKwc: format(kwc), panneaux: null, quelle: '', perimee: false }
  }
  if (statut === 'charge') return { texte: '…' }
  if (statut === 'attente') return { texte: 'En calcul' }
  if (statut === 'erreur') return { texte: 'Indisponible' }
  const valeurs = (donnees?.etat !== 'refus' && donnees?.valeurs) || {}
  const acceptee = optionAcceptee(server)
  const retenue = acceptee ?? donnees?.livrabilite?.option ?? donnees?.option_retenue
  const option = valeurs[retenue] ? retenue : (valeurs.sans ? 'sans' : 'avec')
  const table = valeurs[option]
  const kwc = positif(table?.puissance_kwc?.valeur)
  if (kwc === null) return { texte: 'Aucun' }
  // L5F-229 — deux options servies : la carte « Conception » montre deux puissances, le chiffre dit laquelle.
  let quelle = valeurs.sans && valeurs.avec ? `, ${option} batterie` : ''
  let texteKwc = format(kwc)
  let panneaux = positif(table?.nb_panneaux?.valeur)
  // Personne n'a choisi (souhait vide ou « les deux », rien d'accepté) : les deux puissances, la fiche n'en désigne aucune.
  // Une batterie non livrable n'est pas proposée.
  const sans = positif(valeurs.sans?.puissance_kwc?.valeur)
  const avec = positif(valeurs.avec?.puissance_kwc?.valeur)
  if (sans && avec && !['sans', 'avec'].includes(server.batterie_souhaitee)
    && devisRetenu(server)?.statut !== 'accepte' && !phraseNonLivrable(verdictOptionAvec(donnees))) {
    quelle = sans === avec ? '' : ', sans ou avec batterie'
    if (sans !== avec) { texteKwc = `${format(sans)} ou ${format(avec)}`; panneaux = null }
  }
  // `perimee` : les entrées enregistrées ne sont plus celles de ce chiffre, le serveur sert l'ancien le temps du recalcul.
  const montrees = texteKwc.includes(' ou ') ? [sans, avec] : [kwc]
  return { kwc, texteKwc, panneaux, quelle, perimee: Boolean(donnees?.perimee), devisAutre: devisAutre(server, montrees) }
}

// Essai 5 — lead sorti de « Signé » après un changement de facture : le haut disait la puissance recalculée, le devis
// envoyé en portait une autre. Le devis retenu, pas encore accepté, dont la puissance servie (`conception.devis.kwc`)
// n'est aucune de celles montrées : elle est dite à côté, avec son statut.
function devisAutre(server, montrees) {
  const retenu = devisRetenu(server)
  const servi = server.conception?.devis
  const kwc = positif(servi?.kwc)
  if (!retenu || retenu.statut === 'accepte' || servi?.id !== retenu.id || kwc === null) return null
  if (montrees.some((m) => format(m) === format(kwc))) return null
  const mot = retenu.statut === 'brouillon' ? 'en brouillon' : libelleStatutDevis(retenu.statut).toLowerCase()
  return `devis ${mot} : ${format(kwc)}\u00a0kWc`
}

// Combien de devis actifs (le même nombre que le groupe « Devis et conception »), et le statut du devis retenu :
// seul quand tous le partagent, « dont n … » sinon.
function devisDe(server) {
  const actifs = devisActifs(server)
  const statut = (devisRetenu(server) ?? actifs[0])?.statut
  if (!statut) return null
  const n = actifs.filter((d) => d.statut === statut).length
  const mot = libelleStatutDevis(statut).toLowerCase()
  const texte = statut === 'brouillon' ? 'en brouillon' : (n > 1 ? `${mot}s` : mot)
  return { n: actifs.length, texte: n === actifs.length ? texte : `dont ${n} ${texte}` }
}

// L5F-240 — la ligne « Devis et conception » du téléphone : « 5,7 kWc · 1 brouillon », mêmes sources que les chiffres.
export function ResumeDevis({ server }) {
  const { kwc, texteKwc, perimee } = puissanceDe(useConceptionLead(server.id, { creeLe: server.date_creation ?? null }), server)
  const devis = devisDe(server)
  const accord = devis?.texte === 'en brouillon' ? `brouillon${devis.n > 1 ? 's' : ''}` : devis?.texte
  const puissance = kwc ? `${texteKwc}\u00a0kWc${perimee ? ' (recalcul en cours)' : ''}` : null
  return [puissance, devis ? `${devis.n} ${accord}` : null].filter(Boolean).join(' · ') || 'Aucun'
}

export default function ChiffresDossier({
  state, onAjouterFacture, onOuvrirDevis, onDevisAuto, onCalepinage,
  calepinageNom = null, devisAutoRefus = null, devisAutoRefusDit = null, calepinageRefus = null,
}) {
  const server = state?.server ?? {}
  const conception = useConceptionLead(server.id, { creeLe: server.date_creation ?? null })
  const facture = positif(getField(state, 'facture_hiver'))
  const puissance = puissanceDe(conception, server)
  const devis = devisDe(server)
  const id = useId()
  const gestes = [
    onDevisAuto && { cle: 'devis-auto', texte: 'Devis automatique', agir: onDevisAuto, refus: devisAutoRefus, dit: devisAutoRefusDit },
    // Un lead d'exemple n'a pas de calepinage (même règle que le rail).
    !server.exemple && { cle: 'calepinage', texte: 'Calepinage', nom: calepinageNom ? `Calepinage — ${calepinageNom}` : undefined, agir: onCalepinage, refus: calepinageRefus },
  ].filter(Boolean)

  return (
    <div className="lw-chiffres" data-testid="chiffres-dossier">
      <div className="lw-chiffre" data-testid="chiffre-facture">
        <span className="lw-chiffre-nom">{libelleFacture(getField(state, 'ete_differente'))}</span>
        {facture === null ? (
          <button type="button" className="lw-chiffre-ajouter" onClick={() => onAjouterFacture?.()}>
            <span className="lw-chiffre-plus" aria-hidden="true">+</span> Ajouter
          </button>
        ) : (
          <b className="lw-chiffre-n">
            {formatNumber(facture, { maxDecimals: 2 })} <small>MAD / mois</small>
          </b>
        )}
      </div>
      <div className="lw-chiffre" data-testid="chiffre-puissance">
        <span className="lw-chiffre-nom">Puissance{puissance.quelle}</span>
        {puissance.kwc ? (
          <b className="lw-chiffre-n">
            {puissance.texteKwc}{' '}
            <small>kWc{puissance.panneaux ? `, ${puissance.panneaux} panneaux` : ''}</small>
          </b>
        ) : <b className="lw-chiffre-vide">{puissance.texte}</b>}
        {puissance.perimee && (
          <span className="lw-chiffre-perime" role="status">ancien chiffre, recalcul en cours…</span>
        )}
        {puissance.devisAutre && (
          <span className="lw-chiffre-perime" data-testid="chiffre-puissance-devis">{puissance.devisAutre}</span>
        )}
      </div>
      <div className="lw-chiffre" data-testid="chiffre-devis">
        <span className="lw-chiffre-nom">Devis</span>
        <button
          type="button" className="lw-chiffre-lien" onClick={() => onOuvrirDevis?.()}
          aria-label={`Devis : ${devis ? `${devis.n} ${devis.texte}` : 'aucun'}, ouvrir`}
        >
          {devis
            ? <b className="lw-chiffre-n">{devis.n} <small>{devis.texte}</small></b>
            : <b className="lw-chiffre-vide">Aucun</b>}
        </button>
      </div>
      <div className="lw-chiffres-gestes">
        {gestes.map(({ cle, texte, nom, agir, refus }) => (
          <button
            key={cle} type="button" className="lw-chiffres-geste" aria-label={nom}
            disabled={!!refus} title={refus ?? nom}
            aria-describedby={refus ? `${id}-${cle}` : undefined}
            onClick={() => agir?.()}
          >
            {texte}
          </button>
        ))}
      </div>
      {gestes.filter((g) => g.refus).map((g) => (
        <p key={g.cle} id={`${id}-${g.cle}`} className="lw-chiffres-refus">{g.dit ?? g.refus}</p>
      ))}
    </div>
  )
}
