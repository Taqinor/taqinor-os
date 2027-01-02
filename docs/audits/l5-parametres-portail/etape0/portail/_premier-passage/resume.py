import json,sys
sys.stdout.reconfigure(encoding='utf-8')
d=json.load(open(sys.argv[1],encoding='utf-8'))
for v,j in d.items():
    print('=====',v)
    for k,e in j['ecrans'].items():
        if isinstance(e,str): print('--',k,repr(e[:400])); continue
        print('--',k,e.get('demande',''),'->',e['url'],e.get('statut',''),'deb',e['debordement'],'cibles<44',e['ciblesSous44'],'/',e['cibles'], repr(e['texte'][:300]), e.get('reseau',[])[:4])
    print('console',[c['t'][:150] for c in j['console']][:6])
