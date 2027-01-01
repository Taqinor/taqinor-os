import json,sys
d=json.load(open(sys.argv[1],encoding='utf-8'))
print('notes',d.get('notes'))
for k,v in d.get('mesures',{}).items(): print(k, json.dumps(v,ensure_ascii=False)[:1500])
print('reseau',{(x.get('s'),x.get('m'),x.get('u')) for x in d.get('reseau',[])}); print('console',[c['t'][:160] for c in d.get('console',[])][:6]); print([c['nom'] for c in d.get('captures',[])])
