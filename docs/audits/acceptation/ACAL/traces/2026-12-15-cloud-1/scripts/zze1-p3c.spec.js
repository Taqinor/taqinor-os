import { test } from '@playwright/test'
import { carteRefusee } from './_e1lib'
import { journey } from './zze1-p3b.spec'
test('p3c', async ({ browser, context, baseURL }) => {
  test.setTimeout(400000)
  await carteRefusee(context)
  const M = { width: 390, height: 844 }, D = { width: 1440, height: 900 }
  await journey(browser, context, baseURL, 0, '/calepinage/33/releve', M, true, 'ACAL1836-2-reel-releve-cal33')
  await journey(browser, context, baseURL, 0, '/calepinage/33/client', M, true, 'ACAL1837-2-reel-client-cal33')
  await journey(browser, context, baseURL, 0, '/calepinage/32/client', D, false, 'ACAL1838-2-reel-presentation-cal32')
  await journey(browser, context, baseURL, 0, '/calepinage/31/client?depuis=releve', M, true, 'ACAL1837-3-reel-client-depuis-releve')
})
