// How the pet's window moves about the desktop: walking, following, dragging, throwing and flying.
// All positions are in screen points. The host does the moving, so this can be tested.
import { glide, fly, ACTIVITY } from './motion.js';

export type Point = { x: number; y: number };
export type Area = Point & { width: number; height: number };

// A click in the visible panel stays inside; every other location dismisses it.
export function outsidePanelPress(point:Point,rect:{left:number;right:number;top:number;bottom:number},newPress:boolean):boolean{
  return newPress && (point.x<rect.left || point.x>rect.right || point.y<rect.top || point.y>rect.bottom);
}
// Arm only on a released mouse after the opening double-click has settled.
// An aggregate click counter detects clicks between polls without reusing the opener.
export function createPanelDismissal(){
  let openedAt=0,open=false,armed=false,downBefore=false,countBefore:number|null=null;
  return {
    open(now:number){openedAt=now;open=true;armed=false;downBefore=false;countBefore=null;},
    close(){open=false;armed=false;},
    sample(now:number,down:boolean,count:number|null|undefined){
      if(!open)return false;
      const counter=typeof count==='number'?count:null;
      if(!armed){
        downBefore=down;countBefore=counter;
        if(!down&&now-openedAt>=300)armed=true;
        return false;
      }
      const pressed=(down&&!downBefore)||(counter!==null&&countBefore!==null&&counter!==countBefore);
      downBefore=down;countBefore=counter;
      return pressed;
    },
  };
}
export const LANDING_DIZZY_MS=3700;
export const BASE_WIDTH = 340;
export const BASE_HEIGHT = 580;

export type DesktopHost = {
  data: () => any; // the pet's saved profile
  busy: () => boolean; // chat open, asleep or otherwise not free to wander
  areas: () => Area[]; // the usable part of each screen, the main one first
  move: (x: number, y: number) => void;
  send: (channel: string, payload?: any) => void;
  save: () => void;
  now: () => number;
  random: () => number;
};

