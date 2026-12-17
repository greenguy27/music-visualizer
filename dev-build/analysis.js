/* ---- offline best-part analysis (pure function over decoded mono PCM) ----
   Features per 23 ms frame: RMS, spectral flux (onset novelty) and 24 log-spaced band energies.
   Sections are scored by (a) how often their sound repeats elsewhere in the song (choruses/hooks repeat),
   (b) how loud and dense they are, and (c) how sharply energy/novelty rises into them.
   Each start is then snapped one beat (or 0.5s) before the detected rise. */
function analyzePCM(mono, sr, opts){
  opts = opts || {};
  var N = 1024, HOP = 512, NB = 24, nF = Math.max(0, Math.floor((mono.length - N) / HOP) + 1);
  var dur = mono.length / sr, fps = sr / HOP;
  var rms = new Float32Array(nF), flux = new Float32Array(nF), bands = new Float32Array(nF * NB);
  var rev = new Uint16Array(N);
  for(var i=0;i<N;i++){ var r=0, x=i; for(var b=0;b<10;b++){ r=(r<<1)|(x&1); x>>=1; } rev[i]=r; }
  var cosT = new Float32Array(N/2), sinT = new Float32Array(N/2);
  for(var i2=0;i2<N/2;i2++){ cosT[i2]=Math.cos(2*Math.PI*i2/N); sinT[i2]=-Math.sin(2*Math.PI*i2/N); }
  var win = new Float32Array(N); for(var i3=0;i3<N;i3++) win[i3]=0.5-0.5*Math.cos(2*Math.PI*i3/(N-1));
  var edges = [], bandOf = new Int16Array(N/2).fill(-1), hz = sr/N;
  for(var e0=0;e0<=NB;e0++) edges.push(60*Math.pow(10000/60, e0/NB));
  for(var q0=1;q0<N/2;q0++){ var fq = q0*hz; if(fq<edges[0]||fq>=edges[NB]) continue; for(var bb=0;bb<NB;bb++) if(fq>=edges[bb] && fq<edges[bb+1]){ bandOf[q0]=bb; break; } }
  var re = new Float32Array(N), im = new Float32Array(N), prev = new Float32Array(N/2), cur = new Float32Array(N/2);
  var bs = new Float64Array(NB), bc = new Int32Array(NB);
  for(var f=0; f<nF; f++){
    var o = f*HOP, s2 = 0;
    for(var k=0;k<N;k++){ var v = mono[o+k]; s2 += v*v; re[rev[k]] = v*win[k]; im[rev[k]] = 0; }
    rms[f] = Math.sqrt(s2/N);
    for(var size=2; size<=N; size<<=1){
      var half = size>>1, step = N/size;
      for(var st=0; st<N; st+=size){
        for(var j=0, t=0; j<half; j++, t+=step){
          var a = st+j, c = a+half, wr = cosT[t], wi = sinT[t];
          var tr = re[c]*wr - im[c]*wi, ti = re[c]*wi + im[c]*wr;
          re[c] = re[a]-tr; im[c] = im[a]-ti; re[a] += tr; im[a] += ti;
        }
      }
    }
    var fl = 0; bs.fill(0); bc.fill(0);
    for(var q=1;q<N/2;q++){
      var mg = Math.sqrt(re[q]*re[q]+im[q]*im[q]), m = Math.log(1 + mg*4); cur[q]=m; var d = m - prev[q]; if(d>0) fl += d;
      var bi = bandOf[q]; if(bi>=0){ bs[bi] += mg; bc[bi]++; }
    }
    for(var b2=0;b2<NB;b2++) bands[f*NB+b2] = Math.log(1e-6 + bs[b2]/Math.max(1,bc[b2]));
    flux[f] = f ? fl/(N/2) : 0;
    var tmp = prev; prev = cur; cur = tmp;
  }
  var P = opts.peaks || 1600, peaks = new Float32Array(P), per = mono.length / P;
  for(var p=0;p<P;p++){ var a0 = Math.floor(p*per), b0 = Math.min(mono.length, Math.floor((p+1)*per)), mx = 0; for(var z=a0; z<b0; z+=2){ var av = Math.abs(mono[z]); if(av>mx) mx=av; } peaks[p]=mx; }
  return finishAnalysis(rms, flux, bands, NB, fps, dur, peaks, opts);
}
function movAvg(a, w){
  var n = a.length, out = new Float32Array(n), h = Math.max(1, Math.round(w/2));
  var pre = new Float64Array(n+1); for(var i=0;i<n;i++) pre[i+1] = pre[i] + a[i];
  for(var j=0;j<n;j++){ var lo = Math.max(0,j-h), hi = Math.min(n,j+h+1); out[j] = (pre[hi]-pre[lo])/(hi-lo); }
  return out;
}
function pctile(a, p){ var c = Array.prototype.slice.call(a).sort(function(x,y){return x-y;}); return c[Math.min(c.length-1, Math.max(0, Math.floor(p*(c.length-1))))]; }
function finishAnalysis(rms, flux, bands, NB, fps, dur, peaks, opts){
  var n = rms.length, clipLen = opts.clipLen || 30;
  var db = new Float32Array(n); for(var i=0;i<n;i++) db[i] = 20*Math.log10(rms[i] + 1e-4);
  var dbS = movAvg(db, fps*0.4), lo = pctile(dbS, 0.05), hi = pctile(dbS, 0.98);
  var e = new Float32Array(n); for(var i2=0;i2<n;i2++) e[i2] = Math.max(0, Math.min(1.1, (dbS[i2]-lo)/Math.max(1e-6, hi-lo)));
  var fS = movAvg(flux, fps*0.25), fhi = pctile(fS, 0.98) || 1;
  var fl = new Float32Array(n); for(var i3=0;i3<n;i3++) fl[i3] = Math.min(1.5, fS[i3]/fhi);
  var pe = new Float64Array(n+1), pf = new Float64Array(n+1);
  for(var i4=0;i4<n;i4++){ pe[i4+1] = pe[i4]+e[i4]; pf[i4+1] = pf[i4]+fl[i4]; }
  function mean(pre, a, b){ a = Math.max(0, Math.round(a)); b = Math.min(n, Math.round(b)); return b>a ? (pre[b]-pre[a])/(b-a) : 0; }
  // ---- section windows (1 s hop) described by mean + std of band energies ----
  var WS = Math.min(opts.ws||6, Math.max(2, dur/6)), wlen = Math.round(fps*WS), M = Math.max(0, Math.floor(dur - WS));
  var D = NB*2, feat = new Float32Array(M*D);
  for(var m=0;m<M;m++){
    var f0 = Math.round(m*fps), f1 = Math.min(n, f0+wlen), cnt = Math.max(1, f1-f0);
    for(var b=0;b<NB;b++){
      var s=0, s2=0; for(var f=f0; f<f1; f++){ var v = bands[f*NB+b]; s+=v; s2+=v*v; }
      var mu = s/cnt; feat[m*D+b] = mu; feat[m*D+NB+b] = Math.sqrt(Math.max(0, s2/cnt - mu*mu));
    }
  }
  for(var d=0; d<D; d++){ var su=0, sq=0; for(var mm=0;mm<M;mm++){ var vv=feat[mm*D+d]; su+=vv; sq+=vv*vv; } var mu2 = su/Math.max(1,M), sd = Math.sqrt(Math.max(1e-9, sq/Math.max(1,M)-mu2*mu2)); for(var m3=0;m3<M;m3++) feat[m3*D+d] = (feat[m3*D+d]-mu2)/sd; }
  for(var m4=0;m4<M;m4++){ var nn=0; for(var d2=0; d2<D; d2++) nn += feat[m4*D+d2]*feat[m4*D+d2]; nn = Math.sqrt(nn)||1; for(var d3=0; d3<D; d3++) feat[m4*D+d3] /= nn; }
  var gap = Math.max(8, Math.min(24, dur*0.14)), rep = new Float32Array(M);
  for(var a=0;a<M;a++){
    var best3 = [-1,-1,-1];
    for(var c=0;c<M;c++){
      if(Math.abs(c-a) < gap) continue;
      var sim = 0; for(var d4=0; d4<D; d4++) sim += feat[a*D+d4]*feat[c*D+d4];
      if(sim > best3[2]){ best3[2] = sim; best3.sort(function(x,y){ return y-x; }); }
    }
    var tot=0, cn=0; for(var u=0;u<3;u++) if(best3[u] > -1){ tot += best3[u]*(u==0?0.5:u==1?0.3:0.2); cn += (u==0?0.5:u==1?0.3:0.2); }
    rep[a] = cn ? tot/cn : 0;
  }
  var rlo = pctile(rep, 0.1), rhi = pctile(rep, 0.95);
  // ---- structural boundaries: where the sound changes most (verse->chorus, build->drop ...) ----
  var pb = new Float64Array((n+1)*NB);
  for(var f9=0; f9<n; f9++) for(var b9=0;b9<NB;b9++) pb[(f9+1)*NB+b9] = pb[f9*NB+b9] + bands[f9*NB+b9];
  var bsd = new Float32Array(NB);
  for(var b8=0;b8<NB;b8++){ var s8=0, q8=0; for(var f8=0; f8<n; f8++){ var v8=bands[f8*NB+b8]; s8+=v8; q8+=v8*v8; } var m8=s8/n; bsd[b8]=Math.sqrt(Math.max(1e-9,q8/n-m8*m8)); }
  var BW = Math.round(fps*3), hop = 4, nov = new Float32Array(n);
  for(var u=BW; u<n-BW; u+=hop){
    var ss = 0;
    for(var b7=0;b7<NB;b7++){ var a7 = (pb[(u+BW)*NB+b7]-pb[u*NB+b7])/BW, c7 = (pb[u*NB+b7]-pb[(u-BW)*NB+b7])/BW, dd7 = (a7-c7)/bsd[b7]; ss += dd7*dd7; }
    nov[u] = Math.sqrt(ss);
  }
  var peaksB = [], pr = Math.round(fps*1.5);
  for(var u2=BW; u2<n-BW; u2+=hop){
    var isMax = true; for(var j3=-Math.floor(pr/hop); j3<=Math.floor(pr/hop); j3++){ var k3=u2+j3*hop; if(k3>=BW && k3<n-BW && nov[k3] > nov[u2]){ isMax=false; break; } }
    if(isMax && nov[u2] > 0) peaksB.push(u2);
  }
  var novs = peaksB.map(function(p){ return nov[p]; }), nref = pctile(novs.length?novs:[1], 0.9) || 1;
  var score = new Float32Array(M), rise = new Float32Array(M);
  var cands = [];
  peaksB.forEach(function(p){
    var t = p/fps; if(t < 1.0) return;
    var mi = Math.max(0, Math.min(M-1, Math.round(t))), repM = 0; for(var q=Math.max(0,mi-1); q<=Math.min(M-1,mi+1); q++) repM = Math.max(repM, rep[q]);
    var repN = Math.max(0, Math.min(1.1, (repM-rlo)/Math.max(1e-6, rhi-rlo)));
    var after = mean(pe, p, p+fps*8), before = mean(pe, p-fps*6, p), fa = mean(pf, p, p+fps*8), fb = mean(pf, p-fps*6, p);
    var rs = Math.max(0, after-before) + 0.5*Math.max(0, fa-fb);
    var bn = Math.min(1.3, nov[p]/nref);
    cands.push({ i: p, t: t, s: 0, c: [repN, bn, after, fa, Math.min(1, rs*2)] });
  });
  // ---- aligned repetition: do the 10 s that follow two boundaries sound the same, frame by frame? ----
  var ZB = new Float32Array(n*NB), zm = new Float32Array(NB);
  for(var b6=0;b6<NB;b6++){ var s6=0; for(var f6=0; f6<n; f6++) s6 += bands[f6*NB+b6]; zm[b6]=s6/n; }
  var sm = Math.max(1, Math.round(fps*0.2));
  for(var f5=0; f5<n; f5++){ var nn5=0; for(var b5=0;b5<NB;b5++){ var z5=(bands[f5*NB+b5]-zm[b5])/bsd[b5]; ZB[f5*NB+b5]=z5; nn5+=z5*z5; } nn5=Math.sqrt(nn5)||1; for(var b4=0;b4<NB;b4++) ZB[f5*NB+b4]/=nn5; }
  var AL = Math.round(fps*10), astep = 3;
  function alignedSim(p, q){
    var tot = 0, cnt = 0, L = Math.min(AL, n-p, n-q);
    for(var o=0;o<L;o+=astep){ var dsum=0; for(var b3=0;b3<NB;b3++) dsum += ZB[(p+o)*NB+b3]*ZB[(q+o)*NB+b3]; tot += dsum; cnt++; }
    return cnt ? tot/cnt : 0;
  }
  cands.forEach(function(c1){
    var ms = [];
    cands.forEach(function(c2){ if(Math.abs(c2.t-c1.t) >= 12) ms.push(alignedSim(c1.i, c2.i)); });
    ms.sort(function(x,y){ return y-x; });
    c1.al = ms.length ? (ms[0]*0.6 + (ms[1]===undefined?ms[0]:ms[1])*0.4) : 0;
  });
  cands.forEach(function(c){
    var alN = Math.max(0, Math.min(1.1, (c.al-0.2)/0.3));
    c.s = 0.25*c.c[0] + 0.25*c.c[1] + 0.20*c.c[2] + 0.10*c.c[3] + 0.20*alN;
    var mi2 = Math.max(0, Math.min(M-1, Math.round(c.t))); score[mi2] = Math.max(score[mi2], c.s);
  });
  // tempo from novelty autocorrelation
  var lagLo = Math.round(fps*0.30), lagHi = Math.round(fps*1.0), best = 0, bestLag = 0, mean0 = 0, na = 0;
  var fm = movAvg(flux, 2), nm = new Float32Array(n), base = movAvg(flux, fps*0.7);
  for(var k2=0;k2<n;k2++) nm[k2] = Math.max(0, fm[k2]-base[k2]);
  for(var lag=lagLo; lag<=lagHi; lag++){ var sx=0; for(var m5=lag;m5<n;m5++) sx += nm[m5]*nm[m5-lag]; mean0 += sx; na++; if(sx>best){ best=sx; bestLag=lag; } }
  var conf = mean0>0 ? best/(mean0/Math.max(1,na)) : 0;
  var beat = (bestLag && conf > 1.25) ? bestLag/fps : 0.5; if(beat<0.3) beat*=2; if(beat>1.0) beat/=2;
  var bpm = bestLag ? 60/(bestLag/fps) : 0;
  // top 3 non-overlapping candidates
  var minGap = Math.max(10, Math.min(24, clipLen*0.6));
  cands.sort(function(x,y){ return y.s-x.s; });
  var picked = [], maxStart = dur - Math.min(clipLen, 8);
  for(var ci=0; ci<cands.length && picked.length<3; ci++){
    var cd = cands[ci]; if(cd.t > maxStart) continue;
    var ok = true; for(var pi=0; pi<picked.length; pi++) if(Math.abs(picked[pi].t - cd.t) < minGap){ ok=false; break; }
    if(ok) picked.push(cd);
  }
  var maxScore = picked.length ? picked[0].s : 1;
  var out = picked.map(function(pk){
    var onset = pk.t, startT = Math.max(0, onset - beat);
    return { start: Math.round(startT*10)/10, onset: Math.round(onset*100)/100, score: Math.round(100*pk.s/maxScore) };
  });
  out.forEach(function(o,i){ o.rank = i+1; });
  return { dur: dur, fps: fps, env: e, flux: fl, peaks: peaks, picks: out, bpm: Math.round(bpm), beat: beat, conf: conf, rep: rep, score: score, cands: cands };
}
