import woolFace from './wool-reference.png';
import redPortrait from './portraits/red.png';
import tealPortrait from './portraits/teal.png';
import purplePortrait from './portraits/purple.png';
import orangePortrait from './portraits/orange.png';
import greenPortrait from './portraits/green.png';
import bluePortrait from './portraits/blue.png';
import { developmentGrids } from './developmentGrids';
import knightFace from './development/knight.png';
import roadFace from './development/road.png';
import plentyFace from './development/plenty.png';
import monopolyFace from './development/monopoly.png';
import victoryFace from './development/victory.png';

/** Each letter represents one swatch from tokens.css. A dot is transparent. */
export const ink = {
  x: 'ink', d: 'shadow', b: 'bark', w: 'wood', t: 'tan', p: 'paper', i: 'ivory',
  y: 'gold', a: 'amber', r: 'red', o: 'clay', c: 'coral', f: 'pine', g: 'forest',
  l: 'leaf', m: 'grass', h: 'lime', s: 'slate', z: 'stone', n: 'snow', u: 'deep',
  v: 'ocean', e: 'surf', q: 'foam', k: 'violet', j: 'skin', A: 'piece', B: 'piece-light', C: 'piece-dark',
  X: 'icon-outline', D: 'knight-steel', E: 'knight-steel-dark',
  F: 'knight-steel-light', G: 'knight-steel-pale', H: 'knight-steel-shine',
  I: 'knight-steel-shadow', J: 'knight-visor', K: 'knight-cloak-dark',
  L: 'knight-cloak', M: 'knight-cloak-light', N: 'crown-gold',
  O: 'crown-gold-light', P: 'crown-gold-mid', Q: 'crown-gold-shade',
  R: 'crown-gold-dark', S: 'crown-gold-deep', T: 'crown-ruby',
  U: 'crown-ruby-light', V: 'crown-ruby-dark', W: 'crown-sapphire',
  Y: 'crown-peridot', Z: 'crown-emerald', 0: 'crown-brass',
} as const;
export type Ink = keyof typeof ink;
export type Bitmap = string[];

export function bitmap(rows: string): Bitmap {
  return rows.trim().split(/\s+/);
}

export function sheet(width: number, height: number, fill = '.') {
  const pixels = Array.from({ length: height }, () => Array<string>(width).fill(fill));
  function rect(x: number, y: number, w: number, h: number, color: string) {
    for (let row = Math.max(0, y); row < Math.min(height, y + h); row++) {
      for (let col = Math.max(0, x); col < Math.min(width, x + w); col++) {
        pixels[row][col] = color;
      }
    }
  }
  function stamp(sprite: Bitmap, x: number, y: number) {
    sprite.forEach((row, dy) => {
      Array.from(row).forEach((color, dx) => {
        if (color !== '.') rect(x + dx, y + dy, 1, 1, color);
      });
    });
  }
  return { rect, stamp, rows: () => pixels.map((row) => row.join('')) };
}

/** Coalesce adjacent pixels into runs, then emit one path per swatch. */
export function compile(rows: Bitmap) {
  const paths = new Map<string, string[]>();
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const color = row[x];
      let end = x + 1;
      while (row[end] === color) end++;
      if (color in ink) {
        const runs = paths.get(color) ?? [];
        runs.push(`M${x} ${y}h${end - x}v1H${x}z`);
        paths.set(color, runs);
      }
      x = end;
    }
  });
  return {
    width: Math.max(...rows.map((row) => row.length)),
    height: rows.length,
    paths: Array.from(paths, ([color, runs]) => ({
      fill: `var(--px-${ink[color as Ink]})`, d: runs.join(''),
    })),
  };
}

