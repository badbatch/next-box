import { type NextRequest } from 'next/server.js';
import { ValidationError } from '#errors/ValidationError.ts';
import { type RequestValidationError, type RouteContext, type Validation } from '#types.ts';
import { BodyValidator } from '#validation/BodyValidator.ts';
import { HeadersValidator } from '#validation/HeadersValidator.ts';
import { ParamsValidator } from '#validation/ParamsValidator.ts';
import { SearchParamsValidator } from '#validation/SearchParamsValidator.ts';
import { type Validator } from '#validation/Validator.ts';

type ValidatorConstructor = new (validation: Validation, shouldPreserveRequestBody: boolean) => Validator;

const validators = [
  ['body', BodyValidator],
  ['headers', HeadersValidator],
  ['searchParams', SearchParamsValidator],
  ['params', ParamsValidator],
] as const satisfies readonly [keyof Validation, ValidatorConstructor][];

export type RequestValidatorResult =
  | { success: true; values: Partial<Record<keyof Validation, unknown>> }
  | { errors: RequestValidationError[]; success: false };

export const createRequestValidator =
  (validation: Validation, shouldPreserveRequestBody = false) =>
  async <TParams>(request: NextRequest, routeContext: RouteContext<TParams>): Promise<RequestValidatorResult> => {
    const errors: RequestValidationError[] = [];
    const values: Partial<Record<keyof Validation, unknown>> = {};

    for (const [key, Validator] of validators) {
      const validator: Validator = new Validator(validation, shouldPreserveRequestBody);
      const result = await validator.validate(request, routeContext);

      if (!result) {
        continue;
      }

      if (result[0]) {
        values[key] = result[1];
      } else {
        // A schema may reuse the same error across multiple request parts.
        const { issues, message } = result[1];
        errors.push(Object.assign(new ValidationError(issues, message), { source: key }));
      }
    }

    return errors.length === 0 ? { success: true, values } : { errors, success: false };
  };
