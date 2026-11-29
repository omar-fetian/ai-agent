# Water Company Ticket Assistant

A NestJS and TypeScript API that lets water company customers check their support tickets in a chat. It uses Groq to interpret requests and write replies, and looks up ticket facts in application code.

## What it can do

- Look up a ticket by number and explain its title, description, status, and assignee.
- Find the customer's latest ticket when they ask about a ticket without supplying a number.
- Offer the customer's latest ticket when the requested ticket is unavailable on their account. If they have no tickets, the assistant explains that or asks them to double-check the number.
- Reply in the language of the customer's message, with friendly Egyptian Arabic for Arabic requests. Replies are plain text with right-to-left formatting for Arabic.

The API gets the account number from a verified JWT. Both the numbered and latest-ticket lookups use that account number.

## Run the local demo

Use Node.js 24 and a Groq API key. Install dependencies with `npm ci`, then create a `.env` file in the project root.

```dotenv
GROQ_API_KEY=your_groq_api_key
GROQ_BASE_URL=https://api.groq.com/openai/v1
GROQ_MODEL=openai/gpt-oss-120b
```

```sh
npm run start:ticket-demo
```

The demo listens on `127.0.0.1:3000` unless you set a different `PORT`. It generates a one-hour token for sample account `1000000123` and saves it to the Git-ignored file `.tmp/ticket-demo-token.txt`. Press Enter in the demo terminal to print the token again. Watch mode reloads source changes with the same token. Restart the demo to get a new token.

## Send a chat request

In Postman, send a **POST** to `http://127.0.0.1:3000/agents/chat`. In **Authorization → Bearer Token**, paste the demo token. In **Body → raw → JSON**, enter:

```json
{
  "message": "Tell me about ticket 43."
}
```

The JSON response contains `model` and `content`. For example:

```json
{
  "model": "openai/gpt-oss-120b",
  "content": "Ticket 43 is about low water pressure in the mornings. It's in progress and assigned to Sarah Wilson."
}
```

You can also call the endpoint from a second PowerShell terminal:

```powershell
$token = Get-Content .tmp/ticket-demo-token.txt -Raw
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:3000/agents/chat' `
  -Headers @{ Authorization = "Bearer $token" } `
  -ContentType 'application/json' `
  -Body (@{ message = 'Can you follow up on my ticket?' } | ConvertTo-Json)
```

| Try this message | Expected behavior for the demo account |
| --- | --- |
| `Who is ticket 42 assigned to?` | Names John Doe. |
| `Tell me about ticket 43.` | Describes the low-water-pressure issue and its status. |
| `Can you follow up on my ticket?` | Looks up the latest ticket, number 44, about a water meter reading. |
| `What is the status of ticket 45?` | Says the ticket is unavailable on this account and offers ticket 44. |
| `ممكن أعرف حالة آخر تذكرة عندي؟` | Replies in Egyptian Arabic about ticket 44. |

## How the lookup works

1. The API verifies the Bearer token and reads its `account_id` claim.
2. The model can request a ticket lookup by number or ask for the latest ticket.
3. The backend looks up the ticket under the verified account and sends the result to the model to compose the reply.

The demo reads from [sample-tickets.ts](src/tools/sample-tickets.ts). Tickets 42–44 belong to account `1000000123`. Ticket 45 belongs to account `1000000456`. The demo uses the highest ticket number on an account as its latest ticket.

## Checks

```sh
npm run build
npm run lint
npm test
npm run test:e2e
```

Tests cover account isolation, latest-ticket lookup, rate limiting, response formatting, and provider errors. They run with mocked provider responses.

## Deployment configuration

To serve real customers, replace the sample store with a ticket database or API, and configure a trusted identity provider. Issue RS256 access tokens containing `iss`, `aud`, `sub`, `exp`, and `account_id`. Set `account_id` from verified customer membership and encode it as a string of digits to preserve leading zeros.

| Environment variable | Purpose |
| --- | --- |
| `CUSTOMER_AUTH_PUBLIC_KEY` | Issuer's PEM-encoded RSA public key. Literal `\n` sequences are supported. |
| `CUSTOMER_AUTH_ISSUER` | Expected token issuer. |
| `CUSTOMER_AUTH_AUDIENCE` | Expected audience for this API. |

Set `NODE_ENV=production` in the deployment environment. Production startup requires the JWT settings above and an HTTPS Groq URL. Build with `npm run build` and start with `npm run start:prod`. `GET /health` checks that the process is up without calling Groq.

Chat accepts messages up to 2,000 characters within a 16 KB request body. The rate limit is 20 requests per account per minute per server process. Use shared rate-limit storage or an API gateway for multiple replicas. Each Groq call has a 12-second timeout and a 1,024-token output limit. The agent makes at most two calls per chat request.
