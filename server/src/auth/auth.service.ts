import { Injectable, UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
  ) {}

  async validateUser(email: string, pass: string): Promise<any> {
    const user = await this.usersService.findOneByEmail(email);
    if (user && (await bcrypt.compare(pass, user.password))) {
      const { password, ...result } = user;
      return result;
    }
    return null;
  }

  async login(user: any) {
    const payload = {
      email: user.email,
      sub: user.id,
      role: user.role.name,
      shopId: user.shopId,
    };
    return {
      access_token: this.jwtService.sign(payload),
      user: await this.getMe(user.id),
    };
  }

  async getMe(id: number) {
    const user = await this.usersService.findOneById(id);
    if (user) {
      const { password, ...result } = user;
      return result;
    }
    return null;
  }
}
