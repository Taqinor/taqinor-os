/* D-CHL5-43, D-CHL5-44 — un message au client préparé par le serveur : UN toucher ouvre WhatsApp, texte écrit ; le bureau l'envoie.
   Sans lien possible, le motif du serveur (client opposé, aucun numéro) prend sa place. Rien pour qui n'écrit pas au client. */
export function MessagePret({ waUrl, motif, children }) {
  if (waUrl) return <a className="ch-reception__lien" href={waUrl} target="_blank" rel="noopener noreferrer">{children}</a>
  return motif ? <small className="ch-reception__note">{`Pas de message au client : ${motif}`}</small> : null
}

// D-CHL5-44 — après la signature : le dossier est prêt, ou ce qui manque pour pouvoir le dire.
export function PrevenirDossier({ messages }) {
  return <MessagePret waUrl={messages?.dossier?.wa_url} motif={messages?.motif ?? messages?.dossier?.motif}>Dire au client que son dossier est prêt</MessagePret>
}

// `reserve` : l'identifiant d'une réserve levée ; avant la relecture du serveur, aucun message n'est encore prêt.
export default function PrevenirClient({ messages, reserve }) {
  const pret = messages?.reserves_levees?.find((m) => m.reserve === reserve)
  return <MessagePret waUrl={pret?.wa_url} motif={messages?.motif}>Prévenir le client par WhatsApp</MessagePret>
}
