// Barramento de eventos simples. on() devolve a função que cancela a inscrição.
export class Bus {
  constructor() { this.m = new Map(); }
  on(type, fn) { let s = this.m.get(type); if (!s) this.m.set(type, s = new Set()); s.add(fn); return () => s.delete(fn); }
  once(type, fn) { const off = this.on(type, p => { off(); fn(p); }); return off; }
  emit(type, payload) {
    const s = this.m.get(type); if (s) for (const fn of [...s]) { try { fn(payload); } catch (e) { console.error(`bus:${type}`, e); } }
    const a = this.m.get('*'); if (a) for (const fn of [...a]) fn(type, payload);
  }
  clear() { this.m.clear(); }
}
export const bus = new Bus();
