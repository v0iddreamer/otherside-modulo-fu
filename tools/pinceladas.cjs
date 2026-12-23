/**
 * Gera as folhas de pinceladas do leque: styles/leque/<textura>-tracos.webp e, quando a textura tem grão, <textura>-grao.webp.
 * O ruído é calculado aqui, uma vez, para a mesa não pagar por ele a cada comando aberto.
 * Cada folha tem 4 linhas de 1280 × 240 (três traços comuns e o do comando escolhido), gravadas a 75%.
 */
const { chromium } = require('playwright');
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

/** Frequência do ruído (x, y), quanto a borda se desfaz e o tipo de grão (0 nenhum, 1 claro, 2 escuro). */
const TEXTURES = { seca: [0.012, 0.09, 46, 1], nanquim: [0.004, 0.02, 34, 0], aquarela: [0.018, 0.03, 40, 1], giz: [0.05, 0.7, 30, 2], spray: [0.55, 0.55, 58, 0] };
const [W, H, K] = [1280, 240, 0.75];
const LEFT = 240; // o traço começa em x = 300 e a linha da folha, em 240

const stroke = (row, wash) => {
  const big = row === 3;
  const L = big ? 1440 : 1290;
  const w = 62;
  return `<path transform="translate(${-LEFT},${row * H + H / 2})" d="M300 ${-w * 0.5} L${L - 90} ${-w * (big ? 0.98 : 0.72)} L${L} ${-w * 0.25} L${L - 40} ${w * 0.05} L${L + 16} ${w * 0.4} L${L - 110} ${w * (big ? 0.95 : 0.7)} L300 ${w * 0.5}Z" fill="#fff"${wash ? ' fill-opacity=".8" stroke="#fff" stroke-width="9"' : ''}/>`;
};
const page = (body, defs) => `<body style="margin:0"><svg width="${W * K}" height="${H * 4 * K}" viewBox="0 0 ${W} ${H * 4}"><defs>${defs}</defs>${body}</svg>`;

(async () => {
  const br = await chromium.launch();
  const p = await br.newPage({ viewport: { width: W * K, height: H * 4 * K } });
  const save = async (name, html, quality, clip, shrink = 1) => {
    await p.setContent(html);
    const png = (await p.screenshot({ omitBackground: true, clip })).toString('base64');
    const url = await p.evaluate(async ([src, q, k]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${src}`;
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: img.width * k, height: img.height * k });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/webp', q);
    }, [png, quality, shrink]);
    const file = Buffer.from(url.split(',')[1], 'base64');
    writeFileSync(resolve(__dirname, '../styles/leque', `${name}.webp`), file);
    console.log(name, `${Math.round(file.length / 1024)} KB`);
  };
  for (const [name, [fx, fy, rough, grain]] of Object.entries(TEXTURES)) {
    const wash = name === 'aquarela';
    await save(`${name}-tracos`, page(`<g filter="url(#r)">${[0, 1, 2, 3].map((i) => stroke(i, wash)).join('')}</g>`,
      `<filter id="r" x="0" y="0" width="${W}" height="${H * 4}" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency="${fx} ${fy}" numOctaves="3" seed="3"/><feDisplacementMap in="SourceGraphic" scale="${rough}" xChannelSelector="R" yChannelSelector="G"/></filter>`), 0.8);
    if (!grain) continue;
    const dark = grain === 2;
    await save(`${name}-grao`, page(`<rect width="${W}" height="${H * 2}" filter="url(#g)"/>`,
      `<filter id="g" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="${dark ? '.02 .5' : wash ? '.004 .008' : '.006 .05'}" numOctaves="4" seed="9"/><feColorMatrix values="${dark ? '0 0 0 0 .04  0 0 0 0 .03  0 0 0 0 .09  5 0 0 0 -2.7' : '0 0 0 0 .5  0 0 0 0 .7  0 0 0 0 1  2.2 0 0 0 -.9'}"/></filter>`), 0.5, { x: 0, y: 0, width: W * K, height: H * 2 * K }, 0.6);
  }
  // Pixel: a névoa da torre
  await p.setViewportSize({ width: 550, height: 540 });
  await save('pixel-nevoa', `<body style="margin:0"><svg width="550" height="540" viewBox="0 0 1100 1080"><filter id="n" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".006 .011" numOctaves="4" seed="7"/><feColorMatrix values="0 0 0 0 .55  0 0 0 0 .75  0 0 0 0 1  1.9 0 0 0 -.75"/></filter><rect width="1100" height="1080" filter="url(#n)"/></svg>`, 0.5, undefined, 0.5);
  await br.close();
})();
