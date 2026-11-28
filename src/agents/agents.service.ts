import { Injectable } from '@nestjs/common';
import { LlmService } from '../llm/llm.service';
import { AGENT_INSTRUCTION } from './agents.instruction';
@Injectable()
export class AgentsService {
  constructor(private readonly llmService: LlmService) {}

  async run(message: string): Promise<string> {
    const response = await this.llmService.generateResponse(message, AGENT_INSTRUCTION);
    return response;
  }
}
