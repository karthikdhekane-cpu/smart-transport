import {NextRequest,NextResponse} from 'next/server';
import {apiError,authorizeRequest} from '@/lib/api-auth';
import {createCampusWeatherLoader} from '@/lib/campus-weather';
export const dynamic='force-dynamic';
const state=globalThis as typeof globalThis & {campbusWeatherLoader?:ReturnType<typeof createCampusWeatherLoader>};
const load=state.campbusWeatherLoader??(state.campbusWeatherLoader=createCampusWeatherLoader());
export async function GET(request:NextRequest){
  const auth=await authorizeRequest(request,['admin']);if(!auth.ok)return auth.response;
  if(request.nextUrl.searchParams.size)return apiError(400,'Unexpected weather parameters');
  // Tests/demonstrations in the isolated Firebase emulator must never call the external provider.
  if(process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_MODE==='true')return apiError(503,'Weather unavailable in isolated demo mode');
  try{return NextResponse.json({weather:await load()},{headers:{'Cache-Control':'private, no-store'}});}
  catch{return apiError(503,'Campus weather currently unavailable');}
}
