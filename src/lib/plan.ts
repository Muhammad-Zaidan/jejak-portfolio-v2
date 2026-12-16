import type { Account, Category, Tx } from './money'

export type Income = { amount: number | string; day: number; starts: string; ends: string | null }
export type Goal = { id: string; name: string; price: number | string; deadline: string | null }
/** An online installment or paylater bill: `left` payments of `monthly` remain, due on `day`, the next one on or after `next`. */
export type Debt = { monthly: number | string; day: number; left: number; next: string }

const MONTH = 30.44 // average days per month, for spreading monthly figures over days
const date = (s: string) => new Date(`${s}T00:00:00Z`)
const iso = (d: Date) => d.toISOString().slice(0, 10)
export const daysBetween = (a: string, b: string) => Math.round((+date(b) - +date(a)) / 864e5)
const endOfMonth = (s: string, ahead = 0) => iso(new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) + ahead, 0)))

/** Everything recurring income pays on days after `from`, up to and including `to`. A pay day past the month's end falls on its last day. */
export function incomeBetween(incomes: Income[], from: string, to: string) {
  let sum = 0
  for (const inc of incomes)
    for (let k = 0; ; k++) {
      const last = endOfMonth(from, k)
      const pay = `${last.slice(0, 8)}${String(Math.min(inc.day, +last.slice(8))).padStart(2, '0')}`
      if (pay > to) break
      if (pay > from && pay >= inc.starts && (!inc.ends || pay <= inc.ends)) sum += Number(inc.amount)
    }
  return sum
}

/**
 * Spending that may be a bill payment: same amount as an open debt's installment, dated from 40 days before its due
 * date to a week after, not yet linked to a debt and not already answered "no". Each transaction pairs with one debt.
 */
export function debtMatches<D extends Debt & { id: string }, T extends { id: string; amount: number | string; date: string }>(debts: D[], txs: T[]) {
  const out: { debt: D; tx: T }[] = []
  for (const tx of txs) {
    const debt = debts.find((d) => d.left > 0 && Number(d.monthly) === Number(tx.amount) && tx.date >= iso(new Date(+date(d.next) - 40 * 864e5)) && tx.date <= iso(new Date(+date(d.next) + 7 * 864e5)))
    if (debt) out.push({ debt, tx })
  }
  return out
}

/**
 * The matches that need no question: an odd amount (never a round thousand, which could be anything) paid from ten days
 * before the due date to a week after, where one open debt and one transaction fit each other and nothing else does.
 */
export function sureMatches<D extends Debt & { id: string }, T extends { id: string; amount: number | string; date: string }>(debts: D[], txs: T[]) {
  const fits = (d: D, t: T) => d.left > 0 && Number(d.monthly) === Number(t.amount) && daysBetween(t.date, d.next) <= 10 && daysBetween(d.next, t.date) <= 7
  return txs.flatMap((tx) => {
    const [debt, other] = debts.filter((d) => fits(d, tx))
    return debt && !other && Number(tx.amount) % 1000 !== 0 && txs.filter((t) => fits(debt, t)).length === 1 ? [{ debt, tx }] : []
  })
}

/** The due date one month after `due`, on `day` or the month's last day if shorter. */
export function nextDue(due: string, day: number) {
  const last = endOfMonth(due, 1)
  return `${last.slice(0, 8)}${String(Math.min(day, +last.slice(8))).padStart(2, '0')}`
}

/** Installments falling due on days after `from`, up to and including `to`. Today's due is counted (not yet paid). */
export function dueBetween(debts: Debt[], from: string, to: string) {
  return debtDues(debts).filter((x) => x.date >= from && x.date <= to).reduce((a, x) => a + x.amount, 0)
}

