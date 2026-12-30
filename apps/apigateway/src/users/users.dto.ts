import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class EmailDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class LoginDto extends EmailDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  password!: string;
}

export class RegisterDto extends LoginDto {
  @Matches(/\S/, { message: 'firstName should not be empty' })
  @IsString()
  @MaxLength(60)
  firstName!: string;

  @Matches(/\S/, { message: 'lastName should not be empty' })
  @IsString()
  @MaxLength(60)
  lastName!: string;

  @IsString()
  @MaxLength(30)
  phoneNumber!: string;
}

export class VerificationDto extends EmailDto {
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code!: string;
}

export class RefreshDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  refreshToken!: string;
}
