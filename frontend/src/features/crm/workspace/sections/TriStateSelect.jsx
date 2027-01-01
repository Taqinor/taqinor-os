// L4 (21/08/2026) — tri-état Oui/Non/Inconnu : un booléen `null=True` sur le
// lead veut dire « question pas encore posée », JAMAIS « Non ». Une case à
// cocher classique (comme `ete_differente`/`regularisation_8221`, toutes deux
// `default=False`) collapse null à false — ce composant garde les trois états
// distincts, `''`/`null` affiché comme « — » (pas encore demandé).
function triStateValue(v) {
  if (v === true) return 'oui'
  if (v === false) return 'non'
  return ''
}
export default function TriStateSelect({ id, value, onChange, invalid = false }) {
  return (
    <select
      id={id}
      className={invalid ? 'form-select is-invalid' : 'form-select'}
      aria-invalid={invalid ? true : undefined}
      value={triStateValue(value)} onChange={onChange}
    >
      <option value="">— (pas encore demandé)</option>
      <option value="oui">Oui</option>
      <option value="non">Non</option>
    </select>
  )
}
