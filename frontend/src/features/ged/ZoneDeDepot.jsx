import { UploadCloud } from 'lucide-react'

/** Ce que dit une zone de dépôt (`FileUpload`) qui accepte plusieurs fichiers. */
export default function ZoneDeDepot() {
  return (
    <>
      <span className="grid size-12 place-items-center rounded-full bg-background text-muted-foreground">
        <UploadCloud className="size-6" aria-hidden="true" />
      </span>
      <span>
        <span className="block text-sm font-medium text-foreground">
          Glissez vos fichiers ici ou <span className="font-semibold underline">cliquez pour choisir</span>
        </span>
        <span className="mt-1 block text-xs text-muted-foreground">PDF ou photos, 10 Mo au plus par fichier</span>
      </span>
    </>
  )
}
