import { notFound,redirect } from 'next/navigation';
import AdminOperationsPage, { type RecordSection } from '@/components/admin/AdminOperationsPage';
const sections = ['bus','parent'];
export default async function Page({params}:{params:Promise<{section:string}>}) {
 const {section}=await params;
 if(section==='student')redirect('/admin/students');
 if(section==='driver')redirect('/admin/drivers');
 if(!sections.includes(section))notFound();
 return <AdminOperationsPage mode="records" recordSection={section as RecordSection}/>;
}
