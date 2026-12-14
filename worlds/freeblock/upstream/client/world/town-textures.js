import { CanvasTexture, Color, MeshBasicMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import { townRandom } from './world-blueprint.js';

function surface(width, height, paint, { srgb = true, repeat = false } = {}) {
  const canvas = globalThis.document?.createElement?.('canvas')
    ?? (globalThis.OffscreenCanvas ? new OffscreenCanvas(width, height) : null);
  if (!canvas) return null;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  paint(ctx, width, height);
  const result = new CanvasTexture(canvas);
  if (srgb) result.colorSpace = SRGBColorSpace;
  if (repeat) result.wrapS = result.wrapT = RepeatWrapping;
  result.anisotropy = 4;
  return result;
}

function grain(ctx, width, height, seed, base, amplitude) {
  const random = townRandom(seed);
  const pixels = ctx.createImageData(width, height);
  for (let index = 0; index < pixels.data.length; index += 4) {
    const coarse = Math.sin((index / 4 % width) * 0.131) * Math.cos(Math.floor(index / 4 / width) * 0.173);
    const shade = base + (random() - 0.5 + coarse * 0.18) * amplitude;
    pixels.data[index] = shade;
    pixels.data[index + 1] = shade;
    pixels.data[index + 2] = shade;
    pixels.data[index + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
}

function curtainWall(ctx, width, height, seed, roughness) {
  const random = townRandom(seed ^ 0x51b109);
  const cols = 4;
  const rows = 3;
  const cellW = width / cols;
  const cellH = height / rows;
  if (roughness) {
    // Satin aluminum mullions (medium roughness) + glossy reflective glass panes (very low roughness).
    ctx.fillStyle = 'rgb(122,122,122)';
    ctx.fillRect(0, 0, width, height);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = c * cellW;
        const y = r * cellH;
        ctx.fillStyle = 'rgb(96,96,96)';
        ctx.fillRect(x + 3, y + 3, cellW - 6, 15);
        const glassRough = 34 + Math.round(random() * 16);
        ctx.fillStyle = `rgb(${glassRough},${glassRough},${glassRough})`;
        ctx.fillRect(x + 4, y + 20, cellW - 8, cellH - 24);
      }
    }
    return;
  }
  // Cool silver-white anodized aluminum frame grid
  ctx.fillStyle = '#dce4ee';
  ctx.fillRect(0, 0, width, height);
  for (let r = 0; r < rows; r += 1) {
    const y = r * cellH;
    // Spandrel metallic aluminum panel between floors
    ctx.fillStyle = '#c5d2e2';
    ctx.fillRect(0, y + 2, width, 16);
    ctx.fillStyle = '#eef4fa';
    ctx.fillRect(0, y, width, 2.5);
    ctx.fillStyle = '#60728a';
    ctx.fillRect(0, y + 17, width, 2.5);
    for (let c = 0; c < cols; c += 1) {
      const x = c * cellW;
      const gx = x + 4.5;
      const gy = y + 20;
      const gw = cellW - 9;
      const gh = cellH - 24;
      const grad = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
      const tint = random();
      if (tint > 0.62) {
        grad.addColorStop(0, '#5d8ebb');
        grad.addColorStop(0.48, '#8ec2e6');
        grad.addColorStop(1, '#4c759e');
      } else if (tint > 0.25) {
        grad.addColorStop(0, '#4a739c');
        grad.addColorStop(0.52, '#78add6');
        grad.addColorStop(1, '#3d6186');
      } else {
        grad.addColorStop(0, '#6999c4');
        grad.addColorStop(0.5, '#a8d8f4');
        grad.addColorStop(1, '#5580aa');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(gx, gy, gw, gh);
      // Diagonal sky specular sheen across glass curtain pane
      ctx.fillStyle = 'rgba(232, 248, 255, 0.26)';
      ctx.beginPath();
      ctx.moveTo(gx + gw * 0.14, gy);
      ctx.lineTo(gx + gw * 0.44, gy);
      ctx.lineTo(gx + gw * 0.18, gy + gh);
      ctx.lineTo(gx, gy + gh);
      ctx.closePath();
      ctx.fill();
      // Vertical aluminum mullion + dark reveal
      ctx.fillStyle = '#eef3f9';
      ctx.fillRect(x, y, 3, cellH);
      ctx.fillStyle = '#5a6c84';
      ctx.fillRect(x + 3, y, 1.5, cellH);
      ctx.fillRect(x + cellW - 4.5, y, 1.5, cellH);
      // Subtle transoms inside tall glass bay
      ctx.fillStyle = 'rgba(218, 230, 244, 0.68)';
      ctx.fillRect(gx, gy + gh * 0.5, gw, 1.8);
    }
  }
}

function masonry(ctx, width, height, seed, style, roughness) {
  if (style === 'curtain') {
    curtainWall(ctx, width, height, seed, roughness);
    return;
  }
  grain(ctx, width, height, seed, roughness ? 226 : 216, roughness ? 28 : 32);
  const random = townRandom(seed ^ 0x9e3779b9);
  if (style === 'brick') {
    const rows = 20;
    const step = width / 8;
    const rowH = height / rows;
    for (let row = 0; row < rows; row += 1) {
      const y = row * rowH;
      // Crisp warm lime mortar joints so red-brownstone brick courses read unmistakably
      ctx.fillStyle = roughness ? 'rgba(255,255,255,.42)' : 'rgba(242,232,216,.62)';
      ctx.fillRect(0, y, width, 1.9);
      for (let column = -1; column < 8; column += 1) {
        const x = (column + (row % 2) * 0.5) * step;
        ctx.fillStyle = roughness ? 'rgba(255,255,255,.42)' : 'rgba(242,232,216,.58)';
        ctx.fillRect(x, y, 1.8, rowH);
        const delta = random();
        if (!roughness) {
          ctx.fillStyle = delta > 0.55
            ? `rgba(42,18,14,${0.08 + random() * 0.18})`
            : `rgba(255,214,186,${random() * 0.14})`;
        } else {
          ctx.fillStyle = `rgba(30,22,22,${random() * 0.08})`;
        }
        ctx.fillRect(x + 2, y + 2, step - 2.2, rowH - 2.2);
      }
    }
  } else if (style === 'shutters') {
    for (let row = 0; row < height; row += 12) {
      ctx.fillStyle = roughness ? 'rgba(255,255,255,.21)' : 'rgba(51,61,58,.26)';
      ctx.fillRect(0, row, width, 2);
      ctx.fillStyle = roughness ? 'rgba(22,22,22,.09)' : 'rgba(255,255,255,.25)';
      ctx.fillRect(0, row + 2, width, 2);
    }
  } else {
    ctx.strokeStyle = roughness ? 'rgba(255,255,255,.2)' : 'rgba(55,59,64,.3)';
    for (let row = 0; row < height; row += 43) {
      ctx.strokeRect(0, row, width, 1);
      for (let x = row % 2 ? 22 : 0; x < width; x += 64) ctx.strokeRect(x, row, 1, 43);
    }
  }
}

function towerWindows(ctx, width, height, seed, emissive, modern = false) {
  const random = townRandom(seed ^ 59273);
  ctx.fillStyle = emissive ? '#000000' : (modern ? '#cad6e4' : '#c7beb6');
  ctx.fillRect(0, 0, width, height);
  for (let row = 0; row < 5; row++) for (let column = 0; column < 6; column++) {
    const x = column * 32;
    const y = row * 32;
    const lit = random() > (modern ? 0.52 : 0.67);
    const shade = Math.round((modern ? 196 : 168) + random() * 42);
    if (!emissive) {
      ctx.fillStyle = modern ? `rgb(${shade - 10},${shade},${Math.min(255, shade + 14)})` : `rgb(${shade},${shade - 6},${shade - 10})`;
      ctx.fillRect(x, y, 32, 32);
      ctx.fillStyle = modern ? '#90a4bc' : '#9c948e';
      ctx.fillRect(x, y + 26, 32, 2);
      ctx.fillStyle = modern ? '#3f5673' : '#4a4345';
      ctx.fillRect(x + (modern ? 3 : 5), y + 4, modern ? 26 : 22, 21);
      ctx.fillStyle = lit ? (modern ? '#9ad0ee' : '#b89f82') : (modern ? '#5c86ad' : '#6c7986');
      ctx.fillRect(x + (modern ? 4 : 7), y + 5, modern ? 24 : 18, 17);
      ctx.fillStyle = modern ? '#c5d4e6' : '#524c50';
      ctx.fillRect(x + 15, y + 5, 1.3, 17);
      ctx.fillRect(x + 7, y + 17, 18, 1);
    } else if (lit) {
      ctx.fillStyle = modern
        ? ((row + column) % 3 ? '#8be4ff' : '#e2f4ff')
        : ((row + column) % 3 ? '#cf9e68' : '#f0c68c');
      ctx.fillRect(x + 6, y + 6, 8, 15);
      if ((row + column) % 4) ctx.fillRect(x + 16, y + 6, 8, 15);
    }
  }
}

function seaNormal(ctx, width, height) {
  const pixels = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = x / width * Math.PI * 2;
    const v = y / height * Math.PI * 2;
    const slopeX = Math.cos(u * 9 + v * 4) * 0.12 + Math.cos(u * 14 - v * 7) * 0.04;
    const slopeY = Math.cos(v * 11 + u * 2) * 0.14 + Math.cos(v * 23 - u * 4) * 0.08;
    const index = (y * width + x) * 4;
    pixels.data[index] = (slopeX * 0.5 + 0.5) * 255;
    pixels.data[index + 1] = (slopeY * 0.5 + 0.5) * 255;
    pixels.data[index + 2] = 250;
    pixels.data[index + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
}

function shoreFoam(ctx, width, height, seed) {
  const random = townRandom(seed ^ 7516);
  for (let strand = 0; strand < 6; strand++) {
    const middle = height * (0.22 + strand * 0.11);
    ctx.strokeStyle = `rgba(214,245,241,${0.24 - strand * 0.032})`;
    ctx.lineWidth = 1.1 + random() * 2.6;
    ctx.beginPath();
    for (let x = 0; x <= width; x += 4) {
      const phase = x / width * Math.PI * 2;
      const y = middle + Math.sin(phase * 3 + strand) * 5 + Math.sin(phase * 11) * 1.7;
      if (!x) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let index = 0; index < 270; index++) {
    const x = random() * width;
    const y = 9 + (random() + random()) * height * 0.32;
    ctx.fillStyle = `rgba(231,252,247,${random() * 0.44})`;
    ctx.fillRect(x, y, 0.5 + random() * 5, 0.5 + random() * 1.4);
  }
}

function drawTrackedText(ctx, text, cx, cy, tracking = 4, maxWidth = 0) {
  const chars = [...text];
  if (!chars.length) return;
  const widths = chars.map(ch => ctx.measureText(ch).width);
  const rawTotal = widths.reduce((sum, w) => sum + w, 0) + tracking * (chars.length - 1);
  const scale = maxWidth > 0 && rawTotal > maxWidth ? maxWidth / rawTotal : 1;
  ctx.save();
  ctx.translate(cx, cy);
  if (scale < 1) ctx.scale(scale, 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let cursor = -rawTotal / 2;
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, cursor, 0);
    cursor += widths[idx] + tracking;
  });
  ctx.restore();
}

function drawSteppedFrame(ctx, x, y, w, h, notch) {
  ctx.beginPath();
  ctx.moveTo(x + notch, y);
  ctx.lineTo(x + w - notch, y);
  ctx.lineTo(x + w - notch, y + notch);
  ctx.lineTo(x + w, y + notch);
  ctx.lineTo(x + w, y + h - notch);
  ctx.lineTo(x + w - notch, y + h - notch);
  ctx.lineTo(x + w - notch, y + h);
  ctx.lineTo(x + notch, y + h);
  ctx.lineTo(x + notch, y + h - notch);
  ctx.lineTo(x, y + h - notch);
  ctx.lineTo(x, y + notch);
  ctx.lineTo(x + notch, y + notch);
  ctx.closePath();
  ctx.stroke();
}

function drawDiamond(ctx, cx, cy, rx, ry) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
  ctx.fill();
}

function createSigns(theme) {
  const isNy = theme.landmark === 'overpass';
  const isShibuya = theme.landmark === 'scramble_jumbo';
  const isCoast = theme.landmark === 'coastal_pier';
  const isChinatown = theme.landmark === 'chinatown_arch';
  const tileW = 1024;
  const tileH = 256;
  const nyPalettes = [
    { top: '#1c372d', bot: '#11241d', rim: '#dcb56b', sub: '#d8b672', ink: '#f7efd9' },
    { top: '#3c1b20', bot: '#261014', rim: '#dfb86e', sub: '#e2be79', ink: '#fbf1dc' },
    { top: '#242933', bot: '#161a21', rim: '#d4b374', sub: '#c9a96d', ink: '#f4eee2' },
    { top: '#332219', bot: '#1f140f', rim: '#e0b76d', sub: '#dfb874', ink: '#f8eed9' },
  ];
  const shibuyaPalettes = [
    { top: '#0e1b33', bot: '#070e1c', accent: '#38e8ff', pillBg: '#38e8ff', pillInk: '#061524' },
    { top: '#1c102e', bot: '#0c0819', accent: '#ff52b8', pillBg: '#ff52b8', pillInk: '#ffffff' },
    { top: '#0c2233', bot: '#07131f', accent: '#5ff5d2', pillBg: '#5ff5d2', pillInk: '#061c1a' },
    { top: '#1e1928', bot: '#100d18', accent: '#ffd452', pillBg: '#ffd452', pillInk: '#17130a' },
  ];
  const coastPalettes = [
    { top: '#f2e8d4', bot: '#e5d6ba', rim: '#163d4c', accent: '#b84b34', ink: '#0f2c38', sub: '#a8422c', light: true },
    { top: '#1e5261', bot: '#133944', rim: '#ecc87e', accent: '#ecc87e', ink: '#fff8ea', sub: '#f4d99b', light: false },
    { top: '#f0e6d2', bot: '#e2d3b8', rim: '#a84732', accent: '#1a4d5c', ink: '#12303c', sub: '#1d5464', light: true },
    { top: '#214752', bot: '#15313a', rim: '#f2d79d', accent: '#e48d66', ink: '#fff9ec', sub: '#f5ce98', light: false },
  ];
  const chinaPalettes = [
    { top: '#4a1420', bot: '#2c0a12', gold: '#e9bf68', accent: '#ff8a6b', ink: '#fff1c9' },
    { top: '#143831', bot: '#0b221e', gold: '#e9c26e', accent: '#75e8c2', ink: '#fff3d2' },
    { top: '#3c1522', bot: '#220b14', gold: '#f0c46c', accent: '#ff907d', ink: '#fff0c7' },
    { top: '#2a1a1c', bot: '#190e10', gold: '#e5bc64', accent: '#7ae6be', ink: '#fdf0cb' },
  ];
  const atlas = surface(tileW * 2, tileH * 2, ctx => {
    theme.signs.forEach((sign, index) => {
      const ox = (index % 2) * tileW;
      const oy = Math.floor(index / 2) * tileH;
      const title = (sign.en ?? '').toUpperCase();
      const subtitle = (sign.sub ?? '').toUpperCase();
      ctx.save();
      ctx.translate(ox, oy);

      if (isNy) {
        const pal = nyPalettes[index % nyPalettes.length];
        const bg = ctx.createLinearGradient(0, 0, 0, tileH);
        bg.addColorStop(0, pal.top);
        bg.addColorStop(1, pal.bot);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, tileW, tileH);
        // Subtle overhead cornice wash + architectural shadow
        const glow = ctx.createRadialGradient(tileW * 0.5, 18, 24, tileW * 0.5, 52, tileW * 0.52);
        glow.addColorStop(0, 'rgba(255, 226, 168, 0.14)');
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, tileW, tileH);
        // Outer recessed bevel & double brass pinstripe
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, tileW - 10, tileH - 10);
        ctx.strokeStyle = pal.rim;
        ctx.lineWidth = 4;
        ctx.strokeRect(18, 18, tileW - 36, tileH - 36);
        ctx.strokeStyle = 'rgba(220, 181, 107, 0.48)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(29, 29, tileW - 58, tileH - 58);
        // Corner brass rosettes
        ctx.fillStyle = pal.rim;
        for (const [rx, ry] of [[42, 42], [tileW - 42, 42], [42, tileH - 42], [tileW - 42, tileH - 42]]) {
          drawDiamond(ctx, rx, ry, 7, 7);
        }
        // Main serif headline
        ctx.font = '700 72px Georgia, "Times New Roman", serif';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        drawTrackedText(ctx, title, tileW / 2 + 2, subtitle ? 104 : 130, 8, tileW - 140);
        ctx.fillStyle = pal.ink;
        drawTrackedText(ctx, title, tileW / 2, subtitle ? 101 : 127, 8, tileW - 140);
        if (subtitle) {
          ctx.strokeStyle = 'rgba(220, 181, 107, 0.52)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(tileW * 0.22, 152);
          ctx.lineTo(tileW * 0.47, 152);
          ctx.moveTo(tileW * 0.53, 152);
          ctx.lineTo(tileW * 0.78, 152);
          ctx.stroke();
          ctx.fillStyle = pal.rim;
          drawDiamond(ctx, tileW * 0.5, 152, 6, 4.5);
          ctx.font = '600 24px "Helvetica Neue", Arial, sans-serif';
          ctx.fillStyle = pal.sub;
          drawTrackedText(ctx, subtitle, tileW / 2, 188, 6, tileW - 180);
        }
      } else if (isShibuya) {
        const pal = shibuyaPalettes[index % shibuyaPalettes.length];
        const bg = ctx.createLinearGradient(0, 0, tileW, tileH);
        bg.addColorStop(0, pal.top);
        bg.addColorStop(1, pal.bot);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, tileW, tileH);
        // Subtle diagonal glass highlight across dark architectural lightbox
        ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.beginPath();
        ctx.moveTo(tileW * 0.08, 0);
        ctx.lineTo(tileW * 0.34, 0);
        ctx.lineTo(tileW * 0.19, tileH);
        ctx.lineTo(0, tileH);
        ctx.closePath();
        ctx.fill();
        // Fine LED scanline sheen
        ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
        for (let sy = 8; sy < tileH; sy += 8) ctx.fillRect(0, sy, tileW, 1.5);
        // Glowing architectural perimeter tube
        ctx.save();
        ctx.strokeStyle = pal.accent;
        ctx.shadowColor = pal.accent;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 4;
        ctx.strokeRect(16, 16, tileW - 32, tileH - 32);
        ctx.restore();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(26, 26, tileW - 52, tileH - 52);
        // Compact left floor / status pill badge
        const tag = (sign.tag ?? '24H').toUpperCase();
        ctx.fillStyle = pal.pillBg;
        ctx.beginPath();
        ctx.roundRect(48, 88, 108, 80, 14);
        ctx.fill();
        ctx.font = '800 34px "Helvetica Neue", Arial, sans-serif';
        ctx.fillStyle = pal.pillInk;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, 102, 129);
        // Thin vertical neon accent divider
        ctx.fillStyle = pal.accent;
        ctx.fillRect(184, 62, 3, 132);
        // Right-aligned/centered clean geometric English lockup
        const textCenterX = 588;
        ctx.save();
        ctx.font = '800 68px "Helvetica Neue", Arial, sans-serif';
        ctx.fillStyle = '#f6fbff';
        ctx.shadowColor = pal.accent;
        ctx.shadowBlur = 12;
        drawTrackedText(ctx, title, textCenterX, 104, 5, 760);
        ctx.restore();
        if (subtitle) {
          ctx.font = '600 24px "Helvetica Neue", Arial, sans-serif';
          ctx.fillStyle = pal.accent;
          drawTrackedText(ctx, subtitle, textCenterX, 174, 6, 740);
        }
      } else if (isCoast) {
        const pal = coastPalettes[index % coastPalettes.length];
        const bg = ctx.createLinearGradient(0, 0, 0, tileH);
        bg.addColorStop(0, pal.top);
        bg.addColorStop(1, pal.bot);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, tileW, tileH);
        // Subtle sunlit coastal timber plank grooves
        ctx.fillStyle = pal.light ? 'rgba(32, 72, 84, 0.06)' : 'rgba(255, 255, 255, 0.05)';
        for (let py = 44; py < tileH; py += 44) ctx.fillRect(16, py, tileW - 32, 2);
        // Crisp inset maritime double border
        ctx.strokeStyle = pal.rim;
        ctx.lineWidth = 4.5;
        ctx.strokeRect(18, 18, tileW - 36, tileH - 36);
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2;
        ctx.strokeRect(30, 30, tileW - 60, tileH - 60);
        // Corner coastal tile dots
        ctx.fillStyle = pal.accent;
        for (const [cx, cy] of [[44, 44], [tileW - 44, 44], [44, tileH - 44], [tileW - 44, tileH - 44]]) {
          ctx.beginPath();
          ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.font = '700 72px Georgia, "Times New Roman", serif';
        ctx.fillStyle = pal.ink;
        drawTrackedText(ctx, title, tileW / 2, 104, 9, tileW - 148);
        if (subtitle) {
          // Subtle coastal wave divider
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(tileW * 0.28, 152);
          ctx.lineTo(tileW * 0.46, 152);
          ctx.moveTo(tileW * 0.54, 152);
          ctx.lineTo(tileW * 0.72, 152);
          ctx.stroke();
          ctx.fillStyle = pal.accent;
          drawDiamond(ctx, tileW * 0.5, 152, 6, 4.5);
          ctx.font = '700 24px "Helvetica Neue", Arial, sans-serif';
          ctx.fillStyle = pal.sub;
          drawTrackedText(ctx, subtitle, tileW / 2, 189, 6, tileW - 180);
        }
      } else {
        const pal = chinaPalettes[index % chinaPalettes.length];
        const bg = ctx.createLinearGradient(0, 0, 0, tileH);
        bg.addColorStop(0, pal.top);
        bg.addColorStop(0.5, isChinatown ? pal.top : '#261722');
        bg.addColorStop(1, pal.bot);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, tileW, tileH);
        // Soft lacquer sheen
        const sheen = ctx.createRadialGradient(tileW * 0.5, 24, 24, tileW * 0.5, 64, tileW * 0.54);
        sheen.addColorStop(0, 'rgba(255, 224, 152, 0.14)');
        sheen.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, tileW, tileH);
        // Stepped traditional gold double fretwork frame
        ctx.strokeStyle = pal.gold;
        ctx.lineWidth = 4.5;
        drawSteppedFrame(ctx, 16, 16, tileW - 32, tileH - 32, 18);
        ctx.strokeStyle = 'rgba(233, 191, 104, 0.45)';
        ctx.lineWidth = 1.8;
        drawSteppedFrame(ctx, 28, 28, tileW - 56, tileH - 56, 14);
        // Side geometric medallions
        ctx.fillStyle = pal.gold;
        for (const mx of [74, tileW - 74]) {
          drawDiamond(ctx, mx, tileH / 2, 12, 12);
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(mx, tileH / 2, 18, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.save();
        ctx.font = '700 68px Georgia, "Times New Roman", serif';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        drawTrackedText(ctx, title, tileW / 2 + 2, 105, 7, tileW - 220);
        ctx.fillStyle = pal.ink;
        ctx.shadowColor = 'rgba(255, 200, 96, 0.45)';
        ctx.shadowBlur = 10;
        drawTrackedText(ctx, title, tileW / 2, 102, 7, tileW - 220);
        ctx.restore();
        if (subtitle) {
          ctx.strokeStyle = 'rgba(233, 191, 104, 0.5)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(tileW * 0.24, 152);
          ctx.lineTo(tileW * 0.76, 152);
          ctx.stroke();
          ctx.font = '700 23px "Helvetica Neue", Arial, sans-serif';
          ctx.fillStyle = pal.accent;
          drawTrackedText(ctx, subtitle, tileW / 2, 187, 5, tileW - 220);
        }
      }
      ctx.restore();
    });
  });
  if (!atlas) return [];
  return theme.signs.map((_, index) => {
    const tile = index === 0 ? atlas : atlas.clone();
    tile.repeat.set(0.5, 0.5);
    tile.offset.set((index % 2) * 0.5, (1 - Math.floor(index / 2)) * 0.5);
    return tile;
  });
}