export const pine = bitmap(`
....f....
...flf...
...lgl...
..fllgf..
..lgggf..
.fllgggf.
.llgggff.
fllgggfff
llggfffff
..fwbff..
...wb....
`);
export const oak = bitmap(`
...fff...
..fllgf..
.fllgggf.
fllglgff.
flggggff.
.fgggff..
..ffb....
...wb....
`);
export const sheep = bitmap(`
..nnnn..
.iniinz.
.niiizdx
.xzzzdx.
..x.x...
`);
export const wheat = bitmap(`
.y..i..
.yy.i.y
.a.yy.y
yayaayy
yaaaaya
.aaaya.
..ab...
`);
export const peak = bitmap(`
......x......
.....xnx.....
.....inz.....
....inniw....
...snnizss...
...znzzzsss..
..szszszzssd.
.szsszszzssdd
.zsszszssdddd
sssszsddddddd
`);
export const cactus = bitmap(`
...f...
...lf..
.g.lf..
.gfll.g
.lglf.g
..flggf
...lf..
...lf..
`);
const kiln = bitmap(`
....s....
...sz....
...x.....
..xox....
.xoccx...
.xcooox..
xoccroox.
xooaxrox.
xrrxyrxx.
.bbbbbb..
`);
const clay = bitmap(`
..ooccc...
.occoocor.
cooorroorr
.orrbrrrb.
..rbbrbb..
`);
const rock = bitmap(`
..zz...
.znzs..
zzsss..
.szssd.
`);
const skull = bitmap(`
.iii.
ipppi
ixpxi
.ppp.
..p..
`);
export const ship = bitmap(`
.......x.......
.......wcr.....
.......w.......
......iw.......
.....ipw..i....
....ippw.ip....
...ipppwipp....
..ippppwipp....
..wwwwwwwww....
xwwwwwwwwwwwwx.
.xbbbbbbbbbbx..
..xxxxxxxxxx...
..ee.qee.eee...
`);
export const dock = bitmap(`
.xxxxx.
xwwtwwx
xbbtbbx
xwwtwwx
xbbtbbx
xwwtwwx
xbtbtbx
.xxxxx.
`);

// The card illustrations and the small icons are drawn independently.
const wood = bitmap(`
................
.........xxx....
........xwwwx...
......xxwbwwbx..
.....xbwbwwbbx..
....xpppwwbbx...
...xpttppbbxxx..
...xptptpbxxwwx.
...xptttpxxwwwx.
..xxxpppxbwwwbx.
.xpppxxxpppwbbx.
xptttpxpttppbbx.
xptptpxptptpbx..
xppttpxptttpx...
.xpppx.xpppx....
..xxx...xxx.....
`);
const brick = bitmap(`
................
................
................
.....xxxxxxx....
....xcoooorx....
....xrrrrrbx....
....xrrrrrbx....
..xxxbbbbbbxxx..
.xootoxooooorx..
.xrrrrxoorrrbx..
.xrrrrxorrrrbx..
.xbbbbxbbbbbbx..
.xxxxxxxxxxxxx..
................
................
................
`);
const wool = bitmap(`
................
................
....xxwxxx......
...xniziinxx....
..xniiiiiiiix...
.xniiiiiizziix..
.xiiiiiixdddddx.
.xniiiiidxdxddx.
.xnniiiiidddddx.
..xnnnininddddx.
..xnnnpnnnnxxx..
...xxxxxxxx.....
...xbx..xbx.....
...xx...xx......
................
................
`);

const cutLog = bitmap(`
......................xx..
.................xxxxxttx.
............xxxxxttttttttx
.......xxxxxttttttttwwwwwx
..xxxxxxtttttttwwwwwwwwwwx
.xxpppppxttwwwwwwwwwwbbwwx
.xptttttpxwwwwwwwbbbbbbbwx
xptwwwwtpxwwwwbbbbbbbbbbx.
xptwbtwtppxwbbbbbbbbbbxx..
xptwwwwtptxbbbbbbxxxxx....
.xpttttptxbbxxxxx.........
.xppppttx.xx..............
..xxxxxx..................
`);