export function createDesktop(host: DesktopHost) {
  const pos = { x: 0, y: 0 };
  let width = BASE_WIDTH;
  let height = BASE_HEIGHT;
  let placed = '';
  let velocity = { x: 0, y: 0 };
  let speed = 0;
  let running: boolean | 'sprint' = false;
  let walkPace = 0.38; // occasional brisk walk, same distance-driven skeletal gait
  let heading = 0;
  let deferredHeading = 0;
  let walkTarget: number | null = null;
  let speechPaused=false;
  let walkReadyAt = 0;
  let roamGoal: number | null = null;
  let autonomous = false;
  let nextWalkAt = host.now() + 8000;
  let lastFrame = host.now();
  let drag: { dx: number; dy: number } | null = null;
  let trail: Array<Point & { at: number }> = [];
  let thrownPending=false,recoverUntil=0;
  let flight: { start: number; length: number; from: number; to: number; high: number } | null = null;

  const whole = (n: number) => Math.round(n) || 0;

  // The screen under the middle of the window, or the nearest one.
  function floorArea(): Area {
    const x = pos.x + width / 2, y = pos.y + height / 2;
    const away = (a: Area) => Math.hypot(Math.max(a.x - x, 0, x - a.x - a.width), Math.max(a.y - y, 0, y - a.y - a.height));
    return host.areas().reduce((best, area) => (away(area) < away(best) ? area : best));
  }

  // What the pet stands on: the spot it was left at, or the bottom of the screen.
  function ground(area: Area) {
    const bottom = area.y + area.height - height;
    const perch = host.data().perch;
    return perch ? Math.max(area.y - height / 2, Math.min(bottom, perch.y)) : bottom;
  }

  // The pet sits in the middle of the window, so the empty sides may hang off screen.
  function sides(area: Area) {
    const overhang = 80 * host.data().size;
    return { min: area.x - overhang, max: area.x + area.width - width + overhang };
  }

  function place() {
    const spot = `${whole(pos.x)},${whole(pos.y)}`;
    if (spot === placed) return;
    placed = spot;
    host.move(whole(pos.x), whole(pos.y));
  }

  function stop() {
    walkTarget = null;
    deferredHeading = 0;
    heading = 0;
    speed = 0;
    host.send('walk', 0);
  }

  // Freeze horizontal position while the panda stands up.
  function prepareWalk(direction: number, settle = false) {
    const data = host.data();
    if (data.kind === 'panda' && data.threeD && direction) {
      speed = 0;
      deferredHeading = direction;
      walkReadyAt = host.now() + 1800 + (settle ? 4000 + host.random() * 4000 : 0);
      host.send('prepare-walk', { direction, settle });
    } else {
      deferredHeading = 0;
      heading = direction;
      host.send('walk', direction);
    }
  }

  function startMoving(run: boolean | 'sprint', auto = false) {
    const data = host.data();
    autonomous = auto;
    if (!auto) roamGoal = null;
    const { min, max } = sides(floorArea());
    let target = data.kind === 'panda' && !data.follow
      ? (pos.x < (min + max) / 2 ? max : min)
      : pos.x + (host.random() - 0.5) * (run === 'sprint' ? 1900 : run ? 1400 : 600);
    const newRoam = roamGoal === null;
    if (auto && data.kind === 'panda') {
      roamGoal ??= target;
      const remaining = roamGoal - pos.x;
      target = pos.x + Math.sign(remaining) * Math.min(Math.abs(remaining), 340 + host.random() * 220);
    }
    // Running into a wall looks silly, so head the other way instead.
    if (target < min || target > max) target = 2 * pos.x - target;
    walkTarget = Math.max(min, Math.min(max, target));
    running = run;
    // Normal 25 points/s; occasional brisk 33 points/s, without switching clips.
    walkPace = data.kind === 'panda' && auto && !run && host.random() < 0.28 ? 0.50 : 0.38;
    const [least, most] = ACTIVITY[data.activity as keyof typeof ACTIVITY].walk;
    nextWalkAt = host.now() + (least + host.random() * (most - least)) * 1000;
    if(!speechPaused)prepareWalk(Math.sign(walkTarget - pos.x) * (run === 'sprint' ? 3 : run ? 2 : 1), auto && newRoam);
  }

  // Trots after the cursor, and runs when it is far behind.
  function followCursor(area: Area, cursor: Point) {
    const { min, max } = sides(area);
    const goal = Math.max(min, Math.min(max, cursor.x - width / 2));
    const distance = Math.abs(goal - pos.x);
    // Once close it waits, so it does not twitch under the pointer.
    if (walkTarget === null && distance < 140 * host.data().size) return;
    const wasStopped = walkTarget === null;
    autonomous = false;
    roamGoal = null;
    walkTarget = goal;
    running = distance > 500 || (Boolean(running) && distance > 200);
    walkPace = 0.38;
    const next = Math.sign(goal - pos.x) * (running ? 2 : 1);
    if (wasStopped) prepareWalk(next);
    else if (deferredHeading) deferredHeading = next;
    else if (next !== heading) {
      heading = next;
      host.send('walk', next);
    }
  }

  function frame(cursor: Point) {
    const data = host.data();
    const now = host.now();
    // Move by the time that really passed, so a late frame does not cause a stutter.
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    if (drag) {
      flight = null;
      speed = 0;
      trail = [...trail.filter((p) => now - p.at < 100), { x: cursor.x, y: cursor.y, at: now }];
      pos.x = cursor.x - drag.dx;
      pos.y = cursor.y - drag.dy;
      return place();
    }
    if (flight) {
      const k = Math.min(1, (now - flight.start) / flight.length);
      pos.x = flight.from + (flight.to - flight.from) * (1 - Math.cos(Math.PI * k)) / 2;
      pos.y = ground(floorArea()) - flight.high * Math.sin(Math.PI * k) ** 0.7 * (k < 1 ? 1 : 0);
      place();
      if (k === 1) flight = null;
      return;
    }

    const area = floorArea();
    const floor = ground(area);
    if (pos.y < floor - 0.5 || velocity.x || velocity.y) {
      const walls = { ...sides(area), floor, ceiling: area.y - height + 200 * data.size };
      const next = fly({ x: pos.x, y: pos.y, vx: velocity.x, vy: velocity.y }, walls, dt);
      pos.x = next.x;
      pos.y = next.y;
      velocity = { x: next.vx, y: next.vy };
      place();
      if(next.resting&&thrownPending){
        thrownPending=false;recoverUntil=now+LANDING_DIZZY_MS;
        nextWalkAt=Math.max(nextWalkAt,recoverUntil+500);
        stop();
        host.send('manual-action',{name:'dizzy',duration:LANDING_DIZZY_MS});
        host.send('react','dizzy');
      }else if(!thrownPending){
        if(next.impact>1300)host.send('react','dizzy');
        else if(next.resting)host.send('react','land');
      }
      return;
    }
    if (pos.y !== floor) {
      pos.y = floor;
      place();
    }
    if(now<recoverUntil||speechPaused)return;
    if (data.follow && !host.busy()) followCursor(area, cursor);

    if (walkTarget === null) {
      deferredHeading = 0;
      speed = 0;
      if (data.walking && !data.perch && !data.follow && !host.busy() && data.stats.energy >= 35 && data.stats.fullness >= 18 && now > nextWalkAt) {
        startMoving(data.stats.energy > 50 && host.random() < ACTIVITY[data.activity as keyof typeof ACTIVITY].run, true);
      }
      return;
    }
    if (deferredHeading) {
      if (now < walkReadyAt) return;
      heading = deferredHeading;
      deferredHeading = 0;
      host.send('walk', heading);
    }
    const step = glide(pos.x, speed, walkTarget, running, dt, data.kind === 'panda' ? (running === 'sprint' ? 0.25 : running ? 0.30 : walkPace) : 1);
    pos.x = step.x;
    speed = step.speed;
    place();
    if (!step.arrived) return;
    walkTarget = null;
    heading = 0;
    host.send('walk', 0);
    if (autonomous && data.kind === 'panda') {
      if (roamGoal !== null && Math.abs(roamGoal - pos.x) < 2) roamGoal = null;
      nextWalkAt = now + (5 + host.random() * 4) * 1000;
      host.send('roam-rest');
    }
  }

  return {
    frame,
    stop,
    // Hold the current destination while speaking. Never glide during a
    // spoken response, and resume using the normal planted-foot gait.
    pauseForSpeech(paused:boolean){
      if(speechPaused===paused)return;
      speechPaused=paused;
      if(paused){
        speed=0;heading=0;deferredHeading=0;
        host.send('walk',0);
      }else if(walkTarget!==null){
        prepareWalk(Math.sign(walkTarget-pos.x)*(running==='sprint'?3:running?2:1));
      }
    },
    // An explicit new command cancels the old movement, including an airborne trick.
    cancelAction() {
      thrownPending=false;recoverUntil=0;
      const wasAirborne = flight !== null || velocity.x !== 0 || velocity.y !== 0;
      flight = null;
      velocity = { x: 0, y: 0 };
      stop();
      if (wasAirborne && !drag) {
        pos.y = ground(floorArea());
        place();
      }
    },
    startMoving,
    recovering:()=>host.now()<recoverUntil,
    airborne:()=>thrownPending||flight!==null||Boolean(velocity.x||velocity.y),
    position: () => ({ ...pos }),
    motion: () => ({ x: pos.x, speed, scale: host.data().size || 1 }),
    moving: () => (walkTarget !== null && Math.abs(speed) > 5 ? (running === 'sprint' ? 'sprint' : running ? 'run' : 'walk') : ''),

    // Where it was left last time, or near the bottom right corner.
    start() {
      const data = host.data();
      const area = host.areas()[0];
      width = Math.round(BASE_WIDTH * data.size);
      height = Math.round(BASE_HEIGHT * data.size);
      pos.x = data.perch?.x ?? area.x + area.width - width - 40;
      pos.y = data.perch?.y ?? area.y + area.height - height;
      placed = '';
      place();
    },

    // Keeps the feet and the middle where they are while the window grows or shrinks.
    resize(size: number) {
      const bottom = pos.y + height, centre = pos.x + width / 2;
      width = Math.round(BASE_WIDTH * size);
      height = Math.round(BASE_HEIGHT * size);
      pos.x = centre - width / 2;
      pos.y = bottom - height;
      const data = host.data();
      if (data.perch) data.perch = { x: whole(pos.x), y: whole(pos.y) };
      stop();
      placed = '';
      place();
      return { width, height };
    },

    dragStart(cursor: Point) {
      recoverUntil=0;thrownPending=false;
      drag = { dx: cursor.x - pos.x, dy: cursor.y - pos.y };
      trail = [];
      velocity = { x: 0, y: 0 };
      stop();
    },

    // A quick flick throws it. Set down gently and high up, it stays there.
    dragEnd(cursor: Point) {
      if (!drag) return;
      frame(cursor); // land exactly where the pointer let go
      const first = trail[0], last = trail.at(-1)!;
      let tossed = false;
      if (first && last.at - first.at > 20) {
        const seconds = (last.at - first.at) / 1000;
        const limit = (v: number) => Math.max(-2500, Math.min(2500, v));
        const thrown = { x: limit((last.x - first.x) / seconds), y: limit((last.y - first.y) / seconds) };
        if (Math.hypot(thrown.x, thrown.y) > 600) {
          velocity = thrown;
          tossed = true;
        }
      }
      const data = host.data();
      const area = floorArea();
      const high = area.y + area.height - height - pos.y > 40;
      data.perch = data.stayPut && !tossed && high ? { x: whole(pos.x), y: whole(pos.y) } : null;
      thrownPending=tossed||(high&&!data.perch);
      drag = null;
      nextWalkAt = host.now() + 8000;
      host.save();
    },

    // Flies in an arc towards the side with more room, and lands again.
    takeOff(length: number) {
      const area = floorArea();
      const { min, max } = sides(area);
      const to = Math.max(min, Math.min(max, pos.x + (pos.x > (min + max) / 2 ? -1 : 1) * 500));
      stop();
      velocity = { x: 0, y: 0 };
      flight = { start: host.now(), length, from: pos.x, to, high: Math.max(0, Math.min(320, ground(area) - area.y)) };
    },
  };
}
