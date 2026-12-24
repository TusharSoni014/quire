import "server-only";

import { z } from "zod";

import { getCurrentUser, type CurrentUser } from "@/lib/session";

/** An error whose message is safe and useful to show to the person. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

function toResponse(error: unknown) {
  if (error instanceof ApiError) {
    return Response.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: error.status },
    );
  }
  if (error instanceof z.ZodError) {
    return Response.json(
      {
        error: {
          code: "INVALID_INPUT",
          message: error.issues[0]?.message ?? "Check what you entered and try again.",
        },
      },
      { status: 400 },
    );
  }
  console.error(error);
  return Response.json(
    { error: { code: "SERVER_ERROR", message: "Something broke on our side. Try again in a moment." } },
    { status: 500 },
  );
}

/** Wraps a route that anyone may call. */
export function publicRoute(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    try {
      return await handler(request);
    } catch (error) {
      return toResponse(error);
    }
  };
}

/** Wraps a route that needs a signed-in person. */
export function userRoute<Params = Record<string, never>>(
  handler: (args: { request: Request; user: CurrentUser; params: Params }) => Promise<Response>,
) {
  return async (request: Request, context: { params: Promise<Params> }) => {
    try {
      const user = await getCurrentUser();
      if (!user) throw new ApiError(401, "SIGNED_OUT", "Sign in to continue.");
      return await handler({ request, user, params: await context.params });
    } catch (error) {
      return toResponse(error);
    }
  };
}

export async function readJson<Schema extends z.ZodType>(request: Request, schema: Schema) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "The request was not valid JSON.");
  }
  return schema.parse(body) as z.infer<Schema>;
}
