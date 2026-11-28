// The gardener: a small box that walks, jumps, swims, climbs vine-braids, looks around with the
// mouse and points at the block the player is aiming at. Everything else asks this file where
// the player is and what is under the crosshair.
import { PLAYER, VINE, WATER } from './config.js';

const EPS = 1e-3;

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = { x: 32, y: 30, z: 40 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = Math.PI;
    this.pitch = -0.12;
    this.onGround = false;
    this.climbing = false;
    this.inWater = false;
    this.bob = 0;
    this.hurtCooldown = 0;
    this.spawn = { x: 32, y: 30, z: 40 };
  }

  reset(world) {
    this.world = world;
    this.spawn = { ...world.spawn };
    this.respawn();
  }

  respawn() {
    this.pos = { ...this.spawn };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = Math.PI;
    this.pitch = -0.12;
    this.hurtCooldown = 1.2;
  }

  box(pos = this.pos) {
    return {
      minX: pos.x - PLAYER.width / 2,
      maxX: pos.x + PLAYER.width / 2,
      minY: pos.y,
      maxY: pos.y + PLAYER.height,
      minZ: pos.z - PLAYER.width / 2,
      maxZ: pos.z + PLAYER.width / 2,
    };
  }

  eye() {
    const bob = Math.sin(this.bob * 2) * 0.03;
    return { x: this.pos.x, y: this.pos.y + PLAYER.eye + bob, z: this.pos.z };
  }

  look() {
    const cp = Math.cos(this.pitch);
    return {
      x: -Math.sin(this.yaw) * cp,
      y: Math.sin(this.pitch),
      z: -Math.cos(this.yaw) * cp,
    };
  }

  turn(lookX, lookY) {
    this.yaw -= lookX * 0.0024;
    this.pitch -= lookY * 0.0024;
    this.pitch = Math.max(-1.52, Math.min(1.52, this.pitch));
  }

  /** Is any cell of the box a solid block? */
  collide(pos = this.pos) {
    const b = this.box(pos);
    for (let x = Math.floor(b.minX); x <= Math.floor(b.maxX); x += 1) {
      for (let y = Math.floor(b.minY); y <= Math.floor(b.maxY); y += 1) {
        for (let z = Math.floor(b.minZ); z <= Math.floor(b.maxZ); z += 1) {
          if (this.world.isSolid(x, y, z)) return { x, y, z };
        }
      }
    }
    return null;
  }

  touches(id) {
    const b = this.box();
    for (let x = Math.floor(b.minX); x <= Math.floor(b.maxX); x += 1) {
      for (let y = Math.floor(b.minY); y <= Math.floor(b.maxY); y += 1) {
        for (let z = Math.floor(b.minZ); z <= Math.floor(b.maxZ); z += 1) {
          if (this.world.get(x, y, z) === id) return true;
        }
      }
    }
    return false;
  }

  overlapBlock(x, y, z) {
    const b = this.box();
    return (
      b.maxX > x + EPS && b.minX < x + 1 - EPS
      && b.maxY > y + EPS && b.minY < y + 1 - EPS
      && b.maxZ > z + EPS && b.minZ < z + 1 - EPS
    );
  }

  /** Slide along the voxels one axis at a time: the usual box-vs-grid walk. */
  move(axis, amount) {
    if (amount === 0) return;
    this.pos[axis] += amount;
    const b = this.box();
    const range = (min, max) => {
      const out = [];
      for (let i = Math.floor(min); i <= Math.floor(max); i += 1) out.push(i);
      return out;
    };
    for (const x of range(b.minX, b.maxX)) {
      for (const y of range(b.minY, b.maxY)) {
        for (const z of range(b.minZ, b.maxZ)) {
          if (!this.world.isSolid(x, y, z)) continue;
          if (axis === 'y') {
            if (amount > 0) this.pos.y = y - PLAYER.height - EPS;
            else { this.pos.y = y + 1 + EPS; this.onGround = true; }
            this.vel.y = 0;
          } else if (axis === 'x') {
            this.pos.x = amount > 0 ? x - PLAYER.width / 2 - EPS : x + 1 + PLAYER.width / 2 + EPS;
            this.vel.x = 0;
          } else {
            this.pos.z = amount > 0 ? z - PLAYER.width / 2 - EPS : z + 1 + PLAYER.width / 2 + EPS;
            this.vel.z = 0;
          }
          return;
        }
      }
    }
  }

  /** Walk, fall, swim or climb for one frame; returns true when the feet are moving on ground. */
  update(dt, input) {
    const walk = input.state;
    const wasOnGround = this.onGround;
    this.onGround = false;

    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    let wishX = forwardX * walk.forward + rightX * walk.strafe;
    let wishZ = forwardZ * walk.forward + rightZ * walk.strafe;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 1) { wishX /= wishLen; wishZ /= wishLen; }

    const speed = walk.sprint ? PLAYER.sprint : PLAYER.walk;
    const accel = (wasOnGround ? 14 : 6) * dt;
    this.vel.x += (wishX * speed - this.vel.x) * Math.min(1, accel);
    this.vel.z += (wishZ * speed - this.vel.z) * Math.min(1, accel);

    this.inWater = this.touches(WATER);
    const onVine = this.touches(VINE);
    this.climbing = onVine && (walk.forward !== 0 || walk.jump);
    if (this.climbing) {
      this.vel.y = PLAYER.climb;
      this.onGround = false;
    } else if (this.inWater) {
      this.vel.y -= PLAYER.gravity * 0.22 * dt;
      this.vel.y = Math.max(this.vel.y, -3.2);
      if (walk.jump) this.vel.y = 3.4;
    } else {
      this.vel.y -= PLAYER.gravity * dt;
      if (walk.jump && wasOnGround) this.vel.y = PLAYER.jump;
    }

    this.move('y', this.vel.y * dt);
    this.move('x', this.vel.x * dt);
    this.move('z', this.vel.z * dt);

    // A sliver of grace: standing exactly on a seam should still count as standing.
    if (!this.onGround) {
      const probe = { x: this.pos.x, y: this.pos.y - 0.06, z: this.pos.z };
      if (this.collide(probe) && this.vel.y <= 0) this.onGround = true;
    }

    const moving = Math.hypot(this.vel.x, this.vel.z) > 0.6 && (this.onGround || this.climbing || this.inWater);
    if (moving) this.bob += dt * Math.hypot(this.vel.x, this.vel.z) * 1.4;
    if (this.hurtCooldown > 0) this.hurtCooldown -= dt;
    return moving;
  }

  /** Where the crosshair points: the first block within reach, and the empty cell in front of it. */
  target() {
    const eye = this.eye();
    const dir = this.look();
    let last = null;
    for (let t = 0; t <= PLAYER.reach; t += 0.025) {
      const x = Math.floor(eye.x + dir.x * t);
      const y = Math.floor(eye.y + dir.y * t);
      const z = Math.floor(eye.z + dir.z * t);
      if (last && last.x === x && last.y === y && last.z === z) continue;
      const id = this.world.get(x, y, z);
      if (id !== 0 && id !== WATER) {
        return { x, y, z, id, prev: last ?? { x, y, z } };
      }
      last = { x, y, z };
    }
    return null;
  }
}
