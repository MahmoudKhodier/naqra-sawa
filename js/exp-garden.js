/* «الملعب» in Settings: which scene (a skin of arena.js) I see, the circle's default, and on / off. The scenes are shared
   preferences: mine in `priv.arena`, the circle's in `meta/circle.arenaDefault`. On / off is mine in every circle, on this
   phone, like the other scenes' switches (`Exp.key`); `priv.arenaEnabled`, one per circle until notes74, is read once. */
(function () {
  'use strict';
  const { U, L, S, D, V, G, Exp, Arena } = window.A;
  const switchId = 'garden.enabled';
  const enabled = () => Exp.val(switchId) !== false;
  const myOn = () => {
    const v = U.store.get(Exp.key(switchId), null), old = S.priv?.arenaEnabled;
    if (v != null || typeof old !== 'boolean') return v;
    U.store.set(Exp.key(switchId), old);
    return old;
  };

  // The boss's badges in the open skin's words. The IDs, tiers and counters are the same.
  const badgeTitle = (b) => (Arena.current().badges || [])[b.tier - 1] || b.t;
  const groups = G.badgeGroups;
  G.badgeGroups = (s) => {
    const list = groups(s), k = Arena.current();
    const group = list.find((g) => g.g === 'boss');
    if (!group || !k.badges) return list;
    group.tip = k.badgeTip;
    group.tiers = group.tiers.map((x) => ({ ...x, b: { ...x.b, t: badgeTitle(x.b) } }));
    group.top = group.tiers.filter((x) => x.got).pop() || null;
    group.next = group.tiers.find((x) => !x.got) || null;
    return list;
  };

  /* Shared preferences. Only a deliberate change pins a face. Returning to “like the circle” clears that pin.
     Show the chosen value through the asynchronous merge, scoped to this member and circle. D reports failures. */
  const pending = new Map();
  const admin = () => !!(S.isOwner || S.canEdit) && D.canWrite();
  const read = (id, fallback) => {
    const next = pending.get(Exp.key(id));
    return next ? next.value : fallback; // undefined is a pending return to “follow circle”
  };
  function save(id, value) {
    const shared = id === 'garden-circle';
    if (shared && !admin()) return;
    const key = Exp.key(id);
    const prev = pending.get(key);
    const next = { value };
    pending.set(key, next);
    // A fast double tap must merge the second value against the first write's result.
    const write = () => {
      if (pending.get(key) !== next || key !== Exp.key(id)) return;
      if (shared) return admin() && D.set('meta/circle', { ...S.circle, arenaDefault: value });
      return D.privUpdate((p) => ({ ...p, arena: value }));
    };
    const settle = () => {
      if (pending.get(key) !== next) return;
      pending.delete(key);
      V.render();
    };
    next.done = (prev ? prev.done : Promise.resolve()).then(write).then(settle, settle);
  }
  // every skin is a scene; the first is the fallback for one this app doesn't know
  const scenes = Arena.skins.map((k) => ({ id: k.id, label: k.label, thumb: k.thumb, demo: Arena.demo(k) }));
  const findScene = (id) => scenes.find((s) => s.id === id);
  const circleScene = () => findScene(read('garden-circle', S.circle?.arenaDefault)) || scenes[0];
  const personal = () => findScene(read('garden', S.priv?.arena));
  const current = (shared) => (!shared && personal()) || circleScene();
  const fromSwitch = (on) => on ? 'garden' : 'boss';
  Exp.register({
    id: 'garden', card: 'arena', kind: 'pick', order: 10, batch: 2, icon: 'sun',
    title: () => L('الملعب', 'Playground', 'الملعب'),
    scenes, current, shared: 'garden-circle', fromSwitch, switchId,
    subs: [{ id: 'enabled', kind: 'switch', read: myOn }],
    options: [{ id: 'circle', label: () => L('زي الحلقة', 'Follow circle', 'مثل الحلقة') }, ...scenes],
    read: () => personal()?.id || 'circle',
    active: () => current().id === 'garden',
    write: (v) => save('garden', v === 'circle' ? undefined : v),
    help: () => Arena.current().w(window.A.Play.boss()).help[1],
    demo: { render: (...x) => Arena.demo(Arena.current()).render(...x) },
  });
  Exp.register({
    id: 'garden-circle', card: 'arena', kind: 'pick', order: 20, batch: 2, icon: 'users', visible: admin,
    title: () => L('للحلقة كلها', 'Whole circle', 'للحلقة كلها'),
    scopeFor: 'garden', options: scenes, fromSwitch,
    read: () => circleScene().id, write: (v) => save('garden-circle', v),
    active: () => circleScene().id === 'garden',
  });
  const skin = () => Arena.skin(current().id);
  window.A.ExpGarden = {
    enabled, on: () => current().id === 'garden', scene: () => current().id, skin, badgeTitle,
    stage(ws) { // the closing desk's weekly row (exp-stage.js)
      const b = window.A.Play.boss(ws), w = skin().w(b);
      return { pct: Math.min(100, Math.floor((100 * b.total) / b.goal)), label: b.dead ? w.done : w.name, week: w.week, done: b.dead };
    },
    miniHtml: () => (enabled() ? Arena.mini() : ''),
  };
})();
