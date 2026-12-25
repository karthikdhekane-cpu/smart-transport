// Public campus coordinate only. No device location or account data is sent.
export const WEATHER_CACHE_MS=12*60*1000;
const WEATHER_ERROR_CACHE_MS=2*60*1000;
const params=new URLSearchParams({
  latitude:'15.35154', longitude:'75.08188',
  current:'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,visibility,uv_index',
  timezone:'Asia/Kolkata',timeformat:'unixtime',temperature_unit:'celsius',wind_speed_unit:'kmh',
});
export const CAMPUS_WEATHER_URL='https://api.open-meteo.com/v1/forecast?'+params;
export interface CampusWeather {
  temperatureC:number; humidityPct:number|null; apparentTemperatureC:number|null;
  windKmh:number|null; visibilityM:number|null; uvIndex:number|null; weatherCode:number|null;
  validAt:number; fetchedAt:number; source:'Open-Meteo';
}
const bounded=(value:unknown,min:number,max:number)=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max?value:null;
export function parseCampusWeather(raw:unknown,now:number):CampusWeather {
  if(!raw||typeof raw!=='object')throw Error('Weather response unavailable');
  const body=raw as {current?:Record<string,unknown>;current_units?:Record<string,unknown>};
  const c=body.current,u=body.current_units;
  if(!c||!u||u.time!=='unixtime'||u.temperature_2m!=='°C')throw Error('Weather response unavailable');
  const temp=bounded(c.temperature_2m,-90,70);
  const validAt=typeof c.time==='number'&&Number.isSafeInteger(c.time)?c.time*1000:NaN;
  if(temp===null||!Number.isFinite(validAt)||validAt<now-60*60*1000||validAt>now+15*60*1000)throw Error('Weather reading unavailable or stale');
  const code=bounded(c.weather_code,0,99);
  return {
    temperatureC:temp,
    humidityPct:u.relative_humidity_2m==='%'?bounded(c.relative_humidity_2m,0,100):null,
    apparentTemperatureC:u.apparent_temperature==='°C'?bounded(c.apparent_temperature,-100,100):null,
    windKmh:u.wind_speed_10m==='km/h'?bounded(c.wind_speed_10m,0,400):null,
    visibilityM:u.visibility==='m'?bounded(c.visibility,0,1000000):null,
    uvIndex:u.uv_index===''?bounded(c.uv_index,0,25):null,
    weatherCode:code!==null&&Number.isInteger(code)?code:null,
    validAt,fetchedAt:now,source:'Open-Meteo',
  };
}
export function weatherDescription(code:number|null):{text:string;icon:string} {
  if(code===0)return {text:'Clear sky',icon:'☀️'};
  if(code===1||code===2)return {text:'Partly cloudy',icon:'⛅'};
  if(code===3)return {text:'Overcast',icon:'☁️'};
  if(code===45||code===48)return {text:'Fog',icon:'🌫️'};
  if(code!==null&&[51,53,55,56,57].includes(code))return {text:'Drizzle',icon:'🌦️'};
  if(code!==null&&[61,63,65,66,67,80,81,82].includes(code))return {text:'Rain',icon:'🌧️'};
  if(code!==null&&[71,73,75,77,85,86].includes(code))return {text:'Snow',icon:'🌨️'};
  if(code!==null&&[95,96,99].includes(code))return {text:'Thunderstorm',icon:'⛈️'};
  return {text:'Condition unavailable',icon:'☁️'};
}
/** Cache only in server memory, single-flight across admins, no invalid/stale fallback. */
export function createCampusWeatherLoader(fetcher:typeof fetch=fetch,clock:()=>number=Date.now){
  let cached:CampusWeather|null=null;
  let failureUntil=0;
  let pending:Promise<CampusWeather>|null=null;
  return function getCampusWeather(){
    const now=clock();
    if(cached&&now-cached.fetchedAt<WEATHER_CACHE_MS&&now-cached.validAt<60*60*1000)return Promise.resolve(cached);
    if(pending)return pending;
    if(now<failureUntil)return Promise.reject(Error('Weather service unavailable'));
    pending=Promise.resolve().then(async()=>{
      try{
        const response=await fetcher(CAMPUS_WEATHER_URL,{cache:'no-store',signal:AbortSignal.timeout(8000)});
        if(!response.ok)throw Error('Weather service unavailable');
        const result=parseCampusWeather(await response.json(),clock());
        cached=result;failureUntil=0;return result;
      }catch{
        failureUntil=clock()+WEATHER_ERROR_CACHE_MS;throw Error('Weather service unavailable');
      }finally{pending=null;}
    });
    return pending;
  };
}
