const o=require("./arrivee.json")
for (const [k,r] of Object.entries(o)) {
 console.log("=====",k,r.url.replace('http://127.0.0.1:5261',''),r.badge,r.bellVisible, JSON.stringify(r.bellBox))
 for (const [u,b] of Object.entries(r.bodies)) {
   if (/unread-count|attention/.test(u)) console.log(u,JSON.stringify(b))
   else if (/notifications\/notifications\//.test(u)) { const a=b.results||b; console.log(u,"n=",a.length,"count",b.count); for (const x of a.slice(0,20)) console.log("   ",x.id,x.event_type,x.read?'lu':'NL',x.is_action?'action':'info',x.created_at.slice(5,16),"|",x.title,"|",(x.body||"").slice(0,70),"|",x.link,"|",x.reason) }
   else console.log(u, JSON.stringify(b).slice(0,300))
 }
 for (const [t,v] of Object.entries(r.tabs)) console.log("--",t, JSON.stringify(v?.text).slice(0,700), JSON.stringify(v?.box), JSON.stringify(v?.scroll), v?.sizes?.join(' '), k.startsWith('tel')?JSON.stringify(v?.targets):'')
 console.log("net",r.log.net.slice(0,8), r.log.console.slice(0,5))
}
