import { Controller, Post, Body } from '@nestjs/common';
import { AgentsService } from './agents.service';
import { BadRequestException } from '@nestjs/common';
@Controller('agents')
export class AgentsController {
  constructor(private readonly agentsService: AgentsService) {}
  
  @Post('chat')
  async chat(@Body() body: { message: string }): Promise<string> {
    if (typeof body.message !== 'string' || !body.message.trim()) {
      throw new BadRequestException('Message must be a non-empty string');
    }
    return await this.agentsService.run(body.message);
  }
}