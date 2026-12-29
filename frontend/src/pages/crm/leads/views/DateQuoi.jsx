// La date d'une « Prochaine action ». Un rappel manuel dépassé y écrit sa date ;
// là où la place manque, la feuille de style replie « En retard · », toujours lu.
export default function DateQuoi({ date, rappel }) {
  if (!rappel) return date
  return <span><span className="quoi-mot">En retard · </span>{rappel}</span>
}
