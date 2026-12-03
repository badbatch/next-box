import { StatusCodes } from 'http-status-codes';
import { type NextRequest, NextResponse } from 'next/server.js';
import { type ValidationError } from '#errors/ValidationError.ts';
import {
  type AccumulateContext,
  type HandlerValidationOptions,
  type Middleware,
  type MiddlewareChainConstraint,
  type RouteContext,
  type ValidatedHandler,
  type Validation,
  type ValidationContext,
} from '#types.ts';
import { type RequestValidatorResult, createRequestValidator } from '#validation/createRequestValidator.ts';

export type DefineHandlerOptions<
  TContext extends object,
  TParams,
  // Want to constrain the middleware’s general function shape, not its specific context types.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  TMiddleware extends readonly Middleware<TParams, any, any>[],
  TValidation extends Validation = Validation,
> = HandlerValidationOptions<TValidation> & {
  context?: TContext;
  handler: ValidatedHandler<AccumulateContext<TContext, TMiddleware>, TParams, TValidation>;
  middleware?: TMiddleware & MiddlewareChainConstraint<TContext, TMiddleware>;
};

export const defineHandler = <
  TContext extends object = object,
  TParams = Record<string, string>,
  // Want to constrain the middleware’s general function shape, not its specific context types.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const TMiddleware extends readonly Middleware<TParams, any, any>[] = [],
  const TValidation extends Validation = Validation,
>({
  context,
  handler,
  // TypeScript workaround to handle the default value of middleware.
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
  middleware = [] as unknown as TMiddleware & MiddlewareChainConstraint<TContext, TMiddleware>,
  onValidationError,
  preserveRequestBody,
  validation,
  validationOrder = 'beforeMiddleware',
}: DefineHandlerOptions<TContext, TParams, TMiddleware, TValidation>) => {
  const validateRequest = validation && createRequestValidator(validation, preserveRequestBody);

  const validationErrorResponse = async (errors: ValidationError[]): Promise<Response> =>
    onValidationError ? onValidationError(errors) : NextResponse.json(errors, { status: StatusCodes.BAD_REQUEST });

  return async (
    request: NextRequest,
    routeContext: RouteContext<TParams>,
    handlerContext: TContext,
  ): Promise<Response> => {
    let validationResult: Promise<RequestValidatorResult> | undefined;

    if (validateRequest && validationOrder === 'beforeMiddleware') {
      validationResult = validateRequest(request, routeContext);
      const result = await validationResult;

      if (!result.success) {
        return validationErrorResponse(result.errors);
      }
    }

    const dispatch = async (index: number, accumContext: object): Promise<Response> => {
      if (index >= middleware.length) {
        validationResult ??= validateRequest?.(request, routeContext);
        const result = await validationResult;

        if (result && !result.success) {
          return validationErrorResponse(result.errors);
        }

        const validatedContext = result ? { ...accumContext, validated: result.values } : accumContext;

        return handler(
          request,
          routeContext,
          // Middleware and schemas supply the accumulated context and validated fields.
          // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
          validatedContext as AccumulateContext<TContext, TMiddleware> & ValidationContext<TValidation>,
        );
      }

      const current = middleware[index];

      if (!current) {
        throw new Error(
          `No handler found for middleware at index ${String(index)}, please check middleware configuration.`,
        );
      }

      return current(request, routeContext, accumContext, async nextOptions => {
        // Due to permissive middleware typing above.
        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
        return dispatch(index + 1, {
          ...accumContext,
          ...nextOptions?.context,
        });
      });
    };

    return dispatch(0, { ...context, ...handlerContext });
  };
};
