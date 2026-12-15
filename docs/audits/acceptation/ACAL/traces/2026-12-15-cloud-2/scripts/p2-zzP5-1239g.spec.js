import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { OUT } from './_e2lib'
import { API_DJANGO } from '../helpers'
test('1239g', async ({ request }) => {
  const r = await request.get(`${API_DJANGO}/ventes/devis/10/proposal/`, { timeout: 300000 })
  writeFileSync(`${OUT}/ACAL1239_devis10.pdf`, await r.body())
})
