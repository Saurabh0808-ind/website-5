import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// ==================== PALETTE — VISIBLE & DRAMATIC ====================
const C = {
  bg: 0x0a0f18,
  core: 0xffaa44,
  coreGlow: 0xffdd88,
  coreInner: 0xcc7722,
  hw: 0x5599cc,
  hwGlow: 0x77bbee,
  sc: 0x66cc88,
  scGlow: 0x88eeaa,
  app: 0xaa88dd,
  appGlow: 0xccaaee,
  grid: 0x1a2a3a,
  star: 0x6688aa
};

const ACTS = [
  {n:'BOOT',t:'INITIALIZING KERNEL',d:'The kernel is the first program loaded on startup. It initializes hardware, mounts filesystems, and prepares the system for operation.'},
  {n:'WHY',t:'THE MEDIATOR',d:'Applications never touch hardware directly. Every request flows through the kernel, which validates, schedules, and routes it safely.'},
  {n:'FUNCTIONS',t:'CORE FUNCTIONS',d:'The kernel manages five critical subsystems: Processes, Memory, Devices, Files, and Security — each essential to system stability.'},
  {n:'TYPES',t:'ARCHITECTURES',d:'Monolithic kernels fuse everything into one layer. Microkernels keep only the essentials in kernel space. Hybrids blend both approaches.'},
  {n:'HOW IT WORKS',t:'REQUEST LIFECYCLE',d:'A single system call travels from user application through the kernel to hardware and back — thousands of times per second.'},
  {n:'SYSTEM CALLS',t:'SYSCALL INTERFACE',d:'System calls are the gateway between user space and kernel space. They are the only legal way for applications to request privileged operations.'},
  {n:'CONCLUSION',t:'THE HEART OF THE OS',d:'Without the kernel, hardware and software could never efficiently meet. It is the silent orchestrator behind every computation.'}
];

// Quality detect
function detectQ(){
  const c=document.createElement('canvas');
  const gl=c.getContext('webgl2')||c.getContext('webgl');
  if(!gl)return'low';
  const d=gl.getExtension('WEBGL_debug_renderer_info');
  let r=d?gl.getParameter(d.UNMASKED_RENDERER_WEBGL)||'':'';
  if(/swiftshader|llvmpipe|software|microsoft basic/i.test(r))return'low';
  if(window.devicePixelRatio<1.5)return'medium';
  try{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,2048,2048,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.deleteTexture(t);return'high';}catch(e){return'medium';}
}
const Q=detectQ();
document.getElementById('pill-quality').textContent='QUALITY: '+Q.toUpperCase();

// State
const S={act:0,booted:false,ktype:'mono',hover:null,proc:0,mem:0,memMax:8192};

// Scene
const container=document.getElementById('canvas-container');
const scene=new THREE.Scene();
scene.background=new THREE.Color(C.bg);
scene.fog=new THREE.FogExp2(C.bg,0.012);

const camera=new THREE.PerspectiveCamera(55,window.innerWidth/window.innerHeight,0.1,1000);
camera.position.set(0,4,18);

const renderer=new THREE.WebGLRenderer({antialias:Q!=='low',powerPreference:'high-performance'});
renderer.setSize(window.innerWidth,window.innerHeight);
renderer.setPixelRatio(Q==='low'?1:Math.min(window.devicePixelRatio,2));
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.2;
renderer.outputColorSpace=THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const controls=new OrbitControls(camera,renderer.domElement);
controls.enableDamping=true;
controls.dampingFactor=0.04;
controls.autoRotate=true;
controls.autoRotateSpeed=0.4;
controls.enablePan=false;
controls.minDistance=4;
controls.maxDistance=35;
controls.target.set(0,0,0);

container.addEventListener('wheel',e=>e.preventDefault(),{passive:false});

// Post-processing
const composer=new EffectComposer(renderer);
composer.addPass(new RenderPass(scene,camera));
if(Q!=='low'){
  const bloom=new UnrealBloomPass(new THREE.Vector2(window.innerWidth,window.innerHeight),Q==='high'?1.2:0.7,0.5,0.85);
  composer.addPass(bloom);
}

// ==================== SHADERS ====================
const vShader=`
varying vec3 vN; varying vec3 vP; varying vec3 vW;
void main(){vN=normalize(normalMatrix*normal);vP=(modelViewMatrix*vec4(position,1.0)).xyz;vW=(modelMatrix*vec4(position,1.0)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
`;

const fShader=`
uniform float uT; uniform vec3 uC; uniform vec3 uG; uniform float uI;
varying vec3 vN; varying vec3 vP; varying vec3 vW;

vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}

float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-0.5;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*vec3(0.0,0.5,1.0)-vec3(1.0,0.0,0.0);
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}

float fbm(vec3 p){float v=0.0,a=0.5,f=1.0;for(int i=0;i<4;i++){v+=a*snoise(p*f);a*=0.5;f*=2.0;}return v;}

void main(){
  vec3 vd=normalize(-vP);
  float fr=pow(1.0-abs(dot(vd,vN)),4.0);
  float n1=fbm(vW*1.5+uT*0.3);
  float n2=fbm(vW*3.0-uT*0.2);
  float t=smoothstep(-0.5,0.5,n1*n2);
  vec3 bc=mix(uC*0.4,uC,t);
  vec3 gc=uG*fr*3.0;
  float pu=sin(uT*1.5)*0.08+0.92;
  float be=sin(uT*3.0)*0.03;
  vec3 fc=(bc+gc)*uI*(pu+be);
  float al=0.9+fr*0.1;
  gl_FragColor=vec4(fc,al);
}
`;

// ==================== OBJECTS ====================
const O={};
const IX=[];

