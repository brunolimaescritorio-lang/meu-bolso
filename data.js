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
  // conta fixa fora do cartão só vira saída real depois de marcada como paga
  const since = state.since || '0000';
  const isPending = (x) => x.expense.recurring && !state.paid?.[`fixa:${x.expense.id}:${ym}`] && x.date >= since;
  const pendingFixed = round2(direct.filter(isPending).reduce((s, x) => s + x.amount, 0));
  const directTotal = round2(direct.filter((x) => !isPending(x)).reduce((s, x) => s + x.amount, 0));
  const invoices = state.cards.map((c) => invoice(state, c, ym, today)).filter((i) => i.total > 0);
  const invoiceTotal = round2(invoices.reduce((s, i) => s + i.total, 0));
  const out = round2(directTotal + invoiceTotal); // saída real
  const planned = round2(out + pendingFixed); // real + fixas ainda a pagar

  const byCat = {};
  const add = (cat, v) => (byCat[cat] = round2((byCat[cat] || 0) + v));
  direct.forEach((x) => add(x.expense.category, x.amount));
  invoices.forEach((inv) => inv.items.forEach((it) => add(it.expense.category, it.amount)));
  const byMethod = { pix: 0, debito: 0, boleto: 0, dinheiro: 0, cartao: invoiceTotal };
  direct.filter((x) => !isPending(x)).forEach((x) => (byMethod[x.expense.method] = round2(byMethod[x.expense.method] + x.amount)));

  return { ym, income, incomes, directTotal, invoices, invoiceTotal, out, pendingFixed, planned, balance: round2(income - planned), byCat, byMethod };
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
      const conta = x.expense.recurring || (x.n > 1);
      if (conta && x.expense.method !== 'cartao' && within(x.date) && x.date > today) {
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
  // contas fixas (fora do cartão) que passaram do dia sem marcar como paga
  const cur = ymOf(today), since = state.since || '0000';
  for (const e of state.expenses) {
    if (!e.recurring || e.method === 'cartao' || ymOf(e.date) > cur || (e.endYm && e.endYm < cur)) continue;
    if (state.paid?.[`fixa:${e.id}:${cur}`]) continue;
    const due = dateIn(cur, +e.date.slice(8));
    if (due < since) continue;
    const left = daysBetween(today, due);
    const name = e.desc || 'Conta fixa';
    if (left < 0) out.push({ level: 'bad', text: `${name} (${money(e.amount)}) venceu dia ${+e.date.slice(8)}. Já pagou?`, action: { fixed: e.id } });
    else if (left <= 2) out.push({ level: 'warn', text: `${name} (${money(e.amount)}) vence ${left === 0 ? 'hoje' : left === 1 ? 'amanhã' : 'em 2 dias'}.`, action: { fixed: e.id } });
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
  if (income > 0) {
    const plans = installmentPlans(state, today).filter((p) => !p.finished);
    const inst = plans.reduce((s, p) => s + p.perMonth, 0) / income;
    if (inst > 0.4) penal(15, `Parcelas comem ${pct(inst)} da renda`, 'muita coisa parcelada ao mesmo tempo');
    else if (inst > 0.25) penal(8, `Parcelas comem ${pct(inst)} da renda`, 'evite novos parcelamentos');
    else if (plans.length) factors.push({ good: true, text: `Parcelas usam ${pct(inst)} da renda`, detail: 'dentro do saudável', points: 0 });
    const fixed = state.expenses.filter((e) => e.recurring && ymOf(e.date) <= cur && (!e.endYm || e.endYm >= cur)).reduce((s, e) => s + e.amount, 0) / income;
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
  return { score, level, next, toNext: next ? next.min - score : 0, factors, history, rate };
}
