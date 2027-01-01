import json,sys
for f in sys.argv[1:]:
    d=json.load(open('json/'+f+'.json',encoding='utf-8'))
    print('=====',f)
    for k,v in d.items():
        if k=='captures': print('captures',[c['nom'] for c in v]); continue
        if k=='reseau':
            seen={}
            for r in v: seen[(r['s'],r['m'],r['u'],r['page'])]=seen.get((r['s'],r['m'],r['u'],r['page']),0)+1
            print('reseau',list(seen.items())[:25]); continue
        print(k, json.dumps(v,ensure_ascii=False)[:1800])
