// Load the tools for starting NestJS, signing a JWT, saving it, and reading terminal input.
const { spawn } = require('node:child_process');
const { generateKeyPairSync } = require('node:crypto');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { createInterface } = require('node:readline');
const { JwtService } = require('@nestjs/jwt');

// These names tell the auth guard who issued the token and which API it is for.
const issuer = 'local-ticket-test';
const audience = 'local-ticket-api';

// Generate a fresh key pair. This script signs with the private key, and NestJS verifies with the public key.
const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});

// Sign a one-hour token for the seeded demo customer. The phone claim is checked against PostgreSQL.
const customerId = '11111111-1111-4111-8111-111111111111';
const phoneNumber = '+15550100001';
const token = new JwtService({ privateKey }).sign(
  { sub: customerId, phone_number: phoneNumber },
  { algorithm: 'RS256', issuer, audience, expiresIn: '1h' },
);

// Save a copy in the Git-ignored .tmp folder so you can paste it into Postman as a Bearer token.
const tokenDirectory = join(__dirname, '..', '.tmp');
mkdirSync(tokenDirectory, { recursive: true, mode: 0o700 });
writeFileSync(join(tokenDirectory, 'ticket-demo-token.txt'), token, {
  mode: 0o600,
});

// Start NestJS on 127.0.0.1 and reload it on code changes without clearing the terminal.
const app = spawn(
  process.execPath,
  [
    require.resolve('@nestjs/cli/bin/nest.js'),
    'start',
    '--watch',
    '--preserveWatchOutput',
  ],
  {
    // Pass the verification settings to src/agents/customer-auth.guard.ts through the app's environment.
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      CUSTOMER_AUTH_PUBLIC_KEY: publicKey.export({
        type: 'spki',
        format: 'pem',
      }),
      CUSTOMER_AUTH_ISSUER: issuer,
      CUSTOMER_AUTH_AUDIENCE: audience,
    },
    stdio: ['ignore', 'inherit', 'inherit'],
  },
);

// Print the token and where to find it later.
function printToken() {
  console.log(`Local demo token for ${phoneNumber}, valid for one hour:`);
  console.log(token);
  console.log('You can also copy the token from .tmp/ticket-demo-token.txt.');
  if (process.stdin.isTTY) {
    console.log('Press Enter to show this token again.');
  }
}

// Show the token at startup and reprint the same token when you press Enter in a terminal.
const terminal = process.stdin.isTTY
  ? createInterface({ input: process.stdin })
  : undefined;
terminal?.on('line', printToken);
printToken();

// Close terminal input and report a failure if NestJS could not start.
app.on('error', (error) => {
  terminal?.close();
  console.error(error.message);
  process.exitCode = 1;
});

// Close terminal input when NestJS stops and pass its exit status back to npm.
app.on('exit', (code) => {
  terminal?.close();
  process.exitCode = code ?? 1;
});
