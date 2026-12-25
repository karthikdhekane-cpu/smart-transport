'use client';
import {usePortalPoll} from '@/components/driver/useDriverData';
import {weatherDescription,WEATHER_CACHE_MS,type CampusWeather} from '@/lib/campus-weather';
function value(n:number|null|undefined,suffix:string){return n==null?'—':Number(n.toFixed(1))+suffix;}
export default function CampusWeatherCard(){
 const feed=usePortalPoll<{weather:CampusWeather}>('/api/admin/weather',WEATHER_CACHE_MS);
 const weather=feed.data?.weather;
 const description=weatherDescription(weather?.weatherCode??null);
 const updated=weather?new Date(weather.validAt).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'}):null;
 return <section className="glass rounded-2xl p-6" aria-label="Weather at College">
  <div className="flex items-center justify-between mb-4 flex-wrap gap-2"><h3 className="font-bold text-white">Weather at College</h3><span className="text-xs text-gray-500">{weather?'Model estimate · '+updated+' IST':feed.loading?'Loading…':'Unavailable'}</span></div>
  <div className="flex items-center gap-4 mb-4"><div className="text-6xl">{description.icon}</div><div><div className="flex items-baseline gap-2"><span className="text-4xl font-black text-white">{value(weather?.temperatureC,'')}</span><span className="text-lg text-gray-400">°C</span></div><div className="text-sm font-medium text-gray-400">{weather?description.text:feed.loading?'Connecting to campus weather':'Weather currently unavailable'}</div></div></div>
  <div className="grid grid-cols-2 gap-3">{[
   ['💧','Humidity',value(weather?.humidityPct,'%')],
   ['💨','Wind',value(weather?.windKmh,' km/h')],
   ['👁️','Visibility',value(weather?.visibilityM==null?null:weather.visibilityM/1000,' km')],
   ['🌡️','Feels Like',value(weather?.apparentTemperatureC,'°C')],
  ].map(([icon,label,reading])=><div key={label} className="glass rounded-xl p-3 text-center"><div className="text-2xl text-white mb-1">{icon}</div><div className="text-xs text-gray-400">{label}</div><div className="text-lg font-bold text-white">{reading}</div></div>)}</div>
  <div className="mt-4 p-3 glass rounded-xl text-center"><span className="text-gray-400">UV Index: {value(weather?.uvIndex,'')}</span></div>
  <div className="flex justify-between flex-wrap gap-2 mt-2 text-xs text-gray-500"><span>Weather model at KLEIT · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">Open-Meteo</a></span>{feed.error&&<button type="button" className="underline" onClick={feed.refresh}>Retry weather</button>}</div>
 </section>;
}