function createShibuyaBladeSigns() {
  const specs = [
    { text: 'SHIBUYA', tag: '109', top: '#0c1830', bot: '#060c1a', accent: '#38e8ff', ink: '#f2fcff' },
    { text: 'KARAOKE', tag: '3F', top: '#1d0f2e', bot: '#0d0718', accent: '#ff52b8', ink: '#fff4fb' },
    { text: 'RAMEN', tag: '24H', top: '#1d1826', bot: '#0f0c16', accent: '#ffd452', ink: '#fff9e6' },
    { text: 'ARCADE', tag: 'B1', top: '#0a212e', bot: '#05111a', accent: '#58f5cf', ink: '#effef9' },
    { text: 'CAFE', tag: '1F', top: '#132138', bot: '#091222', accent: '#79c8ff', ink: '#f4faff' },
    { text: 'LOUNGE', tag: '5F', top: '#241129', bot: '#120816', accent: '#ff7094', ink: '#fff3f6' },
  ];
  const colW = 192;
  const h = 512;
  const atlas = surface(colW * specs.length, h, ctx => {
    specs.forEach((spec, index) => {
      const ox = index * colW;
      ctx.save();
      ctx.translate(ox, 0);
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, spec.top);
      bg.addColorStop(1, spec.bot);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, colW, h);
      // Subtle glass reflection
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(colW * 0.56, 0);
      ctx.lineTo(colW * 0.16, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      // Glowing neon frame
      ctx.save();
      ctx.strokeStyle = spec.accent;
      ctx.shadowColor = spec.accent;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 5;
      ctx.strokeRect(12, 12, colW - 24, h - 24);
      ctx.restore();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(21, 21, colW - 42, h - 42);
      // Top pill badge
      ctx.fillStyle = spec.accent;
      ctx.beginPath();
      ctx.roundRect(38, 34, colW - 76, 40, 10);
      ctx.fill();
      ctx.fillStyle = '#09101c';
      ctx.font = '800 22px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(spec.tag, colW / 2, 55);
      // Stacked uppercase English letters
      const chars = [...spec.text];
      const topPad = 94;
      const botPad = 50;
      const step = (h - topPad - botPad) / chars.length;
      const fontSize = chars.length >= 7 ? 42 : chars.length >= 6 ? 48 : 56;
      ctx.save();
      ctx.fillStyle = spec.ink;
      ctx.shadowColor = spec.accent;
      ctx.shadowBlur = 10;
      ctx.font = `800 ${fontSize}px "Helvetica Neue", Arial, sans-serif`;
      chars.forEach((ch, idx) => {
        ctx.fillText(ch, colW / 2, topPad + step * (idx + 0.5));
      });
      ctx.restore();
      // Bottom glowing accent bar
      ctx.fillStyle = spec.accent;
      ctx.fillRect(54, h - 36, colW - 108, 4);
      ctx.restore();
    });
  });
  if (!atlas) return [];
  return specs.map((_, index) => {
    const tile = index === 0 ? atlas : atlas.clone();
    tile.repeat.set(1 / specs.length, 1);
    tile.offset.set(index / specs.length, 0);
    return tile;
  });
}

