

(() => {

  'use strict';

  const {items, levels} = window.ScaleGameData;

  const $ = id => document.getElementById(id);

  const icon = id => '<svg aria-hidden="true"><use href="#i-' + id + '"/></svg>';

  const board = $('board'), layer = $('pieces'), palette = $('palette'), panel = $('panel');

  const {BoxFit, GravityBox, TargetFrame} = window;
  let physics = null, tick = 0, lastFrame = 0, elapsed = 0;

  function updateFinish() {
    $('finish').disabled = !pieces.length || !!physics || !!gesture;
    $('finish').firstChild.nodeValue = physics ? '等待停稳' : '完成拼搭';
  }

  // Only step while the work area is visible. Grip/rotation previews are
  // reversible, so they leave the entire previous physics state untouched.
  function animate(now) {
    tick = 0;
    if (!physics) return;
    if (gesture || panel.open || gameRoot.hidden || exhibit.hidden || document.hidden) {
      lastFrame = 0;
      return;
    }
    elapsed += lastFrame ? Math.min((now - lastFrame)/1000, .065) : GravityBox.dt;
    lastFrame = now;
    while (elapsed >= GravityBox.dt) {
      elapsed -= GravityBox.dt;
      if (!physics.step()) {
        physics = null;
        updateFinish();
        break;
      }
    }
    positionPieces();
    if (physics) tick = requestAnimationFrame(animate);
  }

  function resume() {
    if (physics && !tick) tick = requestAnimationFrame(animate);
  }

  function simulate() {
    physics = pieces.length ? GravityBox.create(target(), pieces, TargetFrame.impact) : null;
    lastFrame = elapsed = 0;
    updateFinish();
    resume();
  }

  panel.addEventListener('close',resume);
  document.addEventListener('visibilitychange',()=>{lastFrame=0;resume();});

  let stage = 0, pieces = [], serial = 0, selected = null, results = [];

  let history = [], gesture = null, pixels = 1;

  let view={w:0,h:0,hit:36,stage:-1};
  let gameStarted = false, snapshots = [];
  const gameRoot = $('game'), exhibit = $('exhibit');

  function showPoster() {
    if (gesture) endGesture({pointerId:gesture.pid},true);
    closePanel();
    window.ExhibitComparison.close();
    $('poster').hidden = false;
    gameRoot.hidden = true;
    exhibit.dataset.scene = 'idle';
    $('start-label').textContent = gameStarted ? '继续拼搭' : '开始拼搭';
  }

  function enterGame() {
    $('poster').hidden = true;
    gameRoot.hidden = false;
    exhibit.dataset.scene = 'game';
    if (!gameStarted) { gameStarted = true; restartGame(); }
    else { layout(); shelfState(); resume(); }
  }

  function compare(snapshot, origin) {
    closePanel();
    gameRoot.hidden = true;
    exhibit.dataset.scene = 'comparison';
    window.ExhibitComparison.open({
      ...snapshot,
      onClose() {
        gameRoot.hidden = false;
        exhibit.dataset.scene = 'game';
        layout(); shelfState();
        panel.showModal();
        origin?.focus({preventScroll:true});
      }
    });
  }

  // The goal itself becomes the next level's required piece.
  function carryTransition(item, from) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const piece = layer.querySelector('.piece.required');
    if (!piece) return;
    const r = piece.getBoundingClientRect();
    const img = new Image();
    img.src = item.image;
    img.className = 'stage-transition';
    Object.assign(img.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
    document.body.append(img);
    piece.style.visibility = 'hidden';
    const animation = img.animate([
      {transform:'translate('+(from.left-r.left)+'px,'+(from.top-r.top)+'px) scale('+from.width/r.width+','+from.height/r.height+')'},
      {transform:'none'}
    ],{duration:620,easing:'cubic-bezier(.22,.75,.2,1)',transformOrigin:'0 0'});
    img.style.transformOrigin='0 0';
    const finish = () => { img.remove(); piece.style.removeProperty('visibility'); };
    animation.onfinish = finish;
    animation.oncancel = finish;
  }


  let suppressHandleClick = false;

  const level = () => levels[stage], target = () => items[level().target];

  const itemOf = p => items[p.id];

  const copy = a => a.map(p => ({...p}));

  const fmt = n => Number(n.toFixed(3)).toString();

  const pad = n => String(n).padStart(2, '0');

  function dimensions(item) {

    const unit = Math.max(item.w,item.h)>=1000?'m':'cm', k=unit==='m'?1000:10;

    return (item.shape==='circle'?'Ø '+fmt(item.w/k):fmt(item.w/k)+' × '+fmt(item.h/k))+' '+unit;

  }

  const selectedPiece = () => pieces.find(p => p.uid === selected);

  const announce = s => { $('status').textContent=s; };

  let noticeTimer;

  function notice(message,temporary=true){

    const el=$('boardNotice');

    clearTimeout(noticeTimer);el.textContent=message;el.hidden=!message;

    if(message && temporary){announce(message);noticeTimer=setTimeout(()=>{el.hidden=true;},1800);}

  }

  function makePiece(id,x=0,y=0,required=false) { return {uid:++serial,id,x,y,angle:0,required}; }

  function beginStage(n) {

    stage=n; pieces=[]; history=[]; selected=null;physics=null;notice('');

    if(level().required) {

      const obj=items[level().required], t=target();

      // Rest the carried item on the left, leaving the drop zone clear.
      const y = t.shape==='circle'
        ? Math.sqrt((t.w/2)**2-(obj.w/2)**2)-obj.h/2-.05
        : (t.h-obj.h)/2;
      pieces.push(makePiece(obj.id,t.shape==='circle'?0:(obj.w-t.w)/2,y,true));

    }

  }

  function restartGame() {

    if(gesture)endGesture({pointerId:gesture.pid},true);

    closePanel();results=[];snapshots=[];serial=0;

    beginStage(0);redrawStage();

  }

  function remember(before=pieces) {

    history.push({pieces:copy(before), moving:!!physics});
    if(history.length>60) history.shift();
    $('undo').disabled=false;

  }

  function undo() {

    if(!history.length || gesture) return;

    const snapshot=history.pop();
    pieces=snapshot.pieces;selected=null;physics=null;notice('');drawPieces();
    if(snapshot.moving)simulate();
    announce('已撤销');

  }

  function boardSize(){return {w:board.clientWidth,h:board.clientHeight};}

  function clip(v,a,b){return b>=a?Math.max(a,Math.min(b,v)):0;}

  function layout() {
    const {w,h}=boardSize(), hit=selectionHitSize();
    if(w<1 || h<1)return;
    if(gesture && (view.w!==w || view.h!==h))endGesture({pointerId:gesture.pid},true);
    view={w,h,hit,stage};
    pixels=TargetFrame.layout(target(),w,h,hit);
    positionPieces();
  }

  function screenPosition(p) {

    const {w,h}=view, m=itemOf(p);

    return {cx:w/2+p.x*pixels,cy:h/2+p.y*pixels,w:m.w*pixels,h:m.h*pixels};

  }

  function placeElement(el,p) {

    const {cx,cy,w,h}=screenPosition(p);

    Object.assign(el.style,{width:w+'px',height:h+'px',left:cx+'px',top:cy+'px',transform:'translate(-50%,-50%) rotate('+p.angle+'deg)'});

  }

  function positionPieces() {

    for(let i=0;i<pieces.length;i++) {
      const el=layer.children[i];
      if(el && Number(el.dataset.uid)===pieces[i].uid)placeElement(el,pieces[i]);
    }

    if(!physics || gesture || !$('selectionTools').hidden)updateSelection();

  }

  // One local rectangle defines both the border and its three control centers.

  // Its minimum side is one hit target so controls cannot overlap on a tiny item.

  function selectionHitSize() {

    return parseFloat(getComputedStyle($('selectionTools')).getPropertyValue('--handle-hit'));

  }

  function selectionFrameSize(p, scale, hit=selectionHitSize()) {

    const obj=itemOf(p);

    return {w:Math.max(obj.w*scale+4,hit),h:Math.max(obj.h*scale+4,hit),hit};

  }

  function placeHandles(handles,frame,cx,cy,angle) {

    const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a),r=frame.hit/2;

    const corners=handles.map(([el,i,j])=>{

      const x=i*frame.w/2,y=j*frame.h/2;

      return {el,x:cx+x*c-y*s,y:cy+x*s+y*c};

    });

    const positions=corners.map(pt=>({x:clip(pt.x,r,view.w-r),y:clip(pt.y,r,view.h-r)}));

    // For a tiny piece at the edge, shift the handles together if clamping

    // them individually would put two controls on top of each other.

    if(positions.some((p,i)=>positions.slice(0,i).some(q=>Math.hypot(p.x-q.x,p.y-q.y)<frame.hit-.01))){

      const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y);

      const dx=clip(0,r-Math.min(...xs),view.w-r-Math.max(...xs));

      const dy=clip(0,r-Math.min(...ys),view.h-r-Math.max(...ys));

      corners.forEach((p,i)=>{positions[i]={x:p.x+dx,y:p.y+dy};});

    }

    // Keep the object's centre available as a grip, even for a coin in

    // a board corner where the nearest handle would otherwise cover it.

    const grip=r+3;

    if(positions.some(p=>Math.hypot(p.x-cx,p.y-cy)<grip)){

      // Try the nearest horizontal or vertical shift at which each handle

      // clears the grip, keeping the controls as close to the frame as possible.

      const offsets=[];

      for(const {x,y} of positions){

        const dx=cx-x,dy=cy-y;

        if(Math.abs(dy)<grip){

          const gap=Math.sqrt(grip*grip-dy*dy);

          offsets.push([dx-gap,0],[dx+gap,0]);

        }

        if(Math.abs(dx)<grip){

          const gap=Math.sqrt(grip*grip-dx*dx);

          offsets.push([0,dy-gap],[0,dy+gap]);

        }

      }

      const shift=offsets.filter(([dx,dy])=>positions.every(p=>{

        const x=p.x+dx,y=p.y+dy;

        return x>=r && x<=view.w-r && y>=r && y<=view.h-r && Math.hypot(x-cx,y-cy)>=grip-.001;

      }))

        .sort(([x,y],[u,v])=>Math.hypot(x,y)-Math.hypot(u,v))[0];

      if(shift)for(const p of positions){p.x+=shift[0];p.y+=shift[1];}

    }

    corners.forEach(({el},i)=>{

      const x=positions[i].x-cx,y=positions[i].y-cy;

      el.style.left=(frame.w/2+x*c+y*s)+'px';

      el.style.top=(frame.h/2-x*s+y*c)+'px';

    });

  }

  function updateSelection() {

    const p=selectedPiece(), tools=$('selectionTools');

    for(const el of layer.children) {

      const sel=+el.dataset.uid===selected;

      el.classList.toggle('selected',sel);

      el.setAttribute('aria-pressed',String(sel));

    }

    tools.hidden=!p || !!(gesture && !gesture.p) || !!(physics && !gesture);

    if(tools.hidden)return;

    const {cx,cy}=screenPosition(p), frame=selectionFrameSize(p,pixels,view.hit);

    Object.assign(tools.style,{left:cx+'px',top:cy+'px',width:frame.w+'px',height:frame.h+'px',

      transform:'translate(-50%,-50%) rotate('+p.angle+'deg)'});

    tools.style.setProperty('--handle-angle',-p.angle+'deg');

    const remove=$('remove'), rotateHandle=$('rotate'), duplicate=$('duplicate');

    remove.disabled=!!p.required;

    const removeTitle=p.required?'上一关必选物件，须保留':'删除选中物件';

    remove.title=removeTitle;remove.setAttribute('aria-label',removeTitle);

    placeHandles([[remove,1,-1],[rotateHandle,1,1],[duplicate,-1,1]],frame,cx,cy,p.angle);

  }

  function physicalImage(obj) {

    const img=new Image();

    img.src=obj.image;img.alt='';img.draggable=false;

    img.style.setProperty('--art-x',obj.artScaleX??'');

    img.style.setProperty('--art-y',obj.artScaleY??'');

    return img;

  }

  function drawPieces() {

    const fragment=document.createDocumentFragment();

    for(const p of pieces) {

      const obj=itemOf(p), el=document.createElement('button');

      el.type='button';el.className='piece'+(obj.shape==='circle'?' round':'')+(p.required?' required':'');el.dataset.uid=p.uid;

      el.setAttribute('aria-label',obj.name+(p.required?'，上一关必选物件':''));

      placeElement(el,p);

      el.append(physicalImage(obj));

      if(p.required){const pin=document.createElement('span');pin.className='pin';pin.innerHTML=icon('lock');el.append(pin);}

      el.addEventListener('click',e=>{if(e.detail===0){selected=p.uid;updateSelection();}});

      fragment.append(el);

    }

    layer.replaceChildren(fragment);

    updateFinish();$('undo').disabled=!history.length;

    $('emptyHint').hidden=pieces.length>0;updateSelection();

  }

  function redrawStage() {

    const t=target();
    $('emptyHint').textContent='拖入物件，松手让它落下';
    $('targetName').textContent=t.name;$('targetDim').textContent=dimensions(t);

    $('targetView').textContent=t.view.split('·').pop().trim();$('targetImage').src=t.image;

    $('levelNumber').textContent=pad(stage+1);$('levelTotal').textContent=pad(levels.length);

    $('segments').innerHTML=levels.map((_,i)=>'<i class="'+(i===stage?'current':i<stage?'done':'')+'"></i>').join('');

    palette.replaceChildren();

    palette.style.setProperty('--card-share',100/Math.min(7.5,level().options.length-.5)+'%');

    for(const id of level().options) {

      const obj=items[id],card=document.createElement('button');card.type='button';card.className='card';card.dataset.id=id;

      card.title=obj.name+' · '+dimensions(obj)+' · '+obj.view;card.setAttribute('aria-label','添加'+obj.name+'，'+dimensions(obj));

      const art=document.createElement('span');art.className='card-art';

      const im=new Image();im.src=obj.image;im.alt='';im.draggable=false;art.append(im);

      const name=document.createElement('span');name.className='card-name';name.textContent=obj.name;

      const dims=document.createElement('span');dims.className='card-size';dims.textContent=dimensions(obj);

      if (!BoxFit.find(t,{id,x:0,y:0,angle:0},[])) {
        card.classList.add('oversize');
        card.title+=' · 超出本关尺寸';
        card.setAttribute('aria-label',card.getAttribute('aria-label')+'，超出本关尺寸');
      }
      card.append(art,name,dims);

      if(id===level().required){const carry=document.createElement('span');carry.className='carry';carry.textContent='上一关';card.append(carry);}

      card.addEventListener('click',e=>{if(e.detail===0 && !gesture)addPiece(id);});

      palette.append(card);

    }

    palette.scrollLeft=0;layout();drawPieces();requestAnimationFrame(shelfState);

  }

  function world(clientX,clientY) {

    const r=board.getBoundingClientRect();

    return {x:(clientX-r.left-r.width/2)/pixels,y:(clientY-r.top-r.height/2)/pixels};

  }

  function inBoard(x,y){const r=board.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;}

  const normalizedAngle = a => ((a%360)+360)%360;

  function failDrop(id) {
    const large = palette.querySelector('[data-id="'+id+'"]')?.classList.contains('oversize');
    notice(large ? items[id].name+'超出目标尺寸，换一件试试' : '这里放不下，试试挪开其他物件');
  }

  function put(p,pose,velocity) {
    Object.assign(p,pose,{vx:0,vy:0,spin:0},velocity);
  }

  function addPiece(id,pose,velocity) {
    const p=makePiece(id);
    if(pose===undefined)pose=BoxFit.find(target(),p,pieces);
    if(!pose){failDrop(id);updateSelection();return;}
    remember();put(p,pose,velocity);pieces.push(p);selected=p.uid;notice('');
    simulate();drawPieces();announce('已添加'+items[id].name);
    layer.querySelector('[data-uid="'+p.uid+'"]').focus({preventScroll:true});
  }

  function duplicateSelected() {
    const p=selectedPiece();if(!p||gesture)return;
    addPiece(p.id,BoxFit.find(target(),{...p,uid:null},pieces));
  }

  function moveTo(p,destination) {
    const pose=BoxFit.find(target(),{...p,...destination},pieces,'drag');
    if(!pose)return false;
    put(p,pose);
    return true;
  }

  function turnBy(p,delta) {
    const angle=normalizedAngle(p.angle+delta);
    const pose=BoxFit.find(target(),{...p,angle},pieces,'turn');
    if(!pose)return false;
    put(p,pose);
    return true;
  }

  function startRotation(e) {

    const p=selectedPiece();

    if(!p||gesture||panel.open||e.button!==0||!e.isPrimary)return;

    e.preventDefault();

    const box=board.getBoundingClientRect(), {cx,cy}=screenPosition(p);

    const x=box.left+cx, y=box.top+cy;

    gesture={mode:'turnPending',pid:e.pointerId,p,capture:e.currentTarget,before:copy(pieces),

      startX:e.clientX,startY:e.clientY,cx:x,cy:y,startAngle:p.angle,originX:p.x,originY:p.y,

      heading:Math.atan2(e.clientY-y,e.clientX-x),threshold:e.pointerType==='touch'?7:4};

    e.currentTarget.focus({preventScroll:true});

    try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}

  }

  function startCornerAction(e) {

    const p=selectedPiece(), button=e.currentTarget;

    if(!p||gesture||panel.open||button.disabled||e.button!==0||!e.isPrimary)return;

    e.preventDefault();button.focus({preventScroll:true});

    gesture={mode:'cornerAction',pid:e.pointerId,p,capture:button,

      startX:e.clientX,startY:e.clientY,threshold:e.pointerType==='touch'?9:5,moved:false};

    try{button.setPointerCapture(e.pointerId);}catch{}

  }

  function moveRotation(e,g) {

    if(g.mode==='turnPending') {

      if(Math.hypot(e.clientX-g.startX,e.clientY-g.startY)<g.threshold)return;

      g.mode='turn';

    }

    if(e.cancelable)e.preventDefault();

    const dx=e.clientX-g.cx,dy=e.clientY-g.cy;

    if(Math.hypot(dx,dy)<3)return;

    const heading=Math.atan2(dy,dx);

    const delta=normalizedAngle((heading-g.heading)*180/Math.PI+180)-180;

    if(turnBy(g.p,delta))g.heading=heading;

    positionPieces();

  }

  function endRotation(g) {

    const tapped=g.mode==='turnPending';

    if(tapped && !turnBy(g.p,90))notice('空间不足，无法旋转');

    const delta=Math.abs(normalizedAngle(g.p.angle-g.startAngle+180)-180);

    if(delta<.000001 && Math.hypot(g.p.x-g.originX,g.p.y-g.originY)<1e-8){positionPieces();return;}

    remember(g.before);showRotation(g.p);

  }

  function showRotation(p) {

    simulate();positionPieces();

    announce('旋转至'+Number(p.angle.toFixed(1))+'度');

  }

  function startGesture(e,id,p,capture=e.currentTarget) {

    if(e.button!==0||!e.isPrimary||gesture||panel.open)return;

    e.preventDefault();

    gesture={pid:e.pointerId,startX:e.clientX,startY:e.clientY,id,p,before:p?copy(pieces):null,

      lastX:e.clientX,lastY:e.clientY,lastTime:e.timeStamp,startScroll:palette.scrollLeft,

      mode:'pending',preview:null,capture};

    if(p){selected=p.uid;capture.focus({preventScroll:true});updateSelection();}

    try{capture.setPointerCapture(e.pointerId);}catch{}

  }

  const shelf=palette.closest('.shelf');

  shelf.addEventListener('pointerdown',e=>{

    if(e.target.closest('.scroll-controls, #finish'))return;

    if(e.target===palette && e.clientY>=palette.getBoundingClientRect().top+palette.clientHeight)return;

    startGesture(e,e.target.closest('.card')?.dataset.id);

  });

  // Piece and shelf drags already handle their own movement. A native fling

  // from the same finger can consume the next tap on Finish or Undo.

  document.querySelector('.app').addEventListener('touchmove',e=>{

    if(gesture && e.touches.length===1 && e.cancelable)e.preventDefault();

  },{passive:false});

  function moveGesture(e) {

    const g=gesture;if(!g||e.pointerId!==g.pid)return;

    if(g.mode==='cornerAction'){

      if(Math.hypot(e.clientX-g.startX,e.clientY-g.startY)>g.threshold)g.moved=true;

      return;

    }

    if(g.mode==='turnPending'||g.mode==='turn'){moveRotation(e,g);return;}

    const across=e.clientX-g.startX,rise=g.startY-e.clientY;

    if(g.mode==='pending'){

      if(Math.max(Math.abs(across),Math.abs(rise))<(g.p?4:8))return;

      if(g.p)g.mode='move';

      else if(g.id && rise>=8 && rise>=Math.abs(across)*.65)g.mode='place';

      else if(Math.abs(across)>=Math.abs(rise))g.mode='scroll';

      else g.mode='ignore';

    }

    // A diagonal drag can start horizontally; crossing into the board makes the drop unambiguous.

    if(g.mode==='scroll' && g.id && rise>32 && inBoard(e.clientX,e.clientY)) {

      g.mode='place';palette.scrollLeft=g.startScroll;

    }

    if(e.cancelable)e.preventDefault();

    if(g.mode==='scroll'){

      shelf.classList.add('scrolling');palette.scrollLeft=g.startScroll-across;

    }else if(g.mode==='move'||g.mode==='place'){
      shelf.classList.remove('scrolling');
      const x=e.clientX,y=e.clientY;
      const dx=(x-g.lastX)/pixels,dy=(y-g.lastY)/pixels;
      const ms=Math.max(8,e.timeStamp-g.lastTime);
      if(dx || dy) {
        // Limit release speed to 1.6 box heights per second on all displays.
        const k=Math.min(360/ms,1.6*target().h/Math.hypot(dx,dy));
        g.velocity={vx:dx*k,vy:dy*k};g.lastTime=e.timeStamp;
      }
      g.lastX=x;g.lastY=y;
      if(g.p) {
        const start=g.before.find(q=>q.uid===g.p.uid);
        const desired={x:start.x+across/pixels,y:start.y-rise/pixels};
        g.valid=moveTo(g.p,desired);
        g.capture.classList.toggle('invalid',!g.valid);
        positionPieces();
      }else{
        if(!g.preview){
          g.preview=physicalImage(items[g.id]);g.preview.className='drag-preview';
          g.preview.classList.toggle('round',items[g.id].shape==='circle');
          Object.assign(g.preview.style,{width:items[g.id].w*pixels+'px',height:items[g.id].h*pixels+'px'});
          document.body.append(g.preview);
          $('emptyHint').hidden=true;
        }
        const pt=world(x,y);
        g.pose=inBoard(x,y)?BoxFit.find(target(),{id:g.id,...pt,angle:0},pieces,'drag'):null;
        const rect=board.getBoundingClientRect(),pose=g.pose||pt;
        g.preview.classList.toggle('invalid',!g.pose);
        g.preview.style.setProperty('--pose',(pose.angle||0)+'deg');
        Object.assign(g.preview.style,{
          left:(rect.left+rect.width/2+pose.x*pixels)+'px',
          top:(rect.top+rect.height/2+pose.y*pixels)+'px'
        });
      }
    }
  }

  function endGesture(e,cancel=false) {

    const g=gesture;if(!g||e.pointerId!==g.pid)return;

    if(!cancel)moveGesture(e);

    if(g.mode==='turnPending'||g.mode==='turn'||g.mode==='cornerAction')suppressHandleClick=true;

    gesture=null;g.preview?.remove();shelf.classList.remove('scrolling');notice('');
    g.capture.classList.remove('invalid');
    $('emptyHint').hidden=pieces.length>0;
    updateFinish();resume();

    if(g.capture.hasPointerCapture(g.pid))g.capture.releasePointerCapture(g.pid);

    if(cancel || (g.mode==='move' && !g.valid)){
      if(g.mode==='turn'||g.mode==='move'){
        Object.assign(g.p,{vx:0,vy:0,spin:0},g.before.find(q=>q.uid===g.p.uid));
        positionPieces();
        if(!cancel)failDrop(g.id);
      }else updateSelection();
      return;
    }

    if(g.mode==='turnPending'||g.mode==='turn'){endRotation(g);return;}

    if(g.mode==='cornerAction'){

      if(!g.moved){if(g.capture.id==='remove')removeSelected();else duplicateSelected();}

      return;

    }

    const velocity=e.timeStamp-g.lastTime<75?g.velocity:null;
    if(g.p){
      if(g.mode==='move'){
        remember(g.before);
        put(g.p,{},velocity);simulate();
      }
      selected=g.p.uid;positionPieces();
    }else if(g.id && (g.mode==='pending' || g.mode==='place' && inBoard(e.clientX,e.clientY))){
      addPiece(g.id,g.mode==='place'?g.pose:undefined,velocity);
    }else updateSelection();
  }

  function rotate(angle) {

    const p=selectedPiece();if(!p||gesture)return;

    const before=copy(pieces);

    if(turnBy(p,angle)){remember(before);showRotation(p);}else notice('空间不足，无法旋转');

  }

  function removeSelected(){const p=selectedPiece();if(!p||p.required||gesture)return;remember();pieces=pieces.filter(q=>q.uid!==p.uid);selected=null;simulate();drawPieces();}

  function clearSelection() {

    if(selected===null)return;

    const focused=document.activeElement;

    selected=null;updateSelection();

    if(layer.contains(focused) || $('selectionTools').contains(focused))focused.blur();

  }

  // Use the actual pointer position for touch as well as mouse. A browser

  // may retarget a tap in empty space to a nearby small button.

  document.addEventListener('pointerdown',e=>{

    if(gameRoot.hidden || exhibit.hidden || gesture || panel.open || e.button!==0 || !e.isPrimary)return;

    const hit=document.elementFromPoint(e.clientX,e.clientY);

    if(!hit)return;

    if(board.contains(hit)){

      if(hit.closest('.sel-tools button'))return;

      const el=hit.closest('.piece');

      if(el){

        const p=pieces.find(q=>q.uid===Number(el.dataset.uid));

        if(p)startGesture(e,p.id,p,el);

        return;

      }

    }else if(hit.closest('button, a, input, select, textarea'))return;

    clearSelection();

  },true);

  window.addEventListener('pointermove',moveGesture,{passive:false});

  // Touch browsers can dispatch the compatibility click to whatever handle now

  // occupies the release point. Consume this interaction before it reaches that handle.

  window.addEventListener('pointerdown',()=>{suppressHandleClick=false;},true);

  window.addEventListener('click',e=>{

    if(!suppressHandleClick || (!e.detail && !e.pointerType))return;

    suppressHandleClick=false;e.preventDefault();e.stopImmediatePropagation();

  },true);

  window.addEventListener('pointerup',e=>endGesture(e));window.addEventListener('pointercancel',e=>endGesture(e,true));

  document.addEventListener('lostpointercapture',e=>{if(gesture?.capture===e.target)endGesture(e,true);});

  window.addEventListener('blur',()=>{if(gesture)endGesture({pointerId:gesture.pid},true);});

  $('rotate').addEventListener('pointerdown',startRotation);

  // A real pointer tap is handled on release. Keyboard and assistive clicks have detail zero.

  $('rotate').onclick=e=>{if(e.detail===0)rotate(90);};

  for(const [button,action] of [[$('duplicate'),duplicateSelected],[$('remove'),removeSelected]]){

    button.addEventListener('pointerdown',startCornerAction);

    button.onclick=e=>{if(e.detail===0)action();};

  }

  $('undo').onclick=undo;

  window.addEventListener('keydown',e=>{

    if(gameRoot.hidden || exhibit.hidden || panel.open)return;

    if(gesture){if(e.key==='Escape'){e.preventDefault();endGesture({pointerId:gesture.pid},true);}return;}

    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();return;}

    if(e.key==='Escape'){clearSelection();return;}

    if(palette.contains(e.target) && ['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){

      e.preventDefault();

      const cards=Array.from(palette.children),index=cards.indexOf(e.target);

      const next=e.key==='Home'?0:e.key==='End'?cards.length-1:index+(e.key==='ArrowRight'?1:-1);

      cards[clip(next,0,cards.length-1)]?.focus();return;

    }

    const p=selectedPiece();if(!p||e.ctrlKey||e.metaKey||e.altKey)return;

    if(e.key.toLowerCase()==='r'){e.preventDefault();rotate(e.shiftKey?-90:90);}

    if(e.code==='BracketLeft'||e.code==='BracketRight'){e.preventDefault();rotate(e.code==='BracketLeft'?-15:15);}

    if(['Delete','Backspace'].includes(e.key)){e.preventDefault();removeSelected();}

    const v={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];

    if(v){

      e.preventDefault();const before=copy(pieces),step=e.shiftKey?10:1;

      if(moveTo(p,{x:p.x+step*v[0],y:p.y+step*v[1]})){if(!e.repeat)remember(before);simulate();positionPieces();}

    }

  });

  function shelfState(){const max=palette.scrollWidth-palette.clientWidth;document.querySelector('.scroll-controls').hidden=max<=2;$('shelfBack').disabled=palette.scrollLeft<=1;$('shelfForward').disabled=palette.scrollLeft>=max-2;}

  $('shelfBack').onclick=()=>palette.scrollBy({left:-palette.clientWidth*.75,behavior:'smooth'});

  $('shelfForward').onclick=()=>palette.scrollBy({left:palette.clientWidth*.75,behavior:'smooth'});palette.addEventListener('scroll',shelfState);

  function drawComparison(svg, goal, assembly, measurements) {

    const mine=measurements.assembly, actual=measurements.target;

    const swapped=(mine.width>=mine.height)!==(actual.width>=actual.height);

    const outline={w:swapped?actual.height:actual.width,h:swapped?actual.width:actual.height,shape:goal.shape};

    const w=Math.max(mine.width,outline.w),h=Math.max(mine.height,outline.h);

    const margin=Math.max(w,h)*.08;

    svg.setAttribute('viewBox',[-w/2-margin,-h/2-margin,w+2*margin,h+2*margin].join(' '));

    function node(tag,attributes,parent=svg) {

      const el=document.createElementNS('http://www.w3.org/2000/svg',tag);

      for(const [key,value] of Object.entries(attributes))el.setAttribute(key,value);

      parent.append(el);return el;

    }

    function shape(obj,attributes,parent=svg) {

      if(obj.shape==='circle'||obj.shape==='ellipse'){

        return node('ellipse',{cx:0,cy:0,rx:obj.w/2,ry:obj.h/2,...attributes},parent);

      }

      return node('rect',{x:-obj.w/2,y:-obj.h/2,width:obj.w,height:obj.h,...attributes},parent);

    }

    node('title',{}).textContent='你的拼搭与'+goal.name+'按相同尺寸比例叠放对比';

    shape(outline,{class:'comparison-target-fill'});

    const defs=node('defs',{});

    const angle=(goal.angle||0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);

    for(const [i,p] of assembly.entries()){

      const x=p.x-mine.x,y=p.y-mine.y;

      const group=node('g',{class:'comparison-piece',transform:'translate('+(x*c+y*s)+' '+(y*c-x*s)+') rotate('+(p.angle-(goal.angle||0))+')'});

      const clipId='comparison-clip-'+i;

      const clipping=node('clipPath',{id:clipId},defs);

      shape(p,{},clipping);

      const imageWidth=p.w*(p.artScaleX??1.0625),imageHeight=p.h*(p.artScaleY??1.0625);

      node('image',{href:p.image,x:-imageWidth/2,y:-imageHeight/2,width:imageWidth,height:imageHeight,

        preserveAspectRatio:'none','clip-path':'url(#'+clipId+')'},group);

      shape(p,{class:'comparison-piece-edge','vector-effect':'non-scaling-stroke'},group);

    }

    shape(outline,{class:'comparison-target','vector-effect':'non-scaling-stroke'});

  }

  function comparisonRows(measurements) {

    const mine=measurements.assembly,actual=measurements.target;

    const metres=Math.max(mine.width,mine.height,actual.width,actual.height)>=1000;

    const lengthDivisor=metres?1000:10,lengthUnit=metres?'m':'cm';

    const squareMetres=Math.max(mine.area,actual.area)>=1e6;

    const rows=[

      ['长边',Math.max(mine.width,mine.height),Math.max(actual.width,actual.height),lengthDivisor,lengthUnit],

      ['短边',Math.min(mine.width,mine.height),Math.min(actual.width,actual.height),lengthDivisor,lengthUnit],

      ['面积',mine.area,actual.area,squareMetres?1e6:100,squareMetres?'m²':'cm²']

    ];

    return rows.map(([label,value,reference,divisor,unit])=>{

      const difference=100*(value/reference-1),equal=Math.abs(difference)<.05;

      const delta=equal?'0%':(difference>0?'+':'−')+Number(Math.abs(difference).toFixed(1))+'%';

      return '<tr><th scope="row">'+label+'</th><td>'+Number((value/divisor).toFixed(2))+' '+unit+

        '</td><td>'+Number((reference/divisor).toFixed(2))+' '+unit+'</td><td class="'+(equal?'match':'difference')+'">'+delta+'</td></tr>';

    }).join('');

  }

  function show(html,wide=false) {

    $('panelContent').innerHTML=html;

    panel.classList.toggle('score-panel',wide);

    if(!panel.open)panel.showModal();

  }

  function closePanel(){panel.close();}

  const percent=n=>Number(n).toFixed(1)+'%';

  $('help').setAttribute('aria-label','查看玩法');

  $('help').onclick=()=>{

    show('<h2 id="panelTitle">怎么玩</h2><ol class="how"><li>把物件拖进目标框，松手让它落下。也可以点击物件，自动从上方投放。物件会碰撞、滚动和堆叠，红色轮廓表示这里放不下。</li><li>点物件选中，拖住图片移动，点空白处取消选中。选框左下角的「+1」可复制，右上角的「×」可删除。拖动右下角可自由旋转，轻点可转 90°。物件尺寸固定。</li><li>等物件停稳，点「完成拼搭」查看得分。上一关的目标会成为下一关的必选件，带锁的物件也能移动和旋转。</li></ol><button class="primary" id="gotIt">开始拼搭</button>');

    $('gotIt').onclick=closePanel;

  };

  $('finish').onclick=()=>{

    if(!pieces.length||gesture||physics)return;

    const assembly=pieces.map(p=>({...itemOf(p),x:p.x,y:p.y,angle:p.angle}));

    const r=PuzzleScoring.evaluate(target(),assembly);
    const snapshot = { target: {...target()}, assembly, measurements: r.measurements };
    snapshots[stage] = snapshot;

    const rows=[['length','长边'],['width','短边'],['area','面积'],['shape','形状']].map(([k,n])=>{

      const pct=100*r.components[k];return '<div class="metric"><span>'+n+'</span><span class="track"><i style="width:'+pct+'%"></i></span><b>'+percent(pct)+'</b></div>';

    }).join('');

    show('<div class="score-heading"><div><div class="panel-kicker">第 '+(stage+1)+' 关 · 拼搭相似度</div><h2 id="panelTitle">'+target().name+'</h2></div>'+

      '<div class="grade">'+r.percent.toFixed(1)+'<small>%</small></div></div>'+

      '<div class="score-layout"><figure class="comparison"><div class="comparison-legend"><span class="legend-target">目标轮廓</span><span class="legend-mine">你的拼搭</span></div>'+

      '<svg id="scoreComparison" class="comparison-graphic" role="img" aria-label="目标与拼搭的实际尺寸对照"></svg>'+

      '<figcaption>同一比例 · 中心对齐 · 比较横纵外框</figcaption></figure>'+

      '<div class="score-details"><table class="comparison-measures" aria-label="实际尺寸对照"><thead><tr><th></th><th scope="col">你的拼搭</th><th scope="col">目标</th><th scope="col">偏差</th></tr></thead><tbody>'+

      comparisonRows(r.measurements)+'</tbody></table><details id="score-details"><summary>查看四项相似度</summary><div class="metrics">'+rows+'</div></details></div></div>'+

      '<div class="dialog-actions"><button class="secondary" id="retry">继续调整</button><button class="secondary" id="scoreCompare">看看它有多大</button><button class="primary" id="next">'+(stage===levels.length-1?'查看总成绩':'下一关')+icon('arrow')+'</button></div>',true);

    drawComparison($('scoreComparison'),target(),assembly,r.measurements);

    $('retry').onclick=closePanel;
    $('scoreCompare').onclick = () => compare(snapshot, $('scoreCompare'));

    $('next').onclick=()=>{

      results[stage]=r.percent;

      if(stage===levels.length-1){showSummary();return;}

      const previousGoal = target(), from = $('targetImage').getBoundingClientRect();
      closePanel();beginStage(stage+1);redrawStage();carryTransition(previousGoal,from);announce('进入第'+(stage+1)+'关');

    };

  };

  function showSummary(){

    const mean=results.reduce((sum,v)=>sum+v,0)/levels.length;

    show('<div class="panel-kicker">全程平均相似度</div><h2 id="panelTitle">拼搭完成</h2><div class="grade">'+mean.toFixed(1)+'<small>%</small></div><ol class="results">'+levels.map((l,i)=>'<li><button type="button" class="summary-object" data-result="'+i+'">'+pad(i+1)+'　'+items[l.target].name+' <small>看尺度 ↗</small></button><b>'+percent(results[i])+'</b></li>').join('')+'</ol><div class="dialog-actions"><button class="secondary" id="review">回到末关</button><button class="primary" id="restart">再玩一次'+icon('arrow')+'</button></div>');

    $('panelContent').querySelectorAll('[data-result]').forEach(button => {
      button.onclick = () => compare(snapshots[Number(button.dataset.result)], button);
    });
    $('restart').onclick=restartGame;

    $('review').onclick=closePanel;

  }

  $('dismiss').onclick=closePanel;

  panel.addEventListener('click',e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePanel();}});

  // Clear the save left by earlier versions. Each visit is a new game.

  try{localStorage.removeItem('dimension-assembly-2026-v1');}catch{}

  $('start').onclick = enterGame;
  $('to-poster').onclick = showPoster;
  function route() {
    if (location.hash.startsWith('#calibrate')) {
      closePanel();
      window.ExhibitComparison.close();
      exhibit.hidden = true;
      window.ExhibitSetup.open();
    } else {
      exhibit.hidden = false;
      $('calibration').hidden = true;
      showPoster();
    }
  }
  window.addEventListener('hashchange',route);
  route();

  window.addEventListener('storage',layout);
  window.addEventListener('focus',layout);
  window.addEventListener('resize',layout);
  window.visualViewport?.addEventListener('resize',layout);
  new ResizeObserver(()=>{layout();shelfState();}).observe(board);

  window.addEventListener('pageshow',e=>{if(e.persisted)restartGame();});

})();
