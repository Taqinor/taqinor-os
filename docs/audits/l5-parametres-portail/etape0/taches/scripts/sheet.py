import sys
from PIL import Image, ImageDraw
def main(out, files):
    ims=[]
    for f in files:
        im=Image.open('captures/'+f).convert('RGB')
        w = 390 if f.startswith('tel') else 720
        ims.append(im.resize((w, round(im.height*w/im.width))))
    w=ims[0].width; h=max(i.height for i in ims); cols=5 if w==390 else 2
    rows=(len(ims)+cols-1)//cols
    S=Image.new('RGB',(cols*(w+10),rows*(h+26)),'black'); d=ImageDraw.Draw(S)
    for i,(im,f) in enumerate(zip(ims,files)):
        x,y=(i%cols)*(w+10),(i//cols)*(h+26); S.paste(im,(x,y+22)); d.text((x+4,y+6),f,fill='white')
    S.save('json/'+out)
main(sys.argv[1], sys.argv[2:])
