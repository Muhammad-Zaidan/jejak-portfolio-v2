import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allowances, averageSpend, beforeNextPay, debtDues, debtMatches, dueBetween, goalOutlook, nextDue, incomeBetween, plan, planFrom, sureMatches } from '../src/lib/plan.ts'

const stipend = { amount: 3500000, day: 25, starts: '2026-01-01', ends: '2027-02-25' }

test('income counts pay days after the start, through the end date, and stops when it ends', () => {
  assert.equal(incomeBetween([stipend], '2026-11-27', '2026-12-31'), 3500000) // 25 Nov already passed
  assert.equal(incomeBetween([stipend], '2026-11-24', '2027-06-30'), 3500000 * 4) // Nov, Dec, Jan, Feb; none after Feb
  assert.equal(incomeBetween([{ ...stipend, day: 31, ends: null }], '2027-02-01', '2027-02-28'), 3500000) // falls on 28 Feb
})

test('average spending skips months with no records', () => {
  const ex = [{ amount: 2000000, date: '2026-10-03' }, { amount: 1000000, date: '2026-10-20' }, { amount: 2000000, date: '2026-09-10' }]
  assert.equal(averageSpend(ex, '2026-11-27'), 2500000) // Oct 3jt, Sep 2jt, Aug none
})

test('a goal lands when savings plus surplus cover it, and the daily allowance keeps it on track', () => {
  const p = plan({
    today: '2026-11-27',
    balance: 3000000,
    spend: 2000000,
    incomes: [stipend],
    goals: [{ id: 'p', name: '3D printer', price: 5000000, deadline: null }],
    until: '2026-12-31',
  })
  assert.equal(p.free, 3000000)
  const g = p.goals[0]
  assert.equal(g.fromSavings, 3000000)
  assert.ok(g.buy && g.buy > '2026-11-27' && g.buy <= '2027-02-28', g.buy)
  assert.ok(g.onTrack)
  assert.ok(g.monthly > 0)
  // spending exactly the allowance every day leaves what the goal needs
  assert.ok(p.perDay > 0 && p.perDay < 3500000 / 30)
})

test('a deadline the money cannot meet is flagged', () => {
  const p = plan({
    today: '2026-11-27', balance: 1000000, spend: 3000000, incomes: [stipend],
    goals: [{ id: 'x', name: 'Laptop', price: 20000000, deadline: '2027-01-31' }], until: '2026-12-31',
  })
  assert.equal(p.goals[0].onTrack, false)
  assert.equal(p.perDay, 0)
})

test('spending today comes out of today, not out of every remaining day', () => {
  const base = {
    categories: [{ id: 'makan', kind: 'expense' }], accounts: [{ id: 'a', opening_balance: 3100000 }],
    incomes: [], goals: [], today: '2026-11-27', until: '2026-11-30',
  }
  const before = planFrom({ ...base, tx: [] })
  const after = planFrom({ ...base, tx: [{ amount: 60000, date: '2026-11-27', account_id: 'a', category_id: 'makan' }] })
  assert.equal(after.perDay, before.perDay) // the daily figure holds
  assert.equal(after.leftToday, before.perDay - 60000)
})

test('the money needed to keep a daily budget until the day before the next pay day', () => {
  assert.equal(beforeNextPay([stipend], '2026-11-27'), '2026-12-24')
  assert.equal(beforeNextPay([stipend], '2026-11-24'), '2026-11-24') // pays tomorrow
  assert.equal(beforeNextPay([stipend], '2027-02-26'), null) // ended
  const p = plan({ today: '2026-11-27', balance: 100000, spend: 0, incomes: [stipend], goals: [], until: '2026-12-24' })
  assert.equal(p.days, 28)
  assert.equal(p.need(25000), 28 * 25000 - 100000)
  assert.equal(p.need(1000), 0) // already covered
})

test('installments due before the date come out of the allowance, and stop when paid off', () => {
  const kredivo = { monthly: 500000, day: 5, left: 2, next: '2026-12-05' }
  assert.equal(dueBetween([kredivo], '2026-11-30', '2026-12-24'), 500000)
  assert.equal(dueBetween([kredivo], '2026-11-30', '2027-06-30'), 1000000) // only two left
  assert.equal(dueBetween([{ ...kredivo, next: '2027-01-05' }], '2026-11-30', '2026-12-31'), 0) // December already paid
  const base = { today: '2026-11-30', balance: 1000000, spend: 0, incomes: [], goals: [], until: '2026-12-24' }
  assert.equal(plan({ ...base, debts: [kredivo] }).spendable, plan(base).spendable - 500000)
})

test('paying an installment moves its due date a month on, keeping the due day', () => {
  assert.equal(nextDue('2026-12-05', 5), '2027-01-05')
  assert.equal(nextDue('2027-01-31', 31), '2027-02-28')
  assert.equal(nextDue('2027-02-28', 31), '2027-03-31')
})

test('a transaction of the same amount near a due date is offered as that bill', () => {
  const debts = [{ id: 'k', monthly: 399110, day: 25, left: 8, next: '2027-01-25' }, { id: 'done', monthly: 50000, day: 1, left: 0, next: '2027-01-01' }]
  const m = debtMatches(debts, [
    { id: 'a', amount: '399110.00', date: '2027-01-20' }, // matches
    { id: 'b', amount: 399110, date: '2026-11-01' }, // too early
    { id: 'c', amount: 12000, date: '2027-01-20' }, // other amount
    { id: 'd', amount: 50000, date: '2026-12-30' }, // that debt is paid off
  ])
  assert.deepEqual(m.map((x) => `${x.tx.id}:${x.debt.id}`), ['a:k'])
})

