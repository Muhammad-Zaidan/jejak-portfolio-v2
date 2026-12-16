// A debt's installment being paid: shared by the debts page and the bank email sync.
import type { Db } from './owner'
import { nextDue, sureMatches } from './plan'

const must = (error: { message: string } | null) => {
  if (error) throw new Error(error.message)
}

/** The id of a money category by name, made if it is not there yet. */
export async function categoryNamed(db: Db, name: string, kind: 'income' | 'expense') {
  const { data: cat } = await db.from('categories').select('id').eq('kind', kind).eq('name', name).maybeSingle()
  if (cat) return cat.id as string
  const made = await db.from('categories').insert({ name, kind }).select('id').single()
  must(made.error)
  return made.data!.id as string
}
export const installmentCategory = (db: Db) => categoryNamed(db, 'Cicilan & paylater', 'expense')

/** One installment off: one fewer left, the next due a month on. */
export async function advanceDebt(db: Db, id: string, d: { day: number; left: number; next: string }) {
  must((await db.from('debts').update({ left: Math.max(0, d.left - 1), next: nextDue(d.next, d.day) }).eq('id', id)).error)
}

/** A transaction already on record turns out to be a debt's payment: file it as one and move the bill on. */
export async function linkPayment(db: Db, tx: string, debt: string) {
  const { data: d, error } = await db.from('debts').select('name, day, left, next').eq('id', debt).single()
  must(error)
  const category_id = await installmentCategory(db)
  // only a transaction not yet tied to a bill, so two answers at once cannot pay it twice
  const { data: done, error: failed } = await db.from('transactions').update({ debt_id: debt, category_id, note: `Bayar ${d!.name}`, reviewed: true }).eq('id', tx).is('debt_id', null).select('id')
  must(failed)
  if (!done!.length) return null
  await advanceDebt(db, debt, d!)
  return d!.name as string
}

/** After new bank emails: the payments that can only be one bill are settled, and their names returned. */
export async function settleBills(db: Db, fresh: string[]) {
  if (!fresh.length) return []
  const [debts, txs] = await Promise.all([
    db.from('debts').select('id, monthly, day, left, next').gt('left', 0),
    db.from('transactions').select('id, amount, date, categories!inner(kind)').eq('categories.kind', 'expense').in('id', fresh).is('debt_id', null).eq('not_debt', false),
  ])
  must(debts.error ?? txs.error)
  const names: string[] = []
  for (const { debt, tx } of sureMatches(debts.data!, txs.data!)) {
    const name = await linkPayment(db, tx.id, debt.id)
    if (name) names.push(name)
  }
  return names
}
