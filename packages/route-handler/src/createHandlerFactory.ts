import { defineHandler } from '#defineHandler.ts';
import {
  type AnyMiddleware,
  type FactoryRouteOptions,
  type HandlerFactory,
  type MiddlewareChainConstraint,
  type Validation,
} from '#types.ts';

export type HandlerFactoryOptions<TContext extends object, TMiddleware extends readonly AnyMiddleware[]> = {
  context?: TContext;
  middleware?: TMiddleware & MiddlewareChainConstraint<TContext, TMiddleware>;
};

export const createHandlerFactory = <
  TContext extends object = object,
  const TMiddleware extends readonly AnyMiddleware[] = [],
>(
  defaults: HandlerFactoryOptions<TContext, TMiddleware>,
): HandlerFactory<TContext, TMiddleware> => {
  return <
    TParams = Record<string, string>,
    const TRouteMiddleware extends readonly AnyMiddleware[] = [],
    const TValidation extends Validation = Validation,
  >(
    options: FactoryRouteOptions<TContext, TMiddleware, TParams, TRouteMiddleware, TValidation>,
  ) => {
    // Need to retain the tuple shape.
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
    const middleware = [...(defaults.middleware ?? []), ...(options.middleware ?? [])] as [
      ...TMiddleware,
      ...TRouteMiddleware,
    ];

    return defineHandler({
      context: defaults.context,
      handler: options.handler,
      // The defaults and route middleware chains are independently checked above and in HandlerFactory.
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
      middleware: middleware as [...TMiddleware, ...TRouteMiddleware] &
        MiddlewareChainConstraint<TContext, [...TMiddleware, ...TRouteMiddleware]>,
      onValidationError: options.onValidationError,
      preserveRequestBody: options.preserveRequestBody,
      validation: options.validation,
      validationOrder: options.validationOrder,
    });
  };
};
