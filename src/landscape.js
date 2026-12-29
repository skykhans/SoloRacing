import {inTrackTunnel} from './track.js'

// Roadside scenery is partitioned in 100 m cells so distant detail can be culled.
export function populate({id,length,track,random,item,box,cube,rock,pine,roof,light,grass,night}) {
  const coast=id===0,city=id===1,peak=id===2,royal=id===3,desert=id===4
  if(city) {
    // Flared crown and tapered waist of the Guomao skyline.
    for(let i=0;i<72;i++) {
      const w=23+10*((i-37)/36)**2
      box(0x28435c,356,-65,i*2,w,2.05,w)
      light(i>66?0xffc059:0x689abb,356,-65,i*2+.8,w+.13,i>66?1.2:.12,w+.13)
    }
    for(let i=0;i<51;i++) {
      const offset=i*.32
      for(const lane of [56+offset,113-offset])box(0x24394f,335,lane,i*1.6,16,1.66,18)
      if(i>43)box(0x4d667d,335,84,i*1.6,24,1.66,18)
    }
  }
  function tree(d,lane) {
    const h=5+random()*7
    box(0x493727,d,lane,h*.35,.31,h*.78,.31)
    const green=peak?[0xe56523,0x953816,0xb5a733,0x354829]:[0x3f6427,0x224928,0x315726,0x527236]
    if(peak || random()>.48) {
      for(let j=0;j<7;j++) {
        const phi=j*2.4
        item(pine,green[(random()*4)|0],d+Math.sin(phi)*1.58,lane+Math.cos(phi)*1.72,h+random()*2-1.4,1.45+random(),1.22+random()*.9,1.71+random(),random())
      }
    } else for(let j=0;j<3;j++) item(pine,green[j],d,lane,h*(.54+j*.21),1.3-j*.26,h*.34,1.32-j*.26,j)
  }
  for(let d=0;d<length;d+=4) {
    for(const s of [-1,1]) {
      box(0x59626a,d,10.53*s,.46,.14,1,.18)
      if(d%16===0)light(0xff4328,d,10.37*s,.92,.14,.15,.18)
      if(d%24===0 && (night || city || royal)) {
        box(0x586679,d,10.72*s,4,.125,8,.125)
        box(0x586679,d,9.8*s,8,2,.13,.16)
        light(0xfff7d6,d,8.89*s,7.9,.99,.1,.41)
      }
    }
    if(city) {
      const tunnel=inTrackTunnel(id,d)
      if(tunnel){
        box(0x252737,d,0,8.9,23,1,5.5)
        for(const s of [-1,1]) {
          box(0x394259,d,11.42*s,4.2,1.7,8.5,5.5)
          light(s<0?0xffaa39:0x71bdff,d,10.51*s,2.04,.12,.18,5.5)
          light(0xd8faff,d,6*s,8.2,.22,.15,3.3)
        }
      } else if(d%24===0) for(const s of [-1,1]) {
        const h=13+Math.floor(random()*(d<430?5:16))*4
        const lane=28+random()*8
        box(random()>.5?0x222739:0x343747,d,s*lane,h/2-6,16,h+12,17)
        const neon=[0x68bffc,0xffcd79,0x8caee4,0xffbb51][Math.floor(random()*4)]
        for(let y=4;y<h-1;y+=4) {
          const color=random()<.6?0xa1bdd8:0xfbd6a2
          for(let j=-2;j<=2;j++)if(random()>.36)light(color,d+j*3,s*(lane-8.07),y,.17,1,2)
        }
        light(neon,d,s*(lane-8.19),h-.4,.32,.45,17)
        if(d%48===0)light(neon,d-7,s*(lane-8.14),h*.5,.25,h,.54)
      }
      if(!tunnel)for(const s of [-1,1])light(s===1?0xffb542:0xff4929,d,10.29*s,.97,.09,.06,4.5)
      continue
    }
    if(royal && (d<205 || d>length-195)) {
      const height=6.8
      box(0xe6e9e8,d,-21,height/2-1,12,height+2,4.18)
      box(0x172134,d,-14.91,2,.22,3.87,3.71)
      box(0x335464,d,-14.85,5.48,.22,1.64,4.15)
      box(0xd1112b,d,-14.72,4.29,.48,.4,4.15)
      box(0xf2f4f1,d,-20,7,15,.34,4.18)
      for(let j=0;j<8;j++) {
        const y=1+j*.69,lane=14+j*1.12
        box(j%2?0x325987:0x385f96,d,lane,y/2,1.15,y,4.2)
        for(let k=0;k<5;k++)if(random()<.88) {
          const l=d+k*.77-1.55
          box([0xc8d3df,0x145787,0xd94b38,0xf1ad34][(random()*4)|0],l,lane,y+.29,.41,.58,.45)
          item(rock,0xc09980,l,lane,y+.72,.155,.17,.155)
        }
      }
      box(0xe9edef,d,19.1,10,13,.24,4.25)
      if(d%12===0)box(0x4c5561,d,24,5,.33,10,.33)
      continue
    }
    if(desert) {
      for(const side of [-1,1]) {
        if(d%16===0 && random()>.25) {
          const h=3+random()*19 + 8*Math.sin(d*.026)**2
          for(let j=0;j<4;j++)item(rock,[0x894128,0xae5832,0xc87d4b,0xe1ab71][j],d,side*(33+j),h*(j*.21-.06),14-j,h*.29,12-j,.18)
        }
        if(random()<.23){
          const lane=side*(13+random()*5)
          box(0x485a32,d,lane,1.5,.26,3.8,.28)
          box(0x475a32,d,lane+.38,1.53,.69,.22,.21)
          box(0x475a32,d,lane+.68,1.9,.2,.97,.2)
        }
      }
    } else {
      const village=coast&&(d<310 || d>1090 && d<1390 || d>length-270)
      if(!village && !royal) {
        const h=8+random()*14+5*Math.sin(d*.04)
        item(rock,[0x8c8174,0xa3937c,0x746e65,0x988f86][(random()*4)|0],d,-24,2,8+random()*3,h,8,random()*.5)
        item(rock,0x807868,d,-16,0,3.5,random()*7,4)
        item(pine,0x46562a,d,-24,h,7,3,6)
      }
      if(d%8===0) {
        tree(d,-15-random()*(village?3:2))
        if(!coast && d%16===0)tree(d,15+random()*3)
        item(rock,0x567035,d,-12.7,1,1.8,1.45,2.4)
      }
      if(village && d%24===0) {
        const h=5+Math.floor(random()*4)*3
        box(random()>.45?0xffe5c0:0xe4b57d,d,-25,h/2,10,h,13)
        item(roof,0xb85f3c,d,-25,h+1.45,9,3,11,Math.PI/4)
        for(let j=0;j<4;j++)for(let y=3;y<h;y+=3) {
          const pos=d-4.5+j*3
          box(0x335664,pos,-19.8,y,.35,1.68,1.18)
          box(0xfcf2d1,pos,-19.63,y-.9,.52,.13,1.5)
        }
      }
      if(coast && d%16===0)item(rock,0xa99984,d,17,-9,5,6+random()*4,7)
    }
    for(let j=0;j<5;j++) {
      const s=coast || random()>.5?-1:1
      item(grass,desert?0xbe984d:0x7c9738,d+random()*4,s*(10.8+random()*2),.11,1,.37+random()*.4,1,random()*6)
    }
  }
}
