/* DT-12 — « Partager » depuis le document : la fenêtre crée le lien, montre
   l'adresse entière et la copie ; les liens encore ouverts se coupent ici. */
import { useEffect, useState } from 'react'
import { CalendarClock, Link2, X } from 'lucide-react'
import gedApi from '../../api/gedApi'
import { Button, Checkbox, Input, toast } from '../../ui'
import { useConfirmDialog } from '../../ui/confirm'
import { formatDate } from '../../lib/format'
import { avecLesAutres, libelleOuvertures } from './libellesDetails'
import { toastSiMuet, toutesLesPages } from './listesGed'
import { FenetreDateDeFin, FenetreLien } from './LienPublic'

function MotDePasse({ valeur, onValeur }) {
  const [demande, setDemande] = useState(false)
  const basculer = (v) => { setDemande(v === true); if (v !== true) onValeur('') }
  return (
    <div className="grid gap-2">
      <label className="flex min-h-11 items-center gap-2 text-sm">
        {/* La cible du doigt est la ligne entière : la case, elle, reste carrée. */}
        <Checkbox style={{ minHeight: 0 }} checked={demande} onCheckedChange={basculer} /> Demander un mot de passe
      </label>
      {demande && (
        <Input type="text" autoComplete="off" aria-label="Mot de passe du lien"
          placeholder="À donner à la personne, séparément du lien"
          value={valeur} onChange={(e) => onValeur(e.target.value)} />
      )}
    </div>
  )
}

const AUCUN = []

function DejaEnvoyes({ liens, onCouper, onDate }) {
  if (!liens.length) return null
  return (
    <section className="grid gap-2 border-t border-border pt-3" aria-label="Déjà envoyé pour ce fichier">
      <h3 className="text-sm font-semibold">Déjà envoyé pour ce fichier</h3>
      <ul className="grid gap-2">
        {liens.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center gap-2 text-sm sm:flex-nowrap">
            <Link2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block">Créé le {formatDate(l.created_at)}{l.created_by_nom ? ` par ${l.created_by_nom}` : ''}</span>
              <span className="block text-xs text-muted-foreground">
                {avecLesAutres(l, ' · ')}{libelleOuvertures(l)}
                {l.expires_at ? ` · se termine le ${formatDate(l.expires_at)}` : ' · sans date de fin'}
              </span>
            </span>
            {/* Au téléphone, les gestes passent sous le texte : il garde la largeur. */}
            <div role="group" aria-label={`Gestes sur le lien du ${formatDate(l.created_at)}`}
              className="flex w-full gap-2 pl-6 max-sm:[&>*]:min-h-11 sm:w-auto sm:pl-0">
              <Button size="sm" variant="outline" aria-label={`Changer la date du lien créé le ${formatDate(l.created_at)}`}
                onClick={() => onDate(l)}>
                <CalendarClock aria-hidden="true" /> Date
              </Button>
              <Button size="sm" variant="outline" aria-label={`Couper le lien créé le ${formatDate(l.created_at)}`}
                onClick={() => onCouper(l)}>
                <X aria-hidden="true" /> Couper
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** `autres` : les documents envoyés dans le même lien que `document` (DT-52). */
export default function PartageDialog({ document: doc, autres = AUCUN, onClose }) {
  const ensemble = autres.length > 0
  const [motDePasse, setMotDePasse] = useState('')
  const [liens, setLiens] = useState([])
  const [neuf, setNeuf] = useState(null) // le lien que cette fenêtre vient de créer
  const [aDater, setADater] = useState(null)
  const { confirm } = useConfirmDialog()

  useEffect(() => {
    if (ensemble) return undefined
    let alive = true
    toutesLesPages(gedApi.getPartages, { document: doc.id, actif: 1 })
      .then((liste) => { if (alive) setLiens(liste.filter((l) => l.is_accessible)) })
      .catch((err) => toastSiMuet(err, 'Les liens déjà envoyés n’ont pas pu être lus.'))
    return () => { alive = false }
  }, [doc.id, ensemble])

  const creer = async (fin) => {
    const { data } = await gedApi.createPartage({
      document: doc.id, ...(ensemble && { autres_documents: autres.map((d) => d.id) }), expires_at: fin, password: motDePasse.trim() || undefined,
    })
    // Un lien parti sur le mauvais fichier se coupe aussitôt, d'ici.
    if (!ensemble) { setLiens((avant) => [data, ...avant]); setNeuf(data.id) }
    return `${window.location.origin}${data.public_url}`
  }
  const couper = async (lien) => {
    const ok = await confirm({
      title: 'Couper ce lien ?',
      description: `La personne qui a l'adresse verra que le lien n'est plus valable.${lien.autres_documents?.length ? ' Il portait aussi d’autres documents, coupés avec lui.' : ''}`,
      confirmLabel: 'Couper le lien',
      destructive: true,
    })
    if (!ok) return
    try {
      await gedApi.revoquerPartage(lien.id)
      setLiens((avant) => avant.filter((l) => l.id !== lien.id))
      toast.success('Lien coupé.')
      if (lien.id === neuf) onClose() // son adresse est encore affichée, et ne marche plus
    } catch (err) { toastSiMuet(err, 'Le lien n’a pas pu être coupé.') }
  }

  const dater = async (fin) => {
    await gedApi.updatePartage(aDater.id, { expires_at: fin })
    setLiens((avant) => avant.map((l) => (l.id === aDater.id ? { ...l, expires_at: fin } : l)))
  }

  if (aDater) {
    return (
      <FenetreDateDeFin titre={`Lien de « ${doc.nom} »`} enregistrer={dater}
        onClose={() => setADater(null)} onDone={() => setADater(null)} />
    )
  }
  return (
    <FenetreLien
      titre={ensemble ? `Partager ${autres.length + 1} documents` : `Partager « ${doc.nom} »`}
      description={`Toute personne qui a ce lien peut ouvrir ${ensemble ? 'ces documents' : 'ce fichier'}. Elle ne voit rien d'autre.`}
      creer={creer}
      onClose={onClose}
      reglages={<MotDePasse valeur={motDePasse} onValeur={setMotDePasse} />}
      suite={<DejaEnvoyes liens={liens} onCouper={couper} onDate={setADater} />}
    />
  )
}
