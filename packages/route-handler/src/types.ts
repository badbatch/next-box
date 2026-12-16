import { type NextRequest } from 'next/server.js';
import { type Promisable } from 'type-fest';
import { type ValidationError } from '#errors/ValidationError.ts';

// Need to keep as permissive as possible.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyMiddleware = Middleware<any, any, any>;

// Not required
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export type AddedContext<T> = T extends Middleware<infer _P, infer _C, infer A> ? A : object;

// The other inferred parameters are intentionally unused when extracting prerequisites.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export type RequiredContext<T> = T extends Middleware<infer _P, infer R, infer _A> ? R : object;

export type AccumulateContext<
  TContext extends object,
  TMiddleware extends readonly unknown[],
> = TMiddleware extends readonly [infer TFirst, ...infer TRest]
  ? AccumulateContext<TContext & AddedContext<TFirst>, TRest>
  : TContext;

export type MiddlewareChainIsValid<
  TContext extends object,
  TMiddleware extends readonly unknown[],
> = TMiddleware extends readonly [infer TFirst, ...infer TRest]
  ? TContext extends RequiredContext<TFirst>
    ? MiddlewareChainIsValid<TContext & AddedContext<TFirst>, TRest>
    : false
  : true;

export type MiddlewareChainConstraint<TContext extends object, TMiddleware extends readonly unknown[]> =
  MiddlewareChainIsValid<TContext, TMiddleware> extends true ? unknown : never;

export type DefinedHandler<TContext extends object, TParams> = (
  request: NextRequest,
  routeContext: RouteContext<TParams>,
  handlerContext: TContext,
) => Promise<Response>;

export type Handler<TContext extends object, TParams> = (
  request: NextRequest,
  routeContext: RouteContext<TParams>,
  context: TContext,
) => Promisable<Response>;

export type ValidationContext<TValidation extends Validation> = Validation extends TValidation
  ? { validated?: ValidatedRequest<TValidation> }
  : { validated: ValidatedRequest<TValidation> };

export type ValidatedHandler<TContext extends object, TParams, TValidation extends Validation> = Handler<
  TContext & ValidationContext<TValidation>,
  TParams
>;

export type HandlerValidationOptions<TValidation extends Validation> = {
  onValidationError?: (errors: RequestValidationError[]) => Promisable<Response>;
  preserveRequestBody?: boolean;
  validation?: TValidation;
  validationOrder?: 'beforeMiddleware' | 'afterMiddleware';
};

export type FactoryRouteOptions<
  TContext extends object,
  TMiddleware extends readonly AnyMiddleware[],
  TParams,
  TRouteMiddleware extends readonly AnyMiddleware[],
  TValidation extends Validation,
> = HandlerValidationOptions<TValidation> & {
  handler: ValidatedHandler<AccumulateContext<TContext, [...TMiddleware, ...TRouteMiddleware]>, TParams, TValidation>;
  middleware?: TRouteMiddleware & MiddlewareChainConstraint<AccumulateContext<TContext, TMiddleware>, TRouteMiddleware>;
};

export type HandlerFactory<TContext extends object, TMiddleware extends readonly AnyMiddleware[]> = <
  TParams = Record<string, string>,
  const TRouteMiddleware extends readonly AnyMiddleware[] = [],
  const TValidation extends Validation = Validation,
>(
  options: FactoryRouteOptions<TContext, TMiddleware, TParams, TRouteMiddleware, TValidation>,
) => DefinedHandler<TContext, TParams>;

export type Middleware<TParams, TRequiresContext extends object, TAddedContext extends object> = (
  request: NextRequest,
  routeContext: RouteContext<TParams>,
  context: TRequiresContext,
  next: Next<TAddedContext>,
) => Promisable<Response>;

export type NextOptions<TContext extends object> = {
  context: TContext;
};

export type Next<TAddedContext extends object = object> = (options?: { context?: TAddedContext }) => Promise<Response>;

export type RouteContext<TParams = Record<string, string>> = {
  params?: Promise<TParams>;
};

export interface Schema {
  parse(input: unknown): unknown;
}

export type ValidationType = 'body' | 'searchParams' | 'headers' | 'params';

export type RequestValidationError = ValidationError & { readonly source: ValidationType };

export type Validation = Partial<Record<ValidationType, Schema | undefined>>;

type ValidationOutput<T> = T extends Schema ? Awaited<ReturnType<T['parse']>> : undefined;

export type ValidatedRequest<TValidation extends Validation> = {
  [Key in keyof TValidation]: ValidationOutput<TValidation[Key]>;
};
