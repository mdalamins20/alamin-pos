import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Roles('Admin')
  @Get('roles')
  getRoles() {
    return this.usersService.getRoles();
  }

  @Roles('Admin')
  @Get('shops')
  getShops() {
    return this.usersService.getShops();
  }

  @Roles('Admin')
  @Get('shops/:id')
  getShopById(@Param('id') id: string) {
    return this.usersService.getShopById(+id);
  }

  @Roles('Admin')
  @Post('shops')
  @UseInterceptors(
    FileInterceptor('logoFile', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, cb) => {
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          cb(null, `${uniqueSuffix}${extname(file.originalname)}`);
        },
      }),
    }),
  )
  createShop(
    @Body() createShopDto: any,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (file) {
      createShopDto.logo = `/uploads/${file.filename}`;
    }
    return this.usersService.createShop(createShopDto);
  }

  @Roles('Admin')
  @Post('shops/:id')
  @UseInterceptors(
    FileInterceptor('logoFile', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, cb) => {
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          cb(null, `${uniqueSuffix}${extname(file.originalname)}`);
        },
      }),
    }),
  )
  updateShop(
    @Param('id') id: string,
    @Body() updateShopDto: any,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (file) {
      updateShopDto.logo = `/uploads/${file.filename}`;
    }
    return this.usersService.updateShop(+id, updateShopDto);
  }

  @Roles('Admin')
  @Post('shops/:id/delete')
  removeShop(@Param('id') id: string) {
    return this.usersService.removeShop(+id);
  }

  @Roles('Admin')
  @Get()
  findAll() {
    return this.usersService.findAll();
  }

  @Roles('Admin', 'Manager')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.usersService.findOneById(+id);
  }

  @Roles('Admin')
  @Post()
  @UseInterceptors(
    FileInterceptor('profilePicture', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, cb) => {
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          cb(null, `${uniqueSuffix}${extname(file.originalname)}`);
        },
      }),
    }),
  )
  create(
    @Body() createUserDto: any,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (file) {
      createUserDto.profilePicture = `/uploads/${file.filename}`;
    }
    return this.usersService.createUser(createUserDto);
  }

  @Roles('Admin')
  @Post(':id/targets')
  setTarget(@Param('id') id: string, @Body() body: any) {
    return this.usersService.upsertUserTarget(
      +id,
      body.year,
      body.month,
      body.amount,
    );
  }

  @Roles('Admin')
  @Post(':id')
  @UseInterceptors(
    FileInterceptor('profilePicture', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, cb) => {
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          cb(null, `${uniqueSuffix}${extname(file.originalname)}`);
        },
      }),
    }),
  )
  update(
    @Param('id') id: string,
    @Body() updateUserDto: any,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (file) {
      updateUserDto.profilePicture = `/uploads/${file.filename}`;
    }
    return this.usersService.updateUser(+id, updateUserDto);
  }

  @Roles('Admin')
  @Post(':id/delete')
  remove(@Param('id') id: string) {
    return this.usersService.removeUser(+id);
  }
}
