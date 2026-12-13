// Paging through the database API, which returns at most 1000 rows per request.
type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>
/**
 * Every row of a query. The API hands out at most 1000 rows per request, so a plain select silently stops there;
 * this asks again page by page. `make` builds the query fresh each time and must order it by something unique.
 */
export async function allRows<T>(make: () => { range: (from: number, to: number) => Page<T> }) {
  const data: T[] = []
  for (let from = 0; ; from += 1000) {
    const page = await make().range(from, from + 999)
    if (page.error) return { data: null, error: page.error }
    data.push(...(page.data ?? []))
    if ((page.data ?? []).length < 1000) return { data, error: null }
  }
}
