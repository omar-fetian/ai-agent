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

// Share the verified account ID with the chat controller and rate limiter.
export interface CustomerRequest extends Request {
  customerAccountId: string;
}

@Injectable()
export class CustomerAuthGuard implements CanActivate {
  private readonly verifier?: JwtService;

  // Load the identity provider settings. The local demo passes its temporary settings to NestJS.
  constructor(config: ConfigService) {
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

    let claims: { sub?: unknown; exp?: unknown; account_id?: unknown };
    try {
      claims = await this.verifier.verifyAsync(token);
    } catch {
      throw new UnauthorizedException();
    }

    if (
      typeof claims?.sub !== 'string' ||
      !claims.sub.trim() ||
      typeof claims.exp !== 'number' ||
      !Number.isFinite(claims.exp) ||
      typeof claims.account_id !== 'string' ||
      !/^\d+$/.test(claims.account_id)
    ) {
      throw new UnauthorizedException();
    }

    // Attach the account from the verified token for this request.
    request.customerAccountId = claims.account_id;
    return true;
  }
}