const clayBrick = bitmap(`
..xxxxxxxxxx..
.xcccccccccox.
xcccccccccoox.
xoooooooorrbx.
xoooooorrrrbx.
xoooorrrrrbbx.
xrrrrrrrrbbbx.
xxxxxxxxxxxxx.
`);

const axe = bitmap(`
..xxx..
.xxzsx.
xzzzsxx
.xxxxx.
...xtx.
...xtx.
....xtx
....xtx
....xtx
.....xx
.....xx
`);

function resourceGround(terrain: 'forest' | 'clay' | 'meadow') {
  const art = sheet(32, 32);
  const speck = { forest: 'f', clay: 'r', meadow: 'g' }[terrain];
  art.rect(5, 27, 22, 2, 'd');
  art.rect(8, 29, 16, 1, 'd');
  for (const [x, y] of [[2, 25], [3, 29], [6, 29], [12, 30], [20, 29], [26, 29], [29, 26], [30, 28]]) {
    art.rect(x, y, 1, 1, speck);
  }
  return art;
}

function lumberSubject() {
  const art = sheet(40, 28);
  art.stamp(axe, 32, 5);
  art.stamp(cutLog, 1, 12);
  art.stamp(cutLog, 12, 13);
  art.stamp(cutLog, 7, 4);
  return art.rows();
}

function lumberCard(chipX: number, chipY: number) {
  const art = sheet(40, 28);
  art.rect(4, 25, 34, 1, 'd');
  art.rect(8, 26, 26, 1, 'd');
  art.rect(5, 26, 2, 1, 'd');
  art.rect(35, 26, 2, 1, 'd');
  art.stamp(lumberSubject(), 0, 0);
  art.stamp(bitmap(`.ti.
xwwx`), chipX, chipY);
  return art.rows();
}

function brickCard() {
  const art = resourceGround('clay');
  for (const [x, y] of [[5, 20], [17, 20], [2, 14], [14, 14], [5, 8], [17, 8]]) {
    art.stamp(clayBrick, x, y);
  }
  // The staggered rows leave a thin, pale mortar joint between the faces.
  art.rect(5, 21, 19, 1, 't');
  art.rect(6, 15, 20, 1, 'p');
  art.rect(17, 12, 1, 3, 't');
  art.rect(14, 17, 1, 3, 't');
  art.rect(17, 23, 1, 4, 't');
  art.rect(6, 12, 1, 1, 'o');
  art.rect(24, 24, 1, 1, 'r');
  return art.rows();
}

function idleFrame(pixels: Bitmap, x: number, y: number, width = 32) {
  const frame = sheet(width, 32);
  frame.stamp(pixels, x, y);
  return compile(frame.rows());
}

type CardArt = ReturnType<typeof compile> & {
  idle: ReturnType<typeof compile>[];
  replaceDuringIdle?: boolean;
  image?: string;
};

const grain = bitmap(`
................
.........x......
........xyx.....
......xxyyx.....
.....xyayixxx...
.....xyyaayyx...
....xyiyayyix...
....xyyaaaax....
...xiiyayyix....
...xyaaayix.....
...xyyaaaax.....
...xiiayyx......
....xaaiix......
....xaxxx.......
...xax..........
...xx...........
`);
const ore = bitmap(`
................
.......xxx......
.....xxnnzx.....
....xznnzzsx....
...xzznzzsssx...
..xznzszzsssdx..
..xzzszzszssdx..
..xzsszszsssddx.
.xsszzzssssdddx.
.xsssssddsdddx..
..xddssddddxx...
...xxxxxxxx.....
................
................
................
................
`);

// Preserve the original silhouettes and tune just a few card-face highlights.
const grainFace = grain.map((row, y) =>
  y === 5 ? row.replace('xa.xy', 'xa.xi') : y === 10 ? row.replace('yayax', 'yiyax') : row,
);
const oreFace = ore.map((row, y) =>
  y === 3 ? row.replace('znnzz', 'zninz') : y === 8 ? row.replace('ssssddd', 'sssdddd') : row,
);

