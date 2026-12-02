export function splitAcademicPeriod(label:string) {
  const match=label.match(/(\d{4})\s*[-–]\s*(\d{4})\s*(Güz|Bahar|Yaz)/i)
  return match?{year:`${match[1]}–${match[2]}`,season:match[3]}:{year:label,season:''}
}
export const minutes=(time:string)=>{const [hour,minute]=time.split(':').map(Number);return hour*60+minute}
export const clock=(value:number)=>`${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`

/** Independent overlap groups share horizontal lanes; touching endpoints do not overlap. */
export function calendarLayout<T extends {start:string,end:string}>(meetings:T[]) {
  const sorted=meetings.map((meeting,index)=>({meeting,index,start:minutes(meeting.start),end:minutes(meeting.end),lane:0,lanes:1})).sort((a,b)=>a.start-b.start||b.end-a.end||a.index-b.index)
  let group:typeof sorted=[];let groupEnd=-1;let laneEnds:number[]=[]
  const finish=()=>{for(const event of group)event.lanes=laneEnds.length;group=[];laneEnds=[]}
  for(const event of sorted){
    if(group.length&&event.start>=groupEnd)finish()
    let lane=laneEnds.findIndex(end=>end<=event.start)
    if(lane<0)lane=laneEnds.length
    laneEnds[lane]=event.end;event.lane=lane;group.push(event)
    groupEnd=Math.max(...group.map(item=>item.end))
  }
  finish();return sorted
}
