import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PaymentMethodsService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.paymentMethod.findMany();
  }

  async create(data: { name: string; isActive?: boolean }) {
    return this.prisma.paymentMethod.create({ data });
  }

  async update(id: number, data: { name?: string; isActive?: boolean }) {
    return this.prisma.paymentMethod.update({
      where: { id },
      data,
    });
  }

  async remove(id: number) {
    return this.prisma.paymentMethod.delete({ where: { id } });
  }
}