// Move only the tip so the grain stays rooted while it sways.
function grainSway(lastMovingRow: number) {
  return compile(grainFace.map((row, y) =>
    y > 0 && y <= lastMovingRow ? row.slice(0, 8) + '.' + row.slice(8, 15) : row,
  ));
}

export const resourceCardArt: Record<'wood' | 'brick' | 'sheep' | 'wheat' | 'ore', CardArt> = {
  wood: {
    ...compile(lumberCard(29, 25)),
    idle: [compile(lumberCard(30, 22)), compile(lumberCard(31, 24))],
    replaceDuringIdle: true,
  },
  brick: {
    ...compile(brickCard()),
    idle: [idleFrame(bitmap(`..i..
..i..
iipii
..i..
..i..`), 21, 8), idleFrame(bitmap(`.i.
ipi
.i.`), 22, 9)],
  },
  sheep: {
    width: 40, height: 32, paths: [], image: woolFace,
    idle: [idleFrame(['d'], 31, 12, 40), idleFrame(['s'], 31, 12, 40)],
  },
  wheat: {
    ...compile(grainFace),
    idle: [grainSway(3), grainSway(2)],
    replaceDuringIdle: true,
  },
  ore: {
    ...compile(oreFace),
    idle: [idleFrame(['ii'], 7, 2, 16), idleFrame(['i'], 8, 3, 16)],
  },
};

export const resourceSilhouettes = {
  wood: compile(lumberSubject().map((row) => row.replace(/[^.]/g, 'x'))),
  sheep: resourceCardArt.sheep,
};

export function hasResourceCardArt(name: string): name is keyof typeof resourceCardArt {
  return Object.hasOwn(resourceCardArt, name);
}

type DevelopmentArtName = keyof typeof developmentGrids;
export const developmentArtNames = Object.keys(developmentGrids) as DevelopmentArtName[];
const developmentFaces = {
  devKnight: knightFace,
  devRoad: roadFace,
  devPlenty: plentyFace,
  devMonopoly: monopolyFace,
  devVictory: victoryFace,
} satisfies Record<DevelopmentArtName, string>;

// Each idle pose changes just a few pixels over the reference drawing.
const developmentIdle: Record<DevelopmentArtName, [number, number, string][]> = {
  devKnight: [[18, 10, 'q....q'], [23, 10, 'q']],
  devRoad: [[5, 20, '.t\nt.'], [4, 19, 'p']],
  devPlenty: [[27, 4, 'i'], [28, 5, 'p']],
  devMonopoly: [[15, 4, 'ii'], [18, 4, 'i']],
  devVictory: [[18, 5, 'h'], [19, 6, 'h']],
};

function buildDevelopmentArt(name: DevelopmentArtName): { card: CardArt; image: string } {
  const idle = developmentIdle[name].map(([x, y, pixels]) => {
    const frame = sheet(40, 28);
    frame.stamp(bitmap(pixels), x, y);
    return compile(frame.rows());
  });
  return {
    card: { width: 40, height: 28, paths: [], idle },
    image: developmentFaces[name],
  };
}

export const developmentArt = Object.fromEntries(
  developmentArtNames.map((name) => [name, buildDevelopmentArt(name)]),
) as Record<DevelopmentArtName, ReturnType<typeof buildDevelopmentArt>>;

export function hasDevelopmentArt(name: string): name is DevelopmentArtName {
  return Object.hasOwn(developmentArt, name);
}

