"""Un passage flou : laquelle de ces phrases a-t-il dite ? La vraisemblance de chacune d'après Whisper large-v3 turbo, sur la voix seule et
sur le son d'origine. Un écart de 5 et plus tranche ; moins, c'est le sens qui décide (« wraps » s'entend « bras »).
python3 -I candidats.py questions.json, avec [[dossier, début, fin, ["phrase", ...]], ...]"""
import sys,wave,json,base64,numpy as np,onnxruntime as ort
M="/tmp/asr2/sherpa-onnx-whisper-turbo/turbo-";SR=16000
so=ort.SessionOptions(); so.intra_op_num_threads=4
enc=ort.InferenceSession(M+"encoder.int8.onnx",so); dec=ort.InferenceSession(M+"decoder.int8.onnx",so)
meta=enc.get_modelmeta().custom_metadata_map
tok={}
for l in open(M+"tokens.txt"):
    a=l.split(); 
    if len(a)==2: tok[base64.b64decode(a[0])]=int(a[1])
def encode(s):
    b=s.encode(); best=[(0.0,None,None)]+[(1e9,None,None)]*len(b)   # fewest tokens, longest first
    for i in range(len(b)):
        if best[i][0]>=1e9: continue
        for j in range(i+1,min(len(b),i+24)+1):
            t=tok.get(b[i:j])
            if t is not None and best[i][0]+1<best[j][0]: best[j]=(best[i][0]+1,i,t)
    o=[];j=len(b)
    while j: _,i,t=best[j]; o.append(t); j=i
    return o[::-1]
def mel(x,n=int(meta.get("n_mels",128))):
    x=np.pad(x[:SR*30],(0,max(0,SR*30-len(x)))); x=np.pad(x,200,mode="reflect"); w=np.hanning(401)[:-1]
    F=np.lib.stride_tricks.sliding_window_view(x,400)[::160][:3000]*w; S=np.abs(np.fft.rfft(F,axis=1))**2
    h2m=lambda f: np.where(f<1000,f/(200/3),15+np.log(np.maximum(f,1)/1000)/(np.log(6.4)/27)); m2h=lambda m: np.where(m<15,m*200/3,1000*np.exp((m-15)*np.log(6.4)/27))
    fr=np.fft.rfftfreq(400,1/SR); e=m2h(np.linspace(h2m(np.array(0.)),h2m(np.array(8000.)),n+2)); fb=np.maximum(0,np.minimum((fr[None]-e[:-2,None])/(e[1:-1]-e[:-2])[:,None],(e[2:,None]-fr[None])/(e[2:]-e[1:-1])[:,None]))*(2/(e[2:]-e[:-2]))[:,None]
    L=np.log10(np.maximum(fb@S.T,1e-10)); L=np.maximum(L,L.max()-8); return ((L+4)/4).astype(np.float32)[None]
sot=[int(q) for q in meta["sot_sequence"].split(",")]; 
langs=dict(zip(meta["all_language_codes"].split(","),map(int,meta["all_language_tokens"].split(",")))); not_=int(meta["no_timestamps"]); eot=int(meta["eot"])
pre=[sot[0],langs["fr"],int(meta["transcribe"]) if "transcribe" in meta else sot[-1],not_]
din=[i.name for i in dec.get_inputs()]; ds={i.name:i.shape for i in dec.get_inputs()}
nl=int(meta["n_text_layer"]); nc=int(meta["n_text_ctx"]); st=int(meta["n_text_state"])
def score(x,cands):
    ck,cv=enc.run(None,{enc.get_inputs()[0].name:mel(x)}); out=[]
    for s in cands:
        t=pre+encode(" "+s)+[eot]; z=np.zeros((nl,1,nc,st),np.float32)
        lg=dec.run(None,dict(zip(din,[np.array([t],np.int64),z,z,ck,cv,np.array([0],np.int64)])))[0][0]
        lp=lg-np.log(np.exp(lg-lg.max(1,keepdims=True)).sum(1,keepdims=True))-lg.max(1,keepdims=True)
        out.append(sum(lp[i-1][t[i]] for i in range(len(pre),len(t))))
    return out
def rd(p):
    w=wave.open(p);return np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(np.float32)/32768
Q=json.load(open(sys.argv[1]))
for d,a,b,c in Q:
    T=np.zeros(len(c))
    for n in ("audio","audio-mix"):
        X=rd(f"{d}/{n}.wav")
        for da,db in ((0,0),(-.15,.15)):
            y=X[int(max(0,a+da)*SR):int((b+db)*SR)]; T+=np.array(score(y/abs(y).max()*.9,c))/4
    print("==",d[-4:-2],a,b)
    for i in np.argsort(-T): print(f"  {T[i]:7.1f}  {c[i]}")
