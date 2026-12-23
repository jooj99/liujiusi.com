const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const size = 384;
const washDelay = 80; // ms to move into the print before the wash starts
const shadingFadeMs = 360;
const washRadius = 620;
const spreadSpeed = .88;
const clamp = value => Math.min(1, Math.max(0, value));
const bayer = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map(n => (n+.5)/16);
const [blue, paper] = new Uint32Array(Uint8Array.of(36,63,197,255, 251,250,247,255).buffer);
let leaving = true;

// The watercolor wash uses only the brightness of the original image.
function readTones(tile) {
  const image = tile.querySelector("img");
  const source = document.createElement("canvas");
  source.width = source.height = size;
  const ctx = source.getContext("2d");
  const w = image.naturalWidth, h = image.naturalHeight;
  const side = Math.min(w,h);
  const left = (w-side)*Number(tile.dataset.position ?? .5);
  ctx.drawImage(image, left, (h-side)/2, side, side, 0, 0, size, size);

  const rgb = ctx.getImageData(0,0,size,size).data;
  const tones = new Float32Array(size*size);
  const black = Number(tile.dataset.black ?? 42);
  const white = Number(tile.dataset.white ?? 222);
  const gamma = Number(tile.dataset.gamma ?? 1);
  for (let i=0, k=0; i<tones.length; i++, k+=4) {
    const tone = .26*rgb[k]+.62*rgb[k+1]+.12*rgb[k+2];
    tones[i] = clamp((tone-black)/(white-black)) ** gamma;
  }
  return tones;
}

// Dither each frame on the same grid as the ink spreads.
function printer(canvas) {
  const ctx = canvas.getContext("2d", {alpha:false});
  const {width, height} = canvas;
  const frame = ctx.createImageData(width, height);
  const pixels = new Uint32Array(frame.data.buffer);
  return tones => {
    for (let y=0, i=0; y<height; y++) {
      const row = (y&3)*4;
      for (let x=0; x<width; x++, i++) {
        pixels[i] = tones[i] > bayer[row+(x&3)] ? paper : blue;
      }
    }
    ctx.putImageData(frame,0,0);
  };
}

// Both the entrance and interactive wash follow the same paper grain.
function paperGrain() {
  const grain = new Float32Array(size*size);
  for (const scale of [48, 24, 12, 6, 3, 1]) {
    const n = size/scale + 1;
    const noise = Float32Array.from({length:n*n}, () => (Math.random()-.5)*Math.sqrt(scale)*6);
    for (let row=0; row<size; row++) for (let col=0; col<size; col++) {
      const i = Math.floor(row/scale)*n + Math.floor(col/scale);
      const u = col%scale/scale, v = row%scale/scale;
      const a = noise[i]*(1-u) + noise[i+1]*u;
      const b = noise[i+n]*(1-u) + noise[i+n+1]*u;
      grain[row*size+col] += a*(1-v) + b*v;
    }
  }
  return grain;
}

// The four inner corners are the center of the gallery. Let clusters of
// dither dots land ahead of the ink as it travels toward the outer edges.
function revealPrint(index, frame, grain) {
  const arrival = new Float32Array(frame.length);
  const originX = index%2 ? 0 : size-1;
  const originY = index<2 ? size-1 : 0;
  for (let y=0, i=0; y<size; y++) {
    const dy = (y-originY)**2;
    for (let x=0; x<size; x++, i++) {
      const group = bayer[((x>>2)&3)+4*((y>>2)&3)];
      arrival[i] = Math.sqrt((x-originX)**2+dy) - grain[i]*1.65 + 90*(group-.5);
    }
  }
  return (progress, tones, retracting = false) => {
    if (progress <= 0) return frame.fill(1);
    if (progress >= 1) return frame.set(tones);
    const edge = -90 + 820*(1-(1-progress)**1.6);
    for (let i=0; i<tones.length; i++) {
      const fill = clamp((edge-arrival[i])/82);
      // On exit, only lift existing ink. Never add dots to untouched paper.
      frame[i] = 1 + (tones[i]-1)*fill - (retracting ? 0 : .85*fill*(1-fill));
    }
  };
}

function ink(tones, frame, wet, grain) {
  return ({ cursor, origin, amount, dt, radius }) => {
    // Let the splash lead, then ease in the cursor shading as the edge expands.
    const progress = clamp(radius / (spreadSpeed * shadingFadeMs));
    const shading = progress*progress*(3-2*progress);
    const spreading = origin && radius < washRadius;
    let drying = false;
    for (let row=0, i=0; row<size; row++) {
      const dy = (row-cursor.y)**2;
      const edgeY = spreading ? (row-origin.y)**2 : 0;
      for (let col=0; col<size; col++, i++) {
        const texture = grain[i]*1.6;
        const distance = Math.sqrt((col-cursor.x)**2+dy)-texture;
        let front = origin ? 1 : 0;
        if (spreading) {
          const edgeDistance = Math.sqrt((col-origin.x)**2+edgeY)-texture;
          front = clamp((radius-edgeDistance)/42);
        }
        const wash = amount*(.4*front+.6*shading*clamp(1-distance/215));
        wet[i] = Math.max(wash, wet[i]-dt/620);
        if (wet[i]>wash+.001) drying = true;
        const t = tones[i];
        const pigment = (.36+grain[i]*.006)*(.15+3.4*t*(1-t));
        frame[i] = t - wet[i]*pigment - amount*front*(1-front)*.7;
      }
    }
    return drying;
  };
}

