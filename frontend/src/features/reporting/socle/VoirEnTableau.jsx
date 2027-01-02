// Socle Reporting (S16) — tout graphique a ses valeurs exactes à un clic.
// `columns`/`rows` : ceux du `Table` partagé, avec les MÊMES données que le graphique.
import { useState } from 'react'
import { Button } from '../../../ui'
import { Table } from '../../../pages/reporting/Table'

export default function VoirEnTableau({ titre, columns, rows, children }) {
  const [tableau, setTableau] = useState(false)
  return (
    <div>
      <div className="mb-1 flex justify-end">
        <Button type="button" variant="ghost" size="sm" aria-pressed={tableau}
          aria-label={`${titre} : ${tableau ? 'voir le graphique' : 'voir en tableau'}`}
          onClick={() => setTableau((v) => !v)}>
          {tableau ? 'Voir le graphique' : 'Voir en tableau'}
        </Button>
      </div>
      {tableau ? <Table aria-label={titre} columns={columns} rows={rows} /> : children}
    </div>
  )
}
