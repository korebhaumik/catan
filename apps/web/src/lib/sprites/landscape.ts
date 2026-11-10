import { bitmap, compile, oak, pine, sheet, ship } from './art';

const WIDTH = 320;
const HEIGHT = 194;

const cloud = bitmap(`
...................pppppp..........................
.................ppiiiiiiip........................
...........ppppppiiiiiiiiiipppppp..................
........pppiiiiiiiiiiiiiiiiiiiiiipppp..............
....ppppiiiiiiiiiiiiiiiiiiiiiiiiiiiiippp...........
.pppiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiipp.........
ppiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiipppppp....
pppppppppppppppppppppppppppppppppppppppppppppppppp
....tttttttttttttttttttttttttttttttttttttttt.......
`);
const gull = bitmap('ii...ii .ii.ii. ..iii.. ...i...');
const cliff = bitmap(`
.....ttttt..
...tttppptt.
.tttptpppttw
ttptpwtpttww
twtppwtwtwww
wwtwwwwtwbwb
wwwbwttwwbwb
.wbwwtbwbbbb
..bbwbbwbwb.
...bbbbbbb..
`);
const tower = bitmap(`
......x......
......br.....
......brr....
......brrr...
.....xwx.....
....xcrrx....
....xcrrx....
...xccrrrx...
..xcccorrrx..
.xcccooorrrx.
xxxxxxxxxxxxx
..xippptttx..
..xipxpttww..
..xipxpttwx..
..xipppptwx..
..xipppttwx..
..xipptptwx..
..xipxpttwx..
..xipxpttwx..
..xipppptwx..
..xipptptwx..
..xipppttwx..
`);
const cottage = bitmap(`
.......b.......
......xbb......
.....xoox......
....xcorox.....
...xccorrrx....
..xccorrrrox...
.xccoorrrrrox..
xxxxxxxxxxxxxx.
..xppipppptx...
..xpixppbptx...
..xpppptwptx...
..xptpptwptx...
..xxxxxxxxxx...
`);
const sailboat = bitmap(`
................w.................
................wrr...............
................wrrrr.............
...............iwrrr..............
..............ipw.................
.............iipw....i............
............iiipw....ii...........
...........iiiipw....ipi..........
..........iiiiipw....ipii.........
.........iiiiiipw....ippii........
.......iiiiiiiipw....ipppii.......
......iiiiiiiippw....ippppii......
.....iiiiiiiipppw....ipppppii.....
....iiiiiiipppppw....ippppppii....
..iiiiiiipppppppw....ipppppppii...
.iiiiippppppppppw....ippppppppi...
...pppppppppppppw....pppppppppp...
................w.................
.xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx..
..xwttwwtwwtwwtwwtwwtwwtwwtwwtwx..
...xwwwwwwwwwwwwwwwwwwwwwwwwwwx...
....xbbbbbbbbbbbbbbbbbbbbbbbbx....
.....xxxxxxxxxxxxxxxxxxxxxxx......
.....eeqqqeeeeeqqeeeeeqqe.........
`);

// Scan-convert each silhouette onto the same pixel grid as the hand-drawn sprites.
function silhouette(sky: ReturnType<typeof sheet>, points: [number, number][], color: string) {
  for (let y = 0; y < HEIGHT; y++) {
    const intersections: number[] = [];
    points.forEach(([x1, y1], i) => {
      const [x2, y2] = points[(i + 1) % points.length];
      if ((y1 > y) !== (y2 > y)) intersections.push(Math.round(x1 + (y - y1) * (x2 - x1) / (y2 - y1)));
    });
    intersections.sort((a, b) => a - b);
    for (let i = 0; i + 1 < intersections.length; i += 2) {
      sky.rect(intersections[i], y, intersections[i + 1] - intersections[i], 1, color);
    }
  }
}

