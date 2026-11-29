import { Module } from '@nestjs/common';
import { LlmService } from './llm.service';


// Export LlmService so the agent module can use it to call Groq.
@Module({
  providers: [LlmService],
  exports: [LlmService],
})
export class LlmModule {}
