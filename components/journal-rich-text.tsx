'use client';
import { useEffect, useRef, useState } from 'react';
import { Bold, Italic, Underline, Type, List, IndentIncrease, IndentDecrease } from 'lucide-react';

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
  if(tag==='ul'||tag==='ol'||tag==='li')return '<'+tag+'>'+children+'</'+tag+'>';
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
// Keep a readable plain-text copy for cards, search, and downloads.
function textWithBullets(root:HTMLDivElement){
 if(!root.querySelector('ul,ol'))return root.innerText.replace(/\r/g,'');
 let result='';
 const boundary=()=>{if(result&&!result.endsWith('\n'))result+='\n';};
 const walk=(node:Node,depth=0)=>{
  if(node.nodeType===Node.TEXT_NODE){result+=node.textContent||'';return;}
  if(node.nodeType!==Node.ELEMENT_NODE)return;
  const el=node as HTMLElement,tag=el.tagName.toLowerCase();
  if(tag==='br'){result+='\n';return;}
  if(tag==='ul'||tag==='ol'){
   boundary();
   let index=0;
   for(const child of Array.from(el.children)){
    if(child.tagName==='LI'){
     index++;
     if(!child.textContent?.trim())continue;
     boundary();
     result+='  '.repeat(depth)+(tag==='ol'?index+'. ':'• ');
     Array.from(child.childNodes).forEach(item=>walk(item,depth+1));
     boundary();
    }else walk(child,depth+1);
   }
   return;
  }
  const block=tag==='div'||tag==='p';
  if(block&&!/(?:^|\n) *(?:•|\d+\.) $/.test(result))boundary();
  Array.from(el.childNodes).forEach(child=>walk(child,depth));
  if(block)boundary();
 };
 Array.from(root.childNodes).forEach(node=>walk(node));
 return result.replace(/\r/g,'').replace(/\n$/,'');
}

// Recognize a hyphen at the start of a paragraph or a line after <br>.
function bulletTrigger(root:HTMLDivElement,range:Range,afterSpace:boolean){
 if(!range.collapsed)return null;
 let node=range.startContainer,offset=range.startOffset;
 // Some mobile browsers keep the caret at an element boundary.
 if(node.nodeType===Node.ELEMENT_NODE&&offset>0){
  node=node.childNodes[offset-1];
  while(node?.lastChild)node=node.lastChild;
  offset=node?.textContent?.length||0;
 }
 if(!node||node.nodeType!==Node.TEXT_NODE)return null;
 const parent=node.parentElement;
 if(!parent||parent.closest('li'))return null;
 const before=(node.textContent||'').slice(0,offset);
 const trigger=afterSpace?before.match(/-[ \u00a0]$/):before.match(/-$/);
 if(!trigger)return null;
 const marker=range.cloneRange();
 marker.setEnd(node,offset);
 marker.setStart(node,offset-trigger[0].length);
 const block=parent.closest('div,p');
 const lineRoot=block&&root.contains(block)?block:root;
 const prefix=document.createRange();
 prefix.selectNodeContents(lineRoot);
 prefix.setEnd(marker.startContainer,marker.startOffset);
 // Previous paragraphs and hard line breaks end the current logical line.
 const lastLine=(node:Node):string=>{
  if(node.nodeType===Node.TEXT_NODE)return node.textContent||'';
  const tag=(node as Element).tagName;
  if(tag==='BR'||tag==='DIV'||tag==='P'||tag==='UL'||tag==='OL')return '\n';
  return Array.from(node.childNodes).map(lastLine).join('');
 };
 if(lastLine(prefix.cloneContents()).split('\n').at(-1)?.trim())return null;
 return marker;
}

