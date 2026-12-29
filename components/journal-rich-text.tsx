'use client';
import { useEffect, useRef, useState } from 'react';
import { Bold, Italic, Underline, Type } from 'lucide-react';

function escapeText(value:string){return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function cleanHtml(html:string){
 if(typeof DOMParser==='undefined')return '';
 const doc=new DOMParser().parseFromString(html,'text/html');
 const clean=(node:Node):string=>{
  if(node.nodeType===Node.TEXT_NODE)return escapeText(node.textContent||'');
  if(node.nodeType!==Node.ELEMENT_NODE)return '';
  const el=node as HTMLElement,tag=el.tagName.toLowerCase();
  if(['script','style','iframe','object','svg','math'].includes(tag))return '';
  const children=Array.from(node.childNodes).map(clean).join('');
  if(tag==='br')return '<br>';
  if(tag==='b'||tag==='strong')return '<strong>'+children+'</strong>';
  if(tag==='i'||tag==='em')return '<em>'+children+'</em>';
  if(tag==='u')return '<u>'+children+'</u>';
  if((tag==='font'&&el.getAttribute('face')==='skripsync-light')||(tag==='span'&&el.getAttribute('data-journal-light')==='true'))return '<span data-journal-light="true">'+children+'</span>';
  if(tag==='div'||tag==='p')return '<div>'+children+'</div>';
  return children;
 };
 return Array.from(doc.body.childNodes).map(clean).join('');
}
export function JournalFormattedText({content,html}:{content:string;html?:string}){
 const [safe,setSafe]=useState('');
 useEffect(()=>setSafe(html?cleanHtml(html):''),[html]);
 return <div className="journal-reader-content">{safe?<div dangerouslySetInnerHTML={{__html:safe}}/>:content}</div>;
}
export function JournalRichEditor({id,content,html,onChange}:{id:string;content:string;html?:string;onChange:(content:string,html:string)=>void}){
 const editor=useRef<HTMLDivElement>(null);
 const [active,setActive]=useState({bold:false,italic:false,underline:false});
 const updateActive=()=>{const selection=window.getSelection();if(!editor.current||!selection?.anchorNode||!editor.current.contains(selection.anchorNode))return;setActive({bold:document.queryCommandState('bold'),italic:document.queryCommandState('italic'),underline:document.queryCommandState('underline')});};
 useEffect(()=>{document.addEventListener('selectionchange',updateActive);return()=>document.removeEventListener('selectionchange',updateActive);},[]);
 useEffect(()=>{if(editor.current)editor.current.innerHTML=html?cleanHtml(html):escapeText(content).replace(/\n/g,'<br>');},[id]);
 const sync=()=>{const el=editor.current;if(!el)return;onChange(el.innerText.replace(/\r/g,''),cleanHtml(el.innerHTML));};
 const apply=(command:string,value?:string)=>{editor.current?.focus();document.execCommand(command,false,value);sync();updateActive();};
 return <div className="journal-rich-wrap">
  <span className="journal-rich-label">Isi jurnal</span>
  <div className="journal-editor-shell"><div className="journal-format-toolbar" role="toolbar" aria-label="Format tulisan jurnal">
   <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>apply('bold')} aria-label="Tebal" aria-pressed={active.bold} title="Tebal (Ctrl+B / ⌘B)"><Bold size={17}/></button>
   <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>apply('italic')} aria-label="Miring" aria-pressed={active.italic} title="Miring (Ctrl+I / ⌘I)"><Italic size={17}/></button>
   <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>apply('underline')} aria-label="Garis bawah" aria-pressed={active.underline} title="Garis bawah (Ctrl+U / ⌘U)"><Underline size={17}/></button>
   <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>apply('fontName','skripsync-light')} aria-label="Tulisan ringan" title="Tulisan ringan"><Type size={17}/><small>Light</small></button>
  </div>
  <div ref={editor} className="journal-rich-editor" contentEditable role="textbox" aria-label="Isi jurnal" aria-multiline="true" suppressContentEditableWarning onInput={sync} onKeyDown={event=>{if((event.ctrlKey||event.metaKey)&&!event.altKey&&!event.shiftKey&&!event.nativeEvent.isComposing){const commands:Record<string,string>={b:'bold',i:'italic',u:'underline'};const command=commands[event.key.toLowerCase()];if(command){event.preventDefault();apply(command);}}}} onPaste={e=>{e.preventDefault();const text=e.clipboardData.getData('text/plain');document.execCommand('insertText',false,text);}} data-placeholder="Aku merasa…"/></div>
 </div>;
}
