/* La même phrase, à la même place, que client.html : rien ne saute quand l'application prend la main. */
export default function Attente() {
  return (
    <p role="status" style={{ margin: 0, padding: '24px 20px', font: '500 14px system-ui,sans-serif' }}>
      Chargement de votre page…
    </p>
  )
}
