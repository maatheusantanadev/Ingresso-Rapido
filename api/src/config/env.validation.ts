import { plainToInstance } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUrl, MinLength, validateSync } from 'class-validator';

/**
 * Valida as variáveis de ambiente na subida da aplicação.
 * Se faltar alguma credencial, a API nem sobe — melhor falhar cedo do que no meio de um pagamento.
 */
class EnvironmentVariables {
  @IsIn(['development', 'production', 'test'])
  NODE_ENV: string = 'development';

  @IsInt()
  PORT: number = 3000;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL: string;

  @IsString()
  @MinLength(32, { message: 'JWT_SECRET precisa ter pelo menos 32 caracteres' })
  JWT_SECRET: string;

  @IsString()
  JWT_EXPIRES_IN: string = '1d';

  @IsString()
  CORS_ORIGIN: string = 'http://localhost:5173';

  @IsUrl({ require_tld: false })
  PUBLIC_API_URL: string;

  @IsUrl({ require_tld: false })
  PAGSMILE_BASE_URL: string = 'https://gateway-test.pagsmile.com';

  @IsString()
  @IsNotEmpty()
  PAGSMILE_APP_ID: string;

  @IsString()
  @IsNotEmpty()
  PAGSMILE_SECURITY_KEY: string;

  /** Chave usada para conferir a assinatura do webhook. Opcional no sandbox. */
  @IsOptional()
  @IsString()
  PAGSMILE_WEBHOOK_SECRET?: string;
}

export function validateEnv(config: Record<string, unknown>) {
  const validated = plainToInstance(EnvironmentVariables, config, { enableImplicitConversion: true });
  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    const msg = errors.map((e) => Object.values(e.constraints ?? {}).join(', ')).join('\n');
    throw new Error(`Variáveis de ambiente inválidas:\n${msg}`);
  }
  return validated;
}
