'use client';
import { useEffect, useState } from 'react';
import { ImagePlus, LoaderCircle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';

const BUCKET='journal-photos';
type Photo={path:string;name:string};
export function JournalPhoto({photo,editable=false,disabled=false,onBusyChange,onChange}:{photo?:Photo;editable?:boolean;disabled?:boolean;onBusyChange?:(busy:boolean)=>void;onChange?:(photo:Photo|null)=>Promise<boolean>}){
 const [url,setUrl]=useState(''),[error,setError]=useState(false),[busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;setUrl('');setError(false);if(photo?.path)createClient().storage.from(BUCKET).createSignedUrl(photo.path,3600).then(({data,error})=>{if(active){setUrl(data?.signedUrl||'');setError(!!error);}});return()=>{active=false;};},[photo?.path]);
 async function upload(file:File){
  if(!onChange||busy)return;
  const extensions:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
  if(!extensions[file.type]){toast.error('Pilih foto JPG, PNG, atau WebP.');return;}
  if(file.size>10*1024*1024||file.size===0){toast.error('Ukuran foto maksimal 10 MB.');return;}
  setBusy(true);onBusyChange?.(true);
  const client=createClient();let uploadedPath='';
  try{
   const {data,error}=await client.auth.getUser();if(error||!data.user)throw new Error('Sesi login berakhir. Silakan masuk kembali.');
   uploadedPath=`${data.user.id}/${crypto.randomUUID()}.${extensions[file.type]}`;
   const result=await client.storage.from(BUCKET).upload(uploadedPath,file,{contentType:file.type,upsert:false});
   if(result.error)throw new Error('Foto belum berhasil diunggah. Periksa koneksi atau konfigurasi penyimpanan.');
   const saved=await onChange({path:uploadedPath,name:file.name.slice(0,160)||'Foto jurnal'});
   if(!saved)throw new Error('Foto belum berhasil ditautkan ke jurnal.');
   if(photo?.path){const cleanup=await client.storage.from(BUCKET).remove([photo.path]);if(cleanup.error)toast.error('Foto baru tersimpan, tetapi foto lama belum berhasil dibersihkan.');}
   uploadedPath='';toast.success('Foto jurnal tersimpan.');
  }catch(e){if(uploadedPath)await client.storage.from(BUCKET).remove([uploadedPath]);toast.error(e instanceof Error?e.message:'Foto belum berhasil disimpan.');}
  finally{setBusy(false);onBusyChange?.(false);}
 }
 async function remove(){
  if(!photo||!onChange||busy)return;setBusy(true);onBusyChange?.(true);
  try{const saved=await onChange(null);if(!saved)throw new Error('Foto belum berhasil dilepas dari jurnal.');const {error}=await createClient().storage.from(BUCKET).remove([photo.path]);if(error)toast.error('Foto dilepas dari jurnal, tetapi file belum berhasil dibersihkan.');else toast.success('Foto jurnal dihapus.');}
  catch(e){toast.error(e instanceof Error?e.message:'Foto belum berhasil dihapus.');}finally{setBusy(false);onBusyChange?.(false);}
 }
 if(!photo&&!editable)return null;
 return <section className="journal-photo" aria-label="Dokumentasi foto">
  {photo&&<div className="journal-photo-frame">{url?<img src={url} alt={photo.name}/>:<p>{error?'Foto belum dapat dibuka.':'Menyiapkan foto…'}</p>}</div>}
  {editable&&<div className="journal-photo-controls"><label className="journal-photo-upload"><ImagePlus size={16}/>{busy?'Memproses…':photo?'Ganti foto':'Tambah foto'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||disabled} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void upload(file);}}/></label>{photo&&<button type="button" onClick={()=>void remove()} disabled={busy||disabled} aria-label="Hapus foto jurnal">{busy?<LoaderCircle size={16}/>:<Trash2 size={16}/>} Hapus</button>}<small>JPG, PNG, atau WebP · Maks. 10 MB</small></div>}
 </section>;
}
