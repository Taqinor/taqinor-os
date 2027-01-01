import { useEffect, useState } from 'react'
import { Button, FormField, Input } from '../../../../ui'
import { toast } from '../../../../ui/confirm'
import crmApi from '../../../../api/crmApi'
import VilleCheckDialog from './VilleCheckDialog'
import { numeroCherchable } from '../numeroCherchable'
import { getField, isSuggested } from '../draftCore'
import { SEGMENTS_PRO } from '../reglesSections'
import { ChampIce } from './SectionPro'
import { useDuplicateCheck } from '../../../../hooks/useDuplicateCheck'
import { usePasteClean, parsePastedPhone } from '../../../../hooks/usePasteClean'
import PhoneHint from '../../../../components/PhoneHint'
import useCardPaste from '../useCardPaste'
import ChampDecimal from './ChampDecimalFiche'
import ValeurLue from '../ValeurLue'
import { telLu } from '../lectureValeur'

// LW11 — Contact & site : port 1:1 des champs (recon 01 §2). Présentation pure ;
// tout l'état de données vit dans le moteur (`state`/`setField`). La détection
// de carte de visite (VX237) est une interaction locale éphémère, remise à zéro
// à chaque changement de lead (jamais de fuite inter-leads).
const nomDuDoublon = (d) => `${d.nom} ${d.prenom || ''}`.trim() || `#${d.id}`