function makeScenery() {
  const sky = sheet(WIDTH, HEIGHT, 's');
  sky.rect(0, 28, WIDTH, 22, 'z');
  sky.rect(0, 50, WIDTH, 15, 't');
  sky.rect(0, 65, WIDTH, 21, 'p');
  sky.rect(0, 86, WIDTH, 18, 'j');
  sky.rect(0, 104, WIDTH, 90, 'v');
  sky.rect(0, 120, WIDTH, 13, 'e');
  sky.rect(0, 134, WIDTH, 37, 'v');
  sky.rect(0, 171, WIDTH, 23, 'u');

  silhouette(sky, [[215, 47], [240, 47], [240, 51], [246, 51], [246, 57], [250, 57], [250, 80],
    [246, 80], [246, 86], [240, 86], [240, 90], [215, 90], [215, 86], [209, 86], [209, 80],
    [205, 80], [205, 57], [209, 57], [209, 51], [215, 51]], 'y');
  sky.rect(210, 66, 39, 1, 'p');
  sky.rect(205, 74, 45, 2, 'p');
  sky.rect(209, 81, 36, 1, 'a');

  silhouette(sky, [[0, 99], [24, 90], [43, 96], [60, 83], [85, 98], [108, 91], [128, 103],
    [165, 92], [182, 100], [217, 94], [252, 102], [286, 86], [320, 96], [320, 111], [0, 111]], 's');
  silhouette(sky, [[0, 107], [16, 98], [38, 99], [56, 107], [82, 107], [102, 101], [132, 111],
    [209, 103], [230, 102], [252, 109], [277, 98], [301, 92], [320, 103], [320, 116], [0, 116]], 'u');
  sky.rect(0, 116, WIDTH, 2, 'q');

  for (let i = 0; i < 300; i++) {
    const x = i * 131 % 326, y = 119 + i * 41 % 76;
    sky.rect(x, y, 2 + i * 5 % 15, 1, ['e', 'q', 'u', 'v', 'v'][i % 5]);
  }

  silhouette(sky, [[105, 143], [134, 130], [157, 124], [173, 106], [183, 106], [204, 90], [231, 90],
    [245, 99], [264, 102], [279, 110], [298, 114], [320, 107], [320, 152], [284, 157], [244, 157],
    [217, 160], [177, 159], [143, 153]], 'q');
  silhouette(sky, [[106, 141], [134, 128], [155, 123], [177, 105], [188, 104], [206, 90], [231, 90],
    [246, 100], [263, 102], [280, 111], [298, 114], [320, 106], [320, 146], [291, 153],
    [246, 153], [216, 156], [178, 155], [146, 150]], 'b');
  silhouette(sky, [[107, 139], [134, 127], [154, 122], [177, 104], [188, 103], [206, 88], [232, 89],
    [247, 98], [264, 101], [281, 109], [298, 113], [320, 105], [320, 138], [289, 144],
    [247, 144], [217, 149], [181, 147], [146, 145]], 'g');
  silhouette(sky, [[126, 138], [149, 124], [171, 121], [180, 108], [192, 105], [210, 90], [227, 91],
    [245, 101], [265, 105], [289, 117], [318, 112], [320, 126], [293, 133], [277, 132],
    [252, 138], [230, 134], [208, 140], [180, 138], [155, 142]], 'm');
  silhouette(sky, [[146, 140], [177, 134], [203, 134], [216, 126], [222, 122], [219, 111], [223, 99],
    [230, 101], [225, 114], [230, 122], [224, 129], [207, 137], [178, 138], [157, 144]], 'p');

  for (let i = 0; i < 17; i++) sky.stamp(cliff, 121 + i * 12, 139 + Math.round(8 * Math.sin(i / 5)));
  for (let i = 0; i < 68; i++) {
    const x = 130 + i * 47 % 190;
    const y = 115 + i * 13 % 27;
    if (x + y < 266) continue;
    sky.rect(x, y, 1 + i % 5, 1, ['l', 'h', 'g'][i % 3]);
  }
  for (const [x, y] of [[165, 105], [172, 108], [179, 103], [185, 108], [190, 112], [199, 111],
    [251, 107], [260, 113], [270, 107], [275, 110], [283, 115], [289, 118], [299, 118], [307, 114],
    [310, 121], [305, 126], [314, 126], [156, 126], [143, 127], [148, 129], [250, 126], [259, 128]]) {
    sky.stamp(x % 2 ? pine : oak, x, y);
  }

  sky.rect(207, 86, 35, 15, 'x');
  sky.rect(208, 87, 33, 12, 't');
  sky.rect(208, 88, 27, 3, 'p');
  sky.rect(208, 95, 33, 2, 'w');
  for (let x = 208; x < 241; x += 5) sky.rect(x, 84, 3, 4, 'p');
  sky.stamp(tower, 202, 77);
  sky.stamp(tower, 218, 68);
  sky.stamp(tower, 236, 79);
  sky.stamp(cottage, 232, 110);
  sky.stamp(cottage, 246, 116);
  sky.stamp(cottage, 197, 121);
  sky.stamp(cottage, 177, 121);
  sky.rect(153, 141, 4, 18, 'b');
  sky.rect(153, 141, 4, 15, 'w');
  sky.rect(144, 153, 14, 4, 'w');
  sky.rect(144, 153, 14, 1, 't');
  sky.stamp(ship, 137, 150);
  sky.stamp(ship, 275, 105);
  sky.stamp(sailboat, 181, 151);
  sky.stamp(gull, 188, 65);
  sky.stamp(gull, 172, 70);
  sky.stamp(gull, 269, 69);

  return compile(sky.rows());
}

