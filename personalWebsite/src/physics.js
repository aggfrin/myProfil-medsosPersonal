// Rapier 2D: pijakan satu arah (kartu, gambar, ledge), lantai, dinding, peti, huruf dinamis, character controller kinematik.
export const PPU = 50;                 // 1 unit fisika = 50 px halaman
export const HEIGHT_PX = 40;
export const HALF = HEIGHT_PX / 2 / PPU;
const RAD = 0.17;
const G = { FLOOR: 1, LET: 2, CRATE: 4, PLATE: 8 };
const grp = (m, f) => ((m << 16) | f) >>> 0;      // collision groups: membership (16 bit atas) | filter (16 bit bawah)

export async function createPhysics() {
  const mod = await import('@dimforge/rapier2d-compat');
  const R = mod.default || mod; await R.init();

  const world = new R.World({ x: 0, y: -2230 / PPU });
  const fixed = world.createRigidBody(R.RigidBodyDesc.fixed());
  const solid = (hx, hy) => world.createCollider(R.ColliderDesc.cuboid(hx, hy).setFriction(0.9).setCollisionGroups(grp(G.FLOOR, G.LET | G.CRATE)), fixed);
  const floorSegs = [solid(1, 4)], pitBots = [];
  const wallL = solid(1, 80), wallR = solid(1, 80);
  const plates = new Map(), meta = new Map(), skip = new Set();   // meta: pijakan satu arah | skip: huruf (tidak menghalangi pemain)

  const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0));
  const col = world.createCollider(R.ColliderDesc.capsule(HALF - RAD, RAD).setFriction(0), body);
  const ctl = world.createCharacterController(0.02);
  ctl.setUp({ x: 0, y: 1 });
  ctl.enableSnapToGround(0.15);
  ctl.setApplyImpulsesToDynamicBodies(true);
  ctl.setCharacterMass(0.8);

  const q = { feet: 0, vy: 0, drop: false };
  const pred = c => {
    if (skip.has(c.handle)) return false;
    const m = meta.get(c.handle);
    return !m || (q.feet >= m.top - 0.06 && q.vy <= 0.001 && !q.drop);
  };

  const crates = [], solids = new Map();
  return {
    setPlatforms({ docW, floorY, plats, pits = [] }) {
      /* lantai dibelah di tiap jurang; dasar jurang = lempeng lebih dalam */
      const ps = pits.slice().sort((a, b) => a.l - b.l), segs = []; let x0 = -100;
      for (const p of ps) { segs.push([x0, p.l]); x0 = p.r; } segs.push([x0, docW + 100]);
      segs.forEach(([a, b], i) => { const c = floorSegs[i] || (floorSegs[i] = solid(1, 4)); c.setTranslation({ x: (a + b) / 2 / PPU, y: -floorY / PPU - 4 }); c.setHalfExtents({ x: (b - a) / 2 / PPU, y: 4 }); });
      for (let i = segs.length; i < floorSegs.length; i++) floorSegs[i].setTranslation({ x: -1000, y: 1000 });
      ps.forEach((p, i) => { const c = pitBots[i] || (pitBots[i] = solid(1, 4)); c.setTranslation({ x: (p.l + p.r) / 2 / PPU, y: -(floorY + p.d) / PPU - 4 }); c.setHalfExtents({ x: (p.r - p.l) / 2 / PPU + 0.5, y: 4 }); });
      for (let i = ps.length; i < pitBots.length; i++) pitBots[i].setTranslation({ x: -1000, y: 1000 });
      wallL.setTranslation({ x: -1, y: 0 }); wallR.setTranslation({ x: docW / PPU + 1, y: 0 });
      const seen = new Set();
      for (const p of plats) {
        seen.add(p.id);
        let c = plates.get(p.id);
        if (!c) {
          c = world.createCollider(R.ColliderDesc.cuboid(1, 0.1).setFriction(0.9).setCollisionGroups(grp(G.PLATE, G.CRATE)), fixed);
          plates.set(p.id, c); meta.set(c.handle, { top: 0 });
        }
        c.setTranslation({ x: (p.l + p.r) / 2 / PPU, y: -p.t / PPU - 0.1 });
        c.setHalfExtents({ x: Math.max(0.05, (p.r - p.l) / 2 / PPU), y: 0.1 });
        meta.get(c.handle).top = -p.t / PPU;
      }
      for (const [id, c] of plates) if (!seen.has(id)) c.setTranslation({ x: -1000, y: 1000 });   // mis. ledge rintangan saat mode terang
    },
    /* Benda padat dua sisi (dinding, gerbang, batu): menghalangi pemain, peti, dan huruf. */
    setSolids(list) {
      const seen = new Set();
      for (const p of list) {
        seen.add(p.id);
        let c = solids.get(p.id);
        if (!c) { c = world.createCollider(R.ColliderDesc.cuboid(1, 1).setFriction(0.6).setCollisionGroups(grp(G.FLOOR, G.LET | G.CRATE)), fixed); solids.set(p.id, c); }
        c.setTranslation({ x: (p.l + p.r) / 2 / PPU, y: -(p.t + p.b) / 2 / PPU });
        c.setHalfExtents({ x: Math.max(0.02, (p.r - p.l) / 2 / PPU), y: Math.max(0.02, (p.b - p.t) / 2 / PPU) });
      }
      for (const [id, c] of solids) if (!seen.has(id)) c.setTranslation({ x: -1000, y: 1000 });
    },
    teleport(x, y) { body.setTranslation({ x, y }, true); body.setNextKinematicTranslation({ x, y }); },
    pos: () => body.translation(),
    move(vx, vy, dt, drop) {
      const t = body.translation(); q.feet = t.y - HALF; q.vy = vy; q.drop = drop;
      const want = { x: vx * dt / PPU, y: vy * dt / PPU };
      try { ctl.computeColliderMovement(col, want, undefined, undefined, pred); }
      catch (e) { ctl.computeColliderMovement(col, want); }
      const m = ctl.computedMovement();
      body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y });
      return { dx: m.x, dy: m.y, wantX: want.x, wantY: want.y, grounded: ctl.computedGrounded() };
    },
    step() { world.step(); },

    addCrate(xPx, yUp, sizePx, o = {}) {
      const h = sizePx / 2 / PPU;
      const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(xPx / PPU, yUp).lockRotations().setLinearDamping(o.damp || 1.5));
      world.createCollider(R.ColliderDesc.cuboid(h, h).setFriction(o.friction ?? 0.8).setDensity(o.density || 0.6)
        .setCollisionGroups(grp(G.CRATE, G.FLOOR | G.LET | G.CRATE | G.PLATE)), b);
      crates.push({ b, size: sizePx, on: true }); return crates.length - 1;
    },
    setCrateVx(i, vxPx) { const c = crates[i]; if (!c || c.on === false) return; const v = c.b.linvel(); c.b.setLinvel({ x: vxPx / PPU, y: v.y }, true); c.b.wakeUp(); },
    setCrateEnabled(i, on) { const c = crates[i]; if (!c) return; c.on = on; try { c.b.setEnabled(on); } catch (e) {} },
    /* Mendorong peti: bila tubuh pemain menempel pada peti di arah dir, peti dipaksa bergerak sedikit lebih lambat dari pemain (lebih andal daripada impuls controller). */
    pushCrates(xPx, feetPx, dir, speed) {
      let pushed = false;
      for (const c of crates) {
        if (c.on === false) continue;
        const t = c.b.translation(), cx = t.x * PPU, cy = -t.y * PPU, h = c.size / 2, dx = cx - xPx;
        if (Math.sign(dx) !== dir || Math.abs(dx) - h > 14 || cy - h > feetPx - 6 || cy + h < feetPx - 30) continue;
        const v = c.b.linvel(); c.b.setLinvel({ x: dir * speed / PPU, y: v.y }, true); c.b.wakeUp(); pushed = true;
      }
      return pushed;
    },
    placeCrate(i, xPx, yPx) { const c = crates[i]; if (!c) return; c.b.setTranslation({ x: xPx / PPU, y: -yPx / PPU }, true); c.b.setLinvel({ x: 0, y: 0 }, true); c.b.setAngvel(0, true); },
    crates,

    /* Huruf: benda dinamis kecil. Jatuh ke lantai, menumpuk, bisa ditendang pemain/peti, tidak menghalangi pemain. */
    addLetter(xPx, yPx, wPx, hPx, vx, vy, spin) {
      const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(xPx / PPU, -yPx / PPU)
        .setLinvel(vx / PPU, vy / PPU).setAngvel(spin).setLinearDamping(0.08).setAngularDamping(0.35));
      const c = world.createCollider(R.ColliderDesc.cuboid(wPx / 2 / PPU, hPx / 2 / PPU).setFriction(0.7).setRestitution(0.3).setDensity(0.5)
        .setCollisionGroups(grp(G.LET, G.FLOOR | G.LET | G.CRATE)), b);
      skip.add(c.handle); return b;
    },
    removeBody(b) { try { world.removeRigidBody(b); } catch (e) {} },
  };
}