function createShibuya109Crown() {
  return surface(1280, 192, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#101d36');
    bg.addColorStop(1, '#081020');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Crisp top & bottom LED accent strips
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(0, 0, w, 10);
    ctx.fillStyle = '#ff4ab3';
    ctx.fillRect(0, h - 10, w, 10);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    for (let sy = 16; sy < h - 16; sy += 8) ctx.fillRect(0, sy, w, 1.5);
    for (const cx of [320, 960]) {
      // Glowing 109 emblem badge
      ctx.save();
      ctx.strokeStyle = '#ff4ab3';
      ctx.shadowColor = '#ff4ab3';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(cx - 240, 44, 152, 104, 22);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#ff54b8';
      ctx.font = '900 66px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('109', cx - 164, h / 2 + 2);
      // Clean English lockup
      ctx.fillStyle = '#f8fbff';
      ctx.font = '800 54px "Helvetica Neue", Arial, sans-serif';
      drawTrackedText(ctx, 'SHIBUYA', cx + 76, h / 2 - 22, 8, 340);
      ctx.fillStyle = '#38e8ff';
      ctx.font = '700 22px "Helvetica Neue", Arial, sans-serif';
      drawTrackedText(ctx, 'CENTER STREET · TOKYO', cx + 76, h / 2 + 34, 5, 340);
    }
  });
}

