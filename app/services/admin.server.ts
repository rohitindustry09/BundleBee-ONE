/** The part of the Admin API client the app uses. */
export interface AdminGraphql {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
}

interface UserError {
  field?: string[] | null;
  message: string;
}

interface Payload {
  data?: Record<string, unknown>;
  errors?: { message: string; extensions?: { code?: string } }[];
}

/** How many times a rate-limited request is tried again, and how long to wait before the first retry. */
export const MAX_RETRIES = 3;
export const RETRY_BASE_MS = 500;

const isThrottled = (payload: Payload): boolean =>
  Boolean(payload.errors?.some((error) => error.extensions?.code === "THROTTLED" || /throttled/i.test(error.message)));

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs a query or mutation and returns its `data`. A request Shopify rate-limits is tried again
 * after a short, growing wait. Any other GraphQL error, or a `userErrors` entry on the named
 * mutation field, is thrown as a plain Error so the page can show its message.
 */
export async function gql<T>(
  admin: AdminGraphql,
  query: string,
  variables?: Record<string, unknown>,
  mutationField?: string,
): Promise<T> {
  let payload: Payload = {};
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const response = await admin.graphql(query, { variables });
    payload = (await response.json()) as Payload;
    if (!isThrottled(payload) || attempt === MAX_RETRIES) break;
    await wait(RETRY_BASE_MS * 2 ** attempt);
  }

  if (payload.errors?.length) {
    throw new Error(payload.errors.map((error) => error.message).join("; "));
  }
  const data = payload.data ?? {};
  if (mutationField) {
    const result = data[mutationField] as { userErrors?: UserError[] } | null;
    const problems = result?.userErrors ?? [];
    if (problems.length > 0) {
      throw new Error(problems.map((problem) => problem.message).join("; "));
    }
  }
  return data as T;
}