test('debts fall due month by month as their tenor and due day say', () => {
  const dues = debtDues([
    { monthly: 399110, day: 25, left: 3, next: '2027-01-25' },
    { monthly: 671249, day: 1, left: 1, next: '2027-01-01' },
  ])
  assert.deepEqual(dues.map((x) => `${x.date} ${x.amount}`), ['2027-01-01 671249', '2027-01-25 399110', '2027-02-25 399110', '2027-03-25 399110'])
})

test('the plan runs to its end date: open goals aim for it, later goals stay out', () => {
  const p = plan({
    today: '2026-12-03', balance: 0, spend: 0, incomes: [stipend], until: '2026-12-24', horizon: '2027-02-25',
    goals: [{ id: 'a', name: 'Dana darurat', price: 3000000, deadline: null }, { id: 'b', name: 'Laptop', price: 9000000, deadline: '2027-06-30' }],
    debts: [{ monthly: 500000, day: 1, left: 12, next: '2027-01-01' }],
  })
  assert.deepEqual(p.goals.map((g) => [g.id, g.deadline]), [['a', '2027-02-25']])
  assert.deepEqual(p.outside.map((g) => g.id), ['b'])
  assert.equal(p.debtsInRange, 1000000) // Jan and Feb only, not the ten after
})

test('allowances until pay day, after it, and over the whole plan, with and without goals', () => {
  const today = '2026-12-09', until = '2026-12-24', horizon = '2027-02-25'
  const debts = [{ monthly: 1000000, day: 1, left: 1, next: '2027-01-01' }]
  const at = (goals, balance = 160000) => allowances(plan({ today, balance, spend: 0, incomes: [stipend], goals, until, debts, horizon }), [stipend], debts, today)
  const a = at([])
  assert.equal(a.now.plain, 10000) // 160rb over 16 days; the January bill waits for the pay
  assert.deepEqual([a.next.from, a.next.to], ['2026-12-25', '2027-01-24'])
  assert.equal(a.next.plain, 2500000 / 31)
  assert.equal(a.all.plain, (160000 + 3 * 3500000 - 1000000) / 79)
  assert.equal(a.next.goals, a.next.plain) // no goals: both agree
  const g = at([{ id: 'p', name: 'Printer', price: 99000000, deadline: null }])
  assert.deepEqual([g.now.goals, g.next.goals, g.all.goals], [0, 0, 0]) // never negative
  assert.equal(g.next.plain, a.next.plain)
})

test('goals land on the first day they can be bought without stranding later bills, and the shortfall is told', () => {
  const today = '2026-12-09', horizon = '2027-02-25'
  const debts = [{ monthly: 1000000, day: 1, left: 1, next: '2027-01-01' }]
  const goals = [{ id: 'p', name: 'Printer', price: 8000000, deadline: horizon }, { id: 'm', name: 'Motor', price: 2600000, deadline: horizon }]
  const p = plan({ today, balance: 0, spend: 0, incomes: [stipend], goals, until: '2026-12-24', debts, horizon })
  const o = goalOutlook(p, [stipend], debts, today, 0)
  // 3,5jt on 25 Dec could pay for Motor, but the 1 Jan bill needs 1jt of it: wait for January's pay
  assert.deepEqual(o.goals.map((g) => [g.id, g.date]), [['m', '2027-01-25'], ['p', null]])
  assert.equal(o.short, 10600000 - (3 * 3500000 - 1000000))
  const slower = goalOutlook(p, [stipend], debts, today, 10000)
  assert.equal(slower.short, o.short + 79 * 10000)
})

test('a bill is settled without asking only when nothing else fits', () => {
  const d = (id, monthly, next, left = 6) => ({ id, monthly, day: +next.slice(8), left, next })
  const t = (id, amount, date) => ({ id, amount, date })
  const ids = (debts, txs) => sureMatches(debts, txs).map((m) => `${m.debt.id}:${m.tx.id}`)
  const kredivo = d('kredivo', '605970.00', '2027-01-12')
  assert.deepEqual(ids([kredivo], [t('a', '605970.00', '2027-01-10')]), ['kredivo:a'])
  assert.deepEqual(ids([kredivo], [t('a', 605970, '2027-01-19')]), ['kredivo:a']) // a week late
  assert.deepEqual(ids([kredivo], [t('a', 605970, '2026-12-25')]), []) // too early: last month's
  assert.deepEqual(ids([kredivo], [t('a', 605970, '2027-01-10'), t('b', 605970, '2027-01-11')]), []) // which one?
  assert.deepEqual(ids([d('x', 54590, '2027-01-01'), d('y', 54590, '2027-01-07')], [t('a', 54590, '2027-01-02')]), []) // which bill?
  assert.deepEqual(ids([d('x', 50000, '2027-01-01')], [t('a', 50000, '2027-01-01')]), []) // a round amount could be anything
  assert.deepEqual(ids([d('x', 54590, '2027-01-01', 0)], [t('a', 54590, '2027-01-01')]), [])
})
