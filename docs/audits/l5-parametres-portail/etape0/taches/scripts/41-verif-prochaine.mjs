import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_directeur', 'desk'); const { page } = s
await s.goto('/crm/leads/2398'); await s.settle(2500); await s.shot('nete', 'rechargee'); const t = await s.text(); s.log.prochaine = t.slice(t.indexOf('PROCHAINE ACTION') - 10, t.indexOf('PROCHAINE ACTION') + 120)
fin(s, '41-nete'); await s.browser.close()
const c = await session('rev_commercial', 'desk'); await c.goto('/activites'); await c.settle(1500); c.log.reste = (await c.text()).includes('essai-l5'); fin(c, '41-nete-com'); await c.browser.close()
