const axis=v=>Math.sign(v)*Math.max(0,Math.abs(v)-.14)/.86
const pedal=v=>Math.max(0,v-.04)/.96

export class Controller {
  held=[]
  nextPulse=0
  read(pad,walking){
    const buttons=pad.buttons
    const pressed=[]
    for(let i=0;i<16;i++){
      if(buttons[i].pressed&&!this.held[i])pressed.push(i)
      this.held[i]=buttons[i].pressed
    }
    const forward=walking?-axis(pad.axes[1]):0
    return {
      pressed,turn:axis(pad.axes[0]),look:axis(pad.axes[2]),
      gas:Math.max(forward,pedal(buttons[7].value)),brake:Math.max(-forward,pedal(buttons[6].value)),
      slide:buttons[0].pressed,run:buttons[0].pressed,reverse:buttons[1].pressed
    }
  }
  vibrate(motor,race,now){
    if(!motor?.playEffect || now<this.nextPulse)return
    const hit=race.impact,slip=Math.min(1,(race.player.slip-.28)*1.6)
    if(hit<=0 && slip<=0)return
    const duration=hit>0?125:65
    this.nextPulse=now+duration
    motor.playEffect('dual-rumble',{duration,strongMagnitude:hit,weakMagnitude:Math.max(hit*.6,slip*.45)})
  }
}
