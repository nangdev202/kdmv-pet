// Local-only music mood estimate. Never records or transmits audio.
(() => {
  const titleMood = (title: string) => /sad|heartbreak|broken heart|melanchol|crying|lonely|កម្សត់|ឈឺចាប់|សោកសៅ|ពិបាកចិត្ត/i.test(title) ? 'sad' :
    /dance|party|edm|remix|upbeat|រាំ|សប្បាយ/i.test(title) ? 'energetic' : '';
  function classify(title: string, samples: {rms:number,bright:number,beat:boolean,t:number}[]) {
    const hint=titleMood(title); if(hint)return hint;
    if(samples.length<20)return 'calm';
    const levels=samples.map(s=>s.rms).sort((a,b)=>a-b);
    const avg=levels.reduce((a,b)=>a+b,0)/levels.length;
    const bright=samples.reduce((a,b)=>a+b.bright,0)/samples.length;
    const beats=samples.filter(s=>s.beat).map(s=>s.t);
    const gaps=beats.slice(1).map((v,i)=>v-beats[i]).filter(v=>v>=280&&v<=1300).sort((a,b)=>a-b);
    const mid=gaps[Math.floor(gaps.length/2)]||0;
    const bpm=mid?60000/mid:0;
    const tight=mid?gaps.filter(v=>Math.abs(v-mid)<mid*.28).length/Math.max(1,gaps.length):0;
    if(avg<.004)return 'calm';
    if(gaps.length>=4&&bpm>=96&&tight>=.50)return 'energetic';
    if(bright>.28&&avg>.055&&gaps.length>=3)return 'energetic';
    if((bpm>0&&bpm<92&&bright<.36)||bright<.16)return 'sad';
    return 'calm';
  }
  function create(analyser: AnalyserNode,title='') {
    const samples=[];let smooth=.001,lastBeat=0,stable=titleMood(title)||'calm',candidate=stable,confirmed=0;
    const time=new Float32Array(analyser.fftSize),hz=new Float32Array(analyser.frequencyBinCount);
    return () => {
      analyser.getFloatTimeDomainData(time);analyser.getFloatFrequencyData(hz);
      let sum=0,hi=0,lo=0,total=0;
      for(const v of time)sum+=v*v;
      const rms=Math.sqrt(sum/time.length),rate=analyser.context.sampleRate/analyser.fftSize;
      for(let i=1;i<hz.length;i++){const f=i*rate;if(f>6000)break;const p=Number.isFinite(hz[i])?10**(hz[i]/10):0;total+=p;if(f<220)lo+=p;if(f>1400)hi+=p;}
      const beatValue=Math.sqrt(lo),now=performance.now();
      const beat=beatValue>smooth*1.40&&beatValue>0.00002&&now-lastBeat>280;
      if(beat)lastBeat=now;smooth=smooth*.86+beatValue*.14;
      samples.push({rms,bright:total?hi/total:0,beat,t:now});
      while(samples.length&&samples[0].t<now-10000)samples.shift();
      const proposed=classify(title,samples);
      if(proposed===candidate)confirmed++;else{candidate=proposed;confirmed=1;}
      if(confirmed>=8)stable=candidate;
      return {mood:stable,rms};
    };
  }
  if(typeof module!=='undefined')module.exports={classify,titleMood,create};
  else Object.assign(window,{musicMoodProbe:create,musicMoodTitle:titleMood});
})();
