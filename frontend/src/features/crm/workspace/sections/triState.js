// Lecture d'un select tri-état (voir `TriStateSelect.jsx`) : « — » redevient
// `null` (question pas encore posée), jamais « Non ».
export function onTriStateChange(setField, key) {
  return (e) => {
    const val = e.target.value
    setField(key, val === 'oui' ? true : val === 'non' ? false : null)
  }
}
