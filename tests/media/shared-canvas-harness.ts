import { createApp, h, nextTick, ref, shallowRef } from 'vue'
import { Texture } from 'pixi.js'
import type { CanvasConfig } from '@otakuroom/canvas-renderer'
import SharedCanvasReadOnly from '../../src/SharedCanvasReadOnly.vue'
import type { ReaderCanvas } from '../../src/reader-state'

const originalBitmap = window.createImageBitmap.bind(window)
const live = new Set<ImageBitmap>()
const originalClose = ImageBitmap.prototype.close
const originalDestroy = Texture.prototype.destroy
let destroyed = 0
window.createImageBitmap = ((...args: Parameters<typeof createImageBitmap>) => {
  return originalBitmap(...args).then(bitmap => { live.add(bitmap); return bitmap })
}) as typeof createImageBitmap
ImageBitmap.prototype.close = function () { live.delete(this); return originalClose.call(this) }
Texture.prototype.destroy = function (destroyBase) { destroyed++; return originalDestroy.call(this, destroyBase) }

async function solid(width: number,height: number,color: string) {
  const canvas=document.createElement('canvas')
  canvas.width=width; canvas.height=height
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle=color
  ctx.fillRect(0,0,width,height)
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Synthetic image encoding failed'))))
}
function transform(x:number,y:number) {
  return {position:{x,y},scale:{x:1,y:1},rotation:0}
}
async function fixture(background: string, overlay: string, mismatch = false): Promise<ReaderCanvas> {
  const textures = [
    {id:'background',width:64,height:64,source:await solid(64,64,background)},
    {id:'overlay',width:mismatch ? 17 : 16,height:16,source:await solid(16,16,overlay)},
  ]
  const config:CanvasConfig = {
    configType:'build', canvasSize:{width:64,height:64}, alignType:'center', enableGizmo:true,
    layers:[
      {id:0,type:'image',isBackground:true,texture:{id:'background',size:{width:64,height:64}},transform:transform(0,0),enableGizmo:true},
      {id:1,type:'image',texture:{id:'overlay',size:{width:16,height:16}},transform:transform(32,32),enableGizmo:true},
    ],
  }
  return {config,textures}
}
async function particleFixture(): Promise<ReaderCanvas> {
  const textures = [
    {id:'background',width:64,height:64,source:await solid(64,64,'#f01928')},
    {id:'particle',width:4,height:4,source:await solid(4,4,'#ffffff')},
  ]
  const config:CanvasConfig = {
    configType:'build',canvasSize:{width:64,height:64},alignType:'center',enableGizmo:false,
    layers:[
      {id:0,type:'image',isBackground:true,texture:{id:'background',size:{width:64,height:64}},transform:transform(0,0)},
      {
        id:1,type:'particle',transform:transform(12,12),enableGizmo:false,
        lifetime:{min:.4,max:.4},spawnChance:1,particlesPerWave:1,frequency:.05,maxParticles:3,
        spawnBehavior:{type:'point',start:{min:0,max:0}},
        textureBehavior:{type:'ordered',textures:[{id:'particle',size:{width:4,height:4}}]},
        moveBehavior:{type:'path',pathX:'sin(t)*0',pathY:'0',speedList:{list:[{time:0,value:5},{time:1,value:5}],isStepped:false},minMult:1},
        scaleBehavior:{type:'static',scale:{min:1,max:1}},alphaBehavior:{type:'static',alpha:1},
      },
    ],
  }
  return {config,textures}
}
const scenes = shallowRef<ReaderCanvas[]>([])
const width = ref(128)
const zoom = ref(1)
const errors = ref(0)
let lastError = ''
createApp({
  setup(){return () => h('div',{style:{display:'flex',gap:'8px'}},scenes.value.map((scene,index)=>
    h('div',{key:index,style:{width:width.value+'px'}},
      [h(SharedCanvasReadOnly,{scene,zoom:zoom.value,label:'Fixture '+index,onError:(reason:unknown)=>{errors.value++;lastError=String(reason)}})])))},
}).mount('#canvas-test')

declare global {
  interface Window {
    canvasHarness: {
      mount: (mode?: 'first'|'second'|'two'|'mismatch'|'particle') => Promise<void>
      size: (value:number,scale?:number)=>Promise<void>
      removeSecond:()=>Promise<void>
      clear:()=>Promise<void>
      stats:()=>{live:number;destroyed:number;errors:number;lastError:string}
    }
  }
}
window.canvasHarness={
  async mount(mode='first'){
    errors.value=0;lastError=''
    const first = mode==='particle' ? await particleFixture() : mode==='second' ? await fixture('#f0aa19','#16dbe0') : await fixture('#f01928','rgba(20,60,230,.5)',mode==='mismatch')
    scenes.value=mode==='two' ? [first,first] : [first]
    await nextTick()
  },
  async size(value,scale=1){width.value=value;zoom.value=scale;await nextTick()},
  async removeSecond(){scenes.value=scenes.value.slice(0,1);await nextTick()},
  async clear(){scenes.value=[];await nextTick()},
  stats:()=>({live:live.size,destroyed,errors:errors.value,lastError}),
}