function makePineFjord() {
  const sky = sheet(WIDTH, HEIGHT, 'u');
  sky.rect(0, 29, WIDTH, 16, 's');
  sky.rect(0, 45, WIDTH, 42, 'z');
  sky.rect(0, 87, WIDTH, 18, 'q');
  sky.rect(0, 105, WIDTH, 52, 'e');
  sky.rect(0, 157, WIDTH, 37, 'v');

  silhouette(sky, [[0, 93], [40, 72], [64, 80], [115, 49], [147, 68], [185, 33],
    [232, 76], [266, 53], [320, 90], [320, 110], [0, 110]], 's');
  silhouette(sky, [[144, 71], [185, 33], [215, 61], [201, 57], [194, 62],
    [182, 50], [172, 59], [162, 57]], 'n');
  silhouette(sky, [[221, 76], [266, 53], [288, 68], [272, 63], [263, 68], [256, 64]], 'p');

  for (let i = 0; i < 140; i++) {
    sky.rect(i * 103 % WIDTH, 111 + i * 31 % 83, 3 + i * 7 % 21, 1, i % 3 ? 'v' : 'q');
  }

  silhouette(sky, [[0, 91], [33, 86], [56, 95], [81, 96], [108, 110], [137, 118],
    [98, 122], [76, 135], [39, 146], [0, 147]], 'f');
  silhouette(sky, [[320, 83], [286, 92], [270, 106], [237, 115], [219, 131],
    [184, 141], [235, 150], [278, 165], [320, 164]], 'g');
  silhouette(sky, [[320, 142], [294, 138], [264, 143], [225, 136], [184, 141],
    [227, 155], [275, 169], [320, 172]], 'b');
  for (let i = 0; i < 19; i++) {
    sky.stamp(pine, i * 6, 89 + Math.floor(i * 1.7));
    sky.stamp(pine, 226 + i * 5, 119 - i * 2 + i * 7 % 17);
  }
  sky.stamp(cottage, 235, 125);
  sky.stamp(cottage, 255, 133);
  sky.rect(229, 140, 4, 14, 'w');
  sky.stamp(sailboat, 139, 129);
  return compile(sky.rows());
}

function makeGoldenCoast() {
  const sky = sheet(WIDTH, HEIGHT, 'b');
  sky.rect(0, 30, WIDTH, 17, 'r');
  sky.rect(0, 47, WIDTH, 25, 'o');
  sky.rect(0, 72, WIDTH, 22, 'j');
  sky.rect(0, 94, WIDTH, 28, 'e');
  sky.rect(0, 122, WIDTH, 72, 'v');

  silhouette(sky, [[218, 57], [246, 57], [255, 64], [260, 74], [260, 94],
    [204, 94], [204, 74], [209, 64]], 'y');
  sky.rect(206, 79, 53, 2, 'j');
  sky.rect(204, 88, 56, 1, 'a');

  for (let i = 0; i < 160; i++) {
    const x = i * 109 % WIDTH;
    sky.rect(x, 98 + i * 47 % 96, 3 + i * 11 % 19, 1, x > 199 && x < 254 ? 't' : 'e');
  }
  silhouette(sky, [[0, 108], [43, 96], [82, 102], [107, 94], [136, 107], [169, 113],
    [195, 126], [171, 144], [121, 160], [51, 164], [0, 178]], 'p');
  silhouette(sky, [[0, 109], [41, 97], [82, 104], [106, 96], [136, 110], [167, 115],
    [181, 125], [154, 138], [109, 149], [49, 154], [0, 166]], 'a');
  silhouette(sky, [[0, 120], [57, 109], [90, 116], [119, 108], [158, 121], [115, 136],
    [57, 139], [0, 153]], 'w');
  for (let i = 0; i < 12; i++) {
    sky.rect(2 + i * 4, 122 + i * 2, 82, 1, i % 2 ? 'y' : 't');
  }
  sky.stamp(tower, 94, 82);
  sky.stamp(cottage, 67, 99);
  sky.stamp(cottage, 121, 107);
  sky.stamp(oak, 82, 103);
  sky.stamp(oak, 137, 112);
  sky.rect(143, 145, 5, 18, 'b');
  sky.rect(143, 158, 22, 4, 'w');
  sky.stamp(ship, 161, 155);
  sky.stamp(sailboat, 211, 121);
  sky.stamp(gull, 171, 91);
  return compile(sky.rows());
}

export const landscapes = {
  archipelago: { name: 'Catan Archipelago', art: makeScenery() },
  fjord: { name: 'Pine Fjord', art: makePineFjord() },
  coast: { name: 'Golden Coast', art: makeGoldenCoast() },
};
export type Landscape = keyof typeof landscapes;
export const driftingCloud = compile(cloud);
