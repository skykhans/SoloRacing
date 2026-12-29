import * as T from 'three'
import { groundRects, ring, structures, surfaces, meet, speedGates, sectionLength, lapGates } from './roads.js'
import { texture } from './scenery.js'

export function buildRoads(scene,road,place,matte,bulb,cube) {
  const ground=new T.BufferGeometry(),pos=[],uv=[],ids=[]
  for(const [x,u,z,v] of groundRects){
    const i=pos.length/3
    for(const [a,b] of [[x,z],[x,v],[u,v],[u,z]]){
      pos.push(a,0,b);uv.push(a/21,-b/21)
    }
    ids.push(i,i+1,i+2,i,i+2,i+3)
  }
  ground.setAttribute('position',new T.Float32BufferAttribute(pos,3)).setIndex(ids)
  function surface(geometry,texcoords){
    geometry.setAttribute('uv',new T.Float32BufferAttribute(texcoords,2))
    geometry.computeVertexNormals()
    const mesh=new T.Mesh(geometry,road)
    mesh.receiveShadow=true
    scene.add(mesh)
  }
  surface(ground,uv)
  for(const {vertices,indices,closed} of surfaces){
    const geo=new T.BufferGeometry(),coords=[]
    geo.setAttribute('position',new T.BufferAttribute(vertices,3)).setIndex(new T.BufferAttribute(indices,1))
    for(let i=0;i<vertices.length;i+=3){
      if(closed)coords.push((i/3%4)/3,Math.floor(i/12)/6)
      else coords.push(vertices[i]/21,-vertices[i+2]/21)
    }
    surface(geo,coords)
  }
  for(const {x,y,z,w,h,d,color} of structures)place(x,y,z,w,h,d,color)
  const ice=new T.Color(1.45,2.4,3.4),amber=new T.Color(3,1.15,.14)
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length]
    if(!a.y&&!b.y)continue
    const x=(a.x+b.x)/2,y=(a.y+b.y)/2,z=(a.z+b.z)/2
    const angle=Math.atan2(b.z-a.z,b.x-a.x),slope=Math.atan2(b.y-a.y,4)
    function beam(offset,h,d,width,color,material=matte,length=4.21){
      place(x-Math.sin(angle)*offset,y+h,z+Math.cos(angle)*offset,length,d,width,color,material,cube,-angle,slope)
    }
    beam(0,-.43,.78,16.45,0x505a68)
    beam(0,.03,.025,.18,0xffbb44)
    for(const side of [-1,1]){
      beam(side*8.15,.54,1.16,.36,0x9caabb)
      beam(side*7.94,.87,.091,.05,i%3===0?amber:ice,bulb)
      beam(side*7.36,.028,.018,.13,0xf4f7fd)
      if(i%2===0)beam(side*3.81,.028,.018,.13,0xf4f7fd,matte,3.15)
    }
  }
  for(let z=-116;z<120;z+=8){
    for(const s of [-1,1]){
      place(400+s*7.88,13.75,z,.12,1.4,7.94,0x62748a)
      place(400+s*7.78,13.15,z,.13,.12,8,ice,bulb)
      place(400+s*4.5,15.89,z,.33,.12,6.65,ice,bulb)
    }
  }
  function board(x,y,z,label,color,ry=0){
    const mat=new T.MeshBasicMaterial({map:texture(768,144,(ctx,w,h)=>{
      ctx.fillStyle=color;ctx.fillRect(0,0,w,h);ctx.strokeStyle='white';ctx.lineWidth=7
      ctx.strokeRect(7,7,w-14,h-14);ctx.font='bold 72px Microsoft YaHei';ctx.textAlign='center'
      ctx.fillStyle='white';ctx.fillText(label,w/2,98,w-60)
    })})
    place(x,y,z,13,2.42,.2,0xffffff,mat,cube,ry)
  }
  for(const s of [-1,1]){
    board(400,17.4,s*120,'东环隧道    240 m','#125676',s<0?Math.PI:0)
    board(0,6,s*387,'←   内环高架   →','#08625b',s>0?Math.PI:0)
    place(0,7.3,s*387,25,.25,.4,0x90a9ad)
    for(const x of [-12,12])place(x,3.6,s*387,.22,7.2,.22,0x607987)
  }
  for(const [i,{x,y,z,dx,dz}] of lapGates.entries()){
    const angle=Math.atan2(-dx,-dz)
    if(!i){
      board(x,y+6.1,z,'内环计时赛   /   START','#07625b',angle)
      place(x,y+7.4,z,.3,.24,16.5,0x455364)
      for(let j=0;j<30;j++)for(let k=0;k<2;k++)
        place(x+k*.5-.25,y+.06,z+j*.5-7.25,.5,.025,.5,(j+k)%2?0xffffff:0x14202a)
    }else place(x,y+.055,z,15,.02,.32,ice,bulb,cube,angle)
    for(const s of [-1,1]){
      const h=i?3.6:7.4
      place(x-dz*s*8.1,y+h/2,z+dx*s*8.1,.28,h,.28,0x455364)
      place(x-dz*s*7.9,y+2.3,z+dx*s*7.9,.18,2.2,.18,ice,bulb)
    }
  }
  for(const {x,y,z} of speedGates){
    board(x,y+6.1,z,`区间测速    ${sectionLength} m`,'#8b3863')
    place(x,y+7.4,z,16.5,.24,.32,0x455364)
    for(const s of [-1,1]){
      place(x+s*8.1,y+4,z,.25,6.8,.28,0x637382)
      place(x+s*5,y+4.8,z,1.5,.12,.25,amber,bulb)
    }
    place(x,y+.055,z,15,.02,.38,amber,bulb)
  }
  board(179,5.2,80,'P    地下改装站   ↘','#133e85',-Math.PI/2)
  for(const s of [-1,1]){
    place(179,2,80+7.1*s,.28,4,.28,0x29445b)
    place(200,.85,80+s*6.97,44,.12,.12,amber,bulb)
    for(let i=0;i<10;i++)place(226+i*7,-4.77,80+s*32,.14,.03,12,0xe7dfad)
    for(const x of [242,276])place(x,-3.5,80+s*15,1.36,.7,1.36,0xe5922b)
  }
  for(let z=40;z<126;z+=10)for(let x=228;x<295;x+=12)
    place(x,-.51,z,7,.11,.34,ice,bulb)
  for(const x of [235,270]){
    const light=new T.PointLight(0xc1e5ff,34,37,1.5)
    light.position.set(x,-1,80);scene.add(light)
  }
  board(295,-2.4,80,'B1   /   PERFORMANCE','#123257',-Math.PI/2)
  board(meet.x,4,meet.z-56,'天桥车聚    /    07','#931d43')
  for(const s of [-1,1])place(meet.x+6*s,1.5,meet.z-56,.24,3,.24,0x2e343d)
  for(const [x,y,z,r,color] of [[252,-4.76,80,13,ice],[meet.x,.05,meet.z,36,amber],[meet.x,.05,meet.z,53,ice]]){
    const band=new T.Mesh(new T.RingGeometry(r-.24,r,96),new T.MeshBasicMaterial({color}))
    band.rotation.x=-Math.PI/2;band.position.set(x,y,z);scene.add(band)
  }
}
