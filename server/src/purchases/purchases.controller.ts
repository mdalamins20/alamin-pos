import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Patch,
} from '@nestjs/common';
import { PurchasesService } from './purchases.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('purchases')
export class PurchasesController {
  constructor(private readonly purchasesService: PurchasesService) {}

  @Roles('Admin', 'Manager')
  @Post()
  create(@Body() createPurchaseDto: any) {
    return this.purchasesService.create(createPurchaseDto);
  }

  @Roles('Admin', 'Manager')
  @Get()
  findAll() {
    return this.purchasesService.findAll();
  }

  @Roles('Admin', 'Manager')
  @Get('dues/all')
  getDues() {
    return this.purchasesService.getDues();
  }

  @Roles('Admin', 'Manager')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.purchasesService.findOne(+id);
  }

  @Roles('Admin', 'Manager')
  @Patch(':id/pay-due')
  payDue(
    @Param('id') id: string,
    @Body('amount') amount: number,
    @Body('paymentMethod') paymentMethod: string,
  ) {
    return this.purchasesService.payDue(+id, amount, paymentMethod || 'Cash');
  }
}
