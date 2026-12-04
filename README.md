# Water Company Ticket Assistant

A NestJS and TypeScript API that lets water company customers check their support tickets in a chat. It uses Groq to interpret requests and write replies, and reads ticket facts from PostgreSQL.

## What it can do

- Look up a ticket by number and explain its title, description, status, and assignee.
- Find the customer's latest ticket when they ask about a ticket without supplying a number.
- Offer the customer's latest ticket when the requested ticket is unavailable on their account. If they have no tickets, the assistant explains that or asks them to double-check the number.
- Reply in the language of the customer's message, with friendly Egyptian Arabic for Arabic requests. Replies are plain text with right-to-left formatting for Arabic.

Each customer has a UUID and a unique phone number. The API accepts a signed JWT with the customer's UUID in `sub` and verified phone number in `phone_number`, then checks both against the customer row before looking up tickets.

## Run the local demo

Use Node.js 24, PostgreSQL, and a Groq API key. Install dependencies with `npm ci`, then create a `.env` file in the project root with the Groq and PostgreSQL settings below.

```dotenv
GROQ_API_KEY=your_groq_api_key
GROQ_BASE_URL=https://api.groq.com/openai/v1
GROQ_MODEL=openai/gpt-oss-120b
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=your_local_postgres_password
DB_NAME=ai_agent
```

```sh
npm run start:ticket-demo
```

`npm run start:ticket-demo` applies pending migrations and idempotently seeds the demo customers and tickets before starting the API. It generates a one-hour JWT for the first demo phone number and saves it to the Git-ignored file `.tmp/ticket-demo-token.txt`. Press Enter in the demo terminal to print the token again. Watch mode reloads source changes with the same token. Restart the demo to get a new token.

## Local PostgreSQL connection

The API connects to a local PostgreSQL database named `ai_agent`. Add these settings to `.env` and set `DB_PASSWORD` to the password for your local PostgreSQL role:

```dotenv
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=your_local_postgres_password
DB_NAME=ai_agent
```

The app checks the database with `GET /health`. It returns HTTP 200 when PostgreSQL is reachable and HTTP 503 when the database query fails. To apply schema changes outside the demo command, run `npm run db:migrate`. To insert or refresh demo rows, run `npm run db:seed:demo`.

## Send a chat request

In Postman, send a **POST** to `http://127.0.0.1:3000/agents/chat`. In **Authorization → Bearer Token**, paste the demo token. In **Body → raw → JSON**, enter:

```json
{
  "message": "Tell me about ticket 43."
}
```

The JSON response contains `conversationId`, `model`, and `content`. For example:

```json
{
  "conversationId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "model": "openai/gpt-oss-120b",
  "content": "Ticket 43 is about low water pressure in the mornings. It's in progress and assigned to Sarah Wilson."
}
```

Save the returned `conversationId`. Send it with the next message to continue the same chat; omit it to start a new conversation:

```json
{
  "conversationId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "message": "What did I just ask you about?"
}
```

The API stores conversations and messages in PostgreSQL. Each request sends the newest 20 saved messages to the LLM. A conversation ID only works for the customer who owns that conversation.

The API stores the customer message and assistant reply together after a successful response. Tool calls and tool results are temporary context for the current LLM request and are not saved as chat messages.

You can also call the endpoint from a second PowerShell terminal:

```powershell
$token = Get-Content .tmp/ticket-demo-token.txt -Raw
$firstReply = Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:3000/agents/chat' `
  -Headers @{ Authorization = "Bearer $token" } `
  -ContentType 'application/json' `
  -Body (@{ message = 'Can you follow up on my ticket?' } | ConvertTo-Json)
$firstReply
$conversationId = $firstReply.conversationId
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:3000/agents/chat' `
  -Headers @{ Authorization = "Bearer $token" } `
  -ContentType 'application/json' `
  -Body (@{ conversationId = $conversationId; message = 'What did I ask you to follow up on?' } | ConvertTo-Json)
```

| Try this message                   | Expected behavior for the demo account                               |
| ---------------------------------- | -------------------------------------------------------------------- |
| `Who is ticket 42 assigned to?`    | Names John Doe.                                                      |
| `Tell me about ticket 43.`         | Describes the low-water-pressure issue and its status.               |
| `Can you follow up on my ticket?`  | Looks up the latest ticket, number 44, about a water meter reading.  |
| `What is the status of ticket 45?` | Says the ticket is unavailable on this account and offers ticket 44. |
| `ممكن أعرف حالة آخر تذكرة عندي؟`   | Replies in Egyptian Arabic about ticket 44.                          |

## How the lookup works

1. The API verifies the Bearer token, reads its UUID `sub` and `phone_number` claims, and confirms they identify the same row in `customers`.
2. The model can request a ticket lookup by number or ask for the latest ticket.
3. The backend queries PostgreSQL for tickets owned by that customer UUID and sends the result to the model to compose the reply.

Demo rows are inserted by [seed-demo.ts](src/database/seed-demo.ts); chat requests read tickets from the `tickets` table. Tickets 42–44 belong to the first seeded customer, and ticket 45 belongs to the second. The latest ticket is selected by creation time, with ticket number as a tie-breaker.

## Checks

```sh
npm run build
npm run lint
npm test
npm run test:e2e
```

Tests cover customer and conversation isolation, message history passed to the LLM, latest-ticket lookup, rate limiting, response formatting, and provider errors. They run with mocked database and provider responses.

## Deployment configuration

For real customers, configure a trusted identity provider to issue RS256 access tokens containing `iss`, `aud`, `sub`, `exp`, and `phone_number`. The issuer must verify the phone number before placing it in the claim. `sub` must be the customer's UUID from the `customers` table. The API does not store bearer tokens in the customer row.

| Environment variable       | Purpose                                                                    |
| -------------------------- | -------------------------------------------------------------------------- |
| `CUSTOMER_AUTH_PUBLIC_KEY` | Issuer's PEM-encoded RSA public key. Literal `\n` sequences are supported. |
| `CUSTOMER_AUTH_ISSUER`     | Expected token issuer.                                                     |
| `CUSTOMER_AUTH_AUDIENCE`   | Expected audience for this API.                                            |

Set `NODE_ENV=production` in the deployment environment. Production startup requires the JWT settings above and an HTTPS Groq URL. Configure the PostgreSQL connection variables from the local setup section too. Build with `npm run build` and start with `npm run start:prod`. `GET /health` checks PostgreSQL without calling Groq.

Chat accepts messages up to 2,000 characters within a 16 KB request body. The rate limit is 20 requests per customer per minute per server process. Use shared rate-limit storage or an API gateway for multiple replicas. Each Groq call has a 12-second timeout and a 1,024-token output limit. The agent makes at most two calls per chat request.
