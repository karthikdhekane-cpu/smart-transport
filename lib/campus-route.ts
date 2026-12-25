export type Point={lat:number;lng:number};
export type StopPoint=Point&{name:string};
export type ConfiguredRoute={stops:StopPoint[];color?:string;name?:string;plannedDeparture?:boolean};
// User-confirmed college start and return for every operational CampBus route.
// This is a planning endpoint, not a student pickup or a measured bus fix.
export const KLEIT_CAMPUS_DEPARTURE:StopPoint={name:'KLEIT campus departure',lat:15.35154,lng:75.08188};
const valid=(p:Point|undefined):p is Point=>!!p&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lng)&&Math.abs(p.lng)<=180;
const distance=(a:Point,b:Point)=>111320*Math.hypot(a.lat-b.lat,(a.lng-b.lng)*Math.cos((a.lat+b.lat)*Math.PI/360));
export function isCampusEndpoint(stop:StopPoint|undefined):boolean {
 if(!stop||!valid(stop))return false;
 const meters=distance(stop,KLEIT_CAMPUS_DEPARTURE);
 // An explicitly mapped campus gate is honored if it is near the actual campus.
 return meters<=75||meters<=300&&/kle\s*i\s*t|kle\s+institute\s+of\s+technology/i.test(stop.name??'');
}
const point=(p:Point)=>({lat:p.lat,lng:p.lng});
function endpoints(route?:ConfiguredRoute){
 const stops=route?.stops??[];
 if(!stops.length||!stops.every(valid))return undefined;
 const start=isCampusEndpoint(stops[0])?stops[0]:undefined;
 const end=isCampusEndpoint(stops[stops.length-1])?stops[stops.length-1]:undefined;
 const origin={...point(start??end??KLEIT_CAMPUS_DEPARTURE),name:KLEIT_CAMPUS_DEPARTURE.name};
 const destination={...point(end??origin),name:'KLEIT campus return'};
 return {origin,destination,start:!!start,end:!!end};
}
export function configuredOrigin(route?:ConfiguredRoute):StopPoint|undefined {return endpoints(route)?.origin;}
export function configuredReturn(route?:ConfiguredRoute):StopPoint|undefined {return endpoints(route)?.destination;}

export function configuredRoadPoints(route?:ConfiguredRoute):Point[] {
 const campus=endpoints(route);
 if(!campus)return [];
 const stops=route!.stops;
 // Keep the complete configured order. An existing campus pickup at the
 // first/last position is already the endpoint and is not duplicated.
 return [...(campus.start?[]:[campus.origin]),...stops,...(campus.end?[]:[campus.destination])].map(point);
}
export function configuredMapStops(route?:ConfiguredRoute) {
 const campus=endpoints(route);
 return (route?.stops??[]).map((stop,index)=>({stop,index})).filter(({stop,index})=>valid(stop)&&!(campus?.start&&index===0)&&!(campus?.end&&index===(route?.stops.length??0)-1));
}
export function configuredCampusMarkers(route?:ConfiguredRoute) {
 const campus=endpoints(route);
 if(!campus)return [];
 const combined=distance(campus.origin,campus.destination)<1;
 return combined
  ? [{key:'origin',point:campus.origin,title:'KLEIT campus start & return',combined:true}]
  : [{key:'origin',point:campus.origin,title:'KLEIT campus departure',combined:false},{key:'return',point:campus.destination,title:'KLEIT campus return',combined:false}];
}
export const CAMPUS_ROUND_TRIP_LABEL='Driving route · KLEIT → stops → KLEIT';
export function drivingRouteKey(route?:ConfiguredRoute):string{
 const points=configuredRoadPoints(route);
 return points.length>=2&&points.some(p=>distance(p,points[0])>=1)?JSON.stringify(points):'';
}
export function scheduleRouteKey(route?:ConfiguredRoute):string{
 return configuredRoadPoints(route).length<=12?drivingRouteKey(route):'';
}