/** Every installment still to pay, by its due date: `left` of them, one a month from `next` on the debt's due day. */
export function debtDues<D extends Debt>(debts: D[]) {
  const out: { date: string; amount: number; debt: D }[] = []
  for (const d of debts)
    for (let k = 0, n = 0; n < d.left; k++) {
      const last = endOfMonth(d.next, k)
      const due = `${last.slice(0, 8)}${String(Math.min(d.day, +last.slice(8))).padStart(2, '0')}`
      if (due < d.next) continue
      n++
      out.push({ date: due, amount: Number(d.monthly), debt: d })
    }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** Average spending per month over the last three full months, counting only months that have any spending. */
export function averageSpend(expenses: { amount: number | string; date: string }[], today: string) {
  const months = [1, 2, 3].map((k) => endOfMonth(today, -k).slice(0, 7))
  const per = new Map(months.map((m) => [m, 0]))
  for (const e of expenses) {
    const m = e.date.slice(0, 7)
    if (per.has(m)) per.set(m, per.get(m)! + Number(e.amount))
  }
  const used = [...per.values()].filter((v) => v > 0)
  return used.length ? used.reduce((a, b) => a + b, 0) / used.length : 0
}

export type GoalPlan = Goal & {
  price: number
  fromSavings: number // covered by money already in hand
  monthly: number // to set aside each month from now on
  buy: string | null // earliest date it is affordable at the current pace; null if not within three years
  onTrack: boolean
}

/**
 * The money plan. Funds goals (the emergency fund is one of them, with its own deadline) in order of deadline from
 * savings plus what income leaves after usual spending and the installments due, and says how much may be spent per day until `until` so every goal still lands.
 */
export function plan({ today, balance, spend, incomes, goals, until, debts = [], horizon = null }: {
  today: string
  balance: number
  spend: number
  incomes: Income[]
  goals: Goal[]
  until: string
  debts?: Debt[]
  /** The plan's end: goals without a deadline aim for it, and goals due after it are left out of the plan. */
  horizon?: string | null
}) {
  const free = balance
  const cashAt = (d: string) => free + incomeBetween(incomes, today, d) - dueBetween(debts, today, d) - (spend * daysBetween(today, d)) / MONTH
  const inRange = horizon ? goals.filter((g) => !g.deadline || g.deadline <= horizon).map((g) => ({ ...g, deadline: g.deadline ?? horizon })) : goals
  const outside = goals.filter((g) => !inRange.some((x) => x.id === g.id))
  const ordered = [...inRange].sort((a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999'))
  const reach = horizon ? Math.max(0, Math.round(daysBetween(today, horizon) / MONTH)) + 1 : 36 // months to look ahead

  let savings = Math.max(0, free)
  let needed = 0
  const planned: GoalPlan[] = ordered.map((g) => {
    const price = Number(g.price)
    needed += price
    const fromSavings = Math.min(savings, price)
    savings -= fromSavings
    let buy: string | null = cashAt(today) >= needed ? today : null
    for (let k = 0; !buy && k < reach; k++) if (cashAt(endOfMonth(today, k)) >= needed) buy = endOfMonth(today, k)
    const by = g.deadline ?? buy
    const months = by ? Math.max(1, daysBetween(today, by) / MONTH) : 36
    return { ...g, price, fromSavings, monthly: (price - fromSavings) / months, buy, onTrack: !!buy && (!g.deadline || buy <= g.deadline) }
  })

  const days = Math.max(1, daysBetween(today, until) + 1) // today counts
  const setAside = planned.reduce((a, g) => a + g.monthly, 0)
  const left = Math.max(0, free) - planned.reduce((a, g) => a + g.fromSavings, 0) + incomeBetween(incomes, today, until) - dueBetween(debts, today, until) - (setAside * days) / MONTH
  const spendable = Math.max(0, left) // never a negative allowance
  return {
    free, setAside, due: dueBetween(debts, today, until), horizon, outside, debtsInRange: horizon ? dueBetween(debts, today, horizon) : 0, goals: planned, until, days, spendable, perDay: spendable / days,
    /** Extra money needed to spend `perDay` every day until `until` and still pay installments and keep the goals. */
    need: (perDay: number) => Math.max(0, perDay * days - left),
  }
}

/** The plan's end as set, else the day the last planned income ends; null when neither is known. */
export const planHorizon = (set: string | null | undefined, incomes: Income[]) =>
  set || (incomes.every((i) => i.ends) ? incomes.map((i) => i.ends!).sort().at(-1) ?? null : null)

/** The day before the next pay day of any running income, or null when none is coming. */
export function beforeNextPay(incomes: Income[], today: string) {
  let next: string | null = null
  for (const inc of incomes)
    for (let k = 0; k < 13; k++) {
      const last = endOfMonth(today, k)
      const pay = `${last.slice(0, 8)}${String(Math.min(inc.day, +last.slice(8))).padStart(2, '0')}`
      if (inc.ends && pay > inc.ends) break
      if (pay > today && pay >= inc.starts) {
        if (!next || pay < next) next = pay
        break
      }
    }
  return next && iso(new Date(+date(next) - 864e5))
}

export type Span = { from: string; to: string; plain: number; goals: number }

/**
 * Spending per day over three spans: until the next pay day, the pay period after it, and the whole plan to `horizon`
 * (an average: pay that has not arrived yet is counted). Bills due are always taken out; `goals` also takes out the goals.
 */
export function allowances(p: ReturnType<typeof plan>, incomes: Income[], debts: Debt[], today: string) {
  const per = (money: number, from: string, to: string) => Math.max(0, money) / (daysBetween(from, to) + 1)
  const now: Span = { from: today, to: p.until, plain: per(p.free - p.due, today, p.until), goals: p.perDay }

  let next: Span | null = null
  const before = beforeNextPay(incomes, today)
  if (before) {
    const from = iso(new Date(+date(before) + 864e5))
    const to = beforeNextPay(incomes, from) ?? iso(new Date(+date(from) + 29 * 864e5)) // last pay: make it last 30 days
    const short = Math.min(0, p.free - dueBetween(debts, today, before)) // bills the balance could not cover come out of the pay
    const money = short + incomeBetween(incomes, before, to) - dueBetween(debts, from, to)
    next = { from, to, plain: per(money, from, to), goals: per(money - (p.setAside * (daysBetween(from, to) + 1)) / MONTH, from, to) }
  }

  let all: Span | null = null
  if (p.horizon && p.horizon >= today) {
    const money = p.free + incomeBetween(incomes, today, p.horizon) - p.debtsInRange
    all = { from: today, to: p.horizon, plain: per(money, today, p.horizon), goals: per(money - p.goals.reduce((a, g) => a + g.price, 0), today, p.horizon) }
  }
  return { now, next, all }
}

/**
 * Where the goals land when spending `perDay`: how much the plan's end falls short, and the day each goal can be bought
 * (earliest deadline first, then cheapest) with every later bill and day of spending still covered. Null: not in the plan.
 */
export function goalOutlook(p: ReturnType<typeof plan>, incomes: Income[], debts: Debt[], today: string, perDay: number) {
  const end = p.horizon && p.horizon >= today ? p.horizon : endOfMonth(today, 12)
  const days = Array.from({ length: daysBetween(today, end) + 1 }, (_, k) => iso(new Date(+date(today) + k * 864e5)))
  const cash = days.map((d, k) => p.free + incomeBetween(incomes, today, d) - dueBetween(debts, today, d) - perDay * (k + 1))
  // what can leave on a day is the least cash seen from that day on
  const spare = [...cash]
  for (let k = spare.length - 2; k >= 0; k--) spare[k] = Math.min(spare[k], spare[k + 1])
  let needed = 0
  const goals = [...p.goals]
    .sort((a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || a.price - b.price)
    .map((g) => {
      needed += g.price
      return { id: g.id, name: g.name, price: g.price, deadline: g.deadline, date: days[spare.findIndex((v) => v >= needed)] ?? null }
    })
  return { end, goals, short: Math.max(0, needed - cash.at(-1)!) }
}

/**
 * The plan from raw finance rows. The allowance is worked out from the balance as it stood this morning (today's
 * spending added back), so `leftToday` is what may still be spent today.
 */
export function planFrom({ tx, categories, accounts, incomes, goals, today, until, debts = [], horizon = null }: {
  horizon?: string | null
  debts?: Debt[]
  tx: Tx[]
  categories: (Category & { name?: string })[]
  accounts: Account[]
  incomes: Income[]
  goals: Goal[]
  today: string
  until: string
}) {
  const isExpense = new Set(categories.filter((c) => c.kind === 'expense').map((c) => c.id))
  const expenses = tx.filter((t) => isExpense.has(t.category_id))
  const total = accounts.reduce((a, x) => a + Number(x.opening_balance), 0) + tx.reduce((a, t) => a + (isExpense.has(t.category_id) ? -1 : 1) * Number(t.amount), 0)
  const spentToday = expenses.filter((t) => t.date === today).reduce((a, t) => a + Number(t.amount), 0)
  // with debts recorded, installments are counted by their due dates, so past payments leave the usual spending
  const installment = new Set(debts.length ? categories.filter((c) => /cicilan|paylater/i.test(c.name ?? '')).map((c) => c.id) : [])
  const spend = averageSpend(expenses.filter((t) => !installment.has(t.category_id)), today)
  const p = plan({ today, balance: total + spentToday, spend, incomes, goals, until, debts, horizon })
  return { ...p, spend, spentToday, leftToday: p.perDay - spentToday }
}
