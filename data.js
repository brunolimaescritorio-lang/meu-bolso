// Regras de dinheiro: rendas, faturas de cartão, parcelas, resumo do mês e avisos.
// Funções puras (sem tela), testadas em tests/test.html.

export const CATEGORIES = [
  { id: 'mercado', name: 'Mercado', icon: '🛒', color: '#4ade80' },
  { id: 'comida', name: 'Restaurante e delivery', icon: '🍔', color: '#fb923c' },
  { id: 'casa', name: 'Casa e contas', icon: '🏠', color: '#60a5fa' },
  { id: 'transporte', name: 'Transporte', icon: '🚗', color: '#facc15' },
  { id: 'saude', name: 'Saúde', icon: '💊', color: '#f472b6' },
  { id: 'lazer', name: 'Lazer', icon: '🎉', color: '#a78bfa' },
  { id: 'compras', name: 'Compras', icon: '🛍️', color: '#22d3ee' },
  { id: 'educacao', name: 'Educação', icon: '📚', color: '#34d399' },
  { id: 'assinaturas', name: 'Assinaturas', icon: '📺', color: '#f87171' },
  { id: 'outros', name: 'Outros', icon: '📦', color: '#94a3b8' },
];
export const catById = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1];
export const METHODS = { pix: 'Pix', debito: 'Débito', boleto: 'Boleto', dinheiro: 'Dinheiro', cartao: 'Cartão de crédito' };

// ---------- números e datas ----------
const pad = (n) => String(n).padStart(2, '0');
export const round2 = (n) => Math.round(n * 100) / 100;