export function JournalFormattedText({content,html}:{content:string;html?:string}){
 const [safe,setSafe]=useState('');
 useEffect(()=>setSafe(html?cleanHtml(html):''),[html]);
 return <div className="journal-reader-content">{safe?<div dangerouslySetInnerHTML={{__html:safe}}/>:content}</div>;
}
export function JournalRichEditor({id,content,html,onChange,label='Isi jurnal',placeholder='Aku merasa…',compact=false,maxLength=12000}:{id:string;content:string;html?:string;onChange:(content:string,html:string)=>void;label?:string;placeholder?:string;compact?:boolean;maxLength?:number}){
 const editor=useRef<HTMLDivElement>(null);
 const savedRange=useRef<Range|null>(null);
 const lastValid=useRef('');
 const autoFormatting=useRef(false);
 const [limitReached,setLimitReached]=useState(false);
 const [active,setActive]=useState({bold:false,italic:false,underline:false,bullet:false});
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
  const next={bold:document.queryCommandState('bold'),italic:document.queryCommandState('italic'),underline:document.queryCommandState('underline'),bullet:document.queryCommandState('insertUnorderedList')};
  setActive(previous=>previous.bold===next.bold&&previous.italic===next.italic&&previous.underline===next.underline&&previous.bullet===next.bullet?previous:next);
 };
 useEffect(()=>{document.addEventListener('selectionchange',updateActive);return()=>document.removeEventListener('selectionchange',updateActive);},[]);
 useEffect(()=>{
  savedRange.current=null;setLimitReached(false);
  if(editor.current){editor.current.innerHTML=html?cleanHtml(html):escapeText(content).replace(/\n/g,'<br>');lastValid.current=editor.current.innerHTML;}
 },[id]);
 const sync=()=>{
  const el=editor.current;if(!el)return;
  const plain=textWithBullets(el),formatted=cleanHtml(el.innerHTML);
  if(plain.length>maxLength||formatted.length>100000){
   el.innerHTML=lastValid.current;
   const range=document.createRange();range.selectNodeContents(el);range.collapse(false);
   const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(range);
   setLimitReached(true);return;
  }
  lastValid.current=el.innerHTML;setLimitReached(false);onChange(plain,formatted);
 };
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
  if((command==='indent'||command==='outdent')&&!document.queryCommandState('insertUnorderedList'))return;
  document.execCommand('styleWithCSS',false,['fontName','insertUnorderedList','indent','outdent'].includes(command)?'false':'true');
  const previous=root.innerHTML;
  document.execCommand(command,false,value);
  if(previous!==root.innerHTML)sync();
  updateActive();
 };
 const autoBullet=(afterSpace:boolean)=>{
  const root=editor.current,range=currentRange();
  if(!root||!range||autoFormatting.current||document.queryCommandState('insertUnorderedList'))return false;
  const marker=bulletTrigger(root,range,afterSpace);
  const selection=window.getSelection();
  if(!marker||!selection)return false;
  const original=marker.toString();
  autoFormatting.current=true;
  try{
   selection.removeAllRanges();selection.addRange(marker);
   if(!document.execCommand('delete',false)){
    selection.collapseToEnd();return false;
   }
   document.execCommand('styleWithCSS',false,'false');
   if(!document.execCommand('insertUnorderedList',false)){
    document.execCommand('insertText',false,original);
    return false;
   }
   return true;
  }finally{
   autoFormatting.current=false;
   sync();updateActive();
  }
 };
 return <div className={'journal-rich-wrap'+(compact?' journal-rich-compact':'')}>
  <span className="journal-rich-label" id={id+'-label'}>{label}</span>
  <div className="journal-editor-shell"><div className="journal-format-toolbar" role="toolbar" aria-label={"Format "+label}>
   <button type="button" onPointerDown={e=>{updateActive();e.preventDefault();}} onMouseDown={e=>e.preventDefault()} onClick={()=>apply('bold')} aria-label="Tebal" aria-pressed={active.bold} title="Tebal (Ctrl+B / ⌘B)"><Bold size={17}/></button>
   <button type="button" onPointerDown={e=>{updateActive();e.preventDefault();}} onMouseDown={e=>e.preventDefault()} onClick={()=>apply('italic')} aria-label="Miring" aria-pressed={active.italic} title="Miring (Ctrl+I / ⌘I)"><Italic size={17}/></button>
   <button type="button" onPointerDown={e=>{updateActive();e.preventDefault();}} onMouseDown={e=>e.preventDefault()} onClick={()=>apply('underline')} aria-label="Garis bawah" aria-pressed={active.underline} title="Garis bawah (Ctrl+U / ⌘U)"><Underline size={17}/></button>
   <button type="button" onPointerDown={e=>{updateActive();e.preventDefault();}} onMouseDown={e=>e.preventDefault()} onClick={()=>apply('fontName','skripsync-light')} aria-label="Tulisan ringan" title="Tulisan ringan"><Type size={17}/><small>Light</small></button>
   <span className="journal-format-divider" aria-hidden="true"/>
   <button type="button" onPointerDown={e=>{updateActive();e.preventDefault();}} onMouseDown={e=>e.preventDefault()} onClick={()=>apply('insertUnorderedList')} aria-label="Daftar poin" aria-keyshortcuts="Control+Shift+8 Meta+Shift+8 Control+Shift+L" aria-pressed={active.bullet} title="Daftar poin (ketik - lalu spasi, atau Ctrl+Shift+8)"><List size={18}/></button>
   <button type="button" onPointerDown={e=>{updateActive();e.preventDefault();}} onMouseDown={e=>e.preventDefault()} onClick={()=>apply('outdent')} disabled={!active.bullet} aria-label="Kurangi indentasi" title="Kurangi indentasi (Shift+Tab)"><IndentDecrease size={17}/></button>
   <button type="button" onPointerDown={e=>{updateActive();e.preventDefault();}} onMouseDown={e=>e.preventDefault()} onClick={()=>apply('indent')} disabled={!active.bullet} aria-label="Tambah indentasi" title="Tambah indentasi (Tab)"><IndentIncrease size={17}/></button>
  </div>
  <div ref={editor} className="journal-rich-editor" contentEditable role="textbox" aria-labelledby={id+'-label'} aria-multiline="true" suppressContentEditableWarning onInput={event=>{if(autoFormatting.current)return;const input=event.nativeEvent as InputEvent;if(input.inputType==='insertText'&&!input.isComposing&&(input.data===' '||input.data==='\u00a0'||input.data===null)&&autoBullet(true))return;sync();updateActive();}} onSelect={updateActive} onKeyDown={event=>{
    if(event.nativeEvent.isComposing)return;
    const modifier=event.ctrlKey||event.metaKey;
    if(event.key===' '&&!modifier&&!event.altKey&&autoBullet(false)){event.preventDefault();return;}
    if(modifier&&!event.altKey&&event.shiftKey&&(event.code==='Digit8'||event.key==='8'||event.key==='*'||event.key.toLowerCase()==='l')){
     event.preventDefault();apply('insertUnorderedList');return;
    }
    if(event.key==='Tab'&&!modifier&&!event.altKey&&document.queryCommandState('insertUnorderedList')){
     event.preventDefault();apply(event.shiftKey?'outdent':'indent');return;
    }
    if(modifier&&!event.altKey&&!event.shiftKey){
     const commands:Record<string,string>={b:'bold',i:'italic',u:'underline'};
     const command=commands[event.key.toLowerCase()];
     if(command){event.preventDefault();apply(command);}
    }
   }} onPaste={e=>{e.preventDefault();const text=e.clipboardData.getData('text/plain');document.execCommand('insertText',false,text);sync();updateActive();}} data-placeholder={placeholder}/></div>
  {limitReached&&<small className="journal-rich-limit" role="status">Batas tulisan tercapai ({maxLength.toLocaleString('id-ID')} karakter).</small>}
 </div>;
}
