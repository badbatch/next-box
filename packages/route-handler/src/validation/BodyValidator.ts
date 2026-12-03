import { type NextRequest } from 'next/server.js';
import { createValidationError } from '#errors/ValidationError.ts';
import { type RouteContext, type Schema, type Validation } from '#types.ts';
import { type ValidateResult, type Validator } from '#validation/Validator.ts';

export class BodyValidator implements Validator {
  private readonly shouldPreserveRequestBody: boolean;
  private readonly schema?: Schema;

  public constructor(validation: Validation, shouldPreserveRequestBody = false) {
    this.shouldPreserveRequestBody = shouldPreserveRequestBody;

    if (validation.body) {
      this.schema = validation.body;
    }
  }

  public async validate(request: NextRequest, _routeContext: RouteContext): Promise<ValidateResult | undefined> {
    if (!this.schema) {
      return;
    }

    try {
      const bodyRequest = this.shouldPreserveRequestBody && request.body !== null ? request.clone() : request;
      const content: unknown = bodyRequest.body === null ? undefined : await bodyRequest.json();
      return [true, await this.schema.parse(content)];
    } catch (error: unknown) {
      return [false, createValidationError(error)];
    }
  }
}
