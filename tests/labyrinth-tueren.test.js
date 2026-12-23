'use strict';
// Labyrinth: Türen müssen von beiden Seiten passierbar sein, sonst sind Teile des
// Labyrinths unerreichbar (Türen bleiben nach dem Öffnen an ihrem Platz).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = f => fs.readFileSync(path.join(__dirname, '..', 'Labyrint-Quiz', f), 'utf8');
const { MazeGenerator, getDoorOnPassage } =
  vm.runInNewContext(read('js/maze.js') + ';({ MazeGenerator, getDoorOnPassage })', {});

const STEP = { n: [0, -1, 1], e: [1, 0, 2], s: [0, 1, 4], w: [-1, 0, 8] };
const OPP = { n: 's', s: 'n', e: 'w', w: 'e' };

// Bewegungslogik des Schülergeräts mit gegebenem Labyrinth
function player(maze) {
  const src = read('js/play.js');
  const fn = src.slice(src.indexOf('function computeValidDirections'), src.indexOf('function chooseDirection'));
  const dmap = {};
  for (const k of Object.keys(STEP)) dmap[k] = { dx: STEP[k][0], dy: STEP[k][1], wall: STEP[k][2], opp: STEP[OPP[k]][2] };
  return vm.runInNewContext(fn + ';({ computeValidDirections, advanceInDirection })',
    { DMAP: dmap, localGrid: maze.grid, myTeamId: 0, getDoorOnPassage });
}

module.exports = {
  'jede Tür lässt sich von beiden Seiten öffnen': async () => {
    for (let seed = 1; seed <= 40; seed++) {
      const maze = new MazeGenerator(12, 12, seed * 7919).generate({ doorCount: 22, teamCount: 4 });
      const p = player(maze);
      assert.ok(maze.doors.length > 0);
      for (const door of maze.doors) {
        const dir = door.blockedDir.toLowerCase();
        const nx = door.cellX + STEP[dir][0], ny = door.cellY + STEP[dir][1];
        for (const [x, y, d, tx, ty] of [[door.cellX, door.cellY, dir, nx, ny], [nx, ny, OPP[dir], door.cellX, door.cellY]]) {
          const state = { teams: [{ x, y }], doors: maze.doors, symbols: [], config: {} };
          assert.strictEqual(p.computeValidDirections(state)[d], true);
          const res = p.advanceInDirection(d, state);
          assert.strictEqual(res.stop, 'door');
          assert.strictEqual(res.door.id, door.id);
          assert.deepStrictEqual([res.doorX, res.doorY], [tx, ty]);
        }
      }
    }
  },
  'Wände bleiben gesperrt, freie Durchgänge melden keine Tür': async () => {
    const maze = new MazeGenerator(10, 10, 4711).generate({ doorCount: 10, teamCount: 4 });
    const p = player(maze);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) for (const d of Object.keys(STEP)) {
      const valid = p.computeValidDirections({ teams: [{ x, y }], doors: maze.doors });
      assert.strictEqual(!!valid[d], !(maze.grid[y][x].walls & STEP[d][2]));
    }
    assert.strictEqual(getDoorOnPassage([], 3, 3, 'n'), null);
    assert.strictEqual(getDoorOnPassage(undefined, 3, 3, 'n'), null);
  },
  'umgeschwenkte Tür aus altem Spielstand liegt auf der anderen Seite': async () => {
    const door = { id: 'a', cellX: 3, cellY: 3, corner: 'NW', blockedDir: 'N', angle: 90 };
    assert.strictEqual(getDoorOnPassage([door], 3, 3, 'n'), null);
    assert.strictEqual(getDoorOnPassage([door], 3, 3, 'w').id, 'a');
    assert.strictEqual(getDoorOnPassage([door], 2, 3, 'e').id, 'a');
  },
};
