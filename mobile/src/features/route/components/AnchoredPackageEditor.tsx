import { useEffect, useRef } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import type { Stop } from '../../../domain/models';
import { PackageEditor } from './PackageEditor';

type Measure = { measureInWindow(callback: (x: number, y: number, width: number, height: number) => void): void };
export function overflowBelow(editorTop: number, editorHeight: number, viewportTop: number, viewportHeight: number) {
  return Math.max(0, editorTop + editorHeight - (viewportTop + viewportHeight) + 8);
}
export function AnchoredPackageEditor({stop,value,onSave,onCancel,viewport,onOverflow}:{stop:Stop;value:number;onSave:(n:number)=>void;onCancel:()=>void;viewport:React.RefObject<View|null>;onOverflow:(amount:number)=>void}) {
 const ref=useRef<View>(null);const timer=useRef<ReturnType<typeof setTimeout>|null>(null);const disposed=useRef(false);
 useEffect(()=>()=>{disposed.current=true;if(timer.current)clearTimeout(timer.current);},[]);
 const measure=(_event:LayoutChangeEvent)=>{if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>{if(disposed.current)return;const panel=ref.current as Measure|null;const container=viewport.current as Measure|null;if(!panel||!container)return;panel.measureInWindow((_x,y,_w,height)=>{if(disposed.current)return;container.measureInWindow((_vx,vy,_vw,vheight)=>{if(disposed.current)return;const amount=overflowBelow(y,height,vy,vheight);if(amount)onOverflow(amount);});});},60);};
 return <View ref={ref} collapsable={false} onLayout={measure} onTouchStart={event=>event.stopPropagation()}><PackageEditor stop={stop} value={value} onSave={onSave} onCancel={onCancel}/></View>;
}