export default function SectionContact({ state, setField, errors = {}, mode, refData = {} }) {
  // LW29 (volet front — critique Fable #7) : pour un utilisateur sans
  // `can_view_client_pii`, le serializer NULLe et VERROUILLE les champs PII —
  // un PATCH les jetterait en silence. On rend donc ces 6 champs désactivés
  // avec un cadenas, au lieu de laisser croire à une édition possible.
  const piiMasked = !!(state.server && state.server.pii_masked)
  const piiTitle = piiMasked
    ? 'Coordonnées masquées — votre rôle ne permet pas de voir/modifier les données personnelles.'
    : undefined
  const v = (k) => getField(state, k) ?? ''
  const numeroLu = (k) => (piiMasked ? 'Masqué' : telLu(v(k)))
  const { leadId, onOpenDuplicate, doublonsEnDirect } = refData

  // VX237 — collage d'une carte de visite dans « Nom » : { nom, telephone }
  // détectés, JAMAIS répartis en silence — un bandeau propose « Répartir ».
  // Remise à zéro au changement de lead via le motif « ajuster l'état au rendu »
  // (React officiel) plutôt qu'un effet — jamais de fuite inter-leads.
  const { cardPaste, onNomPaste, applyCardPaste, annuler: annulerCardPaste } = useCardPaste(
    ({ nom, telephone }) => {
      setField('nom', nom)
      setField('telephone', telephone)
    })
  const [prevLeadId, setPrevLeadId] = useState(state.leadId)
  if (state.leadId !== prevLeadId) {
    setPrevLeadId(state.leadId)
    annulerCardPaste()
  }
  // VX237 — collage téléphone/WhatsApp nettoyé (espaces/points/tirets tolérés).
  const onTelephonePaste = usePasteClean(parsePastedPhone, (clean) => setField('telephone', clean))
  const onWhatsappPaste = usePasteClean(parsePastedPhone, (clean) => setField('whatsapp', clean))

  // VX239 — avertissement doublon EN DIRECT (non bloquant). En édition on exclut
  // le lead courant de ses propres doublons.
  // L5F-212 — cherchés une fois par la fiche ; section montée seule, elle cherche.
  const recus = doublonsEnDirect !== undefined
  const propres = useDuplicateCheck(recus ? '' : numeroCherchable(v('telephone')), recus ? '' : v('email'), {
    exclude: mode === 'edit' ? leadId : undefined,
  })
  const dupMatches = doublonsEnDirect ?? propres

  const villeSuggested = isSuggested(state, 'ville')

  // VREF — statut de la ville tapée, vérifié en différé (700 ms) : le bouton
  // « Vérifier la ville » n'apparaît QUE quand elle est inconnue du gazetier
  // ou ambiguë (2+ villes possibles). Une ville déjà rattachée l'affiche.
  const villeTapee = v('ville')
  const villeRattachee = v('ville_reference')
  const [villeStatut, setVilleStatut] = useState(null)
  // T4-U3-020 — la phrase SERVIE (`raison`, contrat lead_ville_statut.json) imprimée à côté du champ : « maroc »
  // s'explique là où il est tapé.
  const [villeRaison, setVilleRaison] = useState('')
  const [villeDialog, setVilleDialog] = useState(false)
  useEffect(() => {
    // Tout setState vit DANS le timer (react-hooks v7 : jamais de setState
    // synchrone dans le corps d'un effet — rendus en cascade).
    const timer = setTimeout(() => {
      if (!villeTapee || villeTapee.trim().length < 3) { setVilleStatut(null); setVilleRaison(''); return }
      crmApi.villeStatut({ ville: villeTapee })
        .then((r) => { setVilleStatut(r.data?.statut ?? null); setVilleRaison(r.data?.raison ?? '') })
        .catch(() => { setVilleStatut(null); setVilleRaison('') })
    }, 700)
    return () => clearTimeout(timer)
  }, [villeTapee])
  // Cas « Sidi Hashass » (07/09) : le douar est tapé dans ADRESSE, Ville
  // reste vide — mais un repère GPS existe : le bouton doit apparaître aussi,
  // la carte proposera les villes ERP autour du repère.
  const villeAVerifier = !villeRattachee
    && ((villeStatut === 'inconnue' || villeStatut === 'ambigue')
      || (!villeTapee && !!v('gps_lat') && !!v('gps_lng')))
  const choisirVille = ({ mode, ville }) => {
    if (mode === 'meme') {
      setField('ville', ville)
      setField('ville_reference', '')
    } else {
      setField('ville_reference', ville)
    }
  }

  // GPS7 — résolution GPS (lien Google Maps ou adresse) via le résolveur
  // serveur PUR ; on ne fait que remplir les champs du brouillon.
  const [gpsBusy, setGpsBusy] = useState(false)
  const resoudreGps = async (payload, messageOk) => {
    setGpsBusy(true)
    try {
      const { data } = await crmApi.resoudreGps(payload)
      setField('gps_lat', data.gps_lat)
      setField('gps_lng', data.gps_lng)
      toast.success(messageOk(data))
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Résolution GPS impossible.')
    } finally {
      setGpsBusy(false)
    }
  }

  return (
    <>
      {dupMatches.length > 0 && (
        <div className="lw-dup-warning" role="status">
          ⚠️ Un lead avec ce numéro existe déjà
          {dupMatches.length > 1 ? ` (${dupMatches.length})` : ''} :{' '}
          {dupMatches.slice(0, 3).map((d, i) => (
            <span key={d.id}>
              {i > 0 && ', '}
              {nomDuDoublon(d)}{d.is_archived ? ' (archivé)' : ''}{' '}
              <button
                type="button" className="lw-dup-link" aria-label={`Ouvrir ${nomDuDoublon(d)}`}
                onClick={() => onOpenDuplicate?.(d.id)}
              >
                Ouvrir
              </button>
            </span>
          ))}
          {dupMatches.length > 3 && '…'}
        </div>
      )}
      <div className="form-row">
        <div className="form-group fg-grow">
          <FormField label="Nom" required htmlFor="lf-nom" error={errors.nom} errorKind="required">
            <Input
              id="lf-nom" autoFocus={mode === 'create'} invalid={!!errors.nom}
              value={v('nom')} onChange={(e) => setField('nom', e.target.value)}
              onPaste={onNomPaste}
            />
          </FormField>
          {cardPaste && (
            <div
              role="status"
              className="mt-1.5 flex flex-wrap items-center gap-2 rounded-md border border-info/30 bg-info/5 px-2.5 py-1.5 text-xs text-foreground"
            >
              <span>Carte de visite détectée — {cardPaste.nom} · {cardPaste.telephone}</span>
              <Button type="button" variant="outline" size="sm" onClick={applyCardPaste}>Répartir</Button>
              <Button type="button" variant="ghost" size="sm" onClick={annulerCardPaste}>Ignorer</Button>
            </div>
          )}
        </div>
        <FormField label="Prénom" htmlFor="lf-prenom" error={errors.prenom}>
          <Input
            id="lf-prenom" invalid={!!errors.prenom}
            value={v('prenom')} onChange={(e) => setField('prenom', e.target.value)}
          />
        </FormField>
        <FormField label="Téléphone" htmlFor="lf-telephone" error={errors.telephone}>
          <ValeurLue texte={numeroLu('telephone')}>
            <Input
              id="lf-telephone" invalid={!!errors.telephone} value={v('telephone')} disabled={piiMasked} title={piiTitle}
              onChange={(e) => setField('telephone', e.target.value)} onPaste={onTelephonePaste}
            />
          </ValeurLue>
          <PhoneHint value={v('telephone')} testId="lf-tel-hint" />
        </FormField>
      </div>
      {/* T4-U1-031 — alignée en haut : le bouton sous « Ville » ne décale plus
          WhatsApp ni Email vers le bas. */}
      <div className="form-row" style={{ alignItems: 'flex-start' }}>
        <FormField label="WhatsApp" htmlFor="lf-whatsapp" error={errors.whatsapp}>
          <ValeurLue texte={numeroLu('whatsapp')}>
            <Input
              id="lf-whatsapp" invalid={!!errors.whatsapp} value={v('whatsapp')} disabled={piiMasked} title={piiTitle}
              onChange={(e) => setField('whatsapp', e.target.value)} onPaste={onWhatsappPaste}
            />
          </ValeurLue>
        </FormField>
        {/* T4-U1-031 — le bouton de vérification vit DANS le champ Ville (même
            cellule de la ligne) : posé seul dans la grille, il retombait sur le
            libellé « Email ». */}
        <div className="form-group">
          <FormField
            label="Ville / quartier"
            htmlFor="lf-ville"
            error={errors.ville}
            hint={villeRattachee
              ? `Rattachée à ${villeRattachee} (PVGIS, transport)`
              : (villeSuggested ? 'Suggéré — modifiable' : undefined)}
          >
            <Input
              id="lf-ville" invalid={!!errors.ville}
              className={villeSuggested ? 'vx-suggested-field' : undefined}
              value={v('ville')} onChange={(e) => setField('ville', e.target.value)}
            />
          </FormField>
          {villeAVerifier && villeRaison && (villeStatut === 'inconnue' || villeStatut === 'ambigue') && (
            <p className="gen-hint" role="status" data-testid="lf-ville-raison">{villeRaison}</p>
          )}
          {(villeAVerifier || villeRattachee) && (
            <Button
              type="button" size="sm" variant="outline" className="mt-1.5 self-start"
              onClick={() => setVilleDialog(true)}
            >
              {villeRattachee ? 'Modifier le rattachement' : 'Vérifier la ville'}
            </Button>
          )}
        </div>
        <VilleCheckDialog
          open={villeDialog}
          onOpenChange={setVilleDialog}
          ville={villeTapee}
          gpsLat={v('gps_lat')}
          gpsLng={v('gps_lng')}
          onChoisir={choisirVille}
        />
        <div className="form-group">
          <FormField label="Email" htmlFor="lf-email" error={errors.email}>
            <Input
              id="lf-email" type="email" invalid={!!errors.email} disabled={piiMasked} title={piiTitle}
              value={v('email')} onChange={(e) => setField('email', e.target.value)}
            />
          </FormField>
        </div>
      </div>
      <div className="form-row">
        <FormField label="Société" htmlFor="lf-societe" error={errors.societe}>
          <Input
            id="lf-societe" invalid={!!errors.societe}
            value={v('societe')} onChange={(e) => setField('societe', e.target.value)}
          />
        </FormField>
        <div className="form-group fg-grow">
          <FormField label="Adresse" htmlFor="lf-adresse" error={errors.adresse}>
            <Input
              id="lf-adresse" invalid={!!errors.adresse} value={v('adresse')} disabled={piiMasked} title={piiTitle}
              onChange={(e) => setField('adresse', e.target.value)}
            />
          </FormField>
        </div>
        <FormField label="GPS lat." htmlFor="lf-gps-lat" error={errors.gps_lat}>
          <ChampDecimal
            id="lf-gps-lat" invalid={!!errors.gps_lat}
            value={v('gps_lat')} disabled={piiMasked} title={piiTitle} onValue={(x) => setField('gps_lat', x)}
          />
        </FormField>
        <FormField label="GPS long." htmlFor="lf-gps-lng" error={errors.gps_lng}>
          <ChampDecimal
            id="lf-gps-lng" invalid={!!errors.gps_lng}
            value={v('gps_lng')} disabled={piiMasked} title={piiTitle} onValue={(x) => setField('gps_lng', x)}
          />
        </FormField>
      </div>
      {/* Lead non professionnel : l'ICE d'une entreprise se saisit ici, sous
          « Société » (un lead pro l'a dans « Professionnel » — jamais deux). */}
      {!SEGMENTS_PRO.includes(v('type_installation')) && (v('societe') || v('ice')) && (
        <div className="form-row">
          <ChampIce state={state} setField={setField} errors={errors} />
        </div>
      )}
      {/* GPS7 — lien Google Maps collé par le client → GPS exact ; ou
          géocodage de l'adresse (repli centre-ville, annoncé comme tel).
          Résolveur PUR côté serveur : les champs sont remplis ici, c'est
          l'enregistrement normal qui persiste et journalise. */}
      <div className="form-row">
        <div className="form-group fg-grow">
          <FormField label="Lien Google Maps (envoyé par le client)" htmlFor="lf-lien-maps" error={errors.lien_maps}>
            <Input
              id="lf-lien-maps" invalid={!!errors.lien_maps} value={v('lien_maps')} disabled={piiMasked} title={piiTitle}
              placeholder="Lien Google Maps, coordonnées (33.57, -7.58), plus code ou adresse"
              onChange={(e) => setField('lien_maps', e.target.value)}
            />
          </FormField>
        </div>
        <Button
          type="button" size="sm" variant="outline"
          disabled={gpsBusy || piiMasked || !v('lien_maps')}
          onClick={() => resoudreGps(
            { lien: v('lien_maps'), ville: v('ville') },
            (d) => (d.precision === 'lien'
              ? 'GPS extrait du lien Google Maps.'
              : d.precision === 'ville'
                ? 'GPS approximatif posé (centre-ville) — affinez si besoin.'
                : d.precision === 'lieu-dit'
                  ? 'GPS approximatif posé (centre du lieu-dit) — affinez si besoin.'
                  : 'GPS approximatif posé depuis le nom du lieu — affinez si besoin.'))}
        >
          Lien → GPS{gpsBusy ? '…' : ''}
        </Button>
        <Button
          type="button" size="sm" variant="outline"
          disabled={gpsBusy || piiMasked || (!v('adresse') && !v('ville'))}
          onClick={() => resoudreGps(
            { adresse: v('adresse'), ville: v('ville') },
            (d) => (d.precision === 'ville'
              ? 'GPS approximatif posé (centre-ville) — affinez si besoin.'
              : d.precision === 'lieu-dit'
                ? 'GPS approximatif posé (centre du lieu-dit) — affinez si besoin.'
                : 'GPS résolu depuis l’adresse.'))}
        >
          Adresse → GPS{gpsBusy ? '…' : ''}
        </Button>
      </div>
      {v('gps_lat') && v('gps_lng') && (
        <div className="form-row">
          <a
            className="lw-gps-link"
            href={`https://maps.google.com/?q=${encodeURIComponent(v('gps_lat'))},${encodeURIComponent(v('gps_lng'))}`}
            target="_blank" rel="noopener noreferrer"
          >
            📍 Voir sur la carte
          </a>
        </div>
      )}
    </>
  )
}
