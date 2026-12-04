import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createPublicKey } from 'node:crypto';
import type { Request } from 'express';
import { CustomersService } from '../customers/customers.service';

// Share the verified account ID with the chat controller and rate limiter.
export interface CustomerRequest extends Request {
  customerId: string;
  customerPhoneNumber: string;
}

@Injectable()
export class CustomerAuthGuard implements CanActivate {
  private readonly verifier?: JwtService;

  // Load the identity provider settings. The local demo passes its temporary settings to NestJS.
  constructor(
    config: ConfigService,
    private readonly customersService: CustomersService,
  ) {
    const pem = config.get<string>('CUSTOMER_AUTH_PUBLIC_KEY');
    const issuer = config.get<string>('CUSTOMER_AUTH_ISSUER');
    const audience = config.get<string>('CUSTOMER_AUTH_AUDIENCE');
    if (!pem?.trim() || !issuer?.trim() || !audience?.trim()) {
      if (config.get('NODE_ENV') === 'production') {
        throw new Error(
          'Customer authentication configuration is required in production',
        );
      }
      return;
    }

    // Convert the configured PEM into the RSA public key used to verify tokens.
    const publicKey = createPublicKey(pem.replace(/\\n/g, '\n'));
    if (
      publicKey.asymmetricKeyType !== 'rsa' ||
      (publicKey.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
    ) {
      throw new Error(
        'Customer authentication requires an RSA public key of at least 2048 bits',
      );
    }
    this.verifier = new JwtService({
      publicKey,
      verifyOptions: { algorithms: ['RS256'], issuer, audience },
    });
  }

  // Read the Bearer token and check its signature, issuer, audience, and expiration.
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<CustomerRequest>();
    const token = /^Bearer ([^\s]+)$/i.exec(
      request.headers.authorization ?? '',
    )?.[1];
    if (!token || !this.verifier) {
      throw new UnauthorizedException();
    }

    let claims: { sub?: unknown; exp?: unknown; phone_number?: unknown };
    try {
      claims = await this.verifier.verifyAsync(token);
    } catch {
      throw new UnauthorizedException();
    }

    if (
      typeof claims?.sub !== 'string' ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(claims.sub) ||
      typeof claims.exp !== 'number' ||
      !Number.isFinite(claims.exp) ||
      typeof claims.phone_number !== 'string' ||
      !/^\+[1-9]\d{1,14}$/.test(claims.phone_number)
    ) {
      throw new UnauthorizedException();
    }

    const customer = await this.customersService.findByIdAndPhoneNumber(
      claims.sub,
      claims.phone_number,
    );
    if (!customer) {
      throw new UnauthorizedException();
    }

    request.customerId = customer.id;
    request.customerPhoneNumber = customer.phoneNumber;
    return true;
  }
}