// "1.234,56", "1234,56", "1234.56", "R$ 50" -> número
export function parseMoney(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? round2(v) : NaN;
  let s = String(v ?? '').replace(/R\$|\s/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? round2(n) : NaN;
}
const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const money = (n) => fmt.format(n || 0);

export const ymOf = (date) => date.slice(0, 7);
export function addMonths(ym, k) {
  let [y, m] = ym.split('-').map(Number);
  m += k;
  y += Math.floor((m - 1) / 12);
  m = ((((m - 1) % 12) + 12) % 12) + 1;
  return `${y}-${pad(m)}`;
}
export const daysIn = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
// dia 31 em fevereiro vira o último dia do mês
export const dateIn = (ym, day) => `${ym}-${pad(Math.min(day, daysIn(ym)))}`;
export const todayStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function daysBetween(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const monthName = (ym) => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} de ${y}`; };
export const monthShort = (ym) => MONTHS[+ym.slice(5) - 1].slice(0, 3);
export const monthYearShort = (ym) => `${MONTHS[+ym.slice(5) - 1].slice(0, 3)}/${ym.slice(0, 4)}`;
export const capFirst = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const dayMonth = (date) => `${+date.slice(8)}/${date.slice(5, 7)}`;
export const monthsBetween = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));

// ---------- cartões ----------
// Mês da fatura (o mês do vencimento) em que cai uma compra feita na data indicada.
// Compra no dia do fechamento ou depois vai para a fatura seguinte.
export function invoiceKey(card, date) {
  const ym = ymOf(date);
  const day = +date.slice(8);
  let closeYm = day >= Math.min(card.closingDay, daysIn(ym)) ? addMonths(ym, 1) : ym;
  return card.dueDay > card.closingDay ? closeYm : addMonths(closeYm, 1);
}
export function invoiceDates(card, key) {
  const closeYm = card.dueDay > card.closingDay ? key : addMonths(key, -1);
  return { closing: dateIn(closeYm, card.closingDay), due: dateIn(key, card.dueDay) };
}
// Divide em parcelas sem perder centavos (a última leva a diferença).
export function splitInstallments(total, n) {
  const base = Math.floor((total * 100) / n) / 100;
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? round2(total - base * (n - 1)) : base));
}

// Ocorrências de um gasto que se repete todo mês (aluguel, assinatura...) até um mês limite.
function occurrences(e, untilYm) {
  if (!e.recurring) return [e.date];
  const out = [];
  const day = +e.date.slice(8);
  for (let ym = ymOf(e.date); ym <= untilYm && (!e.endYm || ym <= e.endYm); ym = addMonths(ym, 1)) out.push(dateIn(ym, day));
  return out;
}

// Parcelas de um gasto. "startAt" diz em qual parcela a compra estava na data lançada
// (compra que já vinha sendo paga antes de usar o app: ex. parcela 3 de 10).
// Devolve [{ k, n, amount, offset }] só das parcelas de startAt em diante; offset = meses depois da data.
export function installmentsOf(e) {
  const n = Math.max(1, e.installments || 1);
  const start = Math.min(n, Math.max(1, e.startAt || 1));
  return splitInstallments(e.amount, n).map((amount, i) => ({ k: i + 1, n, amount, offset: i + 1 - start })).filter((x) => x.k >= start);
}

// Cobranças de cada cartão ficam calculadas em memória; o app chama invalidate() quando os dados mudam.
const chargeCache = new WeakMap();
export function invalidate(state) { chargeCache.delete(state); }
function chargeIndex(state, card, untilKey) {
  let entry = chargeCache.get(state);
  if (!entry) { entry = new Map(); chargeCache.set(state, entry); }
  const sig = `${card.closingDay}/${card.dueDay}`;
  let idx = entry.get(card.id);
  if (!idx || idx.sig !== sig || idx.horizon < untilKey) {
    const base = addMonths(ymOf(todayStr()), 36);
    const horizon = untilKey > base ? untilKey : base;
    const all = [];
    const byKey = new Map();
    for (const e of state.expenses) {
      if (e.method !== 'cartao' || e.cardId !== card.id) continue;
      for (const date of occurrences(e, horizon)) {
        const first = invoiceKey(card, date);
        for (const p of installmentsOf(e)) {
          const c = { key: addMonths(first, p.offset), amount: p.amount, expense: e, n: p.n, k: p.k, date, occYm: ymOf(date) };
          all.push(c);
          if (!byKey.has(c.key)) byKey.set(c.key, []);
          byKey.get(c.key).push(c);
        }
      }
    }
    idx = { sig, horizon, all, byKey };
    entry.set(card.id, idx);
  }
  return idx;
}

// Todas as cobranças de um cartão de compras feitas até o mês indicado: { key, amount, expense, n, k, date }
export function cardCharges(state, card, untilKey) {
  return chargeIndex(state, card, untilKey).all.filter((c) => c.occYm <= untilKey);
}

// Parcelas em andamento (cartão, boleto, Pix...): quantas já foram, quanto falta e quando termina.
export function installmentPlans(state, today = todayStr()) {
  const nowYm = ymOf(today);
  const out = [];
  for (const e of state.expenses) {
    if ((e.installments || 1) < 2 || e.recurring) continue;
    const card = e.method === 'cartao' ? state.cards.find((c) => c.id === e.cardId) : null;
    if (e.method === 'cartao' && !card) continue;
    const day = +e.date.slice(8);
    const parts = installmentsOf(e).map((p) => {
      if (card) {
        const key = addMonths(invoiceKey(card, e.date), p.offset);
        const inv = invoice(state, card, key, today);
        return { ...p, ym: key, due: inv.due, done: inv.paid || inv.due < today };
      }
      const date = dateIn(addMonths(ymOf(e.date), p.offset), day);
      return { ...p, ym: ymOf(date), due: date, done: date <= today };
    });
    const n = parts[0]?.n || 1;
    const doneCount = (parts[0]?.k || 1) - 1 + parts.filter((p) => p.done).length;
    const left = parts.filter((p) => !p.done);
    const last = parts[parts.length - 1];
    const next = left[0] || null;
    out.push({
      expense: e, card, n, doneCount, leftCount: left.length,
      remaining: round2(left.reduce((s, p) => s + p.amount, 0)),
      perMonth: parts[parts.length - 1].amount, endYm: last.ym, endDate: last.due, next,
      finished: left.length === 0, endsThisMonth: last.ym === nowYm,
    });
  }
  return out.sort((a, b) => a.endDate.localeCompare(b.endDate));
}

export function invoice(state, card, key, today = todayStr()) {
  const items = (chargeIndex(state, card, key).byKey.get(key) || []).filter((c) => c.occYm <= key);
  const total = round2(items.reduce((s, c) => s + c.amount, 0));
  const { closing, due } = invoiceDates(card, key);
  const paidFlag = !!state.paid[`${card.id}:${key}`];
  // Faturas que venceram antes de começar a usar o app contam como pagas.
  const paid = paidFlag || (state.since && due < state.since);
  let status = 'aberta';
  if (paid) status = 'paga';
  else if (today > due) status = 'atrasada';
  else if (today >= closing) status = 'fechada';
  return { card, key, items, total, closing, due, paid, status };
}

// Fatura que está aberta hoje (recebendo compras).
export const currentKey = (card, today = todayStr()) => invoiceKey(card, today);

// Limite usado = tudo que ainda não foi pago, inclusive parcelas futuras.
export function cardUsage(state, card, today = todayStr()) {
  const cur = currentKey(card, today);
  // Só compras já feitas (assinaturas futuras ainda não usam o limite), em faturas não pagas.
  const paidKey = new Map();
  let used = 0;
  for (const c of chargeIndex(state, card, cur).all) {
    if (c.occYm > cur) continue;
    if (!paidKey.has(c.key)) paidKey.set(c.key, !!state.paid[`${card.id}:${c.key}`] || (state.since && invoiceDates(card, c.key).due < state.since));
    if (!paidKey.get(c.key)) used += c.amount;
  }
  used = round2(used);
  return { used, available: round2((card.limit || 0) - used), pct: card.limit ? used / card.limit : 0 };
}

// ---------- rendas ----------
export function incomesIn(state, ym) {
  const out = [];
  for (const r of state.incomes) {
    if (r.recurring) {
      if (r.startYm && ym < r.startYm) continue;
      if (r.endYm && ym > r.endYm) continue;
      for (const day of r.days?.length ? r.days : [r.day || 1]) {
        const share = r.days?.length > 1 && r.split ? round2(r.amount / r.days.length) : r.amount;
        out.push({ income: r, date: dateIn(ym, day), amount: share });
      }
    } else if (r.date && ymOf(r.date) === ym) out.push({ income: r, date: r.date, amount: r.amount });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- pago ou não (gastos fora do cartão) ----------
// Cada ocorrência tem sua chave em state.paid: conta fixa por mês, parcela por número, gasto avulso uma vez.
export function payKey(x) {
  const e = x.expense;
  if (e.recurring) return `fixa:${e.id}:${ymOf(x.date)}`;
  if ((x.n || 1) > 1) return `parc:${e.id}:${x.k}`;
  return `gasto:${e.id}`;
}
// Gasto avulso conta como pago, a não ser que marcado "a pagar".
// Conta fixa e parcela ficam a pagar até marcar (as de antes de usar o app contam como pagas).
export function isPaidDirect(state, x) {
  const v = state.paid?.[payKey(x)];
  if (v === false) return false;
  if (v) return true;
  if (!x.expense.recurring && (x.n || 1) < 2) return true;
  return x.date < (state.since || '0000');
}

// ---------- gastos do mês ----------
// Gastos com data dentro do mês (por data da compra), inclusive os que se repetem.
// Parcelado fora do cartão (boleto, Pix...): cada parcela aparece no seu mês.
// Parcelado no cartão: aparece na data da compra (o que ainda faltava pagar quando foi lançado).
export function expensesIn(state, ym) {
  const out = [];
  for (const e of state.expenses) {
    const parcelado = (e.installments || 1) > 1 && !e.recurring;
    if (parcelado && e.method !== 'cartao') {
      const day = +e.date.slice(8);
      for (const p of installmentsOf(e)) {
        const date = dateIn(addMonths(ymOf(e.date), p.offset), day);
        if (ymOf(date) === ym) out.push({ expense: e, date, amount: p.amount, k: p.k, n: p.n });
      }
      continue;
    }
    if (parcelado) {
      if (ymOf(e.date) === ym) {
        const parts = installmentsOf(e);
        out.push({ expense: e, date: e.date, amount: round2(parts.reduce((s, p) => s + p.amount, 0)), k: parts[0].k, n: parts[0].n });
      }
      continue;
    }
    for (const date of occurrences(e, ym)) if (ymOf(date) === ym) out.push({ expense: e, date, amount: e.amount });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

// Resumo do mês pelo dinheiro que sai da conta: Pix/débito/dinheiro na data, cartão pela fatura que vence no mês.
export function monthSummary(state, ym, today = todayStr()) {
  const incomes = incomesIn(state, ym);
  const income = round2(incomes.reduce((s, i) => s + i.amount, 0));
  const direct = expensesIn(state, ym).filter((x) => x.expense.method !== 'cartao');
  // gasto fora do cartão só vira saída real depois de pago
  const isPending = (x) => !isPaidDirect(state, x);
  const pending = round2(direct.filter(isPending).reduce((s, x) => s + x.amount, 0));
  const pendingFixed = round2(direct.filter((x) => isPending(x) && x.expense.recurring).reduce((s, x) => s + x.amount, 0));
  const directTotal = round2(direct.filter((x) => !isPending(x)).reduce((s, x) => s + x.amount, 0));
  const invoices = state.cards.map((c) => invoice(state, c, ym, today)).filter((i) => i.total > 0);
  const invoiceTotal = round2(invoices.reduce((s, i) => s + i.total, 0));
  const out = round2(directTotal + invoiceTotal); // saída real
  const planned = round2(out + pending); // real + o que ainda falta pagar

  const byCat = {};
  const add = (cat, v) => (byCat[cat] = round2((byCat[cat] || 0) + v));
  direct.forEach((x) => add(x.expense.category, x.amount));
  invoices.forEach((inv) => inv.items.forEach((it) => add(it.expense.category, it.amount)));
  const byMethod = { pix: 0, debito: 0, boleto: 0, dinheiro: 0, cartao: invoiceTotal };
  direct.filter((x) => !isPending(x)).forEach((x) => (byMethod[x.expense.method] = round2(byMethod[x.expense.method] + x.amount)));

  return { ym, income, incomes, directTotal, invoices, invoiceTotal, out, pending, pendingFixed, planned, balance: round2(income - planned), byCat, byMethod };
}

// ---------- próximos eventos e avisos ----------
export function upcoming(state, today = todayStr(), days = 30) {
  const ev = [];
  const end = days;
  const within = (d) => { const k = daysBetween(today, d); return k >= 0 && k <= end; };
  for (const ym of [ymOf(today), addMonths(ymOf(today), 1)]) {
    for (const i of incomesIn(state, ym)) if (within(i.date)) ev.push({ type: 'renda', date: i.date, title: i.income.name, amount: i.amount });
    for (const c of state.cards) {
      const inv = invoice(state, c, ym, today);
      if (inv.total > 0 && !inv.paid && within(inv.due)) ev.push({ type: 'fatura', date: inv.due, title: `Fatura ${c.name}`, amount: inv.total, card: c, key: ym });
      if (within(inv.closing) && !inv.paid) ev.push({ type: 'fechamento', date: inv.closing, title: `${c.name} fecha a fatura`, amount: inv.total, card: c });
    }
    for (const x of expensesIn(state, ym)) {
      if (x.expense.method === 'cartao' || isPaidDirect(state, x)) continue;
      if (within(x.date) && x.date > today) {
        ev.push({ type: 'conta', date: x.date, title: x.expense.desc + (x.n > 1 ? ` (${x.k}/${x.n})` : ''), amount: x.amount });
      }
    }
  }
  for (const p of installmentPlans(state, today)) {
    if (!p.finished && within(p.endDate)) ev.push({ type: 'fim', date: p.endDate, title: `Última parcela: ${p.expense.desc || 'parcelado'}`, amount: p.perMonth });
  }
  return ev.sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type));
}

export function alerts(state, today = todayStr()) {
  const out = [];
  for (const c of state.cards) {
    const u = cardUsage(state, c, today);
    if (u.pct >= 1) out.push({ level: 'bad', text: `${c.name}: limite estourado (${money(u.used)} de ${money(c.limit)}).` });
    else if (u.pct >= 0.8) out.push({ level: 'warn', text: `${c.name}: ${Math.round(u.pct * 100)}% do limite usado. Disponível ${money(u.available)}.` });
    for (const key of [addMonths(ymOf(today), -1), ymOf(today), addMonths(ymOf(today), 1)]) {
      const inv = invoice(state, c, key, today);
      if (inv.total <= 0 || inv.paid) continue;
      const left = daysBetween(today, inv.due);
      if (left < 0) out.push({ level: 'bad', text: `Fatura ${c.name} de ${money(inv.total)} venceu em ${dayMonth(inv.due)}. Já pagou? Marque como paga.`, action: { card: c.id, key } });
      else if (left <= 3) out.push({ level: 'warn', text: `Fatura ${c.name} de ${money(inv.total)} vence ${left === 0 ? 'hoje' : left === 1 ? 'amanhã' : `em ${left} dias`} (${dayMonth(inv.due)}).`, action: { card: c.id, key } });
    }
  }
  // gastos fora do cartão (fixas, parcelas, boletos) que venceram ou vencem logo sem marcar como pagos
  const cur = ymOf(today);
  for (const m of [addMonths(cur, -1), cur]) {
    for (const x of expensesIn(state, m)) {
      if (x.expense.method === 'cartao' || isPaidDirect(state, x)) continue;
      const e = x.expense;
      const left = daysBetween(today, x.date);
      const name = (e.desc || catById(e.category).name) + (x.n > 1 ? ` (${x.k}/${x.n})` : '');
      const when = e.recurring && m === cur ? `dia ${+x.date.slice(8)}` : `em ${dayMonth(x.date)}`;
      const action = { pay: payKey(x), ...(e.recurring ? { fixed: e.id } : {}) };
      if (left < 0) out.push({ level: 'bad', text: `${name} (${money(x.amount)}) venceu ${when}. Já pagou?`, action });
      else if (left <= 2) out.push({ level: 'warn', text: `${name} (${money(x.amount)}) vence ${left === 0 ? 'hoje' : left === 1 ? 'amanhã' : 'em 2 dias'}.`, action });
    }
  }
  const s = monthSummary(state, ymOf(today), today);
  if (s.income > 0 && s.planned > s.income) out.push({ level: 'bad', text: `Neste mês as saídas (${money(s.planned)}) passam das entradas (${money(s.income)}) em ${money(s.planned - s.income)}.` });
  else if (s.income > 0 && s.planned > s.income * 0.9) out.push({ level: 'warn', text: `Você já comprometeu ${Math.round((s.planned / s.income) * 100)}% da renda deste mês.` });
  return out;
}

// ---------- perfil financeiro ----------
// Nota de 0 a 100 que muda sozinha com os lançamentos.
export const PROFILE_LEVELS = [
  { min: 85, id: 'mestre', emoji: '🏆', name: 'Mestre das finanças', color: '#34d399', text: 'Sobra dinheiro todo mês e nada atrasado. Seu bolso é exemplo.' },
  { min: 70, id: 'controlado', emoji: '😎', name: 'Controlado', color: '#6ee7b7', text: 'Gasta menos do que ganha e mantém as contas em dia.' },
  { min: 55, id: 'equilibrado', emoji: '🙂', name: 'Equilibrado', color: '#a3e635', text: 'As contas fecham, mas sobra pouco para guardar.' },
  { min: 42, id: 'limite', emoji: '😬', name: 'No limite', color: '#facc15', text: 'Quase tudo que entra já sai. Qualquer imprevisto aperta.' },
  { min: 28, id: 'apertado', emoji: '😰', name: 'Apertado', color: '#fb923c', text: 'Está saindo mais do que entra. Hora de cortar alguma coisa.' },
  { min: 14, id: 'vermelho', emoji: '🔥', name: 'No vermelho', color: '#f87171', text: 'Os gastos passaram bem das entradas. Precisa de um plano.' },
  { min: 0, id: 'poco', emoji: '😵', name: 'No fundo do poço', color: '#ef4444', text: 'Gastando muito mais do que ganha. Bora cavar pra cima!' },
];
export const levelOf = (score) => PROFILE_LEVELS.find((l) => score >= l.min);
const rateScore = (rate) => Math.max(0, Math.min(100, 50 + rate * (50 / 0.3)));
const monthRate = (m) => (m.income > 0 ? (m.income - m.planned) / m.income : m.planned > 0 ? -1 : null);

export function financialProfile(state, today = todayStr()) {
  const cur = ymOf(today);
  const sinceYm = ymOf(state.since || today);
  if (!state.incomes.length && !state.expenses.length) return null;

  // 1) quanto sobra: mês atual (metade do peso) + até 2 meses anteriores
  const months = [];
  for (let k = 2; k >= 0; k--) {
    const ym = addMonths(cur, -k);
    if (ym < sinceYm && k > 0) continue;
    const m = monthSummary(state, ym, today);
    const rate = monthRate(m);
    if (rate !== null) months.push({ ym, rate, income: m.income, out: m.planned, current: k === 0 });
  }
  if (!months.length) return null;
  const curM = months.find((m) => m.current);
  const past = months.filter((m) => !m.current);
  const rate = curM && past.length ? curM.rate * 0.5 + (past.reduce((s, m) => s + m.rate, 0) / past.length) * 0.5
    : (curM || past[past.length - 1]).rate;
  const base = rateScore(rate);
  const factors = [];
  const pct = (v) => `${Math.round(v * 100)}%`;
  factors.push(rate >= 0
    ? { good: rate >= 0.1, text: `Sobra ${pct(rate)} do que entra`, detail: past.length ? 'média deste mês com os anteriores' : 'neste mês', points: Math.round(base - 50) }
    : { good: false, text: `Sai ${pct(-rate)} a mais do que entra`, detail: past.length ? 'média deste mês com os anteriores' : 'neste mês', points: Math.round(base - 50) });

  let score = base;
  const penal = (pts, text, detail) => { score -= pts; factors.push({ good: false, text, detail, points: -pts }); };

  // 2) faturas atrasadas
  let late = 0;
  for (const c of state.cards) for (const k of [addMonths(cur, -1), cur]) {
    const inv = invoice(state, c, k, today);
    if (inv.status === 'atrasada') late++;
  }
  if (late) penal(Math.min(30, late * 15), late === 1 ? 'Uma fatura atrasada' : `${late} faturas atrasadas`, 'juros do cartão são os mais caros');

  // 3) limite dos cartões
  const uses = state.cards.map((c) => cardUsage(state, c, today).pct);
  const maxUse = uses.length ? Math.max(...uses) : 0;
  if (maxUse > 1) penal(20, 'Limite estourado', `um cartão está em ${pct(maxUse)} do limite`);
  else if (maxUse >= 0.8) penal(10, 'Limite quase no fim', `um cartão está em ${pct(maxUse)} do limite`);
  else if (uses.length) factors.push({ good: true, text: 'Limite sob controle', detail: `o cartão mais usado está em ${pct(maxUse)}`, points: 0 });

  // 4) renda presa em parcelas e contas fixas
  const income = monthSummary(state, cur, today).income;
  let metricInst = 0, metricFixed = 0;
  if (income > 0) {
    const plans = installmentPlans(state, today).filter((p) => !p.finished);
    const inst = plans.reduce((s, p) => s + p.perMonth, 0) / income;
    metricInst = inst;
    if (inst > 0.4) penal(15, `Parcelas comem ${pct(inst)} da renda`, 'muita coisa parcelada ao mesmo tempo');
    else if (inst > 0.25) penal(8, `Parcelas comem ${pct(inst)} da renda`, 'evite novos parcelamentos');
    else if (plans.length) factors.push({ good: true, text: `Parcelas usam ${pct(inst)} da renda`, detail: 'dentro do saudável', points: 0 });
    const fixed = state.expenses.filter((e) => e.recurring && ymOf(e.date) <= cur && (!e.endYm || e.endYm >= cur)).reduce((s, e) => s + e.amount, 0) / income;
    metricFixed = fixed;
    if (fixed > 0.6) penal(10, `Contas fixas levam ${pct(fixed)} da renda`, 'sobra pouco espaço para o resto');
    else if (fixed > 0) factors.push({ good: true, text: `Contas fixas levam ${pct(fixed)} da renda`, detail: 'dentro do saudável', points: 0 });
  }

  if (late) score = Math.min(score, 84); // com atraso não chega a Mestre
  if (maxUse > 1) score = Math.min(score, 69); // limite estourado não passa de Equilibrado
  score = Math.round(Math.max(0, Math.min(100, score)));
  const level = levelOf(score);
  const idx = PROFILE_LEVELS.indexOf(level);
  const next = idx > 0 ? PROFILE_LEVELS[idx - 1] : null;

  // evolução: nota de cada um dos últimos 6 meses só pelo quanto sobrou
  const history = [];
  for (let k = 5; k >= 0; k--) {
    const ym = addMonths(cur, -k);
    const r = monthRate(monthSummary(state, ym, today));
    history.push({ ym, score: r === null ? null : Math.round(rateScore(r)), current: k === 0 });
  }
  return { score, level, next, toNext: next ? next.min - score : 0, factors, history, rate, metrics: { late, maxUse, hasCards: uses.length > 0, inst: metricInst, fixed: metricFixed } };
}

// ---------- planejamento: plano para Mestre, dicas e metas ----------
// Guardar 22% do que entra (com folga sobre os 21% que dão nota 85) e sem penalidades = Mestre.
export const MASTER_RATE = 0.22;
const FLEX = { comida: 0.35, lazer: 0.4, compras: 0.4, assinaturas: 0.5, outros: 0.3, transporte: 0.15, mercado: 0.1 };
const pct0 = (v) => `${Math.round(v * 100)}%`;

// Quanto costuma entrar, sair e sobrar por mês. Usa os meses já fechados (até 3); sem eles, o mês atual.
export function savingCapacity(state, today = todayStr()) {
  const cur = ymOf(today);
  const sinceYm = ymOf(state.since || today);
  const pick = (ym) => { const m = monthSummary(state, ym, today); return m.income > 0 || m.planned > 0 ? m : null; };
  let months = [];
  for (let k = 3; k >= 1; k--) { const ym = addMonths(cur, -k); if (ym >= sinceYm) { const m = pick(ym); if (m) months.push(m); } }
  if (!months.length) { const m = pick(cur); if (m) months = [m]; }
  if (!months.length) return { income: 0, out: 0, sobra: 0, months: 0, byCat: {} };
  const avg = (f) => round2(months.reduce((s, m) => s + f(m), 0) / months.length);
  const byCat = {};
  for (const m of months) for (const [c, v] of Object.entries(m.byCat)) byCat[c] = (byCat[c] || 0) + v / months.length;
  for (const c of Object.keys(byCat)) byCat[c] = round2(byCat[c]);
  const income = avg((m) => m.income), out = avg((m) => m.planned);
  return { income, out, sobra: round2(income - out), months: months.length, byCat };
}

export function masterPlan(state, today = todayStr()) {
  const p = financialProfile(state, today);
  if (!p) return null;
  const cap = savingCapacity(state, today);
  const cur = ymOf(today);
  // o plano olha o mês atual (onde ainda dá para agir); a média dos meses só sugere onde cortar
  const curM = monthSummary(state, cur, today);
  const income = curM.income > 0 ? curM.income : cap.income;
  const target = round2(income * MASTER_RATE);
  const now = curM.income > 0 ? curM.balance : cap.sobra;
  const gap = round2(Math.max(0, target - now));

  // onde cortar: categorias que dá para apertar, na proporção do que cada uma permite
  const options = Object.entries(cap.byCat)
    .filter(([c, v]) => FLEX[c] && v > 0)
    .map(([c, v]) => ({ cat: c, avg: v, max: round2(v * FLEX[c]) }))
    .sort((a, b) => b.max - a.max);
  const room = options.reduce((s, o) => s + o.max, 0);
  const cuts = gap > 0 && room > 0
    ? options.map((o) => ({ ...o, cut: Math.min(Math.floor(o.max), Math.ceil(((o.max / room) * gap) / 10) * 10) })).filter((o) => o.cut >= 1).slice(0, 5)
    : [];
  const covered = round2(cuts.reduce((s, o) => s + o.cut, 0));
  const uncovered = round2(Math.max(0, gap - covered));

  const m = p.metrics;
  const reserveTarget = round2(Math.max(cap.out, 0) * 6);
  const reserve = (state.goals || []).find((g) => /reserva|emerg/i.test(g.name));
  const steps = [
    { id: 'guardar', done: income > 0 && now >= target, text: `Guardar ${pct0(MASTER_RATE)} do que entra`,
      detail: income <= 0 ? 'cadastre suas rendas para calcular' : `este mês sobra ${money(now)} (${pct0(Math.max(-9.99, now / income))}); a meta é ${money(target)}` },
    { id: 'faturas', done: !m.late, text: 'Pagar as faturas em dia', detail: m.late ? 'tem fatura atrasada: com atraso não dá Mestre' : 'nenhuma fatura atrasada' },
    { id: 'limite', done: m.maxUse < 0.8, text: 'Usar menos de 80% do limite', detail: m.hasCards ? `o cartão mais usado está em ${pct0(m.maxUse)}` : 'sem cartões cadastrados' },
    { id: 'parcelas', done: m.inst <= 0.25, text: 'Parcelas em até 25% da renda', detail: `hoje: ${pct0(m.inst)}` },
    { id: 'fixas', done: m.fixed <= 0.6, text: 'Contas fixas em até 60% da renda', detail: `hoje: ${pct0(m.fixed)}` },
    { id: 'reserva', done: !!reserve && reserve.saved >= reserve.target, text: 'Ter uma reserva de emergência',
      detail: reserve ? `${money(reserve.saved || 0)} de ${money(reserve.target)} guardados` : `o ideal são 6 meses dos seus gastos: ${money(reserveTarget)}` },
  ];

  // em quantos meses chega, guardando a meta daqui pra frente (a nota olha este mês e os 2 anteriores)
  const sinceYm = ymOf(state.since || today);
  const past = [];
  for (let k = 2; k >= 1; k--) {
    const ym = addMonths(cur, -k);
    if (ym < sinceYm) continue;
    const mm = monthSummary(state, ym, today);
    if (mm.income > 0) past.push((mm.income - mm.planned) / mm.income);
  }
  let monthsToMaster = null;
  if (income > 0) {
    const series = [...past];
    for (let k = 0; k <= 3; k++) {
      series.push(MASTER_RATE);
      const before = series.slice(Math.max(0, series.length - 3), series.length - 1);
      const r = before.length ? MASTER_RATE * 0.5 + (before.reduce((s, x) => s + x, 0) / before.length) * 0.5 : MASTER_RATE;
      if (rateScore(r) >= 85) { monthsToMaster = k; break; }
    }
  }
  const blockers = steps.filter((s) => !s.done && ['faturas', 'limite', 'parcelas', 'fixas'].includes(s.id)).length;
  return { score: p.score, isMaster: p.level.id === 'mestre', income, target, now, gap, cuts, uncovered, steps, monthsToMaster, blockers, reserveTarget, capacity: cap };
}

// Dicas a partir dos próprios gastos, depois dicas gerais.
export function savingTips(state, today = todayStr()) {
  const tips = [];
  const cap = savingCapacity(state, today);
  const cur = ymOf(today);
  const cats = Object.entries(cap.byCat).filter(([c]) => FLEX[c]).sort((a, b) => b[1] - a[1]);
  if (cats.length && cats[0][1] > 0) {
    const [c, v] = cats[0];
    const cut = round2(v * 0.3);
    const extra = { comida: 'Cozinhar em casa 2 ou 3 vezes a mais por semana e levar marmita faz muita diferença.', compras: 'Antes de comprar, espere 48 horas. Se ainda quiser, compre.', lazer: 'Troque um programa pago por um gratuito por semana.', mercado: 'Faça lista, não vá com fome e compare marcas próprias.', transporte: 'Junte trajetos e compare app, ônibus e combustível.', assinaturas: 'Cancele o que você não usou no último mês.', outros: 'Anote por uma semana para onde vai o "outros": costuma ter vazamento ali.' }[c];
    tips.push({ icon: catById(c).icon, title: `${catById(c).name} é onde mais dá para apertar`, text: `Em média ${money(v)} por mês. Cortando 30%, sobram ${money(cut)} a mais. ${extra || ''}`.trim() });
  }
  const subs = state.expenses.filter((e) => e.recurring && e.category === 'assinaturas' && ymOf(e.date) <= cur && (!e.endYm || e.endYm >= cur));
  if (subs.length) {
    const t = round2(subs.reduce((s, e) => s + e.amount, 0));
    tips.push({ icon: '📺', title: `${money(t)} por mês em assinaturas`, text: `São ${subs.length} (${money(t * 12)} por ano). Fique só com as que você usa toda semana; dá para alternar: um mês uma, outro mês outra.` });
  }
  const plans = installmentPlans(state, today).filter((p) => !p.finished);
  if (plans.length && cap.income > 0) {
    const per = plans.reduce((s, p) => s + p.perMonth, 0);
    const next = plans[0];
    tips.push({ icon: '🧾', title: `Parcelas levam ${money(per)} por mês`, text: `Evite parcelar coisas novas até ${next.expense.desc || 'a próxima parcela'} terminar em ${monthYearShort(next.endYm)}. Quando acabar, guarde o valor da parcela em vez de gastar.` });
  }
  const uses = state.cards.map((c) => ({ c, u: cardUsage(state, c, today) })).sort((a, b) => b.u.pct - a.u.pct);
  if (uses.length && uses[0].u.pct >= 0.6) tips.push({ icon: '💳', title: `${uses[0].c.name} está com ${pct0(uses[0].u.pct)} do limite`, text: 'Prefira Pix ou débito até a fatura baixar. Limite alto em uso puxa a nota para baixo e facilita gastar além.' });
  const fixed = state.expenses.filter((e) => e.recurring && ymOf(e.date) <= cur && (!e.endYm || e.endYm >= cur)).reduce((s, e) => s + e.amount, 0);
  if (cap.income > 0 && fixed / cap.income > 0.5) tips.push({ icon: '🏠', title: `Contas fixas levam ${pct0(fixed / cap.income)} da renda`, text: 'Ligue para renegociar internet, celular e seguros: pedir desconto ou trocar de plano costuma baixar bastante.' });
  const late = alerts(state, today).filter((a) => a.level === 'bad' && a.action);
  if (late.length) tips.push({ icon: '⏰', title: 'Pague o que está atrasado primeiro', text: 'Juros e multa de atraso comem o que você economizaria. Marque como pago assim que pagar.' });
  // dicas gerais
  tips.push({ icon: '💰', title: 'Guarde no dia em que recebe', text: `Separe ${pct0(MASTER_RATE)} assim que o dinheiro cair, antes de gastar. O que sobra no fim do mês quase sempre é zero.` });
  tips.push({ icon: '📊', title: 'Regra 50-30-20', text: 'Até 50% para o essencial (casa, mercado, contas), 30% para o resto e pelo menos 20% para guardar ou quitar dívidas.' });
  tips.push({ icon: '🛟', title: 'Reserva antes de investir', text: 'Primeiro junte de 3 a 6 meses dos seus gastos num lugar separado da conta do dia a dia, que renda e que dê para sacar quando precisar.' });
  return tips;
}

// Plano de uma meta: quanto guardar por mês e se é realista com o que costuma sobrar.
export function goalPlan(g, sobra, today = todayStr()) {
  const cur = ymOf(today);
  const saved = g.saved || 0;
  const remaining = round2(Math.max(0, g.target - saved));
  const pct = g.target > 0 ? Math.min(1, saved / g.target) : 0;
  if (remaining <= 0) return { done: true, remaining: 0, pct: 1 };
  const comfy = sobra > 0 ? round2(sobra * 0.5) : 0; // ritmo confortável: metade do que costuma sobrar
  const etaMonths = comfy > 0 ? Math.ceil(remaining / comfy) : null;
  const eta = etaMonths ? addMonths(cur, etaMonths - 1) : null;
  let monthsLeft = null, perMonth = null, status = null;
  if (g.deadline) {
    monthsLeft = Math.max(0, monthsBetween(cur, g.deadline) + 1);
    perMonth = monthsLeft ? round2(remaining / monthsLeft) : remaining;
    if (!monthsLeft) status = 'vencida';
    else if (sobra <= 0) status = 'dificil';
    else if (perMonth <= sobra * 0.5) status = 'tranquila';
    else if (perMonth <= sobra * 0.8) status = 'apertada';
    else status = 'dificil';
  }
  return { done: false, remaining, pct, comfy, etaMonths, eta, monthsLeft, perMonth, status };
}
