/* PAR-3 — une référence (« FAC-202701-0012 ») ne se coupe jamais au tiret : sur deux lignes,
   elle se lit à l'envers dans une phrase arabe. */
export default function PhraseRef({ children }) {
  return children.split(/([A-Z]{2,}(?:-\w+)+)/).map((bout, i) => (
    i % 2 ? <bdi key={bout} className="whitespace-nowrap">{bout}</bdi> : bout))
}
