import subprocess, numpy as np, sys
f = sys.argv[1]
raw = subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar','22050','-f','f32le','-'],capture_output=True).stdout
x = np.frombuffer(raw,dtype=np.float32); sr=22050; N=1024; H=512
nF=(len(x)-N)//H+1
win=np.hanning(N)
fr=np.stack([x[i*H:i*H+N]*win for i in range(nF)])
S=np.abs(np.fft.rfft(fr,axis=1))+1e-9
fps=sr/H
freqs=np.fft.rfftfreq(N,1/sr)
# bands
edges=np.geomspace(60,10000,25)
B=np.stack([np.log(S[:,(freqs>=edges[i])&(freqs<edges[i+1])].mean(1)) for i in range(24)],1)
rms=np.sqrt((x[:nF*H].reshape(-1,H)**2).mean(1))[:nF]
cent=(S*freqs).sum(1)/S.sum(1)
mid=(freqs>200)&(freqs<4000)
flat=np.exp(np.log(S[:,mid]).mean(1))/S[:,mid].mean(1)
def win_mean(a,t0,t1): return a[int(t0*fps):int(t1*fps)].mean(0)
print('t   dB   cent  flat  ')
for t in [3,10,20,28,35,45,56,66,79,88,100,110,120,130]:
    print(t, round(20*np.log10(win_mean(rms,t,t+6)),1), round(win_mean(cent,t,t+6)), round(win_mean(flat,t,t+6),3))
# self similarity of 6s windows
w=int(6*fps); step=int(1*fps)
ts=list(range(0,int(len(x)/sr)-6,1))
F=[]
for t in ts:
    seg=B[int(t*fps):int(t*fps)+w]
    F.append(np.concatenate([seg.mean(0), seg.std(0)]))
F=np.array(F); F=(F-F.mean(0))/ (F.std(0)+1e-6)
Fn=F/np.linalg.norm(F,axis=1,keepdims=True)
Sim=Fn@Fn.T
for t in [7,20,35,45,56,79,88,100,110,120]:
    row=Sim[t].copy()
    row[max(0,t-12):t+13]=-1
    top=np.argsort(row)[::-1][:6]
    print(t, 'matches', [(int(i),round(float(row[i]),2)) for i in top[:4]], 'mean top5', round(float(np.sort(row)[::-1][:5].mean()),2))
