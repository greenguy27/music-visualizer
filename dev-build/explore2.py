import subprocess, numpy as np, sys
f = sys.argv[1]
raw = subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar','22050','-f','f32le','-'],capture_output=True).stdout
x = np.frombuffer(raw,dtype=np.float32); sr=22050; N=2048; H=512
nF=(len(x)-N)//H+1
win=np.hanning(N)
fr=np.stack([x[i*H:i*H+N]*win for i in range(nF)])
S=np.abs(np.fft.rfft(fr,axis=1))+1e-9
fps=sr/H; freqs=np.fft.rfftfreq(N,1/sr)
def band(lo,hi): return np.log(S[:,(freqs>=lo)&(freqs<hi)].mean(1))
bass=band(40,150); lowmid=band(150,500); mid=band(500,2500); hi=band(2500,8000)
rms=20*np.log10(np.sqrt((x[:nF*H].reshape(-1,H)**2).mean(1))[:nF]+1e-5)
def m(a,t0,t1): return a[int(t0*fps):int(t1*fps)].mean()
print('t   rms  bass  lowmid  mid  hi  | bass-lowmid')
for t0 in list(range(18,50,2))+list(range(62,84,2))+list(range(100,128,2)):
    print(t0, round(m(rms,t0,t0+2),1), round(m(bass,t0,t0+2),2), round(m(lowmid,t0,t0+2),2), round(m(mid,t0,t0+2),2), round(m(hi,t0,t0+2),2))
