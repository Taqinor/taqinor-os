/* Lane E9 (constat T4-X5-010) — AVANT « Générer le devis » : ce que le devis PORTERA.
   Le serveur rejoue À BLANC la composition que la génération écrirait (`GET apercu-devis/`, rien n'est écrit) :
   par option, le module et l'onduleur du devis, puis une phrase par produit désigné à l'étape Électrique que le
   devis ne portera pas, avec sa raison — phrases servies, jamais réécrites ici. Rien n'est affirmé tant que la
   lecture n'a pas répondu ; un échec se tait (le bouton reste le geste, son refus éventuel parlera).
   Forme lue : contrat `calepinage_apercu_devis.json` (`options[{libelle, module, onduleur, onduleur_nombre, onduleur_note, onduleur_refuse, onduleur_raison}]`, `ecarts[{message}]`, `refus`). */
import { useCallback, useContext, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { insecable } from '../atelier/contexteAtelier'
import calepinageApi from '../../../api/calepinageApi'
import { EmplacementApercuDevis } from './emplacementApercuDevis'

/* Rejeu 31 (2) — le mot du rôle précède le nom servi, sauf si ce nom le porte déjà (« Onduleur réseau 6 kW ») :
   jamais « onduleur Onduleur ». */
const avecRole = (role, nom) => {
  if (!nom) return null
  return String(nom).toLowerCase().startsWith(`${role} `) ? nom : `${role} ${nom}`
}

/* Lot 74 — la quantité servie se dit dès qu'il y a plusieurs onduleurs (« 3 × Onduleur réseau 6 kW »). */
const avecNombre = (nombre, nom) => (nom && nombre > 1 ? `${nombre} × ${nom}` : nom)

/* Lane E9b — `surfaces` : les clés cochées que « Générer » enverra (`surfaces_chiffrees`), `null` quand tout part ;
   le serveur suit alors la MÊME sélection, et dit s'il ouvrirait un brouillon existant (`source`, `reference`). */
export default function ApercuMaterielDevis({ calepinageId, signature = '', surfaces = null }) {
  const [apercu, setApercu] = useState({ cle: null, donnees: null })
  // Rejeu 31 (4) — dans la carte « Prêt à envoyer ? », le bloc se rend dans l'emplacement pleine largeur sous les contrôles.
  const emplacementServi = useContext(EmplacementApercuDevis)
  /* Lot 67 (point 1) — dans la coque, `BoutonDevis` est monté par l'atelier et PORTÉ dans le pied de la carte (portail,
     `CoqueAtelier` → `AtelierPanneaux`) : le contexte de la carte ne le suit pas. Rendu d'abord sur place, le bloc
     repère alors dans le DOM l'emplacement que sa carte pose juste avant son pied (`.cdoc-apercu-devis`). */
  const [emplacementDuPied, setEmplacementDuPied] = useState(null)
  const reperer = useCallback((noeud) => {
    const voisin = noeud?.closest('.cdoc-pied')?.previousElementSibling
    if (voisin?.classList.contains('cdoc-apercu-devis')) setEmplacementDuPied(voisin)
  }, [])
  const emplacement = emplacementServi ?? emplacementDuPied
  const choix = Array.isArray(surfaces) ? surfaces.join(',') : null
  const cle = `${calepinageId}|${signature}|${choix ?? '*'}`
  useEffect(() => {
    if (calepinageId == null) return undefined
    let vivant = true
    const config = choix == null ? undefined : { params: { surfaces: choix } }
    Promise.resolve().then(() => calepinageApi.calepinages.apercuDevis(calepinageId, config)).then(
      (res) => { if (vivant) setApercu({ cle, donnees: res?.data ?? null }) },
      () => { if (vivant) setApercu({ cle, donnees: null }) },
    )
    return () => { vivant = false }
  }, [calepinageId, cle, choix])
  const donnees = apercu.cle === cle ? apercu.donnees : null
  const options = (donnees?.options ?? []).filter((o) => o.module || o.onduleur)
  if (!options.length) return null
  const bloc = (
    <div className="text-xs text-foreground" data-zone="apercu-materiel-devis" ref={emplacement ? undefined : reperer}>
      {donnees.source === 'brouillon_existant' && donnees.reference && (
        <p data-zone="apercu-brouillon-existant">{`Un devis brouillon existe déjà (${donnees.reference}) : le bouton l’ouvre.`}</p>
      )}
      {/* Lot 91 (P2) — sur la ligne du matériel : la rangée du titre seul est rendue à la liste des contrôles. */}
      <p className="font-semibold float-left mr-1">Le devis portera :</p>
      <ul>
        {options.map((o) => (
          <li key={o.option ?? 'unique'}>
            <span>
              {(options.length > 1 ? `${o.libelle} : ` : '')
                + [avecRole('module', o.module), avecNombre(o.onduleur_nombre, avecRole('onduleur', o.onduleur))].filter(Boolean).join(' · ')}
            </span>
            {/* ACAL2052 — à côté de l'onduleur annoncé : pourquoi celui de l'original n'est pas repris, et l'onduleur
                que prend le devis refusé à son tour (D-ACAL-228) dit en alerte, jamais annoncé comme bon. Phrase servie. */}
            {o.onduleur_note && (
              <span role={o.onduleur_refuse ? 'alert' : 'status'} data-zone="apercu-onduleur-note"
                data-refuse={o.onduleur_refuse ? '1' : '0'} className={o.onduleur_refuse ? 'block text-destructive' : 'block'}>
                {insecable(o.onduleur_note)}
              </span>
            )}
            {/* Rejeu 29 (d) — pourquoi ce calibre (triphasé plus gros que la pose) : la phrase servie, la même que
                l'étape Électrique dit à côté de son onduleur (une seule source serveur). */}
            {o.onduleur_raison && <span role="status" data-zone="apercu-onduleur-raison" className="block">{insecable(o.onduleur_raison)}</span>}
          </li>
        ))}
      </ul>
      {(donnees.ecarts ?? []).map((e) => (
        <p key={e.champ} role="status" data-zone="apercu-ecart">{insecable(e.message)}</p>
      ))}
    </div>
  )
  return emplacement ? createPortal(bloc, emplacement) : bloc
}
