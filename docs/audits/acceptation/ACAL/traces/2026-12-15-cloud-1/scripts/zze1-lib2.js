import { OUT } from './_e1lib'
export { OUT }
export const MES = () => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' }
  window.__own = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim()
  window.__el = (re, scope) => [...(scope || document).querySelectorAll('body *')].filter((e) => vis(e) && re.test(window.__own(e)))[0] || null
  window.__box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return { x: Math.round(r.x), y: Math.round(r.y + scrollY), l: Math.round(r.width), h: Math.round(r.height), rayon: c.borderTopLeftRadius, ombre: (c.boxShadow === 'none' ? 'aucune' : c.boxShadow.replace(/rgba\(0, 0, 0, 0\) 0px 0px 0px 0px,? ?/g, '').slice(0, 160)) || 'aucune', fond: c.backgroundColor, couleur: c.color, taille: c.fontSize, graisse: c.fontWeight, famille: c.fontFamily.split(',')[0], bord: c.borderTopWidth + ' ' + c.borderTopColor } }
  window.__anc = (e, minW, minH = 0) => { let p = e; while (p && p !== document.body) { const r = p.getBoundingClientRect(); if (r.width >= minW && r.height >= minH && parseFloat(getComputedStyle(p).borderTopLeftRadius) > 0) return p; p = p.parentElement } return null }
  window.__fond = (e) => { let p = e; while (p) { const c = getComputedStyle(p).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)') return c; p = p.parentElement } return null }
}
