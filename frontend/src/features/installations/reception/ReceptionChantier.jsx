import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import installationsApi from '../../../api/installationsApi'
import documentsApi from '../../../api/documentsApi'
import { formatNumber, toNumber } from '../../../lib/format'
import BandeauChantier from '../coque/BandeauChantier'
import Carte from '../coque/Carte'
import SignatureActeDialog from '../../../pages/installations/contrats/SignatureActeDialog'
import Confirmation from '../../../pages/installations/contrats/Confirmation'
import { actionPrincipale, detailErreur, libelleStatut } from '../../../pages/installations/contrats/outils'

/* ACHT1380 — « Réception avec le client » (tablette, maquette Reception) : les
   gestes EXISTANTS de la réception rangés sur un écran. Chaque geste appelle la
   route d'aujourd'hui : recette (lecture), réserves (ajouter / lever), pack de
   remise (lire / générer), acte « Réception des travaux » du dossier
   contractuel (émettre / signer, mêmes dialogues que l'onglet Contrats). Aucun
   montant calculé : le reste à régler est celui servi par `argent`, rien sinon.
   Le détail complet reste dans la fiche (onglets Jalons, Documents, Contrats). */

const VERIFS = [
  ['Les documents du dossier', ['doc_dossier_ok', 'doc_schema_ok', 'doc_datasheets_ok']],
  ["L'inspection visuelle", ['visuel_structure_ok', 'visuel_cablage_ok', 'visuel_terre_ok']],
  ['Les essais électriques', ['continuite_terre_ok', 'polarite_ok', 'isolement_ok']],
  ['La performance et la sécurité', ['performance_ok', 'securite_coupure_ok', 'securite_signalisation_ok']],
]
const RESULTAT = { en_cours: 'Recette en cours', conforme: 'Conforme', reserves: 'Conforme avec réserves', non_conforme: 'Non conforme' }
const ETAT_ACTE = { brouillon: 'À émettre', emis: 'À faire signer', signe: 'Signée', annule: 'Annulée' }
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`
const dateFr = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : null)
const lire = (r) => (r.status === 'fulfilled' ? r.value?.data ?? null : null)

function etatVerif(fiche, cles) {
  const vals = cles.map((c) => fiche[c])
  if (vals.some((v) => v === false)) return { cle: 'non', texte: 'Non conforme' }
  if (vals.every((v) => v === true)) return { cle: 'oui', texte: 'Conforme' }
  return { cle: 'vide', texte: 'À renseigner' }
}

export default function ReceptionChantier() {
  const [params] = useSearchParams()
  const id = Number(params.get('id')) || null
  const [d, setD] = useState(null)
  const [texte, setTexte] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState({})
  const [aEmettre, setAEmettre] = useState(false)
  const [aSigner, setASigner] = useState(false)

  const charger = useCallback(() => Promise.allSettled([
    installationsApi.getInstallation(id), installationsApi.getReservesChantier(id),
    installationsApi.getPackRemise(id), documentsApi.dossierContrats(id), installationsApi.getChantierArgent(id),
  ]).then(async (r) => {
    const inst = lire(r[0])
    const recette = inst ? await (inst.type_installation === 'agricole'
      ? installationsApi.getRecettePompage(id) : installationsApi.getRecette(id)).then((x) => x.data, () => null) : null
    setD({ inst, recette, reserves: Array.isArray(lire(r[1])) ? lire(r[1]) : [], pack: lire(r[2]),
      dossier: lire(r[3]), argent: lire(r[4]), erreurDossier: r[3].status === 'rejected' ? await detailErreur(r[3].reason) : null })
  }), [id])

  useEffect(() => { if (id) charger() }, [id, charger])

  const geste = async (zone, appel) => {
    setOccupe(true)
    setRefus((e) => ({ ...e, [zone]: null }))
    try { await appel(); await charger() } catch (err) { setRefus((e) => ({ ...e, [zone]: err })) } finally { setOccupe(false) }
  }
  const [messages, setMessages] = useState({})
  useEffect(() => {
    let vivant = true
    Promise.all(Object.entries(refus).map(async ([z, e]) => [z, e ? await detailErreur(e) : null]))
      .then((l) => { if (vivant) setMessages(Object.fromEntries(l)) })
    return () => { vivant = false }
  }, [refus])
  const refusDe = (zone) => (messages[zone] ? <p className="ch-reception__refus" role="alert">{messages[zone]}</p> : null)

  if (!id) return <main className="chantiers-v2 ch-reception"><p role="alert">Aucun chantier indiqué : ouvrez la réception depuis l'onglet Jalons du chantier.</p></main>
  if (!d) return <main className="chantiers-v2 ch-reception"><p role="status">Chargement de la réception…</p></main>
  if (!d.inst) return <main className="chantiers-v2 ch-reception"><p role="alert">Ce chantier est introuvable ou vous n'y avez pas accès.</p></main>

  const { inst, reserves, pack, dossier, argent } = d
  const annule = !!(inst.annule || dossier?.chantier?.annule)
  const fiche = d.recette && Object.prototype.hasOwnProperty.call(d.recette, 'record') ? d.recette.record : (d.recette?.id ? d.recette : null)
  const iec = !!fiche && inst.type_installation !== 'agricole' && VERIFS.some(([, cles]) => cles.some((c) => c in fiche))
  const resultat = fiche ? (fiche.resultat_display ?? RESULTAT[fiche.resultat] ?? 'Fiche de recette ouverte') : null
  const verifs = iec ? VERIFS.map(([titre, cles]) => ({ titre, cles, ...etatVerif(fiche, cles) })) : []
  const ouvertes = reserves.filter((r) => r.statut === 'ouverte')
  const pieces = Array.isArray(pack?.pieces) ? pack.pieces : []
  const remises = pieces.filter((p) => p.present).length
  const acte = dossier?.actes?.find((a) => a.type === 'pv_reception' && !a.ecarte) ?? null
  const action = acte && !annule ? actionPrincipale(acte) : null
  const reste = toNumber(argent?.reste_ttc)
  const entete = inst.entete ?? { client: inst.client_nom || null, ville: inst.site_ville || null }
  const etapes = [
    ['verifier', 'Vérifier ensemble', resultat ?? 'Aucune fiche de recette', fiche?.passe === true || ['conforme', 'reserves'].includes(fiche?.resultat)],
    ['reserves', 'Réserves', ouvertes.length ? `${pluriel(ouvertes.length, 'ouverte')}` : 'Aucune réserve ouverte', ouvertes.length === 0],
    ['documents', 'Documents remis', pieces.length ? `${remises} sur ${pieces.length}${remises < pieces.length ? ` · ${pieces.length - remises} manque${pieces.length - remises > 1 ? 'nt' : ''}` : ''}` : 'Pack à préparer', pieces.length > 0 && remises === pieces.length],
    ['signature', 'Signature', annule ? 'Chantier annulé' : (ETAT_ACTE[acte?.statut] ?? 'Acte à préparer'), acte?.statut === 'signe'],
  ]

  return (
    <main className="chantiers-v2 ch-reception">
      <h1 className="ch-reception__cache">Réception avec le client</h1>
      <div className="ch-reception__bandeau">
        <BandeauChantier entete={{ ...entete, client: `Réception — ${entete.client || inst.reference || 'chantier'}` }}
          reference={inst.reference} retard={inst.retard ?? null} annule={annule} retourVers={`/chantiers?id=${id}`} />
      </div>
      <div className="ch-reception__gauche">
        <nav className="ch-reception__etapes" aria-label="Étapes de la réception">
          <ol>
            {etapes.map(([cle, titre, etat, fait], i) => (
              <li key={cle} data-fait={fait ? 'oui' : 'non'}>
                <a href={`#reception-${cle}`}><span className="ch-reception__num">{fait ? '✓' : i + 1}</span>
                  <span><strong>{titre}</strong><small>{fait ? `Fait · ${etat}` : etat}</small></span></a>
              </li>
            ))}
          </ol>
        </nav>
        <div id="reception-verifier"><Carte titre="Ce que nous avons vérifié ensemble" className="ch-reception__verifs"
          compteur={iec ? { fait: verifs.filter((v) => v.cle === 'oui').length, total: verifs.length } : null}>
          {iec ? (
            <ul className="ch-reception__grille">
              {verifs.map((v) => (
                <li key={v.titre} data-etat={v.cle}><span className="ch-reception__puce" aria-hidden="true">{v.cle === 'oui' ? '✓' : v.cle === 'non' ? '!' : '·'}</span>
                  <span><strong>{v.titre}</strong><small>{v.texte} · {v.cles.filter((c) => fiche[c] === true).length} essai(s) sur {v.cles.length}</small></span></li>
              ))}
            </ul>
          ) : (
            <p className="ch-reception__note">{fiche ? `Recette : ${resultat}. Le détail des essais est dans l'onglet Jalons du chantier.` : "Aucune fiche de recette : elle se remplit dans l'onglet Jalons du chantier."}</p>
          )}
        </Carte></div>
        <div id="reception-reserves"><Carte titre="Réserves" className="ch-reception__reserves">
          <p className="ch-reception__note">{reserves.length ? `${pluriel(ouvertes.length, 'réserve')} ouverte${ouvertes.length > 1 ? 's' : ''} sur ${reserves.length} notée${reserves.length > 1 ? 's' : ''}.` : 'Aucune réserve notée.'}</p>
          <ul className="ch-reception__liste">
            {reserves.map((r) => (
              <li key={r.id} className="ch-reception__reserve" data-statut={r.statut}>
                <span><strong>{r.description}</strong>
                  {r.responsable ? <small>Responsable : {r.responsable}</small> : null}
                  <small className="ch-reception__statut">{r.statut === 'ouverte' ? `Ouverte${r.bloquante ? ' · bloquante' : ''}${r.date_echeance ? ` · à lever avant le ${dateFr(r.date_echeance)}` : ''}` : 'Levée'}</small></span>
                {r.statut === 'ouverte' && (
                  <button type="button" className="ch-reception__bouton" disabled={occupe}
                    onClick={() => geste('reserves', () => installationsApi.leverReserveChantier(id, r.id))}>Lever</button>
                )}
              </li>
            ))}
          </ul>
          <form className="ch-reception__ajout" noValidate onSubmit={(e) => {
            e.preventDefault()
            if (texte.trim()) geste('reserves', () => installationsApi.ajouterReserveChantier(id, { description: texte.trim(), origine: 'recette', bloquante: false, date_echeance: null, responsable: '' }).then(() => setTexte('')))
          }}>
            <label htmlFor="reception-reserve" className="ch-reception__cache">Ajouter une réserve</label>
            <input id="reception-reserve" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Ajouter une réserve : ce qui reste à faire" />
            <button type="submit" className="ch-reception__bouton" disabled={occupe || !texte.trim()}>Ajouter</button>
          </form>
          {refusDe('reserves')}
        </Carte></div>
      </div>
      <aside className="ch-reception__droite" aria-label="Documents remis et signature">
        <div id="reception-documents"><Carte titre="Remis au client" niveauTitre={2} className="ch-reception__docs"
          compteur={pieces.length ? { fait: remises, total: pieces.length } : null}>
          {pieces.length ? (
            <ul className="ch-reception__liste">
              {pieces.map((p) => (
                <li key={p.type} className="ch-reception__piece" data-present={p.present ? 'oui' : 'non'}>
                  <span className="ch-reception__puce" aria-hidden="true">{p.present ? '✓' : '!'}</span>
                  <span><strong>{p.libelle}</strong><small>{p.present ? `Remis${p.reference ? ` · ${p.reference}` : ''}` : `Manque${p.obligatoire ? ' · obligatoire' : ''}${p.detail ? ` · ${p.detail}` : ''}`}</small></span>
                </li>
              ))}
            </ul>
          ) : <p className="ch-reception__note">Le pack de remise n'est pas encore préparé.</p>}
          {pack && !pack.persiste && (
            <button type="button" className="ch-reception__bouton" disabled={occupe}
              onClick={() => geste('pack', () => installationsApi.genererPackRemise(id))}>Générer le pack de remise</button>
          )}
          {refusDe('pack')}
        </Carte></div>
        <section id="reception-signature" className="ch-reception__signature" aria-labelledby="reception-signature-titre">
          <h2 id="reception-signature-titre" className="ch-reception__titre">Signature de la réception</h2>
          {annule ? <p className="ch-reception__refus" role="status">Ce chantier est annulé : la réception ne peut plus être signée.</p> : null}
          {!annule && !acte ? <p className="ch-reception__note" role="status">{d.erreurDossier ?? "L'acte de réception n'est pas encore préparé : ouvrez l'onglet Contrats du chantier."}</p> : null}
          {acte && !annule ? <p className="ch-reception__note">{acte.titre} · {libelleStatut(acte)}</p> : null}
          {action === 'emettre' && (
            <button type="button" className="ch-reception__bouton" disabled={occupe} onClick={() => setAEmettre(true)}>Émettre l'acte de réception</button>
          )}
          <button type="button" className="ch-reception__zone" disabled={action !== 'signer'} onClick={() => setASigner(true)}>
            <strong>{dossier?.client || 'Le client'}</strong><small>le client</small><span>Signer ici</span>
          </button>
          <button type="button" className="ch-reception__or" disabled={action !== 'signer'} onClick={() => setASigner(true)}>Faire signer la réception</button>
          {action === 'emettre' && <p className="ch-reception__note">L'acte est encore un brouillon : émettez-le, puis faites-le signer.</p>}
          {refusDe('acte')}
          {reste !== null && (
            <p className="ch-reception__note" data-solde="">Reste à régler sur la vente : <strong>{formatNumber(reste, { decimals: Number.isInteger(reste) ? 0 : 2 })} DH</strong>
              {argent?.prochaine_echeance?.a_facturer === true && argent.prochaine_echeance.libelle ? ` · à facturer : ${argent.prochaine_echeance.libelle}` : ''}.</p>
          )}
          <a className="ch-reception__lien" href={`/chantiers?id=${id}`}>Tout le détail du chantier</a>
        </section>
      </aside>
      <Confirmation open={aEmettre} titre={`Émettre « ${acte?.titre} » ?`}
        description="Émettre fige le texte et le PDF. Tant que l’acte n’est pas signé, vous pourrez le rouvrir ; il repartira alors en version suivante."
        enfants={acte?.avertissements?.length > 0 && <ul>{acte.avertissements.map((a) => <li key={a}>{a}</li>)}</ul>}
        libelleConfirmer="Émettre l’acte" destructif={false} onRester={() => setAEmettre(false)}
        onConfirmer={() => { setAEmettre(false); geste('acte', () => documentsApi.emettreActe(acte.id)) }} />
      {aSigner && acte && (
        <SignatureActeDialog open acte={acte} onOpenChange={(o) => { if (!o) setASigner(false) }}
          onSigned={() => { setASigner(false); charger() }} />
      )}
    </main>
  )
}
