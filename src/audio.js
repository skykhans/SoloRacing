export class Engine {
  start() {
    if(this.ctx){this.ctx.resume();return}
    const ctx=this.ctx=new AudioContext()
    this.master=ctx.createGain()
    this.master.gain.value=0
    this.master.connect(ctx.destination)
    function channel(filterType,frequency,output) {
      const gain=ctx.createGain(),filter=ctx.createBiquadFilter()
      gain.gain.value=0;filter.type=filterType;filter.frequency.value=frequency
      filter.connect(gain);gain.connect(output)
      return {gain:gain.gain,frequency:filter.frequency,input:filter}
    }
    this.engine=channel('lowpass',600,this.master)
    this.voices=[1,1.013,1.5,2].map((ratio,i)=>{
      const voice=ctx.createOscillator()
      voice.type=i<2?'sawtooth':'triangle'
      voice.connect(this.engine.input);voice.start()
      return {voice,ratio}
    })
    this.siren=channel('lowpass',1350,this.master)
    this.tone=ctx.createOscillator();this.tone.type='triangle';this.tone.connect(this.siren.input);this.tone.start()
    const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const data=buffer.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    for(const [key,type,hz] of [['wind','lowpass',550],['skid','bandpass',1900],['impact','lowpass',170],['rain','highpass',3400]]) {
      const source=ctx.createBufferSource()
      source.buffer=buffer;source.loop=true
      this[key]=channel(type,hz,this.master)
      source.connect(this[key].input);source.start()
    }
  }
  update(race,enabled) {
    const p=race.player,t=this.ctx.currentTime
    const set=(param,value)=>param.setTargetAtTime(value,t,.04)
    set(this.master.gain,enabled?1:0)
    set(this.siren.gain,race.wanted?.047:0)
    set(this.tone.frequency,680+215*Math.sin(race.elapsed*6))
    set(this.rain.gain,race.weather===3?.021:0)
    if(p===race.walker) {
      for(const name of ['engine','wind','impact','skid'])set(this[name].gain,0)
      return
    }
    for(const {voice,ratio} of this.voices)set(voice.frequency,p.rpm/60*ratio*[1.45,1.03,1.31,1.68][p.spec.id])
    set(this.engine.gain,p.shifting?.009:p.throttle?.044:.021)
    set(this.engine.frequency,240+p.rpm*.105)
    set(this.wind.gain,p.speed*.0016)
    set(this.skid.gain,Math.min(.16,Math.max(0,p.slip-.21)*.32))
    set(this.skid.frequency,1300+Math.min(830,p.speed*20))
    set(this.impact.gain,race.impact*.89)
  }
  stop(){this.ctx.suspend()}
}
