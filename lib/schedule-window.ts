export const WEEKDAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'] as const;
const DAY_MINUTES=1440,WEEK_MINUTES=DAY_MINUTES*7;
function minutes(value:unknown):number|null {
 if(typeof value!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return null;
 const [h,m]=value.split(':').map(Number);return 60*h+m;
}
const format=(n:number)=>String(Math.floor((n%DAY_MINUTES)/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
export function estimateMinutes(durationMillis:unknown):number|null {
 if(typeof durationMillis!=='number'||!Number.isFinite(durationMillis)||durationMillis<=0)return null;
 const value=Math.ceil(durationMillis/60000);
 return value>=1&&value<DAY_MINUTES?value:null;
}
export function plannedWindow(start:unknown,durationMinutes:unknown){
 const startMinutes=minutes(start);
 if(startMinutes===null||typeof durationMinutes!=='number'||!Number.isSafeInteger(durationMinutes)||durationMinutes<1||durationMinutes>=DAY_MINUTES)return null;
 const end=startMinutes+durationMinutes;
 return {endTime:format(end),endDayOffset:end>=DAY_MINUTES?1:0};
}
type Window={day:unknown;startTime:unknown;endTime:unknown;endDayOffset?:unknown};
function interval(w:Window){
 const day=WEEKDAYS.findIndex(d=>d===w.day),start=minutes(w.startTime),end=minutes(w.endTime);
 const offset=w.endDayOffset==null?0:w.endDayOffset;
 if(day<0||start===null||end===null||(offset!==0&&offset!==1))return null;
 const duration=end+offset*DAY_MINUTES-start;
 if(duration<=0||duration>=DAY_MINUTES)return null;
 return [day*DAY_MINUTES+start,day*DAY_MINUTES+end+offset*DAY_MINUTES] as const;
}
export function windowsOverlap(a:Window,b:Window):boolean|null {
 const one=interval(a),two=interval(b);
 if(!one||!two)return null;
 return [-WEEK_MINUTES,0,WEEK_MINUTES].some(shift=>one[0]<two[1]+shift&&one[1]>two[0]+shift);
}
export function windowLabel(window:Window):string{
 return String(window.startTime)+' – '+String(window.endTime)+(window.endDayOffset===1?' (+1 day)':'');
}
