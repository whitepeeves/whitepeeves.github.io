import json,base64,numpy as np,cv2
from playwright.sync_api import sync_playwright
JS="""async()=>{const m=__mundo,T=m.THREE,{texture,vec4,vec3,attribute,smoothstep,mix,length,positionLocal,normalViewGeometry,float}=m.TSL;m.renderer.setAnimationLoop(null);
const r=m.renderer,S=1024,V=m.vegetation,out=[];const old=r.toneMapping;r.toneMapping=T.NoToneMapping;
for(const kind of ['oak','birch','cherry','pine'])for(const yaw of [0.6,2.5]){
 const src=V.assets.trees[kind],size=V.treeSizes[kind],[tm,cm]=V.treeMaterials[kind];
 for(const mode of ['color','normal']){
  const sc=new T.Scene(),g=new T.Group();sc.add(g);g.rotation.y=yaw;
  for(const [part,leaf] of [[src.trunk,false],[src.canopy,true]]){
   const b=new T.MeshBasicNodeMaterial({side:leaf?T.DoubleSide:T.FrontSide,fog:false}),map=leaf?cm.map:tm.map;let tex=map?texture(map):null;
   if(!tex&&!leaf&&tm.colorNode)tex=null;
   const bb=part.geometry.boundingBox??(part.geometry.computeBoundingBox(),part.geometry.boundingBox),wide=Math.max(.1,(bb.max.x-bb.min.x)/2);
   let col;if(leaf){const rise=smoothstep(bb.min.y,bb.max.y,positionLocal.y),inner=smoothstep(.1,.75,length(positionLocal.xz).div(wide));col=tex.rgb.mul(attribute('color').rgb).mul(mix(float(.62),float(1.12),rise.mul(.65).add(inner.mul(.35))));b.alphaTest=.38;b.opacityNode=tex.a}
   else col=tm.colorNode?vec3(tm.colorNode.rgb??tm.colorNode):tex.rgb;
   b.colorNode=mode==='color'?col:normalViewGeometry.normalize().mul(.5).add(.5);
   g.add(new T.Mesh(part.geometry,b))}
  const c=new T.OrthographicCamera(-size/2,size/2,size*.99,-size*.01,.1,100);c.position.set(0,0,50);c.updateMatrixWorld();
  const t=new T.RenderTarget(S,S,{type:T.FloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter});const bg=new T.Color(),ba=r.getClearAlpha();r.getClearColor(bg);r.setClearColor(0,0);r.setRenderTarget(t);r.clear();await r.renderAsync?.(sc,c)??r.render(sc,c);
  const px=await r.readRenderTargetPixelsAsync(t,0,0,S,S);r.setRenderTarget(null);r.setClearColor(bg,ba);
  const u=new Uint8Array(new Float32Array(px).buffer);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));
  await window.save(kind+'-'+(yaw>1?1:0)+'-'+mode,btoa(s))}
 out.push([kind,size,!!tm.map,!!tm.colorNode])}
return out}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    g=b.new_page(viewport=dict(width=300,height=200)); g.set_default_timeout(500000)
    g.on('console',lambda m:print('C',m.text[:300]) if m.type=='error' else 0); g.on('pageerror',lambda e:print('PE',str(e)[:400]))
    g.expose_function('save',lambda n,s:np.save(f'/tmp/s/imp-{n}.npy',np.frombuffer(base64.b64decode(s),'f4').reshape(1024,1024,4)))
    g.goto('http://127.0.0.1:8202/index.html?webgl'); g.wait_for_function("window.__mundo||!document.getElementById('error').hidden"); print(g.evaluate(JS))