// CORE — always visible, bright
function makeCore(){
  const g=new THREE.Group();
  // Inner
  const iM=new THREE.ShaderMaterial({vertexShader:vShader,fragmentShader:fShader,
    uniforms:{uT:{value:0},uC:{value:new THREE.Color(C.coreInner)},uG:{value:new THREE.Color(C.coreGlow)},uI:{value:1.5}},
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});
  g.add(new THREE.Mesh(new THREE.SphereGeometry(1.0,48,48),iM));
  // Outer
  const oM=new THREE.ShaderMaterial({vertexShader:vShader,fragmentShader:fShader,
    uniforms:{uT:{value:0},uC:{value:new THREE.Color(C.core)},uG:{value:new THREE.Color(C.coreGlow)},uI:{value:0.8}},
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.BackSide});
  g.add(new THREE.Mesh(new THREE.SphereGeometry(1.5,48,48),oM));
  // Corona
  const cM=new THREE.MeshBasicMaterial({color:C.core,transparent:true,opacity:0.08,blending:THREE.AdditiveBlending,depthWrite:false});
  const corona=new THREE.Mesh(new THREE.SphereGeometry(2.2,32,32),cM);
  g.add(corona);
  // Light
  const L=new THREE.PointLight(C.core,2,30);
  g.add(L);
  const L2=new THREE.PointLight(C.coreGlow,0.8,15);
  L2.position.set(2,2,2);
  g.add(L2);
  return{g,iM,oM,corona,L};
}
O.core=makeCore();
scene.add(O.core.g);

// HARDWARE
function makeHW(){
  const g=new THREE.Group(),mods=[];
  const defs=[
    {n:'CPU',d:'The Central Processing Unit executes instructions. The kernel schedules processes across CPU cores using round-robin, priority-based, or CFS algorithms. It manages context switches, interrupts, and CPU affinity.',
     b:(gr)=>{
       gr.add(new THREE.Mesh(new THREE.BoxGeometry(1.2,0.3,1.2),new THREE.MeshStandardMaterial({color:0x2a4a5a,roughness:0.3,metalness:0.9})));
       for(let i=0;i<5;i++){const f=new THREE.Mesh(new THREE.BoxGeometry(1.0,0.8,0.08),new THREE.MeshStandardMaterial({color:0x3a5a6a,roughness:0.3,metalness:0.8}));f.position.set(0,0.5,(i-2)*0.18);gr.add(f);}
       const pg=new THREE.CylinderGeometry(0.02,0.02,0.3,6),pm=new THREE.MeshStandardMaterial({color:0xd4b896,metalness:1,roughness:0.2});
       for(let x=0;x<4;x++)for(let z=0;z<4;z++){const p=new THREE.Mesh(pg,pm);p.position.set((x-1.5)*0.25,-0.3,(z-1.5)*0.25);gr.add(p);}
     }},
    {n:'RAM',d:'Random Access Memory provides fast volatile storage. The kernel implements virtual memory, paging tables, and segmentation for isolated address spaces. It handles page faults, swap space, and memory-mapped files.',
     b:(gr)=>{
       gr.add(new THREE.Mesh(new THREE.BoxGeometry(1.4,0.08,0.5),new THREE.MeshStandardMaterial({color:0x1a3a2a,roughness:0.6,metalness:0.1})));
       for(let i=0;i<4;i++){const c=new THREE.Mesh(new THREE.BoxGeometry(0.25,0.1,0.3),new THREE.MeshStandardMaterial({color:0x2a1a0a,roughness:0.4,metalness:0.3}));c.position.set((i-1.5)*0.3,0.08,0);gr.add(c);}
       const cn=new THREE.Mesh(new THREE.BoxGeometry(1.4,0.06,0.08),new THREE.MeshStandardMaterial({color:0xd4b896,metalness:1,roughness:0.2}));cn.position.z=0.22;gr.add(cn);
     }},
    {n:'DISK',d:'Persistent storage (HDD/SSD/NVMe). The kernel manages file systems (ext4, NTFS, APFS), block I/O scheduling, disk caching, wear leveling, and RAID. It abstracts physical blocks into logical file descriptors.',
     b:(gr)=>{
       gr.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,0.04,32),new THREE.MeshStandardMaterial({color:0x5a5a6a,roughness:0.1,metalness:0.95})));
       const sp=new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.08,0.15,16),new THREE.MeshStandardMaterial({color:0x8a8a9a,metalness:0.9,roughness:0.2}));sp.position.y=0.08;gr.add(sp);
       const ar=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.03,0.03),new THREE.MeshStandardMaterial({color:0x7a7a8a,metalness:0.8,roughness:0.3}));ar.position.set(0.3,0.06,0);gr.add(ar);
     }},
    {n:'GPU',d:'Graphics Processing Unit. The kernel manages GPU memory allocation, command buffers, DMA transfers, and VSync. Modern kernels support GPU virtualization and compute shader dispatch.',
     b:(gr)=>{
       gr.add(new THREE.Mesh(new THREE.BoxGeometry(1.0,0.5,0.15),new THREE.MeshStandardMaterial({color:0x2a2a3a,roughness:0.4,metalness:0.7})));
       const fn=new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.2,0.05,16),new THREE.MeshStandardMaterial({color:0x1a1a2a,roughness:0.5,metalness:0.5}));fn.rotation.x=Math.PI/2;fn.position.z=0.1;gr.add(fn);
       for(let i=0;i<3;i++){const p=new THREE.Mesh(new THREE.BoxGeometry(0.15,0.1,0.05),new THREE.MeshStandardMaterial({color:0x3a3a4a}));p.position.set(-0.3+i*0.2,-0.15,0.1);gr.add(p);}
     }},
    {n:'NETWORK',d:'Network Interface Cards and protocol stacks. The kernel handles TCP/IP routing, socket APIs, NAT, firewall rules, network buffers, and offloading (TSO/GRO). It implements the full network stack.',
     b:(gr)=>{
       gr.add(new THREE.Mesh(new THREE.BoxGeometry(0.8,0.4,0.6),new THREE.MeshStandardMaterial({color:0x2a3a4a,roughness:0.5,metalness:0.6})));
       for(let i=0;i<4;i++){const l=new THREE.Mesh(new THREE.SphereGeometry(0.03,8,8),new THREE.MeshBasicMaterial({color:0x5a8a6a}));l.position.set(-0.25+i*0.15,0.22,0.2);gr.add(l);}
       for(let i=0;i<2;i++){const a=new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.02,0.6,8),new THREE.MeshStandardMaterial({color:0x1a1a2a,metalness:0.8}));a.position.set((i-0.5)*0.4,0.5,-0.2);gr.add(a);}
     }},
    {n:'USB/IO',d:'Universal Serial Bus and peripherals. The kernel manages device enumeration, driver loading, hot-plug events, USB descriptors, and data transfer protocols. It abstracts hardware behind uniform device files in /dev.',
     b:(gr)=>{
       gr.add(new THREE.Mesh(new THREE.BoxGeometry(0.7,0.2,0.5),new THREE.MeshStandardMaterial({color:0x3a3a3a,roughness:0.5,metalness:0.5})));
       for(let i=0;i<4;i++){const p=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.08,0.08),new THREE.MeshStandardMaterial({color:0x1a1a1a}));p.position.set(-0.2+i*0.12,0,0.26);gr.add(p);}
       const cb=new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,0.8,8),new THREE.MeshStandardMaterial({color:0x1a1a1a}));cb.rotation.z=Math.PI/2;cb.position.x=-0.6;gr.add(cb);
     }}
  ];
  const R=9;
  defs.forEach((df,i)=>{
    const ang=(i/defs.length)*Math.PI*2;
    const mg=new THREE.Group();
    df.b(mg);
    mg.position.set(Math.cos(ang)*R,0,Math.sin(ang)*R);
    mg.rotation.y=-ang+Math.PI/2;
    const wrap=new THREE.Group();
    wrap.add(mg);
    wrap.userData={type:'hw',name:df.n,desc:df.d};
    const hit=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),new THREE.MeshBasicMaterial({visible:false}));
    hit.userData={type:'hw',name:df.n,desc:df.d,parent:wrap};
    wrap.add(hit);
    const rg=new THREE.TorusGeometry(1.0,0.015,8,32);
    const rm=new THREE.MeshBasicMaterial({color:C.hw,transparent:true,opacity:0.2,blending:THREE.AdditiveBlending});
    const ring=new THREE.Mesh(rg,rm);ring.rotation.x=Math.PI/2;ring.position.y=-0.8;wrap.add(ring);
    g.add(wrap);mods.push(wrap);IX.push(hit);
  });
  const c1=new THREE.Mesh(new THREE.TorusGeometry(R,0.015,8,100),new THREE.MeshBasicMaterial({color:C.hw,transparent:true,opacity:0.15,blending:THREE.AdditiveBlending}));
  c1.rotation.x=Math.PI/2;g.add(c1);
  const c2=new THREE.Mesh(new THREE.TorusGeometry(R,0.008,8,100),new THREE.MeshBasicMaterial({color:C.hwGlow,transparent:true,opacity:0.1}));
  c2.rotation.x=Math.PI/2;c2.position.y=0.3;g.add(c2);
  return{g,mods,c1,c2};
}
O.hw=makeHW();
scene.add(O.hw.g);