function animatePrint(tile, index) {
  const paint = printer(tile.querySelector("canvas"));
  const tones = readTones(tile);
  const frame = new Float32Array(tones.length);
  const wet = new Float32Array(tones.length);
  const grain = paperGrain();
  const render = ink(tones, frame, wet, grain);
  const spread = revealPrint(index, frame, grain);
  const delay = [0, 55, 145, 100][index];
  let revealing = false, start = 0;

  const state = { cursor:null, origin:null, amount:0, radius:0, dt:0 };
  let hover = false, drying = false, washStart = 0;
  let request = 0, last = 0;

  function point(event) {
    if (!event) return { x:size/2, y:size/2 };
    const box = tile.getBoundingClientRect();
    return {
      x: clamp((event.clientX-box.left)/box.width)*size,
      y: clamp((event.clientY-box.top)/box.height)*size
    };
  }

  function schedule() {
    if (!request && !leaving) request = requestAnimationFrame(draw);
  }

  function enter() {
    reset();
    revealing = !reduced.matches;
    if (revealing) schedule();
  }

  function draw(now) {
    request = 0;
    const dt = last ? Math.min(32,now-last) : 16;
    last = now;
    const target = hover ? 1 : 0;
    if (hover && now >= washStart) {
      // Capture the latest point once. Subsequent movement only moves the shading.
      state.origin ??= state.cursor;
      state.radius = Math.min(washRadius, (now-washStart)*spreadSpeed);
    }
    if (hover || state.amount || drying) {
      state.dt = dt;
      state.amount += (target-state.amount)*(1-Math.exp(-dt/(hover ? 22 : 65)));
      if (Math.abs(state.amount-target)<.004) state.amount=target;
      drying = render(state);
    } else frame.set(tones);
    if (revealing) {
      if (!start) start = now;
      const progress = (now-start-delay)/730;
      if (progress < 1) spread(progress, frame);
      else revealing = false;
    }

    paint(frame);
    if (revealing || (hover && state.radius < washRadius) || drying || state.amount!==target) schedule();
    else last=0;
  }

  function interact(active,event) {
    if (leaving || reduced.matches || event?.pointerType==="touch") return;
    if (active) {
      state.cursor = point(event);
      if (!hover) {
        washStart = performance.now() + washDelay;
        state.origin = null;
        state.radius = 0;
      }
    }
    hover = active;
    schedule();
  }

  tile.addEventListener("pointerenter", e=>interact(true,e));
  tile.addEventListener("pointermove", e=>interact(true,e));
  tile.addEventListener("pointerleave", e=>interact(false,e));
  tile.addEventListener("focus", () => {
    if (tile.matches(":focus-visible")) interact(true);
  });
  tile.addEventListener("blur", ()=>interact(false));
  function reset() {
    cancelAnimationFrame(request);
    request=last=start=state.amount=state.radius=0;
    revealing = drying = hover = false;
    state.cursor = state.origin = null;
    wet.fill(0);
    if (!leaving && reduced.matches) frame.set(tones);
    else frame.fill(1);
    paint(frame);
  }
  // Retract the exact visible print, even mid-bloom or during its entrance.
  function exit() {
    cancelAnimationFrame(request);
    request = 0;
    const visible = frame.slice();
    return elapsed => {
      spread(1-(elapsed-(145-delay)*.5)/350, visible, true);
      paint(frame);
    };
  }
  reset();
  return {enter, exit, reset};
}

export async function prepareGallery(root) {
  // Decode and build the grain once, before any of the four clocks start.
  const tiles = [...root.querySelectorAll(".prints figure")];
  const prepared = await Promise.all(tiles.map(async (tile, index) => {
    const image = tile.querySelector("img");
    try {
      await image.decode();
    } catch {
      if (!image.naturalWidth) return null;
    }
    return animatePrint(tile, index);
  }));
  const prints = prepared.filter(Boolean);
  function enter() {
    leaving = false;
    prints.forEach(print => print.enter());
  }
  async function exit() {
    leaving = true;
    if (!reduced.matches && prints.length) {
      const retract = prints.map(print => print.exit());
      await new Promise(resolve => {
        const start = performance.now();
        function draw(now) {
          const elapsed = now-start;
          if (elapsed >= 425 || reduced.matches) return resolve();
          retract.forEach(paint => paint(elapsed));
          requestAnimationFrame(draw);
        }
        requestAnimationFrame(draw);
      });
    }
    prints.forEach(print => print.reset());
  }
  reduced.addEventListener("change", () => {
    if (!leaving) enter();
  });
  return {enter, exit};
}
