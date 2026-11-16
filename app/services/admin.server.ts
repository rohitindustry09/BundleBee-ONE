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
  errors?: { message: string }[];
}

/**
 * Runs a query or mutation and returns its `data`. A GraphQL error, or a `userErrors` entry on
 * the named mutation field, is thrown as a plain Error so the page can show its message.
 */
export async function gql<T>(
  admin: AdminGraphql,
  query: string,
  variables?: Record<string, unknown>,
  mutationField?: string,
): Promise<T> {
  const response = await admin.graphql(query, { variables });
  const payload = (await response.json()) as Payload;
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
