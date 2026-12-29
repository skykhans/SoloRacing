export const cars = [
  {name:'Veloce R6',class:'GT',drive:'后驱',bias:0,kg:1380,hp:488,redline:8100,top:292,cost:0,level:0,tune:[[980,326],[1800,388],[3400,473],[4900,493],[6500,482],[7600,457],[8100,421]],color:0},
  {name:'Kite RS',class:'轻量跑车',drive:'前驱',bias:1,kg:1095,hp:324,redline:7600,top:253,cost:6500,level:0,tune:[[980,216],[2000,292],[3500,355],[4700,352],[6000,337],[7100,325],[7600,290]],color:3},
  {name:'Vector S4',class:'四驱跑车',drive:'四驱',bias:.34,kg:1505,hp:605,redline:7800,top:317,cost:18000,level:1,tune:[[980,388],[1800,515],[3200,611],[4900,622],[6200,606],[7300,590],[7800,530]],color:1},
  {name:'Strada LM',class:'超级跑车',drive:'后驱',bias:0,kg:1260,hp:730,redline:9200,top:353,cost:36000,level:3,tune:[[980,287],[2200,387],[3800,492],[5600,558],[7200,612],[8700,597],[9200,552]],color:2}
]
export const paints=['#ed1123','#1962e7','#ffb10c','#e6eeff','#18ac89','#52327f','#151921']
export const parts=['发动机','变速箱','悬挂','轮胎']
export const price=level=>[1800,3600,7200][level]
export const events=[
  {name:'B 级驾照',course:0,weather:0,laps:1,solo:true,limit:115,prize:6000,goal:'在 1 分 55 秒内完成一圈'},
  {name:'新手挑战赛',course:3,weather:0,laps:1,difficulty:0,prize:8500,goal:'获得前三名'},
  {name:'街道组 · 北京雨战',course:1,weather:3,laps:1,difficulty:0,prize:11500,goal:'雨天获得前三名'},
  {name:'专业组 · 山道',course:2,weather:1,laps:1,difficulty:1,prize:15000,goal:'获得前两名'},
  {name:'冠军联赛',stages:[4,1,3],laps:2,difficulty:1,prize:30000,goal:'三站积分总排名第一'}
]
export const conditions=['晴朗','黄昏','夜晚','雨天']
export function factory(id) {
  return {color:cars[id].color,rim:0,wing:id===1?0:1,livery:0,levels:[0,0,0,0]}
}
export function spec(id,build=factory(id)) {
  const base=cars[id], [engine,gear,suspension,tyre]=build.levels
  return {...base,id,build,hp:Math.round(base.hp*(1+.072*engine)),top:base.top+engine*6+gear*3,
    shift:.19-gear*.037,
    spring:1+suspension*.18,grip:1.32+tyre*.085+suspension*.025}
}
export function newProfile() {
  return {jobs:[],credits:9000,selected:0,garage:{0:factory(0)},level:0,round:0,points:[0,0,0,0,0,0],records:{},ghosts:{},sectionBest:0,ringBests:{},wins:0,completed:0,medals:[]}
}
export function time(seconds) {
  const ms=Math.floor(seconds*1000),pad=(n,w=2)=>String(n).padStart(w,'0')
  return `${pad(Math.floor(ms/60000))}:${pad(Math.floor(ms/1000)%60)}.${pad(ms%1000,3)}`
}
export function purchase(profile,id,part) {
  const item=profile.garage[id]
  if(part===undefined && item) { profile.selected=id; return true }
  if(cars[id].level>profile.level || (part!==undefined && (!item || item.levels[part]===3)))return false
  const cost=part===undefined?cars[id].cost:price(item.levels[part])
  if(profile.credits<cost)return false
  profile.credits-=cost
  if(part===undefined) {
    profile.garage[id]=factory(id)
    profile.selected=id
  } else item.levels[part]++
  return true
}
export function recordKey(course,weather) {return `${course}-${weather}`}
export function complete(profile,race,eventId) {
  const event=events[eventId]
  profile.completed++
  if(race.place===1 && race.others.length)profile.wins++
  let amount=race.others.length?[3600,2700,2100,1600,1300,1000][race.place-1]:1300
  let result='完赛',passed=false
  if(event?.stages) {
    const points=profile.points
    race.standings.forEach((car,i)=>{points[car.id]+=[10,7,5,3,2,1][i]})
    profile.round++
    result=`第 ${profile.round} 站 · 总积分 ${points[0]} / 领跑 ${Math.max(...points)}`
    if(profile.round===event.stages.length) {
      passed=points[0]>Math.max(...points.slice(1))
      result+=passed?' · 总冠军':' · 未夺冠'
      profile.round=0
      points.fill(0)
    }
  } else if(event) {
    passed=event.solo?race.elapsed<=event.limit:race.place<=(eventId===3?2:3)
    result=passed?'挑战成功':'未达成目标'
  }
  if(passed && profile.level===eventId){profile.level++;amount+=event.prize}
  profile.credits+=amount
  const badges=[['首场完赛',true],['持证车手',profile.level>0],['首次夺冠',profile.wins>0],['无碰撞完赛',!race.collisions],['雨战王者',race.weather===3&&race.place===1&&race.others.length],['联赛冠军',profile.level===events.length]]
  const earned=badges.filter(([name,ok])=>ok&&!profile.medals.includes(name)).map(([name])=>name)
  profile.medals.push(...earned)
  return {result,amount,earned}
}
