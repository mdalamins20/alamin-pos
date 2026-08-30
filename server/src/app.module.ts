import { Module } from '@nestjs/common';
import { ClsModule } from 'nestjs-cls';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { PrismaModule } from './prisma/prisma.module';
import { CategoriesModule } from './categories/categories.module';
import { BrandsModule } from './brands/brands.module';
import { ProductsModule } from './products/products.module';
import { SuppliersModule } from './suppliers/suppliers.module';
import { PurchasesModule } from './purchases/purchases.module';
import { SalesModule } from './sales/sales.module';
import { CustomersModule } from './customers/customers.module';
import { AccountingModule } from './accounting/accounting.module';
import { ReturnsModule } from './returns/returns.module';
import { ReportsModule } from './reports/reports.module';
import { EventsGateway } from './events/events.gateway';
import { SettingsModule } from './settings/settings.module';
import { PaymentMethodsModule } from './payment-methods/payment-methods.module';
import { ExpensesModule } from './expenses/expenses.module';

@Module({
  imports: [
    ClsModule.forRoot({
      global: true,
      middleware: { mount: true },
    }),
    AuthModule,
    UsersModule,
    PrismaModule,
    CategoriesModule,
    BrandsModule,
    ProductsModule,
    SuppliersModule,
    PurchasesModule,
    SalesModule,
    CustomersModule,
    AccountingModule,
    ReturnsModule,
    ReportsModule,
    SettingsModule,
    PaymentMethodsModule,
    ExpensesModule,
  ],
  controllers: [AppController],
  providers: [AppService, EventsGateway],
})
export class AppModule {}
