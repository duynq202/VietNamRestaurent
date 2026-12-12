import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query, UseGuards } from '@nestjs/common';
import { PlayerAuthService, PlayerPrincipal } from './player-auth.service';
import { CurrentPlayer, PlayerGuard } from './player.guard';
import { EconomyService } from '../economy/economy.service';
import { PRISMA, Db } from '../prisma/prisma.module';
import { badRequest } from '../common/errors';

const str = (v: unknown, name: string) => { if (typeof v !== 'string' || !v) throw badRequest('BAD_INPUT', `${name} is required`); return v; };

@Controller('v1')
export class PlayerController {
  constructor(private readonly auth: PlayerAuthService, private readonly economy: EconomyService, @Inject(PRISMA) private readonly db: Db) {}

  @Post('auth/guest') @HttpCode(201)
  guest(@Body() b: { displayName?: string }) { return this.auth.guest(typeof b?.displayName === 'string' ? b.displayName.slice(0, 40) : undefined); }

  @Post('auth/refresh') @HttpCode(200)
  refresh(@Body() b: { refreshToken?: string }) { return this.auth.refresh(str(b?.refreshToken, 'refreshToken')); }

  @Post('auth/logout') @HttpCode(204)
  async logout(@Body() b: { refreshToken?: string }) { await this.auth.logout(b?.refreshToken ?? ''); }

  @UseGuards(PlayerGuard) @Get('me')
  async me(@CurrentPlayer() p: PlayerPrincipal) {
    const prof = await this.db.playerProfile.findUniqueOrThrow({ where: { id: p.playerId }, include: { account: true } });
    return { playerId: prof.id, accountId: prof.accountId, displayName: prof.displayName, kind: prof.account.kind, createdAt: prof.createdAt };
  }

  @UseGuards(PlayerGuard) @Get('restaurant')
  restaurant(@CurrentPlayer() p: PlayerPrincipal) { return this.economy.restaurantView(p.playerId); }

  @UseGuards(PlayerGuard) @Get('wallet')
  wallet(@CurrentPlayer() p: PlayerPrincipal) { return this.economy.wallet(p.playerId); }

  @UseGuards(PlayerGuard) @Get('wallet/transactions')
  txs(@CurrentPlayer() p: PlayerPrincipal, @Query('limit') limit?: string, @Query('before') before?: string, @Query('currency') currency?: string) {
    return this.economy.ledger(p.playerId, { limit: limit ? Number(limit) : undefined, before, currency });
  }

  @UseGuards(PlayerGuard) @Get('inventory')
  async inventory(@CurrentPlayer() p: PlayerPrincipal) { return (await this.economy.restaurantView(p.playerId)).furniture; }

  @UseGuards(PlayerGuard) @Get('catalog/dishes')
  async dishes() { const c = await this.economy.catalog(); return { version: c.version, dishes: c.dishes }; }

  @UseGuards(PlayerGuard) @Get('catalog/items')
  async items() { const c = await this.economy.catalog(); return { version: c.version, items: c.items, doors: c.doors, cashier: c.cashier }; }

  @UseGuards(PlayerGuard) @Post('restaurant/upgrades') @HttpCode(200)
  upgrade(@CurrentPlayer() p: PlayerPrincipal, @Body() b: { kind?: string; requestKey?: string }) {
    return this.economy.buyUpgrade(p.playerId, str(b?.kind, 'kind') as any, str(b?.requestKey, 'requestKey'));
  }

  @UseGuards(PlayerGuard) @Post('restaurant/expand') @HttpCode(200)
  expand(@CurrentPlayer() p: PlayerPrincipal, @Body() b: { requestKey?: string }) { return this.economy.expand(p.playerId, str(b?.requestKey, 'requestKey')); }

  @UseGuards(PlayerGuard) @Post('restaurant/doors') @HttpCode(200)
  door(@CurrentPlayer() p: PlayerPrincipal, @Body() b: { requestKey?: string }) { return this.economy.buyDoor(p.playerId, str(b?.requestKey, 'requestKey')); }

  @UseGuards(PlayerGuard) @Post('furniture/buy') @HttpCode(200)
  buy(@CurrentPlayer() p: PlayerPrincipal, @Body() b: { modelId?: string; requestKey?: string }) {
    return this.economy.buyFurniture(p.playerId, str(b?.modelId, 'modelId'), str(b?.requestKey, 'requestKey'));
  }

  @UseGuards(PlayerGuard) @Post('furniture/:id/sell') @HttpCode(200)
  sell(@CurrentPlayer() p: PlayerPrincipal, @Param('id') id: string, @Body() b: { requestKey?: string }) {
    return this.economy.sellFurniture(p.playerId, id, str(b?.requestKey, 'requestKey'));
  }
}
