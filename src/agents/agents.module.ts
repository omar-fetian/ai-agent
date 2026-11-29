import { Module } from '@nestjs/common';
import { minutes, ThrottlerModule } from '@nestjs/throttler';
import { AgentsService } from './agents.service';
import { AgentsController } from './agents.controller';
import { LlmModule } from '../llm/llm.module';
import { CustomerAuthGuard, type CustomerRequest } from './customer-auth.guard';

// Connect the chat route, its auth guard, and the Groq service.
@Module({
  imports: [
    LlmModule,
    // Count requests against the account that the auth guard verified.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: minutes(1), limit: 20 }],
      getTracker: (_request, context) =>
        context.switchToHttp().getRequest<CustomerRequest>().customerAccountId,
    }),
  ],
  providers: [AgentsService, CustomerAuthGuard],
  controllers: [AgentsController],
})
export class AgentsModule {}
