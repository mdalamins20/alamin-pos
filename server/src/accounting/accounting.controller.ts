import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { AccountingService } from './accounting.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('accounting')
export class AccountingController {
  constructor(private readonly accountingService: AccountingService) {}

  @Roles('Admin', 'Manager')
  @Post('expense')
  createExpense(@Body() createExpenseDto: any) {
    return this.accountingService.createExpense(createExpenseDto);
  }

  @Roles('Admin', 'Manager')
  @Get('expense')
  findAllExpenses() {
    return this.accountingService.findAllExpenses();
  }

  @Roles('Admin')
  @Get('profit-loss')
  getProfitLoss(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.accountingService.getProfitLoss(
      new Date(startDate || new Date(new Date().setHours(0, 0, 0, 0))),
      new Date(endDate || new Date()),
    );
  }
}
