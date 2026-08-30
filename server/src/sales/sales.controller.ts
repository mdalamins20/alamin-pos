import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Patch,
  Req,
} from '@nestjs/common';
import { SalesService } from './sales.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Roles('Admin', 'Manager', 'Cashier', 'Salesman')
  @Post()
  create(@Body() createSaleDto: any, @Req() req: any) {
    createSaleDto.sellerId = req.user.userId;
    return this.salesService.create(createSaleDto);
  }

  @Roles('Admin', 'Manager', 'Cashier')
  @Get()
  findAll() {
    return this.salesService.findAll();
  }

  @Roles('Admin', 'Manager', 'Cashier')
  @Get('dues')
  getDues() {
    return this.salesService.getDues();
  }

  @Roles('Admin', 'Manager', 'Cashier')
  @Patch(':id/pay-due')
  payDue(
    @Param('id') id: string,
    @Body('amount') amount: number,
    @Body('paymentMethod') paymentMethod: string,
  ) {
    return this.salesService.payDue(+id, amount, paymentMethod || 'Cash');
  }

  @Roles('Admin', 'Manager', 'Cashier')
  @Get('user/:userId')
  findByUser(@Param('userId') userId: string) {
    return this.salesService.findByUser(+userId);
  }

  @Roles('Admin', 'Manager', 'Cashier')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.salesService.findOne(+id);
  }
}