const settlement = bitmap(`
..............xxxx..
..............xzsx..
.........xx...xzsx..
........xBAx..xzsx..
.......xBBAAx.xzsx..
......xBBAAAAxxzsx..
.....xBBACAAAAxzsx..
....xBBAAAACAAAxxx..
...xBBACAAAAACAACx..
..xBBAAAxxxxAAAACCx.
.xBBACAAxyyxAACAACx.
xBBAAAAAxyyxAAAAACCx
xCCCCCCCxxxxCCCCCCCx
xxxxxxxxxxxxxxxxxxxx
..xpiiiiiiiipppptx..
..xpixxxxipxxxxptx..
..xpixyyxipxwwxptx..
..xpixyyxipxwbxptx..
..xpixxxxipxwyxptx..
..xzzzzzzzzxwbxssx..
.dxxxxxxxxxxxxxxxxd.
..dddddddddddddddd..
`);
const city = bitmap(`
.....................xxxxxxx..
.....................xBBBBBx..
.....................xAAAAxx..
.....................xxxxxxx..
....................xxx.......
....................xCx.......
...................xBACx......
..................xBAAACx.....
.................xBBAAACCx....
........xxxx....xBBAAAAACCx...
.......xBBCCx..xBBBAAAAACCCx..
......xBBAACCxxBBBAAAAAAACCCx.
.....xBBACAACCxxxxxxxxxxxxxxx.
....xBBAAAAAACCxxnnzzzzzssx...
...xBBACAAAACACCxnnzxxxzssx...
..xBBAAAAAAAAAACCxnzxyxsssx...
.xBBACAAAACAAACACCxzxyxzssx...
xCCCCCCCCCCCCCCCCCCxxyxzssx...
xxxxxxxxxxxxxxxxxxxxxxxzssx...
..xiiiiiiiippppttxnzzzzzssx...
..xixxxxxxxxxxxxtxnzsszzssx...
..xixyyxxwwxxyyxtxnzzzzzssx...
..xixyyxxwbxxyyxtxnzzzzzssx...
..xixxxxxwbxxxxxtxnzzzssssx...
..xiiiiixwbxpppttxnzzzzzssx...
..xzzzzzxwbxzzzttxnzzsszssx...
..xxxxxxxxxxxxxxxxxxxxxxxxx...
dxxxxxxxxxxxxxxxxxxxxxxxxxxxd.
..dddddddddddddddddddddddddd..
`);
const robber = bitmap(`
......xxxx......
.....xddddx.....
....xdsdsddx....
...xdsssdddx....
...xdssxxxxdx...
..xdssxrxrxdx...
..xdssxxxxxdx...
..xdsdkdddkdx...
...xddkdddxx....
..xxkdkkddxxx...
..xdkddkddxdx...
.xddkddkddxddx..
.xddkddkdddddxx.
.xddkdddkdddddx.
xxxxxxxxxxxxxxxx
`);
const road = bitmap(`
..xxxxxxxxxxxx..
.xBBBBBBBBBBBBx.
xBAACAAACAAACAAx
xCCCCCCCCCCCCCCx
xAACAAACAAACAACx
.xCCCCCCCCCCCCx.
..xxxxxxxxxxxx..
`);
const harborDeck = bitmap(`
...xxxxxxxxxxxxxx...
..xwtpttttttttptwx..
.xwxxxwwwwwwxxxwwx.
.xwxixbttttbxixwwx.
xwtxwxwwwwwwxwxwtwx
xwwxxxbttttbxxxwwbx
xwtttttwwwwtttttwbx
xwxxxwwwwwwwwxxxwbx
xwxytxbttttbxptxwbx
xwxbbxbwwwwbxwbxwbx
xwxxxwwwwwwwwxxxwbx
xwttttttttttttttwbx
xxbbbbbbbbbbbbbbbxx
.xxbxxbbbbbbxxbxx..
...xxx......xxx....
`);
const harborShip = ship.map((row, y) => y === 1 ? '.......wBBCA...' : row);
const mooring = bitmap(`
..xxx..
.xytyx.
.xwtbx.
.xwtbx.
xwwbbbx
xxxxxxx
`);
const crown = bitmap(`
.......X........
......XYX.......
.X....XXX....X..
XWX...XNX...XZX.
XQOX.XONPX.X0SX.
.XNNXNONNQXPPX..
.XQNNONTNPPPSX..
..XQNNTUVPPRX...
..XRRRRVRSSSX...
..XPNONPPPPRX...
..XXXXXXXXXXX...
`);
const knight = bitmap(`
.....XXXXX......
...XXGGFDEXX....
..XDGHFDDDEIX...
..XFDDDDDEEEX...
..XDXXXXXXXIX...
..XDXJXXXJXIX...
..XDDGGDDDEIX...
...XDDGDEEIX....
....XDFEEIX.....
...XXXIIIXXX....
..XLKXXXXXKKX...
.XMLMKKKKKKLLX..
.XKMLMMMMKLLKX..
XXXXXXXXXXXXXXX.
`);
const monopoly = bitmap(`
................
......xxx.......
....xxyyaxx.....
...xyiayyayx....
...xyiayayyx....
...xyyyayyax....
....xaaaaax.....
.....xxxxx......
...xxx...xxx....
.xxyyax.xyyaxx..
.xyiyyaxyyiayx..
.xyyaaxxyyaayx..
..xaaax.xaaax...
...xxx...xxx....
`);
const hourglass = bitmap(`
.xxxxxxxxx.
.xwwwwwwwx.
..xiiiipx..
..xiyypix..
...xypix...
....xpx....
....xpx....
...xipix...
..xiyyyix..
..xayyyax..
.xwwwwwwwx.
.xxxxxxxxx.
`);
const pause = bitmap(`
xxx.xxx
xix.xix
xyx.xyx
xyx.xyx
xyx.xyx
xax.xax
xxx.xxx
`);
const resume = bitmap(`
xx.....
xixx...
xyyyxx.
xyyyyyx
xyyyxx.
xaxx...
xx.....
`);
const back = bitmap(`
xxxxxxxxxx
xywwwwwwyx
xwbdbdbdwx
xwdbyybdwx
xwbyiiybwx
xwdyiiydwx
xwbyyyybwx
xwdbddbdwx
xwbdbdbdwx
xywwwwwwyx
xxxxxxxxxx
`);
// "Any card" beside the small resource icons.
const anyCard = bitmap(`
..xxxxxx..
.xniiiiyx.
xniiyiiiyx
xyyyxxiiyx
xxxxxniiyx
...xniiyx.
...xiiyx..
...xyyyx..
...xxxxx..
...xniyx..
...xyyyx..
...xxxxx..
`);
/** The big "?" on the any-card face: ivory, lit from the top left like the resource art. */
const questionMark = bitmap(`
.......xxxxxxxxx.......
.....xxxnnnnnyaxxx.....
....xxnniiiiiiyyaxx....
...xxniiiiiiiiiiyaxx...
..xxniiiiiiiiiiiiyaxx..
.xxniiiiiiyyyiiiiiyaxx.
.xniiiiiiyaaayiiiiiyax.
.xniiiiiyaxxxayiiiiyax.
xxniiiiyaxx.xxaiiiiyaxx
xyyyyyyaxx...xxniiiiyax
xaaaaaaax.....xniiiiyax
xxxxxxxxx.....xniiiiyax
.............xxniiiiyax
............xxniiiiyaxx
............xaiiiiiyax.
........xxxxxxniiiiyax.
........xnnnnniiiiyaxx.
........xniiiiiyyyaxx..
........xniiiiiaaaxx...
........xniiiyaxxxx....
........xniiiyax.......
........xyyyyyax.......
........xaaaaaxx.......
........xxxxxxx........
........xxxxxxx........
........xnnnyaxx.......
........xniiiyax.......
........xniiiyax.......
........xniiiyax.......
........xyyyyyax.......
........xaaaaaxx.......
........xxxxxxx........
`);
/** "Any card" at the size of the resource faces, with their sky, field and ground in all five colors. */
function anyCardFaceArt() {
  const art = sheet(54, 42);
  const bands = [['l', 'g', 'f'], ['o', 'r', 'b'], ['m', 'l', 'g'], ['y', 'a', 'w'], ['z', 's', 'd']];
  for (let y = 0; y < 42; y++) {
    const band = y < 9 ? 0 : y < 34 ? 1 : 2;
    // The stripes lean, so they read as a fan of cards rather than a flag.
    const lean = 5 - Math.floor(y / 4);
    bands.forEach((colors, index) => {
      const left = index === 0 ? 0 : index * 11 + lean;
      art.rect(left, y, 54 - left, 1, colors[band]!);
    });
  }
  // The same loose flecks as the resource fields.
  for (const [x, y, color] of [[4, 14, 'l'], [9, 27, 'l'], [2, 31, 'l'], [16, 12, 'o'], [13, 24, 'o'], [41, 13, 'y'],
    [43, 29, 'y'], [51, 16, 'z'], [47, 24, 'z'], [51, 31, 'z']] as const) art.rect(x, y, 2, 1, color);
  art.rect(17, 36, 21, 2, 'x');
  art.rect(20, 38, 15, 1, 'x');
  art.stamp(questionMark, 16, 5);
  return art.rows();
}
const anyCardFace = anyCardFaceArt();
const devBack = bitmap(`
xxxxxxxxxx
xzkkkkkkzx
xkddddddkx
xkddqqddkx
xkdqiiqdkx
xkqiiiiqkx
xkdqiiqdkx
xkddqqddkx
xkddddddkx
xzkkkkkkzx
xxxxxxxxxx
`);
const sparkle = bitmap(`
....i....
....i....
....y....
...iyi...
iiyiiyiiy
...iyi...
....y....
....i....
....i....
`);
const smoke = bitmap(`
...nnn...
..nnnzz..
.nnznzz..
.nznnzzn.
..zzz....
...zz....
`);
/** A block of land seen from the side: the switch to the isometric view. */
const isometric = bitmap(`
.....hhh.....
...hhhmhhh...
.hhmhhhhhhhh.
thhhhhmhhhhhb
ttthhhhhhhbbb
tttttthbbbbbb
wwtttttbbbbbx
wwwwtttbbbxxx
.wwwwwwxxxxx.
...wwwwxxx...
.....wwx.....
`);
const compass = bitmap(`
......y......
.....yiy.....
.....yiy.....
..y..yiy..y..
...yyiyyy....
yyyiiyiiyyyy.
yiiiixxxyyyy.
yyyiyxyyyyyy.
...yyyyyy....
..y..yyy..y..
.....yyy.....
.....yyy.....
......y......
`);

