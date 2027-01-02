export function gestes(page, cdp) {
  const center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
  const longPress = async (loc) => { const c = await center(loc); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [c] }); await page.waitForTimeout(800); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(700) }
  const swipe = async (loc, dx) => { const c = await center(loc); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [c] }); for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: c.x + dx * i / 10, y: c.y }] }); await page.waitForTimeout(16) } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(900) }
  const sheet = () => page.evaluate(() => [...document.querySelectorAll('[role=dialog],[role=menu]')].map((d) => d.innerText).join('\n---\n'))
  const btns = () => page.evaluate(() => [...document.querySelectorAll('[role=dialog] button, [role=dialog] input, [role=menu] [role=menuitem]')].map((b) => (b.getAttribute('aria-label') || b.innerText || b.type).trim()))
  return { center, longPress, swipe, sheet, btns }
}
export function fin(s, name) { s.save(name); const { console: co, net, api, steps, ...r } = s.log; console.log(JSON.stringify(r, null, 1)); console.log([...new Set(api.filter((a) => !/tracker|appareils|taches\/vu/.test(a)))], net, co) }
