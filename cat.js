// Pose a small cast of monospaced characters around the cat's paws.
// All positions are in CSS pixels at the desktop size, with the ledge at y = 0.
function catSprite(canvas) {
  const c = canvas.getContext("2d");
  const { sin, min, max } = Math;
  function smooth(n) {
    n = min(1,max(0,n));
    return n*n*(3-2*n);
  }
  const ink = getComputedStyle(canvas).color;
  const font = 'bold 64px Menlo, Consolas, monospace';
  c.font = font;
  const chars = new Map();
  for (const ch of "/\\()|o-_~UuzCJ") chars.set(ch,c.measureText(ch));

  // Center each printed mark by its ink bounds, including the low underscore.
  function mark(ch,x,y,w,h,angle=0) {
    const m = chars.get(ch);
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    c.scale(w/(m.actualBoundingBoxLeft+m.actualBoundingBoxRight),
            h/(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent));
    c.fillText(ch,(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2,
                 (m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);
    c.restore();
  }

  function face(x,y,tilt,blink,meow,ear,lazy,lookX,lookY) {
    c.save();
    c.translate(x,y);
    c.rotate(tilt);
    // Keep the eyes aimed at the same point as the ears and cheeks rotate.
    const eyeX = 1.35*(lookX*Math.cos(tilt)+lookY*sin(tilt));
    const eyeY = .95*(lookY*Math.cos(tilt)-lookX*sin(tilt));
    for (const side of [-1,1]) {
      // Each ear is a pair of slashes pivoting together at its base.
      c.save();
      c.translate(7.3*side,-6);
      c.rotate(side*(.16 + lazy*.25) + (side<0 ? ear : 0));
      const h = 8.6-lazy*3;
      mark("/",-2.2,-h/2,5.6,h);
      mark("\\",2.2,-h/2,5.6,h);
      c.restore();
      mark(side<0 ? "(" : ")",side*11.7,.3,3.5,11.1);
      const eye = 4.15*(1-blink);
      if (eye<1.3) mark("-",side*5.8+eyeX,-.4+eyeY,3.8,1.2);
      else mark("o",side*5.8-.45+eyeX,-.65+eyeY,3.9,eye);
    }
    if (meow>.35) mark("o",-.4+eyeX*.6,2.4+eyeY*.7,3.2,2.3+1.5*meow);
    else mark("_",-.4+eyeX*.6,2.1+eyeY*.7,3.9,1.15);
    c.restore();
  }

  // Short, fixed-size type shapes. A C reaches, a J touches down,
  // a U takes the weight and a lowercase u tucks against the belly.
  function paw([x,lift,glyph],rear=false) {
    c.save();
    c.translate(x,-lift);
    if (rear) c.scale(-1,1);
    if (glyph==="C") mark("C",1.2,-3.5,7.4,5.6,-.59);
    if (glyph==="J") mark("J",.7,-3.6,5.8,7,.39);
    if (glyph==="U") mark("U",0,-3.4,5.5,6.6);
    if (glyph==="u") mark("u",0,-2.4,5.2,4.6);
    c.restore();
  }

  // Pivot the closing parenthesis around its lower end at the haunch.
  function drawTail(x,y,angle) {
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    mark(")",1.4,-7.5,3.6,15);
    c.restore();
  }

  let flickAt = 1.6+Math.random()*3;
  function restingTail(t) {
    const age = t-flickAt;
    if (age>.65) flickAt = t+4+Math.random()*6;
    // One small lift and a slower return, with long still pauses.
    return .7-.23*smooth(age/.17)*smooth((.65-age)/.48);
  }

  let lastPose, start=0, from, current;
  return function paint(pose,t,facing,lean,gaze,call) {
    const scale=canvas.width/144;
    c.setTransform(scale,0,0,scale,0,0);
    c.clearRect(0,0,144,80);
    c.translate(72,80);
    c.fillStyle=ink;
    c.save();
    if (facing>0) c.scale(-1,1);

    const held = pose==="held";
    const compact = pose==="sleep" || pose==="peek";
    const air = pose==="leap" || pose==="fall";
    const breath = .56*sin(t*2.7);
    // The sprite faces left before mirroring. Gaze is in screen coordinates.
    const looking = pose==="sit" || pose==="peek";
    const lookX = looking ? -facing*gaze.x : 0;
    const lookY = looking ? gaze.y : 0;
    const tilt = -facing*gaze.tilt;
    const blink = max(0,1-Math.abs(t%3.71-2.3)*12);
    const ear = .33*max(0,sin(4.8*t))**22;
    const meow = call<0 || call>.78 ? 0 : smooth(call/.08)*smooth((.78-call)/.18);

    // Head center, angle, shoulder, haunch, tail angle and ear fold.
    // Quick changes ease out from the exact previous pose, even mid-drag.
    let target;
    if (compact) target = [-10+lookX,-9+.65*lookY,.04+(looking ? tilt*.25 : 0), -6,-8, 9,-7, 1.45, 1];
    else if (held) target = [-3,-34,-.1*lean, -5+2*lean,-20, 8+2*lean,-18, 1.32, 0];
    else if (pose==="leap") target = [-14,-26,.13, -7,-18, 10,-15, 1.38, .25];
    else if (pose==="fall") target = [-12,-25,-.19, -6,-15, 10,-17,.85, .14];
    else if (pose==="crouch") target = [-10,-17,.06, -5,-11, 9,-10,1.15,.6];
    else target = [-5+.8*lookX+4*tilt,-31+breath+2.4*lookY,tilt, -4,-19+breath, 8,-11, restingTail(t), 0];

    if (lastPose!==pose) {
      from=current || target;
      start=t;
      lastPose=pose;
    }
    const blend = 1-(1-min(1,(t-start)/(compact ? .18 : .115)))**3;
    current = target.map((n,i)=>from[i]+(n-from[i])*blend);
    const [hx,hy,angle,sx,sy,bx,by,tail,fold] = current;

    if (air || held) {
      drawTail(bx+5,by,tail);
      const length = bx-sx;
      mark(")",bx+4,by,3.4,9,-.15);
      mark("~",sx+.58*length,(sy+by)/2-4,length*.82,3.2,(by-sy)*.05);
      mark("_",sx+.5*length,(sy+by)/2+4,length*.7,1.4,(by-sy)*.05);
      mark("~",bx-3,by,5.6,2.4,.12);
      mark("(",sx-3,sy,3.2,8,.35);
      const rising = pose==="leap";
      const reach = rising ? 7 : 2;
      const frontH = -sy-(rising?9:10);
      const backH = -by-9;
      c.globalAlpha=.5;
      paw([sx+3,frontH+1,"u"]);
      paw([bx-3,backH+1,"u"],true);
      c.globalAlpha=1;
      paw([sx-reach,frontH,rising?"C":held?"U":"J"]);
      paw([bx+reach,backH,rising?"C":held?"U":"u"],true);
    } else {
      // Two forepaws and a tucked hind paw, all sitting on the baseline.
      drawTail(bx+7,-4.5,tail);
      const leg = min(9,max(3,-sy-5));
      if (!compact) {
        mark("|",sx-4,sy+4,1.45,8);
        mark("~",bx-4,by-4,6.4,2.9,-.1);
        mark("\\",bx+1.9,by-4,4.3,6.1);
      } else mark("~",bx,by-3,8,3);
      mark("U",sx-2,-leg/2,5.4,leg);
      mark("U",sx+4.7,-leg/2,5.4,leg);
      mark("(",bx-.6,-4,2.9,7.6,.17);
      mark("_",bx+3,-.8,6,1.35);
      mark(")",bx+6,-5,3.3,9,-.13);
    }
    face(hx,hy,angle,pose==="sleep"?1:blink,meow,ear,fold,lookX,lookY);
    c.restore();

    if (meow>0 && !compact) {
      c.globalAlpha=meow;
      c.font="bold 10px Menlo, Consolas, monospace";
      c.fillText("MEOW",facing<0?10:-34,-40-5*smooth(call/.23));
      c.globalAlpha=1;
      c.font=font;
    } else if (pose==="sleep") {
      mark("z",facing<0?9:-9,-19,4,5);
    }
  };
}

// Measure the first line of each text perch in viewport coordinates.
// Reserve space above it for the cat.
function pagePerches(root, width, height, half, tall) {
  const surfaces = [{ owner: document, left: 0, right: width, y: height }];
  const words = [];
  const range = document.createRange();

  for (const owner of root.querySelectorAll(".signature, nav a, h1, .profile p")) {
    const box = owner.getBoundingClientRect();
    if (box.bottom < 0 || box.top > height) continue;
    range.selectNodeContents(owner);
    const text = range.getBoundingClientRect();
    const css = getComputedStyle(owner);
    const em = parseFloat(css.fontSize);
    const line = owner.matches("nav a") ? box.height : parseFloat(css.lineHeight);
    const y = box.top + (line - em*.73)/2;
    const word = { owner, left: text.left, right: text.right, y, bottom: box.bottom - (line-em*.89)/2 };
    words.push(word);
    const firstLine = [...range.getClientRects()].filter(r => r.top < text.top + line/2);
    surfaces.push({ ...word, right: Math.max(...firstLine.map(r => r.right)) });
  }

  const spots = [];
  for (const surface of surfaces) {
    const { y, owner } = surface;
    if (y < tall || y > height) continue;
    const inset = owner === document ? half : Math.min(half*.55,(surface.right-surface.left)/2);
    const left = Math.max(half, surface.left+inset);
    const right = Math.min(width-half, surface.right-inset);
    if (left > right) continue;
    let spans = [{left, right, low:false}];
    for (const word of words) {
      // A curled cat is only half as high. Exclude crowded intervals entirely.
      if (word.y >= y-1 || y-word.bottom >= tall) continue;
      const lo = word.left-half, hi = word.right+half;
      spans = spans.flatMap(span => {
        if (span.right < lo || span.left > hi) return [span];
        const pieces = [];
        if (span.left < lo) pieces.push({...span, right:lo});
        if (y-word.bottom >= 24) {
          pieces.push({ left:Math.max(lo,span.left), right:Math.min(hi,span.right), low:true });
        }
        if (span.right > hi) pieces.push({...span, left:hi});
        return pieces;
      });
    }
    for (const span of spans) spots.push({ ...span, y, owner });
  }
  return spots;
}

export function startCat(root) {
  const cat = root.querySelector(".cat");
  const paint = catSprite(cat.querySelector("canvas"));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
  const onSpot = (spot,px) => clamp(px,spot.left,spot.right);
  const distance = (spot,px,py) => Math.hypot(px-onSpot(spot,px),py-spot.y);
  const nearest = (spots,px,py) => spots.reduce((a,b) =>
    distance(a,px,py) <= distance(b,px,py) ? a : b, spots[0]);

  let width, height, half, tall, spots;
  let x, y, perch, lastPerch, air, hold;
  let asleep = reduced.matches;
  let rest = 0, clock = 0, facing = -1, landed = 0, napUntil = 0;
  let raf, previous, dirty = true;
  let called = -1, settleUntil = 0;
  const gaze = { x:0, y:0, tilt:0 };
  let cursor = null, nextLook = 0, lookUntil = 0, watching = false;
  let idleTilt = Math.random()<.5 ? -.3 : .3;

  function land(spot, px, delay, nap = 0) {
    lastPerch = perch;
    perch = spot;
    x = onSpot(spot,px);
    y = spot.y;
    air = null;
    rest = delay;
    landed = clock;
    napUntil = nap ? clock+.7+nap : 0;
    nextLook = Math.max(clock,napUntil)+.4+Math.random()*.9;
    lookUntil = 0;
  }

  function layout() {
    dirty = false;
    width = document.documentElement.clientWidth;
    height = window.innerHeight;
    half = cat.offsetWidth/2;
    tall = cat.offsetHeight;
    spots = pagePerches(root,width,height,half,tall);
    if (!spots.length) spots.push({ owner:document, left:half, right:width-half, y:height });
    if (hold) {
      x = clamp(x,half,width-half);
      y = clamp(y,tall,height);
      return;
    }
    if (!perch) {
      const home = spots.find(s => s.owner === root.querySelector("h1")) || spots[0];
      land(home, home.right-18, 3.5);
      return;
    }
    const same = spots.filter(s => s.owner === (air?.target || perch).owner);
    const spot = nearest(same.length ? same : spots,x,y);
    if (spot.owner === perch.owner && !air) {
      perch = spot;
      x = onSpot(spot,x);
      y = spot.y;
    } else {
      land(spot,x,Math.max(1.5,rest));
    }
  }

  // Follow a parabola through a chosen apex. A release with no lift
  // starts at zero vertical speed and falls directly onto the next ledge.
  function jump(target, dest, lift, delay, nap = 0) {
    const end = onSpot(target,dest);
    const apex = Math.max(tall*.8,Math.min(y,target.y)-lift);
    const up = Math.sqrt(Math.max(0,y-apex));
    const down = Math.sqrt(Math.max(0,target.y-apex));
    const duration = Math.max(.14, (up+down)/44, Math.abs(end-x)/860);
    if (Math.abs(end-x)>3) facing = Math.sign(end-x);
    napUntil = 0;
    air = { target, end, apex, up, down, start:x, duration, age:0, delay, nap };
  }

  function wander() {
    const others = spots.filter(s => s.owner !== perch.owner);
    if (!others.length) {
      const dest = x-perch.left > perch.right-x ? perch.left : perch.right;
      if (Math.abs(dest-x)>60) jump(perch, dest, 44, 5);
      else rest = 5;
      return;
    }
    const near = others.filter(s => distance(s,x,y)<425 && s.owner!==lastPerch?.owner);
    const target = near.length ? near[Math.floor(Math.random()*near.length)] : nearest(others,x,y);
    const aim = onSpot(target, x+(Math.random()-.5)*300);
    // Only autonomous landings can start a timed nap. User pauses stay asleep.
    const nap = Math.random()<.35 ? 10+Math.random()*15 : 0;
    jump(target,aim,32+Math.random()*35,4+Math.random()*4,nap);
  }

  function advance(dt) {
    if (hold) return;
    if (air) {
      air.age += dt;
      const t = Math.min(1,air.age/air.duration);
      x = air.start + (air.end-air.start)*t;
      y = air.apex + ((air.up+air.down)*t-air.up)**2;
      if (t === 1) land(air.target,air.end,air.delay,air.nap);
    } else if (!asleep && clock>=napUntil) {
      rest -= dt;
      if (rest<=0) wander();
    }
  }

  function pose() {
    if (hold?.moved) return "held";
    if (air) return (air.up+air.down)*air.age < air.up*air.duration ? "leap" : "fall";
    if (asleep || (clock<napUntil && clock-landed>=.7)) return "sleep";
    if (perch.low) return "peek";
    if (clock-landed<.1 || rest<.15) return "crouch";
    return "sit";
  }

  function updateGaze(dt) {
    let gx=0, gy=0, tilt=0;
    if (!hold && !air && !asleep && clock>=napUntil && !reduced.matches) {
      if (clock>=nextLook) {
        watching = cursor && Math.random()<.72;
        if (!watching) idleTilt = -Math.sign(idleTilt)*(.23+Math.random()*.21);
        lookUntil = clock+1.5+Math.random()*2;
        nextLook = lookUntil+1.1+Math.random()*2.3;
      }
      if (clock<lookUntil) {
        if (watching && cursor) {
          const scale = half/36;
          const dx = cursor.x-(x+(perch.low ? 10 : 5)*facing*scale);
          const dy = cursor.y-(y-(perch.low ? 9 : 31)*scale);
          const distance = Math.max(55,Math.hypot(dx,dy));
          gx = dx/distance;
          gy = dy/distance;
          // Lift the chin away from a high target, nod toward a low one.
          // Directly overhead or underfoot, the head tips back or down without rolling.
          const side = Math.tanh(dx/(42*scale));
          const elevation = Math.atan2(dy, Math.abs(dx)+22*scale);
          tilt = .43*side*Math.tanh(1.8*elevation);
        } else if (!watching) {
          tilt = idleTilt;
          gx = tilt*1.25;
        }
      }
    }
    const ease = 1-Math.exp(-dt*9);
    gaze.x += (gx-gaze.x)*ease;
    gaze.y += (gy-gaze.y)*ease;
    gaze.tilt += (tilt-gaze.tilt)*ease;
  }

  function render() {
    const state = pose();
    cat.style.transform = `translate3d(${x-half}px,${y-tall}px,0)`;
    cat.classList.toggle("snug",perch.low && (state==="sleep" || state==="peek"));
    const label = asleep || state==="sleep" ? "Wake sleeping cat" : "Pause wandering cat";
    if (cat.getAttribute("aria-label")!==label) cat.setAttribute("aria-label",label);
    paint(state,clock,facing,hold?.lean || 0,gaze,clock-called);
  }

  function tick(now) {
    raf = 0;
    if (root.hidden || root.inert) {
      previous = 0;
      return;
    }
    const dt = previous ? Math.min(.05,(now-previous)/1000) : 0;
    previous = now;
    if (dirty) layout();
    clock += dt;
    if (hold) hold.lean *= Math.exp(-dt*9);
    advance(dt);
    updateGaze(dt);
    render();
    if (!asleep || air || (hold?.moved && !reduced.matches) || clock<settleUntil) requestTick();
  }

  function requestTick() {
    if (!raf && !document.hidden) raf=requestAnimationFrame(tick);
  }

  function reflow() {
    dirty = true;
    requestTick();
  }

  function setSleep(value) {
    asleep = value;
    napUntil = lookUntil = 0;
    if (air) air.nap = 0;
    nextLook = clock+.7;
    previous = 0;
    rest = 5;
    settleUntil = clock+.2;
    render();
    requestTick();
  }

  function noticeCursor(event) {
    if (root.hidden || root.inert || event.pointerType==="touch" || hold) return;
    if (!cursor || event.type==="pointerenter") {
      watching = true;
      lookUntil = clock+2+Math.random();
      nextLook = lookUntil+2;
    }
    cursor = {x:event.clientX,y:event.clientY};
  }
  window.addEventListener("pointermove", noticeCursor, {passive:true});
  cat.addEventListener("pointerenter", noticeCursor);
  window.addEventListener("pointerout", event => {
    if (!event.relatedTarget) cursor = null;
  });
  window.addEventListener("blur", () => { cursor = null; });

  // Pointer capture keeps hold even if the pointer moves faster than the cat.
  let dragged = false;
  cat.addEventListener("pointerdown", event => {
    if (hold || !event.isPrimary || event.button!==0) return;
    cat.setPointerCapture(event.pointerId);
    dragged = false;
    hold = {
      id:event.pointerId, startX:event.clientX, startY:event.clientY,
      dx:x-event.clientX, dy:y-event.clientY, moved:false, lean:0
    };
  });

  cat.addEventListener("pointermove", event => {
    if (hold?.id !== event.pointerId) return;
    if (!hold.moved && Math.hypot(event.clientX-hold.startX,event.clientY-hold.startY)<4) return;
    if (!hold.moved && !reduced.matches) called = clock;
    dragged = hold.moved = true;
    air = null;
    napUntil = 0;
    const next = clamp(event.clientX+hold.dx,half,width-half);
    hold.lean = clamp((next-x)*facing/10,-1,1);
    x = next;
    y = clamp(event.clientY+hold.dy,tall,height);
    requestTick();
  });

  function release(event) {
    if (hold?.id !== event.pointerId) return;
    const moved = hold.moved;
    hold = null;
    if (!moved) return;
    // Users tend to aim with the center of the cat, not its paws.
    const aim = event.type === "pointerup" ? event.clientY : y-tall*.5;
    const close = spots.filter(s => Math.abs(x-onSpot(s,x)) < half &&
      s.y >= Math.min(y-tall,aim-40) && s.y <= y+8);
    const below = spots.filter(s => s.y >= y && Math.abs(x-onSpot(s,x)) < half*.65);
    const target = close.length ? nearest(close,x,aim) :
      nearest(below.length ? below : spots,x,y);
    if (asleep || reduced.matches || distance(target,x,y)<3) land(target,x,6);
    else jump(target,x,0,6);
    settleUntil = clock+.2;
    requestTick();
  }
  for (const event of ["pointerup","pointercancel","lostpointercapture"]) {
    cat.addEventListener(event,release);
  }
  cat.addEventListener("click", event => {
    if (dragged && event.detail>0) return;
    const wake = asleep || pose()==="sleep";
    if (wake) called = clock;
    setSleep(!wake);
  });

  cat.addEventListener("keydown", event => {
    if (hold || !["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const sign = event.key==="ArrowLeft" || event.key==="ArrowUp" ? -1 : 1;
    const lateral = event.key==="ArrowLeft" || event.key==="ArrowRight";
    const choices = spots.filter(s => (lateral ? onSpot(s,x)-x : s.y-y)*sign>1);
    const dest = lateral ? x+sign*44 : x;
    const target = lateral && onSpot(perch,dest)!==onSpot(perch,x) ? perch :
      nearest(choices,dest,y+sign*30);
    if (!target) return;
    if (asleep || reduced.matches) land(target,dest,5);
    else jump(target,dest,18,5);
    render();
    requestTick();
  });

  cat.hidden = false;
  layout();
  landed = -1;
  setSleep(asleep);
  window.addEventListener("resize",reflow);
  window.addEventListener("scroll",reflow,{passive:true});
  new ResizeObserver(reflow).observe(root);
  document.fonts.ready.then(reflow);
  reduced.addEventListener("change", () => setSleep(reduced.matches));
  document.addEventListener("visibilitychange", () => {
    cancelAnimationFrame(raf);
    raf = previous = 0;
    if (!document.hidden) reflow();
  });
  return {
    // The viewport may have changed while the gallery was open. Measure
    // the resting header before the transforms start and the cat fades in.
    position() {
      layout();
      render();
    },
    resume: reflow
  };
}
