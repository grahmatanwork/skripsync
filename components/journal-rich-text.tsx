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
  // Browsers can emit inline CSS instead of semantic tags, including explicit
  // normal weight when bold is toggled off inside an existing bold run.
  if(tag==='span'){
   const weight=el.style.fontWeight;
   const style=el.style.fontStyle;
   const decoration=el.style.textDecorationLine||el.style.textDecoration;
   const rules:string[]=[];
   if(weight==='bold'||weight==='bolder'||(/^\d+$/.test(weight)&&Number(weight)>=600))rules.push('font-weight:750');
   else if(weight==='normal'||weight==='400')rules.push('font-weight:400');
   else if(weight==='300'||weight==='lighter')rules.push('font-weight:300');
   if(style==='italic'||style==='normal')rules.push('font-style:'+style);
   if(decoration==='underline'||decoration==='none')rules.push('text-decoration:'+decoration);
   if(rules.length)return '<span style="'+rules.join(';')+'">'+children+'</span>';
  }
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
 const savedRange=useRef<Range|null>(null);
 const [active,setActive]=useState({bold:false,italic:false,underline:false});
 const currentRange=()=>{
  const root=editor.current,selection=window.getSelection();
  if(!root||!selection?.rangeCount)return null;
  const range=selection.getRangeAt(0);
  return root.contains(range.startContainer)&&root.contains(range.endContainer)?range:null;
 };
 const updateActive=()=>{
  const range=currentRange();
  if(!range)return;
  savedRange.current=range.cloneRange();
  const next={bold:document.queryCommandState('bold'),italic:document.queryCommandState('italic'),underline:document.queryCommandState('underline')};
  setActive(previous=>previous.bold===next.bold&&previous.italic===next.italic&&previous.underline===next.underline?previous:next);
 };
 useEffect(()=>{document.addEventListener('selectionchange',updateActive);return()=>document.removeEventListener('selectionchange',updateActive);},[]);
 useEffect(()=>{savedRange.current=null;if(editor.current)editor.current.innerHTML=html?cleanHtml(html):escapeText(content).replace(/\n/g,'<br>');},[id]);
 const sync=()=>{const el=editor.current;if(!el)return;onChange(el.innerText.replace(/\r/g,''),cleanHtml(el.innerHTML));};
 const apply=(command:string,value?:string)=>{
  const root=editor.current;
  if(!root)return;
  const range=(currentRange()||savedRange.current)?.cloneRange();
  if(document.activeElement!==root||!currentRange()){
   root.focus({preventScroll:true});
   const selection=window.getSelection();
   if(selection){
    const restored=range&&root.contains(range.startContainer)&&root.contains(range.endContainer)?range:document.createRange();
    if(restored!==range){restored.selectNodeContents(root);restored.collapse(false);}
    selection.removeAllRanges();
    selection.addRange(restored);
   }
  }
  // CSS formatting can override an existing light or bold run at the caret.
  // The sanitizer keeps only the supported formatting declarations.
  document.execCommand('styleWithCSS',false,command==='fontName'?'false':'true');
  const previous=root.innerHTML;
  document.execCommand(command,false,value);
  if(previous!==root.innerHTML)sync();
  updateActive();
 };
 return <div className="journal-rich-wrap">
  <span className="journal-rich-label">Isi jurnal</span>
  <div className="journal-editor-shell"><div className="journal-format-toolbar" role="toolbar" aria-label="Format tulisan jurnal">
   <button type="button" onPointerDown={e=>{updateActive();e.preventDefault();}} onMouseDown={e=>e.preventDefault()} onClick={()=>apply('bold')} aria-label="Tebal" aria-pressed={active.bold} title="Tebal (Ctrl+B / ⌘B)"><Bold size={17}/></button>
   <button type="button" onPointerDown={e=>{updateActive();e.preventDefault();}} onMouseDown={e=>e.preventDefault()} onClick={()=>apply('italic')} aria-label="Miring" aria-pressed={active.italic} title="Miring (Ctrl+I / ⌘I)"><Italic size={17}/></button>
   <button type="button" onPointerDown={e=>{updateActive();e.preventDefault();}} onMouseDown={e=>e.preventDefault()} onClick={()=>apply('underline')} aria-label="Garis bawah" aria-pressed={active.underline} title="Garis bawah (Ctrl+U / ⌘U)"><Underline size={17}/></button>
   <button type="button" onPointerDown={e=>{updateActive();e.preventDefault();}} onMouseDown={e=>e.preventDefault()} onClick={()=>apply('fontName','skripsync-light')} aria-label="Tulisan ringan" title="Tulisan ringan"><Type size={17}/><small>Light</small></button>
  </div>
  <div ref={editor} className="journal-rich-editor" contentEditable role="textbox" aria-label="Isi jurnal" aria-multiline="true" suppressContentEditableWarning onInput={()=>{sync();updateActive();}} onSelect={updateActive} onKeyDown={event=>{if((event.ctrlKey||event.metaKey)&&!event.altKey&&!event.shiftKey&&!event.nativeEvent.isComposing){const commands:Record<string,string>={b:'bold',i:'italic',u:'underline'};const command=commands[event.key.toLowerCase()];if(command){event.preventDefault();apply(command);}}}} onPaste={e=>{e.preventDefault();const text=e.clipboardData.getData('text/plain');document.execCommand('insertText',false,text);}} data-placeholder="Aku merasa…"/></div>
 </div>;
}