const portrait = bitmap(`
................
.....xxxxx......
....xAAAAAx.....
...xABBAAAAx....
..xAABBAAAAAx...
..xxxxAAxxxxxx..
...xjjjjjwxx....
...xjxjjxwx.....
...xjjjjjwx.....
....xjjwwx......
....xxwwxx......
..xxAAxxAAxx....
.xBAAABBAAABx...
.xAAABBBBAAAx...
xAAABAAABAAABx..
xxxxxxxxxxxxxxx.
`);
function avatar(hat: string, light: string, skin: string, style: number) {
  const face = portrait.map((row) => row.replaceAll('A', hat).replaceAll('B', light).replaceAll('j', skin));
  if (style === 1) {
    face[4] = '..xsnnzzzzsx....';
    face[5] = '..xsssssssx.....';
    face[9] = '....xbwwbx......';
  } else if (style === 2) {
    face[3] = '...xkkkknknx....';
    face[6] = '..xkjjjjjwkx....';
    face[9] = '..xkxxjwwxkx....';
  } else if (style === 3) {
    face[2] = '....xxicix......';
    face[8] = '...xjjjjwwx.....'.replaceAll('j', skin);
    face[10] = '...xbtwwtbx.....';
  }
  return face;
}

const menu = bitmap(`
.............
.xxxxxxxxxxx.
.xyyyyyyyyyx.
.xxxxxxxxxxx.
.............
.xxxxxxxxxxx.
.xyyyyyyyyyx.
.xxxxxxxxxxx.
.............
.xxxxxxxxxxx.
.xyyyyyyyyyx.
.xxxxxxxxxxx.
.............
`);
const book = bitmap(`
...............
.xxxxxx.xxxxxx.
.xtippxxxipttx.
.xtpppxpxppttx.
.xtpwwxpxwwptx.
.xtpppxpxppttx.
.xtpwwxpxwwptx.
.xtpppxpxppttx.
.xbbppxpxppbbx.
.xxxxxwxxxxxxx.
......x........
`);
const army = bitmap(`
.....xxxxx.....
....xyiiayx....
...xyiayiayx...
...xryyyayrx...
....xrraarx....
.....xrrrx.....
.....xrxrx.....
....xrx.xrx....
....xx...xx....
`);
const longestRoad = bitmap(`
...xxxxxxxxx...
..xyiiiyiaaax..
..xyyyyyyaarx..
...xyibaarxx...
....xwabax.....
....xwabax.....
...xyyaaaax....
..xxxxxxxxxx...
`);