// SYSCALLS
function makeSC(){
  const g=new THREE.Group();
  const r1=new THREE.Mesh(new THREE.TorusGeometry(5.5,0.025,8,120),new THREE.MeshBasicMaterial({color:C.sc,transparent:true,opacity:0.3,blending:THREE.AdditiveBlending}));
  r1.rotation.x=Math.PI/2;g.add(r1);
  const r2=new THREE.Mesh(new THREE.TorusGeometry(5.5,0.01,8,120),new THREE.MeshBasicMaterial({color:C.scGlow,transparent:true,opacity:0.15}));
  r2.rotation.x=Math.PI/2;r2.position.y=0.2;g.add(r2);
  const pulses=[];
  const cnt=Q==='low'?10:18;
  for(let i=0;i<cnt;i++){
    const p=new THREE.Mesh(new THREE.SphereGeometry(0.07,8,8),new THREE.MeshBasicMaterial({color:C.scGlow}));
    p.userData={ang:(i/cnt)*Math.PI*2,spd:0.3+Math.random()*0.4,rad:5.5};
    g.add(p);pulses.push(p);
  }
  const click=new THREE.Mesh(new THREE.TorusGeometry(5.5,0.7,8,64),new THREE.MeshBasicMaterial({visible:false}));
  click.rotation.x=Math.PI/2;click.userData={type:'sc',name:'System Call Interface'};g.add(click);IX.push(click);
  return{g,r1,r2,pulses,click};
}
O.sc=makeSC();
scene.add(O.sc.g);

// APPS
function makeApps(){
  const g=new THREE.Group(),apps=[];
  const cnt=Q==='low'?8:12;
  for(let i=0;i<cnt;i++){
    const ag=new THREE.Group();
    const m=new THREE.MeshPhysicalMaterial({color:C.app,roughness:0.2,metalness:0.4,clearcoat:0.3,clearcoatRoughness:0.2,transparent:true,opacity:0.85});
    const mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(0.32,1),m);ag.add(mesh);
    const rm=new THREE.MeshBasicMaterial({color:C.appGlow,transparent:true,opacity:0.25,blending:THREE.AdditiveBlending});
    const ring=new THREE.Mesh(new THREE.TorusGeometry(0.48,0.008,8,24),rm);ring.rotation.x=Math.PI/2;ag.add(ring);
    const ang=(i/cnt)*Math.PI*2,rad=3.3;
    ag.position.set(Math.cos(ang)*rad,0,Math.sin(ang)*rad);
    ag.userData={type:'app',name:'Process '+String(i+1).padStart(2,'0'),ang,rad,yb:Math.sin(i*1.3)*0.4,spd:0.15+Math.random()*0.25,mesh,ring};
    g.add(ag);apps.push(ag);IX.push(mesh);
  }
  return{g,apps};
}
O.app=makeApps();
scene.add(O.app.g);

