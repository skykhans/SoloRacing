// The same road sections feed the suspension raycasts, the renderer and the map.
export const ring = []
export const bendStarts=[]
for (let side = 0; side < 4; side++) {
  const c = [1, 0, -1, 0][side], s = [0, 1, 0, -1][side]
  function add(x, z, angle) {
    const t = Math.min(1, Math.max(0, (Math.abs(x) - 20) / 120))
    const y = side % 2 ? 11 : 11 * t * t * (3 - 2 * t)
    ring.push({ x: x*c-z*s, z: z*c+x*s, y, dx: Math.cos(angle+side*Math.PI/2), dz: Math.sin(angle+side*Math.PI/2) })
  }
  for (let x=-320; x<320; x+=4) add(x,-400,0)
  bendStarts.push(ring.length)
  for (let i=0; i<32; i++) {
    const a=i*Math.PI/64
    add(320+80*Math.sin(a),-320-80*Math.cos(a),a)
  }
}
export const entrances = [ring.findIndex(p=>p.z===-400&&p.x===0),ring.findIndex(p=>p.z===400&&p.x===0)]
export const lapStart=ring.findIndex(p=>p.z===-400&&p.x===160)
export const lapGates=Array.from({length:4},(_,i)=>ring[lapStart+i*ring.length/4])
export const speedTrap=ring.find(p=>p.x===400&&p.z===0)
export const speedGates=[-200,200].map(z=>ring.find(p=>p.x===speedTrap.x&&p.z===z))
export const sectionLength=speedGates[1].z-speedGates[0].z
export const workshop = {x:252,z:80,y:-4.8}
export const meet = {x:-80,z:240}
export const garageMouth = {x:160,z:80}
export const inGarage = p => p.x>178 && p.x<296 && (p.x<222?Math.abs(p.z-80)<7:Math.abs(p.z-80)<46 && p.y<0)
export const inTunnel = p => Math.abs(p.x-400)<9 && Math.abs(p.z)<120 && p.y>8
export const entryGap = (x,z) => Math.abs(x)<16 && Math.abs(Math.abs(z)-400)<10 ||
  Math.abs(x-160)<16 && Math.abs(z-80)<9 || Math.abs(x+80)<12 && Math.abs(Math.abs(z)-320)<16
export function ringIndex(p) {
  let best=Infinity,index=-1
  for(let i=0;i<ring.length;i++){
    const q=ring[i], d=(p.x-q.x)**2+(p.z-q.z)**2
    if(d<best){index=i;best=d}
  }
  return index
}
export function ringRoute(start,end) {
  const n=ring.length,step=(end-start+n)%n<=n/2?1:-1,path=[]
  for(let i=start;i!==end;){
    i=(i+step+n)%n
    if(i===end || i%4===0)path.push(ring[i])
  }
  return path
}
// Ground is cut out above the basement. The ramp and deck are continuous triangle strips.
export const groundRects = [[-670,178,-670,670],[178,296,-670,34],[178,296,126,670],[296,670,-670,670],
  [178,222,34,73],[178,222,87,126]]
export const surfaces=[]
function strip(rows,closed=false) {
  const vertices=[],indices=[]
  for(const row of rows) for(const v of row)vertices.push(...v)
  const w=rows[0].length
  const segments=closed?rows.length:rows.length-1
  for(let i=0;i<segments;i++)for(let j=1;j<w;j++){
    const a=i*w+j,b=((i+1)%rows.length)*w+j
    indices.push(a-1,a,b,b,b-1,a-1)
  }
  surfaces.push({vertices:new Float32Array(vertices),indices:new Uint32Array(indices),closed})
}
strip(ring.map(({x,y,z,dx,dz})=>{
  const barrier=y===0?0:1.12
  return [[-8,barrier],[-8,0],[8,0],[8,barrier]].map(([d,h])=>[x-dz*d,y+h,z+dx*d])
}),true)
strip([[178,0],[222,-4.8]].map(([x,y])=>[[x,y,73],[x,y,87]]))
strip([222,296].map(x=>[[x,-4.8,34],[x,-4.8,126]]))
export const structures=[]
function box(x,y,z,w,h,d,color){structures.push({x,y,z,w,h,d,color})}
for(const side of [-1,1]){
  for(const u of [-240,-80,80,240]){
    box(side*400,5.4,u,4,10.8,2.6,0x75818e)
    box(u,Math.abs(u)===80?2.55:5.4,side*400,2.6,Math.abs(u)===80?5.1:10.8,4,0x75818e)
  }
  box(400+side*8.2,13.6,0,.5,5.2,240,0x33445a)
  box(200,-2,80+side*7.25,44,6,.5,0x647185)
  box(259,-2.4,80+side*46,74,5,.6,0x526175)
  box(222,-2.4,80+side*26.5,.6,5,39,0x526175)
  for(const x of [242,276])box(x,-2.4,80+side*15,1.3,4.8,1.3,0x59677c)
}
box(400,16.3,0,17,.6,240,0x2b3644)
box(296,-2.4,80,.6,5,92,0x526175)
box(259,-.22,80,74,.44,92,0x657383)
