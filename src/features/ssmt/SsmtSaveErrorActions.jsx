import React,{useState} from 'react';
import {APP_VERSION_STAMP,SUPPORT_EMAIL} from '../../shared/appConfig.js';

export default function SsmtSaveErrorActions({onDownload,kind='Save not confirmed'}){
 const [report,setReport]=useState(null),[error,setError]=useState('');
 function prepare(){
  setError('');
  try{
   const filename=onDownload?.();
   setReport({subject:'SSMT save assistance',body:`SSMT save assistance\nVersion: ${APP_VERSION_STAMP}\nTime: ${new Date().toISOString()}\nStatus: ${kind}\n\n${filename?`Draft download requested: ${filename}`:'Use Download private draft to preserve any open work.'}\nAttach the private JSON file to this email before sending. It contains menu data and retained history; send only to the authorized administrator.\n\nWhat I was doing:\n\nNo successful shared save is claimed by this report.`});
  }catch{setError('The draft download could not be prepared. Keep this tab open. Use the platform Report a bug button to contact your administrator.');}
 }
 return <section className="mt-2 rounded border border-amber-300 bg-amber-50 p-3 text-sm" aria-label="Save error assistance">
  <button type="button" className="rounded border bg-white px-3 py-2 font-bold" onClick={prepare}>{onDownload?'Download draft & prepare email':'Prepare error email'}</button>
  <p className="mt-1">Keep this tab open until your work is confirmed saved or preserved. Email does not send automatically.</p>
  {error&&<p role="alert">{error}</p>}
  {report&&<div className="mt-2 space-y-2"><p>Attach the downloaded JSON in your email app. Browser email links cannot attach files automatically.</p><a className="inline-block rounded border bg-white px-3 py-2 font-bold" href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(report.subject)}&body=${encodeURIComponent(report.body)}`}>Open prepared email to Tyler</a><details><summary>View report text</summary><pre className="whitespace-pre-wrap">{report.body}</pre></details></div>}
 </section>;
}