// LOBES
function makeLobes(){
  const g=new THREE.Group(),lobes=[];
  const data=[
    {n:'Process',c:0xc07050,d:'Process Management: The kernel creates, schedules, and terminates processes. It allocates CPU time via round-robin, priority-based, or CFS scheduling. It handles IPC through pipes, shared memory, and message queues. Manages states: running, ready, waiting, zombie.'},
    {n:'Memory',c:0x50a070,d:'Memory Management: Tracks every byte of physical RAM. Allocates/deallocates via malloc/brk/mmap. Implements virtual memory with multi-level page tables. Handles page faults, swap space, and prevents leaks, overflows, and use-after-free.'},
    {n:'Device',c:0x5070a0,d:'Device Management: The sole interface between hardware and software. Loads drivers dynamically, handles block/character I/O, manages DMA transfers and buffers. Abstracts hardware differences behind /dev device files.'},
    {n:'File',c:0xa08050,d:'File System Management: Organizes data into hierarchical files and directories. Manages rwx permissions for owner/group/others. Handles file descriptors, page cache, journaling (ext4), copy-on-write (Btrfs/ZFS), and multiple filesystems.'},
    {n:'Security',c:0x9050a0,d:'Security & Access Control: Enforces authentication, authorization, and auditing. Manages ACLs, SELinux/AppArmor MAC, filesystem encryption, process isolation via namespaces/cgroups, and prevents privilege escalation.'}
  ];
  data.forEach((d,i)=>{
    const lg=new THREE.Group();
    const mat=new THREE.MeshPhysicalMaterial({color:d.c,roughness:0.3,metalness:0.5,emissive:d.c,emissiveIntensity:0.2,clearcoat:0.2});
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(0.55,24,24),mat);lg.add(mesh);
    const gm=new THREE.MeshBasicMaterial({color:d.c,transparent:true,opacity:0.08,blending:THREE.AdditiveBlending,depthWrite:false});
    const glow=new THREE.Mesh(new THREE.SphereGeometry(0.75,16,16),gm);lg.add(glow);
    const om=new THREE.MeshBasicMaterial({color:d.c,transparent:true,opacity:0.2,blending:THREE.AdditiveBlending});
    const orb=new THREE.Mesh(new THREE.TorusGeometry(0.95,0.012,8,32),om);orb.rotation.x=Math.PI/2;lg.add(orb);
    const ang=(i/5)*Math.PI*2;
    lg.position.set(Math.cos(ang)*2.8,0,Math.sin(ang)*2.8);
    lg.userData={type:'lobe',name:d.n,desc:d.d,c:d.c,ang,mesh,glow,orb};
    lg.visible=false;
    g.add(lg);lobes.push(lg);IX.push(mesh);
  });
  return{g,lobes};
}
O.lobe=makeLobes();
scene.add(O.lobe.g);

// MICROKERNEL NODES
function makeMK(){
  const g=new THREE.Group(),nodes=[];
  const names=['Scheduler','IPC Handler','Mem Server','Driver Mgr','FS Server','Net Stack'];
  names.forEach((n,i)=>{
    const ng=new THREE.Group();
    const mat=new THREE.MeshPhysicalMaterial({color:C.sc,roughness:0.2,metalness:0.7,emissive:C.sc,emissiveIntensity:0.25,clearcoat:0.3});
    const mesh=new THREE.Mesh(new THREE.OctahedronGeometry(0.28,1),mat);ng.add(mesh);
    const lg=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0,0),new THREE.Vector3(0,0,0)]);
    const lm=new THREE.LineBasicMaterial({color:C.sc,transparent:true,opacity:0.12});
    const line=new THREE.Line(lg,lm);ng.add(line);
    const ang=(i/names.length)*Math.PI*2;
    ng.position.set(Math.cos(ang)*7,0,Math.sin(ang)*7);
    ng.userData={type:'mk',name:n,ang,rad:7,mesh,line};
    ng.visible=false;
    g.add(ng);nodes.push(ng);
  });
  return{g,nodes};
}
O.mk=makeMK();
scene.add(O.mk.g);

