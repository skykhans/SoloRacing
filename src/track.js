import { CatmullRomCurve3, Vector3 } from 'three'

export const routes = [
  { name:'蔚蓝海岸', region:'意大利', title:'Costa Azzurra', weather:0, description:'海湾长弯与临海村落', points:[
    [0,8,160],[185,7,160],[310,10,123],[430,15,138],[526,18,70],[495,22,-30],[352,26,-101],[292,24,-199],[203,21,-203],
    [119,16,-80],[20,15,-67],[-129,20,-170],[-249,22,-138],[-302,17,-39],[-441,14,4],[-485,12,76],[-409,9,141],[-195,8,160]] },
  { name:'北京夜线', region:'中国', title:'Beijing Nights', weather:2, description:'国贸天际线与高架隧道',points:[
    [0,16,200],[315,16,200],[435,18,188],[488,18,124],[488,14,-152],[415,11,-210],[147,12,-210],[71,15,-162],[-7,21,-72],[-211,23,-72],[-278,18,-125],[-396,12,-125],[-465,11,-55],[-465,10,123],[-389,13,200],[-215,16,200]] },
  { name:'赤峰山道', region:'中国', title:'Red Peak Pass', weather:1, description:'连续发卡弯与陡坡',points:[
    [0,20,236],[176,24,236],[308,32,209],[370,37,160],[342,42,101],[111,52,81],[62,56,33],[106,60,-11],[341,68,-27],[404,74,-91],[351,80,-165],[190,85,-190],[80,81,-156],[-45,74,-189],[-174,67,-166],[-235,62,-76],[-349,55,-61],[-392,50,4],[-346,44,58],[-164,37,69],[-132,32,118],[-214,27,191],[-157,21,230]] },
  { name:'皇家赛车场', region:'英国', title:'Royal Circuit', weather:0, description:'高速组合弯与维修区',points:[
    [0,8,225],[342,8,225],[492,10,148],[476,12,36],[391,14,21],[242,14,103],[165,13,68],[185,10,-11],[321,8,-117],[251,7,-199],[-126,7,-195],[-209,9,-146],[-205,10,-73],[-84,13,12],[-156,14,76],[-295,12,2],[-431,9,-27],[-519,7,83],[-390,8,215],[-205,8,225]] },
  { name:'落日荒漠', region:'美国', title:'Sunset Mesa', weather:1, description:'沙岩峡谷与极速直线',points:[
    [0,9,199],[536,9,199],[795,10,169],[913,17,26],[826,24,-120],[587,31,-133],[404,35,-46],[169,31,-45],[-70,22,-151],[-347,17,-193],[-489,11,-69],[-412,9,84],[-274,9,190]] }
]
export const halfWidth=7.5
export const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))

// Sample in arc length so physics, minimap, racing line and road share a single coordinate system.
export function circuit(id) {
  const route=routes[id]
  const curve=new CatmullRomCurve3(route.points.map(p=>new Vector3(...p)),true)
  curve.arcLengthDivisions=4096
  const length=curve.getLength(), n=Math.ceil(length/1.5), step=length/n
  const samples=curve.getSpacedPoints(n).slice(0,n)
  const at=i=>samples[(i+n)%n]
  for(let i=0;i<n;i++) {
    const dir=at(i+1).clone().sub(at(i-1)).normalize()
    const norm=Math.hypot(dir.x,dir.z)
    Object.assign(samples[i],{dx:dir.x/norm,dz:dir.z/norm,slope:dir.y})
  }
  for(let i=0;i<n;i++) {
    const a=at(i-5),b=at(i+5)
    samples[i].bend=(a.dx*b.dz-a.dz*b.dx)/(10*step)
  }
  function track(d,lane=0) {
    const t=((d/length)%1+1)%1*n,i=Math.floor(t),a=at(i),b=at(i+1),f=t-i
    const vx=a.dx+(b.dx-a.dx)*f,vz=a.dz+(b.dz-a.dz)*f
    const norm=Math.sqrt(vx*vx+vz*vz),dx=vx/norm,dz=vz/norm
    return {x:a.x+(b.x-a.x)*f-dz*lane,y:a.y+(b.y-a.y)*f,z:a.z+(b.z-a.z)*f+dx*lane,
      slope:a.slope+(b.slope-a.slope)*f,bend:a.bend+(b.bend-a.bend)*f,dx,dz}
  }
  // A local projection keeps the lap index continuous even at a hairpin or driving in reverse.
  function project(x,z,d) {
    for(let i=0;i<3;i++) {
      const q=track(d)
      const l=(z-q.z)*q.dx-(x-q.x)*q.dz
      d+=((x-q.x)*q.dx+(z-q.z)*q.dz)/(1-q.bend*l)
    }
    const q=track(d)
    return { distance:d,lane:(z-q.z)*q.dx-(x-q.x)*q.dz,heading:Math.atan2(q.dz,q.dx) }
  }
  function targetSpeed(d,grip=13) {
    let limit=99
    for(let s=0;s<330;s+=8) {
      if(2*grip*.57*s>limit*limit)break
      const bend=Math.abs(at(Math.round(((d+s)%length)/step)).bend)
      limit=Math.min(limit,Math.sqrt(grip/bend+2*grip*.57*s))
    }
    return limit
  }
  function line(d) {
    const apex=track(d).bend
    return clamp(330*apex-165*track(d+58).bend-120*track(d-54).bend,-4.7,4.7)
  }
  const xs=samples.map(p=>p.x),zs=samples.map(p=>p.z)
  const x0=Math.min(...xs),z0=Math.min(...zs),w=Math.max(...xs)-x0,h=Math.max(...zs)-z0
  const scale=Math.min(181/w,67/h)
  const mapPoint=p=>[97.5+(p.x-x0-w/2)*scale,39.5+(p.z-z0-h/2)*scale]
  const mapPath='M'+samples.filter((_,i)=>i%6===0).map(p=>mapPoint(p).map(v=>v.toFixed(1)).join(',')).join('L')+'Z'
  return {...route,id,length,track,samples,project,targetSpeed,line,mapPath,mapPoint}
}
export const circuits=routes.map((_,id)=>circuit(id))
export const inTrackTunnel=(id,d)=>id===1 && d>530 && d<795
