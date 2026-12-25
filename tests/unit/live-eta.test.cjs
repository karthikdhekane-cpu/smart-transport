require('sucrase/register/ts');
const test = require('node:test');
const assert = require('node:assert/strict');
const { distanceMeters, measuredMotion, estimateStops, parseSample } = require('../../lib/live-eta.ts');
const fix = (lat, time, accuracy = 3) => ({ lat, lng: 77.59, capturedAt: time, timestamp: time + 50, accuracy });
const stop = { id: 's', name: 'Stop', lat: 12.969, lng: 77.59, order: 1, scheduledTime: null };
const previous = fix(12.9677, 1_000_000);
const current = fix(12.968, 1_005_000);
test('GPS movement requires two accurate time-ordered samples', () => {
  assert.equal(measuredMotion(null, current), null);
  assert.equal(measuredMotion(fix(12.96799, 1_000_000), current), null);
  assert.equal(measuredMotion(fix(12.9677, 990_000), fix(12.968, 1_020_000)), null);
  assert.equal(measuredMotion(fix(12.9677, 1_000_000, 80), current), null);
  assert.equal(measuredMotion(fix(12.95, 1_000_000), current), null);
  const m = measuredMotion(previous, current);
  assert.ok(m.speedKmh > 20 && m.speedKmh < 30);
});
test('ETA uses the measured approach rate and suppresses receding estimates', () => {
  assert.ok(distanceMeters(current, stop) > 100);
  const [estimate] = estimateStops(previous, current, [stop]);
  assert.ok(estimate.etaSeconds >= 16 && estimate.etaSeconds <= 18);
  assert.equal(estimateStops(current, fix(12.9677, 1_010_000), [stop])[0].etaSeconds, null);
  assert.equal(estimateStops(null, current, [stop])[0].etaSeconds, null);
});
test('Malformed stored GPS samples do not produce ETA', () => {
  assert.equal(parseSample({ ...current, lat: 100 }), null);
  assert.equal(parseSample({ ...current, timestamp: 1.5 }), null);
  assert.equal(parseSample({ ...current, accuracy: -4 }), null);
  assert.deepEqual(parseSample(current), current);
});
const { orderedStopEstimates, nextReachedCount, formatStopArrival } = require('../../lib/live-eta.ts');
test('ordered route ETA covers all three stops, retains order even when a later stop lies behind the first',()=>{
 const stops=[stop,{...stop,id:'s2',lat:12.970},{...stop,id:'s3',lat:12.9695}];
 const result=orderedStopEstimates(previous,current,stops,0,current.timestamp);
 assert.equal(result.length,3);assert.ok(result[0].etaSeconds>0);
 assert.ok(result[0].etaSeconds<result[1].etaSeconds&&result[1].etaSeconds<result[2].etaSeconds);
 assert.ok(result.every(item=>item.source==='measured'&&item.arrivalAt===current.timestamp+item.etaSeconds*1000));
 const rough=orderedStopEstimates(null,current,stops,0,current.timestamp);
 assert.ok(rough.every(item=>item.source==='rough'&&item.etaSeconds>0));
 assert.match(formatStopArrival({active:true,estimates:rough},'s'),/^Rough ETA/);
 assert.equal(formatStopArrival({active:true,estimates:rough},'s',true),'GPS unavailable');
 assert.equal(formatStopArrival({active:false,estimates:rough},'s'),'Starts with trip');
});
test('GPS progress advances one ordered stop on accurate proximity, never on a distant/noisy fix',()=>{
 const stops=[stop,{...stop,id:'s2',lat:12.970},{...stop,id:'s3',lat:12.9695}];
 assert.equal(nextReachedCount(0,fix(12.969,1000,30),stops),0);
 assert.equal(nextReachedCount(0,fix(12.970,1000),stops),0);
 assert.equal(nextReachedCount(0,fix(12.969,1000),stops),1);
 assert.equal(nextReachedCount(1,fix(12.970,2000),stops),2);
 const estimates=orderedStopEstimates(previous,current,stops,1,current.timestamp);
 assert.equal(estimates[0].reached,true);assert.equal(estimates[0].etaSeconds,null);
 assert.ok(estimates[1].etaSeconds>0);
 assert.ok(orderedStopEstimates(null,fix(12.968,3000,80),stops,0,3000).every(x=>x.etaSeconds===null));
});

const {measuredHeading}=require('../../lib/live-eta.ts');
test('heading appears only from reliable actual movement, north or east as appropriate',()=>{
 assert.equal(measuredHeading(previous,current),0);
 assert.equal(measuredHeading(null,current),undefined);
 assert.equal(measuredHeading(fix(12.96799,1000000),current),undefined);
 assert.equal(measuredHeading({...previous,lat:12.968,lng:77.5897},current),90);
});