// TRACE
function makeTrace(){
  const curve=new THREE.CatmullRomCurve3([
    new THREE.Vector3(3.3,0.3,0),new THREE.Vector3(2.0,0.1,0.5),
    new THREE.Vector3(0.5,0,0),new THREE.Vector3(0,0,0),
    new THREE.Vector3(-0.5,0,0),new THREE.Vector3(-2.0,0.1,-0.5),
    new THREE.Vector3(-3.5,0,0),new THREE.Vector3(-5.5,0,0),
    new THREE.Vector3(-7.5,0,0),new THREE.Vector3(-9,0,0)
  ]);
  const mat=new THREE.MeshBasicMaterial({color:C.coreGlow,transparent:true,opacity:0});
  const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,80,0.018,8,false),mat);
  mesh.visible=false;
  const dot=new THREE.Mesh(new THREE.SphereGeometry(0.1,12,12),new THREE.MeshBasicMaterial({color:C.coreGlow}));
  dot.visible=false;
  const glow=new THREE.Mesh(new THREE.SphereGeometry(0.25,12,12),new THREE.MeshBasicMaterial({color:C.coreGlow,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
  dot.add(glow);
  return{mesh,mat,curve,dot,glow};
}
O.trace=makeTrace();
scene.add(O.trace.mesh);
scene.add(O.trace.dot);

// WAVEFORM
function makeWave(){
  const mat=new THREE.MeshBasicMaterial({color:C.app,transparent:true,opacity:0,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
  const mesh=new THREE.Mesh(new THREE.RingGeometry(1.5,1.7,64),mat);
  mesh.rotation.x=Math.PI/2;mesh.visible=false;
  return{mesh,mat};
}
O.wave=makeWave();
scene.add(O.wave.mesh);

// STARS
function makeStars(){
  const cnt=Q==='high'?4000:Q==='medium'?2000:800;
  const geo=new THREE.BufferGeometry();
  const pos=new Float32Array(cnt*3);
  for(let i=0;i<cnt*3;i++)pos[i]=(Math.random()-0.5)*400;
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const mat=new THREE.PointsMaterial({color:C.star,size:0.1,transparent:true,opacity:0.6,sizeAttenuation:true});
  return new THREE.Points(geo,mat);
}
const stars=makeStars();
scene.add(stars);

// GRID
const grid=new THREE.Mesh(
  new THREE.PlaneGeometry(80,80,40,40),
  new THREE.MeshBasicMaterial({color:C.grid,wireframe:true,transparent:true,opacity:0.06})
);
grid.rotation.x=-Math.PI/2;grid.position.y=-7;
scene.add(grid);

// LIGHTS
scene.add(new THREE.AmbientLight(0x0a1a2a,0.5));
const dl=new THREE.DirectionalLight(0x1a2a3a,0.7);dl.position.set(5,10,5);scene.add(dl);
const rl=new THREE.DirectionalLight(0x2a1a0a,0.3);rl.position.set(-5,3,-5);scene.add(rl);

// ==================== RAYCASTER ====================
const ray=new THREE.Raycaster();
const mouse=new THREE.Vector2(-10,-10);
window.addEventListener('mousemove',e=>{
  mouse.x=(e.clientX/window.innerWidth)*2-1;
  mouse.y=-(e.clientY/window.innerHeight)*2+1;
});
window.addEventListener('click',e=>{
  if(S.hover){
    const d=S.hover.userData;
    if(d.type==='hw'||d.type==='lobe')openD(d.name,d.desc);
    else if(d.type==='sc')toggleSC();
  }
});

// ==================== UI ====================
function openD(t,c){
  document.getElementById('d-title').textContent=t;
  document.getElementById('d-content').innerHTML='<p>'+c+'</p>';
  document.getElementById('detail-panel').classList.add('open');
}
function closeD(){document.getElementById('detail-panel').classList.remove('open');}
document.getElementById('detail-close').addEventListener('click',closeD);
function toggleSC(){document.getElementById('syscall-panel').classList.toggle('show');}

function updTele(){
  document.getElementById('t-proc').textContent=S.proc;
  document.getElementById('b-proc').style.width=Math.min((S.proc/64)*100,100)+'%';
  document.getElementById('t-mem').textContent=S.mem+' / '+S.memMax+' MB';
  document.getElementById('b-mem').style.width=Math.min((S.mem/S.memMax)*100,100)+'%';
  document.getElementById('t-type').textContent=S.ktype.toUpperCase();
  document.getElementById('t-act').textContent=ACTS[S.act].n;
}

function showTitle(idx){
  const el=document.getElementById('act-center');
  document.getElementById('a-title').textContent=ACTS[idx].t;
  document.getElementById('a-desc').textContent=ACTS[idx].d;
  el.classList.add('show');
  setTimeout(()=>el.classList.remove('show'),6000);
}
function hideTitle(){document.getElementById('act-center').classList.remove('show');}

// ==================== ACTS ====================
const A={
  0:{
    enter(){
      document.getElementById('boot-term').style.display='block';
      hideTitle();
      camera.position.set(0,6,22);
      O.core.iM.uniforms.uI.value=0.3;
      O.core.oM.uniforms.uI.value=0.15;
      O.core.g.scale.set(0.3,0.3,0.3);
      O.core.L.intensity=0.5;
      O.core.corona.material.opacity=0.02;
      O.hw.g.visible=false;O.sc.g.visible=false;O.app.g.visible=false;O.lobe.g.visible=false;O.mk.g.visible=false;
      S.proc=0;S.mem=0;updTele();
      runBoot();
    },
    update(t){
      O.core.g.rotation.y+=0.002;
      stars.rotation.y+=0.0001;
      // Gradually brighten core during boot
      if(!S.booted){
        O.core.iM.uniforms.uI.value=Math.min(O.core.iM.uniforms.uI.value+0.003,1.0);
        O.core.oM.uniforms.uI.value=Math.min(O.core.oM.uniforms.uI.value+0.002,0.5);
        const s=Math.min(O.core.g.scale.x+0.005,1.0);
        O.core.g.scale.set(s,s,s);
      }
    },
    exit(){document.getElementById('boot-term').style.display='none';}
  },
  1:{
    enter(){
      showTitle(1);
      O.hw.g.visible=true;O.sc.g.visible=true;O.app.g.visible=true;O.lobe.g.visible=false;O.mk.g.visible=false;
      camera.position.set(0,3,14);
      O.core.iM.uniforms.uI.value=1.5;
      O.core.oM.uniforms.uI.value=0.8;
      O.core.g.scale.set(1,1,1);
      O.core.L.intensity=2;
      O.core.corona.material.opacity=0.08;
      S.proc=12;S.mem=1024;updTele();
    },
    update(t){
      O.core.g.rotation.y+=0.003;
      O.hw.g.rotation.y+=0.001;
      O.sc.g.rotation.y-=0.002;
      O.app.g.rotation.y+=0.004;
      O.app.apps.forEach((a,i)=>{
        const d=a.userData;
        a.position.y=d.yb+Math.sin(t*d.spd+i)*0.3;
        d.mesh.rotation.x+=0.01;d.mesh.rotation.z+=0.008;d.ring.rotation.z+=0.025;
      });
      O.sc.pulses.forEach(p=>{
        p.userData.ang+=p.userData.spd*0.01;
        p.position.x=Math.cos(p.userData.ang)*p.userData.rad;
        p.position.z=Math.sin(p.userData.ang)*p.userData.rad;
      });
      let near=Infinity;
      O.sc.pulses.forEach(p=>{const d=p.position.distanceTo(O.core.g.position);if(d<near)near=d;});
      const tgt=near<3.0?2.0:1.2;
      O.core.iM.uniforms.uI.value=THREE.MathUtils.lerp(O.core.iM.uniforms.uI.value,tgt,0.06);
    },
    exit(){hideTitle();}
  },
  2:{
    enter(){
      showTitle(2);
      O.lobe.g.visible=true;O.lobe.lobes.forEach(l=>l.visible=true);
      O.hw.g.visible=true;O.sc.g.visible=true;O.app.g.visible=false;O.mk.g.visible=false;
      camera.position.set(0,2,9);
      S.proc=24;S.mem=2048;updTele();
    },
    update(t){
      O.core.g.rotation.y+=0.002;
      O.lobe.lobes.forEach((l,i)=>{
        const d=l.userData;
        const ang=d.ang+t*0.3;
        l.position.x=Math.cos(ang)*2.8;
        l.position.z=Math.sin(ang)*2.8;
        l.position.y=Math.sin(t*0.5+i*1.2)*0.25;
        d.mesh.rotation.y+=0.02;d.orb.rotation.z+=0.035;
        if(d.n==='Process')d.mesh.scale.setScalar(1+Math.sin(t*2+i)*0.12);
        else if(d.n==='Memory')d.mesh.scale.y=1+Math.sin(t*1.5)*0.18;
        else if(d.n==='Device'){const pu=Math.sin(t*4)>0.85?1.25:1.0;d.mesh.scale.setScalar(pu);}
        else if(d.n==='File')d.mesh.rotation.y+=0.03;
        else if(d.n==='Security'){d.mesh.scale.setScalar(1+Math.sin(t*1.2)*0.1);d.glow.material.opacity=0.06+Math.sin(t*2)*0.03;}
      });
      O.hw.g.rotation.y+=0.0005;O.sc.g.rotation.y-=0.001;
    },
    exit(){hideTitle();O.lobe.lobes.forEach(l=>l.visible=false);}
  },
  3:{
    enter(){
      showTitle(3);
      document.getElementById('type-panel').style.display='block';
      O.hw.g.visible=true;O.sc.g.visible=true;O.app.g.visible=true;O.lobe.g.visible=false;
      camera.position.set(0,5,16);
      S.proc=18;S.mem=1536;updTele();
      updType(S.ktype);
    },
    update(t){
      O.core.g.rotation.y+=0.002;
      O.hw.g.rotation.y+=0.001;O.sc.g.rotation.y-=0.0015;O.app.g.rotation.y+=0.003;
      O.app.apps.forEach((a,i)=>{const d=a.userData;a.position.y=d.yb+Math.sin(t*d.spd+i)*0.2;});
      O.sc.pulses.forEach(p=>{p.userData.ang+=p.userData.spd*0.01;p.position.x=Math.cos(p.userData.ang)*p.userData.rad;p.position.z=Math.sin(p.userData.ang)*p.userData.rad;});
      if(S.ktype==='micro'){
        O.mk.nodes.forEach((n,i)=>{
          const d=n.userData;
          const ang=d.ang+t*0.2;
          n.position.x=Math.cos(ang)*d.rad;
          n.position.z=Math.sin(ang)*d.rad;
          d.mesh.rotation.y+=0.025;
          const pts=new Float32Array([0,0,0,-n.position.x,-n.position.y,-n.position.z]);
          d.line.geometry.setAttribute('position',new THREE.BufferAttribute(pts,3));
          d.line.geometry.attributes.position.needsUpdate=true;
        });
      }
    },
    exit(){hideTitle();document.getElementById('type-panel').style.display='none';O.mk.g.visible=false;}
  },
  4:{
    enter(){
      showTitle(4);
      document.getElementById('how-cap').classList.add('show');
      O.hw.g.visible=true;O.sc.g.visible=true;O.app.g.visible=true;O.lobe.g.visible=false;O.mk.g.visible=false;
      O.trace.mesh.visible=true;O.trace.dot.visible=true;
      camera.position.set(1,2,11);
      S.proc=8;S.mem=512;updTele();
    },
    update(t){
      O.core.g.rotation.y+=0.002;
      const prog=(t*0.15)%1;
      const pt=O.trace.curve.getPointAt(prog);
      O.trace.dot.position.copy(pt);
      O.trace.mat.opacity=Math.min(O.trace.mat.opacity+0.01,0.6);
      O.trace.glow.material.opacity=Math.min(O.trace.glow.material.opacity+0.01,0.35);
      const caps=[
        {t:0.0,tx:'User opens Music App'},
        {t:0.12,tx:'App requests CPU & memory via syscall'},
        {t:0.30,tx:'Kernel validates permissions & schedules'},
        {t:0.48,tx:'Kernel allocates memory pages & CPU quantum'},
        {t:0.68,tx:'Hardware executes audio decoding'},
        {t:0.88,tx:'Audio streams to sound device — Music plays'}
      ];
      let cur='';
      for(const c of caps)if(prog>=c.t)cur=c.tx;
      document.getElementById('how-cap').textContent=cur;
      if(prog>0.35&&prog<0.60){
        O.core.iM.uniforms.uI.value=2.0+Math.sin(t*8)*0.4;
        O.core.oM.uniforms.uI.value=1.2+Math.sin(t*8)*0.25;
      }else{
        O.core.iM.uniforms.uI.value=THREE.MathUtils.lerp(O.core.iM.uniforms.uI.value,1.2,0.1);
        O.core.oM.uniforms.uI.value=THREE.MathUtils.lerp(O.core.oM.uniforms.uI.value,0.7,0.1);
      }
      if(prog>0.85){
        O.wave.mesh.visible=true;
        O.wave.mat.opacity=Math.min(O.wave.mat.opacity+0.02,0.5);
        O.wave.mesh.scale.setScalar(1+(prog-0.85)*7);
        O.wave.mesh.rotation.z+=0.025;
      }else{
        O.wave.mat.opacity=Math.max(O.wave.mat.opacity-0.025,0);
        if(O.wave.mat.opacity<=0.01){O.wave.mesh.visible=false;O.wave.mesh.scale.setScalar(1);}
      }
      if(prog>0.70)O.hw.mods.forEach((m,i)=>{const st=i*0.04;if(prog>0.70+st){const s=1+Math.sin(t*5+i)*0.08;m.scale.setScalar(s);}});
    },
    exit(){
      hideTitle();
      document.getElementById('how-cap').classList.remove('show');
      O.trace.mat.opacity=0;O.trace.glow.material.opacity=0;O.wave.mat.opacity=0;
      O.hw.mods.forEach(m=>m.scale.setScalar(1));
    }
  },
  5:{
    enter(){
      showTitle(5);
      O.hw.g.visible=true;O.sc.g.visible=true;O.app.g.visible=true;O.lobe.g.visible=false;O.mk.g.visible=false;
      camera.position.set(0,1.5,7);
      S.proc=32;S.mem=2560;updTele();
    },
    update(t){
      O.core.g.rotation.y+=0.002;
      O.sc.g.rotation.y-=0.003;
      const act=document.querySelector('.syscall-row.on');
      const ct=act?act.dataset.c:null;
      const cc={fork:0xc07050,read:0x50a070,write:0xa08050,mmap:0x9050a0,ioctl:0x5070a0};
      O.sc.pulses.forEach(p=>{
        p.userData.ang+=p.userData.spd*0.015;
        p.position.x=Math.cos(p.userData.ang)*p.userData.rad;
        p.position.z=Math.sin(p.userData.ang)*p.userData.rad;
        p.material.color.setHex(ct?cc[ct]:C.scGlow);
      });
      O.sc.r1.material.color.setHex(ct?cc[ct]:C.sc);
    },
    exit(){
      hideTitle();
      document.getElementById('syscall-panel').classList.remove('show');
      O.sc.pulses.forEach(p=>p.material.color.setHex(C.scGlow));
      O.sc.r1.material.color.setHex(C.sc);
    }
  },
  6:{
    enter(){
      hideTitle();
      document.getElementById('conclusion').classList.add('show');
      document.getElementById('c-line1').textContent='The kernel is the heart of an operating system';
      document.getElementById('c-line2').textContent='Without it, hardware and software could never efficiently meet.';
      O.hw.g.visible=true;O.sc.g.visible=true;O.app.g.visible=true;O.lobe.g.visible=false;O.mk.g.visible=false;
      camera.position.set(0,4,22);
      S.proc=64;S.mem=4096;updTele();
    },
    update(t){
      O.core.g.rotation.y+=0.001;
      O.hw.g.rotation.y+=0.0003;O.sc.g.rotation.y-=0.0005;O.app.g.rotation.y+=0.001;
      O.app.apps.forEach((a,i)=>{const d=a.userData;a.position.y=d.yb+Math.sin(t*0.3+i)*0.15;});
      O.sc.pulses.forEach(p=>{p.userData.ang+=p.userData.spd*0.006;p.position.x=Math.cos(p.userData.ang)*p.userData.rad;p.position.z=Math.sin(p.userData.ang)*p.userData.rad;});
      O.core.iM.uniforms.uI.value=1.2+Math.sin(t*0.5)*0.15;
      O.core.oM.uniforms.uI.value=0.7+Math.sin(t*0.5)*0.1;
    },
    exit(){document.getElementById('conclusion').classList.remove('show');}
  }
};

function runBoot(){
  const el=document.getElementById('boot-term');
  const lines=[
    '[ OK ] BIOS Power-On Self Test',
    '[ OK ] Loading bootloader from MBR',
    '[ OK ] Decompressing kernel image...',
    '[ OK ] Setting up page tables',
    '[ OK ] Initializing memory manager',
    '[ OK ] Starting process scheduler',
    '[ OK ] Mounting root filesystem',
    '[ OK ] Loading device drivers',
    '[ OK ] Starting init process',
    '[ OK ] Kernel initialization complete',
    'HANDING CONTROL TO KERNEL...'
  ];
  let li=0,ci=0,txt='';
  function type(){
    if(li>=lines.length){setTimeout(()=>{S.booted=true;goTo(1);},800);return;}
    const line=lines[li];
    if(ci<line.length){txt+=line[ci];ci++;el.innerHTML=txt.replace(/\n/g,'<br>')+'<span class="c"></span>';setTimeout(type,20+Math.random()*30);}
    else{txt+='\n';li++;ci=0;setTimeout(type,120);}
  }
  type();
}

function updType(type){
  S.ktype=type;
  document.querySelectorAll('.type-opt').forEach(b=>b.classList.toggle('on',b.dataset.t===type));
  document.getElementById('t-type').textContent=type.toUpperCase();
  if(type==='mono'){O.sc.g.scale.setScalar(0.7);O.sc.r1.material.opacity=0.15;O.mk.g.visible=false;}
  else if(type==='micro'){O.sc.g.scale.setScalar(1.4);O.sc.r1.material.opacity=0.4;O.mk.g.visible=true;O.mk.nodes.forEach(n=>n.visible=true);}
  else{O.sc.g.scale.setScalar(1.0);O.sc.r1.material.opacity=0.3;O.mk.g.visible=false;}
}

document.querySelectorAll('.type-opt').forEach(b=>b.addEventListener('click',()=>updType(b.dataset.t)));

function goTo(n){
  if(n<0||n>6)return;
  if(n===S.act&&S.booted)return;
  if(S.booted&&A[S.act])A[S.act].exit();
  S.act=n;S.booted=true;
  document.querySelectorAll('.nav-btn').forEach((b,i)=>b.classList.toggle('active',i===n));
  closeD();document.getElementById('syscall-panel').classList.remove('show');
  if(A[n])A[n].enter();
}

document.getElementById('prev').addEventListener('click',()=>goTo(S.act-1));
document.getElementById('next').addEventListener('click',()=>goTo(S.act+1));
document.querySelectorAll('.nav-btn').forEach(b=>b.addEventListener('click',()=>goTo(parseInt(b.dataset.a))));

window.addEventListener('keydown',e=>{
  if(e.key==='ArrowRight'||e.key==='ArrowDown')goTo(S.act+1);
  else if(e.key==='ArrowLeft'||e.key==='ArrowUp')goTo(S.act-1);
  else if(e.key>='1'&&e.key<='7')goTo(parseInt(e.key)-1);
  else if(e.key==='m'||e.key==='M'){if(S.act===3){const t=['mono','micro','hybrid'];updType(t[(t.indexOf(S.ktype)+1)%3]);}}
  else if(e.key==='Escape'){closeD();document.getElementById('syscall-panel').classList.remove('show');}
});

document.querySelectorAll('.syscall-row').forEach(r=>r.addEventListener('click',()=>{
  document.querySelectorAll('.syscall-row').forEach(x=>x.classList.remove('on'));
  r.classList.add('on');
}));

// ==================== HOVER ====================
function doHover(){
  ray.setFromCamera(mouse,camera);
  const hits=ray.intersectObjects(IX,false);
  if(hits.length>0){
    const obj=hits[0].object;
    if(S.hover!==obj){
      if(S.hover&&S.hover.userData.parent)resetHL(S.hover.userData.parent);
      else if(S.hover)resetHL(S.hover);
      S.hover=obj;document.body.style.cursor='pointer';
      const t=obj.userData.parent||obj;
      hlObj(t,obj.userData.type);
      dimRest(obj.userData.type);
    }
  }else{
    if(S.hover){
      const t=S.hover.userData.parent||S.hover;
      resetHL(t);S.hover=null;document.body.style.cursor='default';
      resetOp();
    }
  }
}

function hlObj(obj,type){
  if(type==='hw'){
    obj.children.forEach(c=>{if(c.children)c.children.forEach(cc=>{if(cc.material&&cc.material.emissive){cc.material.emissive.setHex(0x1a3a4a);cc.material.emissiveIntensity=0.4;}});});
  }else if(type==='lobe'){
    const d=obj.userData;
    d.mesh.material.emissiveIntensity=0.6;
    d.glow.material.opacity=0.15;
  }
}

function resetHL(obj){
  obj.children.forEach(c=>{if(c.children)c.children.forEach(cc=>{if(cc.material&&cc.material.emissive){cc.material.emissive.setHex(0x000000);cc.material.emissiveIntensity=0;}});});
  if(obj.userData.mesh){obj.userData.mesh.material.emissiveIntensity=0.2;if(obj.userData.glow)obj.userData.glow.material.opacity=0.08;}
}

function dimRest(at){
  const op={hw:1,sc:1,app:1,lobe:1};
  if(at==='hw'){op.sc=0.2;op.app=0.2;op.lobe=0.2;}
  else if(at==='sc'){op.hw=0.2;op.app=0.2;op.lobe=0.2;}
  else if(at==='app'){op.hw=0.2;op.sc=0.2;op.lobe=0.2;}
  else if(at==='lobe'){op.hw=0.2;op.sc=0.2;op.app=0.2;}
  O.hw.mods.forEach(m=>{m.children.forEach(c=>{if(c.children)c.children.forEach(cc=>{if(cc.material)cc.material.opacity=op.hw;});});});
  O.sc.r1.material.opacity=op.sc*0.3;O.sc.r2.material.opacity=op.sc*0.15;
  O.sc.pulses.forEach(p=>p.material.opacity=op.sc);
  O.app.apps.forEach(a=>{a.children.forEach(c=>{if(c.material)c.material.opacity=op.app*(c===a.userData.mesh?0.85:0.25);});});
  O.lobe.lobes.forEach(l=>{if(l.visible)l.children.forEach(c=>{if(c.material)c.material.opacity=op.lobe*(c===l.userData.mesh?1:c===l.userData.glow?0.08:0.2);});});
}

function resetOp(){
  O.hw.mods.forEach(m=>{m.children.forEach(c=>{if(c.children)c.children.forEach(cc=>{if(cc.material)cc.material.opacity=1;});});});
  O.sc.r1.material.opacity=0.3;O.sc.r2.material.opacity=0.15;
  O.sc.pulses.forEach(p=>p.material.opacity=1);
  O.app.apps.forEach(a=>{a.children.forEach(c=>{if(c.material)c.material.opacity=c===a.userData.mesh?0.85:0.25;});});
  O.lobe.lobes.forEach(l=>{l.children.forEach(c=>{if(c.material)c.material.opacity=c===l.userData.mesh?1:c===l.userData.glow?0.08:0.2;});});
}

// ==================== ANIMATE ====================
const clock=new THREE.Clock();
let idle=0;
function animate(){
  requestAnimationFrame(animate);
  try{
    const t=clock.getElapsedTime();
    idle+=0.016;
    controls.autoRotate=idle>3;
    O.core.iM.uniforms.uT.value=t;
    O.core.oM.uniforms.uT.value=t;
    const pu=1+Math.sin(t*1.5)*0.04;
    O.core.corona.scale.setScalar(pu);
    if(S.booted&&A[S.act])A[S.act].update(t);
    doHover();
    controls.update();
    if(Q!=='low'&&composer)composer.render();
    else renderer.render(scene,camera);
  }catch(err){console.error(err);document.getElementById('fallback').classList.add('on');}
}

renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();document.getElementById('fallback').classList.add('on');});
renderer.domElement.addEventListener('webglcontextrestored',()=>document.getElementById('fallback').classList.remove('on'));

window.addEventListener('resize',()=>{
  camera.aspect=window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth,window.innerHeight);
  if(composer)composer.setSize(window.innerWidth,window.innerHeight);
});

// START
A[0].enter();
animate();
console.log('KERNEL://CORE v3.0 initialized. Quality:',Q);
