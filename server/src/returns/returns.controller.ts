import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ReturnsService } from './returns.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('returns')
export class ReturnsController {
  constructor(private readonly returnsService: ReturnsService) {}

  @Roles('Admin', 'Manager')
  @Post('sales-return')
  createSalesReturn(@Body() createReturnDto: any) {
    return this.returnsService.createSalesReturn(createReturnDto);
  }

  @Roles('Admin', 'Manager')
  @Post('damage')
  createDamage(@Body() createDamageDto: any) {
    return this.returnsService.createDamage(createDamageDto);
  }
}