function createRoomAtlas() {
  return surface(384, 96, (ctx, width, height) => {
    const size = width / 4;
    const palettes = [['#af9276', '#71606a'], ['#6f8491', '#9db0aa'], ['#918d91', '#c3b49e'], ['#735d59', '#ad7865']];
    palettes.forEach(([base, detail], face) => {
      ctx.save();
      ctx.translate(face * size, 0);
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, size, height);
      ctx.strokeStyle = detail;
      if (face === 0) {
        ctx.lineWidth = 3;
        ctx.strokeRect(14, 21, 30, 25);
        ctx.fillStyle = '#78645e';
        ctx.fillRect(17, 24, 24, 19);
        ctx.fillStyle = '#5a4043';
        ctx.fillRect(12, 75, 65, 14);
        const glow = ctx.createRadialGradient(71, 33, 2, 71, 33, 32);
        glow.addColorStop(0, '#ffe5a8');
        glow.addColorStop(1, '#f3c77f00');
        ctx.fillStyle = glow;
        ctx.fillRect(40, 0, 56, 64);
        ctx.fillStyle = '#fff0ba';
        ctx.fillRect(64, 32, 14, 5);
        ctx.fillStyle = '#442f38';
        ctx.fillRect(70, 0, 2, 28);
      } else if (face === 1) {
        ctx.fillStyle = detail;
        for (let y = 20; y < 80; y += 17) {
          ctx.fillRect(8, y, 80, 3);
          for (let x = 10; x < 85; x += 9) ctx.fillRect(x, y - (x % 7 + 5), 4, x % 7 + 5);
        }
      } else if (face === 2) {
        ctx.fillStyle = '#e7dacc';
        ctx.fillRect(30, 38, 36, 20);
        ctx.fillStyle = '#fff3c5';
        ctx.fillRect(36, 42, 24, 12);
      } else {
        ctx.lineWidth = 1;
        for (let y = 10; y < size; y += 10) ctx.strokeRect(0, y, 96, 1);
        ctx.fillStyle = '#976c61';
        ctx.fillRect(20, 25, 54, 46);
        ctx.strokeRect(23, 28, 48, 40);
      }
      const shade = ctx.createRadialGradient(48, 45, 21, 48, 45, 68);
      shade.addColorStop(0, '#160f1d00');
      shade.addColorStop(1, '#160f1d99');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, size, height);
      ctx.restore();
    });
  });
}

