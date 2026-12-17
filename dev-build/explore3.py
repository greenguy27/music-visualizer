import subprocess, numpy as np, sys
f = sys.argv[1]
raw = subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar','22050','-f','f32le','-'],capture_output=True).stdout
x = np.frombuffer(raw,dtype=np.float32); sr=22050; N=1024; H=512
nF=(len(x)-N)//H+1
win=np.hanning(N)
fr=np.stack([x[i*H:i*H+N]*win for i in range(nF)])
S=np.abs(np.fft.rfft(fr,axis=1))+1e-9
fps=sr/H; freqs=np.fft.rfftfreq(N,1/sr)
edges=np.geomspace(60,10000,25)
B=np.stack([np.log(S[:,(freqs>=edges[i])&(freqs<edges[i+1])].mean(1)) for i in range(24)],1)
B=(B-B.mean(0))/B.std(0)
for W in [2,3,4]:
    w=int(W*fps)
    d=np.zeros(nF)
    for u in range(w,nF-w):
        d[u]=np.linalg.norm(B[u:u+w].mean(0)-B[u-w:u].mean(0))
    # peaks
    pk=[u for u in range(w,nF-w) if d[u]==d[max(0,u-int(2*fps)):u+int(2*fps)].max()]
    pk=sorted(pk,key=lambda u:-d[u])[:14]
    print('W',W,[ (round(u/fps,1),round(d[u],1)) for u in sorted(pk)])
