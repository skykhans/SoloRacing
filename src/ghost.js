import { wrap } from './track.js'

export const poseKeys=['x','y','z','yaw','pitch','roll','steer']

export function interpolatePose(pose,frames,i,f) {
  const n=poseKeys.length
  for(let j=0;j<n;j++){
    const index=i*n+j,a=frames[index],diff=frames[index+n]-a
    pose[poseKeys[j]]=a+f*(j>=3?wrap(diff):diff)
  }
  return pose
}

// Road samples are evenly spaced in distance, so their playback times vary.
export function timedPose(pose,{times,frames},time) {
  let low=0,high=times.length-1
  if(time>=times[high])return null
  while(high-low>1){
    const mid=(low+high)>>1
    if(times[mid]<=time)low=mid
    else high=mid
  }
  return interpolatePose(pose,frames,low,(time-times[low])/(times[high]-times[low]))
}
