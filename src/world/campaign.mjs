// Coordinates are world meters. Names, map labels and clues are authored together.
export const SECTORS=[
 ['01','回声中庭','ATRIUM',0,-11,0x63ddd7],
 ['02','折光泵站','PRISM PUMP',-27,-23,0xffa557],
 ['03','回流环廊','UNDERTOW',29,-25,0x72d6ff],
 ['04','升潮穹顶','TIDE VAULT',1,-55,0xdabbff],
 ['05','听潮回廊','LISTENING GALLERY',-61,-1,0xe7b184],
 ['06','沉镜花园','DROWNED GARDEN',-72,-25,0x8de0bc],
 ['07','虹吸井场','SIPHON FIELD',61,-11,0x91edff],
 ['08','高差栈庭','UPPER GALLERIES',69,-36,0xa9bbff],
 ['09','逆流压力廊','PRESSURE RING',-24,-73,0xf2ba89],
 ['10','池核总腔','THE LIVING CORE',0,-102,0xc4b7ff],
];
export const CAMPAIGN=[
 {id:'court',area:'01',forms:[[-8,3],[-6,4]] ,hint:'入口青拱左侧，排水导光线向西折弯；找陶壁外侧的青灯。',key:'青拱左侧',channel:'echo'},
 {id:'prism',area:'02',forms:[[-28,-22],[-29,-23]],hint:'暖色折光泵站的黄橙导光线越过池边，靠近旧铭牌的背面。',key:'暖灯背面',channel:'echo'},
 {id:'bell',area:'05',forms:[[-68,3],[-70,4]],hint:'三只悬钟里，最低的一只没有响。走到长廊外侧的低钟下。',key:'低钟落影',channel:'echo'},
 {id:'garden',area:'06',forms:[[-79,-21],[-80,-22]],hint:'下到镜水浅缘，绕开最大的断拱。从两块青绿叶板之间看向岸脚。',key:'镜水双叶',channel:'echo'},
 {id:'undertow',area:'03',forms:[[29,-24],[28,-23]],hint:'回流环廊外围，沿着青色水线走到最后那道倾斜玻璃屏。',key:'斜玻璃外侧',channel:'tide'},
 {id:'window',area:'07',forms:[[63,-15],[65,-15]],hint:'虹吸井标着三道刻线，先降低水位；再下到第二道刻线的陶匣旁。',key:'虹吸刻线Ⅱ',channel:'tide',requires:'siphon'},
 {id:'shore',area:'07',forms:[[79,3],[80,1]],hint:'靠东的水道尽头，虹吸口朝北。碎片在逆着水流的一端，不在底部。',key:'逆流出口',channel:'tide'},
 {id:'gallery',area:'08',forms:[[70,-37],[71,-40]],hint:'先沿靛灯上浅坡，在向西开窗的栈庭能看到中庭拱；检查窗后。',key:'高处西窗',channel:'tide'},
 {id:'vault',area:'04',forms:[[-12,-49],[-10,-51]],hint:'升潮穹顶中央主路不是藏点。走左弧到一对暗紫立柱后。',key:'双柱背面',channel:'pressure'},
 {id:'return',area:'09',forms:[[-34,-73],[-35,-75]],hint:'回压廊从穹顶分成两个方向。西支沿橙灯，到水轮下方的低层槽。',key:'西压力槽',channel:'pressure'},
 {id:'balance',area:'09',forms:[[30,-77],[28,-79]],hint:'另一条是东支。跨过蓝色分压台，往下看能瞥见发亮的碎片。',key:'东分压台',channel:'pressure'},
 {id:'shell',area:'10',forms:[[-18,-95],[-19,-96]],hint:'总腔入口不止一侧。池核的下沉护壁西边有个小窗，沿紫色立灯去找。',key:'池核之窗',channel:'pressure'},
];
export const CHANNELS=[
 {id:'echo',name:'回声',key:'回声耦合',info:'从听潮回廊接通信号，辨认实物旁的铭牌与声源。',x:-56,z:-7,color:0xffb375},
 {id:'tide',name:'水位',key:'虹吸标定',info:'降低虹吸水位，露出水线下的第二道刻线。',x:57,z:-9,color:0x75effa},
 {id:'pressure',name:'压力',key:'分压并联',info:'接通逆流压力廊西、东两处分压台，设备共享压力。',x:0,z:-79,color:0xc3a8ff},
];
export const INTERACT=[
 {id:'survey',label:'池核测绘台',x:2,z:-8,color:0xa5ecea,verb:'读取布局'},
 {id:'echo-link',label:'听潮耦合仪',x:-56,z:-7,color:0xffb375,verb:'接通回声'},
 {id:'siphon',label:'虹吸调压台',x:57,z:-9,color:0x75effa,verb:'降下水位'},
 {id:'press-west',label:'西分压台',x:-25,z:-78,color:0xf2bc80,verb:'接通压力'},
 {id:'press-east',label:'东分压台',x:23,z:-78,color:0x83b2ff,verb:'接通压力'},
 {id:'core',label:'池核总控',x:1,z:-90,color:0xc3a8ff,verb:'同步三路'},
];
export const ARENA={
 center:{x:0,z:-101},
 start:{x:0,z:-96},
 exit:{x:0,z:-113},
 pylons:[{x:-10,z:-101},{x:10,z:-101},{x:4.6,z:-110.3}],
};
export function chooseSites(seed){
 return CAMPAIGN.map((s,index)=>{
   let x=(seed^(index*0x9e3779b9))>>>0;x=Math.imul(x^(x>>>16),0x21f0aaad);x=Math.imul(x^(x>>>15),0x735a2d97);
   const [px,pz]=s.forms[(x^(x>>>15))&1];
   return {...s,index,x:px,z:pz};
 });
}
export function newCampaign(){return {flags:new Set(),found:new Set(),read:0,assist:0,lastHint:-10};}
export function progress(c){
 return {echo:c.flags.has('echo-link'),tide:c.flags.has('siphon'),
   pressure:c.flags.has('press-west')&&c.flags.has('press-east'),counts:Object.fromEntries(CHANNELS.map(x=>[x.id,CAMPAIGN.filter(s=>s.channel===x.id&&c.found.has(s.id)).length]))};
}
export function canBoot(c){
 const p=progress(c);return p.echo&&p.tide&&p.pressure&&c.found.size>=CAMPAIGN.length;
}
export function canTake(c,s){return !s.requires||c.flags.has(s.requires);}
export function distance2(p,q){return (p.x-q.x)**2+(p.z-q.z)**2;}
export function clue(c,sites,here){
 const pending=sites.filter(s=>!c.found.has(s.id)).sort((a,b)=>distance2(a,here)-distance2(b,here));
 return pending[0]??null;
}
