// Dados guardados só neste aparelho (localStorage). Nada é enviado para a internet.
import { todayStr } from './data.js';

const KEY = 'meubolso.v1';

export function fresh() {
  return { v: 1, since: todayStr(), incomes: [], cards: [], expenses: [], goals: [], paid: {}, settings: { notify: false, lastNotified: '', theme: 'dark' } };
}

export function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw) return fresh();
    const base = fresh();
    return { ...base, ...raw, settings: { ...base.settings, ...(raw.settings || {}) } };
  } catch {
    return fresh();
  }
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Confere um arquivo de cópia de segurança antes de trocar os dados.
export function validateBackup(obj) {
  if (!obj || typeof obj !== 'object') return 'Arquivo inválido.';
  if (obj.app !== 'meubolso') return 'Este arquivo não é uma cópia do Meu Bolso.';
  const d = obj.data;
  if (!d || !Array.isArray(d.incomes) || !Array.isArray(d.cards) || !Array.isArray(d.expenses)) return 'A cópia está incompleta.';
  return null;
}
