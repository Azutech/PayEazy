import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const PIN = /^\d{4}$/;
const ACCOUNT_NUMBER = /^\d{10}$/;

export class AccountNumberDto {
  @Matches(ACCOUNT_NUMBER, { message: 'accountNumber must be 10 digits' })
  accountNumber!: string;
}

export class SetPinDto {
  @Matches(PIN, { message: 'pin must be 4 digits' })
  pin!: string;

  @IsOptional()
  @Matches(PIN, { message: 'currentPin must be 4 digits' })
  currentPin?: string;
}

export class TransferDto {
  @Matches(ACCOUNT_NUMBER, { message: 'toAccountNumber must be 10 digits' })
  toAccountNumber!: string;

  @IsString() // a JSON number would already have lost precision
  @Matches(/^(?=.*[1-9])\d{1,12}(\.\d{1,2})?$/, {
    message: 'amount must be a positive string such as "1500.00"',
  })
  amount!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  narration?: string;

  @Matches(PIN, { message: 'pin must be 4 digits' })
  pin!: string;
}

export class ListTransactionsDto {
  @IsOptional()
  @IsIn(['NGN', 'ETH'])
  currency?: string;

  @IsOptional()
  @Matches(/^\d{1,18}$/, { message: 'cursor is not valid' })
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
