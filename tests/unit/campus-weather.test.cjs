require('sucrase/register/ts');
const test=require('node:test');
const assert=require('node:assert/strict');
const {parseCampusWeather,createCampusWeatherLoader,weatherDescription,CAMPUS_WEATHER_URL,WEATHER_CACHE_MS}=require('../../lib/campus-weather.ts');
const time=1800000000000;
const raw=()=>({current:{time:time/1000,temperature_2m:27.5,relative_humidity_2m:63,apparent_temperature:28.2,wind_speed_10m:12.5,visibility:18500,uv_index:2.6,weather_code:3},current_units:{time:'unixtime',temperature_2m:'°C',relative_humidity_2m:'%',apparent_temperature:'°C',wind_speed_10m:'km/h',visibility:'m',uv_index:''}});
test('provider fields and units are validated, missing optional measurements stay null, zero remains genuine',()=>{
 const result=parseCampusWeather(raw(),time);
 assert.deepEqual(result,{temperatureC:27.5,humidityPct:63,apparentTemperatureC:28.2,windKmh:12.5,visibilityM:18500,uvIndex:2.6,weatherCode:3,validAt:time,fetchedAt:time,source:'Open-Meteo'});
 const bad=raw();bad.current.relative_humidity_2m=101;bad.current.wind_speed_10m=null;bad.current.uv_index=0;bad.current_units.visibility='km';
 const partial=parseCampusWeather(bad,time);assert.equal(partial.humidityPct,null);assert.equal(partial.windKmh,null);assert.equal(partial.visibilityM,null);assert.equal(partial.uvIndex,0);
 assert.throws(()=>parseCampusWeather(raw(),time+61*60*1000),/stale/);
 assert.throws(()=>parseCampusWeather({current:{time:time/1000,temperature_2m:'27'}},time),/unavailable/);
 assert.deepEqual(weatherDescription(3),{text:'Overcast',icon:'☁️'});
});
test('one cached public campus request, no retries on failure until backoff, no stale fallback',async()=>{
 let now=time,calls=0,fail=false;
 const load=createCampusWeatherLoader(async(url,options)=>{calls++;assert.equal(url,CAMPUS_WEATHER_URL);assert.equal(new URL(url).searchParams.get('latitude'),'15.35154');assert.equal(new URL(url).searchParams.get('longitude'),'75.08188');assert.equal(options.cache,'no-store');if(fail)throw Error('synthetic network error');return {ok:true,json:async()=>({...raw(),current:{...raw().current,time:Math.floor(now/1000)}})};},()=>now);
 const first=load(),concurrent=load();assert.equal(first,concurrent);await first;assert.equal(calls,1);
 now+=WEATHER_CACHE_MS-1000;await load();assert.equal(calls,1);
 now+=1001;fail=true;await assert.rejects(load(),/unavailable/);assert.equal(calls,2);
 await assert.rejects(load(),/unavailable/);assert.equal(calls,2);
 now+=120001;fail=false;assert.equal((await load()).fetchedAt,now);assert.equal(calls,3);
});
