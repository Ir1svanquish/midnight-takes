/* Original low-resolution scenery and actors for the two sound stages. */
window.MidnightStage = (() => {
  const W=480, H=244, cache=new Map();
  const depthSeam=193;
  const depthStrokes=[
    [[0,-1,2],[6,0,3],[12,-1,2],[18,1,2],[24,0,2],[30,1,1],[35,0,2],[39,-1,1],[43,0]],
    [[W-2,0,2],[W-7,1,2],[W-13,0,3],[W-19,0,2],[W-24,-1,2],[W-31,0,1],[W-35,1,2],[W-40,0,1],[W-44,1]]
  ];
  const clamp01=value=>Math.max(0,Math.min(1,value));
  const pumpkinAtlas=new Image();
  pumpkinAtlas.src='assets/pumpkin-tip.png';
  const ready=pumpkinAtlas.decode();
  const batFrames=[
    ['x.......x','xx.....xx','.xx.x.xx.','..xxxxx..','....x....'],
    ['.........','xx.....xx','.xxxxxxx.','..x.x.x..','....x....'],
    ['.........','....x....','..xxxxx..','.xx.x.xx.','.x.....x.']
  ];
  const bellLetters=[
    ['11110','10001','10001','11110','10001','10001','11110'],
    ['11111','10000','10000','11110','10000','10000','11111'],
    ['10000','10000','10000','10000','10000','10000','11111']
  ];
  const claimMarks={
    star:['..x..','xxxxx','.xxx.','.x.x.','x...x'],
    crescent:['.xxx.','xx...','xx...','xxx..','.xxx.'],
    thorn:['...xx','...x.','.xxx.','..x..','xx...'],
    comet:['....x','..xx.','.xxx.','xxx..','.x...'],
    crown:['x.x.x','xxxxx','.xxx.','.xxx.','.....'],
    unreadable:['.xxx.','...x.','..x..','.....','..x..']
  };
  const ticketPaper={red:'#e6988c',blue:'#9bbfdf',gold:'#f0cb80'};
  const propPalette={"o":"#392735","D":"#743b38","d":"#a24b35","m":"#d26b39","l":"#ed964b","h":"#f4b96b","f":"#512d35","a":"#ffb557","g":"#ffe2a0","s":"#4b5141","t":"#718256","u":"#a3a873","w":"#613b3e","b":"#895042","c":"#b97d55","e":"#e0b47a","v":"#492b40","r":"#73364c","p":"#a15264","q":"#ce7c80"};
  const floorPumpkins=['largePumpkin','smallPumpkin','mediumPumpkin'].map(id=>MidnightPumpkinProps.sprites[id].rows);
  const propCanvases=new Map();
  function pumpkinProp(id){if(propCanvases.has(id))return propCanvases.get(id);const art=MidnightPumpkinProps.sprites[id],cv=document.createElement('canvas');cv.width=art.width;cv.height=art.height;painter(cv.getContext('2d')).sprite(art.rows,0,0,1,MidnightPumpkinProps.palette);propCanvases.set(id,cv);return cv}
  const chairSprite=["............oooooooo............","..........ooceeecccboo..........",".........occecccbbbcbbo.........","........occbwwwwwwwwbbbo........",".......ocbwvrrrpprrrvwbbo.......","......ocbvrpppqqppppprvbbo......",".....ocbvrppqppppppppprvbbo.....",".....ocbvrpppppppppppprvbbo.....",".....ocbvrpppppppppppprvbbo.....",".....ocbvrpppppppppppprvbbo.....",".....ocbvrpprpppppprpprvbbo.....",".....ocbvrprvppppppvrprvbbo.....",".....ocbvrppqppppppppprvbbo.....",".....ocbvrpppppppppppprvbbo.....",".....ocbvrpppppppppppprvbbo.....",".....ocbvrpppppppppppprvbbo.....",".....ocbvrpppppppppppprvbbo.....",".....ocbvrpprpppppprpprvbbo.....",".....ocbvrprvppppppvrprvbbo.....",".....ocbvrppqppppppppprvbbo.....",".....ocbvrpppppppppppprvbbo.....",".....ocbwvrrrrrrrrrrrrvwbbo.....",".....ocbwwvvvvvvvvvvvvwwbbo.....",".....ocbwwbbbbbbbbbbbbwwbbo.....",".....ocbccccccccbbbbbbbbbbo.....","......oceppppppppppppppcbo......",".....oceppqqppppppppppppcbo.....","....oceppppppppppppppppppcbo....","...oceppppppppppppppppppppcbo...","..oceppppppppppppppppppppppcbo..","..obcrrrrrrrrrrrrrrrrrrrrrrbbo..","...obcccccccccccbbbbbbbbbbbbo...","...owbbbbbbbbbbbbbbbbbbbbbbwo...","....ocbwoowo........owoowbbo....","....ocbwoowo........owoowbbo....","....ocbwowo..........owowbbo....","....ocbwowo..........owowbbo....","....ocbwowo..........owowbbo....","....ocbwowo..........owowbbo....","....ocbwowo..........owowbbo....","....ocbwooo..........ooowbbo....","....ocbwo..............owbbo....","....ocbwo..............owbbo....","....ooooo..............ooooo...."];
  function painter(c){
    const rect=(x,y,w,h,color)=>{
      const left=Math.round(x),top=Math.round(y);c.fillStyle=color;
      c.fillRect(left,top,Math.round(x+w)-left,Math.round(y+h)-top);
    };
    const poly=(points,color)=>{c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill()};
    const line=(x,y,xx,yy,color,weight=1)=>{const n=Math.max(1,Math.abs(xx-x),Math.abs(yy-y));for(let i=0;i<=n;i++)rect(x+(xx-x)*i/n,y+(yy-y)*i/n,weight,weight,color)};
    const oval=(x,y,rx,ry,color)=>{for(let dy=-ry;dy<=ry;dy++){let lx=Math.round(rx*Math.sqrt(Math.max(0,1-(dy/ry)**2)));rect(x-lx,y+dy,lx*2+1,1,color)}};
    const sprite=(data,x,y,z,pal)=>data.forEach((row,j)=>[...row].forEach((p,i)=>{if(pal[p])rect(x+i*z,y+j*z,z,z,pal[p])}));
    return {rect,poly,line,oval,sprite};
  }
  const scarves=[
    {d:'#46516e',m:'#6889a2',h:'#adc7d2'},
    {d:'#783f53',m:'#b26564',h:'#e59987'},
    {d:'#42665f',m:'#648f82',h:'#a7cbbb'}
  ];
  // One native body is shared by the operator, claimants and portraits.
  const ghostPalette={"o":"#59404f","s":"#c2acb7","f":"#e5d8d9","w":"#fff5e6","h":"#fffaf1","e":"#392735"};
  const ghostAlphaPalettes=Array.from({length:65},(_,level)=>Object.fromEntries(Object.entries(ghostPalette).map(([key,color])=>[key,color+Math.round(level*255/64).toString(16).padStart(2,'0')])));
  const ghostMotionPreference=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  const ghostMotion=(time,z)=>MidnightGhostIdle.sample(time,z,!!ghostMotionPreference?.matches);
  const ghostEyes=[".e.","eee","eee","eee","eee",".e."];
  const ghostSmile=['..e..','.eee.','ee.ee','e...e'];
  const scarfSprite=["...dmh...............hmd...","...dmhhhhmmmmmmmmmmmmmmd...","....dmmhhhhmmmmmmmmmmmd....",".....dmhmddddddddddddd.....","......hmmd.................","......hmmd.................","......mmd..................",".......dd.................."];
  function crewGhost(p,x,y,z,time,pose,guestScarf=null,reachLeft=false,paper='#f0d19e'){
    const motion=ghostMotion(time,z),bob=motion.dy,scale=z*2/3;x+=motion.dx;
    const look=pose==='reach'?(reachLeft?-1:1):0;
    const rect=(u,v,w,h,col)=>p.rect(x+u*scale,y+bob+v*scale,w*scale,h*scale,col);
    const body=MidnightGhostIdle.rows;
    body.forEach((row,j)=>{
      const drift=pose==='idle'?MidnightGhostIdle.rowShift(j,motion.tail,z):0;
      [...row].forEach((key,i)=>{if(ghostPalette[key])p.rect(x+i*scale+drift,y+bob+j*scale,scale,scale,ghostAlphaPalettes[MidnightGhostIdle.fade[j][i]][key])});
    });
    for(const u of [9,15]){
      if(pose==='clean')p.sprite(ghostSmile,x+(u-1)*scale,y+bob+10*scale,scale,ghostPalette);
      else if(motion.lid==='closed')rect(u+look,12,3,1,ghostPalette.e);
      else if(motion.lid==='half')p.sprite(['eee','eee','.e.'],x+(u+look)*scale,y+bob+11*scale,scale,ghostPalette);
      else{
        p.sprite(ghostEyes,x+(u+look)*scale,y+bob+9*scale,scale,ghostPalette);
      }
      if(pose==='flub')rect(u,7,3,1,ghostPalette.e);
    }
    if(guestScarf){
      p.sprite(scarfSprite,x,y+bob+17*scale,scale,guestScarf);
      rect(24,25,5,4,ghostPalette.o);rect(25,24,4,3,paper);rect(27,25,1,1,ghostPalette.o);
    }
  }
  function portrait(canvas,pose='idle'){
    if(!canvas)return;
    const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);c.imageSmoothingEnabled=false;
    const scale=Math.min(canvas.width/27,canvas.height/33);
    const rest=ghostMotion(0,scale*1.5);
    crewGhost(painter(c),(canvas.width-27*scale)/2-rest.dx,(canvas.height-33*scale)/2-rest.dy,scale*1.5,0,pose);
  }
  let leaningGhostCanvas;
  function leanGhost(c,x,y,z,time,pose,angle){
    const scale=z*2/3,motion=ghostMotion(time,z),pivotX=13.5*scale,pivotY=30*scale;
    const cv=leaningGhostCanvas??(leaningGhostCanvas=document.createElement('canvas'));
    if(cv.width!==27*scale||cv.height!==33*scale){cv.width=27*scale;cv.height=33*scale}
    const ink=cv.getContext('2d');ink.clearRect(0,0,cv.width,cv.height);
    crewGhost(painter(ink),-motion.dx,-motion.dy,z,time,pose);
    // Turn the complete sprite around its lower body; keep every source pixel crisp.
    c.save();c.translate(x+motion.dx+pivotX,y+motion.dy+pivotY);c.rotate(angle);
    c.drawImage(cv,-pivotX,-pivotY);c.restore();
  }
  function leaningBounds(x,y,width,height,angle){
    const px=width/2,py=height*30/33,cos=Math.cos(angle),sin=Math.sin(angle);
    const corners=[[0,0],[width,0],[width,height],[0,height]].map(([u,v])=>[
      x+px+(u-px)*cos-(v-py)*sin,y+py+(u-px)*sin+(v-py)*cos
    ]);
    const left=Math.min(...corners.map(p=>p[0])),top=Math.min(...corners.map(p=>p[1]));
    return {x:left,y:top,width:Math.max(...corners.map(p=>p[0]))-left,height:Math.max(...corners.map(p=>p[1]))-top};
  }
  function drawPumpkinActor(c,x,distance,left,time,shadow=true){
    // One 32-pixel stride per eight frames. Keep the cadence relaxed even
    // when a short take moves the actor to the wing unusually quickly.
    const frame=Math.floor(Math.min(distance/4,time*10));
    const idleFrames=[0,9,10,11,12,13,14,15];
    const idleTime=((Number.isFinite(time)?time:0)%4.8+4.8)%4.8;
    const idle=ghostMotionPreference?.matches?0:idleFrames[Math.min(7,Math.floor(idleTime/.6))];
    const index=distance===0?idle:1+frame%8;
    c.save();c.translate(x,181);if(left)c.scale(-1,1);
    if(shadow)painter(c).oval(0,0,13,2,'#67404a');
    c.drawImage(pumpkinAtlas,(index%3)*80,Math.floor(index/3)*88,80,88,-36,-86,80,88);
    c.restore();
    // The two contact poses are four atlas frames apart.
    return distance>0?Math.floor(frame/4):null;
  }
  function drawBats(p,time){
    const beat=[0,1,2,1],ink={x:'#332c40'};
    for(const [offset,speed,height] of [[126,23,69],[301,-17,46],[365,19,86]]){
      const travel=offset+speed*time;
      const x=((travel%520)+520)%520-20;
      const y=height+Math.sin(time*1.45+offset)*4+Math.sin(time*.6)*2;
      const frame=beat[Math.floor(time*6+offset)%beat.length];
      p.sprite(batFrames[frame],Math.round(x),Math.round(y),1,ink);
    }
  }
  const chandelierPalette={"o":"#302331","d":"#67404a","b":"#9d5749","c":"#cd8c67","h":"#f3be83","w":"#f1d4a9","s":"#b79b74","a":"#ed9f53","f":"#fff2c6"};
  const chandelierSprite=[".........................ooooooooooooo.........................","..........................obcccccccbdo.........................","............................oohhhbdoo..........................",".............................oocbdoo...........................","..............................obo..............................","..............................c.c..............................","..............................h.d..............................","..............................obo..............................","...............................c...............................","...............................b...............................","..............................obo..............................","..............................c.c..............................","..............................h.d..............................","..............................obo..............................","...............................c...............................","...............................b...............................","..............................obo..............................","..............................c.c..............................","..............................h.d..............................","..............................obo..............................","...............................c...............................","...............................b...............................","..............................obo..............................","..............................c.c..............................","..............................h.d..............................","..............................obo..............................","...............................c...............................","...............................b...............................",".............................obcbo.............................","............................oc..do.............................","............................ch..bo.............................","............................cb..bo.............................",".............................obcbo.............................","..............................cbo..............................","..............................hbo..............................",".............................ochbo.............................","......a.......................hbo.......................a......",".....afa......................cbo......................afa.....",".....afa......................cbo......................afa.....","......f.......................cbo.......................f......","......o.......................hbo.......................o......",".....wws......................cbo......................wws.....",".....wws....................oocbcdoo...................wws.....",".....wws....................ochhbbdo...................wws.....",".....wss..........a..........ocbbdo.........a..........wss.....",".....wws.........afa..........cbo..........afa.........wws.....","..oohhhhboo......afa..........cbo..........afa......oohhhhboo..","...occccdo........f...........hhh...........f........occccdo...","....obbbdo........o.........hhbbbhh.........o.........obbbdo...",".....cbo.........wws......hhbbooobbhh......wws.........cbo.....","......ohh........wws....hhbboocbooobbhh....wws........hho......","......obbh.......wws..hhbboo..cbo..oobbhh..wws.......hbbo......",".......oobhhhh...wsshhbboo....hbo....oobbhhwss...hhhhboo.......",".........obbbbhhhwwsbboo......cbo......oobbwwshhhbbbbo.........","..........oooooohhhhboo.......cbo.......oohhhhboooooo..........","..............ooccccdo........cbo........occccdoo..............","................obbbdo........hbo.........obbbdo...............",".................cbo.......oocccccoo.......cbo.................","..................bhh.....ochhhcbbdo......hhb..................","..................obbh....occcbbbddo.....hbbo..................","...................oobhhhhhobbbbbbdohhhhhboo...................",".....................obbbbbbobbbddobbbbbbo.....................","......................oooooo.ocbdo.oooooo......................","..............................cbo..............................","..............................hbo..............................",".............................ocbdo.............................","............................ocbbdo.............................",".............................cbdo..............................","..............................bo...............................","..............................oo...............................","...............................................................","...............................................................","...............................................................","...............................................................","...............................................................","..............................................................."];
  function drawChandelier({sprite}){
    sprite(chandelierSprite,W/2-31,0,1,chandelierPalette);
  }
  function drawBellSign({rect,sprite}){
    const x=321,y=28,w=72,h=24,scale=2;
    const ink='#302331',glyphs=[...bellLetters,bellLetters[2],['1','1','1','1','1','0','1']];
    rect(x,y,w,h,'#654648');rect(x+1,y+1,w-2,h-2,'#ffda91');
    const width=glyphs.reduce((sum,glyph)=>sum+glyph[0].length,0)+glyphs.length-1;
    let pen=x+(w-width*scale)/2;
    for(const glyph of glyphs){
      sprite(glyph,pen,y+(h-7*scale)/2,scale,{'1':ink});
      pen+=(glyph[0].length+1)*scale;
    }
  }
  function lostProp(p,item,x,y){
    const {rect,oval,line,poly}=p;
    const brass='#f3be83',dark='#463043';
    switch((item||'locket').toLowerCase()){
      case 'key':case 'keys':
        oval(x+4,y+4,5,4,dark);oval(x+4,y+3,3,2,brass);rect(x+3,y+2,2,2,dark);
        rect(x+7,y+3,14,3,brass);rect(x+16,y+5,2,3,brass);rect(x+19,y+5,2,2,brass);break;
      case 'umbrella':
        poly([[x-3,y+4],[x+4,y-4],[x+9,y-6],[x+16,y-3],[x+21,y+4]],'#48394b');
        poly([[x,y+2],[x+9,y-4],[x+17,y+2]],'#b97979');line(x+9,y+3,x+9,y+10,brass,2);rect(x+6,y+10,4,2,brass);break;
      case 'pocket watch':case 'locket':
        oval(x+10,y-3,3,3,brass);oval(x+10,y-3,1,1,dark);
        oval(x+10,y+5,7,7,dark);oval(x+10,y+4,6,6,brass);oval(x+10,y+4,4,4,item==='locket'?'#925b66':'#f7e0ae');
        line(x+10,y+4,x+10,y+1,dark);line(x+10,y+4,x+13,y+4,dark);break;
      case 'phone':
        rect(x+3,y-4,11,17,dark);rect(x+5,y-2,7,10,'#a4bab6');rect(x+8,y+10,2,1,brass);break;
      default:
        rect(x,y,20,11,dark);rect(x+2,y+1,16,8,item==='Wallet'?'#ba826b':'#a889a5');
        line(x+2,y+4,x+16,y+4,dark);rect(x+8,y+3,4,3,brass);
    }
  }
  const floorPumpkinMarks=[[0,52,194],[1,86,202],[2,401,197]];
  function drawFloorPumpkin(p,index,cx,bottom){
    const art=floorPumpkins[index],half=Math.floor(art[0].length/2),x=cx-half,y=bottom-art.length;
    p.oval(x+half,bottom-1,half-1,2,'#67404a');
    p.sprite(art,x,y,1,MidnightPumpkinProps.palette);
  }
  function backdrop(scene){
    if(cache.has(scene))return cache.get(scene);
    const cv=document.createElement('canvas');cv.width=W;cv.height=H;
    const c=cv.getContext('2d'),{rect,poly,line,oval}=painter(c);
    const shop=scene==='lost';let randomState=shop?770:777;
    function rand(n){randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;return randomState%n}
    // A moonlit miniature skyline, built in planes behind the stage flats.
    rect(0,0,W,H,'#302331');
    const sky=shop?['#242b3b','#33404b','#425856','#60726a']:['#352b40','#463043','#5a4053','#79515f'];
    sky.forEach((colour,i)=>rect(0,20+i*32,W,33,colour));
    for(let i=0;i<92;i++){const x=rand(475),y=18+rand(99);rect(x,y,1+rand(2),1,i%4?'#ada1a5':'#f4d5ac');if(i%11===0){rect(x-1,y,4,1,'#ffe5c2');rect(x,y-1,1,4,'#ffe5c2')}}
    const mx=shop?111:337,my=72;oval(mx,my,28,28,'#dca57c');oval(mx-1,my-2,26,25,'#fbd6a5');
    for(const [x,y,w] of [[-13,6,8],[2,-16,6],[12,3,5],[-8,16,5],[2,18,3]]){rect(mx+x,my+y,w,2,'#e6bb93');rect(mx+x+2,my+y-2,w-2,2,'#e6bb93')}
    for(let i=0;i<31;i++){const x=rand(454),y=64+rand(51);rect(x,y,12+rand(42),2,'#6b536b');rect(x+5,y-2,9+rand(23),2,'#70556b')}
    for(let pass=0;pass<2;pass++){
      let x=-10;while(x<490){const w=10+rand(17),h=8+rand(32),y=154+pass*7-h,wall=pass?'#302331':'#534257',roof=pass?'#302331':'#504054';
        rect(x,y,w,h+8,wall);poly([[x-3,y],[x+w/2,y-7-rand(10)],[x+w+2,y]],roof);
        for(let j=3;j<w-3;j+=6)if(rand(3))rect(x+j,y+5,2,4,pass?'#b47b64':'#897078');x+=w-1;}
    }
    function spire(x,y,h){rect(x,y,20,h,'#463043');poly([[x-3,y],[x+10,y-32],[x+23,y]],'#352b40');rect(x+9,y-37,2,9,'#403348');rect(x+8,y+7,4,8,'#d49b70');rect(x+10,y+7,1,9,'#514059')}
    spire(85,99,64);spire(119,112,49);spire(301,115,47);
    const skyline=document.createElement('canvas');skyline.width=W;skyline.height=H;
    skyline.getContext('2d').drawImage(cv,0,0);c.clearRect(0,0,W,H);
    // Framed panes, sill and floorboards create the film-set perspective.
    for(const x of [48,178,307,432]){rect(x,17,6,149,'#302331');rect(x+6,17,2,149,'#806052')}
    rect(43,107,394,5,'#463043');rect(42,110,395,1,'#936e68');rect(0,159,W,10,'#302331');rect(0,161,W,3,'#99705c');
    for(let y=168;y<H;y++){const tone=y<181?'#8b5a52':y<202?'#986456':y<225?'#91594e':'#65434a';rect(0,y,W,1,tone)}
    for(const y of [172,181,depthSeam,210,232]){rect(0,y,W,2,'#5c3d42');rect(0,y+2,W,1,'#ad7862')}
    for(let x=-280;x<775;x+=54)line(240+(x-240)*.47,166,x,244,'#66454a',1);
    for(let i=0;i<80;i++){const y=170+rand(71),x=rand(W);rect(x,y,3+rand(8),1,'#765351')}
    const foreground=document.createElement('canvas');foreground.width=W;foreground.height=H;
    const frontContext=foreground.getContext('2d'),front=painter(frontContext);
    drawCurtains(frontContext);
    if(shop){
      // Label drawers and a counter with a brass bell and two lost umbrellas.
      rect(161,85,135,73,'#312c34');rect(158,82,141,5,'#ba8b68');
      for(let j=0;j<3;j++)for(let i=0;i<5;i++){const x=164+i*26,y=89+j*22;rect(x,y,23,19,'#74504a');rect(x+2,y+2,19,14,'#876356');rect(x+7,y+6,9,5,'#d6b793');rect(x+10,y+12,4,2,'#45363c')}
      for(const [x,col] of [[309,'#7eb4a1'],[329,'#ce895b']]){line(x,155,x+6,117,'#342f38',2);poly([[x-8,147],[x+6,117],[x+10,150]],col);rect(x+5,114,6,3,'#e8c29a')}
    }else{
      // The rehearsal rug shares the dressed set's weave, with a fixed-view taper.
      // Its center aligns with the chandelier and the stage's 240px centerline.
      if(scene!=='bts')drawSetRug(painter(c),{width:.6,length:.6,x:.5,y:11/17,skew:.5},'rehearsal');
      if(scene!=='bts')drawChandelier(front);
    }
    if(shop)for(const mark of floorPumpkinMarks)drawFloorPumpkin(front,...mark);
    // The apron is below the cast's walking plane.
    rect(0,233,W,11,'#302331');for(let i=0;i<14;i++){rect(6+i*35,233,15,2,'#94644f');rect(11+i*35,234,6,3,'#e0ab72')}
    const layers={skyline,stage:cv,foreground};cache.set(scene,layers);return layers;
  }
  function drawCurtains(c){
    const {rect,poly,line}=painter(c);
    function wing(mirror){
      c.save();if(mirror){c.translate(W,0);c.scale(-1,1)}
      poly([[0,0],[88,0],[83,31],[70,53],[50,76],[31,89],[34,106],[44,150],[55,181],[36,187],[23,184],[11,190],[0,185]],'#302331');
      poly([[0,0],[81,0],[75,30],[56,54],[26,84],[19,87],[29,110],[44,174],[31,178],[18,175],[4,182],[0,179]],'#7d4654');
      for(let i=0;i<5;i++){line(10+i*14,0,7+i*4,85,i%2?'#9d5749':'#663348',3);line(7+i*4,97,5+i*8,175,i%2?'#9d5749':'#623146',3)}
      poly([[0,76],[34,85],[30,93],[0,86]],'#cd8c67');line(31,91,39,109,'#f3be83',2);rect(38,107,4,8,'#cd8c67');c.restore();
    }
    wing(false);wing(true);
    for(let k=0;k<4;k++){let x=k*120;for(let i=0;i<120;i++){const depth=9+Math.round(16*Math.sin(i*Math.PI/120));rect(x+i,0,1,depth,'#67404a');rect(x+i,depth-5,1,4,'#92545b');rect(x+i,depth,1,2,'#cd8c67')}}
    rect(0,0,W,4,'#302331');
  }
  function drawDepthMarks({line,rect}){
    for(const points of depthStrokes){
      for(let i=0;i<points.length-1;i++){
        const [x,y,weight]=points[i],[nextX,nextY]=points[i+1];
        line(x,depthSeam+y,nextX,depthSeam+nextY,'#ddba91',weight);
      }
    }
    for(const [x,y] of [[8,3],[16,-2],[26,2],[W-10,-1],[W-21,3],[W-33,-2]]){
      rect(x,depthSeam+y,1,1,'#b58a70');
    }
  }
  function counterFront({rect,oval}){
    rect(192,164,141,27,'#513a40');rect(188,158,149,7,'#ce9d78');rect(198,169,129,13,'#926455');
    oval(287,157,8,4,'#f3be83');rect(286,151,3,5,'#ffdf6b');
  }
  function drawChair({sprite,oval},x,shadow=true){
    // The cushion, carved posts and tapered feet share one contact anchor.
    if(shadow)oval(x+16,188,17,2,'#67404a');
    sprite(chairSprite,x,145,1,propPalette);
  }
  let chairTexture;
  function chairImage(){
    if(!chairTexture){chairTexture=document.createElement('canvas');chairTexture.width=32;chairTexture.height=44;painter(chairTexture.getContext('2d')).sprite(chairSprite,0,0,1,propPalette)}
    return chairTexture;
  }
  function chairPush(take,time,preview=false){
    if(preview||!Number.isFinite(take?.pushAt))return {travel:0,effort:0,approach:0,angle:0};
    const dt=time-take.pushAt,ease=t=>{const n=clamp01(t);return n*n*(3-2*n)};
    const travel=clamp01(dt*3),effort=ease((dt+.5)/.5)*(1-ease((dt-1/3)/(.6-1/3)));
    return {travel,effort,approach:19*effort,angle:.09*effort};
  }
  function ghostBounds(scene,take,time,preview=false){
    if(take?.set){const g=MidnightDirector.inductionFrame(take,time).ghost,m=ghostMotion(time,3*g.scale);return leaningBounds(g.x+m.dx,g.y+m.dy,54*g.scale,66*g.scale,g.angle)}
    const shop=scene==='lost';
    const push=chairPush(take,time,preview);
    const lean=preview||!take?0:clamp01((time-(take.action==='verify'?.6:1.65))/.3)*clamp01((2.75-time)/.35);
    const motion=ghostMotion(time+(shop?0:.5),3);
    return leaningBounds((shop?234-9*lean:157+push.travel*40+push.approach)+motion.dx,(shop?103:123)+motion.dy,54,66,shop?0:push.angle);
  }
  function compositionGhostBounds(_state,time=0){const motion=ghostMotion(time,3);return {x:412+motion.dx,y:161+motion.dy,width:54,height:66}}
  function draw(canvas,scene,take,time,mini=false,preview=false,effects={}){
    if(take?.set){const frame=MidnightDirector.inductionFrame(take,time);return composition(canvas,frame.set,effects.entranceTime??time,null,1,{...effects,crew:frame.ghost,actor:frame.actor,rugView:'induction'})}
    const c=canvas.getContext('2d');c.save();c.imageSmoothingEnabled=false;c.scale(canvas.width/W,canvas.height/H);
    const tools=painter(c),{rect,oval,line,sprite}=tools,shop=scene==='lost';
    const layers=backdrop(scene);
    c.drawImage(layers.skyline,0,0);drawBats(tools,time);c.drawImage(layers.stage,0,0);
    const inspecting=shop&&!preview&&take?.action==='verify'&&time>=.8&&time<2.18,push=chairPush(take,time,preview);
    function ghost(x,y,z,phase,guestScarf=null){
      c.save();if(guestScarf===null)c.globalAlpha*=effects.ghostOpacity??1;
      const moment=take?(shop?2:(take.pushAt??take.expectedAt??Math.max(take.exitAt,take.bellAt||0))):Infinity;
      const pose=guestScarf!==null||preview?'idle':take&&time>moment+.6?(take.ok?'clean':'flub'):
        (shop?(inspecting||take&&time>=moment-.22&&take.action!=='hold'):push.effort>0)?'reach':'idle';
      if(!(shop&&guestScarf===null))oval(x+11*z,y+15*z,6*z,2,'#644750');
      if(!shop&&push.angle)leanGhost(c,x+2*z,y-7*z,z,phase,pose,push.angle);
      else crewGhost(tools,x+2*z,y-7*z,z,phase,pose,guestScarf,shop,ticketPaper[take?.color]);
      c.restore();
    }
    if(!shop){
      const exit=take?.exitAt??4;
      const left=!!take?.exitLeft,start=236;
      // Open in front of the chair, then step back into the original wing exit.
      // Keep that final contact line so the curtain still hides the feet at exitAt.
      const progress=take?clamp01(time/Math.max(.2,exit)):0;
      const distance=progress*Math.abs((left?10:470)-start),wing=clamp01((progress-.65)/.35);
      const foot=198-17*wing*wing*(3-2*wing);
      const cast=[
        {foot:188,paint:()=>drawChair(tools,220+push.travel*40)},
        {foot:189,paint:()=>ghost(151+push.travel*40+push.approach,144,3,time+.5)},
        {foot:191,paint:()=>c.drawImage(layers.foreground,0,0)},
        ...floorPumpkinMarks.map(mark=>({foot:mark[2],paint:()=>drawFloorPumpkin(tools,...mark)}))
      ];
      if(!take||time<exit)cast.push({foot,paint:()=>{c.save();c.translate(0,foot-181);drawPumpkinActor(c,Math.round(start+(left?-distance:distance)),distance,left,time);c.restore()}});
      cast.sort((a,b)=>a.foot-b.foot).forEach(item=>item.paint());
    }else{
      const lean=preview||!take?0:clamp01((time-(take.action==='verify'?.6:1.65))/.3)*clamp01((2.75-time)/.35);
      const clerkX=228-9*lean;
      ghost(clerkX,124,3,time);
      counterFront(tools);
      const moved=!preview&&take&&time>=2;
      const released=take && (take.action==='give'||(take.action==='verify'&&take.kind!=='unresolved'));
      const guest=take?.scarf??0;
      const handoff=moved&&released?clamp01((time-2)/.45):0;
      const leave=moved&&released?clamp01((time-2.45)/1.55):0;
      if(take?.kind!=='single')ghost(70,141,2,time+.7,scarves[(guest+1)%3]);
      ghost(126-68*leave,152,2.5,time,scarves[guest]);
      // The prop slides to the waiting hand first, then travels with its owner.
      const tx=199-24*handoff-68*leave,ty=152+10*handoff+3*leave;
      const filing=moved&&take.action==='hold';
      if(filing){
        const slide=clamp01((time-2)/.4);
        rect(196,158,41,5,'#503a42');
        c.save();c.beginPath();c.rect(185,130,58,31);c.clip();
        lostProp(tools,take.item,tx+6*slide,ty+20*slide);c.restore();
        const lip=Math.round(2+7*(1-slide));
        rect(198,161,37,lip,'#805a50');rect(211,161,9,2,'#e1bd8f');
      }else lostProp(tools,take?.item,tx,ty);
      if(take){
        if(!mini){
          rect(161,79,94,16,'#3b333b');rect(163,80,90,13,'#f6dfac');
          c.fillStyle='#4a333a';c.font='12px Fusion, monospace';c.textAlign='center';c.textBaseline='middle';
          c.fillText((take.color||'No.').toUpperCase()+' '+take.ticketId,208,87);
        }
        if(inspecting){
          const lensX=Math.round(224-14*clamp01((time-.8)/.35));
          oval(lensX,148,8,8,'#dab67e');oval(lensX,148,6,6,'#536a66');
          const mark=claimMarks[take.mark];
          if(mark)sprite(mark,lensX-2,146,1,{x:'#ffebaf'});
          rect(lensX-4,144,2,1,'#bbd9c1');line(lensX+5,147,clerkX-2,145,'#e2af78',2);
        }
      }
    }
    if(shop)c.drawImage(layers.foreground,0,0);
    if(!shop&&take?.lamp){
      const ink=take.lamp==='amber'?'#ffa74e':take.lamp==='violet'?'#d6a3f5':'#97f2cb';
      rect(59,28,mini?15:77,16,'#2c222f');rect(63,32,7,7,ink);
      if(!mini){c.font='12px Fusion, monospace';c.fillStyle=ink;c.fillText(take.lamp.toUpperCase(),76,40);}
      if(time>=take.bellAt&&time<=take.bellAt+.8)drawBellSign(tools);
    }
    c.restore();
  }
// Pixel stage dressing, refined from the Kiro sketch to preserve floor perspective and transparent edges.
function drawSetRug(p,s,view='dressed'){
 const at=MidnightDirector.rugGeometry(s,view).project;
 const quad=(u0,v0,u1,v1,color)=>p.poly([at(u0,v0),at(u1,v0),at(u1,v1),at(u0,v1)],color);
 quad(0,0,1,1,'#463043');quad(.008,.035,.992,.965,'#b98562');quad(.02,.09,.98,.91,'#67404a');
 quad(.035,.16,.965,.84,'#9d5749');quad(.043,.21,.957,.79,'#775360');
 if(view!=='induction')for(const u of [.23,.5,.77]){p.poly([at(u-.065,.5),at(u,.28),at(u+.065,.5),at(u,.72)],'#cd8c67');p.poly([at(u-.036,.5),at(u,.38),at(u+.036,.5),at(u,.62)],'#80606a')}
 if(view==='induction')drawInductionWeave(p,s.span,at,quad);
 for(let i=0;i<22;i++){const u=.025+i*.045,a=at(u,1),aa=at(u,1.045),b=at(u,0),bb=at(u,-.045);p.line(a[0],a[1],aa[0],aa[1],i%2?'#c09b71':'#8e695a');p.line(b[0],b[1],bb[0],bb[1],'#9a795e')}
}
function drawInductionWeave(p,span,at,quad){
 // The motif and the hem both count boards, including the last half board.
 for(let k=0;k<span;k++){
  const u0=k/span,u1=Math.min(1,(k+1)/span),pad=.04/span;
  if(k>0)quad(u0-pad/2,.24,u0+pad/2,.88,'#a37a70');
  quad(u0+pad,.78,u1-pad,.92,'#d6a679');
  quad(u0+pad,.82,u1-pad,.88,'#f2c991');
  const dx=.24/span;
  if(k+1<=span){
   const u=(k+.5)/span;
   p.poly([at(u-dx,.5),at(u,.25),at(u+dx,.5),at(u,.75)],'#edbb86');
   p.poly([at(u-dx*.49,.5),at(u,.38),at(u+dx*.49,.5),at(u,.62)],'#67404a');
  }else{
   const edge=(k+.25)/span+dx/2;
   p.poly([at(edge-dx,.5),at(edge,.25),at(edge,.75)],'#edbb86');
   p.poly([at(edge-dx*.49,.5),at(edge,.38),at(edge,.62)],'#67404a');
  }
 }
}
  const setLights=new Map();
  const castLayer=document.createElement('canvas');castLayer.width=W;castLayer.height=H;
  function setLight(light){
    const values=[Math.round(light.x*288),Math.round(light.y*40),light.color];
    const key=values.join(':');if(setLights.has(key))return setLights.get(key);
    const floor=document.createElement('canvas'),bounce=document.createElement('canvas');
    floor.width=bounce.width=W;floor.height=bounce.height=H;
    const tint=light.color,{x,y,scale,radius}=MidnightDirector.lightGeometry(light);
    const rgb=[1,3,5].map(i=>parseInt(tint.slice(i,i+2),16)).join(',');
    // An offstage fixture lights surfaces, not a solid triangle of empty air.
    const f=floor.getContext('2d');f.save();f.beginPath();f.rect(0,167,W,60);f.clip();
    f.translate(x,y);f.scale(1,.42);
    const pool=f.createRadialGradient(0,0,0,0,0,radius);
    pool.addColorStop(0,`rgba(${rgb},.88)`);pool.addColorStop(.6,`rgba(${rgb},.72)`);
    pool.addColorStop(.86,`rgba(${rgb},.28)`);pool.addColorStop(1,`rgba(${rgb},0)`);
    f.fillStyle=pool;f.fillRect(-radius,-radius,radius*2,radius*2);f.restore();
    const b=bounce.getContext('2d');b.translate(x,y-28*scale);b.scale(1,1.12);
    const wash=b.createRadialGradient(0,0,0,0,0,radius);wash.addColorStop(0,`rgba(${rgb},.52)`);wash.addColorStop(.6,`rgba(${rgb},.36)`);wash.addColorStop(1,`rgba(${rgb},0)`);
    b.fillStyle=wash;b.fillRect(-radius,-radius,radius*2,radius*2);
    const result={floor,bounce};if(setLights.size>=12)setLights.delete(setLights.keys().next().value);setLights.set(key,result);return result;
  }
  function compositionItemBounds(state,entity){if(MidnightDirector.propIds.includes(entity)){const r=MidnightDirector.propGeometry(entity,state[entity]);return {x:r.x-2,y:r.top+r.height/2-2,width:4,height:4}}if(entity==='rug'){const r=MidnightDirector.rugGeometry(state.rug);return {x:r.x-2,y:r.y-2,width:4,height:4}}const r=entity==='light'?MidnightDirector.lightGeometry(state.light):MidnightDirector.castGeometry(entity,state[entity]);return {x:r.x-2,y:r.y-(entity==='pumpkin'?35:entity==='chair'?20:0)*r.scale-2,width:4,height:4}}
  function composition(canvas,state,time=0,previous=null,progress=1,effects={}){
    let footfall=null;
    const c=canvas.getContext('2d');c.save();c.imageSmoothingEnabled=false;c.scale(canvas.width/W,canvas.height/H);
    const p=painter(c),layers=backdrop('bts');
    c.drawImage(layers.skyline,0,0);drawBats(p,time);c.drawImage(layers.stage,0,0);
    c.fillStyle='rgba(13,10,22,.12)';c.fillRect(0,0,W,H);
    const tween=(a,b)=>a+(b-a)*progress;
    const dressing=e=>Object.fromEntries(Object.keys(state[e]).map(k=>[k,tween((previous?.[e]||state[e])[k],state[e][k])]));
    const entrance=effects.entrance;
    const propPose=id=>entrance?.props[id]||{visible:true,y:0};
    const rug=propPose('rug');if(rug.visible){c.save();c.translate(0,Math.round(rug.y));drawSetRug(p,dressing('rug'),effects.rugView||'dressed');c.restore()}
    const lamp=propPose('chandelier');if(lamp.visible){c.save();c.translate(0,Math.round(lamp.y));drawChandelier(p);c.restore()}
    const oldLight=previous?.light||state.light;
    const tint='#'+[1,3,5].map(i=>Math.round(tween(parseInt(oldLight.color.slice(i,i+2),16),parseInt(state.light.color.slice(i,i+2),16))).toString(16).padStart(2,'0')).join('');
    const light=setLight({x:tween(oldLight.x,state.light.x),y:tween(oldLight.y,state.light.y),color:tint});
    // Illuminate the complete cloth and floor together. Leave enough of the
    // material visible for its weave and floorboards to read through the light.
    c.save();c.globalAlpha*=.72*(entrance?.light??1);c.drawImage(light.floor,0,0);c.restore();
    if(effects.rugView==='induction')drawDepthMarks(p);
    const placeX=x=>96+Math.round(x*288),placeY=y=>177+Math.round(y*40);
    const items=['pumpkin','chair',...MidnightDirector.propIds].filter(entity=>entity!=='pumpkin'||!effects.actor?.hidden).map(entity=>({entity,...(MidnightDirector.propIds.includes(entity)?MidnightDirector.propGeometry(entity,dressing(entity)):MidnightDirector.castGeometry(entity,dressing(entity)))}));
    if(effects.crew){const g=effects.crew;items.push({entity:'ghost',x:g.x+27*g.scale,y:g.y+66*g.scale+.2,width:54*g.scale,scale:g.scale})}
    if(entrance){
      for(const item of items){
        item.enter=propPose(item.entity);
        if(item.entity==='ghost')item.enter={visible:entrance.ghost>0,y:0};
        if(item.entity==='pumpkin'){
          const from=state.pumpkin.facing==='left'?W+65:-65;
          item.entryX=(from-item.x)*(1-entrance.actor);
          item.entryDistance=entrance.actor>0&&entrance.actor<1?Math.abs((item.x-from)*entrance.actor)/item.scale:0;
          item.enter={visible:entrance.actor>0,y:0};
        }
      }
    }
    // At equal foot lines, keep the cast order. A sideways pass must not
    // switch who is in front as the actor crosses a prop's centre.
    items.sort((a,b)=>a.y-b.y);
    // Contact shadows stay on the floor; the wash is clipped to opaque artwork.
    for(const item of items){const {entity,x,y,width,scale}=item;if(item.enter&&!item.enter.visible)continue;
      c.save();c.globalAlpha*=entity==='ghost'?(entrance?.ghost??1):Math.max(0,1-Math.abs(item.enter?.y||0)/100);
      p.oval(x+(item.entryX||0),y,MidnightDirector.propIds.includes(entity)?width*.42:(entity==='pumpkin'?13:17)*scale,Math.max(1,2*scale),'#67404a');c.restore();}
    const cast=castLayer.getContext('2d'),ink=painter(cast);cast.imageSmoothingEnabled=false;
    // The side drapes end on the 191px floor line. Cast in front of that
    // line pass in front of the fabric; rear crossings remain occluded.
    for(const front of [false,true]){
    if(front)c.drawImage(layers.foreground,0,0);
    cast.clearRect(0,0,W,H);
    for(const item of items.filter(item=>(item.y>191)===front)){const {entity,x,y}=item;if(item.enter&&!item.enter.visible)continue;cast.save();cast.translate(Math.round(item.entryX||0),Math.round(item.enter?.y||0));
      if(entity==='ghost'){const g=effects.crew;cast.save();cast.globalAlpha*=(effects.ghostOpacity??1)*(entrance?.ghost??1);if(g.angle)leanGhost(cast,g.x,g.y,3*g.scale,time,g.pose,g.angle);else crewGhost(ink,g.x,g.y,3*g.scale,time,g.pose);cast.restore()}
      if(MidnightDirector.propIds.includes(entity))cast.drawImage(pumpkinProp(entity),item.left,item.top,item.width,item.height);
      if(entity==='pumpkin'){
        cast.save();cast.translate(x,y);cast.scale(item.scale,item.scale);cast.translate(-x,-181);
        const start=previous?placeX(previous.pumpkin.x):x,startY=previous?placeY(previous.pumpkin.y):y;
        const distance=Math.hypot(x-start,(y-startY)*1.7)/item.scale,facing=previous&&progress<.5?previous.pumpkin.facing:state.pumpkin.facing;
        const step=drawPumpkinActor(cast,x,item.entryDistance??effects.actor?.distance??(progress<1?distance:0),facing==='left',time,false);
        const stageX=x+(item.entryX||0);
        if(stageX>=0&&stageX<=W)footfall=step;
        cast.restore();
      }
      // Blit one opaque native sprite. Scaling individual pixel rectangles
      // antialiases their edges and lets floor colors show through the seams.
      if(entity==='chair')cast.drawImage(chairImage(),item.left,item.top,item.width,item.height);cast.restore();
    }
    cast.save();cast.globalCompositeOperation='source-atop';cast.globalAlpha*=entrance?.light??1;cast.drawImage(light.bounce,0,0);cast.restore();
    c.drawImage(castLayer,0,0);
    }
    if(entrance&&effects.crew&&entrance.ghost>0&&entrance.ghost<1){
      const g=effects.crew,amount=entrance.ghost;c.save();c.globalAlpha=1-amount;
      for(let i=0;i<14;i++){const a=i*2.399,timeAngle=a+time*1.5,r=(1-amount)*25*g.scale;p.rect(g.x+27*g.scale+Math.cos(timeAngle)*r,g.y+33*g.scale+Math.sin(timeAngle)*r,2,2,'#fff5dc')}c.restore();
    }
    // The operator remains outside the playable floor and never affects its score.
    c.save();if(!effects.crew){c.globalAlpha*=effects.ghostOpacity??1;p.oval(439,224,17,2,'#67404a');crewGhost(p,412,161,3,time,'idle')}
    c.restore();
    c.restore();
    return footfall;
  }
  // Screen test uses the exact in-game gait and painter, at a fixed anchor so
  // the close-up can show the complete cycle without curtains or other actors.
  function pumpkinWalk(canvas,time,left=false){
    const c=canvas.getContext('2d');c.save();c.imageSmoothingEnabled=false;c.scale(canvas.width/W,canvas.height/H);
    const layers=backdrop('studio');c.drawImage(layers.skyline,0,0);drawBats(painter(c),time);c.drawImage(layers.stage,0,0);
    drawPumpkinActor(c,240,1+Math.max(0,time)*40,left,time);
    c.drawImage(layers.foreground,0,0);
    for(const mark of floorPumpkinMarks)drawFloorPumpkin(painter(c),...mark);
    c.restore();
    return {x:left?196:204,y:95,width:80,height:88};
  }
  return {draw,portrait,ready,composition,ghostBounds,compositionGhostBounds,compositionItemBounds,pumpkinWalk};
})();