export function createTownTextures(theme, seed, language = 'en') {
  const facadeStyle = theme.windowStyle === 'shutters' ? 'panel' : theme.windowStyle;
  const isModernGlass = theme.windowStyle === 'curtain';
  const periodic = { repeat: true };
  const data = { srgb: false, repeat: true };
  const facade = surface(256, 288, (ctx, w, h) => masonry(ctx, w, h, seed, facadeStyle, false), periodic);
  const facadeRoughness = surface(256, 288, (ctx, w, h) => masonry(ctx, w, h, seed, facadeStyle, true), data);
  const concrete = surface(256, 256, (ctx, w, h) => masonry(ctx, w, h, seed ^ 57, 'panel', false), periodic);
  const concreteRoughness = surface(256, 256, (ctx, w, h) => masonry(ctx, w, h, seed ^ 57, 'panel', true), data);
  const shutters = surface(128, 144, (ctx, w, h) => masonry(ctx, w, h, seed, 'shutters', false), periodic);
  const shutterRoughness = surface(128, 144, (ctx, w, h) => masonry(ctx, w, h, seed, 'shutters', true), data);
  const asphalt = surface(256, 256, (ctx, w, h) => grain(ctx, w, h, seed ^ 11, 211, 44), periodic);
  const asphaltRoughness = surface(256, 256, (ctx, w, h) => grain(ctx, w, h, seed ^ 11, 236, 30), data);
  const wetAsphaltRoughness = surface(256, 256, (ctx, w, h) => {
    grain(ctx, w, h, seed ^ 11, 192, 67);
    const random = townRandom(seed ^ 6029);
    for (let index = 0; index < 32; index++) {
      const x = random() * w;
      const y = random() * h;
      const size = 9 + random() * 38;
      const puddle = ctx.createRadialGradient(x, y, 1, x, y, size);
      puddle.addColorStop(0, '#222222c4');
      puddle.addColorStop(0.58, '#3333338a');
      puddle.addColorStop(1, '#33333300');
      ctx.fillStyle = puddle;
      ctx.fillRect(x - size, y - size, size * 2, size * 2);
    }
  }, data);
  const skyline = surface(192, 160, (ctx, w, h) => towerWindows(ctx, w, h, seed, false, isModernGlass), periodic);
  const skylineLit = surface(192, 160, (ctx, w, h) => towerWindows(ctx, w, h, seed, true, isModernGlass), periodic);
  const hasCoast = theme.landmark === 'coastal_pier';
  const oceanNormal = hasCoast ? surface(256, 256, seaNormal, data) : null;
  const foam = hasCoast ? surface(384, 64, (ctx, w, h) => shoreFoam(ctx, w, h, seed)) : null;
  const deck = surface(512, 256, (ctx, w, h) => {
    grain(ctx, w, h, seed ^ 937, 193, 28);
    const random = townRandom(seed ^ 295);
    for (let y = 0; y < h; y += 16) {
      ctx.fillStyle = `rgba(53,34,22,${0.05 + random() * 0.24})`;
      ctx.fillRect(0, y, w, 16);
      ctx.fillStyle = '#584331';
      ctx.fillRect(0, y, w, 1.4);
      ctx.fillStyle = '#e0c7a3';
      ctx.fillRect(0, y + 1.5, w, 0.9);
      for (let index = 0; index < 13; index++) {
        const x = random() * w;
        const lineY = y + 3 + random() * 11;
        ctx.strokeStyle = index % 2 ? '#54391b28' : '#fff0c634';
        ctx.beginPath();
        ctx.moveTo(x, lineY);
        ctx.quadraticCurveTo(x + 30, lineY + 2, x + 60 + random() * 115, lineY - 0.7);
        ctx.stroke();
      }
      for (const x of [5, 118, 252, 374, 501]) {
        ctx.fillStyle = '#4f514c';
        ctx.fillRect(x, y + 6, 2, 2);
      }
    }
  }, periodic);
  const crossing = surface(256, 40, (ctx, w, h) => {
    const random = townRandom(seed ^ 92);
    ctx.fillStyle = isModernGlass ? '#f6f9fe' : '#e2ded5';
    ctx.fillRect(0, 0, w, h);
    for (let index = 0; index < 48; index += 1) {
      ctx.fillStyle = isModernGlass ? 'rgba(120,136,162,.11)' : 'rgba(98,96,102,.19)';
      ctx.fillRect(random() * w, random() * h, 2 + random() * 6, 1 + random() * 2);
    }
  });
  const contact = surface(64, 64, (ctx, w, h) => {
    const pixels = ctx.createImageData(w, h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const index = (y * w + x) * 4;
      const edge = Math.max(Math.abs((x + 0.5) / w - 0.5), Math.abs((y + 0.5) / h - 0.5)) * 2;
      const fade = Math.min(1, Math.max(0, (1 - edge) * 5));
      pixels.data[index] = pixels.data[index + 1] = pixels.data[index + 2] = 255;
      pixels.data[index + 3] = fade * fade * 190;
    }
    ctx.putImageData(pixels, 0, 0);
  });
  const lampPool = surface(64, 64, (ctx, w, h) => {
    const glow = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    glow.addColorStop(0, '#ffffffc0');
    glow.addColorStop(0.42, '#ffffff5a');
    glow.addColorStop(1, '#ffffff00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  });
  const signs = createSigns(theme);
  const roomAtlas = createRoomAtlas();
  const landmarkScreen = theme.landmark === 'scramble_jumbo' ? createJumboScreen() : null;
  const shibuyaCrown = theme.landmark === 'scramble_jumbo' ? createShibuya109Crown() : null;
  const knifeSigns = theme.landmark === 'scramble_jumbo' ? createShibuyaBladeSigns() :
    theme.landmark === 'chinatown_arch' ? ['TEA', 'NOODLE', 'HERBS', 'ROAST'].map((label, idx) => createKnifeSign(label, idx)) : [];
  const knifeSign = theme.landmark === 'scramble_jumbo'
    ? (knifeSigns[0] ?? null)
    : theme.landmark === 'chinatown_arch'
      ? knifeSigns[0]
      : null;
  const arch = theme.landmark === 'chinatown_arch' ? createArch() : null;
  const lantern = theme.landmark === 'chinatown_arch' ? createLantern() : null;
  const all = [
    facade, facadeRoughness, concrete, concreteRoughness, shutters, shutterRoughness, asphalt,
    asphaltRoughness, wetAsphaltRoughness, skyline, skylineLit, oceanNormal, foam, deck,
    crossing, contact, lampPool, ...signs, roomAtlas,
    landmarkScreen, shibuyaCrown, ...knifeSigns,
    arch, lantern,
  ].filter(Boolean);
  return {
    facade, facadeRoughness, concrete, concreteRoughness, shutters, shutterRoughness, asphalt,
    asphaltRoughness, wetAsphaltRoughness, skyline, skylineLit, oceanNormal, foam, deck,
    crossing, contact, lampPool, signs, roomAtlas,
    landmarkScreen, shibuyaCrown, knifeSigns, knifeSign, arch, lantern,
    dispose: () => all.forEach(item => item.dispose()),
  };
}

function createJumboScreen() {
  return surface(1024, 768, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#071126');
    grad.addColorStop(0.55, '#0f2247');
    grad.addColorStop(1, '#1f0e38');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Subtle architectural glass diagonal reflection
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.beginPath();
    ctx.moveTo(w * 0.1, 0);
    ctx.lineTo(w * 0.42, 0);
    ctx.lineTo(w * 0.2, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    // Top minimal live ticker header
    ctx.fillStyle = 'rgba(6, 12, 26, 0.65)';
    ctx.fillRect(0, 0, w, 72);
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(0, 72, w, 3);
    ctx.font = '700 24px "Helvetica Neue", Arial, sans-serif';
    ctx.fillStyle = '#cbeeff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('TOKYO  ·  SHIBUYA CROSSING', 44, 37);
    ctx.fillStyle = '#ff4ab3';
    ctx.beginPath();
    ctx.arc(w - 178, 36, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText('LIVE 24H', w - 44, 37);
    // Crisp circular 109 emblem (true 1:1 circle on 1024x768)
    const cx = 244;
    const cy = 340;
    ctx.save();
    ctx.strokeStyle = '#38e8ff';
    ctx.shadowColor = '#38e8ff';
    ctx.shadowBlur = 24;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 148, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ff4ab3';
    ctx.shadowColor = '#ff4ab3';
    ctx.shadowBlur = 16;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 126, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(10, 18, 40, 0.86)';
    ctx.beginPath();
    ctx.arc(cx, cy, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#ff4ab3';
    ctx.shadowBlur = 16;
    ctx.font = '900 104px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('109', cx, cy + 4);
    ctx.restore();
    // Clean modern editorial typography block on the right
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#38e8ff';
    ctx.shadowBlur = 18;
    ctx.font = '900 94px "Helvetica Neue", Arial, sans-serif';
    drawTrackedText(ctx, 'SHIBUYA', 688, 266, 8, 520);
    ctx.restore();
    ctx.fillStyle = '#ffe45e';
    ctx.font = '800 44px "Helvetica Neue", Arial, sans-serif';
    drawTrackedText(ctx, 'SCRAMBLE', 688, 356, 12, 500);
    // Clean glowing divider bar
    const bar = ctx.createLinearGradient(448, 0, 932, 0);
    bar.addColorStop(0, '#38e8ff');
    bar.addColorStop(1, '#ff4ab3');
    ctx.fillStyle = bar;
    ctx.fillRect(448, 404, 480, 5);
    ctx.fillStyle = '#b4eaff';
    ctx.font = '700 26px "Helvetica Neue", Arial, sans-serif';
    drawTrackedText(ctx, 'CENTER STREET · VISION', 688, 452, 6, 500);
    // Refined translucent neon ribbons along the bottom band
    for (let index = 0; index < 5; index++) {
      ctx.strokeStyle = index % 2 ? 'rgba(56, 232, 255, 0.52)' : 'rgba(255, 74, 179, 0.52)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      const baseY = 582 + index * 28;
      ctx.moveTo(0, baseY);
      ctx.bezierCurveTo(260, baseY - 58, 620, baseY + 62, w, baseY - 18);
      ctx.stroke();
    }
    // Crisp outer LED bezel + subtle scanlines
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.45)';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = 'rgba(6, 10, 20, 0.18)';
    for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 1.4);
  });
}

function createKnifeSign(text, index = 0) {
  const palettes = [
    { top: '#4c1421', bot: '#290911', gold: '#ecc26b', accent: '#ff8a6b', ink: '#fff2cc' },
    { top: '#133a33', bot: '#0a211d', gold: '#ebc470', accent: '#76e8c2', ink: '#fff3d4' },
    { top: '#3c1524', bot: '#210a14', gold: '#f0c872', accent: '#ff967d', ink: '#fff1cc' },
    { top: '#2b1b1d', bot: '#180e10', gold: '#e8bf68', accent: '#7ce6c0', ink: '#fff0c8' },
  ];
  const pal = palettes[index % palettes.length];
  return surface(192, 512, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, pal.top);
    bg.addColorStop(1, pal.bot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Subtle lacquer highlight
    const sheen = ctx.createRadialGradient(w * 0.5, 48, 8, w * 0.5, 96, w * 0.9);
    sheen.addColorStop(0, 'rgba(255, 224, 152, 0.14)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
    // Stepped traditional gold double border
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 5;
    drawSteppedFrame(ctx, 12, 12, w - 24, h - 24, 14);
    ctx.strokeStyle = 'rgba(236, 194, 107, 0.48)';
    ctx.lineWidth = 1.8;
    drawSteppedFrame(ctx, 22, 22, w - 44, h - 44, 10);
    // Top & bottom geometric gold diamond medallions
    ctx.fillStyle = pal.gold;
    drawDiamond(ctx, w / 2, 50, 12, 12);
    drawDiamond(ctx, w / 2, h - 50, 12, 12);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(42, 74);
    ctx.lineTo(w - 42, 74);
    ctx.moveTo(42, h - 74);
    ctx.lineTo(w - 42, h - 74);
    ctx.stroke();
    // Stacked uppercase English letters
    const chars = [...text.toUpperCase()];
    const topPad = 88;
    const botPad = 88;
    const step = (h - topPad - botPad) / chars.length;
    const fontSize = chars.length >= 6 ? 48 : chars.length >= 5 ? 54 : 64;
    ctx.save();
    ctx.font = `700 ${fontSize}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(255, 204, 102, 0.45)';
    ctx.shadowBlur = 10;
    chars.forEach((character, idx) => {
      const cy = topPad + step * (idx + 0.5);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillText(character, w / 2 + 2, cy + 2);
      ctx.fillStyle = pal.ink;
      ctx.fillText(character, w / 2, cy);
    });
    ctx.restore();
  });
}

function createArch() {
  return surface(1408, 196, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#521523');
    bg.addColorStop(0.5, '#3d0f1a');
    bg.addColorStop(1, '#290910');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Warm top sheen
    const glow = ctx.createRadialGradient(w * 0.5, 20, 20, w * 0.5, 64, w * 0.45);
    glow.addColorStop(0, 'rgba(255, 224, 140, 0.16)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    // Stepped traditional gold fretwork border
    ctx.strokeStyle = '#ebb85c';
    ctx.lineWidth = 5;
    drawSteppedFrame(ctx, 12, 12, w - 24, h - 24, 16);
    ctx.strokeStyle = 'rgba(235, 184, 92, 0.52)';
    ctx.lineWidth = 2;
    drawSteppedFrame(ctx, 24, 24, w - 48, h - 48, 12);
    // Flanking geometric gold fretwork medallions
    for (const mx of [136, w - 136]) {
      ctx.strokeStyle = '#ebb85c';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(mx, h / 2, 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ebb85c';
      drawDiamond(ctx, mx, h / 2, 14, 14);
      ctx.strokeStyle = 'rgba(235, 184, 92, 0.65)';
      ctx.lineWidth = 2;
      const dir = mx < w / 2 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(mx + dir * 40, h / 2);
      ctx.lineTo(mx + dir * 96, h / 2);
      ctx.stroke();
    }
    // Wide-tracked embossed serif CHINATOWN
    ctx.save();
    ctx.font = '700 84px Georgia, "Times New Roman", serif';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    drawTrackedText(ctx, 'CHINATOWN', w / 2 + 3, h / 2 + 5, 18, w - 420);
    ctx.fillStyle = '#ffe394';
    ctx.shadowColor = 'rgba(255, 200, 92, 0.45)';
    ctx.shadowBlur = 12;
    drawTrackedText(ctx, 'CHINATOWN', w / 2, h / 2 + 2, 18, w - 420);
    ctx.restore();
  });
}

function createLantern() {
  return surface(128, 64, (ctx, w, h) => {
    const glow = ctx.createLinearGradient(0, 0, 0, h);
    glow.addColorStop(0, '#8c1630');
    glow.addColorStop(0.5, '#ff9b62');
    glow.addColorStop(1, '#a12639');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#912239';
    for (let x = 0; x < w; x += 12) ctx.fillRect(x, 0, 1, h);
  });
}

export function createWindowMaterial(atlas, windowColor, skyColor, daylight) {
  const material = new MeshBasicMaterial({ color: atlas ? 0xffffff : windowColor });
  if (!atlas) return material;
  material.customProgramCacheKey = () => 'town-parallax-room-v2';
  const glassDay = { value: daylight ? 1 : 0 };
  const roomTint = { value: new Color(windowColor) };
  material.userData.setDaylight = amount => {
    glassDay.value = amount;
    roomTint.value.set(windowColor).multiplyScalar(1.55 - 0.88 * amount);
  };
  material.userData.setDaylight(glassDay.value);
  material.onBeforeCompile = shader => {
    shader.uniforms.townRoomAtlas = { value: atlas };
    shader.uniforms.townRoomTint = roomTint;
    shader.uniforms.townGlassTint = { value: new Color(skyColor) };
    shader.uniforms.townGlassDay = glassDay;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      varying vec2 townWindowUv;
      varying vec3 townWindowPoint;
      varying vec3 townWindowNormal;
    `).replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 townPoint = vec4(transformed, 1.0);
      vec3 townNormal = vec3(0.0, 0.0, 1.0);
      #ifdef USE_INSTANCING
        townPoint = instanceMatrix * townPoint;
        townNormal = mat3(instanceMatrix) * townNormal;
      #endif
      townWindowUv = uv;
      townWindowPoint = (modelMatrix * townPoint).xyz;
      townWindowNormal = normalize(mat3(modelMatrix) * townNormal);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      uniform sampler2D townRoomAtlas;
      uniform vec3 townRoomTint;
      uniform vec3 townGlassTint;
      uniform float townGlassDay;
      varying vec2 townWindowUv;
      varying vec3 townWindowPoint;
      varying vec3 townWindowNormal;
      vec3 townParallaxRoom() {
        vec2 st = townWindowUv;
        vec3 normal = normalize(townWindowNormal);
        vec3 tangent = vec3(normal.z, 0.0, -normal.x);
        vec3 incoming = normalize(townWindowPoint - cameraPosition);
        vec3 ray = vec3(dot(incoming, tangent) * 0.48, incoming.y * 0.65, -dot(incoming, normal));
        vec3 wall = vec3(ray.x > 0.0 ? 1.0 - st.x : st.x, ray.y > 0.0 ? 1.0 - st.y : st.y, 1.0);
        vec3 t = wall / max(abs(ray), vec3(0.0001));
        vec3 hit = vec3(st, 0.0) + min(min(t.x, t.y), t.z) * ray;
        float face = 0.0;
        vec2 inside = hit.xy;
        if (t.x < min(t.y, t.z)) {
          face = 1.0;
          inside = vec2(ray.x > 0.0 ? hit.z : 1.0 - hit.z, hit.y);
        } else if (t.y < min(t.x, t.z)) {
          face = ray.y > 0.0 ? 2.0 : 3.0;
          inside = vec2(hit.x, hit.z);
        }
        inside = clamp(inside, 0.025, 0.975);
        vec3 room = texture2D(townRoomAtlas, vec2((inside.x + face) / 4.0, inside.y)).rgb;
        float facing = clamp(-dot(incoming, normal), 0.0, 1.0);
        vec3 reflected = reflect(incoming, normal);
        float horizon = smoothstep(-0.28, 0.28, reflected.y + (st.y - 0.5) * 0.24);
        vec3 reflectedSky = townGlassTint * mix(0.56, 1.26, horizon);
        float reflection = pow(1.0 - facing, 3.0) * mix(0.30, 0.46, townGlassDay) + mix(0.08, 0.35, townGlassDay);
        float mullion = min(smoothstep(0.013, 0.025, abs(st.x - 0.5)), smoothstep(0.013, 0.022, abs(st.y - 0.54)));
        return mix(vec3(0.075, 0.064, 0.078), mix(room * townRoomTint, reflectedSky, reflection), mullion);
      }
    `).replace('#include <map_fragment>', 'diffuseColor.rgb *= townParallaxRoom();');
  };
  return material;
}
