import useEstTelephone from '../../../hooks/useEstTelephone'

/* Deux dessins pour une adresse : celui du bureau et celui du téléphone (maquettes séparées, mêmes données). */
export default function ParForme({ bureau, telephone }) {
  return useEstTelephone() ? telephone : bureau
}
