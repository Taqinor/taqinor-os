import { cn } from '../../../lib/cn'
import { Checkbox } from '../../../ui/Checkbox'

export const CHAMP = 'min-h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-base focus-ring disabled:opacity-60 sm:text-sm'

// Titre de section, qui dit toujours « obligatoire » ou « facultatif ».
export function Titre({ id, texte, requis = false }) {
  return (
    <h3 id={id} className="text-sm font-semibold">
      {texte} <span className="font-normal text-muted-foreground">({requis ? 'obligatoire' : 'facultatif'})</span>
    </h3>
  )
}

export function Bascule({ choisi, sortie = false, className, children, ...props }) {
  return (
    <button type="button" aria-pressed={choisi}
      className={cn('min-h-11 rounded-md border px-3 py-2 text-sm focus-ring disabled:opacity-60',
        choisi ? 'border-primary bg-primary/10 font-semibold' : 'border-input bg-card',
        sortie && 'border-dashed', className)}
      {...props}>
      {children}
    </button>
  )
}

// Au-delà, une liste déroulante : un mur de boutons ne se lit plus.
const MAX_BOUTONS = 8

function Options({ champ, titre, options, saisie, maj, verrou }) {
  const sans = champ === 'cause' ? saisie.sansCause : saisie.sansRemede
  const drapeau = champ === 'cause' ? 'sansCause' : 'sansRemede'
  const choisir = (valeur) => maj({ [champ]: valeur, [drapeau]: false })
  if (options.length > MAX_BOUTONS) {
    return (
      <select data-champ={champ} aria-label={titre} className={cn(CHAMP, 'col-span-2')}
        disabled={verrou} value={sans ? '' : saisie[champ]} onChange={(e) => choisir(e.target.value)}>
        <option value="">— Choisir —</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
      </select>
    )
  }
  return options.map((o, i) => {
    const choisi = !sans && saisie[champ] === String(o.id)
    return (
      <Bascule key={o.id} data-champ={i === 0 ? champ : undefined} choisi={choisi} disabled={verrou}
        onClick={() => choisir(choisi ? '' : String(o.id))}>
        {o.nom}
      </Bascule>
    )
  })
}

// Cause ou remède, avec sa sortie honnête et son motif court (XS-S12).
export function ChoixReferentiel(props) {
  const { champ, titre, sortie, question, manque, saisie, maj, verrou, erreur, requis = true } = props
  const drapeau = champ === 'cause' ? 'sansCause' : 'sansRemede'
  const motif = champ === 'cause' ? 'motifCause' : 'motifRemede'
  const idTitre = `cloture-titre-${champ}`
  return (
    <section className="flex flex-col gap-2">
      <Titre id={idTitre} texte={titre} requis={requis} />
      <div role="group" aria-labelledby={idTitre} className="grid grid-cols-2 gap-2">
        <Options {...props} />
        <Bascule sortie choisi={saisie[drapeau]} disabled={verrou} className="col-span-2"
          onClick={() => maj({ [drapeau]: !saisie[drapeau], [champ]: '' })}>
          {sortie}
        </Bascule>
      </div>
      {saisie[drapeau] && (
        <label className="flex flex-col gap-1 text-sm">
          <span>{question} <span className="text-muted-foreground">(obligatoire)</span></span>
          <input data-champ={motif} aria-label={question} className={CHAMP} maxLength={200}
            disabled={verrou} value={saisie[motif]} onChange={(e) => maj({ [motif]: e.target.value })} />
        </label>
      )}
      {erreur && !saisie[drapeau] && !saisie[champ] && <p className="text-sm text-destructive">{manque}</p>}
    </section>
  )
}

export function SectionLieu({ saisie, maj, verrou }) {
  return (
    <section className="flex flex-col gap-2">
      <Titre id="cloture-titre-lieu" texte="À distance ou sur site" requis />
      <div role="group" aria-labelledby="cloture-titre-lieu" className="grid grid-cols-2 gap-2">
        {[['sur_site', 'Sur site'], ['a_distance', 'À distance']].map(([valeur, libelle]) => (
          <Bascule key={valeur} choisi={saisie.canal === valeur} disabled={verrou}
            onClick={() => maj({ canal: valeur })}>
            {libelle}
          </Bascule>
        ))}
      </div>
    </section>
  )
}

// D9 / XS-F8 — une case par alarme du ticket, jamais cochée d'avance.
export function SectionAlarmes({ alarmes, saisie, maj, partis }) {
  if (!alarmes.length) return null
  return (
    <section className="flex flex-col gap-1">
      <Titre texte="Alarme onduleur" />
      {alarmes.map((a) => (
        <label key={a.id} className="flex min-h-11 items-center gap-3 text-sm">
          <Checkbox className="min-h-0" checked={!!saisie.alarmes[a.id]} disabled={!!partis[`alarme-${a.id}`]}
            onCheckedChange={(v) => maj({ alarmes: { ...saisie.alarmes, [a.id]: v ? a.code : '' } })} />
          <span>Marquer aussi l&apos;alarme {a.code} comme résolue</span>
        </label>
      ))}
      <p className="text-xs text-muted-foreground">Cochez seulement si l’alarme a disparu.</p>
    </section>
  )
}

export function SectionEnquete({ saisie, maj, verrou, lien }) {
  return (
    <section className="flex flex-col gap-1">
      <Titre texte="Enquête client" />
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <Checkbox className="min-h-0" checked={saisie.enquete} disabled={verrou}
          onCheckedChange={(v) => maj({ enquete: !!v })} />
        <span>Préparer le lien d&apos;enquête à envoyer au client</span>
      </label>
      <p className="text-xs text-muted-foreground">Rien ne part tout seul.</p>
      {lien && (
        <p className="text-sm">
          Lien client généré :{' '}
          <span className="break-all font-mono text-xs">{lien}</span>
        </p>
      )}
    </section>
  )
}
