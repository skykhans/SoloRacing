import {wiperPhase} from './effects.js'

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
    this.echo=ctx.createGain()
    const delay=ctx.createDelay()
    delay.delayTime.value=.103
    this.echo.gain.value=0
    this.engine.input.connect(delay).connect(this.echo).connect(this.master)
    this.voices=[.5,1,1.009,2].map((ratio,i)=>{
      const voice=ctx.createOscillator()
      voice.type=i===1?'sawtooth':'triangle'
      voice.connect(this.engine.input);voice.start()
      return {voice,ratio}
    })
    this.siren=channel('lowpass',1350,this.master)
    this.tone=ctx.createOscillator();this.tone.type='triangle';this.tone.connect(this.siren.input);this.tone.start()
    const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const data=buffer.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    for(const [key,type,hz] of [['wind','lowpass',550],['skid','bandpass',1900],['impact','lowpass',170],['rain','highpass',3400],['wiper','bandpass',740],['road','bandpass',280],['shift','bandpass',2000]]) {
      const source=ctx.createBufferSource()
      source.buffer=buffer;source.loop=true
      this[key]=channel(type,hz,this.master)
      source.connect(this[key].input);source.start()
    }
  }
  update(race,enabled,interior) {
    const p=race.player,t=this.ctx.currentTime
    const set=(param,value)=>param.setTargetAtTime(value,t,.04)
    set(this.master.gain,enabled?1:0)
    set(this.siren.gain,race.wanted?.047:0)
    set(this.tone.frequency,680+215*Math.sin(race.elapsed*6))
    const wet=race.rain??Number(race.weather===3)
    set(this.rain.gain,race.covered?0:wet*.021)
    const wiping=interior&&race.aids.wipers&&p!==race.walker&&!race.covered&&wet>.02
    set(this.wiper.gain,wiping?.026*Math.abs(Math.sin(wiperPhase(race.elapsed)*2*Math.PI)):0)
    if(p===race.walker) {
      for(const name of ['engine','wind','impact','skid','shift','road','echo'])set(this[name].gain,0)
      return
    }
    const id=p.spec.id,load=p.shifting?.009:.021+.023*(p.throttle||0)
    for(const {voice,ratio} of this.voices)set(voice.frequency,p.rpm/60*ratio*[3,2,2.5,4][id])
    set(this.engine.gain,load)
    set(this.engine.frequency,(interior?.64:1)*([310,440,260,500][id]+p.rpm*(p.throttle?.16:.083)))
    set(this.echo.gain,race.covered?load*.49:0)
    set(this.shift.gain,p.shifting&&p.speed>6?.048*p.shifting/p.spec.shift:0)
    set(this.road.gain,Math.min(.075,p.speed*.001)*(1+wet)*(interior?.5:1))
    set(this.road.frequency,140+p.speed*7)
    set(this.wind.gain,p.speed*.0016*(interior?.42:1))
    set(this.skid.gain,Math.min(.16,Math.max(0,p.slip-.21)*.32))
    set(this.skid.frequency,1300+Math.min(830,p.speed*20))
    set(this.impact.gain,race.impact*.89)
  }
  stop(){this.ctx.suspend()}
}