function die(value: number) {
  const tile = sheet(16, 16);
  tile.rect(2, 0, 12, 16, 'x');
  tile.rect(0, 2, 16, 12, 'x');
  tile.rect(2, 2, 12, 12, 'i');
  tile.rect(2, 13, 12, 2, 't');
  tile.rect(13, 2, 2, 11, 'p');
  const pips = [[4, 4], [10, 4], [4, 7], [7, 7], [10, 7], [4, 10], [10, 10]];
  const faces = [[3], [0, 6], [0, 3, 6], [0, 1, 5, 6], [0, 1, 3, 5, 6], [0, 1, 2, 4, 5, 6]];
  for (const index of faces[value - 1]) {
    const [x, y] = pips[index];
    tile.rect(x, y, 2, 2, 'b');
  }
  return tile.rows();
}

const source = {
  devKnight: bitmap(developmentGrids.devKnight.icon),
  devRoad: bitmap(developmentGrids.devRoad.icon),
  devPlenty: bitmap(developmentGrids.devPlenty.icon),
  devMonopoly: bitmap(developmentGrids.devMonopoly.icon),
  devVictory: bitmap(developmentGrids.devVictory.icon),
  wood, brick, sheep: wool, wheat: grain, ore, settlement, city, road, robber, ship, dock, harborDeck, harborShip, mooring,
  crown, knight, monopoly, hourglass, pause, resume, back, anyCard, anyCardFace, devBack, sparkle, smoke, compass, isometric, menu, book, army, longestRoad,
  pine, oak, peak, cactus, kiln, clay, skull, wheatPlant: wheat, rock, sheepAnimal: sheep,
  avatar0: avatar('r', 'c', 'j', 0), avatar1: avatar('v', 'e', 't', 1),
  avatar2: avatar('k', 'n', 'j', 2), avatar3: avatar('o', 'y', 'w', 3),
  dice1: die(1), dice2: die(2), dice3: die(3), dice4: die(4), dice5: die(5), dice6: die(6),
};
export const portraitImages = {
  'portrait-red': redPortrait, 'portrait-teal': tealPortrait, 'portrait-purple': purplePortrait,
  'portrait-orange': orangePortrait, 'portrait-green': greenPortrait, 'portrait-blue': bluePortrait,
};
export function isPortraitSprite(name: string): name is keyof typeof portraitImages {
  return Object.hasOwn(portraitImages, name);
}
export type SpriteName = keyof typeof source | keyof typeof portraitImages;
export const portraitSprite = { width: 16, height: 16, paths: [] };
export const sprites = Object.fromEntries(
  Object.entries(source).map(([name, rows]) => [name, compile(rows)]),
) as Record<keyof typeof source, ReturnType<typeof compile>>;
